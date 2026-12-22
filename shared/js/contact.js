/** Halaman Kontak: dua jalur terpisah — Layanan Pelanggan dan Komplain — dengan validasi, pemilih produk, dan pesan WhatsApp berbeda. */
(function () {
  'use strict';
  const C = window.EXO_CORE;
  const D = window.EXO_DATA;
  const CFG = window.EXO_CONFIG || {};
  const form = document.querySelector('#feedbackForm');
  if (!C || !form) return;

  const SELLER_WA = CFG.WHATSAPP || '6282136148263';
  const field = (id) => form.querySelector('#' + id);
  const val = (id) => (field(id)?.value || '').trim();

  const route = document.querySelector('#feedbackRoute');
  const panels = { layanan: document.querySelector('#panelLayanan'), komplain: document.querySelector('#panelKomplain') };
  const emailHint = document.querySelector('#emailHint');
  const currentRoute = () => (route.querySelector('input[name="jalur"]:checked') || {}).value || 'layanan';

  // Batas tanggal diterima: tidak boleh di masa depan
  const tgl = field('kTglTerima');
  if (tgl) {
    const t = new Date();
    tgl.max = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  }

  function applyRoute() {
    const r = currentRoute();
    route.querySelectorAll('.exo-route-card').forEach((c) => c.classList.toggle('active', c.querySelector('input').checked));
    Object.keys(panels).forEach((k) => { panels[k].hidden = k !== r; });
    if (emailHint) emailHint.textContent = r === 'komplain' ? '(wajib untuk komplain)' : '(opsional)';
    form.querySelectorAll('.exo-field-err').forEach((e) => { e.hidden = true; e.textContent = ''; });
    form.querySelectorAll('.exo-input-invalid').forEach((e) => e.classList.remove('exo-input-invalid'));
  }
  route.addEventListener('change', (e) => { if (e.target && e.target.name === 'jalur') applyRoute(); });
  applyRoute();

  // Pemilih produk visual (varian 1000ml). pre = 'l' (layanan, opsional) atau 'k' (komplain, wajib)
  function buildPicker(pre, allowGeneral) {
    const grid = document.querySelector(`#${pre}ProductGrid`);
    const search = document.querySelector(`#${pre}ProductSearch`);
    const empty = document.querySelector(`#${pre}ProductEmpty`);
    if (!grid || !D || !Array.isArray(D.VARIANTS)) return;
    const general = grid.querySelector('[data-prod="Umum"]');
    D.VARIANTS.forEach((v) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exo-fb-prod';
      btn.dataset.prod = v.name;
      const thumb = `../menu/assets/katalog/${v.image}/kaca/1000ml-sm.webp`;
      btn.innerHTML = `<img src="${thumb}" alt="${C.escapeHtml(v.name)}" loading="lazy"><span>${C.escapeHtml(v.name)}</span>`;
      grid.appendChild(btn);
    });
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        let visible = 0;
        grid.querySelectorAll('.exo-fb-prod').forEach((b) => {
          if (b.dataset.prod === 'Umum') { b.hidden = q.length > 0; return; }
          const match = !q || (b.dataset.prod || '').toLowerCase().includes(q);
          b.hidden = !match;
          if (match) visible++;
        });
        if (empty) empty.hidden = visible > 0 || !q;
      });
    }
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.exo-fb-prod');
      if (!btn) return;
      setFieldError(pre + 'Produk', '');
      if (btn.dataset.prod === 'Umum') {
        grid.querySelectorAll('.exo-fb-prod').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        return;
      }
      if (general) general.classList.remove('active');
      btn.classList.toggle('active');
      const any = grid.querySelectorAll('.exo-fb-prod.active:not([data-prod="Umum"])').length > 0;
      if (!any && general && allowGeneral) general.classList.add('active');
    });
  }
  buildPicker('l', true);
  buildPicker('k', false);
  const picked = (pre) => Array.from(document.querySelectorAll(`#${pre}ProductGrid .exo-fb-prod.active`)).map((b) => b.dataset.prod).filter((p) => p !== 'Umum');

  function setFieldError(id, msg) {
    const el = field(id);
    const errEl = document.querySelector('#err-' + id);
    if (el) el.classList.toggle('exo-input-invalid', Boolean(msg));
    if (errEl) { errEl.textContent = msg || ''; errEl.hidden = !msg; }
  }

  const reOrder = /^EXO-\d{8}-\d{3}$/i;
  const rePesan = (t, min) => t.length >= min && !/(.)\1{4,}/.test(t);

  function validate(r) {
    let firstInvalid = null;
    const check = (id, ok, msg) => {
      setFieldError(id, ok ? '' : msg);
      if (!ok && !firstInvalid) firstInvalid = field(id) || document.querySelector('#' + id);
      return ok;
    };
    const results = [];
    const email = val('email');
    results.push(check('namaPembeli', /^[A-Za-z\s]{3,}$/.test(val('namaPembeli')), 'Nama lengkap minimal 3 huruf dan hanya boleh huruf serta spasi.'));
    results.push(check('noWa', /^(08|628)\d{8,12}$/.test(val('noWa')), 'No. WhatsApp harus angka saja (10–14 digit), diawali 08 atau 628.'));
    const emailOk = r === 'komplain' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    results.push(check('email', emailOk, r === 'komplain' ? 'Email wajib diisi untuk komplain (contoh: nama@email.com).' : 'Format email tidak valid (contoh: nama@email.com).'));

    if (r === 'layanan') {
      const topik = val('lTopik'); const oid = val('lOrderId');
      results.push(check('lTopik', Boolean(topik), 'Pilih topik terlebih dahulu.'));
      const needOrder = topik === 'Status pesanan';
      results.push(check('lOrderId', needOrder ? reOrder.test(oid) : (!oid || reOrder.test(oid)), needOrder ? 'Topik Status pesanan wajib memakai ID Pesanan (format EXO-YYYYMMDD-XXX).' : 'Format ID Pesanan harus EXO-YYYYMMDD-XXX (contoh: EXO-20261217-009).'));
      results.push(check('lPesan', rePesan(val('lPesan'), 15), 'Pesan minimal 15 karakter dan tidak boleh berisi karakter berulang/acak.'));
    } else {
      results.push(check('kOrderId', reOrder.test(val('kOrderId')), 'Format ID Pesanan harus EXO-YYYYMMDD-XXX (contoh: EXO-20261217-009).'));
      const t = val('kTglTerima');
      results.push(check('kTglTerima', Boolean(t) && (!tgl || !tgl.max || t <= tgl.max), t ? 'Tanggal diterima tidak boleh di masa depan.' : 'Pilih tanggal produk diterima.'));
      results.push(check('kJenis', Boolean(val('kJenis')), 'Pilih jenis masalah terlebih dahulu.'));
      results.push(check('kProduk', picked('k').length > 0, 'Pilih minimal satu produk yang bermasalah.'));
      results.push(check('kPesan', rePesan(val('kPesan'), 20), 'Kronologi minimal 20 karakter dan tidak boleh berisi karakter berulang/acak.'));
      results.push(check('kHarapan', Boolean(val('kHarapan')), 'Pilih harapan penyelesaian.'));
    }
    if (firstInvalid && firstInvalid.focus) firstInvalid.focus({ preventScroll: false });
    return results.every(Boolean);
  }

  ['namaPembeli', 'noWa', 'email', 'lTopik', 'lOrderId', 'lPesan', 'kOrderId', 'kTglTerima', 'kJenis', 'kPesan', 'kHarapan'].forEach((id) => {
    const el = field(id);
    if (el) el.addEventListener('input', () => setFieldError(id, ''));
  });

  function refNo(prefix) {
    const d = new Date(); const p = (n) => String(n).padStart(2, '0');
    return `${prefix}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function buildMessage(r) {
    if (r === 'komplain') {
      const prods = picked('k');
      return [
        `*KOMPLAIN — EXOBUCHA*`,
        `No. Referensi: ${refNo('KMP')}`,
        `Jenis Masalah: ${val('kJenis')}`,
        `Nama: ${val('namaPembeli')}`,
        `No. WhatsApp: ${val('noWa')}`,
        `Email: ${val('email')}`,
        `No. ID Pesanan: ${val('kOrderId').toUpperCase()}`,
        `Tanggal Diterima: ${val('kTglTerima')}`,
        `Produk Bermasalah: ${prods.join(', ')}`,
        val('kKode') ? `Kode/Kedaluwarsa Label: ${val('kKode')}` : '',
        `Harapan Penyelesaian: ${val('kHarapan')}`,
        ``,
        `Kronologi:`,
        val('kPesan'),
        ``,
        `(Foto/video bukti saya lampirkan di chat ini.)`
      ].filter((x) => x !== '' || true).filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').replace(/\n{3,}/g, '\n\n');
    }
    const prods = picked('l');
    return [
      `*LAYANAN PELANGGAN — EXOBUCHA*`,
      `No. Referensi: ${refNo('LYN')}`,
      `Topik: ${val('lTopik')}`,
      `Nama: ${val('namaPembeli')}`,
      `No. WhatsApp: ${val('noWa')}`,
      val('email') ? `Email: ${val('email')}` : '',
      val('lOrderId') ? `No. ID Pesanan: ${val('lOrderId').toUpperCase()}` : '',
      prods.length ? `Produk: ${prods.join(', ')}` : '',
      ``,
      `Pesan:`,
      val('lPesan')
    ].filter((x, i) => x !== '' || i === 8 || true).filter((x, i, a) => !(x === '' && (i === 0 || a[i - 1] === ''))).join('\n');
  }

  function send(useWeb) {
    const r = currentRoute();
    if (!validate(r)) return;
    const text = buildMessage(r);
    const url = useWeb
      ? `https://web.whatsapp.com/send?phone=${SELLER_WA}&text=${encodeURIComponent(text)}`
      : `https://wa.me/${SELLER_WA}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  const webBtn = document.querySelector('#fbSubmitWebBtn');
  const appBtn = document.querySelector('#fbSubmitAppBtn');
  if (webBtn) webBtn.addEventListener('click', () => send(true));
  if (appBtn) appBtn.addEventListener('click', () => send(false));
  form.addEventListener('submit', (e) => { e.preventDefault(); send(true); });
})();
