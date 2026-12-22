/**
 * Halaman Cek pesanan: pelanggan memasukkan nomor pesanan + nomor WhatsApp, lalu melihat status dari server.
 * Server hanya menjawab bila keduanya cocok dan tidak mengembalikan nama/nomor/alamat (lihat getStatus_ di Code.gs).
 * Daftar "Pesanan di perangkat ini" hanya berisi nomor pesanan yang disimpan di browser ini (localStorage).
 */
(function () {
  'use strict';

  const C = window.EXO_CORE;
  const form = document.querySelector('#trackForm');
  if (!C || !form) return;

  const $ = (sel) => document.querySelector(sel);
  const esc = C.escapeHtml;
  const idEl = $('#trackId'), phoneEl = $('#trackPhone'), errEl = $('#trackErr'), resEl = $('#trackResult');
  const recentEl = $('#trackRecent'), listEl = $('#trackRecentList'), btn = $('#trackBtn');
  const ORDERS_KEY = 'exoMyOrders', BUYER_KEY = 'exoBuyer';
  const ID_RE = /^EXO-\d{6}-\d{4,}$/;

  const STEPS = ['baru', 'dikonfirmasi', 'dibayar', 'dikirim', 'selesai'];
  const LABEL = { baru: 'Diterima', dikonfirmasi: 'Dikonfirmasi', dibayar: 'Dibayar', dikirim: 'Dikirim', selesai: 'Selesai', dibatalkan: 'Dibatalkan' };

  const read = (k, fb) => { try { const v = JSON.parse(window.localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } };
  const fmtTime = (iso) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(d) + ' WIB';
  };

  function showError(text) { errEl.textContent = text; errEl.hidden = !text; }

  function message(r) {
    const bill = r.bill != null ? ` Tagihan final ${C.rupiah(r.bill)} (sudah termasuk ongkir ${C.rupiah(r.ongkir)}).` : '';
    switch (r.status) {
      case 'baru': return 'Pesanan sudah tercatat. Admin akan memeriksa ketersediaan dan ongkir, lalu mengonfirmasi lewat WhatsApp.';
      case 'dikonfirmasi': {
        if (r.bill == null) return 'Pesanan dikonfirmasi. Menunggu admin mengisi ongkir; tagihan final akan muncul di sini dan di halaman Keranjang.';
        const by = r.payBy ? ` Bayar sebelum ${fmtTime(r.payBy)}; lewat batas itu pesanan dibatalkan otomatis dan stok dilepas.` : '';
        return 'Pesanan dikonfirmasi dan stok ditahan untuk Anda.' + bill + by;
      }
      case 'dibayar': return 'Pembayaran sudah diterima. Pesanan sedang disiapkan.';
      case 'dikirim': return 'Pesanan sedang dalam pengiriman.' + (r.resi ? ' Kode/resi: ' + r.resi + '.' : '');
      case 'selesai': return 'Pesanan selesai. Terima kasih sudah memesan Exobucha!';
      case 'dibatalkan': return 'Pesanan dibatalkan. Jika ini tidak sesuai, hubungi admin dengan nomor pesanan ini.';
      default: return 'Status: ' + esc(r.status);
    }
  }

  function render(r) {
    const cancelled = r.status === 'dibatalkan';
    const at = STEPS.indexOf(r.status);
    const steps = cancelled
      ? '<ol class="track-steps"><li class="is-cancel"><b>Dibatalkan</b></li></ol>'
      : '<ol class="track-steps">' + STEPS.map((s, i) => `<li class="${i < at ? 'is-done' : i === at ? 'is-now' : ''}"><b>${LABEL[s]}</b></li>`).join('') + '</ol>';
    const items = (r.items || []).map((x) => `<li>${esc(x.name)} · ${esc(C.packLabel ? C.packLabel(x.pack) : x.pack)} · ${esc(x.size)} · ${Number(x.qty) || 0} botol</li>`).join('');
    const money = [`<div><span>Subtotal</span><b>${C.rupiah(r.total)}</b></div>`];
    if (r.ongkir != null) money.push(`<div><span>Ongkir</span><b>${C.rupiah(r.ongkir)}</b></div>`, `<div class="is-total"><span>Tagihan Final</span><b>${C.rupiah(r.bill)}</b></div>`);
    const wa = C.waLink(`Halo Exobucha, saya ingin menanyakan pesanan ${r.id}.`);
    resEl.innerHTML = `<h2>Pesanan ${esc(r.id)}</h2>${steps}<p class="track-msg">${esc(message(r))}</p>` +
      (items ? `<ul class="track-items">${items}</ul>` : '') + `<div class="track-money">${money.join('')}</div>` +
      `<p><a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">Tanya Admin Lewat WhatsApp</a></p>`;
    resEl.hidden = false;
  }

  async function check(id, phoneRaw) {
    showError('');
    resEl.hidden = true;
    const sid = String(id || '').trim().toUpperCase();
    const phone = C.normalizePhone(phoneRaw);
    if (!ID_RE.test(sid)) return showError('Nomor pesanan belum benar. Contoh: EXO-261202-0001.');
    if (!phone) return showError('Nomor WhatsApp belum valid. Contoh: 08123456789.');
    const API = window.EXO_API;
    if (!C.apiUrl() || !API) return showError('Cek pesanan otomatis belum aktif. Silakan tanyakan status ke admin lewat WhatsApp.');
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Memeriksa…';
    try {
      const r = await API.getStatus(sid, phone);
      if (r && r.ok) render(r);
      else showError((r && r.error) || 'Pesanan tidak ditemukan. Periksa nomor pesanan dan nomor WhatsApp.');
    } catch (e) {
      showError('Belum bisa menghubungi server. Coba lagi sebentar lagi atau tanyakan ke admin lewat WhatsApp.');
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); check(idEl.value, phoneEl.value); });

  /* nomor pesanan yang tersimpan di perangkat ini + nomor WhatsApp yang diingat */
  const buyer = read(BUYER_KEY, null);
  const rememberedPhone = buyer && typeof buyer.phone === 'string' ? buyer.phone : '';
  if (rememberedPhone) phoneEl.value = rememberedPhone;
  const recent = read(ORDERS_KEY, []);
  const ids = (Array.isArray(recent) ? recent : []).map((x) => x && x.id).filter((x) => typeof x === 'string' && ID_RE.test(x));
  if (ids.length) {
    listEl.innerHTML = ids.map((id) => `<li><button type="button" class="link-btn" data-id="${esc(id)}">${esc(id)}</button></li>`).join('');
    recentEl.hidden = false;
    listEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]');
      if (!b) return;
      idEl.value = b.dataset.id;
      if (phoneEl.value) check(idEl.value, phoneEl.value); else phoneEl.focus();
    });
  }

  const q = new URLSearchParams(window.location.search).get('id');
  if (q && ID_RE.test(q.trim().toUpperCase())) {
    idEl.value = q.trim().toUpperCase();
    if (phoneEl.value) check(idEl.value, phoneEl.value); else phoneEl.focus();
  }
})();
