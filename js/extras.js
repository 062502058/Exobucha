/**
 * Halaman Menu: label stok / Pre-Order dan ulasan per produk.
 * Pengaturan ada di config.js (STOCK, LOW_STOCK, API_URL). Stok langsung dari sheet "Katalog" menimpa STOCK statis (api.js). Backend ulasan: apps-script/.
 */
(function () {
  'use strict';

  const C = window.EXO_CORE;
  const cfg = window.EXO_CONFIG || {};
  const grid = document.querySelector('#productGrid');
  if (!C || !grid) return;

  const esc = C.escapeHtml;
  const store = C.safeStorage((() => { try { return window.localStorage; } catch (e) { return null; } })());
  const REVIEW_COOLDOWN_MS = 10 * 60 * 1000;
  const REVIEW_MIN_FILL_MS = 4000;   // pengisi form yang terlalu cepat dianggap bot
  const FETCH_TIMEOUT_MS = 8000;

  /* ---------- stok & Pre-Order ---------- */
  function stockLabel(n) {
    if (n === null) return { t: 'Stok tersedia', c: 'ok' };
    if (n <= 0) return { t: 'Stok habis · bisa Pre-Order', c: 'out' };
    if (n <= (cfg.LOW_STOCK || 5)) return { t: `Stok terbatas: ${n}`, c: 'low' };
    return { t: `Stok: ${n}`, c: 'ok' };
  }

  function enhance(card) {
    const v = C.findVariant(card.dataset.variant);
    if (!v) return;
    const info = card.querySelector('.menu-info');
    const btn = card.querySelector('.add-cart');
    let line = card.querySelector('.stock-line');
    if (!line) {
      line = document.createElement('div');
      info.insertBefore(line, card.querySelector('.menu-field'));
      const r = document.createElement('button');
      r.type = 'button';
      r.className = 'review-btn';
      r.dataset.product = v.image;
      r.textContent = '★ Ulasan';
      r.setAttribute('aria-label', `Lihat dan tulis ulasan ${v.name}`);
      info.appendChild(r);
    }
    const n = C.stockOf(v.image, card.dataset.pack, card.querySelector('.variant-size').value);
    const L = stockLabel(n);
    const pre = n !== null && n <= 0;
    line.textContent = L.t;
    line.className = 'stock-line ' + L.c;
    btn.textContent = pre ? 'Pre-Order' : '+ Tambah ke keranjang';
    btn.classList.toggle('preorder', pre);
    btn.setAttribute('aria-label', pre ? `Pre-Order ${v.name}` : `Tambah ${v.name} ke keranjang`);
    const inquiry = card.querySelector('.stock-inquiry');
    if (inquiry) {
      const message = `Halo Exobucha, saya ingin cek stok ${v.name} ukuran ${card.querySelector('.variant-size').value} kemasan ${card.dataset.pack}. Apakah tersedia?`;
      inquiry.href = `https://wa.me/6282136148263?text=${encodeURIComponent(message)}`;
    }
  }

  const run = () => grid.querySelectorAll('.variant-card').forEach(enhance);
  document.addEventListener('exo:catalog-rendered', run);
  document.addEventListener('exo:stock-updated', run);
  grid.addEventListener('change', (e) => { if (e.target.matches('.variant-size')) enhance(e.target.closest('.variant-card')); });
  run(); // bila katalog sudah tergambar sebelum berkas ini dimuat

  /* ---------- informasi produk / legalitas (hanya yang diisi di config.js PRODUK_INFO) ---------- */
  (function renderProductInfo() {
    const list = document.querySelector('#produkInfo');
    const info = cfg.PRODUK_INFO || {};
    if (!list) return;
    const rows = [['bpom', 'Izin edar BPOM'], ['pirt', 'P-IRT'], ['halal', 'Halal'], ['alkohol', 'Kadar alkohol'], ['kedaluwarsa', 'Kedaluwarsa']];
    rows.slice().reverse().forEach(([key, label]) => {
      const val = String(info[key] || '').trim();
      if (!val) return;
      const row = document.createElement('div');
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = val;
      row.append(dt, dd);
      list.prepend(row);
    });
  })();

  /* ---------- ulasan ---------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'review-dialog';
  dlg.setAttribute('aria-labelledby', 'rvTitle');
  dlg.innerHTML = '<form method="dialog" class="rv-close"><button aria-label="Tutup">×</button></form>' +
    '<h3 id="rvTitle"></h3><div id="rvAvg" class="rv-avg"></div><div id="rvList" class="rv-list"></div>' +
    '<form id="rvForm" class="rv-form" autocomplete="off"><strong>Tulis ulasan</strong>' +
    '<input id="rvName" maxlength="40" placeholder="Nama Anda" aria-label="Nama Anda" required>' +
    '<div class="rv-stars" role="radiogroup" aria-label="Rating">' +
    [5, 4, 3, 2, 1].map((i) => `<input type="radio" name="rate" id="st${i}" value="${i}" required><label for="st${i}" title="${i} bintang"><span class="visually-hidden">${i} bintang</span>★</label>`).join('') +
    '</div><textarea id="rvText" maxlength="500" rows="3" placeholder="Ceritakan pengalaman Anda (maks. 500 karakter)" aria-label="Ulasan" required></textarea>' +
    '<input id="rvWeb" name="website" tabindex="-1" autocomplete="off" class="rv-hp" aria-hidden="true">' +
    '<button class="btn" type="submit">Kirim ulasan</button><p id="rvMsg" class="small" role="status"></p></form>';
  document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // klik di luar kotak = tutup

  const $in = (id) => dlg.querySelector(id);
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  let current = '';
  let openedAt = 0;

  async function openReviews(key, name) {
    current = key;
    openedAt = Date.now();
    $in('#rvTitle').textContent = 'Ulasan ' + name;
    const list = $in('#rvList'), avg = $in('#rvAvg'), form = $in('#rvForm');
    $in('#rvMsg').textContent = '';
    form.reset();
    avg.textContent = '';
    const ep = C.apiUrl();
    form.querySelectorAll('input,textarea,button').forEach((x) => { x.disabled = !ep; });
    if (!ep) {
      list.innerHTML = '<p class="small">Ulasan online segera hadir.</p>';
      dlg.showModal();
      return;
    }
    list.innerHTML = '<p class="small">Memuat ulasan…</p>';
    dlg.showModal();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
    try {
      const r = await fetch(ep + '?action=list&product=' + encodeURIComponent(key), { signal: ctl.signal });
      const reviews = (await r.json()).reviews || [];
      avg.textContent = reviews.length
        ? `${(reviews.reduce((s, x) => s + x.rating, 0) / reviews.length).toFixed(1)} ★ dari ${reviews.length} ulasan` : '';
      list.innerHTML = reviews.length
        ? reviews.map((x) => `<div class="rv-item"><b>${esc(x.name)}</b> <span class="rv-s">${stars(Math.max(0, Math.min(5, Number(x.rating) || 0)))}</span><p>${esc(x.comment)}</p></div>`).join('')
        : '<p class="small">Belum ada ulasan. Jadilah yang pertama.</p>';
    } catch (e) {
      list.innerHTML = '<p class="small">Ulasan belum dapat dimuat. Coba lagi nanti.</p>';
    } finally {
      clearTimeout(timer);
    }
  }

  grid.addEventListener('click', (e) => {
    const r = e.target.closest('.review-btn');
    if (!r) return;
    const v = C.findVariant(r.closest('.variant-card').dataset.variant);
    if (v) openReviews(r.dataset.product, v.name);
  });

  $in('#rvForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $in('#rvMsg'), ep = C.apiUrl();
    if (!ep) return;
    if ($in('#rvWeb').value || Date.now() - openedAt < REVIEW_MIN_FILL_MS) { msg.textContent = 'Terima kasih.'; return; }
    const lk = 'rv_' + current;
    if (Date.now() - (Number(store.get(lk)) || 0) < REVIEW_COOLDOWN_MS) {
      msg.textContent = 'Anda baru saja mengirim ulasan. Coba lagi beberapa menit lagi.';
      return;
    }
    const body = {
      product: current,
      name: $in('#rvName').value.trim(),
      rating: Number($in('input[name=rate]:checked').value),
      comment: $in('#rvText').value.trim(),
      website: ''
    };
    if (/https?:\/\/|www\./i.test(body.comment)) { msg.textContent = 'Tautan tidak diperbolehkan dalam ulasan.'; return; }
    try {
      await fetch(ep, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
      store.set(lk, String(Date.now()));
      e.target.reset();
      msg.textContent = 'Terima kasih! Ulasan Anda akan tampil setelah dimoderasi admin.';
    } catch (err) {
      msg.textContent = 'Gagal mengirim. Coba lagi.';
    }
  });
})();
