/**
 * Public function called by the customer-facing form.
 * All price, stock, and order validation happens on the server.
 */
function createOrder(payload) {
  const customer = normalizeCustomerName_(payload && payload.customer);
  const phone = normalizePhone_(payload && payload.phone);
  const productId = String(payload && payload.productId != null ? payload.productId : '').trim();
  const quantity = Number(payload && payload.quantity);

  if (!productId) throw new Error('Silakan pilih produk terlebih dahulu.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > APP_CONFIG.maxOrderQuantity) {
    throw new Error('Jumlah pesanan harus berupa bilangan bulat antara 1 dan ' + APP_CONFIG.maxOrderQuantity + '.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(APP_CONFIG.lockTimeoutMs);

  try {
    const productsSheet = getSheet_('Products');
    const ordersSheet = getSheet_('Orders');
    const productHeaders = assertHeaders_(productsSheet, SHEET_HEADERS.Products);
    assertHeaders_(ordersSheet, SHEET_HEADERS.Orders);

    const productRowIndex = findProductRow_(productsSheet, productHeaders, productId);
    if (productRowIndex < 0) throw new Error('Produk yang dipilih tidak ditemukan. Muat ulang halaman dan coba lagi.');

    const productRow = productsSheet
      .getRange(productRowIndex, 1, 1, productsSheet.getLastColumn())
      .getValues()[0];

    const productName = String(productRow[productHeaders.name] || '').trim();
    const unitPrice = Number(productRow[productHeaders.price]);
    const currentStock = Number(productRow[productHeaders.stock]);

    if (!productName || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error('Data produk belum valid. Hubungi admin untuk memeriksa tab Products.');
    }
    if (!Number.isInteger(currentStock) || currentStock < 0) {
      throw new Error('Data stok produk belum valid. Hubungi admin untuk memeriksa tab Products.');
    }
    if (currentStock < quantity) {
      throw new Error('Stok ' + productName + ' tidak mencukupi. Sisa stok: ' + currentStock + '.');
    }

    const settings = getAppSettings_();
    const subtotal = roundMoney_(unitPrice * quantity);
    const taxAmount = roundMoney_(subtotal * settings.taxPercent / 100);
    const total = roundMoney_(subtotal + taxAmount);
    const newStock = currentStock - quantity;
    const now = new Date();
    const orderId = createOrderId_(now);

    const orderValues = {
      orderId: orderId,
      timestamp: now,
      customer: safeSheetText_(customer),
      phone: safeSheetText_(phone),
      productId: productId,
      productName: productName,
      unitPrice: unitPrice,
      qty: quantity,
      total: total,
      status: 'NEW',
      notes: ''
    };

    // The script lock serializes this read-check-write sequence for all app requests.
    const previousStock = currentStock;
    try {
      productsSheet.getRange(productRowIndex, productHeaders.stock + 1).setValue(newStock);
      ordersSheet.appendRow(makeRowFromObject_(ordersSheet, orderValues));
      SpreadsheetApp.flush();
    } catch (writeError) {
      // Best-effort rollback if the order row could not be written.
      productsSheet.getRange(productRowIndex, productHeaders.stock + 1).setValue(previousStock);
      SpreadsheetApp.flush();
      throw new Error('Pesanan belum berhasil disimpan. Silakan coba lagi. Detail: ' + writeError.message);
    }

    return {
      ok: true,
      orderId: orderId,
      productName: productName,
      quantity: quantity,
      subtotal: subtotal,
      taxAmount: taxAmount,
      total: total,
      status: 'NEW'
    };
  } finally {
    lock.releaseLock();
  }
}

function findProductRow_(sheet, headers, productId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  const ids = sheet.getRange(2, headers.id + 1, lastRow - 1, 1).getDisplayValues();
  for (let index = 0; index < ids.length; index += 1) {
    if (String(ids[index][0]).trim() === productId) return index + 2;
  }
  return -1;
}

function normalizeCustomerName_(value) {
  const name = String(value == null ? '' : value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (name.length < 2 || name.length > 100) {
    throw new Error('Nama pelanggan harus terdiri dari 2 sampai 100 karakter.');
  }
  return name;
}

function normalizePhone_(value) {
  const phone = String(value == null ? '' : value).trim();
  const digits = phone.replace(/\D/g, '');

  if (!/^[0-9+()\s.-]+$/.test(phone) || digits.length < 8 || digits.length > 15) {
    throw new Error('Nomor telepon harus valid dan terdiri dari 8 sampai 15 digit.');
  }
  return phone;
}

function createOrderId_(date) {
  const timestamp = Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  const suffix = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return 'ORD-' + timestamp + '-' + suffix;
}
