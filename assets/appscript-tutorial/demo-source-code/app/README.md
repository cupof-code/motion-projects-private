# Order Tracker UMKM — Google Apps Script Demo

Demo **Spreadsheet-first** untuk tutorial membangun form pemesanan berbasis web menggunakan Google Sheets, Google Apps Script, dan HTML Service.

## Fitur demo

- Form customer: nama, nomor telepon, produk, dan jumlah pesanan.
- Data produk dibaca dari tab `Products`; halaman customer hanya menerima nama, harga, dan indikator tersedia/habis, bukan angka stok persis.
- Validasi input dan stok dilakukan di sisi server.
- Harga dan total dihitung di sisi server; `taxPercent` dapat diatur di tab `Settings` (default 0%).
- Pesanan baru ditambahkan ke tab `Orders` dengan status `NEW`.
- Stok produk dikurangi setelah order diproses.
- `LockService.getScriptLock()` mengunci proses read-check-write agar request order tidak memproses stok yang sama secara bersamaan.
- Admin memantau pesanan dan memperbarui status langsung di Google Sheets.

> Cakupan demo ini sengaja tidak menyertakan dashboard admin web, login admin, email otomatis, payment gateway, atau integrasi WhatsApp/Telegram.

## Struktur file

```text
order-tracker-apps-script-demo/
├── Code.gs
├── Config.gs
├── Products.gs
├── Orders.gs
├── Seed.gs
├── index.html
├── styles.html
├── app.html
├── appsscript.json
└── README.md
```

## Setup

1. Buat **Google Spreadsheet baru** khusus untuk demo. Contoh nama: `DEMO - Order Tracker UMKM`.
2. Dari spreadsheet tersebut, buka **Extensions → Apps Script**. Ini memastikan project menjadi *container-bound script*.
3. Di editor Apps Script, buat file berikut dengan nama yang sama:
   - Script files: `Code`, `Config`, `Products`, `Orders`, `Seed`.
   - HTML files: `index`, `styles`, `app`.
4. Salin isi file lokal ke file Apps Script yang sesuai. Untuk `appsscript.json`, buka **Project Settings**, aktifkan tampilan manifest file, lalu ganti isinya dengan manifest di paket ini.
5. Simpan project.
6. Pilih fungsi `initializeDemoSpreadsheet` dari function selector, lalu klik **Run**. Berikan otorisasi Google yang diminta.
7. Kembali ke spreadsheet. Tiga tab akan tersedia: `Products`, `Orders`, dan `Settings`. Tab `Products` otomatis diisi 12 produk dummy; tab `Orders` berisi header dan siap menerima order.

### Catatan fungsi setup

- `initializeDemoSpreadsheet()` membuat tab/header yang belum ada, menyimpan Spreadsheet ID ke Script Properties, dan menambahkan data produk hanya jika tab `Products` masih kosong. Fungsi ini tidak menghapus data yang sudah ada. Fungsi setup ini memang menjadi satu-satunya fungsi bantuan non-private; tidak ada operasi baca seluruh order atau reset data yang diekspos ke browser.
- Untuk mengulang demo dari awal, hapus baris data (mulai baris 2) secara manual pada tab `Products` dan `Orders`, lalu hapus baris konfigurasi pada `Settings`. Jalankan kembali `initializeDemoSpreadsheet()` untuk mengisi ulang produk dan konfigurasi. Lakukan hanya pada spreadsheet demo.

## Test sebelum deploy

1. Jalankan `initializeDemoSpreadsheet()` dan pastikan tab demo berhasil dibuat.
2. Di Apps Script, deploy sebagai test deployment atau lanjutkan ke deployment web app.
3. Buka halaman web app dan kirim pesanan dengan jumlah yang masih tersedia.
4. Periksa tab `Orders`: baris baru harus muncul dengan status `NEW`.
5. Periksa tab `Products`: stok produk yang dipesan harus berkurang sesuai jumlah.
6. Coba pesan jumlah melebihi stok untuk memastikan validasi server menolak pesanan.
7. Ubah status di kolom `status` pada tab `Orders` untuk simulasi pekerjaan admin.

## Deploy sebagai Web App

1. Di Apps Script, pilih **Deploy → New deployment**.
2. Pilih tipe **Web app**.
3. Untuk demo yang melayani form publik, pilih **Execute as: Me** agar operasi spreadsheet berjalan menggunakan otoritas pemilik script.
4. Atur **Who has access** sesuai tujuan uji coba. Pilihan `Anyone` dapat membuat form dapat diakses tanpa login, tetapi ketersediaan opsi bergantung pada akun dan kebijakan Google Workspace.
5. Klik **Deploy**, selesaikan otorisasi, lalu buka URL web app.

### Peringatan keamanan

- `Execute as: Me` berarti request web app berjalan menggunakan otoritas pemilik/deployer. Jangan menganggap pengaturan ini otomatis mengamankan data admin.
- Fungsi browser-facing yang memang digunakan form adalah `getProducts()` dan `createOrder()`. Helper internal memakai akhiran underscore sehingga tidak dapat dipanggil melalui `google.script.run`. `initializeDemoSpreadsheet()` sengaja tersedia untuk setup awal; fungsinya idempotent dan tidak menghapus data yang sudah ada.
- Jangan menambahkan fungsi pembacaan seluruh order atau perubahan status sebagai fungsi publik tanpa autentikasi dan otorisasi server-side.
- Jangan menyimpan data pelanggan sensitif atau menggunakan demo ini sebagai sistem produksi tanpa review keamanan, kebijakan privasi, pembatasan abuse/rate, backup, dan pengujian tambahan.
- Peringatan OAuth seperti “This app isn't verified” tidak selalu muncul. Jika muncul, periksa identitas aplikasi dan scope yang diminta; lanjutkan hanya bila aplikasi dan izinnya memang dipercaya.

## Struktur data

### `Products`

| Kolom | Keterangan |
|---|---|
| `id` | ID produk unik |
| `name` | Nama produk |
| `price` | Harga satuan |
| `stock` | Stok tersedia |

### `Orders`

| Kolom | Keterangan |
|---|---|
| `orderId` | ID pesanan |
| `timestamp` | Waktu order dibuat |
| `customer` | Nama pelanggan |
| `phone` | Nomor telepon |
| `productId` | ID produk |
| `productName` | Snapshot nama produk saat order dibuat |
| `unitPrice` | Snapshot harga satuan saat order dibuat |
| `qty` | Jumlah dipesan |
| `total` | Total termasuk pajak jika `taxPercent` diatur |
| `status` | Status pesanan, default `NEW` |
| `notes` | Catatan opsional, kosong pada demo form |

Kolom `productName` dan `unitPrice` disimpan sebagai snapshot agar histori pesanan tetap terbaca ketika nama/harga produk di tab `Products` berubah.

### `Settings`

| Kolom | Keterangan |
|---|---|
| `adminEmail` | Placeholder untuk pengembangan notifikasi berikutnya |
| `taxPercent` | Persentase pajak; default `0` |
| `appName` | Nama aplikasi yang ditampilkan di web app |

## Catatan implementasi

- Frontend berkomunikasi menggunakan `google.script.run`, bukan `doPost()`.
- `google.script.run` bersifat asynchronous; UI menggunakan success handler dan failure handler.
- `LockService` mengurangi risiko dua request order memproses stok bersamaan. Google Sheets bukan database transaksional, sehingga pola rollback dalam demo ini tetap merupakan *best effort*, bukan jaminan transaksi atomik.
- Seluruh perhitungan harga dan pemeriksaan stok dilakukan di server. Nilai dan indikator dari browser tidak dipercaya sebagai sumber harga maupun ketersediaan akhir.
- Sample data hanya untuk demonstrasi. Hapus atau ganti sebelum penggunaan nyata.
