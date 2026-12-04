/**
 * Halaman Menu: render katalog dan tambah ke keranjang. Keranjang & checkout: cart.js (keranjang.html).
 * Logika (harga, validasi, pesan) ada di core.js dan diuji di tests/core.test.js.
 * Markup & nama kelas dipertahankan dari versi sebelumnya agar CSS tetap cocok.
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

  const TIER_LABEL = { original: 'Original', regular: 'Reguler', medium: 'Menengah', premium: 'Premium' };
  const GROUPS = [
    { key: 'original', title: 'Exobucha Original', desc: () => 'Rasa asli dari kulit kopi' },
    { key: 'regular', title: 'Reguler', desc: (n) => `${n} varian rasa` },
    { key: 'medium', title: 'Menengah', desc: (n) => `${n} varian rasa` },
    { key: 'premium', title: 'Premium', desc: (n) => `${n} varian rasa` }
  ];
  const DEFAULT_SIZE = { PET: '250ml', 'Kaca Soda-Lime': '750ml' };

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

  /* ---------- kartu varian ---------- */
  function cardMarkup(v) {
    const pack = activePack;
    const size = DEFAULT_SIZE[pack];
    const img = C.catalogImage(v, pack, size);
    const thumb = C.catalogImage(v, pack, size, true);
    const name = esc(v.name);
    return `<article class="menu-card variant-card" data-variant="${esc(v.name.toLowerCase())}" data-pack="${esc(pack)}">` +
      `<a class="menu-thumb" href="${img}" target="_blank" rel="noopener" title="Lihat katalog lengkap">` +
      `<img class="variant-photo" src="${thumb}" alt="Katalog Exobucha ${name}" loading="lazy" decoding="async"></a>` +
      `<div class="menu-info"><h3>${name}</h3><p class="menu-desc">${esc(v.desc)}</p>` +
      `<label class="menu-field">Ukuran<select class="variant-size">${SIZES[pack].map((s) =>
        `<option value="${s}"${s === size ? ' selected' : ''}>${s}</option>`).join('')}</select></label>` +
      `<div class="price variant-price">${C.rupiah(C.priceFor(v, size, pack))}</div>` +
      `<label class="menu-field">Jumlah<input class="variant-qty" type="number" min="1" max="${C.MAX_QTY}" value="1" inputmode="numeric"></label>` +
      `<button class="btn add-cart" type="button" aria-label="Tambah ${name} ke keranjang">+ Tambah ke keranjang</button>` +
      `<a class="stock-inquiry" href="https://wa.me/6282136148263?text=${encodeURIComponent('Halo Exobucha, saya ingin cek stok ' + v.name + ' ukuran ' + size + ' kemasan ' + pack + '. Apakah tersedia?')}" target="_blank" rel="noopener">Tanya stok via WhatsApp ↗</a></div></article>`;
  }

  /** Perbarui foto, tautan, dan harga kartu setelah ukuran diganti. */
  function refreshCard(card) {
    const v = C.findVariant(card.dataset.variant);
    const size = $('.variant-size', card).value;
    $('.variant-photo', card).src = C.catalogImage(v, card.dataset.pack, size, true); // thumbnail di kartu
    const link = $('.menu-thumb', card);
    if (link) link.href = C.catalogImage(v, card.dataset.pack, size);              // gambar penuh saat dibuka
    const price = C.priceFor(v, size, card.dataset.pack);
    $('.variant-price', card).textContent = price !== undefined ? C.rupiah(price) : 'Harga belum tersedia';
  }

  /* ---------- tampil bertahap per grup ---------- */
  // Awalnya 4 kartu; tiap klik menambah 4 kartu lagi; setelah semua tampil, tombol menjadi "Lihat lebih sedikit".
  function pageSize() {
    return 4;
  }

  function applyMore(grid, searching) {
    const step = pageSize();
    $$('.variant-group', grid).forEach((sec) => {
      const key = sec.dataset.group;
      const cards = $$('.menu-card', sec);
      const total = cards.length;
      let btn = $('.more-btn', sec);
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
        btn.className = 'more-btn';
        sec.appendChild(btn);
        btn.addEventListener('click', () => {
          const cur = shownCount.get(key) || pageSize();
          if (cur >= total) {
            shownCount.delete(key);
            applyMore(grid, false);
            sec.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
          } else {
            shownCount.set(key, cur + pageSize());
            applyMore(grid, false);
          }
        });
      }
      const left = total - limit;
      btn.setAttribute('aria-expanded', String(limit > step));
      btn.textContent = left > 0 ? `Tampilkan ${Math.min(step, left)} lagi (${left} tersisa) ↓` : 'Lihat lebih sedikit ↑';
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
    const host = $('#productDiscovery');
    if (!host) return;
    let recent = [];
    try { recent = JSON.parse(store.get(VIEW_KEY) || '[]'); } catch (e) { recent = []; }
    const candidates = recent.map((n) => C.findVariant(n)).filter(Boolean);
    const recommendations = (candidates.length ? candidates : BEST_SELLERS.map((n) => C.findVariant(n)).filter(Boolean))
      .slice(0, 3);
    const card = (v) => `<article class="discovery-card"><strong>${esc(v.name)}</strong><p>${esc(v.desc)}</p><a href="#productGrid" data-discovery="${esc(v.name.toLowerCase())}">Lihat produk →</a></article>`;
    host.innerHTML = `<section class="discovery-block"><div class="eyebrow">${candidates.length ? 'Terakhir dilihat' : 'Pilihan populer'}</div><h2>${candidates.length ? 'Lanjutkan melihat produk' : 'Anda mungkin suka'}</h2><div class="discovery-grid">${recommendations.map(card).join('')}</div></section>` +
      `<p class="related-reading">Inspirasi: <a href="artikel-panduan-memilih-rasa-untuk-pemula.html">Panduan memilih rasa</a> · <a href="artikel-cara-menikmati-exobucha.html">Cara menikmati Exobucha</a> · <a href="artikel-cara-menyimpan-exobucha.html">Cara menyimpan</a></p>`;
    host.querySelectorAll('[data-discovery]').forEach((a) => a.addEventListener('click', () => {
      const search = $('#productSearch');
      if (search && search.value) { search.value = ''; search.dispatchEvent(new Event('input')); }
      const target = document.querySelector(`.variant-card[data-variant="${CSS.escape(a.dataset.discovery)}"]`);
      if (target) target.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    }));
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
        const items = VARIANTS.filter((v) => v.category === g.key && (!q || v.name.toLowerCase().includes(q)));
        shown += items.length;
        return items.length
          ? `<section class="variant-group" data-group="${g.key}"><div class="variant-group-head"><h2>${g.title}</h2><p>${g.desc(items.length)}</p></div>` +
            `<div class="product-grid">${items.map(cardMarkup).join('')}</div></section>`
          : '';
      }).join('') || '<div class="empty">Varian tidak ditemukan. Coba kata kunci lain.</div>';
      applyMore(grid, !!q);
      liveRegion('catalogStatus').textContent = shown ? `${shown} varian ditampilkan` : 'Varian tidak ditemukan';
      document.dispatchEvent(new CustomEvent('exo:catalog-rendered'));
    };

    grid.addEventListener('change', (e) => {
      if (e.target.matches('.variant-size')) refreshCard(e.target.closest('.variant-card'));
    });

    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.add-cart');
      if (!btn) return;
      const card = btn.closest('.variant-card');
      const v = C.findVariant(card.dataset.variant);
      const size = $('.variant-size', card).value;
      if (!v || !C.addToCart(cart, v, card.dataset.pack, size, $('.variant-qty', card).value)) return;
      persist();
      announce(`${v.name} ${size} ditambahkan ke keranjang`);
    });

    // Simpan produk yang benar-benar dibuka/dipilih untuk fitur "Terakhir dilihat".
    grid.addEventListener('click', (e) => {
      const card = e.target.closest('.variant-card');
      if (!card || e.target.closest('.add-cart')) return;
      const v = C.findVariant(card.dataset.variant);
      if (!v) return;
      rememberViewed(v.name);
    });
    if (search) search.addEventListener('input', debounce(draw, 120));
    $$('.pack-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pack === activePack)));
    $$('.pack-tab').forEach((b) => b.addEventListener('click', () => {
      activePack = b.dataset.pack;
      $$('.pack-tab').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      });
      draw();
    }));

    window.addEventListener('resize', debounce(() => applyMore(grid, !!(search && search.value)), 150));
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
        `<div class="best-body"><small>${TIER_LABEL[v.category] || ''}</small><h3>${esc(v.name)}</h3><p>${esc(v.desc)}</p>` +
        `<div class="best-foot"><span>Mulai dari <strong>${C.rupiah(min)}</strong></span>` +
        `<button type="button" class="btn best-go" data-variant="${esc(v.name.toLowerCase())}" aria-label="Pilih ukuran ${esc(v.name)}">Pilih ukuran ↓</button></div></div></article>`;
    }).join('');

    box.addEventListener('click', (e) => {
      const b = e.target.closest('.best-go');
      if (!b) return;
      const search = $('#productSearch');
      const hadQuery = !!(search && search.value);
      if (hadQuery) { search.value = ''; search.dispatchEvent(new Event('input')); }
      const go = () => {
        const card = document.querySelector(`.variant-card[data-variant="${CSS.escape(b.dataset.variant)}"]`);
        if (!card) return;
        if (card.hidden) { // kartu ada di bagian grup yang belum tampil: perluas sampai kartu ini terlihat
          const sec = card.closest('.variant-group');
          const idx = Array.from(sec.querySelectorAll('.menu-card')).indexOf(card);
          shownCount.set(sec.dataset.group, idx + 1);
          applyMore($('#productGrid'), false);
        }
        card.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
        setTimeout(() => card.classList.remove('flash'), 2200);
      };
      // pencarian di-debounce: tunggu katalog digambar ulang sebelum mencari kartunya
      if (hadQuery) setTimeout(go, 160); else go();
    });
  }

  /* ---------- keranjang (tampilan lengkap ada di keranjang.html / cart.js) ---------- */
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
