/* ===== PENGATURAN EXOBUCHA (edit di sini) ===== */
window.EXO_CONFIG = {
  /* WHATSAPP: nomor tujuan checkout & formulir kritik dan saran (format internasional, tanpa +). */
  WHATSAPP: '6282136148263',
  BANK_NAME: 'BCA',
  BANK_ACCOUNT: '7851440791',
  BANK_HOLDER: 'Muhammad Akbar',
  GOOGLE_SHEET_WEBHOOK_URL: '',
  PUBLIC_SITE_URL: '',
  IMGBB_API_KEY: '',
  /* STOK. Kunci: 'kunci-varian|kemasan|ukuran' (paling spesifik), 'kunci-varian', atau '*'.
     kemasan: 'Kaca Soda-Lime' atau 'PET'; ukuran: '750ml', '100ml', dst. (kunci-varian = nama file gambar tanpa ukuran, mis. 'semangka-mint'). Ukuran 1.000ml boleh ditulis '1000ml' atau '1.000ml'.
     Angka > 0 = stok tersedia; 0 = habis, pelanggan bisa Pre-Order. Jika tidak diisi, dianggap tersedia (tanpa angka). */
  STOCK: {
    // 'semangka-mint|Kaca Soda-Lime|750ml': 12,
    // 'blackberry-mint': 0,
  },
  /* ULASAN PELANGGAN di popup produk. false = disembunyikan (tab, rating, dan formulir tidak tampil, API ulasan tidak dipanggil).
     Ubah ke true untuk menampilkannya kembali; data ulasan di Google Sheets tidak hilang. */
  TAMPILKAN_ULASAN: false,
  LOW_STOCK: 5,                 // di bawah/sama dengan angka ini tampil "Stok terbatas"
  /* BACKEND (Google Sheets): tempel URL Web App Google Apps Script (lihat apps-script/PETUNJUK.txt).
     Aktif = pesanan tercatat di sheet "Pesanan", stok diambil langsung dari sheet "Katalog", dan ulasan online jalan.
     Kosongkan untuk mematikan (situs tetap berfungsi: stok dari STOCK di atas, pesanan hanya lewat WhatsApp). */
  API_URL: '',
  /* INFORMASI PRODUK / LEGALITAS (halaman Menu). Isi HANYA data yang benar-benar Anda miliki; yang dikosongkan tidak ditampilkan.
     Contoh isian: bpom: 'MD 1234567890123', pirt: 'P-IRT No. 2123374010123-27', halal: 'Sertifikat halal No. ID...' (atau 'Dalam proses'),
     alkohol: 'kurang dari 0,5% (hasil uji lab ...)', kedaluwarsa: 'Lihat tanggal pada label botol'. */
  PRODUK_INFO: {
    bpom: '',
    pirt: '',
    halal: '',
    alkohol: '',
    kedaluwarsa: ''
  },

  /* QRIS: isi teks (payload) QRIS STATIS merchant Anda. Situs mengubahnya jadi QRIS dinamis sesuai total pesanan.
     Cara mendapatkan teks ini: pindai QRIS statis dengan pembaca QR biasa, salin hasilnya. Jangan diubah manual. */
  QRIS_PAYLOAD: '00020101021126610014COM.GO-JEK.WWW01189360091438698991920210G8698991920303UMI51440014ID.CO.QRIS.WWW0215ID10266519505070303UMI5204581253033605802ID5908Exobucha6009SUKOHARJO61055755262140703A011103621630446B7'
};
