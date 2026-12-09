# NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING

Dashboard monitoring operasional LIVE (zona waktu **Asia/Makassar / WITA**) yang terintegrasi penuh dengan Google Sheets **DAILY CHECK LIST** dan **AppSheet**.

## Fitur Utama
- **Live Sync Paralel 24 Tab** langsung dari Google Sheets (±1 detik, auto-sync tiap 20 detik di GitHub Pages / 15 detik + SSE di Node server).
- **Deduplikasi Ketat `1 ID Unik = 1 Data`** (case-insensitive & trim) di seluruh KPI, grafik tren harian, grafik fungsi, kinerja staf, dan tabel monitoring.
- **Item Pemeriksaan Langsung dari `inspeksi detail`** (terhubung ke `id_inspeksi` induk, terfilter otomatis theo Tanggal/Shift/Staf/Fungsi/Cari).
- **Normalisasi Otomatis Jam & Tanggal Tertukar**:
  - Jam titik (`10.01.00`, `12.05.00`, `12.05`) & salah-parse Date tahun 2000 → `HH:mm:ss` valid Time Sheets.
  - Tanggal tertukar (`MM/DD/YYYY` ↔ `DD/MM/YYYY`) & tahun typo (`0202` → `2026`) → `dd/mm/yyyy` WITA.
- **Write-Back Langsung ke Google Sheets** (update status Complain & normalisasi sel spreadsheet via `Code.gs`).

## Cara Publikasi Gratis 24/7 di GitHub Pages (3 Menit)

### Opsi A — Upload Langsung Lewat Browser (Tanpa Terminal)
1. Buka https://github.com/new → buat repository baru (misal: `nipah-engineering-monitoring`, pilih **Public**).
2. Klik **uploading an existing file** → seret (drag & drop) file berikut dari `C:\nipah-engineering-monitoring`:
   - `index.html`
   - `sheets-live-client.js`
   - `Code.gs`
   - `.nojekyll`
   - `README.md`
3. Klik **Commit changes**.
4. Masuk ke tab **Settings → Pages** → pada *Build and deployment*:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)` → klik **Save**.
5. Tunggu 1–2 menit → link HTTPS permanen 24/7 Anda siap di:
   `https://<username-github-anda>.github.io/nipah-engineering-monitoring/`

### Opsi B — Push via Git Command Line
```bash
cd C:\nipah-engineering-monitoring
git remote add origin https://github.com/<username-github-anda>/nipah-engineering-monitoring.git
git push -u origin main
```
Lalu aktifkan **Settings → Pages → Branch: `main` / `/ (root)`**.

### Menghubungkan Write-Back (Update Complain Langsung ke Spreadsheet)
1. Deploy `Code.gs` di **Ekstensi → Apps Script** sebagai Web App (`Execute as: Me`, `Who has access: Anyone`) untuk mendapatkan URL `https://script.google.com/macros/s/.../exec`.
2. **Untuk 1 perangkat:** buka link GitHub Pages → klik **"Read Live (Setup Write)"** di pojok kanan atas → tempel URL `/exec` → klik **"Simpan & Tes Koneksi"**.
3. **Untuk seluruh HP tim otomatis:** isi `DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/.../exec';` di baris atas `sheets-live-client.js` lalu commit/push ulang ke GitHub.
