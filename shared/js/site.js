/** Perilaku yang dipakai semua halaman: navigasi, video, "baca selengkapnya", filter artikel. */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Navigasi: menu mobile yang bisa dioperasikan keyboard + penanda halaman aktif */
  function setupNav() {
    const toggle = $('.nav-toggle');
    const links = $('.nav-links');
    if (!toggle || !links) return;

    const setOpen = (open) => {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    };
    setOpen(false);
    toggle.addEventListener('click', () => setOpen(!links.classList.contains('open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('click', (e) => {
      if (links.classList.contains('open') && !links.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('open')) { setOpen(false); toggle.focus(); }
    });

    // Struktur: /{grup}/{halaman}/ (index.html). Cocokkan nama folder halaman; semua artikel -> menu "Artikel" (folder "daftar").
    const folders = (p) => p.split('/').filter(Boolean).filter((x) => !/\.html?$/.test(x));
    const here = folders(location.pathname);
    const page = here[here.length - 1] || 'beranda';
    const group = here[here.length - 2];
    const section = group === 'artikel' ? 'daftar' : page;
    $$('a', links).forEach((a) => {
      const t = folders(new URL(a.getAttribute('href') || '', location.href).pathname);
      const target = t[t.length - 1];
      if (!a.classList.contains('nav-cta') && target === section) {
        a.classList.add('active');
        a.setAttribute('aria-current', 'page');
      }
    });
  }

  /* Video autoplay: putar hanya saat terlihat; hormati "kurangi gerakan" */
  function setupVideos() {
    const videos = $$('video[autoplay]');
    if (!videos.length) return;
    if (reducedMotion()) {
      videos.forEach((v) => { v.pause(); v.removeAttribute('autoplay'); if (!v.closest('.video-box')) v.controls = true; });
      return;
    }
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => entries.forEach((x) => {
      if (x.isIntersecting) {
        if (x.target.dataset.userPaused) return; // pengguna sengaja menjeda: jangan putar otomatis
        const p = x.target.play();
        if (p && p.catch) p.catch(() => {});
      } else x.target.pause();
    }), { threshold: 0.4 });
    videos.forEach((v) => io.observe(v));
  }

  /* Kontrol video kustom (putar/jeda + suara) menggantikan kontrol bawaan browser */
  function setupVideoControls() {
    $$('.video-box').forEach((box) => {
      const video = $('video', box), play = $('.vc-play', box), sound = $('.vc-sound', box);
      if (!video || !play || !sound) return;
      const syncPlay = () => {
        play.textContent = video.paused ? '▶' : '❚❚';
        play.setAttribute('aria-label', video.paused ? 'Putar video' : 'Jeda video');
      };
      const syncSound = () => {
        sound.textContent = video.muted ? '🔇' : '🔊';
        sound.setAttribute('aria-label', video.muted ? 'Nyalakan suara' : 'Matikan suara');
      };
      // Kontrol disembunyikan; muncul saat video disentuh/diklik lalu hilang sendiri setelah 3 detik
      let hideTimer;
      const reveal = () => {
        box.classList.add('show-ctrl');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => box.classList.remove('show-ctrl'), 3000);
      };
      video.addEventListener('click', reveal);
      play.addEventListener('click', reveal);
      sound.addEventListener('click', reveal);
      play.addEventListener('click', () => {
        if (video.paused) { delete video.dataset.userPaused; const p = video.play(); if (p && p.catch) p.catch(() => {}); }
        else { video.dataset.userPaused = '1'; video.pause(); }
      });
      sound.addEventListener('click', () => { video.muted = !video.muted; syncSound(); });
      video.addEventListener('play', syncPlay);
      video.addEventListener('pause', syncPlay);
      syncPlay();
      syncSound();
    });
  }

  /* Tentang: tombol "Baca selengkapnya" */
  function setupReadMore() {
    const btn = $('.read-more-btn');
    const content = btn && document.getElementById(btn.getAttribute('aria-controls'));
    if (!btn || !content) return;
    btn.addEventListener('click', () => {
      const open = content.hidden;
      content.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? 'Tutup' : 'Baca Selengkapnya';
    });
  }

  /* Artikel: filter kategori */
  function setupArticleFilter() {
    const buttons = $$('.filter-btn');
    if (!buttons.length) return;
    const cards = $$('.article-card');
    const status = document.createElement('p');
    status.className = 'visually-hidden';
    status.setAttribute('role', 'status');
    buttons[0].closest('.filters').after(status);
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      const f = b.getAttribute('data-filter');
      let n = 0;
      cards.forEach((c) => { const show = f === 'all' || c.getAttribute('data-cat') === f; c.hidden = !show; if (show) n += 1; });
      status.textContent = `${n} artikel ditampilkan`;
    }));
  }

  /* Lencana jumlah item di tautan Keranjang (data dari localStorage, diperbarui lewat event) */
  function setupCartBadge() {
    const badge = $('.nav-cart-count');
    if (!badge) return;
    const link = badge.closest('a');
    const set = (n) => {
      badge.textContent = n;
      badge.hidden = !n;
      link.setAttribute('aria-label', n ? `Keranjang, ${n} item` : 'Keranjang');
    };
    const read = () => {
      try {
        const a = JSON.parse(localStorage.getItem('exobuchaCart') || '[]');
        return Array.isArray(a) ? a.reduce((sum, x) => sum + Math.min(99, Math.max(1, parseInt(x && x.qty, 10) || 1)), 0) : 0;
      } catch (e) { return 0; }
    };
    set(read());
    document.addEventListener('exo:cart-changed', (e) => set(e.detail.qty));
    window.addEventListener('storage', () => set(read()));
  }

  function init() { setupNav(); setupCartBadge(); setupVideos(); setupVideoControls(); setupReadMore(); setupArticleFilter(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
