# Storyboard & Voice Over

## Building a Business Order Tracker with Google Apps Script

**Target durasi:** 4 menit 30 detik  
**Format:** YouTube 16:9, TikTok 9:16  
**Studi kasus:** Order & Basic Inventory Tracker

### Scene 1 — Hook (0:00–0:12)

**Visual:** Form pemesanan → klik Submit → data muncul di Google Sheets → stok produk berkurang.

**Overlay:**

- Google Sheets as Storage
- Google Apps Script
- No Separate Server Required

**VO:**

"Pelanggan mengisi form, pesanan langsung masuk ke Google Sheets, dan stok otomatis diperbarui. Kita bikin sistem order sederhana ini menggunakan Google Apps Script, tanpa menyiapkan server sendiri."

### Scene 2 — Architecture (0:12–0:27)

**Visual:** Diagram alur Google Sheets → Apps Script → Web App.

**Overlay:** `Database / Business Logic / User Interface`

**VO:**

"Arsitekturnya sederhana. Google Sheets menyimpan data produk dan pesanan, Apps Script menangani proses bisnisnya, sementara HtmlService menyediakan tampilan web yang bisa diakses melalui browser."

### Scene 3 — Spreadsheet Setup (0:27–0:50)

**Visual:**

1. Perlihatkan tab Products, Orders, dan Settings.
2. Buka Extensions → Apps Script.
3. Perlihatkan Seed.gs dan hasil generate data dummy.

**Overlay:** `Spreadsheet-first Architecture` · `Seed.gs`

**VO:**

"Kita mulai dari Google Sheets. Siapkan tiga tab utama: Products untuk data produk, Orders untuk transaksi, dan Settings untuk konfigurasi. Setelah itu buka Extensions, pilih Apps Script, lalu jalankan fungsi Seed untuk membuat data dummy. Karena menggunakan bound script, project Apps Script ini sudah terhubung dengan spreadsheet induknya."

### Scene 4 — Backend Logic (0:50–1:55)

**Visual:**

1. Buka Code.gs, sorot doGet().
2. Buka Orders.gs, sorot createOrder().
3. Tampilkan proses validasi, perhitungan total, dan LockService.
4. Buka Products.gs, tampilkan getProducts().

**Overlay:**

- `doGet()`
- `createOrder()`
- `Server-side Validation`
- `LockService`

**VO:**

"Selanjutnya kita bangun bagian backend. Di Code.gs, fungsi doGet bertugas menampilkan halaman web aplikasi.

Untuk memproses pesanan, kita menggunakan fungsi createOrder. Di sini setiap input divalidasi terlebih dahulu, mulai dari produk yang dipilih, jumlah pesanan, sampai ketersediaan stok.

Total harga juga dihitung ulang di server, bukan mempercayai nilai yang dikirim dari browser.

Setelah itu, data pesanan disimpan ke spreadsheet dan stok diperbarui. Kita menggunakan LockService untuk membantu mencegah dua proses pemesanan mengubah data stok secara bersamaan.

Terakhir, fungsi getProducts digunakan untuk mengambil daftar produk yang akan ditampilkan di form."

### Scene 5 — Frontend with HtmlService (1:55–2:40)

**Visual:**

1. Buka index.html, styles.html, dan app.html.
2. Tampilkan form pemesanan.
3. Sorot pemanggilan google.script.run.
4. Perlihatkan success dan error handler.

**Overlay:**

- `HTML Service`
- `google.script.run`
- `Success & Failure Handler`

**VO:**

"Untuk tampilan, kita menggunakan HtmlService dengan HTML, CSS, dan JavaScript. Kodenya dipisahkan agar lebih mudah dikelola.

Ketika pelanggan mengirim form, JavaScript akan memanggil fungsi createOrder di server melalui google.script.run. Karena proses ini berjalan secara asynchronous, kita siapkan success handler dan failure handler untuk menangani hasilnya.

Untuk versi ini, admin dapat memantau dan memperbarui pesanan langsung melalui Google Sheets."

### Scene 6 — Deploy & Authorization (2:40–3:20)

**Visual:**

1. Klik Deploy → New deployment.
2. Pilih Web app.
3. Tampilkan opsi Execute as dan Who has access.
4. Perlihatkan proses otorisasi jika warning muncul.

**Overlay:**

- `Deploy as Web App`
- `Execute as: Me`
- `Access Control Matters`

**VO:**

"Setelah aplikasi selesai, saatnya melakukan deployment. Pilih New deployment, kemudian pilih Web app.

Perhatikan pengaturan aksesnya. Jika form akan digunakan secara publik, pastikan fungsi yang dapat diakses pengunjung memang hanya fungsi yang diperuntukkan bagi mereka. Deployment sebagai pemilik script juga berarti aplikasi berjalan menggunakan otoritas akun pemilik.

Saat otorisasi, Google mungkin menampilkan peringatan aplikasi belum diverifikasi. Periksa identitas aplikasi dan izin yang diminta sebelum melanjutkan. Jangan mengabaikan peringatan keamanan tanpa memahami alasannya."

### Scene 7 — Live Demo (3:20–4:10)

**Visual:**

1. Buka URL Web App.
2. Isi form pelanggan dan kirim pesanan.
3. Tunjukkan data masuk ke Orders.
4. Tunjukkan stok berkurang di Products.
5. Perbarui status pesanan dari Google Sheets.

**Overlay:**

- `Order Successfully Submitted`
- `Stock Automatically Updated`
- `Data Stored in Google Sheets`

**VO:**

"Sekarang kita tes aplikasinya. Masukkan nama pelanggan, pilih produk, tentukan jumlah, lalu kirim pesanan.

Pesanan berhasil diproses dan langsung tercatat di Google Sheets. Kita juga bisa melihat stok produk yang otomatis diperbarui.

Admin selanjutnya dapat memantau pesanan dan memperbarui statusnya langsung dari spreadsheet. Jadi, seluruh data operasional tersimpan dalam satu tempat."

### Scene 8 — Recap & CTA (4:10–4:30)

**Visual:** Split screen Web App dan Google Sheets dengan data hasil pengujian.

**Overlay:**
`Complete Source Code & Spreadsheet Template`

**VO:**

"Dari Google Sheets dan Google Apps Script, sekarang kita punya aplikasi pemesanan web dengan pengelolaan stok sederhana. Source code dan template project-nya bisa kamu akses melalui link di deskripsi. Selamat mencoba!"
