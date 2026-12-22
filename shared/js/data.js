/**
 * Data katalog Exobucha. Edit di sini: harga, ukuran, varian rasa, deskripsi.
 * Dimuat sebelum core.js. Setelah mengubah, jalankan: npm test
 */
(function (root) {
  'use strict';

  /** Kemasan -> ukuran yang tersedia (urutan = urutan di dropdown). */
  const SIZES = {
    PET: ['100ml', '150ml', '250ml'],
    'Kaca Soda-Lime': ['100ml', '150ml', '250ml', '330ml', '500ml', '750ml', '1.000ml']
  };

  /** Nama tampilan per kategori. */
  const GRADES = {
    original: 'Exobucha Original',
    regular: 'Reguler',
    medium: 'Menengah',
    premium: 'Premium'
  };

  /** Harga (Rupiah): PRICES[kemasan][ukuran][kategori]. */
  const PRICES = {
    PET: {
      '100ml': { original: 6000, regular: 7500, medium: 8500, premium: 10000 },
      '150ml': { original: 8500, regular: 10500, medium: 12000, premium: 14000 },
      '250ml': { original: 13500, regular: 16500, medium: 19000, premium: 22000 }
    },
    'Kaca Soda-Lime': {
      '100ml': { original: 11000, regular: 13000, medium: 15000, premium: 17500 },
      '150ml': { original: 15000, regular: 18000, medium: 21000, premium: 24000 },
      '250ml': { original: 24000, regular: 28000, medium: 33000, premium: 38000 },
      '330ml': { original: 30000, regular: 36000, medium: 42000, premium: 48000 },
      '500ml': { original: 45000, regular: 54000, medium: 62000, premium: 72000 },
      '750ml': { original: 70000, regular: 83000, medium: 96000, premium: 110000 },
      '1.000ml': { original: 102000, regular: 120000, medium: 140000, premium: 160000 }
    }
  };

  /**
   * Varian rasa. `image` = bagian nama file di assets/katalog/{image}/{kaca|pet}/{ukuran}ml.webp
   * `category`: original | regular | medium | premium (menentukan harga).
   */
  const VARIANTS = [
    { name: 'Exobucha Original', category: 'original', image: 'cascara-original',
      desc: 'Exobucha rasa original dari kulit kopi (cascara). Ringan, segar, dan bersoda.' },
    { name: 'Semangka Mint', category: 'regular', image: 'semangka-mint',
      desc: 'Exobucha dengan semangka dan daun mint. Segar, manis, dan cocok diminum dingin.' },
    { name: 'Nanas Mint', category: 'regular', image: 'nanas-mint',
      desc: 'Exobucha dengan nanas dan daun mint. Asam manis tropis yang menyegarkan.' },
    { name: 'Jeruk Nipis Mint', category: 'regular', image: 'jeruk-nipis-mint',
      desc: 'Exobucha dengan jeruk nipis dan daun mint. Asam segar dan bersoda.' },
    { name: 'Apel Hijau Mint', category: 'regular', image: 'apel-hijau-mint',
      desc: 'Exobucha dengan apel hijau dan daun mint. Renyah, sedikit asam, dan segar.' },
    { name: 'Stroberi Lemon', category: 'medium', image: 'stroberi-mint',
      desc: 'Exobucha dengan stroberi dan lemon. Manis asam dengan aroma buah yang harum dan segar.' },
    { name: 'Mangga Nanas', category: 'medium', image: 'mangga-nanas',
      desc: 'Exobucha dengan mangga dan nanas. Manis, wangi, dan khas buah tropis.' },
    { name: 'Delima Jeruk Mandarin', category: 'premium', image: 'delima-jeruk-mandarin',
      desc: 'Exobucha dengan delima dan jeruk mandarin. Manis asam dengan aroma buah yang segar.' },
    { name: 'Blackberry Mint', category: 'premium', image: 'blackberry-mint',
      desc: 'Exobucha dengan blackberry dan daun mint. Rasa buah gelap yang pekat dan segar.' },
    { name: 'Raspberry Mint', category: 'premium', image: 'raspberry-mint',
      desc: 'Exobucha dengan raspberry dan daun mint. Manis asam berbuah dengan sentuhan mint.' },
    { name: 'Jeruk Manis Jahe', category: 'regular', image: 'jeruk-manis-jahe',
      desc: 'Exobucha dengan jeruk manis dan jahe. Manis segar dengan sentuhan hangat khas jahe.' },
    { name: 'Jeruk Keprok Mint', category: 'regular', image: 'jeruk-keprok-mint',
      desc: 'Exobucha dengan jeruk keprok dan daun mint. Manis asam jeruk yang cerah dengan kesan dingin dari mint.' },
    { name: 'Jeruk Bali Mint', category: 'regular', image: 'jeruk-bali-mint',
      desc: 'Exobucha dengan jeruk bali dan daun mint. Manis asam dengan sedikit getir yang segar.' },
    { name: 'Belimbing Mint', category: 'regular', image: 'belimbing-mint',
      desc: 'Exobucha dengan belimbing dan daun mint. Ringan, segar, dan sedikit asam.' },
    { name: 'Belimbing Wuluh Mint', category: 'regular', image: 'belimbing-wuluh-mint',
      desc: 'Exobucha dengan belimbing wuluh dan daun mint. Asam tegas yang segar dengan kesan dingin dari mint.' },
    { name: 'Melon Mint', category: 'regular', image: 'melon-mint',
      desc: 'Exobucha dengan melon dan daun mint. Manis lembut dan harum dengan kesan dingin dari mint.' },
    { name: 'Jambu Biji Merah Mint', category: 'regular', image: 'jambu-biji-merah-mint',
      desc: 'Exobucha dengan jambu biji merah dan daun mint. Manis lembut dengan aroma jambu yang khas.' },
    { name: 'Sirsak Lemon', category: 'regular', image: 'sirsak-lemon',
      desc: 'Exobucha dengan sirsak dan lemon. Lembut, manis asam, dan menyegarkan.' },
    { name: 'Salak Pondoh Lemon', category: 'regular', image: 'salak-pondoh-lemon',
      desc: 'Exobucha dengan salak pondoh dan lemon. Manis sepat khas salak dengan asam segar lemon.' },
    { name: 'Nanas Jahe', category: 'regular', image: 'nanas-jahe',
      desc: 'Exobucha dengan nanas dan jahe. Asam manis tropis dengan sentuhan hangat jahe.' },
    { name: 'Mangga Jahe', category: 'regular', image: 'mangga-jahe',
      desc: 'Exobucha dengan mangga dan jahe. Manis wangi dengan sentuhan hangat jahe.' },
    { name: 'Jahe Lemon', category: 'regular', image: 'jahe-lemon',
      desc: 'Exobucha dengan jahe dan lemon. Asam segar dengan sentuhan hangat jahe.' },
    { name: 'Jahe Serai', category: 'regular', image: 'jahe-serai',
      desc: 'Exobucha dengan jahe dan serai. Harum herbal dengan sentuhan hangat jahe.' },
    { name: 'Jahe Jeruk Nipis', category: 'regular', image: 'jahe-jeruk-nipis',
      desc: 'Exobucha dengan jahe dan jeruk nipis. Asam segar dengan sentuhan hangat jahe.' },
    { name: 'Jeruk Nipis Serai', category: 'regular', image: 'jeruk-nipis-serai',
      desc: 'Exobucha dengan jeruk nipis dan serai. Asam segar dengan aroma serai yang harum.' },
    { name: 'Nanas Jeruk Nipis', category: 'regular', image: 'nanas-jeruk-nipis',
      desc: 'Exobucha dengan nanas dan jeruk nipis. Asam manis tropis yang segar.' },
    { name: 'Cengkeh Jeruk Manis', category: 'medium', image: 'cengkeh-jeruk-manis',
      desc: 'Exobucha dengan cengkeh dan jeruk manis. Manis jeruk dengan aroma rempah yang hangat.' },
    { name: 'Markisa Mint', category: 'medium', image: 'markisa-mint',
      desc: 'Exobucha dengan markisa dan daun mint. Asam manis yang wangi dengan kesan dingin dari mint.' },
    { name: 'Mangga Markisa', category: 'medium', image: 'mangga-markisa',
      desc: 'Exobucha dengan mangga dan markisa. Manis tropis dengan asam markisa yang harum.' },
    { name: 'Buah Naga Lemon', category: 'medium', image: 'buah-naga-lemon',
      desc: 'Exobucha dengan buah naga dan lemon. Manis ringan dengan asam segar lemon.' },
    { name: 'Apel Hijau Kayu Manis', category: 'medium', image: 'apel-hijau-kayu-manis',
      desc: 'Exobucha dengan apel hijau dan kayu manis. Asam renyah apel dengan aroma rempah yang manis.' },
    { name: 'Pir Kayu Manis', category: 'medium', image: 'pir-kayu-manis',
      desc: 'Exobucha dengan pir dan kayu manis. Manis lembut dengan aroma kayu manis.' },
    { name: 'Apel Hijau Pir', category: 'medium', image: 'apel-hijau-pir',
      desc: 'Exobucha dengan apel hijau dan pir. Manis ringan dan renyah dengan sedikit asam.' },
    { name: 'Jahe Merah Kayu Manis', category: 'medium', image: 'jahe-merah-kayu-manis',
      desc: 'Exobucha dengan jahe merah dan kayu manis. Rasa rempah yang hangat dan harum.' },
    { name: 'Lemon Basil', category: 'medium', image: 'lemon-basil',
      desc: 'Exobucha dengan lemon dan daun basil. Asam segar dengan aroma herbal basil.' },
    { name: 'Stroberi Basil', category: 'medium', image: 'stroberi-basil',
      desc: 'Exobucha dengan stroberi dan daun basil. Manis stroberi dengan aroma herbal basil.' },
    { name: 'Lemon Vanila', category: 'medium', image: 'lemon-vanila',
      desc: 'Exobucha dengan lemon dan vanila. Asam segar lemon dengan aroma vanila yang lembut.' },
    { name: 'Telang Lemon', category: 'medium', image: 'telang-lemon',
      desc: 'Exobucha dengan bunga telang dan lemon. Asam segar yang ringan dengan tampilan bunga telang yang cantik.' },
    { name: 'Melati Apel Hijau', category: 'medium', image: 'melati-apel-hijau',
      desc: 'Exobucha dengan melati dan apel hijau. Asam renyah apel dengan aroma melati yang harum.' },
    { name: 'Rosella Mint', category: 'medium', image: 'rosella-mint',
      desc: 'Exobucha dengan rosella dan daun mint. Asam segar khas rosella dengan kesan dingin dari mint.' },
    { name: 'Leci Mint', category: 'medium', image: 'leci-mint',
      desc: 'Exobucha dengan leci dan daun mint. Manis harum leci dengan kesan dingin dari mint.' },
    { name: 'Telang Leci', category: 'medium', image: 'telang-leci',
      desc: 'Exobucha dengan bunga telang dan leci. Manis harum leci dengan tampilan bunga telang yang cantik.' },
    { name: 'Melon Leci', category: 'medium', image: 'melon-leci',
      desc: 'Exobucha dengan melon dan leci. Manis lembut dan harum.' },
    { name: 'Leci Lemon', category: 'medium', image: 'leci-lemon',
      desc: 'Exobucha dengan leci dan lemon. Manis harum leci dengan asam segar lemon.' },
    { name: 'Cranberry Jeruk Manis', category: 'premium', image: 'cranberry-jeruk-manis',
      desc: 'Exobucha dengan cranberry dan jeruk manis. Asam sepat cranberry dengan manis jeruk.' },
    { name: 'Cranberry Lemon', category: 'premium', image: 'cranberry-lemon',
      desc: 'Exobucha dengan cranberry dan lemon. Asam segar dengan karakter buah merah yang tegas.' },
    { name: 'Cranberry Mint', category: 'premium', image: 'cranberry-mint',
      desc: 'Exobucha dengan cranberry dan daun mint. Asam sepat buah merah dengan kesan dingin dari mint.' },
    { name: 'Blueberry Mint', category: 'premium', image: 'blueberry-mint',
      desc: 'Exobucha dengan blueberry dan daun mint. Manis asam buah gelap dengan kesan dingin dari mint.' },
    { name: 'Blueberry Lemon', category: 'premium', image: 'blueberry-lemon',
      desc: 'Exobucha dengan blueberry dan lemon. Manis buah gelap dengan asam segar lemon.' },
    { name: 'Apel Hijau Blueberry', category: 'premium', image: 'apel-hijau-blueberry',
      desc: 'Exobucha dengan apel hijau dan blueberry. Asam renyah apel dengan manis buah gelap.' },
    { name: 'Ceri Lemon', category: 'premium', image: 'ceri-lemon',
      desc: 'Exobucha dengan ceri dan lemon. Manis ceri dengan asam segar lemon.' },
    { name: 'Persik Lemon', category: 'premium', image: 'persik-lemon',
      desc: 'Exobucha dengan persik dan lemon. Manis lembut persik dengan asam segar lemon.' },
    { name: 'Persik Jahe', category: 'premium', image: 'persik-jahe',
      desc: 'Exobucha dengan persik dan jahe. Manis lembut persik dengan sentuhan hangat jahe.' },
    { name: 'Kiwi Mint', category: 'premium', image: 'kiwi-mint',
      desc: 'Exobucha dengan kiwi dan daun mint. Asam manis kiwi dengan kesan dingin dari mint.' },
    { name: 'Anggur Hijau Mint', category: 'premium', image: 'anggur-hijau-mint',
      desc: 'Exobucha dengan anggur hijau dan daun mint. Manis ringan dan segar.' },
    { name: 'Anggur Ungu Lemon', category: 'premium', image: 'anggur-ungu-lemon',
      desc: 'Exobucha dengan anggur ungu dan lemon. Manis anggur dengan asam segar lemon.' },
    { name: 'Murbei Mint', category: 'premium', image: 'murbei-mint',
      desc: 'Exobucha dengan murbei dan daun mint. Manis asam buah gelap dengan kesan dingin dari mint.' }
  ];

  /** Varian yang ditampilkan di bagian "Pilihan favorit" (nama harus sama persis dengan VARIANTS). */
  const BEST_SELLERS = ['Semangka Mint', 'Stroberi Lemon', 'Blackberry Mint'];

  const DATA = { SIZES, GRADES, PRICES, VARIANTS, BEST_SELLERS };
  if (typeof module === 'object' && module.exports) module.exports = DATA;
  else root.EXO_DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
