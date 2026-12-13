# Tutorial Web App Bisnis dengan Apps Script

Dokumen konteks untuk produksi konten tutorial, termasuk skenario, struktur video, pemakaian UI clone, dan proses pengembangan berbantuan AI agent.

---

## 1. Ringkasan

Tujuan konten: tutorial membangun **web app sederhana untuk kebutuhan bisnis** menggunakan Google Apps Script, dengan Google Sheets sebagai database.

Ada dua pendekatan yang bisa diajarkan:

1. **Spreadsheet-first** — mulai dari data di Google Sheets, lalu buka Apps Script dari extension spreadsheet.
2. **Apps Script-first** — mulai dari project Apps Script, bangun aplikasi, lalu hubungkan ke spreadsheet.

Untuk satu video tutorial, pendekatan yang dipakai adalah **Spreadsheet-first**:

> Google Sheets sebagai database → Apps Script sebagai core system → deploy sebagai web app.

**Disclaimer:** pendekatan ini secara konsep sama dengan skema hybrid yang ditawarkan sebelumnya. Yang berbeda hanya titik masuknya: project dimulai dari spreadsheet, sehingga Apps Script otomatis terikat ke spreadsheet tersebut dan tidak perlu mengoneksikan Apps Script ke spreadsheet lagi. Dengan cara ini kedua UI (Google Sheets dan Apps Script) tetap dipakai secara natural.

---

## 2. Skenario Bisnis

### Kasus yang dipilih: Order & Inventory Tracker untuk UMKM

Alur bisnis:

- Customer membuka web app dan mengisi pesanan.
- Admin membuka dashboard untuk melihat, memfilter, dan mengubah status pesanan.
- Data pesanan tersimpan di Google Sheets.
- Email konfirmasi dikirim otomatis.
- Semua diakses melalui satu URL web app.

Kenapa cocok untuk tutorial:

- Menunjukkan CRUD (create, read, update).
- Ada validasi input.
- Ada dashboard dan form.
- Ada integrasi email.
- Google Sheets berperan sebagai database yang mudah dipahami audiens bisnis.
- Tidak membutuhkan domain logic yang berat.

### Data Model

| Sheet | Kolom |
|---|---|
| `Products` | id, name, price, stock |
| `Orders` | orderId, timestamp, customer, phone, productId, qty, total, status, notes |
| `Settings` | adminEmail, taxPercent, appName |

Status pesanan yang disarankan: `NEW`, `PAID`, `PROCESSING`, `DONE`, `CANCELLED`.

### Fungsi Backend Inti

```text
doGet(e)                  -> route halaman form / dashboard
doPost(e)                 -> route action createOrder / updateOrderStatus
getProducts()             -> ambil daftar produk
getOrders(filter)         -> ambil daftar pesanan
createOrder(payload)      -> validasi, simpan, kirim email
updateOrderStatus(id, s)  -> ubah status pesanan
sendOrderEmail(order)     -> kirim konfirmasi
include(filename)         -> render partial HTML
withLock(fn)              -> cegah race condition saat menulis Sheet
```

---

## 3. Dua Pendekatan

### A. Spreadsheet-first

Cocok untuk audiens bisnis, pemula, atau pengguna yang sudah familiar dengan spreadsheet.

Langkah:

1. Siapkan Sheet: `Products`, `Orders`, `Settings`, dan sample data.
2. Buka `Extensions > Apps Script`.
3. Tulis `Code.gs`: baca/tulis Sheet, validasi, kirim email.
4. Buat HTML UI: form dan dashboard.
5. Test lewat Run dan execution log.
6. Deploy web app → authorization → warning "This app isn't verified".
7. Demo: submit order, cek row baru di Sheet, cek email.

Kelebihan:

- Data langsung terlihat.
- Relatable untuk audiens bisnis.
- Cepat menunjukkan hasil.

Kekurangan:

- Arsitektur web app terasa menempel ke Sheet.
- Kurang cocok untuk menjelaskan API dan routing dari nol.

### B. Apps Script-first

Cocok untuk audiens developer atau penonton yang ingin arsitektur lebih bersih.

Langkah:

1. Buka `script.google.com` → New project.
2. Tentukan kontrak API dan data model, pakai mock data dulu.
3. Bangun backend `doGet` / `doPost`.
4. Bangun frontend HTML.
5. Test dengan mock.
6. Buat Sheet sebagai database via `SpreadsheetApp.create`.
7. Deploy web app → authorize → warning → demo.

Kelebihan:

- Flow aplikasi lebih jelas.
- Tidak bergantung ke Sheet di awal.
- Lebih mudah menjelaskan pemisahan backend dan frontend.

Kekurangan:

- Setup lebih panjang.
- Kurang langsung terasa bagi audiens bisnis.

### Rekomendasi

Pendekatan utama untuk satu video: **Spreadsheet-first**.

> Google Sheets sebagai database → Apps Script sebagai core system → web app.

Alasannya: ini pendekatan yang paling umum dan paling sering digunakan, tidak perlu setup koneksi tambahan, dan langsung memperlihatkan data bisnis ke audiens.

Kalau dibuat seri, Spreadsheet-first tetap jadi fondasi:

- Part 1: Spreadsheet-first automation.
- Part 2: membangun web app di atas spreadsheet yang sama.
- Part 3 (opsional): Apps Script-first untuk audiens developer.

---

## 4. Struktur Video

Target durasi utama: **4–5 menit** untuk YouTube dan TikTok. Versi 12–15 menit tetap disimpan sebagai deep dive opsional.

### Timeline 4:30

| Waktu | Segmen | Isi |
|---|---|---|
| 0:00–0:15 | Hook | Tampilkan hasil akhir: form order + dashboard + data masuk Sheet |
| 0:15–0:35 | Konteks | Kasus UMKM, Sheet = database, Apps Script = core system |
| 0:35–1:10 | Setup | Template Sheet siap pakai → `Extensions > Apps Script` |
| 1:10–2:20 | Backend | `doGet`, `doPost`, `createOrder`, `getOrders` — tampilkan 3 snippet kunci |
| 2:20–3:20 | Frontend | Form + dashboard; fokus ke hasil, bukan seluruh HTML/CSS |
| 3:20–3:55 | Deploy | Deploy web app → authorize → warning **"This app isn't verified"** → Advanced → unsafe link |
| 3:55–4:20 | Demo | Submit order → row baru di Sheet → update status |
| 4:20–4:30 | Recap | Ringkas + CTA |

### Prinsip Pemangkasan

Yang dipotong dari versi panjang:

- Setup GCP, runtime settings, manifest.
- Penjelasan panjang validasi dan error handling.
- Full code HTML/CSS/JS.
- Email, trigger, unit test — jadikan bonus clip atau video terpisah.
- Teori arsitektur panjang.

Yang wajib dipertahankan:

- Satu alur end-to-end yang jelas.
- Momen data masuk ke Sheet.
- Momen deploy + warning authorization.
- Demo web app yang benar-benar jalan.

Trik utama untuk tutorial coding: pre-build boilerplate dan template, lalu di video hanya tampilkan keputusan penting dan hasil. Full code taruh di deskripsi atau repo.

Momen warning adalah bagian edukasi:

- Jelaskan kenapa muncul.
- Jelaskan arti "unverified".
- Lanjutkan hanya kalau app milik sendiri atau developer yang dipercaya.
- Jangan mengajarkan bypass tanpa konteks.

### Catatan Platform: YouTube dan TikTok

Secara teknis, 4:30 aman untuk kedua platform. TikTok saat ini mendukung upload jauh di atas 5 menit, YouTube juga. Yang berbeda adalah cara audiens mengonsumsinya.

- **YouTube** — 4:30 ideal untuk tutorial fokus. Tambahkan chapters, caption, thumbnail yang jelas, dan judul yang menyebut hasil akhir.
- **TikTok** — durasi bukan masalah utama; deliverability lebih ditentukan oleh retention, completion rate, replay, dan share. Tutorial coding 4:30 bisa berhasil kalau ritmenya cepat, tetapi lebih sulit untuk penonton baru dibanding versi pendek.
- **Strategi disarankan** — satu master 4:30, lalu:
  - YouTube: upload master 4:30.
  - TikTok: pecah jadi **2 part**:
    - **Part 1 (0:00–2:20)** — hook, konteks bisnis, setup Sheet, dan backend.
    - **Part 2 (2:20–4:30)** — frontend, deploy, warning "This app isn't verified", demo, dan recap.
    - Tiap part diberi hook singkat sendiri dan CTA ke part berikutnya.
  - Jika akun TikTok mendukung long-form dan retention-nya bagus, master 4:30 boleh diupload utuh juga.
- **Reuse footage antar platform** sah-sah saja, tapi jangan hanya ganti resolusi kalau aspect ratio berubah:
  - YouTube: 16:9 (1920×1080).
  - TikTok: 9:16 (1080×1920).
  - Jika konten tetap 16:9 di TikTok, akan ada letterbox dan teks jadi kecil. Kalau memang hanya beda resolusi (misalnya 1080p vs 720p) dengan aspect ratio sama, tidak masalah.
- **Deliverability hygiene**:
  - Export tanpa watermark platform lain.
  - Caption dan safe area disesuaikan per platform.
  - Ukuran teks kode harus tetap terbaca di layar vertikal.
  - Audio VO jelas, tanpa clipping.
  - Thumbnail/cover dan 3 detik pertama harus kuat.


---

## 5. Mapping UI Clone per Scene

| Scene | UI Clone |
|---|---|
| Setup data | Sheets: grid, formula bar, sheet tabs |
| Buka editor | Sheets: `Extensions > Apps Script` |
| Ngoding backend/frontend | Apps Script: file tree, code editor, line numbers |
| Test | Apps Script: Run + execution log |
| Deploy | Apps Script: Deploy modal → success |
| Authorization | Simulasi "This app isn't verified": state 0 → Advanced → state 1 |
| Demo web app | Halaman web app simulasi |
| Closing | Sheets dengan row order baru |

UI clone berada di `clone/`:

- `clone/index.html` — launcher.
- `clone/sheets.html` — Google Sheets.
- `clone/apps-script.html` — Apps Script editor, deployment, warning simulation.

---

## 6. Proses Pengembangan Berbantuan AI Agent

Pengembangan project tutorial boleh melibatkan AI agent atau provider AI lain. Tujuannya mempercepat produksi kode dan aset, bukan mengganti review manusia.

### Prinsip

1. **Satu sumber kebenaran** — kontrak data, nama fungsi, dan struktur folder ditentukan manusia dulu.
2. **AI untuk draft, manusia untuk keputusan** — generated code wajib direview dan dites.
3. **Prompt versioned** — simpan prompt dan output penting di repo.
4. **Cross-review** — provider berbeda boleh dipakai untuk review, test, atau alternatif implementasi.
5. **Jangan kirim secret** ke AI. Gunakan placeholder dan `.env` lokal.
6. **Test di sandbox** sebelum dipakai ke data bisnis asli.

### Peran

| Peran | Tugas |
|---|---|
| Human director | Menentukan skenario, kontrak data, keputusan UX, final review |
| Coding agent | Generate scaffold, implementasi, refactor, test |
| Review agent | Cari bug, edge case, security issue, inkonsistensi |
| Test agent | Generate unit test dan skenario manual |
| Content agent | Storyboard, shot list, caption, narasi |

### Alur End-to-End

#### Step 1 — Brief dan kontrak

Tentukan:

- Nama app, tujuan bisnis, user persona.
- Data model dan status flow.
- Daftar halaman: form, dashboard, detail.
- Kontrak API: action, request, response, error.

Output: `docs/brief.md` dan `docs/api-contract.md`.

#### Step 2 — AI menyusun arsitektur

Prompt:

```text
Kamu adalah senior Google Apps Script engineer.
Berdasarkan brief dan data model ini, buat arsitektur web app:
- struktur file Apps Script
- routing doGet/doPost
- daftar fungsi backend
- modul frontend
- strategi error handling dan locking
- daftar test wajib
Jangan menulis implementasi penuh. Fokus pada keputusan arsitektur dan risiko.
```

Output: `docs/architecture.md`.

#### Step 3 — Core system

File: `Code.gs`, `Config.gs`, `Router.gs`, `Response.gs`, `Errors.gs`.

Isi:

- Konfigurasi Sheet ID, nama sheet, dan setting.
- Router `doGet` / `doPost`.
- Helper response JSON dan HTML.
- Error handling terpusat.
- Lock wrapper.
- Logger.

Prompt:

```text
Implementasikan core system Apps Script sesuai arsitektur ini:
- doGet dan doPost sebagai router
- response helper {ok, data, error}
- try/catch global dengan logging
- LockService untuk operasi tulis
- konfigurasi dari PropertiesService dengan fallback konstanta
Keluarkan kode lengkap per file dan daftar edge case.
```

#### Step 4 — Functions / domain

File: `Orders.gs`, `Products.gs`, `Settings.gs`, `Mail.gs`.

Isi:

- `getProducts`, `getOrders`, `createOrder`, `updateOrderStatus`.
- Validasi domain: produk ada, qty > 0, stok cukup, total dihitung server-side.
- Penulisan row ke Sheet.
- Email konfirmasi.

Prompt:

```text
Implementasikan domain Orders dan Products dengan kontrak API ini.
Aturan:
- validasi semua input
- total dihitung di server, bukan dari client
- gunakan LockService saat menulis
- kembalikan error terstruktur
- buat unit test untuk happy path dan edge case
```

#### Step 5 — Utils

File: `Utils.gs`.

Isi:

- `uuid_`, `now_`, `formatCurrency_`, `sanitize_`, `validateEmail_`, `sheetToObjects_`, `objectsToSheet_`, `parseNumber_`.

Prompt:

```text
Buat util murni untuk Apps Script: id generator, parsing sheet ke object,
validasi email/telepon, sanitasi string HTML, format tanggal dan angka.
Setiap fungsi harus punya contoh pemakaian dan test.
```

#### Step 6 — Frontend

File: `index.html`, `styles.html`, `app.html`, `components.html`.

Isi:

- Form order dengan validasi client.
- Dashboard dengan filter status dan pencarian.
- Komponen table, badge, modal, toast.
- Fetch wrapper ke `google.script.run` atau `doPost`.

Prompt:

```text
Buat frontend Apps Script HTMLService untuk Order Tracker:
- form order
- dashboard admin
- filter dan pencarian
- loading, empty, error state
- aksesibel dan responsive
Gunakan vanilla HTML/CSS/JS, tanpa framework.
Pisahkan partial HTML dan jelaskan cara include().
```

#### Step 7 — Dummy data generator di spreadsheet

File: `Seed.gs`.

Isi:

- `seedProducts(count)`
- `seedOrders(count)`
- `seedSettings()`
- `resetDemoData()`
- Random deterministik opsional agar demo bisa direkam ulang dengan hasil sama.

Aturan:

- Hanya jalan pada spreadsheet demo.
- Konfirmasi sebelum menghapus data.
- Pakai batch write, bukan setValue per cell.
- Hormati header dan data validation.

Prompt:

```text
Buat Seed.gs untuk Google Sheets demo:
- generate 20 produk realistis
- generate 100 order dengan status acak dan tanggal 30 hari terakhir
- isi Settings
- fungsi reset dengan konfirmasi
- batch insert, bukan per cell
- opsi seed deterministik
- jangan menimpa header
Keluarkan kode dan contoh pemakaian.
```

#### Step 8 — Review dan test

Prompt review:

```text
Review kode Apps Script ini seperti senior engineer.
Cari: bug, race condition, validasi yang kurang, kebocoran data,
error handling yang lemah, dan test yang hilang.
Beri temuan berdasarkan severity, jangan langsung rewrite.
```

Test minimum:

- Unit test util dan formula.
- Test domain dengan mock Sheet.
- Test API contract.
- Smoke test deploy.
- Manual test: submit order, update status, email, warning authorization.

#### Step 9 — Integrasi dan recording

- Gabungkan modul.
- Isi Sheet dengan data dummy.
- Rekam scene per scene memakai UI clone.
- Simpan take dan asset per scene.

---

## 7. Pembagian Kerja Multi-Provider AI

Contoh strategi:

| Tahap | Provider A | Provider B |
|---|---|---|
| Arsitektur | Agent utama | Agent review |
| Backend | Agent utama | Agent test |
| Frontend | Agent desain/UI | Agent aksesibilitas |
| Dummy data | Agent data | Agent validasi |
| Dokumentasi | Agent utama | Human edit |

Aturan:

- Jangan gabungkan dua output mentah tanpa review.
- Pilih satu versi sebagai basis.
- Catat alasan memilih.
- Simpan prompt dan output di `docs/ai/`.

---

## 8. Guardrails

- Jangan hardcode credential, API key, atau email pribadi di source.
- Gunakan `PropertiesService` untuk konfigurasi sensitif.
- Validasi semua input di server.
- Lindungi Sheet dengan permission yang benar.
- Batasi akses web app: `Only myself`, `Anyone with Google account`, atau `Anyone`.
- Jelaskan risiko access `Anyone` di video.
- Jangan tampilkan data pelanggan asli saat recording.
- Review generated code sebelum deploy.
- Test authorization flow di akun non-owner bila memungkinkan.

---

## 9. Deliverables

```text
project/
  Code.gs
  Config.gs
  Router.gs
  Orders.gs
  Products.gs
  Mail.gs
  Utils.gs
  Seed.gs
  index.html
  styles.html
  app.html
  docs/
    brief.md
    api-contract.md
    architecture.md
    ai/
    storyboard.md
```

---

## 10. Next Steps

1. Pilih skenario bisnis final.
2. Kunci data model dan API contract.
3. Generate core system dan functions.
4. Generate frontend.
5. Generate dummy data.
6. Test end-to-end.
7. Susun storyboard HyperFrames.
8. Rekam memakai UI clone.
