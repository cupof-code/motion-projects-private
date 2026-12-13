/**
 * Menambahkan menu kustom di Google Sheets saat file dibuka
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Order Tracker')
    .addItem('Generate Dummy Data (Seed)', 'seedAll')
    .addToUi();
}

/**
 * Menyiapkan tab Products, Orders, dan Settings beserta data dummy
 * Menggunakan batch write (setValues) agar cepat dan tidak menimpa struktur header
 */
function seedAll() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  seedSettings_(ss);
  seedProducts_(ss);
  seedOrders_(ss);

  Logger.log('Seed data selesai: Products, Orders, dan Settings siap digunakan.');
}

function seedSettings_(ss) {
  const sheet = getOrCreateSheet_(ss, 'Settings');
  sheet.clear();

  const headers = [['adminEmail', 'taxPercent', 'appName']];
  const rows = [['admin@kopinusantara.id', 0, 'Kopi Nusantara — Order Form']];

  sheet.getRange(1, 1, 1, 3).setValues(headers);
  sheet.getRange(2, 1, 1, 3).setValues(rows);
  styleHeader_(sheet, 3);
  sheet.autoResizeColumns(1, 3);
}

function seedProducts_(ss) {
  const sheet = getOrCreateSheet_(ss, 'Products');
  sheet.clear();

  const headers = [['id', 'name', 'price', 'stock']];
  const products = [
    ['PRD-001', 'Kopi Susu Gula Aren 250ml', 18000, 25],
    ['PRD-002', 'Arabika Ternate Roast Bean 200g', 65000, 14],
    ['PRD-003', 'Japanese Iced Coffee 250ml', 20000, 18],
    ['PRD-004', 'Matcha Oat Latte 250ml', 24000, 12],
    ['PRD-005', 'Cold Brew Black 500ml', 32000, 9],
    ['PRD-006', 'Drip Bag Coffee Box (Isi 5)', 45000, 20]
  ];

  sheet.getRange(1, 1, 1, 4).setValues(headers);
  sheet.getRange(2, 1, products.length, 4).setValues(products);

  styleHeader_(sheet, 4);
  sheet.getRange(2, 3, products.length, 1).setNumberFormat('#,##0');
  sheet.getRange(2, 4, products.length, 1).setNumberFormat('#,##0');
  sheet.autoResizeColumns(1, 4);
}

function seedOrders_(ss) {
  const sheet = getOrCreateSheet_(ss, 'Orders');
  sheet.clear();

  const headers = [[
    'orderId',
    'timestamp',
    'customer',
    'phone',
    'productId',
    'qty',
    'total',
    'status',
    'notes'
  ]];

  const now = new Date();
  const sampleOrders = [
    [
      'ORD-20261210-1042',
      new Date(now.getTime() - 3 * 86400000),
      'Raka Pratama',
      '081244556677',
      'PRD-001',
      2,
      36000,
      'DONE',
      'Es terpisah'
    ],
    [
      'ORD-20261211-2189',
      new Date(now.getTime() - 2 * 86400000),
      'Nadia Putri',
      '082199887766',
      'PRD-002',
      1,
      65000,
      'PAID',
      'Giling medium untuk V60'
    ],
    [
      'ORD-20261212-3310',
      new Date(now.getTime() - 1 * 86400000),
      'Fajar Hidayat',
      '085211223344',
      'PRD-004',
      3,
      72000,
      'PROCESSING',
      'Less sugar'
    ],
    [
      'ORD-20261213-4015',
      new Date(now.getTime() - 3600000),
      'Siti Rahmawati',
      '081355667788',
      'PRD-006',
      1,
      45000,
      'NEW',
      'Kirim sore jam 5'
    ]
  ];

  sheet.getRange(1, 1, 1, 9).setValues(headers);
  sheet.getRange(2, 1, sampleOrders.length, 9).setValues(sampleOrders);

  styleHeader_(sheet, 9);
  sheet.getRange(2, 2, sampleOrders.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  sheet.getRange(2, 7, sampleOrders.length, 1).setNumberFormat('#,##0');

  // Tambahkan dropdown status agar admin mudah update langsung dari Google Sheets
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['NEW', 'PAID', 'PROCESSING', 'DONE', 'CANCELLED'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('H2:H500').setDataValidation(statusRule);

  sheet.autoResizeColumns(1, 9);
}

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function styleHeader_(sheet, numCols) {
  const headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange
    .setFontWeight('bold')
    .setBackground('#1e293b')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
}
