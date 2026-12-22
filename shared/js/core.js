/**
 * Logika inti Exobucha (tanpa DOM): harga, stok, keranjang, validasi, pesan WhatsApp.
 * Diuji di Node (tests/core.test.js) dan dipakai di browser lewat window.EXO_CORE.
 */
(function (root, factory) {
  'use strict';
  const api = factory(typeof module === 'object' && module.exports ? require('./data.js') : root.EXO_DATA);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EXO_CORE = api;
})(typeof window !== 'undefined' ? window : globalThis, function (DATA) {
  'use strict';

  const { SIZES, PRICES, VARIANTS } = DATA;
  const CART_KEY = 'exobuchaCart';
  const MAX_QTY = 99;
  const DEFAULT_WA = '6282136148263';

  const config = () => globalThis.EXO_CONFIG || {};
  /** URL Web App Google Apps Script (API_URL; REVIEW_ENDPOINT tetap dikenali untuk kompatibilitas). */
  const apiUrl = () => String(config().API_URL || config().REVIEW_ENDPOINT || '').trim();

  /* ---------- util ---------- */
  const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const rupiah = (n) => new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(n);

  const clampQty = (q) => Math.min(MAX_QTY, Math.max(1, parseInt(q, 10) || 1));
  const packLabel = (pack) => (pack === 'PET' ? 'Botol Plastik (PET)' : 'Botol Kaca Soda-Lime');

  /* ---------- katalog ---------- */
  const findVariant = (name) => {
    const n = String(name).toLowerCase();
    return VARIANTS.find((v) => v.name.toLowerCase() === n);
  };

  const priceFor = (variant, size, pack) => PRICES[pack]?.[size]?.[variant.category];

  /** Gambar katalog penuh (850 px). Dengan thumb=true: thumbnail kartu (560 px, ±35 KB), berkas berakhiran -sm.
   *  Struktur: assets/katalog/{rasa}/{kaca|pet}/{ukuran}ml.webp dan {ukuran}ml-sm.webp */
  /* Ukuran yang BELUM punya foto asli memakai foto ukuran lain sebagai ILUSTRASI (kartu dan popup memberi keterangan).
   * Kunci: 'rasa|kaca-atau-pet|ukuran'. Setelah foto aslinya ada di assets/katalog/..., hapus barisnya di sini. */
  const IMAGE_FALLBACK = {
    // contoh: 'rasa-baru|kaca|750': '330',   // foto 750 ml rasa-baru belum ada -> pakai foto 330 ml sebagai ilustrasi
  };
  const sizeNum = (size) => size.replace(/\D/g, '');
  const packDir = (pack) => (pack === 'PET' ? 'pet' : 'kaca');
  const fallbackSize = (variant, pack, size) => IMAGE_FALLBACK[`${variant.image}|${packDir(pack)}|${sizeNum(size)}`] || '';
  const catalogImage = (variant, pack, size, thumb = false) =>
    `assets/katalog/${variant.image}/${packDir(pack)}/${fallbackSize(variant, pack, size) || sizeNum(size)}ml${thumb ? '-sm' : ''}.webp`;
  /** Keterangan singkat bila foto yang tampil hanya ilustrasi ukuran lain; kosong bila foto asli. */
  const imageNote = (variant, pack, size) => {
    const f = fallbackSize(variant, pack, size);
    return f ? `Foto ilustrasi ukuran ${f} ml` : '';
  };

  /* ---------- stok (config.js -> STOCK) ---------- */
  /** Kembalikan angka stok, atau null bila tidak diatur. Ukuran "1.000ml" dan "1000ml" sama-sama dikenali. */
  function stockOf(image, pack, size) {
    const S = config().STOCK || {};
    const sizes = [size, size.replace(/\./g, '')];
    const keys = [...sizes.map((s) => `${image}|${pack}|${s}`), image, '*'];
    for (const k of keys) if (Object.prototype.hasOwnProperty.call(S, k)) return S[k];
    return null;
  }

  /** Gabungkan stok langsung dari server ke config (angka dari server menimpa angka statis yang kuncinya sama). */
  function setLiveStock(map) {
    if (!map || typeof map !== 'object') return;
    globalThis.EXO_CONFIG = globalThis.EXO_CONFIG || {};
    const clean = {};
    for (const k of Object.keys(map)) if (Number.isFinite(Number(map[k]))) clean[k] = Number(map[k]);
    globalThis.EXO_CONFIG.STOCK = Object.assign({}, globalThis.EXO_CONFIG.STOCK || {}, clean);
  }

  function isPreorder(item) {
    const v = findVariant(item.name);
    if (!v) return false;
    const n = stockOf(v.image, item.pack, item.size);
    return n !== null && n <= 0;
  }

  /* ---------- keranjang ---------- */
  /** Validasi isi keranjang dari penyimpanan: buang item tak dikenal, hitung ulang harga, batasi qty. */
  function sanitizeCart(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const x of raw) {
      if (!x || typeof x !== 'object') continue;
      const v = findVariant(x.name);
      if (!v || !SIZES[x.pack] || !SIZES[x.pack].includes(x.size)) continue;
      const price = priceFor(v, x.size, x.pack);
      if (!price) continue;
      out.push({ key: [v.name, x.pack, x.size].join('|'), name: v.name, pack: x.pack, size: x.size, price, qty: clampQty(x.qty) });
    }
    return out;
  }

  /** Penyimpanan yang tidak pernah melempar error (mode privat Safari, storage diblokir, kuota penuh). */
  function safeStorage(area) {
    return {
      get(k) { try { return area.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { area.setItem(k, v); return true; } catch (e) { return false; } },
      remove(k) { try { area.removeItem(k); } catch (e) { /* abaikan */ } }
    };
  }

  function loadCart(store) {
    try { return sanitizeCart(JSON.parse(store.get(CART_KEY) || '[]')); } catch (e) { return []; }
  }
  const saveCart = (store, cart) => store.set(CART_KEY, JSON.stringify(cart));

  function addToCart(cart, variant, pack, size, qty) {
    const price = priceFor(variant, size, pack);
    if (!price) return false;
    const key = [variant.name, pack, size].join('|');
    const line = cart.find((x) => x.key === key);
    if (line) line.qty = clampQty(line.qty + clampQty(qty));
    else cart.push({ key, name: variant.name, pack, size, price, qty: clampQty(qty) });
    return true;
  }

  function cartTotals(cart) {
    return cart.reduce((a, x) => ({ qty: a.qty + x.qty, total: a.total + x.qty * x.price }), { qty: 0, total: 0 });
  }

  /* ---------- validasi & WhatsApp ---------- */
  /**
   * Normalisasi nomor telepon. Kembalikan "08xxxxxxxxxx" (nomor Indonesia), "+<digit>" (nomor luar negeri),
   * atau null bila tidak valid.
   */
  function normalizePhone(input) {
    const s = String(input || '').trim();
    const intl = s.startsWith('+');
    let d = s.replace(/\D/g, '');
    if (!d) return null;
    if (intl && !d.startsWith('62')) return d.length >= 8 && d.length <= 15 ? '+' + d : null;
    if (d.startsWith('62')) d = '0' + d.slice(2);
    else if (d.startsWith('8')) d = '0' + d;
    return /^08\d{8,12}$/.test(d) ? d : null;
  }

  const waNumber = () => String(config().WHATSAPP || DEFAULT_WA).replace(/\D/g, '');
  const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;

  /** Kunci baris katalog (sama dengan kolom "Kunci" di sheet Katalog): varian|kemasan|ukuran. */
  function itemKey(item) {
    const v = findVariant(item.name);
    return v ? `${v.image}|${item.pack}|${item.size}` : '';
  }

  /** Muatan yang dikirim ke server. Harga TIDAK dikirim: server menghitung sendiri dari sheet Katalog. */
  function buildOrderPayload(cart, buyer, ref) {
    return {
      action: 'order', ref, website: '',
      name: buyer.name, phone: buyer.phone, address: buyer.address || '', note: buyer.note || '',
      items: cart.map((x) => ({ key: itemKey(x), qty: x.qty }))
    };
  }

  /** opts.orderId: nomor pesanan dari server. opts.serverTotal: total menurut server bila berbeda dari total keranjang. */
  function buildOrderMessage(cart, buyer, opts = {}) {
    const { total } = cartTotals(cart);
    const lines = cart.map((x) =>
      `- ${x.name}${isPreorder(x) ? ' [PRE-ORDER]' : ''} | ${packLabel(x.pack)} | ${x.size} | ${x.qty} botol | ${rupiah(x.price * x.qty)}`
    ).join('\n');
    const serverNote = opts.serverTotal !== undefined && opts.serverTotal !== total ? `Total sesuai sistem: ${rupiah(opts.serverTotal)}\n` : '';
    return 'Halo Exobucha, saya ingin checkout pesanan:\n' + (opts.orderId ? `No. Pesanan: ${opts.orderId}\n` : '') +
      `${lines}\nTotal sementara: ${rupiah(total)}\n${serverNote}` +
      `Nama: ${buyer.name}\nWhatsApp: ${buyer.phone}\nAlamat: ${buyer.address || '-'}\nCatatan: ${buyer.note || '-'}\n` +
      'Mohon konfirmasi ketersediaan/Pre-Order dan ACC pesanan.';
  }

  /** Pesan WhatsApp dari formulir Kritik dan Saran (halaman Kontak). */
  const FEEDBACK_TYPES = ['Saran', 'Kritik', 'Apresiasi'];
  const buildFeedbackMessage = (f) => {
    const jenis = FEEDBACK_TYPES.includes(f.jenis) ? f.jenis.toLowerCase() : 'masukan';
    return `Halo Exobucha, saya ingin menyampaikan ${jenis}.\n\nNama: ${f.nama}\n` +
      (f.kontak ? `Kontak: ${f.kontak}\n` : '') + `\nPesan:\n${f.pesan}\n\nTerima kasih.`;
  };

  const buildInquiryMessage = (f) =>
    `Halo Exobucha, saya ingin bertanya/memesan:\nNama: ${f.nama}\nProduk/varian: ${f.produk}\nJumlah: ${f.jumlah}\n` +
    `Catatan: ${f.catatan || '-'}\nMohon konfirmasi ketersediaan.`;


  /* ---------- QRIS dinamis ---------- */
  /** CRC16-CCITT (poly 0x1021, init 0xFFFF) sesuai standar EMVCo/QRIS. */
  function crc16(text) {
    let c = 0xFFFF;
    for (let i = 0; i < text.length; i++) {
      c ^= text.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  }

  /** Uraikan payload EMV (TLV tingkat atas) menjadi [[tag, value], ...]. Lempar error bila rusak. */
  function parseTlv(payload) {
    const out = [];
    let i = 0;
    while (i < payload.length) {
      const tag = payload.slice(i, i + 2), len = Number(payload.slice(i + 2, i + 4));
      if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || i + 4 + len > payload.length) throw new Error('Payload QRIS tidak valid');
      out.push([tag, payload.slice(i + 4, i + 4 + len)]);
      i += 4 + len;
    }
    return out;
  }

  const MAX_QRIS_AMOUNT = 999999999;

  /**
   * Ubah QRIS statis menjadi dinamis dengan nominal tertentu (Rupiah bulat):
   * tag 01 "11" -> "12", sisipkan tag 54 (nominal), hitung ulang CRC (tag 63).
   * Hanya mengubah nominal; data merchant tidak disentuh.
   */
  function buildDynamicQris(staticPayload, amount) {
    const payload = String(staticPayload || '').trim();
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1 || n > MAX_QRIS_AMOUNT) throw new RangeError('Nominal QRIS tidak valid');
    if (payload.length < 12 || crc16(payload.slice(0, -4)) !== payload.slice(-4).toUpperCase()) throw new Error('QRIS statis tidak valid (CRC tidak cocok)');
    const fields = parseTlv(payload).filter(([t]) => t !== '63' && t !== '54');
    const init = fields.find(([t]) => t === '01');
    if (!init) throw new Error('QRIS statis tidak valid (tag 01 tidak ada)');
    init[1] = '12';
    const amountField = ['54', String(n)];
    const at = fields.findIndex(([t]) => Number(t) > 54);
    fields.splice(at === -1 ? fields.length : at, 0, amountField);
    const body = fields.map(([t, v]) => t + String(v.length).padStart(2, '0') + v).join('') + '6304';
    return body + crc16(body);
  }

  /** Nama merchant (tag 59) untuk ditampilkan. */
  const qrisMerchant = (payload) => (parseTlv(payload).find(([t]) => t === '59') || [, ''])[1];

  return {
    apiUrl, setLiveStock, itemKey, buildOrderPayload,
    crc16, parseTlv, buildDynamicQris, qrisMerchant, MAX_QRIS_AMOUNT,
    MAX_QTY, CART_KEY, escapeHtml, rupiah, clampQty, packLabel, findVariant, priceFor, catalogImage, imageNote,
    stockOf, isPreorder, sanitizeCart, safeStorage, loadCart, saveCart, addToCart, cartTotals,
    normalizePhone, waLink, buildOrderMessage, buildInquiryMessage, buildFeedbackMessage, FEEDBACK_TYPES
  };
});

/* Global Video Autoplay Enforcer */
(function () {
  function enforceVideoAutoplay() {
    var videos = document.querySelectorAll('video');
    if (!videos.length) return;
    var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var v = entry.target;
          v.muted = true;
          v.play().catch(function () {});
        }
      });
    }, { threshold: 0.1 }) : null;

    videos.forEach(function (v) {
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      v.playsInline = true;
      v.defaultPlaybackRate = 1;
      v.playbackRate = 1;
      v.removeAttribute('controls');
      var tryPlay = function () { v.playbackRate = 1; v.play().catch(function () {}); };
      tryPlay();
      v.addEventListener('loadeddata', tryPlay);
      v.addEventListener('canplay', tryPlay);
      v.addEventListener('playing', function () { v.playbackRate = 1; });
      if (io) io.observe(v);
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enforceVideoAutoplay);
  } else {
    enforceVideoAutoplay();
  }
})();
