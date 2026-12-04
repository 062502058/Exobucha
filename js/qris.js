/**
 * Halaman Keranjang: QRIS dinamis. Kode QRIS statis merchant ada di config.js (QRIS_PAYLOAD); payload dibangun di
 * core.js dan QR digambar oleh qr.js. Situs hanya menampilkan kode bernominal; pembayaran tetap diverifikasi admin.
 *
 * Mode:
 *  - tertagih : pesanan tercatat di backend dan admin sudah mengisi Ongkir -> QR memakai tagihan final (barang + ongkir).
 *  - menunggu : pesanan tercatat tetapi ongkir belum dikonfirmasi -> QR TIDAK ditampilkan (mencegah bayar kurang);
 *               halaman memeriksa tagihan otomatis (BILL_POLL_MS, default 20 dtk, maks 15 menit).
 *  - dibatalkan: admin membatalkan pesanan.
 *  - manual   : tanpa backend / pesanan tidak tercatat / pemeriksaan berhenti -> QR dari total keranjang + kolom
 *               "ongkir/biaya lain" yang diisi pelanggan setelah admin menyebutkannya, disertai peringatan.
 */
(function () {
  'use strict';

  const C = window.EXO_CORE, Q = window.EXO_QR, cfg = window.EXO_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const box = $('#qrisBox');
  if (!C || !Q || !box) return;

  const canvas = $('#qrisCanvas'), empty = $('#qrisEmpty'), totalEl = $('#qrisTotal');
  const extraEl = $('#qrisExtra'), extraBox = extraEl.closest('.pay-extra'), download = $('#qrisDownload');
  const statusEl = $('#qrisStatus'), checkBtn = $('#qrisCheck'), warnEl = $('#qrisWarn');

  const MAX_EXTRA = 9999999;
  const POLL_MS = Number(cfg.BILL_POLL_MS) || 20000;
  const POLL_MAX_MS = Number(cfg.BILL_POLL_MAX_MS) || 15 * 60 * 1000;
  const MAX_NOT_FOUND = 3;

  const store = C.safeStorage((() => { try { return window.localStorage; } catch (e) { return null; } })());
  let subtotal = C.cartTotals(C.loadCart(store)).total;
  let order = null;
  try { order = JSON.parse(sessionStorage.getItem('exoLastOrder') || 'null'); } catch (e) { order = null; }
  let bill = null;          // balasan terakhir getBill
  let notFound = 0;
  let giveUp = false;       // pemeriksaan otomatis berhenti -> mode manual
  let pollStarted = 0;
  let timer = null;
  let amount = 0;

  const extra = () => {
    const n = Math.floor(Number(extraEl.value));
    return Number.isFinite(n) ? Math.min(MAX_EXTRA, Math.max(0, n)) : 0;
  };
  const tracked = () => !!(order && order.id && order.phone && (order.cartTotal === undefined ? order.total : order.cartTotal) === subtotal && C.apiUrl() && window.EXO_API && !giveUp);
  const billed = () => !!(bill && bill.ok && bill.bill !== null && bill.bill !== undefined);

  /* ---------- tampilan ---------- */
  function hideQr(message) {
    canvas.hidden = true;
    download.hidden = true;
    box.classList.add('is-empty');
    empty.textContent = message;
    totalEl.textContent = '';
    amount = 0;
  }

  function showQr(value, text) {
    try {
      Q.drawToCanvas(canvas, Q.encode(C.buildDynamicQris(cfg.QRIS_PAYLOAD, value)), 8);
    } catch (e) {
      return hideQr('QRIS tidak dapat dibuat. Hubungi admin lewat WhatsApp untuk pembayaran.');
    }
    amount = value;
    box.classList.remove('is-empty');
    canvas.hidden = false;
    download.hidden = false;
    totalEl.textContent = text;
  }

  function setWarn(text) { warnEl.textContent = text; warnEl.hidden = !text; }

  function render() {
    const merchant = cfg.QRIS_PAYLOAD ? C.qrisMerchant(cfg.QRIS_PAYLOAD).toUpperCase() : '';
    const to = merchant ? ` · Penerima: ${merchant}` : '';
    checkBtn.hidden = true;
    statusEl.hidden = !statusEl.textContent;

    if (!cfg.QRIS_PAYLOAD) { extraBox.hidden = true; setWarn(''); return hideQr('QRIS belum diatur. Hubungi admin lewat WhatsApp untuk pembayaran.'); }
    if (subtotal < 1 && !extra()) { extraBox.hidden = false; setWarn(''); return hideQr('Tambahkan produk ke keranjang untuk menampilkan QRIS sesuai total.'); }

    if (tracked()) {
      extraBox.hidden = true; // nominal ditentukan admin, bukan pelanggan
      if (bill && bill.ok && bill.status === 'dibatalkan') {
        setWarn('');
        return hideQr(`Pesanan ${order.id} dibatalkan. Hubungi admin lewat WhatsApp bila ini keliru.`);
      }
      if (billed()) {
        const parts = `barang ${C.rupiah(bill.total)} + ongkir ${C.rupiah(bill.ongkir)}`;
        setWarn('Nominal sudah termasuk ongkir sesuai konfirmasi admin. Kode ini hanya berlaku untuk pesanan ini.');
        return showQr(bill.bill, `Tagihan ${C.rupiah(bill.bill)} (${parts})${to} · No. Pesanan ${order.id}`);
      }
      setWarn('Kode QRIS baru muncul setelah admin mengonfirmasi ongkir, agar nominalnya tepat. Jangan membayar sebelum itu.');
      checkBtn.hidden = false;
      return hideQr(`Menunggu admin mengonfirmasi ongkir untuk pesanan ${order.id}. Halaman ini memeriksa tagihan otomatis.`);
    }

    // mode manual
    extraBox.hidden = false;
    const add = extra();
    const total = subtotal + add;
    setWarn(add ? 'Pastikan nominal sama dengan tagihan dari admin (barang + ongkir). QRIS tidak punya batas waktu otomatis.'
      : 'Nominal ini BELUM termasuk ongkir. Tanyakan ongkir ke admin lewat WhatsApp, isi kolom ongkir di atas, lalu bayar. Jangan membayar sebelum admin mengonfirmasi.');
    showQr(total, `Total bayar ${C.rupiah(total)}` + (add ? ` (barang ${C.rupiah(subtotal)} + ongkir/biaya lain ${C.rupiah(add)})` : ' (belum termasuk ongkir)') + to +
      (order && order.id && (order.cartTotal === undefined ? order.total : order.cartTotal) === subtotal ? ` · No. Pesanan ${order.id}` : ''));
  }

  /* ---------- pemeriksaan tagihan ---------- */
  function stopPolling() { if (timer) { clearInterval(timer); timer = null; } }

  async function check() {
    if (!tracked()) return;
    try {
      const r = await window.EXO_API.getBill(order.id, order.phone);
      if (r && r.ok) { bill = r; notFound = 0; statusEl.textContent = ''; }
      else if (r && /tidak ditemukan/i.test(r.error || '')) {
        statusEl.textContent = '';
        if (++notFound >= MAX_NOT_FOUND) { giveUp = true; stopPolling(); statusEl.textContent = 'Pesanan tidak ditemukan di sistem. Gunakan kolom ongkir setelah admin menyebutkannya.'; }
      } else statusEl.textContent = (r && r.error) || '';
    } catch (e) {
      statusEl.textContent = 'Belum dapat memeriksa tagihan. Mencoba lagi…';
    }
    render();
    ensurePolling();
  }

  function ensurePolling() {
    const done = !tracked() || billed() || (bill && bill.status === 'dibatalkan');
    if (done) return stopPolling();
    if (timer) return;
    pollStarted = pollStarted || Date.now();
    timer = setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - pollStarted > POLL_MAX_MS) {
        giveUp = true; stopPolling();
        statusEl.textContent = 'Pemeriksaan otomatis dihentikan. Hubungi admin untuk nominal, lalu isi kolom ongkir.';
        return render();
      }
      check();
    }, POLL_MS);
  }

  /* ---------- peristiwa ---------- */
  document.addEventListener('exo:cart-changed', (e) => { subtotal = e.detail.total; render(); ensurePolling(); });
  document.addEventListener('exo:order-created', (e) => {
    order = e.detail; bill = null; notFound = 0; giveUp = false; pollStarted = 0; stopPolling();
    render(); check();
  });
  extraEl.addEventListener('input', render);
  checkBtn.addEventListener('click', () => { giveUp = false; pollStarted = Date.now(); check(); });
  download.addEventListener('click', () => {
    if (!amount) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `qris-exobucha-${amount}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  });

  render();
  if (tracked()) check();
})();
