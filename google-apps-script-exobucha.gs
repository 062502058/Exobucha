/**
 * Exobucha Google Apps Script Webhook (Google Sheets + Google Drive)
 * Spreadsheet ID: 10AUSajoMcsx2IdVOFxihAbIJyZTR_tMkAz563X59xNE
 * Sheet: Pesanan (Columns A-L)
 */
const SPREADSHEET_ID = '10AUSajoMcsx2IdVOFxihAbIJyZTR_tMkAz563X59xNE';
const SHEET_NAME = 'Pesanan';
const DRIVE_FOLDER_NAME = 'Bukti_Bayar_Exobucha';

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'ID Pesanan', 'Waktu', 'Tahap', 'Nama Pemesan', 'No. WhatsApp',
      'Pengiriman & Alamat', 'Rincian Produk', 'Subtotal (Rp)',
      'Ongkir (Rp)', 'Total (Rp)', 'Metode & Status', 'Link Bukti Bayar'
    ]);
  }
  return sheet;
}

function saveProofToDrive_(orderId, base64Data, mimeType) {
  if (!base64Data) return '';
  const cleanB64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  const mime = mimeType || 'image/jpeg';
  const ext = mime.indexOf('png') !== -1 ? 'png' : 'jpg';
  const blob = Utilities.newBlob(Utilities.base64Decode(cleanB64), mime, `${orderId}_bukti.${ext}`);

  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Missing e.postData.contents');
    }
    const data = JSON.parse(e.postData.contents);
    const orderId = String(data.orderId || '').trim();
    if (!orderId) {
      throw new Error('Missing orderId');
    }

    const sheet = getOrCreateSheet_();
    let proofUrl = '';
    if (data.proofBase64) {
      proofUrl = saveProofToDrive_(orderId, data.proofBase64, data.proofMimeType);
    }

    const rows = sheet.getDataRange().getValues();
    let targetRow = -1;
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === orderId) {
        targetRow = i + 1;
        break;
      }
    }

    const now = new Date();
    const rowValues = [
      orderId,
      now,
      data.stage || '',
      data.name || '',
      data.phone || '',
      `${data.delivery || ''} ${data.address ? '(' + data.address + ')' : ''}`.trim(),
      data.itemsText || '',
      Number(data.subtotal || 0),
      Number(data.shipping || 0),
      Number(data.total || data.subtotal || 0),
      `${data.paymentMethod || ''} - ${data.status || ''}`.trim(),
      proofUrl
    ];

    if (targetRow > 0) {
      const existing = sheet.getRange(targetRow, 1, 1, rowValues.length).getValues()[0];
      const merged = rowValues.map((val, idx) => (val === '' || val === 0) && existing[idx] ? existing[idx] : val);
      merged[1] = now;
      merged[2] = data.stage || existing[2];
      merged[10] = rowValues[10] || existing[10];
      if (proofUrl) merged[11] = proofUrl;
      sheet.getRange(targetRow, 1, 1, merged.length).setValues([merged]);
    } else {
      sheet.appendRow(rowValues);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', orderId, proofUrl }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const orderId = String((e && e.parameter && e.parameter.orderId) || '').trim();
    if (!orderId) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Missing orderId' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const sheet = getOrCreateSheet_();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === orderId) {
        const r = rows[i];
        return ContentService.createTextOutput(JSON.stringify({
          ok: true,
          order: {
            orderId: r[0], stage: r[2], name: r[3], phone: r[4],
            delivery: r[5], itemsText: r[6], subtotal: r[7],
            shipping: r[8], total: r[9], status: r[10], proofUrl: r[11]
          }
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Order not found' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function testSetup() {
  const sheet = getOrCreateSheet_();
  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  Logger.log('Sheet OK: ' + sheet.getName() + ' | Drive Folder OK: ' + folder.getName());
}
