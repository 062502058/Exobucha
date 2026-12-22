/**
 * Halaman Menu: tombol kartu berubah menjadi "Pre-Order" bila stok ukuran terpilih habis; di popup detail: label stok,
 * tab Ulasan Pelanggan, dan blok informasi produk. Pengaturan ada di config.js (STOCK, LOW_STOCK, API_URL, PRODUK_INFO).
 * Stok langsung dari sheet "Katalog" menimpa STOCK statis (api.js). Backend ulasan: apps-script/.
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
  const CACHE_MS = 5 * 60 * 1000;    // ulasan yang sudah dimuat dipakai ulang selama 5 menit
  const $ = (sel, root = document) => root.querySelector(sel);
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

  /* ---------- stok di popup ---------- */
  function stockLabel(n) {
    if (n === null) return { t: 'Stok tersedia', c: 'ok' };
    if (n <= 0) return { t: 'Stok habis · bisa Pre-Order', c: 'out' };
    if (n <= (cfg.LOW_STOCK || 5)) return { t: `Stok terbatas: ${n}`, c: 'low' };
    return { t: `Stok: ${n}`, c: 'ok' };
  }
  let last = null; // detail event terakhir dari popup
  function applyStock() {
    if (!last) return;
    const line = $('#pmStock');
    if (!line) return;
    const L = stockLabel(C.stockOf(last.variant.image, last.pack, last.size));
    line.textContent = L.t;
    line.className = 'pm-stock ' + L.c;
  }

  /* ---------- Pre-Order per kartu ---------- */
  function enhance(card) {
    const v = C.findVariant(card.dataset.variant);
    const btn = card.querySelector('.kc-add');
    const sel = card.querySelector('.kc-size');
    if (!v || !btn || !sel) return;
    const n = C.stockOf(v.image, card.dataset.pack, sel.value);
    const pre = n !== null && n <= 0;
    btn.dataset.label = pre ? 'Pre-Order' : '+ Keranjang';
    if (!btn.classList.contains('done')) btn.textContent = btn.dataset.label;
    btn.classList.toggle('preorder', pre);
    btn.setAttribute('aria-label', pre ? `Pre-Order ${v.name}` : `Tambah ${v.name} ke keranjang`);
  }

  const run = () => grid.querySelectorAll('.kc').forEach(enhance);
  document.addEventListener('exo:catalog-rendered', run);
  document.addEventListener('exo:stock-updated', run);
  grid.addEventListener('change', (e) => { if (e.target.matches('.kc-size')) enhance(e.target.closest('.kc')); });
  run(); // bila katalog sudah tergambar sebelum berkas ini dimuat

  /* ---------- informasi produk / legalitas (hanya yang diisi di config.js PRODUK_INFO) ---------- */
  (function renderProductInfo() {
    const list = document.querySelector('#produkInfo');
    const info = cfg.PRODUK_INFO || {};
    if (!list) return;
    const rows = [['bpom', 'Izin Edar BPOM'], ['pirt', 'P-IRT'], ['halal', 'Halal'], ['alkohol', 'Kadar Alkohol'], ['kedaluwarsa', 'Kedaluwarsa']];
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

  /* ---------- ulasan (tab di dalam modal) ---------- */
  const TAB_LABEL = 'Ulasan Pelanggan';
  const cache = new Map();   // kunci produk -> { at, reviews }
  let current = '';
  let openedAt = 0;
  let paneReady = false;

  function ensurePane() {
    const pane = $('#pmPaneReviews');
    if (!pane || paneReady) return pane;
    pane.innerHTML =
      '<div id="rvAvg" class="rv-avg"></div><div id="rvList" class="rv-list"></div>' +
      '<form id="rvForm" class="rv-form" autocomplete="off"><strong>Tulis Ulasan</strong>' +
      '<input id="rvName" maxlength="40" placeholder="Nama Anda" aria-label="Nama Anda" required>' +
      '<div class="rv-stars" role="radiogroup" aria-label="Rating">' +
      [5, 4, 3, 2, 1].map((i) => `<input type="radio" name="rate" id="st${i}" value="${i}" required><label for="st${i}" title="${i} bintang"><span class="visually-hidden">${i} bintang</span>★</label>`).join('') +
      '</div><textarea id="rvText" maxlength="500" rows="3" placeholder="Ceritakan pengalaman Anda (maks. 500 karakter)" aria-label="Ulasan" required></textarea>' +
      '<input id="rvWeb" name="website" tabindex="-1" autocomplete="off" class="rv-hp" aria-hidden="true">' +
      '<button class="rv-submit" type="submit">Kirim Ulasan</button><p id="rvMsg" class="small" role="status"></p></form>';
    $('#rvForm').addEventListener('submit', onSubmit);
    paneReady = true;
    return pane;
  }

  function showSummary(reviews) {
    const head = $('#pmRating'), tab = $('#pmTabReviews'), avg = $('#rvAvg');
    if (!reviews || !reviews.length) {
      if (head) head.hidden = true;
      if (tab) tab.textContent = TAB_LABEL;
      if (avg) avg.textContent = '';
      return;
    }
    const mean = reviews.reduce((s, x) => s + (Number(x.rating) || 0), 0) / reviews.length;
    const rounded = Math.max(0, Math.min(5, Math.round(mean)));
    if (head) {
      head.hidden = false;
      head.innerHTML = `<span class="rv-s" aria-hidden="true">${stars(rounded)}</span> <b>${mean.toFixed(1)}</b> <span class="pm-rating-n">(${reviews.length} ulasan)</span>`;
      head.setAttribute('aria-label', `Rating ${mean.toFixed(1)} dari 5, ${reviews.length} ulasan`);
    }
    if (tab) tab.textContent = `${TAB_LABEL} (${reviews.length})`;
    if (avg) avg.innerHTML = `<span class="rv-big">${mean.toFixed(1)}</span> <span class="rv-s" aria-hidden="true">${stars(rounded)}</span> <span>dari ${reviews.length} ulasan</span>`;
  }

  function renderList(reviews) {
    const list = $('#rvList');
    if (!list) return;
    list.innerHTML = reviews.length
      ? reviews.map((x) => `<div class="rv-item"><b>${esc(x.name)}</b> <span class="rv-s" aria-label="${Math.max(0, Math.min(5, Number(x.rating) || 0))} dari 5 bintang">${stars(Math.max(0, Math.min(5, Number(x.rating) || 0)))}</span><p>${esc(x.comment)}</p></div>`).join('')
      : '<p class="small">Belum ada ulasan. Jadilah yang pertama.</p>';
  }

  async function loadReviews(v) {
    ensurePane();
    const key = v.image;
    current = key;
    const form = $('#rvForm'), list = $('#rvList');
    const msg = $('#rvMsg');
    if (msg) msg.textContent = '';
    if (form) form.reset();
    showSummary(null);
    const ep = C.apiUrl();
    if (form) form.querySelectorAll('input,textarea,button').forEach((x) => { x.disabled = !ep; });
    if (!ep) { list.innerHTML = '<p class="small">Ulasan online segera hadir.</p>'; return; }
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) { renderList(hit.reviews); showSummary(hit.reviews); return; }
    list.innerHTML = '<p class="small">Memuat ulasan…</p>';
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
    try {
      const r = await fetch(ep + '?action=list&product=' + encodeURIComponent(key), { signal: ctl.signal });
      const reviews = (await r.json()).reviews || [];
      cache.set(key, { at: Date.now(), reviews });
      if (current !== key) return;   // modal sudah berpindah ke produk lain
      renderList(reviews);
      showSummary(reviews);
    } catch (e) {
      if (current === key) list.innerHTML = '<p class="small">Ulasan belum dapat dimuat. Coba lagi nanti.</p>';
    } finally {
      clearTimeout(timer);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    const msg = $('#rvMsg'), ep = C.apiUrl();
    if (!ep) return;
    if ($('#rvWeb').value || Date.now() - openedAt < REVIEW_MIN_FILL_MS) { msg.textContent = 'Terima kasih.'; return; }
    const lk = 'rv_' + current;
    if (Date.now() - (Number(store.get(lk)) || 0) < REVIEW_COOLDOWN_MS) {
      msg.textContent = 'Anda baru saja mengirim ulasan. Coba lagi beberapa menit lagi.';
      return;
    }
    const body = {
      product: current,
      name: $('#rvName').value.trim(),
      rating: Number($('input[name=rate]:checked', e.target).value),
      comment: $('#rvText').value.trim(),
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
  }

  /* ---------- sambungan ke popup (shop.js) ---------- */
  document.addEventListener('exo:product-modal-update', (e) => {
    last = e.detail;
    applyStock();
    if (e.detail.reason === 'open' && cfg.TAMPILKAN_ULASAN) {
      openedAt = Date.now();
      loadReviews(e.detail.variant); // muat di latar agar rating bintang muncul di header popup
    }
  });
  document.addEventListener('exo:product-modal-tab', (e) => {
    if (e.detail.tab === 'reviews') openedAt = Date.now(); // jeda anti-bot dihitung sejak tab ulasan dibuka
  });
  document.addEventListener('exo:stock-updated', applyStock);
})();
