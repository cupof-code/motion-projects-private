/**
 * Mengambil sheet berdasarkan nama atau melempar error jika belum dibuat
 */
function getSheetOrThrow_(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Tab sheet "' + sheetName + '" tidak ditemukan. Jalankan fungsi seedAll() terlebih dahulu.');
  }
  return sheet;
}

/**
 * Mengonversi isi sheet (baris 1 = header) menjadi array of objects
 */
function sheetToObjects_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map(h => String(h).trim());
  const result = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every(cell => cell === '' || cell === null)) continue;

    const obj = {};
    headers.forEach((header, idx) => {
      if (header) obj[header] = row[idx];
    });
    result.push(obj);
  }
  return result;
}

/**
 * Membaca tab Settings (kolom: adminEmail, taxPercent, appName)
 */
function getSettingsMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Settings');
  if (!sheet) {
    return {
      adminEmail: '',
      taxPercent: 0,
      appName: 'UMKM Order Tracker'
    };
  }

  const rows = sheetToObjects_(sheet);
  if (rows.length === 0) {
    return {
      adminEmail: '',
      taxPercent: 0,
      appName: 'UMKM Order Tracker'
    };
  }

  return {
    adminEmail: String(rows[0].adminEmail || '').trim(),
    taxPercent: Number(rows[0].taxPercent) || 0,
    appName: String(rows[0].appName || 'UMKM Order Tracker').trim()
  };
}

/**
 * Sanitasi input teks sederhana untuk mencegah formula injection di Spreadsheet
 */
function sanitize_(value) {
  if (value === null || value === undefined) return '';
  let str = String(value).trim();
  if (/^[=+\-@]/.test(str)) {
    str = "'" + str;
  }
  return str;
}

/**
 * Membuat ID pesanan unik dengan format ORD-YYYYMMDD-XXXX
 */
function generateOrderId_() {
  const now = new Date();
  const tz = Session.getScriptTimeZone() || 'Asia/Makassar';
  const datePart = Utilities.formatDate(now, tz, 'yyyyMMdd');
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return 'ORD-' + datePart + '-' + randomPart;
}
