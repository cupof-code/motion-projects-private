/**
 * Web app entry point and HTML partial loader.
 * Only intentionally public server functions should omit the trailing underscore.
 */
function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle(getAppName_())
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Load an HTML partial into an Apps Script HTML template. */
function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
