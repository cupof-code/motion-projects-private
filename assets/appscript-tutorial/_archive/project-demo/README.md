# Order & Basic Inventory Tracker — Google Apps Script

Source code demo untuk tutorial membangun Web App pemesanan sederhana dengan **Google Sheets** sebagai database dan **Google Apps Script** sebagai backend & frontend (`HtmlService`).

## Struktur File Project

- `Code.gs` — Entry point `doGet()`, helper `include()`, dan `getInitialData()`.
- `Orders.gs` — Fungsi `createOrder()` dengan validasi server-side, perhitungan total harga, pengurangan stok, dan `LockService`.
- `Products.gs` — Fungsi `getProducts()` untuk mengambil daftar produk dari sheet `Products`.
- `Seed.gs` — Generator tab (`Products`, `Orders`, `Settings`) dan data dummy otomatis.
- `Utils.gs` — Fungsi utilitas (`sheetToObjects_`, `sanitize_`, `generateOrderId_`, `getSettingsMap_`).
- `index.html` — Struktur halaman form pemesanan pelanggan dan kartu konfirmasi.
- `styles.html` — Styling tampilan web app (responsif untuk desktop 16:9 maupun mobile 9:16).
- `app.html` — Logika frontend (`google.script.run` dengan `withSuccessHandler` dan `withFailureHandler`).
- `appsscript.json` — Konfigurasi manifest Apps Script (V8 runtime & Web App).

## Cara Instalasi (Skema Spreadsheet-First)

1. Buat **Google Spreadsheet** baru.
2. Buka menu **Extensions > Apps Script**.
3. Buat file script dan HTML di editor Apps Script sesuai nama file di folder ini, lalu salin isinya:
   - Script (`.gs`): `Code`, `Orders`, `Products`, `Seed`, `Utils`
   - HTML (`.html`): `index`, `styles`, `app`
4. Di editor Apps Script, pilih fungsi **`seedAll`** pada toolbar atas lalu klik **Run** (berikan izin akses saat diminta).
5. Cek kembali Google Spreadsheet Anda — tab `Products`, `Orders`, dan `Settings` beserta data dummy dan dropdown status sudah otomatis terbentuk.
6. Klik **Deploy > New deployment**, pilih **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
7. Salin **Web app URL** yang muncul dan buka di browser untuk menguji pemesanan.
