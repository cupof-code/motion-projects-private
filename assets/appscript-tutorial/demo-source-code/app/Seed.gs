/**
 * Run once from the Apps Script editor after opening it via Extensions > Apps Script.
 * This creates the required tabs, headers, settings, and sample products.
 * Existing non-empty data is preserved; sample products are added only if Products is empty.
 */
function initializeDemoSpreadsheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error('Buka Apps Script melalui Extensions > Apps Script dari spreadsheet demo.');
  }

  PropertiesService.getScriptProperties().setProperty(
    APP_CONFIG.spreadsheetIdProperty,
    spreadsheet.getId()
  );

  const productsSheet = ensureDemoSheet_(spreadsheet, 'Products', SHEET_HEADERS.Products);
  const ordersSheet = ensureDemoSheet_(spreadsheet, 'Orders', SHEET_HEADERS.Orders);
  const settingsSheet = ensureDemoSheet_(spreadsheet, 'Settings', SHEET_HEADERS.Settings);

  if (productsSheet.getLastRow() === 1) seedProducts_(productsSheet);
  if (settingsSheet.getLastRow() === 1) seedSettings_(settingsSheet);

  formatDemoSheets_(productsSheet, ordersSheet, settingsSheet);
  spreadsheet.toast('Tab demo siap digunakan.', 'Order Tracker', 5);
}

function ensureDemoSheet_(spreadsheet, sheetName, requiredHeaders) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);

  if (sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    return sheet;
  }

  const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const missing = requiredHeaders.filter(function (header) {
    return existingHeaders.indexOf(header) === -1;
  });
  if (missing.length) {
    throw new Error(
      'Tab "' + sheetName + '" sudah berisi header yang berbeda. Kolom yang dibutuhkan: ' + missing.join(', ')
    );
  }
  return sheet;
}

function seedProducts_(sheet) {
  const products = [
    ['PRD-001', 'Kopi Arabika 200g', 68000, 24],
    ['PRD-002', 'Kopi Robusta 200g', 52000, 30],
    ['PRD-003', 'Teh Melati 50g', 28000, 18],
    ['PRD-004', 'Madu Hutan 250ml', 85000, 12],
    ['PRD-005', 'Granola Original 250g', 47000, 16],
    ['PRD-006', 'Cookies Cokelat', 35000, 22],
    ['PRD-007', 'Botol Minum 600ml', 59000, 14],
    ['PRD-008', 'Tumbler Stainless', 125000, 9],
    ['PRD-009', 'Tas Belanja Kanvas', 42000, 20],
    ['PRD-010', 'Notebook A5', 32000, 25],
    ['PRD-011', 'Paket Kopi Starter', 99000, 8],
    ['PRD-012', 'Paket Hampers Mini', 145000, 6]
  ];

  sheet.getRange(2, 1, products.length, products[0].length).setValues(products);
}

function seedSettings_(sheet) {
  // Set taxPercent to 0 by default. Change it to a percentage (for example, 11) if needed.
  sheet.getRange(2, 1, 1, 3).setValues([['', 0, APP_CONFIG.defaultAppName]]);
}

function formatDemoSheets_(productsSheet, ordersSheet, settingsSheet) {
  [productsSheet, ordersSheet, settingsSheet].forEach(function (sheet) {
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .setFontWeight('bold')
      .setBackground('#172033')
      .setFontColor('#FFFFFF');
  });

  const productHeaders = getHeaderMap_(productsSheet);
  productsSheet.getRange(2, productHeaders.price + 1, Math.max(productsSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('"Rp" #,##0');
  productsSheet.getRange(2, productHeaders.stock + 1, Math.max(productsSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('0');

  const orderHeaders = getHeaderMap_(ordersSheet);
  ordersSheet.getRange(2, orderHeaders.timestamp + 1, Math.max(ordersSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('dd mmm yyyy hh:mm:ss');
  ordersSheet.getRange(2, orderHeaders.unitPrice + 1, Math.max(ordersSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('"Rp" #,##0');
  ordersSheet.getRange(2, orderHeaders.total + 1, Math.max(ordersSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('"Rp" #,##0');

  const statusRange = ordersSheet.getRange(
    2,
    orderHeaders.status + 1,
    Math.max(ordersSheet.getMaxRows() - 1, 1),
    1
  );
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(APP_CONFIG.orderStatuses, true)
    .setAllowInvalid(false)
    .build();
  statusRange.setDataValidation(statusRule);

  settingsSheet.getRange(2, 2, Math.max(settingsSheet.getMaxRows() - 1, 1), 1)
    .setNumberFormat('0.##');

  productsSheet.autoResizeColumns(1, productsSheet.getLastColumn());
  ordersSheet.autoResizeColumns(1, ordersSheet.getLastColumn());
  settingsSheet.autoResizeColumns(1, settingsSheet.getLastColumn());
}
