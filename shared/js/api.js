/**
 * Klien API ke Google Apps Script (apps-script/Code.gs): stok langsung + pencatatan pesanan.
 * Prinsip: situs TETAP berfungsi bila API mati/lambat/belum diatur. Semua panggilan punya batas waktu,
 * dan kegagalan tidak pernah memblokir pesanan lewat WhatsApp.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.EXO_API = api; api.autoLoad(); }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const STOCK_KEY = 'exoStock';
  const STOCK_TTL_MS = 60 * 1000;
  const STOCK_TIMEOUT_MS = 10000; // Apps Script bisa butuh 3-8 dtk saat "cold start"
  const ORDER_TIMEOUT_MS = 10000;

  const core = () => root.EXO_CORE;
  const withParam = (url, q) => url + (url.indexOf('?') === -1 ? '?' : '&') + q;

  function session() {
    try { return root.sessionStorage || null; } catch (e) { return null; }
  }

  async function fetchJson(url, options, timeoutMs) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await root.fetch(url, Object.assign({ signal: ctl.signal }, options));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function announceStock() {
    if (typeof root.document !== 'undefined' && typeof root.CustomEvent === 'function') {
      root.document.dispatchEvent(new root.CustomEvent('exo:stock-updated'));
    }
  }

  /** Terapkan stok dari cache sesi (sinkron, supaya label benar sejak render pertama). */
  function applyCachedStock() {
    const ss = session();
    if (!ss) return false;
    try {
      const c = JSON.parse(ss.getItem(STOCK_KEY) || 'null');
      if (c && c.stock && Date.now() - c.t < STOCK_TTL_MS) { core().setLiveStock(c.stock); return true; }
    } catch (e) { /* cache rusak: abaikan */ }
    return false;
  }

  /** Ambil stok dari server (kecuali cache masih segar). Mengembalikan peta stok, atau null bila API tidak diatur. */
  async function loadStock() {
    const url = core().apiUrl();
    if (!url) return null;
    if (applyCachedStock()) { announceStock(); return null; }
    const data = await fetchJson(withParam(url, 'action=stock'), {}, STOCK_TIMEOUT_MS);
    if (!data || data.ok !== true || typeof data.stock !== 'object' || data.stock === null) throw new Error('Balasan stok tidak valid');
    core().setLiveStock(data.stock);
    const ss = session();
    if (ss) { try { ss.setItem(STOCK_KEY, JSON.stringify({ t: Date.now(), stock: data.stock })); } catch (e) { /* abaikan */ } }
    announceStock();
    return data.stock;
  }

  /**
   * Kirim pesanan. Mengembalikan balasan server { ok, id, total, ... }.
   * Melempar error bila jaringan gagal/timeout (pemanggil lalu jatuh ke WhatsApp biasa).
   * Body memakai text/plain agar menjadi "simple request" (tanpa preflight CORS) yang didukung Apps Script.
   */
  async function createOrder(payload) {
    const url = core().apiUrl();
    if (!url) throw new Error('API belum diatur');
    return fetchJson(url, { method: 'POST', body: JSON.stringify(payload) }, ORDER_TIMEOUT_MS);
  }

  /** Tagihan final pesanan (total + ongkir dari admin). Melempar error bila jaringan gagal. */
  async function getBill(id, phone) {
    const url = core().apiUrl();
    if (!url) throw new Error('API belum diatur');
    return fetchJson(withParam(url, 'action=bill&id=' + encodeURIComponent(id) + '&phone=' + encodeURIComponent(phone)), {}, STOCK_TIMEOUT_MS);
  }

  /** Status pesanan (status, rincian, ongkir, resi, batas bayar) untuk halaman Cek pesanan. Melempar error bila jaringan gagal. */
  async function getStatus(id, phone) {
    const url = core().apiUrl();
    if (!url) throw new Error('API belum diatur');
    return fetchJson(withParam(url, 'action=status&id=' + encodeURIComponent(id) + '&phone=' + encodeURIComponent(phone)), {}, STOCK_TIMEOUT_MS);
  }

  function autoLoad() {
    try { applyCachedStock(); } catch (e) { /* abaikan */ }
    loadStock().catch((e) => {
      /* stok statis dari config.js tetap dipakai; tampilkan penyebab di konsol (F12) + halaman ../sistem/cek-koneksi/index.html */
      if (root.console && root.console.warn) root.console.warn('[Exobucha] Stok langsung gagal dimuat:', e && e.message, '— buka ../sistem/cek-koneksi/index.html untuk diagnosis.');
    });
  }

  return { loadStock, createOrder, getBill, getStatus, applyCachedStock, autoLoad, STOCK_KEY };
});
