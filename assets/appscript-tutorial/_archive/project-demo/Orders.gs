/**
 * Memproses pesanan baru:
 * 1. LockService untuk mencegah race condition pada stok
 * 2. Validasi input & ketersediaan stok di server
 * 3. Hitung ulang total harga di server
 * 4. Kurangi stok di sheet Products & simpan row baru di sheet Orders
 */
function createOrder(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Data pesanan tidak valid.');
    }

    const customer = sanitize_(payload.customer);
    const phone = sanitize_(payload.phone);
    const productId = sanitize_(payload.productId);
    const notes = sanitize_(payload.notes || '');
    const qty = parseInt(payload.qty, 10);

    // 1. Validasi input dasar
    if (!customer) {
      throw new Error('Nama pelanggan wajib diisi.');
    }
    if (!phone) {
      throw new Error('Nomor WhatsApp / telepon wajib diisi.');
    }
    if (!productId) {
      throw new Error('Silakan pilih produk terlebih dahulu.');
    }
    if (isNaN(qty) || qty <= 0) {
      throw new Error('Jumlah pesanan minimal 1 item.');
    }

    // 2. Cek produk dan ketersediaan stok
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const productSheet = getSheetOrThrow_('Products');
    const orderSheet = getSheetOrThrow_('Orders');

    const productValues = productSheet.getDataRange().getValues();
    if (productValues.length < 2) {
      throw new Error('Data produk belum tersedia.');
    }

    const headers = productValues[0].map(h => String(h).trim());
    const idCol = headers.indexOf('id');
    const nameCol = headers.indexOf('name');
    const priceCol = headers.indexOf('price');
    const stockCol = headers.indexOf('stock');

    let targetRowIndex = -1;
    let product = null;

    for (let i = 1; i < productValues.length; i++) {
      if (String(productValues[i][idCol]).trim() === productId) {
        targetRowIndex = i + 1; // 1-based index di Google Sheets
        product = {
          id: String(productValues[i][idCol]).trim(),
          name: String(productValues[i][nameCol]).trim(),
          price: Number(productValues[i][priceCol]) || 0,
          stock: Number(productValues[i][stockCol]) || 0
        };
        break;
      }
    }

    if (!product) {
      throw new Error('Produk tidak ditemukan.');
    }

    if (product.stock < qty) {
      throw new Error('Stok tidak mencukupi. Sisa stok tersedia: ' + product.stock + ' unit.');
    }

    // 3. Perhitungan harga dilakukan di sisi server (Server-side Calculation)
    const settings = getSettingsMap_();
    const taxPercent = Number(settings.taxPercent) || 0;
    const subtotal = product.price * qty;
    const taxAmount = Math.round(subtotal * (taxPercent / 100));
    const total = subtotal + taxAmount;

    // 4. Update stok pada sheet Products
    const newStock = product.stock - qty;
    productSheet.getRange(targetRowIndex, stockCol + 1).setValue(newStock);

    // 5. Simpan transaksi baru ke sheet Orders
    const orderId = generateOrderId_();
    const timestamp = new Date();
    const status = 'NEW';

    orderSheet.appendRow([
      orderId,
      timestamp,
      customer,
      phone,
      product.id,
      qty,
      total,
      status,
      notes
    ]);

    // Format kolom angka dan tanggal pada baris baru agar rapi
    const lastRow = orderSheet.getLastRow();
    orderSheet.getRange(lastRow, 2).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    orderSheet.getRange(lastRow, 7).setNumberFormat('#,##0');

    SpreadsheetApp.flush();

    return {
      ok: true,
      order: {
        orderId: orderId,
        customer: customer,
        phone: phone,
        productId: product.id,
        productName: product.name,
        qty: qty,
        subtotal: subtotal,
        taxAmount: taxAmount,
        total: total,
        status: status,
        notes: notes
      },
      updatedStock: newStock
    };
  } finally {
    lock.releaseLock();
  }
}
