/**
 * Mengambil seluruh daftar produk dari sheet Products
 * @returns {Array<Object>} Daftar produk { id, name, price, stock }
 */
function getProducts() {
  const sheet = getSheetOrThrow_('Products');
  const rows = sheetToObjects_(sheet);

  return rows
    .filter(row => row.id && row.name)
    .map(row => ({
      id: String(row.id).trim(),
      name: String(row.name).trim(),
      price: Number(row.price) || 0,
      stock: Number(row.stock) || 0
    }));
}
