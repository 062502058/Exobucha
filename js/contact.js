/** Halaman Kontak: formulir yang menyiapkan pesan WhatsApp. */
(function () {
  'use strict';
  const C = window.EXO_CORE;
  const form = document.querySelector('#orderForm');
  if (!C || !form) return;

  const submit = form.querySelector('button[type="submit"]');
  const msg = document.createElement('p');
  msg.className = 'form-error';
  msg.setAttribute('role', 'alert');
  msg.hidden = true;
  submit.parentNode.insertBefore(msg, submit);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (id) => (form.querySelector('#' + id)?.value || '').trim();
    const data = { nama: val('nama'), produk: val('produk'), jumlah: val('jumlah'), catatan: val('catatan') };
    if (!data.nama || !data.produk || !data.jumlah) {
      msg.textContent = 'Isi nama, produk, dan jumlah terlebih dahulu.';
      msg.hidden = false;
      return;
    }
    msg.hidden = true;
    window.open(C.waLink(C.buildInquiryMessage(data)), '_blank', 'noopener');
  });
})();
