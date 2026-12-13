/**
 * Public function called by the customer-facing form.
 * Returns only the product fields required by the public UI.
 */
function getProducts() {
  const sheet = getSheet_('Products');
  const headers = assertHeaders_(sheet, SHEET_HEADERS.Products);
  const lastRow = sheet.getLastRow();
  const products = [];

  if (lastRow >= 2) {
    const rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
    rows.forEach(function (row) {
      const id = String(row[headers.id] == null ? '' : row[headers.id]).trim();
      if (!id) return;

      const price = Number(row[headers.price]);
      const stock = Number(row[headers.stock]);
      products.push({
        id: id,
        name: String(row[headers.name] || ''),
        price: Number.isFinite(price) ? price : 0,
        inStock: Number.isFinite(stock) && stock > 0
      });
    });
  }

  products.sort(function (a, b) {
    return a.name.localeCompare(b.name, 'id');
  });

  return {
    appName: getAppName_(),
    products: products
  };
}
