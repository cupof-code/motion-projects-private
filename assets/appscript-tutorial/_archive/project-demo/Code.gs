/**
 * Entry point Web App - merender halaman utama index.html
 */
function doGet(e) {
  const settings = getSettingsMap_();
  const template = HtmlService.createTemplateFromFile('index');
  template.appName = settings.appName || 'UMKM Order Tracker';

  return template
    .evaluate()
    .setTitle(template.appName)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Helper untuk menyisipkan file partial HTML (styles.html, app.html)
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Mengambil konfigurasi awal dan daftar produk untuk halaman form
 */
function getInitialData() {
  return {
    settings: getSettingsMap_(),
    products: getProducts()
  };
}
