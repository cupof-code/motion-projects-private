# Hand-over — Video "Order Tracker dengan Google Apps Script"

Status per 13 Desember 2026. Dokumen ini untuk memulai sesi chat baru. Salin blok **Prompt** di bawah ke sesi baru.

---

## Prompt untuk sesi baru

```text
Lanjutkan produksi video tutorial "Building a Business Order Tracker with Google Apps Script"
di repo ini (motion-projects-private, HyperFrames).

Sebelum mulai:
1. Baca memori repo: appscript-tutorial-production-decisions, appscript-tutorial-assets-and-vo-facts,
   render-pipeline-architecture, dan zed-acp-client-shell-and-workflows (shell di sini adalah Git Bash).
2. Baca AGENTS.md, docs/appscript-tutorial/HANDOVER.md, dan docs/appscript-tutorial/storyboard-and-vo.md.
3. Load skill /hyperframes (lalu /hyperframes-cli dan /media-use bila perlu) sebelum menulis komposisi.

Tugas sesi ini: kerjakan "Langkah berikutnya" di HANDOVER.md secara berurutan, mulai dari
pekerjaan dasar proyek, lalu Scene 1 (Hook) versi YouTube sebagai percontohan.
Berhenti setelah Scene 1 selesai ditulis dan tunjukkan perintah check/snapshot yang harus saya
jalankan di Codespaces. Jangan render atau menjalankan Chromium headless di laptop Windows ini.
Tanyakan dulu sebelum commit atau push.
```

---

## Keputusan yang sudah final

| Topik | Keputusan |
| --- | --- |
| Proyek | Satu per platform: `projects/yt/appscript-tutorial/` (1920×1080) dan `projects/tiktok/appscript-tutorial/` (1080×1920). TikTok **tidak** dipecah jadi part. |
| Storyboard & VO | `docs/appscript-tutorial/storyboard-and-vo.md` adalah acuan utama, 8 scene, 4:30. |
| VO | ElevenLabs, `assets/appscript-tutorial/voice-over/vo-1..8.mp3` (satu file per scene). Tempo diperlambat dengan **trimming**: potong per kalimat, beri jeda baru. Jangan regenerate, jangan `data-playback-rate`. |
| UI | Clone di `assets/appscript-tutorial/clone/` hanya referensi. Bangun ulang UI khusus per state/interaksi. Tampilan dan nama produk Google boleh dipertahankan; akun, email, avatar, nama spreadsheet, script ID, URL deployment, dan data pelanggan dibuat dummy. |
| Source code demo | `assets/appscript-tutorial/demo-source-code/app/`. Versi lama diarsip di `assets/appscript-tutorial/_archive/project-demo/`. |
| Peringatan otorisasi | Tetap ditampilkan di Scene 6 (Deploy). |
| Penggabungan klip | Klip MP4 per scene digabung di repo publik, bukan di repo ini. |

## Yang sudah dikerjakan

- `AGENTS.md` diperbarui untuk struktur `projects/yt/` dan `projects/tiktok/`.
- `.github/workflows/dispatch-render.yml` ditulis ulang: deteksi `projects/<jenis>/<nama>/`, diff dari `github.event.before`, matrix per proyek, proyek tanpa `render.json` dilewati, `RUN_ID` diawali jenis proyek. Logika deteksi sudah diuji lokal; langkah rclone/Mega/dispatch belum terbukti di GitHub Actions.
- `project-demo/` dipindah ke `assets/appscript-tutorial/_archive/`.

**Belum di-commit:** perubahan workflow, serta folder `assets/` dan `docs/` yang masih untracked. Commit yang tidak menyentuh `projects/**` tidak memicu render.

## Kondisi kedua proyek saat ini

- Masih scaffold `hyperframes init`: `index.html` berisi judul "Title" 10 detik, tanpa `render.json`, `compositions/`, atau `assets/`.
- `projects/tiktok/appscript-tutorial/index.html` masih 1920×1080 (harus 1080×1920).
- `.hyperframes/preview/` ikut ter-commit dan belum ada di `.gitignore`.
- Ada `AGENTS.md`/`CLAUDE.md` per proyek yang menyuruh `npm run render`; aturan root AGENTS.md yang berlaku.

## Langkah berikutnya

1. **Dasar proyek (kedua proyek)**
   - Ubah kanvas TikTok ke 1080×1920.
   - Tambah `.hyperframes/` ke `.gitignore` dan keluarkan cache preview dari index Git (`git rm --cached`).
   - Sepakati letak scene: konvensi HyperFrames `compositions/<scene>.html`, lalu selaraskan contoh di AGENTS.md §3/§4 dan isi `render.json` (`"compositions": ["compositions/hook.html", ...]`). Pastikan worker publik menerima path dengan subfolder.
   - Nama scene generik: `hook`, `architecture`, `setup`, `backend`, `frontend`, `deploy`, `demo`, `recap`.
   - Salin aset yang dibutuhkan dari `assets/appscript-tutorial/` ke `assets/` tiap proyek (VO, font). Folder proyek harus mandiri agar ikut terkemas.
2. **Audio**
   - Normalisasi VO ke sekitar −16 LUFS, true peak ≤ −1 dBTP (`npx hyperframes normalize-audio`, di Codespaces).
   - Tentukan titik potong per kalimat dari daftar jeda di memori `appscript-tutorial-assets-and-vo-facts`, cek dengan telinga atau transkrip.
   - Setiap scene membawa audionya sendiri; root `index.html` tidak pernah dirender.
3. **Timing**
   - Hitung ulang durasi scene setelah jeda ditambahkan. Scene 1 sudah melebihi slot 0,43 s; Scene 6 terlalu sempit untuk visualnya. Konfirmasi total durasi baru ke owner bila bergeser dari 4:30.
4. **Scene 1 (Hook) versi YouTube sebagai percontohan**
   - Visual: form web app (rebuild dari `index.html`/`styles.html`, font Inter) → klik Kirim → row baru di tab Orders → stok berkurang di tab Products.
   - Overlay: "Google Sheets as Storage", "Google Apps Script", "No Separate Server Required".
   - VO-1 di-trim; semua gerak lewat GSAP timeline yang di-pause, tanpa timer atau angka acak.
   - Setelah selesai: berikan perintah `npx hyperframes check --json` dan `snapshot` untuk dijalankan owner di Codespaces.
5. Setelah percontohan disetujui: Scene 2–8 versi YouTube, lalu adaptasi 9:16 untuk TikTok (zoom ke area penting, teks kode diperbesar 2–3×, baris kode dipecah).

## Hal terbuka yang perlu diingat

- Worker publik (`worker-matrix.yml` dan langkah penggabungan) ada di repo `motion-projects`, di luar workspace ini. Syarat penggabungan: semua klip sama resolusi/fps/codec/format audio, setiap klip punya track audio, urutan mengikuti `compositions`.
- `.kiro/steering/hyperframes-rules.md` punya kesalahan (atribut `data-composition` seharusnya `data-composition-id`, `fileMatchPattern` perlu berbentuk array, `components/` vs `compositions/components`). Folder `.kiro/` di-gitignore, jadi tidak ikut ke Codespaces.
- Skill HyperFrames tidak di-commit; pasang ulang di Codespaces dari `skills-lock.json`.
