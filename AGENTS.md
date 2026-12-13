# AGENTS.md — Private Repository (`motion-projects-private`)

## 1. Peran & Konteks Repositori

Repositori ini adalah **sumber utama (source of truth) bersifat privat** untuk pengembangan proyek video berbasis **HyperFrames**.

- **Tanggung Jawab Repo Ini:** Menyimpan kode komposisi HTML/CSS/JS, aset media, konfigurasi `render.json`, menjalankan validasi/audit di Codespaces, lalu mengemas proyek ke cloud storage (**Mega** via `rclone`) dan mengirimkan sinyal `repository_dispatch` ke **Repo Public** untuk eksekusi _matrix rendering_.
- **Jenis Proyek:** Proyek dibagi menurut platform tujuan, yaitu **YouTube** (`projects/yt/`) dan **TikTok** (`projects/tiktok/`). Detailnya ada di §3.
- **Batasan Utama:** Jangan menjalankan _rendering_ video produksi skala penuh di PC lokal maupun di dalam Codespaces/workflow repo privat.

---

## 2. Arsitektur Lingkungan Kerja & Batasan Hardware

Alur kerja ini dirancang dengan memisahkan peran antara mesin lokal, ruang pengembangan cloud, dan mesin _render_ paralel:

1. **Client Lokal (Windows 10 Pro — Kiro IDE):**
   - **Spesifikasi:** Lenovo ThinkPad (`20HES0EH00`), Intel Core i5-7300U (2-core / 4-thread @ 2.60GHz), 12 GB RAM, Intel HD Graphics 620, monitor eksternal 1920×1080.
   - **Peran:** Berfungsi murni sebagai _thin client_ untuk menulis kode di **Kiro IDE** yang terhubung secara remote ke Codespaces serta meninjau hasil video akhir.
   - **Aturan Ketat Lokal:** **DILARANG** menjalankan _headless_ Chromium rendering, FFmpeg encoding berat, atau Docker Desktop di mesin Windows lokal karena keterbatasan 2-core fisik, GPU terintegrasi, dan headroom RAM 12 GB.
2. **Cloud Workspace (GitHub Codespaces — 4-Core / 16 GB RAM):**
   - **Peran:** Lingkungan eksekusi utama untuk repo privat. Digunakan untuk _checking_ (`npx hyperframes check`), audit struktur proyek, _linting_, dan operasi Git.
   - **Aturan Codespaces:** Gunakan mesin 4-core / 16 GB RAM hanya untuk pengembangan dan validasi ringan; hentikan (_stop_) _codespace_ setelah sesi selesai agar kuota jam dan penyimpanan tetap hemat.
3. **Cloud Render Farm (Repo Public — GitHub Actions Matrix):**
   - **Peran:** Menangani seluruh proses _rendering_ paralel HyperFrames + FFmpeg secara _stateless_ setelah menerima pemicu `repository_dispatch` dari repo ini.
   - **Pembagian Job:** `worker-matrix.yml` di Repo Public memecah array `compositions` dari `client_payload` menjadi job paralel melalui `strategy.matrix.composition`. Satu job merender satu file scene secara terpisah.
   - **Output Render:** File `.mp4` tiap scene diunggah dengan `rclone` ke Mega, di direktori `mega:hyperframes-pipeline/renders/<RUN_ID>/`. Hasil render **tidak** disimpan sebagai GitHub Actions Artifact di Repo Public, agar tetap privat dan tidak membebani batas artifact.

---

## 3. Struktur Direktori Wajib

```text
motion-projects-private/
├── .github/
│   └── workflows/
│       └── dispatch-render.yml       # Workflow pengemas proyek & pengirim event dispatch
├── .devcontainer/                    # (Opsional) Konfigurasi environment Codespaces
├── projects/
│   ├── yt/                           # Proyek video YouTube
│   │   └── <nama-proyek>/
│   │       ├── index.html            # Entry atau preview utama
│   │       ├── scene-1.html          # Komposisi mandiri untuk matrix render
│   │       ├── scene-2.html          # Komposisi mandiri untuk matrix render
│   │       ├── assets/               # Gambar, font, audio, video milik proyek ini
│   │       └── render.json           # Konfigurasi kualitas & daftar komposisi
│   └── tiktok/                       # Proyek video TikTok
│       └── <nama-proyek>/
│           ├── index.html
│           ├── scene-1.html
│           ├── assets/
│           └── render.json
├── AGENTS.md                         # Panduan instruksi agen AI untuk repo ini
├── README.md                         # Dokumentasi singkat repositori
└── .gitignore                        # Mengabaikan node_modules, renders, dist, dan file temp
```

### Jenis Proyek

| Folder             | Platform | Orientasi      | Ukuran kanvas default |
| ------------------ | -------- | -------------- | --------------------- |
| `projects/yt/`     | YouTube  | Landscape 16:9 | 1920×1080             |
| `projects/tiktok/` | TikTok   | Vertikal 9:16  | 1080×1920             |

- **Satu proyek = satu folder** di `projects/yt/<nama-proyek>/` atau `projects/tiktok/<nama-proyek>/`. Folder inilah yang dikemas menjadi arsip `.tar.gz` dan dikirim ke render farm.
- Jangan menaruh file proyek langsung di `projects/yt/` atau `projects/tiktok/`, dan jangan menaruh proyek langsung di `projects/`.
- Semua scene dalam satu proyek wajib memakai ukuran kanvas sesuai jenisnya, agar seluruh klip `.mp4` hasil render punya resolusi yang sama.
- Menambah jenis proyek baru (misalnya platform lain) berarti memperbarui dokumen ini dan memastikan `dispatch-render.yml` tetap mendeteksi proyek pada kedalaman `projects/<jenis>/<nama-proyek>/`.

---

## 4. Aturan Standar Proyek & `render.json`

Setiap folder proyek (`projects/yt/<nama-proyek>/` atau `projects/tiktok/<nama-proyek>/`) wajib memiliki file `render.json` yang valid sebelum di-_push_ ke branch `main`:

```json
{
  "quality": "delivery",
  "compositions": ["scene-1.html", "scene-2.html"]
}
```

- **Penamaan File Komposisi:** Gunakan nama generik (misalnya `scene-1.html`, `intro.html`, `outro.html`). **Hindari** mencantumkan nama klien, merek rahasia, atau informasi sensitif pada nama file komposisi karena array `compositions` akan dikirim dalam _payload_ ke workflow Repo Public dan terlihat di log publik.
- **Penamaan Folder Proyek:** Nama folder proyek ikut masuk ke `run_id` dan `archive_file` di _payload_, sehingga juga terlihat di log Repo Public. Terapkan aturan nama generik yang sama.
- **Aset Relatif:** Pastikan seluruh aset (gambar, font, audio, video) berada di dalam folder proyek masing-masing dan dipanggil menggunakan path relatif agar tetap utuh saat dikemas menjadi arsip `.tar.gz`.

---

## 5. Alur Kerja Pengembangan & Validasi (Untuk AI Agent & Developer)

Saat membuat atau memodifikasi proyek di Kiro IDE (terhubung ke Codespaces):

1. **Validasi Struktur & JSON:** Pastikan proyek berada di `projects/yt/<nama-proyek>/` atau `projects/tiktok/<nama-proyek>/`, `render.json` dapat di-parse oleh `jq`, dan seluruh file yang terdaftar di `compositions` benar-benar ada di folder proyek tersebut.
2. **Checking & Audit HyperFrames (Di Codespaces):** Jalankan `npx hyperframes check` pada folder proyek untuk mendeteksi error sintaks, aset hilang, atau masalah durasi/frame sebelum melakukan `git push`.
3. **Audit Privasi & Kebersihan Git:**
   - Pastikan tidak ada file kredensial (`rclone.conf`, `.env`, token) yang masuk ke staging area Git.
   - Pastikan folder berat (`node_modules/`, `renders/`, `dist/`) tercatat di `.gitignore`.
4. **Trigger Render:** Lakukan `git push origin main` hanya setelah perubahan pada `projects/**` siap dirender. Workflow `dispatch-render.yml` akan otomatis berjalan, mengunggah paket ke `mega:hyperframes-pipeline/queue/`, lalu memicu Repo Public. Hasil `.mp4` per scene muncul di `mega:hyperframes-pipeline/renders/<RUN_ID>/`.

---

## 6. Secrets & Variabel Lingkungan

Repo ini bergantung pada **GitHub Actions Secrets** berikut (jangan pernah hardcode nilainya di dalam kode):

- `PUBLIC_DISPATCH_TOKEN`: Personal Access Token (PAT) dengan izin `Actions: Read and write` dan `Contents: Read and write` pada Repo Public.
- `RCLONE_CONFIG_DATA`: Isi konfigurasi lengkap `rclone.conf` yang terhubung ke remote Mega.

---

## 7. Instruksi Khusus untuk AI Coding Assistant

- Jangan pernah menyarankan atau mengeksekusi perintah `hyperframes render` atau `docker` di mesin lokal Windows; seluruh proses render harus diarahkan melalui alur `git push` → `dispatch-render.yml` → Repo Public Matrix Worker.
- Ketika diminta membuat proyek baru, tentukan dulu jenisnya (YouTube atau TikTok) dan tanyakan jika tidak jelas. Buat proyek di `projects/yt/<nama-proyek>/` atau `projects/tiktok/<nama-proyek>/` dengan ukuran kanvas sesuai tabel di §3.
- Ketika membuat atau menghapus scene, perbarui daftar `compositions` di `render.json` proyek tersebut secara otomatis.
- Prioritaskan animasi berbasis CSS/Web Animations/GSAP yang deterministik dan kompatibel dengan _headless_ Chromium HyperFrames (hindari `requestAnimationFrame` bebas waktu atau ketergantungan jaringan eksternal yang lambat).
- Jangan mengubah `.github/workflows/dispatch-render.yml` kecuali diminta secara eksplisit untuk memperbarui skema _payload_, path remote Mega, atau deteksi path proyek.
