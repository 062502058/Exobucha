/**
 * Halaman Menu: grid kartu (foto, nama, ukuran, harga, jumlah, tambah ke keranjang) + popup detail (deskripsi, stok, WhatsApp, ulasan).
 * Keranjang & checkout: cart.js (../keranjang/index.html). Logika harga/validasi/pesan: core.js.
 * Label Pre-Order di kartu, stok & ulasan di popup: extras.js.
 */
(function () {
  'use strict';

  const D = window.EXO_DATA;
  const C = window.EXO_CORE;
  if (!D || !C) return;

  const { VARIANTS, SIZES, GRADES, BEST_SELLERS } = D;
  const esc = C.escapeHtml;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const store = C.safeStorage((() => { try { return window.localStorage; } catch (e) { return null; } })());
  const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');

  const TIER_BADGE = { original: 'Cascara Series', regular: 'Reguler', medium: 'Menengah', premium: 'Premium' };
  const GROUPS = [
    { key: 'regular', cats: ['original', 'regular'], title: 'Original & Reguler', desc: (n) => `${n} varian rasa` },
    { key: 'medium', cats: ['medium'], title: 'Menengah', desc: (n) => `${n} varian rasa` },
    { key: 'premium', cats: ['premium'], title: 'Premium', desc: (n) => `${n} varian rasa` }
  ];
  const DEFAULT_SIZE = { PET: '250ml', 'Kaca Soda-Lime': '750ml' };
  const CART_URL = '../keranjang/index.html';

  let activePack = 'Kaca Soda-Lime';
  let cart = C.loadCart(store);
  const shownCount = new Map(); // grup -> jumlah kartu yang sedang ditampilkan

  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* ---------- pengumuman untuk pembaca layar ---------- */
  function liveRegion(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'visually-hidden';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }
  const announce = (text) => { liveRegion('shopLive').textContent = text; };

  /* ---------- harga ---------- */
  /** Harga terendah varian pada kemasan tertentu (untuk label "Mulai Rp ..."). */
  function minPrice(v, pack) {
    const prices = (SIZES[pack] || []).map((s) => C.priceFor(v, s, pack)).filter((p) => Number.isFinite(p));
    return prices.length ? Math.min(...prices) : undefined;
  }

  /** Ukuran awal kartu: ukuran bawaan, kecuali foto ukuran itu hanya ilustrasi; maka pakai ukuran terbesar yang punya foto asli. */
  function initialSize(v, pack) {
    const def = DEFAULT_SIZE[pack];
    if (!C.imageNote(v, pack, def)) return def;
    return [...SIZES[pack]].reverse().find((sz) => !C.imageNote(v, pack, sz)) || def;
  }

  /* ---------- kartu: foto, nama, ukuran (semua ukuran), harga, jumlah, tambah keranjang ---------- */
  function cardMarkup(v) {
    const pack = activePack;
    const size = initialSize(v, pack);
    const thumb = C.catalogImage(v, pack, size, true);
    const name = esc(v.name);
    const price = C.priceFor(v, size, pack);
    return `<article class="kc" data-variant="${esc(v.name.toLowerCase())}" data-pack="${esc(pack)}">` +
      `<button type="button" class="kc-photo" aria-haspopup="dialog" aria-label="Lihat deskripsi ${name}">` +
      `<img src="${thumb}" alt="Katalog Exobucha ${name}" loading="lazy" decoding="async">` +
      `<span class="kc-imgnote"${C.imageNote(v, pack, size) ? '' : ' hidden'}>${esc(C.imageNote(v, pack, size).replace('Foto ilustrasi ukuran', 'Ilustrasi'))}</span></button>` +
      `<div class="kc-body"><h3 class="kc-name">${name}</h3>` +
      `<label class="kc-size-wrap"><span class="visually-hidden">Ukuran ${name}</span>` +
      `<select class="kc-size" aria-label="Ukuran ${name}">${SIZES[pack].map((s) =>
        `<option value="${s}"${s === size ? ' selected' : ''}>${s}</option>`).join('')}</select></label>` +
      `<div class="kc-price">${price !== undefined ? C.rupiah(price) : 'Harga belum tersedia'}</div>` +
      `<div class="kc-buy"><div class="kc-qty" role="group" aria-label="Jumlah ${name}">` +
      `<button type="button" data-step="-1" aria-label="Kurangi jumlah">−</button>` +
      `<input class="kc-qtyin" type="number" min="1" max="${C.MAX_QTY}" value="1" inputmode="numeric" aria-label="Jumlah ${name}">` +
      `<button type="button" data-step="1" aria-label="Tambah jumlah">+</button></div>` +
      `<button class="kc-add" type="button" data-label="+ Keranjang" aria-label="Tambah ${name} ke keranjang">+ Keranjang</button></div>` +
      `<button type="button" class="kc-detail" aria-haspopup="dialog" aria-label="Detail dan tanya via WhatsApp ${name}">Detail &amp; Tanya via WhatsApp</button></div></article>`;
  }

  /** Perbarui foto, tautan, dan harga kartu setelah ukuran diganti. */
  function refreshCard(card) {
    const v = C.findVariant(card.dataset.variant);
    const size = $('.kc-size', card).value;
    $('.kc-photo img', card).src = C.catalogImage(v, card.dataset.pack, size, true);
    const note = C.imageNote(v, card.dataset.pack, size);
    const chip = $('.kc-imgnote', card);
    chip.textContent = note.replace('Foto ilustrasi ukuran', 'Ilustrasi');
    chip.hidden = !note;
    const price = C.priceFor(v, size, card.dataset.pack);
    $('.kc-price', card).textContent = price !== undefined ? C.rupiah(price) : 'Harga belum tersedia';
    $('.kc-add', card).disabled = price === undefined;
  }

  /* ---------- tampil bertahap per grup ---------- */
  /** Kartu yang tampil per grup = 2 baris penuh sesuai jumlah kolom grid saat ini (mis. 4 kolom -> 8 kartu). */
  function pageSize(grid) {
    const g = $('.kc-grid', grid);
    const cols = g ? getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length : 4;
    return Math.max(4, cols * 2);
  }

  function applyMore(grid, searching) {
    const step = pageSize(grid);
    $$('.kc-group', grid).forEach((sec) => {
      const key = sec.dataset.group;
      const cards = $$('.kc', sec);
      const total = cards.length;
      let btn = $('.kc-more', sec);
      if (total <= step || searching) { // sedikit kartu, atau sedang mencari: tampilkan semua
        cards.forEach((c) => { c.hidden = false; });
        if (btn) btn.remove();
        return;
      }
      const limit = Math.min(total, Math.max(step, shownCount.get(key) || step));
      cards.forEach((c, i) => { c.hidden = i >= limit; });
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kc-more';
        sec.appendChild(btn);
        btn.addEventListener('click', () => {
          const stepNow = pageSize(grid);
          const cur = shownCount.get(key) || stepNow;
          if (cur >= total) {
            shownCount.delete(key);
            applyMore(grid, false);
            sec.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
          } else {
            shownCount.set(key, cur + stepNow);
            applyMore(grid, false);
          }
        });
      }
      const left = total - limit;
      btn.setAttribute('aria-expanded', String(limit > step));
      btn.textContent = left > 0 ? `Tampilkan ${Math.min(step, left)} Lagi (${left} tersisa) ↓` : 'Lihat Lebih Sedikit ↑';
    });
  }

  /* ---------- personalisasi ringan berbasis browser ---------- */
  const VIEW_KEY = 'exoRecentlyViewed';
  function rememberViewed(name) {
    let list = [];
    try { list = JSON.parse(store.get(VIEW_KEY) || '[]'); } catch (e) { list = []; }
    list = [name, ...list.filter((x) => x !== name)].slice(0, 6);
    store.set(VIEW_KEY, JSON.stringify(list));
    renderDiscovery();
  }
  function renderDiscovery() {
    return;
    const host = $('#productDiscovery');
    if (!host) return;
    let recent = [];
    try { recent = JSON.parse(store.get(VIEW_KEY) || '[]'); } catch (e) { recent = []; }
    const candidates = recent.map((n) => C.findVariant(n)).filter(Boolean);
    const recommendations = (candidates.length ? candidates : BEST_SELLERS.map((n) => C.findVariant(n)).filter(Boolean))
      .slice(0, 3);
    const card = (v) => `<article class="discovery-card"><strong>${esc(v.name)}</strong><p>${esc(v.desc)}</p><a href="#productGrid" data-discovery="${esc(v.name.toLowerCase())}">Lihat Produk →</a></article>`;
    host.innerHTML = `<section class="discovery-block"><div class="eyebrow">${candidates.length ? 'Terakhir Dilihat' : 'Pilihan Populer'}</div><h2>${candidates.length ? 'Lanjutkan Melihat Produk' : 'Anda Mungkin Suka'}</h2><div class="discovery-grid">${recommendations.map(card).join('')}</div></section>` +
      `<p class="related-reading">Inspirasi: <a href="../artikel/panduan-memilih-rasa-untuk-pemula/index.html">Panduan Memilih Rasa</a> · <a href="../artikel/cara-menikmati-exobucha/index.html">Cara Menikmati Exobucha</a> · <a href="../artikel/cara-menyimpan-exobucha/index.html">Cara Menyimpan</a></p>`;
    host.querySelectorAll('[data-discovery]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      focusCard(a.dataset.discovery);
    }));
  }

  /** Gulir ke kartu varian (membuka bagian grup yang masih tersembunyi) lalu beri kilatan penanda. */
  function focusCard(name) {
    const search = $('#productSearch');
    const hadQuery = !!(search && search.value);
    if (hadQuery) { search.value = ''; search.dispatchEvent(new Event('input')); }
    const go = () => {
      const card = document.querySelector(`.kc[data-variant="${CSS.escape(name)}"]`);
      if (!card) return;
      if (card.hidden) {
        const sec = card.closest('.kc-group');
        const idx = Array.from(sec.querySelectorAll('.kc')).indexOf(card);
        shownCount.set(sec.dataset.group, idx + 1);
        applyMore($('#productGrid'), false);
      }
      card.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
      setTimeout(() => card.classList.remove('flash'), 2200);
    };
    if (hadQuery) setTimeout(go, 160); else go();
  }

  /* ======================================================================
   *  POPUP DETAIL: deskripsi, rincian, stok, Tanya Stok via WhatsApp, ulasan.
   *  Satu komponen, isinya diganti per kartu. Ukuran yang dipilih di popup ikut mengubah kartu.
   *  Stok dan ulasan diisi extras.js lewat event "exo:product-modal-update" / "exo:product-modal-tab".
   * ==================================================================== */
  const PD = { dlg: null, card: null, v: null, opener: null };
  const REVIEWS_ON = !!(window.EXO_CONFIG && window.EXO_CONFIG.TAMPILKAN_ULASAN);

  function buildDetail() {
    if (PD.dlg) return PD.dlg;
    const dlg = document.createElement('dialog');
    dlg.className = 'pm';
    dlg.id = 'productModal';
    dlg.setAttribute('aria-labelledby', 'pmTitle');
    dlg.innerHTML =
      '<div class="pm-shell">' +
        '<button type="button" class="pm-close" aria-label="Tutup">×</button>' +
        '<div class="pm-media"><div class="pm-figure"><img id="pmImg" alt="" decoding="async"><p id="pmImgNote" class="pm-imgnote" hidden></p></div></div>' +
        '<div class="pm-detail">' +
          '<div id="pmTier" class="pm-eyebrow"></div>' +
          '<h2 id="pmTitle" class="pm-title"></h2>' +
          (REVIEWS_ON ? '<div id="pmRating" class="pm-rating" hidden></div>' : '') +
          '<div id="pmPrice" class="pm-price"></div>' +
          (REVIEWS_ON
            ? '<div class="pm-tabs" role="tablist" aria-label="Informasi produk">' +
                '<button type="button" role="tab" id="pmTabDetail" class="pm-tab" data-tab="detail" aria-selected="true" aria-controls="pmPaneDetail">Deskripsi Produk</button>' +
                '<button type="button" role="tab" id="pmTabReviews" class="pm-tab" data-tab="reviews" aria-selected="false" aria-controls="pmPaneReviews" tabindex="-1">Ulasan Pelanggan</button>' +
              '</div>'
            : '<h3 class="pm-subtitle">Deskripsi Produk</h3>') +
          '<div id="pmPaneDetail" class="pm-pane">' +
            '<p id="pmDesc" class="pm-desc"></p>' +
            '<dl id="pmSpecs" class="pm-specs"></dl>' +
            '<div class="pm-field"><span class="pm-label" id="pmSizeLabel">Ukuran</span><div id="pmSizes" class="pm-chips" role="radiogroup" aria-labelledby="pmSizeLabel"></div></div>' +
            '<div class="pm-foot">' +
              '<div id="pmStock" class="pm-stock ok" role="status">Stok tersedia</div>' +
              '<a id="pmWa" class="pm-wa" href="#" target="_blank" rel="noopener">Tanya Produk via WhatsApp ↗</a>' +
              '<p class="pm-wa-hint">Ingin memastikan stok atau bertanya dulu? Chat kami, kami balas secepatnya.</p>' +
            '</div>' +
          '</div>' +
          (REVIEWS_ON ? '<div id="pmPaneReviews" class="pm-pane" role="tabpanel" aria-labelledby="pmTabReviews" hidden></div>' : '') +
        '</div>' +
      '</div>';
    document.body.appendChild(dlg);
    PD.dlg = dlg;

    // klik area gelap di luar kotak = tutup (hanya bila tombol mouse ditekan dan dilepas di area itu)
    let downOnBackdrop = false;
    dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg; });
    dlg.addEventListener('click', (e) => { if (e.target === dlg && downOnBackdrop) dlg.close(); });
    dlg.addEventListener('close', () => {
      document.documentElement.classList.remove('pm-open');
      if (PD.opener && document.contains(PD.opener)) { try { PD.opener.focus({ preventScroll: true }); } catch (e) { /* abaikan */ } }
    });
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('.pm-close')) { dlg.close(); return; }
      const sizeBtn = e.target.closest('[data-size]');
      if (sizeBtn) {
        const sel = $('.kc-size', PD.card);
        sel.value = sizeBtn.dataset.size;
        sel.dispatchEvent(new Event('change', { bubbles: true })); // kartu ikut berganti (harga, foto, label Pre-Order)
        renderDetail('change');
        return;
      }
      const tab = e.target.closest('.pm-tab');
      if (tab) setDetailTab(tab.dataset.tab);
    });
    if (REVIEWS_ON) $('.pm-tabs', dlg).addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = $('#pmTabDetail', dlg).getAttribute('aria-selected') === 'true' ? 'reviews' : 'detail';
      setDetailTab(next);
      $(`#pm${next === 'detail' ? 'TabDetail' : 'TabReviews'}`, dlg).focus();
    });
    return dlg;
  }

  function setDetailTab(name) {
    if (!REVIEWS_ON) return;
    const d = PD.dlg;
    $$('.pm-tab', d).forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    $('#pmPaneDetail', d).hidden = name !== 'detail';
    $('#pmPaneReviews', d).hidden = name !== 'reviews';
    document.dispatchEvent(new CustomEvent('exo:product-modal-tab', { detail: { tab: name, variant: PD.v } }));
  }

  function renderDetail(reason) {
    const d = PD.dlg, v = PD.v, pack = PD.card.dataset.pack;
    const size = $('.kc-size', PD.card).value;
    const price = C.priceFor(v, size, pack);
    const img = $('#pmImg', d);
    img.src = C.catalogImage(v, pack, size);
    img.alt = `Katalog Exobucha ${v.name} ${size}`;
    const note = C.imageNote(v, pack, size);
    const noteEl = $('#pmImgNote', d);
    noteEl.textContent = note ? `${note}. Foto asli ukuran ini belum tersedia.` : '';
    noteEl.hidden = !note;
    $('#pmTier', d).textContent = GRADES[v.category] || '';
    $('#pmTitle', d).textContent = v.name;
    $('#pmDesc', d).textContent = v.desc;
    $('#pmPrice', d).textContent = price !== undefined ? C.rupiah(price) : 'Harga belum tersedia';
    $('#pmSpecs', d).innerHTML =
      `<div><dt>Kategori</dt><dd>${esc(GRADES[v.category] || '')}</dd></div>` +
      `<div><dt>Kemasan</dt><dd>${esc(C.packLabel(pack))}</dd></div>` +
      '<div><dt>Bahan dasar</dt><dd>Kulit buah kopi (cascara)</dd></div>' +
      '<div><dt>Penyimpanan</dt><dd>Simpan di tempat dingin, hindari panas dan sinar matahari langsung.</dd></div>';
    $('#pmSizes', d).innerHTML = SIZES[pack].map((sz) =>
      `<button type="button" class="pm-chip" role="radio" aria-checked="${sz === size}" data-size="${esc(sz)}">${esc(sz)}</button>`).join('');
    const stock = $('#pmStock', d);
    stock.textContent = 'Stok tersedia';
    stock.className = 'pm-stock ok';
    $('#pmWa', d).href = C.waLink(`Halo Exobucha, saya ingin bertanya tentang ${v.name} ukuran ${size} kemasan ${C.packLabel(pack)}. Apakah stoknya tersedia?`);
    document.dispatchEvent(new CustomEvent('exo:product-modal-update', { detail: { reason, modal: d, variant: v, pack, size } }));
  }

  function openDetail(card, opener) {
    const v = C.findVariant(card.dataset.variant);
    if (!v) return;
    const d = buildDetail();
    PD.card = card; PD.v = v; PD.opener = opener || null;
    d.scrollTop = 0;
    $('.pm-detail', d).scrollTop = 0;
    $$('.pm-tab', d).forEach((t) => { const on = t.dataset.tab === 'detail'; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    $('#pmPaneDetail', d).hidden = false;
    if (REVIEWS_ON) $('#pmPaneReviews', d).hidden = true;
    renderDetail('open');
    if (!d.open) d.showModal();
    document.documentElement.classList.add('pm-open');
    rememberViewed(v.name);
  }

  /* ---------- katalog ---------- */
  function renderCatalog() {
    const grid = $('#productGrid');
    if (!grid) return;
    const search = $('#productSearch');

    const draw = () => {
      const q = (search ? search.value : '').trim().toLowerCase();
      let shown = 0;
      grid.innerHTML = GROUPS.map((g) => {
        const items = VARIANTS.filter((v) => g.cats.includes(v.category) && (!q || v.name.toLowerCase().includes(q)));
        shown += items.length;
        return items.length
          ? `<section class="kc-group" data-group="${g.key}"><div class="kc-group-head"><h2>${g.title}</h2><p>${g.desc(items.length)}</p></div>` +
            `<div class="kc-grid">${items.map(cardMarkup).join('')}</div></section>`
          : '';
      }).join('') || '<div class="empty">Varian tidak ditemukan. Coba kata kunci lain.</div>';
      applyMore(grid, !!q);
      liveRegion('catalogStatus').textContent = shown ? `${shown} varian ditampilkan` : 'Varian tidak ditemukan';
      document.dispatchEvent(new CustomEvent('exo:catalog-rendered'));
    };

    grid.addEventListener('change', (e) => {
      if (e.target.matches('.kc-size')) refreshCard(e.target.closest('.kc'));
      else if (e.target.matches('.kc-qtyin')) e.target.value = C.clampQty(e.target.value);
    });

    grid.addEventListener('click', (e) => {
      const card = e.target.closest('.kc');
      if (!card) return;
      const step = e.target.closest('[data-step]');
      if (step) {
        const q = $('.kc-qtyin', card);
        q.value = C.clampQty(C.clampQty(q.value) + Number(step.dataset.step));
        return;
      }
      if (e.target.closest('.kc-photo, .kc-detail')) { openDetail(card, e.target.closest('button')); return; }
      const btn = e.target.closest('.kc-add');
      if (!btn) return;
      const v = C.findVariant(card.dataset.variant);
      const size = $('.kc-size', card).value;
      const qty = C.clampQty($('.kc-qtyin', card).value);
      if (!v || !C.addToCart(cart, v, card.dataset.pack, size, qty)) return;
      persist();
      rememberViewed(v.name);
      announce(`${qty} ${v.name} ${size} ditambahkan ke keranjang`);
      btn.textContent = '✓ Ditambahkan';
      btn.classList.add('done');
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { btn.textContent = btn.dataset.label || '+ Keranjang'; btn.classList.remove('done'); }, 1400);
    });

    if (search) search.addEventListener('input', debounce(draw, 120));
    window.addEventListener('resize', debounce(() => applyMore(grid, !!(search && search.value)), 150));
    $$('.pack-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pack === activePack)));
    $$('.pack-tab').forEach((b) => b.addEventListener('click', () => {
      activePack = b.dataset.pack;
      $$('.pack-tab').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      });
      draw();
    }));
    draw();
  }

  /* ---------- best seller ---------- */
  function renderBest() {
    const box = $('#bestSellers');
    if (!box) return;
    box.innerHTML = BEST_SELLERS.map((n) => C.findVariant(n)).filter(Boolean).map((v) => {
      const min = Math.min(...Object.values(D.PRICES).flatMap((bySize) => Object.values(bySize).map((p) => p[v.category])));
      return `<article class="best-card"><span class="best-badge">Best Seller</span>` +
        `<div class="best-img"><img src="${C.catalogImage(v, 'Kaca Soda-Lime', '750ml', true)}" alt="Exobucha ${esc(v.name)}" loading="lazy" decoding="async"></div>` +
        `<div class="best-body"><small>${TIER_BADGE[v.category] || ''}</small><h3>${esc(v.name)}</h3><p>${esc(v.desc)}</p>` +
        `<div class="best-foot"><span>Mulai dari <strong>${C.rupiah(min)}</strong></span>` +
        `<button type="button" class="btn best-go" data-variant="${esc(v.name.toLowerCase())}" aria-label="Pilih ukuran ${esc(v.name)}">Pilih Ukuran ↓</button></div></div></article>`;
    }).join('');

    box.addEventListener('click', (e) => {
      const b = e.target.closest('.best-go');
      if (b) focusCard(b.dataset.variant);
    });
  }

  /* ---------- keranjang (tampilan lengkap ada di ../keranjang/index.html / cart.js) ---------- */
  function persist() {
    C.saveCart(store, cart);
    updateBar();
  }

  function updateBar() {
    const { qty, total } = C.cartTotals(cart);
    document.dispatchEvent(new CustomEvent('exo:cart-changed', { detail: { qty, total } }));
    const bar = $('#cartBar');
    if (!bar) return;
    bar.hidden = !qty;
    $('span', bar).textContent = `🛒 ${qty} item · ${C.rupiah(total)}`;
  }

  function prefillSearch() {
    const q = new URLSearchParams(location.search).get('q');
    const input = $('#productSearch');
    if (q && input) { input.value = q; input.dispatchEvent(new Event('input')); }
  }

  function init() {
    renderCatalog();
    renderBest();
    renderDiscovery();
    prefillSearch();
    updateBar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
