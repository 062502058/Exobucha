/**
 * Exobucha 5-Stage Cart, Checkout, Google Sheets Webhook & Official Receipt
 */
(function () {
  'use strict';

  const C = window.EXO_CORE;
  const CFG = window.EXO_CONFIG || {};
  if (!C) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const store = C.safeStorage((() => { try { return window.localStorage; } catch (e) { return null; } })());
  const SELLER_WA = CFG.WHATSAPP || '6282136148263';
  const WEBHOOK = CFG.GOOGLE_SHEET_WEBHOOK_URL || '';

  const STATE_KEY = 'exobucha_checkout_state';
  let currentOrder = null;
  let activeStep = 1;

  function saveCheckoutState(stepOverride) {
    try {
      const step = stepOverride || activeStep || 1;
      const state = {
        paymentMode: getPaymentType() === 'Tunai' ? 'tunai' : 'non-tunai',
        currentStep: step,
        orderId: (currentOrder && currentOrder.orderId) || '',
        customerData: {
          name: ($('#buyerName') && $('#buyerName').value) || '',
          whatsapp: ($('#buyerPhone') && $('#buyerPhone').value) || '',
          deliveryMethod: ($('#pickupToggle') && $('#pickupToggle').checked) ? 'pickup' : 'courier',
          address: ($('#buyerAddress') && $('#buyerAddress').value) || '',
          notes: ($('#buyerNote') && $('#buyerNote').value) || ''
        },
        confirmationData: {
          senderName: ($('#paySenderName') && $('#paySenderName').value) || '',
          method: ($('#payMethodSelect') && $('#payMethodSelect').value) || 'QRIS',
          amountPaid: ($('#payAmount') && $('#payAmount').value) || '',
          transferTime: ($('#payTime') && $('#payTime').value) || ''
        },
        cartSnapshot: currentOrder || null
      };
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) { /* ignore */ }
  }

  function clearCheckoutState() {
    try { localStorage.removeItem(STATE_KEY); } catch (e) { /* ignore */ }
  }

  function formatRp(n) {
    return 'Rp ' + Math.max(0, Math.round(Number(n) || 0)).toLocaleString('id-ID');
  }

  function makeOrderId() {
    const d = new Date();
    const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const key = 'exoSeq-' + ymd;
    let seq = 1;
    try {
      seq = Number(localStorage.getItem(key) || 0) + 1;
      localStorage.setItem(key, String(seq));
    } catch (e) { /* ignore */ }
    return `EXO-${ymd}-${String(seq).padStart(3, '0')}`;
  }

  function getPublicBaseUrl() {
    if (CFG.PUBLIC_SITE_URL) return CFG.PUBLIC_SITE_URL.replace(/\/$/, '');
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return window.location.origin + window.location.pathname;
    }
    return '';
  }

  function saveOrderLocal(order) {
    if (!order || !order.orderId) return;
    try { localStorage.setItem('exoOrder:' + order.orderId, JSON.stringify(order)); } catch (e) { /* ignore */ }
  }

  async function loadOrderById(orderId) {
    if (!orderId) return null;
    try {
      const raw = localStorage.getItem('exoOrder:' + orderId);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    if (WEBHOOK) {
      try {
        const res = await fetch(`${WEBHOOK}?orderId=${encodeURIComponent(orderId)}`);
        const json = await res.json();
        if (json && json.ok && json.order) return json.order;
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function postToSheet(payload) {
    saveOrderLocal(payload);
    if (!WEBHOOK) return;
    try {
      fetch(WEBHOOK, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (e) { /* ignore */ }
  }

  function getPaymentType() {
    const checked = document.querySelector('input[name="paymentType"]:checked');
    return checked ? checked.value : 'Non-Tunai';
  }

  function renderStepper(activeStep) {
    const stepper = $('#exoStepper');
    if (!stepper) return;
    const isCash = getPaymentType() === 'Tunai';
    const labels = isCash
      ? ['1. Keranjang & Data', '2. Kirim Pesanan ke WA', '3. Selesai']
      : ['1. Keranjang & Data', '2. Pembayaran', '3. Formulir Konfirmasi', '4. Selesai'];
    stepper.style.gridTemplateColumns = `repeat(${labels.length}, 1fr)`;
    stepper.innerHTML = labels.map((lbl, idx) => {
      const n = idx + 1;
      const cls = n < activeStep ? 'done' : (n === activeStep ? 'active' : '');
      const title = n < activeStep ? 'Klik untuk kembali ke tahap ini' : (n === activeStep ? 'Tahap aktif' : 'Selesaikan tahap sebelumnya terlebih dahulu');
      return `<div class="exo-step-pill ${cls}" data-step="${n}" title="${title}" aria-disabled="${n > activeStep}">${lbl}</div>`;
    }).join('');
    stepper.querySelectorAll('.exo-step-pill.done').forEach((pill) => {
      pill.addEventListener('click', () => {
        const target = Number(pill.dataset.step);
        if (target >= 1 && target < activeStep) {
          setStage(target);
        }
      });
    });
  }

  function setStage(step, stepperStep) {
    activeStep = step;
    [1, 2, 3, 4, 5].forEach((n) => {
      const el = $('#stage' + n);
      if (el) el.hidden = n !== step;
    });
    const payBar = $('#paymentTypeBar');
    if (payBar) payBar.hidden = step !== 1;
    const isCash = getPaymentType() === 'Tunai';
    const s1Eye = $('#stage1Eyebrow');
    if (s1Eye) s1Eye.textContent = isCash ? 'Tahap 1 dari 3' : 'Tahap 1 dari 4';
    const s4Eye = $('#stage4Eyebrow');
    if (s4Eye) s4Eye.textContent = isCash ? 'Tahap 3 dari 3' : 'Tahap 4 dari 4';
    renderStepper(stepperStep || step);
    saveCheckoutState(step);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderOfficialReceipt(data, ongkirOverride) {
    const ongkir = Number(ongkirOverride !== undefined ? ongkirOverride : (data.shipping || 0));
    const total = Number(data.subtotal || 0) + ongkir;
    const lines = [
      '==================================',
      '           EXOBUCHA BAR           ',
      '   Kombucha Kulit Kopi • Sukoharjo',
      '==================================',
      `ID Pesanan  : ${data.orderId || '-'}`,
      `Pemesan     : ${data.name || '-'}`,
      `WhatsApp    : ${data.phone || '-'}`,
      `Pengiriman  : ${data.delivery || '-'}`,
      data.address ? `Alamat      : ${data.address}` : null,
      '----------------------------------',
      'RINCIAN PRODUK:',
      data.itemsText || '-',
      '----------------------------------',
      `Subtotal    : ${formatRp(data.subtotal)}`,
      `Ongkir      : ${formatRp(ongkir)}`,
      `TOTAL       : ${formatRp(total)}`,
      `Pembayaran  : ${data.paymentMethod || '-'}`,
      data.senderName ? `Pengirim    : ${data.senderName}` : null,
      data.paidAmount ? `Dibayar     : ${formatRp(data.paidAmount)}` : null,
      'STATUS      : LUNAS / TERVERIFIKASI',
      '==================================',
      'Terima kasih telah memesan Exobucha!'
    ];
    const el = $('#officialReceiptText');
    if (el) el.textContent = lines.filter(Boolean).join('\n');
  }

  function syncEmptyCartGuard() {
    const cart = C.loadCart(store);
    const form = $('#stage1Form');
    const btn = $('#stage1SubmitBtn');
    const empty = !cart.length;
    if (form) form.hidden = empty;
    if (btn) btn.disabled = empty;
  }

  document.addEventListener('exo:cart-changed', syncEmptyCartGuard);
  syncEmptyCartGuard();

  const keranjangGmapsLink = $('#keranjangGmapsLink');
  const buyerAddrEl = $('#buyerAddress');
  if (keranjangGmapsLink && buyerAddrEl) {
    buyerAddrEl.addEventListener('input', () => {
      const q = buyerAddrEl.value.trim();
      keranjangGmapsLink.href = q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : 'https://www.google.com/maps';
    });
  }

  const pickupEl = $('#pickupToggle');
  if (pickupEl) {
    pickupEl.addEventListener('change', () => {
      const wrap = $('#addressWrap');
      if (wrap) wrap.hidden = pickupEl.checked;
    });
  }

  // Payment Type Selector in Stage 1
  const s1Btn = $('#stage1SubmitBtn');
  document.querySelectorAll('input[name="paymentType"]').forEach((r) => {
    r.addEventListener('change', () => {
      const isCash = getPaymentType() === 'Tunai';
      if (s1Btn) s1Btn.textContent = isCash ? 'Kirim Pesanan Tunai Langsung ke WA' : 'Kirim Pesanan & Tanya Ongkir via WhatsApp';
      const s1Eye = $('#stage1Eyebrow');
      if (s1Eye) s1Eye.textContent = isCash ? 'Tahap 1 dari 3' : 'Tahap 1 dari 4';
      renderStepper(1);
    });
  });

  // Stage 1 Submit
  if (s1Btn) {
    s1Btn.addEventListener('click', () => {
      const cart = C.loadCart(store);
      if (!cart.length) return alert('Keranjang masih kosong.');
      const name = ($('#buyerName').value || '').trim();
      const phone = C.normalizePhone($('#buyerPhone').value || '');
      if (!name || !phone) return alert('Isi Nama Lengkap dan No. WhatsApp yang valid.');

      const isPickup = pickupEl && pickupEl.checked;
      const address = isPickup ? 'Ambil di Tempat (Sukoharjo)' : (($('#buyerAddress').value || '').trim() || '-');
      const note = ($('#buyerNote').value || '').trim();
      const { total: subtotal } = C.cartTotals(cart);
      const itemsText = cart.map((x) => `• ${x.name} (${C.packLabel(x.pack)} ${x.size}) x${x.qty} = ${formatRp(x.price * x.qty)}`).join('\n');
      const orderId = makeOrderId();
      const isCash = getPaymentType() === 'Tunai';

      currentOrder = {
        orderId, name, phone,
        delivery: isPickup ? 'Ambil di Tempat (Sukoharjo)' : 'Kurir',
        address, note, itemsText, subtotal, shipping: 0,
        paymentMethod: isCash ? 'Tunai' : '',
        status: isCash ? 'Menunggu Pembayaran Tunai' : 'Tahap 1 - Konfirmasi Ongkir'
      };

      postToSheet({ ...currentOrder, stage: isCash ? 'Tunai - Kirim ke WA' : 'Stage 1' });

      if (isCash) {
        const waMsg = [
          `KONFIRMASI PESANAN TUNAI — EXOBUCHA`,
          `ID Pesanan: ${orderId}`,
          `Nama: ${name}`,
          `No. WA: ${phone}`,
          `Pengiriman: ${currentOrder.delivery}${!isPickup ? ` (${address})` : ''}`,
          `Rincian:\n${itemsText}`,
          `Subtotal: ${formatRp(subtotal)}`,
          `Metode Bayar: Tunai`
        ].join('\n');
        window.open(`https://wa.me/${SELLER_WA}?text=${encodeURIComponent(waMsg)}`, '_blank', 'noopener');
        setStage(4, 3);
        return;
      }

      const waMsg = [
        `*PESANAN BARU EXOBUCHA*`,
        `ID Pesanan: ${orderId}`,
        `Nama: ${name}`,
        `WhatsApp: ${phone}`,
        `Pengiriman: ${currentOrder.delivery}`,
        !isPickup ? `Alamat: ${address}` : null,
        note ? `Catatan: ${note}` : null,
        ``,
        `*Rincian Produk:*`,
        itemsText,
        `Subtotal: ${formatRp(subtotal)}`,
        `Ongkir: Mohon konfirmasi ongkirnya ya kak.`
      ].filter(Boolean).join('\n');

      window.open(`https://wa.me/${SELLER_WA}?text=${encodeURIComponent(waMsg)}`, '_blank', 'noopener');

      if ($('#stage2OrderId')) $('#stage2OrderId').textContent = orderId;
      if ($('#stage2Subtotal')) $('#stage2Subtotal').textContent = formatRp(subtotal);
      setStage(2);
    });
  }

  // Stage 2: Copy BCA & Advance
  const copyBcaBtn = $('#copyBcaBtn');
  if (copyBcaBtn) {
    copyBcaBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(CFG.BANK_ACCOUNT || '7851440791');
        copyBcaBtn.textContent = 'Tersalin!';
        setTimeout(() => { copyBcaBtn.textContent = 'Salin No. Rekening'; }, 1800);
      } catch (e) { /* ignore */ }
    });
  }

  const toStage3Btn = $('#toStage3Btn');
  if (toStage3Btn) {
    toStage3Btn.addEventListener('click', () => {
      if (currentOrder) {
        if ($('#payOrderId')) $('#payOrderId').value = currentOrder.orderId;
        if ($('#payItemsSummary')) $('#payItemsSummary').value = currentOrder.itemsText;
      }
      setStage(3);
    });
  }

  // Stage 2: Direct Tunai (Cash) Flow — clean WA message, no URL
  const cashDirectBtn = $('#cashDirectBtn');
  if (cashDirectBtn) {
    cashDirectBtn.addEventListener('click', () => {
      const orderData = {
        ...(currentOrder || {}),
        orderId: (currentOrder && currentOrder.orderId) || makeOrderId(),
        paymentMethod: 'Tunai (Bayar Langsung)',
        status: 'Menunggu Pembayaran Tunai'
      };
      currentOrder = orderData;
      postToSheet({ ...orderData, stage: 'Stage 2 - Tunai (Bayar Langsung)' });

      const waMsg = [
        `KONFIRMASI PESANAN TUNAI — EXOBUCHA`,
        `ID Pesanan: ${orderData.orderId}`,
        `Nama: ${orderData.name || '-'}`,
        `No. WA: ${orderData.phone || '-'}`,
        `Pengiriman: ${orderData.delivery || '-'} (${orderData.address || '-'})`,
        `Rincian: ${orderData.itemsText || '-'}`,
        `Subtotal: ${formatRp(orderData.subtotal || 0)}`,
        `Metode Bayar: Tunai (Bayar Langsung)`
      ].join('\n');

      window.open(`https://wa.me/${SELLER_WA}?text=${encodeURIComponent(waMsg)}`, '_blank', 'noopener');
      const cashNote = $('#stage4CashNote');
      if (cashNote) cashNote.hidden = false;
      const openVerifyBtn = $('#openSellerVerifyBtn');
      if (openVerifyBtn) {
        openVerifyBtn.hidden = false;
        openVerifyBtn.onclick = () => {
          window.location.href = `${window.location.pathname}?verify=${encodeURIComponent(orderData.orderId)}`;
        };
      }
      renderOfficialReceipt(orderData, 0);
      setStage(4);
    });
  }

  // Stage 3: Local Proof Preview Only
  const proofInput = $('#payProofInput');
  const proofPreview = $('#payProofPreview');
  if (proofInput && proofPreview) {
    proofInput.addEventListener('change', () => {
      const f = proofInput.files && proofInput.files[0];
      if (!f) { proofPreview.style.display = 'none'; return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        proofPreview.src = ev.target.result;
        proofPreview.style.display = 'block';
      };
      reader.readAsDataURL(f);
    });
  }

  function formatTransferTime(raw) {
    if (!raw) return '-';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw.replace('T', ' ');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }

  async function uploadProofToImgBB(file, apiKey) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 1200;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
    const formData = new FormData();
    formData.append('image', base64);
    const res = await fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      body: formData
    });
    const json = await res.json();
    if (json && json.success && json.data && json.data.url) {
      return json.data.url;
    }
    throw new Error('ImgBB upload failed');
  }

  async function handleStage3Submit(useWeb, activeBtn) {
    const senderName = ($('#paySenderName').value || '').trim();
    const paymentMethod = $('#payMethodSelect').value;
    const paidAmount = Number($('#payAmount').value || 0);
    const transferTime = $('#payTime').value;
    if (!senderName || !paidAmount || !transferTime) {
      return alert('Lengkapi Nama Pengirim, Total Nominal Dibayar, dan Waktu Transfer.');
    }

    const orderData = {
      ...(currentOrder || {}),
      orderId: ($('#payOrderId').value || '').trim() || makeOrderId(),
      itemsText: ($('#payItemsSummary').value || '').trim(),
      senderName, paymentMethod, paidAmount, transferTime,
      status: 'Menunggu Verifikasi Transfer'
    };
    currentOrder = orderData;

    postToSheet({
      ...orderData,
      stage: 'Stage 3 - Menunggu Verifikasi Transfer'
    });

    const imageFile = proofInput && proofInput.files && proofInput.files[0];
    let proofUrl = '';
    const imgbbKey = (CFG.IMGBB_API_KEY || '').trim();
    if (imageFile && imgbbKey && activeBtn) {
      const origLabel = activeBtn.textContent;
      activeBtn.disabled = true;
      activeBtn.textContent = 'Mengunggah bukti...';
      try {
        proofUrl = await uploadProofToImgBB(imageFile, imgbbKey);
      } catch (e) { /* fallback gracefully */ }
      activeBtn.disabled = false;
      activeBtn.textContent = origLabel;
    }

    const base = getPublicBaseUrl();
    const verifyLine = base ? `\nLink Verifikasi Penjual:\n${base}?verify=${encodeURIComponent(orderData.orderId)}` : '';
    const proofLine = proofUrl
      ? `Bukti Transfer: ${proofUrl}`
      : `Bukti Pembayaran: Mohon lampirkan/tempel foto bukti transfer Anda langsung di chat WhatsApp ini.`;
    const waMsg = [
      `*KONFIRMASI PEMBAYARAN PELANGGAN — EXOBUCHA*`,
      `ID Pesanan: ${orderData.orderId}`,
      `Nama Pembeli: ${orderData.name || '-'}`,
      `No. WhatsApp: ${orderData.phone || '-'}`,
      `Alamat: ${orderData.address || '-'}`,
      `Rincian Produk:\n${orderData.itemsText || '-'}`,
      ``,
      `Nama Pengirim: ${senderName}`,
      `Metode Pembayaran: ${paymentMethod}`,
      `Total Nominal Dibayar: ${formatRp(paidAmount)}`,
      `Waktu Transfer: ${formatTransferTime(transferTime)}`,
      ``,
      proofLine,
      verifyLine
    ].filter(Boolean).join('\n');

    if (!useWeb && !proofUrl && imageFile && navigator.canShare && navigator.canShare({ files: [imageFile] })) {
      try {
        await navigator.share({ files: [imageFile], text: waMsg });
        renderOfficialReceipt(orderData, 0);
        setStage(4);
        return;
      } catch (e) { /* fallback to wa.me */ }
    }

    const waUrl = useWeb
      ? `https://web.whatsapp.com/send?phone=${SELLER_WA}&text=${encodeURIComponent(waMsg)}`
      : `https://wa.me/${SELLER_WA}?text=${encodeURIComponent(waMsg)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    renderOfficialReceipt(orderData, 0);
    setStage(4);
  }

  const s3WebBtn = $('#stage3SubmitWebBtn');
  if (s3WebBtn) s3WebBtn.addEventListener('click', () => handleStage3Submit(true, s3WebBtn));
  const s3AppBtn = $('#stage3SubmitAppBtn');
  if (s3AppBtn) s3AppBtn.addEventListener('click', () => handleStage3Submit(false, s3AppBtn));

  // Stage 4: Seller Mode (?seller=1 or ?verify=EXO-...) & Buyer Receipt (?receipt=EXO-...)
  (async function initQueryMode() {
    const params = new URLSearchParams(window.location.search);
    const isSeller = params.get('seller') === '1';
    const verifyId = params.get('verify');
    const receiptId = params.get('receipt');

    const lookupPanel = $('#sellerLookupPanel');
    if (lookupPanel && (isSeller || verifyId)) {
      lookupPanel.hidden = false;
      lookupPanel.open = true;
    }

    if (verifyId) {
      const data = await loadOrderById(verifyId);
      if (data) {
        currentOrder = data;
        setStage(4);
        const waitCard = $('#customerWaitingCard');
        if (waitCard) waitCard.hidden = true;
        const sellerBox = $('#sellerVerifyBox');
        if (sellerBox) sellerBox.hidden = false;
        const receiptBox = $('#buyerReceiptBox');
        if (receiptBox) receiptBox.hidden = false;
        renderOfficialReceipt(data, data.shipping || 0);

        const ongkirInput = $('#sellerOngkir');
        if (ongkirInput) {
          ongkirInput.addEventListener('input', () => renderOfficialReceipt(data, ongkirInput.value));
        }
        const sendReceiptBtn = $('#sendReceiptToBuyerBtn');
        if (sendReceiptBtn) {
          sendReceiptBtn.addEventListener('click', () => {
            const ongkir = Number(ongkirInput ? ongkirInput.value : 0);
            const finalData = { ...data, shipping: ongkir, total: Number(data.subtotal || 0) + ongkir, status: 'Struk Terbit' };
            postToSheet({ ...finalData, stage: 'Stage 4 - Struk Terbit' });
            const base = getPublicBaseUrl();
            const receiptLine = base ? `\n\nLihat & unduh Struk Resmi Anda:\n${base}?receipt=${encodeURIComponent(finalData.orderId)}` : '';
            const buyerWa = C.normalizePhone(data.phone || '') || SELLER_WA;
            const receiptText = ($('#officialReceiptText') && $('#officialReceiptText').textContent) || '';
            const msg = `Halo ${data.name || 'Kak'}, pembayaran pesanan *${data.orderId}* telah diverifikasi!\n\n${receiptText}${receiptLine}`;
            window.open(`https://wa.me/${buyerWa}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
          });
        }
      }
    } else if (receiptId) {
      const data = await loadOrderById(receiptId);
      if (data) {
        currentOrder = data;
        setStage(4);
        const waitCard = $('#customerWaitingCard');
        if (waitCard) waitCard.hidden = true;
        const receiptBox = $('#buyerReceiptBox');
        if (receiptBox) receiptBox.hidden = false;
        const badge = $('#verifiedBadge');
        if (badge) badge.hidden = false;
        renderOfficialReceipt(data, data.shipping || 0);
      }
    }
  })();

  const custNewBtn = $('#customerNewOrderBtn');
  if (custNewBtn) {
    custNewBtn.addEventListener('click', () => {
      clearCheckoutState();
      C.saveCart(store, []);
      window.location.href = window.location.pathname;
    });
  }

  document.querySelectorAll('.js-cancel-checkout').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearCheckoutState();
      window.location.href = window.location.pathname;
    });
  });

  ['#buyerName', '#buyerPhone', '#buyerAddress', '#buyerNote', '#paySenderName', '#payMethodSelect', '#payAmount', '#payTime'].forEach((sel) => {
    const el = $(sel);
    if (el) el.addEventListener('input', () => saveCheckoutState());
  });

  // Restore active checkout state on page load (if not in ?seller=1, ?verify=, or ?receipt=)
  (function restoreCheckoutState() {
    const p = new URLSearchParams(window.location.search);
    if (p.get('seller') === '1' || p.get('verify') || p.get('receipt')) return;
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return;
      const st = JSON.parse(raw);
      if (!st || (st.currentStep < 2 && !st.orderId)) return;

      const radio = document.querySelector(`input[name="paymentType"][value="${st.paymentMode === 'tunai' ? 'Tunai' : 'Non-Tunai'}"]`);
      if (radio) radio.checked = true;
      if (st.cartSnapshot) currentOrder = st.cartSnapshot;
      if (st.customerData) {
        if ($('#buyerName')) $('#buyerName').value = st.customerData.name || '';
        if ($('#buyerPhone')) $('#buyerPhone').value = st.customerData.whatsapp || '';
        if ($('#buyerAddress')) $('#buyerAddress').value = st.customerData.address || '';
        if ($('#buyerNote')) $('#buyerNote').value = st.customerData.notes || '';
        if ($('#pickupToggle')) $('#pickupToggle').checked = st.customerData.deliveryMethod === 'pickup';
      }
      if (st.confirmationData) {
        if ($('#paySenderName')) $('#paySenderName').value = st.confirmationData.senderName || '';
        if ($('#payMethodSelect') && st.confirmationData.method) $('#payMethodSelect').value = st.confirmationData.method;
        if ($('#payAmount')) $('#payAmount').value = st.confirmationData.amountPaid || '';
        if ($('#payTime')) $('#payTime').value = st.confirmationData.transferTime || '';
      }
      if ($('#stage2OrderId')) $('#stage2OrderId').textContent = st.orderId || '-';
      if ($('#stage2Subtotal') && currentOrder) $('#stage2Subtotal').textContent = formatRp(currentOrder.subtotal || 0);
      if ($('#payOrderId')) $('#payOrderId').value = st.orderId || '';
      if ($('#payItemsSummary') && currentOrder) $('#payItemsSummary').value = currentOrder.itemsText || '';

      const targetStep = st.currentStep >= 2 ? st.currentStep : 2;
      setStage(targetStep, st.paymentMode === 'tunai' && targetStep === 4 ? 3 : targetStep);
    } catch (e) { /* ignore */ }
  })();

  const toStage5Btn = $('#toStage5Btn');
  if (toStage5Btn) {
    toStage5Btn.addEventListener('click', () => setStage(5));
  }

  const resetBtn = $('#resetOrderBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      C.saveCart(store, []);
      window.location.href = window.location.pathname;
    });
  }

  // Mode Penjual: Terbitkan Struk berdasarkan ID Pesanan
  const lookupBtn = $('#sellerLookupBtn');
  const lookupInput = $('#sellerLookupOrderId');
  if (lookupBtn && lookupInput) {
    lookupBtn.addEventListener('click', async () => {
      const id = lookupInput.value.trim();
      if (!id) return alert('Masukkan ID Pesanan terlebih dahulu.');
      const data = await loadOrderById(id);
      if (!data) return alert(`Pesanan ${id} tidak ditemukan di perangkat ini atau Google Sheets.`);
      window.location.href = `${window.location.pathname}?verify=${encodeURIComponent(id)}`;
    });
  }
})();
