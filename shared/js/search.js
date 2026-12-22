/** Halaman Pencarian: halaman + artikel (dari js/search-index.js, dibuat otomatis) + varian rasa. */
(function () {
  'use strict';
  const D = window.EXO_DATA;
  const pages = window.EXO_PAGES || [];
  const input = document.querySelector('#siteSearch');
  const results = document.querySelector('#searchResults');
  if (!D || !input || !results) return;

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const items = pages.map(([t, u, d]) => ({ t, u, d })).concat(D.VARIANTS.map((v) => ({
    t: v.name,
    u: '../../menu/index.html?q=' + encodeURIComponent(v.name),
    d: D.GRADES[v.category] + ' · lihat harga dan ukuran di Menu'
  })));

  const status = document.createElement('p');
  status.className = 'visually-hidden';
  status.setAttribute('role', 'status');
  results.before(status);

  function find() {
    const q = input.value.trim().toLowerCase();
    const hits = items.filter((p) => !q || (p.t + ' ' + p.d).toLowerCase().includes(q));
    results.innerHTML = hits.map((p) => `<a class="card" href="${esc(p.u)}"><h3>${esc(p.t)}</h3><p>${esc(p.d)}</p></a>`).join('')
      || '<p class="empty">Tidak ada hasil. Coba kata kunci lain, misalnya nama rasa atau "kombucha".</p>';
    status.textContent = hits.length ? `${hits.length} hasil` : 'Tidak ada hasil';
  }

  input.addEventListener('input', find);
  const q = new URLSearchParams(location.search).get('q');
  if (q) input.value = q;
  find();
})();
