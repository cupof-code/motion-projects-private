const APP_CONFIG = Object.freeze({
  spreadsheetIdProperty: 'SPREADSHEET_ID',
  defaultAppName: 'Order Tracker UMKM',
  lockTimeoutMs: 15000,
  maxOrderQuantity: 99,
  orderStatuses: ['NEW', 'PAID', 'PROCESSING', 'DONE', 'CANCELLED']
});

const SHEET_HEADERS = Object.freeze({
  Products: ['id', 'name', 'price', 'stock'],
  Orders: [
    'orderId', 'timestamp', 'customer', 'phone', 'productId',
    'productName', 'unitPrice', 'qty', 'total', 'status', 'notes'
  ],
  Settings: ['adminEmail', 'taxPercent', 'appName']
});

/**
 * Resolve the spreadsheet by its stored ID.
 * initializeDemoSpreadsheet() stores the ID when run from the bound project.
 */
function getSpreadsheet_() {
  const properties = PropertiesService.getScriptProperties();
  let spreadsheetId = properties.getProperty(APP_CONFIG.spreadsheetIdProperty);

  if (!spreadsheetId) {
    const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!activeSpreadsheet) {
      throw new Error(
        'Spreadsheet belum terhubung. Jalankan initializeDemoSpreadsheet() dari project yang dibuka melalui Extensions > Apps Script.'
      );
    }
    spreadsheetId = activeSpreadsheet.getId();
    properties.setProperty(APP_CONFIG.spreadsheetIdProperty, spreadsheetId);
  }

  return SpreadsheetApp.openById(spreadsheetId);
}

function getSheet_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Tab "' + sheetName + '" tidak ditemukan. Jalankan initializeDemoSpreadsheet() terlebih dahulu.');
  }
  return sheet;
}

function getHeaderMap_(sheet) {
  if (sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) {
    throw new Error('Header pada tab "' + sheet.getName() + '" belum tersedia.');
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const map = {};
  headers.forEach(function (header, index) {
    const key = String(header).trim();
    if (key) map[key] = index;
  });
  return map;
}

function assertHeaders_(sheet, requiredHeaders) {
  const map = getHeaderMap_(sheet);
  const missing = requiredHeaders.filter(function (header) {
    return !Object.prototype.hasOwnProperty.call(map, header);
  });
  if (missing.length) {
    throw new Error(
      'Tab "' + sheet.getName() + '" belum memiliki kolom: ' + missing.join(', ') + '. Periksa header baris pertama.'
    );
  }
  return map;
}

function getAppSettings_() {
  const sheet = getSheet_('Settings');
  const headers = assertHeaders_(sheet, SHEET_HEADERS.Settings);
  if (sheet.getLastRow() < 2) {
    return {
      adminEmail: '',
      taxPercent: 0,
      appName: APP_CONFIG.defaultAppName
    };
  }

  const row = sheet.getRange(2, 1, 1, sheet.getLastColumn()).getValues()[0];
  const taxValue = Number(row[headers.taxPercent]);
  return {
    adminEmail: String(row[headers.adminEmail] || ''),
    taxPercent: Number.isFinite(taxValue) ? Math.min(100, Math.max(0, taxValue)) : 0,
    appName: String(row[headers.appName] || APP_CONFIG.defaultAppName)
  };
}

function getAppName_() {
  try {
    return getAppSettings_().appName;
  } catch (error) {
    return APP_CONFIG.defaultAppName;
  }
}

function roundMoney_(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** Prefix risky leading characters so user-entered text is stored as text in Sheets. */
function safeSheetText_(value) {
  const text = String(value == null ? '' : value).trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function makeRowFromObject_(sheet, valuesByHeader) {
  const headerMap = getHeaderMap_(sheet);
  const row = new Array(sheet.getLastColumn()).fill('');
  Object.keys(valuesByHeader).forEach(function (key) {
    if (Object.prototype.hasOwnProperty.call(headerMap, key)) {
      row[headerMap[key]] = valuesByHeader[key];
    }
  });
  return row;
}
