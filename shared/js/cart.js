/**
 * Halaman Keranjang: daftar pesanan, ubah jumlah, checkout (catat di server + WhatsApp).
 * Data keranjang dibagi dengan halaman Menu lewat localStorage (logika di core.js).
 */
(function () {
  'use strict';

  const C = window.EXO_CORE;
  const $ = (sel, root = document) => root.querySelector(sel);
  const itemsEl = $('#cartItems');
  if (!C || !itemsEl) return;

  const esc = C.escapeHtml;
  const store = C.safeStorage((() => { try { return window.localStorage; } catch (e) { return null; } })());
  let cart = C.loadCart(store);

  function render() {
    itemsEl.innerHTML = cart.length
      ? cart.map((x, i) => {
        const name = esc(x.name);
        const v = C.findVariant ? C.findVariant(x.name) : null;
        const thumb = v && C.catalogImage ? '../menu/' + C.catalogImage(v, x.pack, x.size, true) : '';
        const imgTag = thumb ? `<img class="exo-cart-thumb" src="${thumb}" alt="${name}" loading="lazy">` : '';
        return `<div class="cart-row"><div class="exo-cart-item-info">${imgTag}<div><strong>${name}</strong>${C.isPreorder(x) ? ' <em class="po-tag">Pre-Order</em>' : ''}` +
          `<div class="small">${C.packLabel(x.pack)} · ${x.size} · ${C.rupiah(x.price)}</div></div></div>` +
          `<div class="cart-controls"><button type="button" data-dec="${i}" aria-label="Kurangi ${name}">−</button><b>${x.qty}</b>` +
          `<button type="button" data-inc="${i}" aria-label="Tambah ${name}">+</button>` +
          `<button type="button" class="remove-cart" data-del="${i}" aria-label="Hapus ${name} dari keranjang">Hapus</button></div>` +
          `<strong>${C.rupiah(x.price * x.qty)}</strong></div>`;
      }).join('')
      : '<p class="small">Keranjang masih kosong. <a href="../menu/index.html"><u>Pilih produk di Menu</u></a>.</p>';
    const { qty, total } = C.cartTotals(cart);
    const count = $('#cartCount'), totalEl = $('#cartTotal');
    if (count) count.textContent = qty;
    if (totalEl) totalEl.textContent = C.rupiah(total);
    document.dispatchEvent(new CustomEvent('exo:cart-changed', { detail: { qty, total } }));
  }

  function persist() { C.saveCart(store, cart); render(); }

  itemsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const idx = Number(b.dataset.inc ?? b.dataset.dec ?? b.dataset.del);
    if (!Number.isInteger(idx) || !cart[idx]) return;
    if (b.dataset.inc !== undefined) cart[idx].qty = C.clampQty(cart[idx].qty + 1);
    else if (b.dataset.dec !== undefined) { cart[idx].qty -= 1; if (cart[idx].qty < 1) cart.splice(idx, 1); }
    else cart.splice(idx, 1);
    persist();
  });

  // keranjang diubah di tab lain (mis. Menu terbuka di tab sebelah)
  window.addEventListener('storage', (e) => {
    if (e.key === C.CART_KEY) { cart = C.loadCart(store); render(); }
  });

  // stok langsung dari server tiba setelah render pertama: perbarui label Pre-Order
  document.addEventListener('exo:stock-updated', render);

  /* ---------- checkout: catat pesanan di server (bila API aktif), lalu buka WhatsApp ---------- */
  function makeLocalOrderId() {
    const d = new Date();
    const day = [String(d.getFullYear()).slice(-2), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('');
    const key = 'exoOrderSeq-' + day;
    let seq = 0;
    try { seq = Number(localStorage.getItem(key) || 0) + 1; localStorage.setItem(key, String(seq)); } catch (e) { seq = Math.floor(Math.random() * 900) + 100; }
    return `EXO-${day}-${String(seq).padStart(3, '0')}`;
  }

  const btn = $('#checkoutBtn');
  if (btn) {
    const mk = (id, cls, role) => {
      const el = document.createElement('p');
      el.id = id; el.className = cls; el.setAttribute('role', role); el.hidden = true;
      btn.parentNode.insertBefore(el, btn);
      return el;
    };
    const errEl = mk('checkoutMsg', 'form-error', 'alert');
    const infoEl = mk('checkoutInfo', 'form-ok', 'status');
    const showError = (text, focusEl) => { infoEl.hidden = true; errEl.textContent = text; errEl.hidden = !text; if (focusEl) focusEl.focus(); };
    const showInfo = (text, warn) => { errEl.hidden = true; infoEl.textContent = text; infoEl.className = warn ? 'form-warn' : 'form-ok'; infoEl.hidden = !text; };
    const newRef = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const labelIdle = btn.textContent;

    /* ---------- ingat data pembeli di perangkat ini (opsional, tidak dikirim ke mana pun) ---------- */
    const BUYER_KEY = 'exoBuyer', REMEMBER_KEY = 'exoRemember', ORDERS_KEY = 'exoMyOrders';
    const ls = (() => { try { return window.localStorage; } catch (e) { return null; } })();
    const readJson = (k, fallback) => { try { const v = JSON.parse(ls.getItem(k)); return v == null ? fallback : v; } catch (e) { return fallback; } };
    const writeJson = (k, v) => { try { ls.setItem(k, JSON.stringify(v)); } catch (e) { /* penyimpanan penuh/dimatikan */ } };
    const rememberEl = $('#rememberBuyer'), forgetEl = $('#forgetBuyer');
    if (ls) {
      const saved = readJson(BUYER_KEY, null);
      if (saved && typeof saved === 'object') {
        [['buyerName', 'name', 60], ['buyerPhone', 'phone', 20], ['buyerAddress', 'address', 300]].forEach(([id, k, max]) => {
          const el = $('#' + id);
          if (el && !el.value && typeof saved[k] === 'string') el.value = saved[k].slice(0, max);
        });
      }
      if (rememberEl) { let pref = null; try { pref = ls.getItem(REMEMBER_KEY); } catch (e) { /* abaikan */ } rememberEl.checked = pref !== '0'; }
    } else {
      if (rememberEl) rememberEl.closest('label').hidden = true;
      if (forgetEl) forgetEl.hidden = true;
    }
    if (forgetEl) {
      forgetEl.addEventListener('click', () => {
        try { ls.removeItem(BUYER_KEY); ls.removeItem(ORDERS_KEY); } catch (e) { /* abaikan */ }
        ['buyerName', 'buyerPhone', 'buyerAddress'].forEach((id) => { const el = $('#' + id); if (el) el.value = ''; });
        showInfo('Data tersimpan di perangkat ini sudah dihapus.');
      });
    }
    function saveBuyer(buyer) {
      if (!ls || !rememberEl) return;
      try {
        if (rememberEl.checked) { writeJson(BUYER_KEY, { name: buyer.name, phone: buyer.phone, address: buyer.address }); ls.setItem(REMEMBER_KEY, '1'); }
        else { ls.removeItem(BUYER_KEY); ls.setItem(REMEMBER_KEY, '0'); }
      } catch (e) { /* abaikan */ }
    }
    function saveOrderId(id) {
      if (!ls) return;
      const list = readJson(ORDERS_KEY, []);
      const next = [{ id: String(id), t: Date.now() }].concat((Array.isArray(list) ? list : []).filter((x) => x && x.id !== id)).slice(0, 10);
      writeJson(ORDERS_KEY, next);
    }

    btn.addEventListener('click', async () => {
      if (!cart.length) return showError('Keranjang masih kosong. Pilih produk di halaman Menu.');
      const nameEl = $('#buyerName'), phoneEl = $('#buyerPhone');
      const name = nameEl.value.trim();
      if (!name) return showError('Isi nama pemesan terlebih dahulu.', nameEl);
      const phone = C.normalizePhone(phoneEl.value);
      if (!phone) return showError('Nomor WhatsApp belum valid. Contoh: 08123456789.', phoneEl);
      showError('');
      const buyer = { name, phone, address: $('#buyerAddress').value.trim(), note: $('#buyerNote').value.trim() };
      saveBuyer(buyer);

      const localOrderId = makeLocalOrderId();
      const API = window.EXO_API;
      if (!C.apiUrl() || !API) { // tanpa backend: nomor lokal untuk referensi chat, bukan nomor server
        window.open(C.waLink(C.buildOrderMessage(cart, buyer, { orderId: localOrderId })), '_blank', 'noopener');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Memproses…';
      // Buka tab SEKARANG (masih di dalam klik pengguna) agar tidak diblokir; isinya diisi setelah server menjawab.
      const tab = window.open('', '_blank');
      if (tab) tab.opener = null;
      let order = null;
      try {
        const r = await API.createOrder(C.buildOrderPayload(cart, buyer, newRef()));
        if (r && r.ok) order = r;
      } catch (e) { /* jaringan/timeout: lanjut ke WhatsApp tanpa nomor pesanan */ }

      const link = C.waLink(C.buildOrderMessage(cart, buyer, order ? { orderId: order.id, serverTotal: order.total } : { orderId: localOrderId }));
      if (tab) tab.location.href = link; else window.location.href = link;
      btn.disabled = false;
      btn.textContent = labelIdle;

      if (order) {
        saveOrderId(order.id);
        try { sessionStorage.setItem('exoLastOrder', JSON.stringify({ id: order.id, total: order.total, cartTotal: C.cartTotals(cart).total, phone })); } catch (e) { /* abaikan */ }
        document.dispatchEvent(new CustomEvent('exo:order-created', { detail: { id: order.id, total: order.total, cartTotal: C.cartTotals(cart).total, phone } }));
        const sum = C.cartTotals(cart).total;
        const extraNote = order.total !== sum ? ` Harga diperbarui: total sesuai sistem ${C.rupiah(order.total)}.` : '';
        const check = order.check && order.check.length ? ' Ada item Pre-Order/stok terbatas, admin akan mengonfirmasi.' : '';
        showInfo(`Pesanan ${order.id} tercatat. Lanjutkan di WhatsApp; bayar lewat QRIS setelah admin mengonfirmasi.${extraNote}${check}`, !!(extraNote || check));
        const trackLink = document.createElement('a');
        trackLink.href = 'cek-pesanan.html?id=' + encodeURIComponent(order.id);
        trackLink.textContent = 'Cek Status Pesanan';
        infoEl.append(' ', trackLink);
      } else {
        showInfo('Pesanan dikirim lewat WhatsApp, tetapi belum tercatat otomatis. Admin tetap akan memprosesnya dari chat.', true);
      }
    });
  }

  render();
})();
