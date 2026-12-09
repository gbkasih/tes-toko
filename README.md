# Katalog Toko + Pemesanan Otomatis WhatsApp

Website katalog toko online yang ringan, tampil rapi di HP & laptop, dan terhubung otomatis dengan **Google Sheets** (sebagai database produk & pesanan) serta **Fonnte** (untuk kirim tagihan & balas pesan WhatsApp otomatis).

**Cara kerjanya sederhana:**
1. Pembeli memilih barang di website, mengisi **Nama**, **Nomor WhatsApp**, dan **Catatan**, lalu klik **Pesan Sekarang**.
2. Pesanan otomatis masuk ke **Google Sheets** dengan nomor invoice unik (contoh: `INV-20261205-1234`).
3. **Fonnte** otomatis mengirim rincian tagihan & rekening ke WhatsApp pembeli, serta mengirim notifikasi ke WhatsApp admin.
4. Di website langsung muncul popup **Pesanan Berhasil Dibuat** berisi nomor invoice.

> **Tidak perlu server berbayar atau coding rumit.** Frontend website ini 100% statis (HTML, CSS, JavaScript biasa) sehingga bisa dijalankan gratis selamanya di **GitHub Pages**, **Netlify**, **Vercel**, atau **Cloudflare Pages**.

---

## Yang Perlu Disiapkan Sebelum Mulai

Sebelum mengikuti panduan, siapkan 3 hal gratis ini terlebih dahulu:
- [ ] **Akun Google (Gmail)** — untuk membuat Google Sheets dan menjalankan Google Apps Script.
- [ ] **Akun Fonnte** ([fonnte.com](https://fonnte.com)) — dan 1 nomor WhatsApp yang sudah di-scan QR (berstatus *Connected*) untuk mengirim pesan otomatis.
- [ ] **Akun Hosting Gratis** (pilih salah satu): **GitHub** (github.com), **Netlify** (netlify.com), **Vercel** (vercel.com), atau **Cloudflare** (dash.cloudflare.com).

> **Ingin lihat tampilannya dulu sebelum setup?**
> Bisa! Tanpa mengisi apa pun di Google Sheets, website tetap bisa dibuka dan otomatis menampilkan produk contoh dari file `produk.js`.

---

## Langkah 1 — Siapkan Google Spreadsheet (Database Toko)

Google Sheets akan menjadi tempat menyimpan daftar produk, daftar pesanan masuk, dan pengaturan toko Anda.

1. Buka [sheets.google.com](https://sheets.google.com) lalu login dengan akun Google Anda.
2. Klik **Blank spreadsheet** (*Spreadsheet kosong*) untuk membuat file baru.
3. Ganti judul spreadsheet di pojok kiri atas, misalnya menjadi: `Database Toko Online`.
4. Biarkan halaman spreadsheet ini tetap terbuka.

---

## Langkah 2 — Pasang Kode Backend (`backend-gas/Code.gs`)

Sekarang kita hubungkan spreadsheet tadi dengan script pengelola pesanan.

1. Di Google Sheets Anda, klik menu atas **Extensions → Apps Script** (*Ekstensi → Apps Script*).
2. Akan terbuka tab baru berisi editor kode. Hapus seluruh teks kode bawaan yang ada di layar (`function myFunction() { ... }`).
3. Di komputer Anda, buka file [`backend-gas/Code.gs`](backend-gas/Code.gs) (pakai Notepad, TextEdit, atau VS Code), lalu **salin seluruh isinya**.
4. **Tempel** seluruh kode tersebut ke editor `Code.gs` di browser tadi.
5. Tekan `Ctrl + S` (Windows) atau `Cmd + S` (Mac) untuk menyimpan. Beri nama proyek, misalnya `Backend Katalog WA`.

### Buat 3 Tab Otomatis (+ Opsional Data Dummy Siap Coba)
Anda tidak perlu membuat tabel maupun mengetik header kolom satu per satu. Pilih **salah satu** fungsi berikut di Apps Script:
- **`setupDenganDataDummy`** *(disarankan untuk pemula)* — otomatis membuat 3 tabel berformat rapi sekaligus mengisi **6 produk contoh** dan **2 pesanan contoh** supaya langsung bisa diuji coba di website.
- **`setupSheets`** — hanya membuat 3 tabel kosong beserta header dan pengaturan bawaan (cocok jika Anda langsung ingin mengisi produk asli sendiri).

**Cara menjalankannya:**
1. Di bagian atas editor Apps Script, lihat dropdown pemilih fungsi di sebelah tombol **Run** (*Jalankan*).
2. Pilih **`setupDenganDataDummy`** (atau `setupSheets`).
3. Klik tombol **Run** (*Jalankan*).
4. **Jika muncul jendela permintaan izin (hanya pertama kali):**
   - Klik **Review permissions** (*Tinjau izin*).
   - Pilih akun Google Anda.
   - Jika muncul peringatan *"Google hasn't verified this app"*, klik tulisan kecil **Advanced** (*Lanjutan*), lalu klik **Go to Backend Katalog WA (unsafe)**.
   - Klik **Allow** (*Izinkan*).
5. Tunggu beberapa detik sampai tulisan *Execution completed* muncul di bawah.
6. Kembali ke tab **Google Sheets**. Sekarang otomatis sudah ada **3 tab tabel yang rapi**:
   - **`Produk`** — berisi daftar barang/jasa yang dijual (jika pakai `setupDenganDataDummy`, sudah ada 5 produk `Aktif` + 1 contoh `Nonaktif`).
   - **`Pesanan`** — otomatis terisi setiap ada pembeli yang checkout (sudah ada `INV-DUMMY-0001` & `INV-DUMMY-0002` jika pakai data dummy).
   - **`Pengaturan`** — tempat menyimpan token Fonnte, nomor WA admin, dan info rekening.

---

## Langkah 3 — Cek / Edit Daftar Produk & Pengaturan Toko

### A. Tab `Produk`
Jika Anda menjalankan `setupDenganDataDummy`, tab **`Produk`** sudah terisi data contoh dan website sudah siap langsung dicoba. Anda tinggal mengedit barisnya atau menambah produk baru di baris berikutnya (baris ke-1 jangan diubah):

| Kolom | Cara Mengisi | Contoh |
|---|---|---|
| `id` | Kode unik singkat tanpa spasi | `kopi-01` |
| `nama` | Nama produk atau jasa | `Kopi Arabika Gayo 250g` |
| `kategori` | Kelompok produk (untuk tombol filter) | `Minuman` |
| `harga` | Angka harga saja (tanpa `Rp`, tanpa titik) | `65000` |
| `satuan` | Satuan barang (opsional) | `pack` |
| `deskripsi` | Penjelasan singkat produk | `Kopi pilihan sangrai medium.` |
| `gambar` | Link foto URL (opsional; kosongkan untuk gambar ilustrasi bawaan) | `https://contoh.com/kopi.jpg` |
| `status` | Tulis persis **`Aktif`** supaya tampil di web | `Aktif` |

> **Tips:** Jika ada produk yang habis atau sementara tidak dijual, cukup ganti kolom `status` menjadi `Nonaktif` tanpa perlu menghapus barisnya. Jika memakai `setupDenganDataDummy`, Anda bisa menghapus baris contoh kapan saja saat toko siap berjualan.

### B. Mengisi Tab `Pengaturan`
Buka tab **`Pengaturan`**, lalu ubah isi di kolom **`value`** (kolom B) atau edit langsung lewat halaman Admin ([`admin.html`](admin.html)):
- **`fonnte_token`**: token API perangkat dari dashboard Fonnte (lihat Langkah 4).
- **`wa_admin`**: isi nomor WhatsApp Anda sebagai admin dengan awalan **`628`** (tanpa `+`, tanpa spasi, tanpa tanda `-`). Contoh: `6281234567890`.
- **`admin_pin`**: PIN login ke dashboard [`admin.html`](admin.html) (bawaan awal `123456` — **segera ubah** setelah login pertama).
- **`nama_toko` & `slogan`**: nama toko dan slogan singkat di header website.
- **`hero_judul` & `hero_deskripsi`**: judul serta subjudul header editorial di halaman depan toko.
- **`tema_utama`, `tema_latar`, `tema_panel`, `tema_teks`, `tema_mode`, `tema_radius`, `tema_font`**: pengaturan warna, mode terang/gelap, kelengkungan sudut, dan pilihan font toko (bisa diubah secara visual dengan *Live Preview* dari tab **Pengaturan & Design Web** di `admin.html`).
- **`info_pembayaran`**: nomor rekening bank / e-wallet / instruksi transfer toko Anda.
- **`template_konfirmasi`**: format pesan otomatis ke pembeli (pertahankan placeholder `{{nama}}`, `{{invoice}}`, `{{rincian}}`, `{{total}}`, `{{catatan}}`, dan `{{info_pembayaran}}`).

---

## Langkah 4 — Aktifkan Web App & Hubungkan Fonnte (WhatsApp)

### A. Jadikan Apps Script sebagai Web App (API)
1. Kembali ke tab **Apps Script**, klik tombol biru **Deploy → New deployment** di pojok kanan atas.
2. Klik ikon **roda gigi** di sebelah *Select type* → pilih **Web app**.
3. Isi pengaturannya **persis seperti ini**:
   - **Description**: `Versi 1`
   - **Execute as**: **`Me`** *(email Anda)*
   - **Who has access**: **`Anyone`** *(wajib pilih ini agar website & Fonnte bisa terhubung tanpa login)*
4. Klik **Deploy**.
5. Akan muncul **Web app URL** (link panjang yang berakhiran `/exec`). Klik **Copy** untuk menyalin link tersebut.

### B. Tempel URL ke File `config.js`
1. Buka file [`config.js`](config.js) di folder proyek Anda.
2. Tempel link `/exec` tadi ke dalam tanda kutip pada `GAS_WEB_APP_URL`:
   ```js
   var GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxxxxxxxxxxxx/exec";
   ```
3. Simpan file `config.js`.

### C. Hubungkan Token & Webhook di Dashboard Fonnte
1. Login ke [md.fonnte.com](https://md.fonnte.com) dan pastikan perangkat WhatsApp Anda berstatus **Connect**.
2. Buka menu **Device**, salin **Token** perangkat Anda, lalu tempel ke sheet **`Pengaturan`** pada baris **`fonnte_token`** (kolom `value`).
3. Masih di menu **Device** Fonnte, klik **Edit** pada perangkat Anda.
4. Pada kolom **Webhook URL**, tempel **Web app URL (`/exec`)** yang sama seperti di `config.js`, lalu klik **Save / Update**.

> **Fitur Balas Otomatis 2-Arah sudah aktif!**
> Setelah Webhook terpasang, pembeli bisa membalas WhatsApp toko dengan format:
> - `STATUS INV-20261205-1234` → bot otomatis membalas status pesanan terbaru.
> - `KONFIRMASI INV-20261205-1234` → bot mengubah status di sheet `Pesanan` menjadi *Menunggu Verifikasi Admin* dan memberi kabar ke `wa_admin`.
> *(Jika tadi menjalankan `setupDenganDataDummy`, Anda juga bisa langsung mengetes webhook memakai invoice contoh `INV-DUMMY-0001`.)*

---

## Langkah 5 — Upload Website ke Hosting Gratis

Pilih salah satu layanan gratis di bawah ini. Tidak ada biaya server sama sekali.

### Pilihan 1: Netlify Drop (Paling Mudah, Cukup Drag & Drop)
Cocok untuk pemula karena tidak perlu akun GitHub atau perintah terminal.
1. Pastikan file `config.js` di folder proyek sudah terisi URL `/exec`.
2. Buka [app.netlify.com/drop](https://app.netlify.com/drop) dan login (bisa pakai akun Google).
3. Tarik (*drag & drop*) seluruh folder proyek Anda ke kotak upload di halaman tersebut.
4. Tunggu beberapa detik — website Anda langsung online dengan alamat `https://nama-acak.netlify.app` (bisa diganti di **Site settings → Change site name**).

### Pilihan 2: GitHub Pages (Gratis & Rapi)
1. Buat akun dan login di [github.com](https://github.com).
2. Klik tombol **+** di pojok kanan atas → **New repository**. Beri nama misalnya `toko-saya`, pilih **Public**, lalu klik **Create repository**.
3. Di halaman repo baru tersebut, klik **uploading an existing file** (atau **Add file → Upload files**).
4. Tarik semua file & folder frontend (`index.html`, `admin.html`, `config.js`, `app.js`, `admin.js`, `produk.js`, `style.css`, `tema.css`, `tema.js`, dan folder `img/`) ke kotak upload, lalu klik **Commit changes**.
5. Buka tab **Settings → Pages** di repository Anda.
6. Pada bagian **Source**, pilih **Deploy from a branch** → pada **Branch** pilih **`main`** dan **`/ (root)`** → klik **Save**.
7. Tunggu 1–2 menit lalu refresh halaman. Link toko online Anda akan muncul di atas (contoh: `https://username.github.io/toko-saya/`).

### Pilihan 3: Vercel (Otomatis Update dari GitHub)
1. Jika file sudah di-upload ke GitHub, buka [vercel.com](https://vercel.com) dan login dengan GitHub.
2. Klik **Add New → Project**, pilih repository `toko-saya`, lalu klik **Import**.
3. Pada **Framework Preset**, biarkan **`Other`** (jangan ubah *Build Command*).
4. Klik **Deploy**. Dalam beberapa detik situs online di `https://toko-saya.vercel.app`.

### Pilihan 4: Cloudflare Pages
1. Login ke [dash.cloudflare.com](https://dash.cloudflare.com) → pilih **Workers & Pages → Create → Pages**.
2. Pilih **Upload assets** untuk upload folder langsung, atau **Connect to Git** untuk mengambil dari GitHub.
3. Biarkan *Framework preset* **None** dan klik **Save and Deploy**.

---

## Cara Menguji Website di Komputer Sendiri (Opsional)

Jika ingin mengetes tampilan di laptop sebelum di-upload:
1. Buka terminal/command prompt di dalam folder proyek.
2. Jalankan salah satu perintah server lokal berikut:
   - Pakai Node.js: `npx serve .`
   - Atau pakai ekstensi **Live Server** di VS Code (klik kanan `index.html` → *Open with Live Server*).
3. Buka alamat lokal yang tampil di browser.

> **Catatan:** Membuka `index.html` dengan klik ganda langsung (`file://`) kurang disarankan saat menguji koneksi Google Sheets karena pembatasan keamanan browser modern.

---

## Langkah 6 — Mengelola Toko via Dashboard Admin (`admin.html`)

Selain mengedit langsung di Google Sheets, Anda bisa mengelola pesanan, produk, dan desain tampilan website dari halaman admin:
1. Buka **`admin.html`** di website Anda (misal `https://toko-anda.netlify.app/admin.html` atau `http://localhost:.../admin.html`).
2. Masukkan **PIN Admin** (bawaan awal: **`123456`**) lalu klik **Masuk Dashboard**.
3. Gunakan 3 tab yang tersedia:
   - **Pesanan**: cari & filter pesanan, klik **Chat WA** untuk menghubungi pembeli langsung, ubah status pesanan (`Menunggu Pembayaran` → `Diproses` → `Dikirim` → `Selesai`), serta centang **Kirim WA** jika ingin mengirim notifikasi update status otomatis via Fonnte.
   - **Produk**: tambah, edit, hapus produk dengan pratinjau URL foto langsung, serta toggle cepat status `Aktif` / `Nonaktif`.
   - **Pengaturan & Design Web**: ubah `nama_toko`, `wa_admin`, `fonnte_token`, `admin_pin`, `info_pembayaran`, `template_konfirmasi`, sekaligus ubah warna, border radius, font, dan teks header dengan **Live Preview** (atau klik **Reset ke Default Minimalis**) lalu tekan **Simpan Perubahan**.

---

## Cara Ganti Nama Toko, Warna, Logo & Ongkir

- **Lewat Dashboard Admin (disarankan):** buka [`admin.html`](admin.html) → tab **Pengaturan & Design Web** → ubah nama toko, teks header, warna, radius, atau font, lalu klik **Simpan Perubahan** (otomatis dimuat pengunjung saat membuka `index.html`).
- **Lewat file bawaan (fallback):** ubah [`tema.js`](tema.js) (`nama` & `mode`), [`tema.css`](tema.css) (token warna/radius/font default), [`produk.js`](produk.js) (`logo`, `slogan`, `ongkir`, `gratisOngkirMin`), dan [`index.html`](index.html). Untuk logo geometris bawaan di `produk.js`, `logo` dibiarkan `''`; isi path gambar (mis. `'img/logo.svg'`) jika ingin memakai logo gambar sendiri.

---

## Tanya Jawab & Masalah yang Sering Terjadi (Pemula)

- **Produk dari Google Sheets tidak muncul, yang tampil malah produk contoh (`Rupa Lokal`)?**
  1. Cek file `config.js`: pastikan `GAS_WEB_APP_URL` sudah diisi URL Web App yang berakhiran `/exec` (bukan link spreadsheet-nya!).
  2. Cek tab `Produk` di Google Sheets: pastikan kolom `status` tertulis persis **`Aktif`** (huruf tidak salah ketik dan tidak ada spasi berlebih).
  3. Cek setting Deploy di Apps Script: pastikan **Who has access** diset ke **`Anyone`**.

- **Pesanan berhasil masuk ke sheet `Pesanan`, tapi WhatsApp tidak terkirim?**
  1. Cek kolom `status_wa` di baris pesanan tersebut pada tab `Pesanan` untuk melihat pesan penyebabnya.
  2. Pastikan `fonnte_token` di tab `Pengaturan` sudah diganti dengan Token asli dari dashboard Fonnte dan perangkat WhatsApp Anda di Fonnte berstatus **Connect**.
  3. Pastikan format `wa_admin` diawali `628...`.

- **Saya baru saja mengubah kode di `Code.gs`, kenapa perubahannya belum berefek?**
  Di Apps Script, menyimpan file (`Ctrl + S`) saja belum memperbarui Web App. Anda harus klik **Deploy → Manage deployments → klik ikon pensil (Edit) → Version: New version → Deploy**.

- **Panduan teknis lebih detail?**
  Lihat juga [`PANDUAN_SETUP.md`](PANDUAN_SETUP.md).

---

## Daftar File Penting
```
katalog-toko-wa/
├── index.html          # Halaman utama toko (Swiss-minimalist) & modal sukses
├── admin.html          # Halaman Dashboard Admin (login PIN, pesanan, produk, desain)
├── config.js           # Tempat menempelkan URL Web App Google Apps Script
├── produk.js           # Pengaturan nama/ongkir & data produk cadangan (fallback)
├── app.js              # Logika katalog dinamis, tema dari Sheets, keranjang, & checkout
├── admin.js            # Logika login PIN, CRUD pesanan/produk, & live design editor
├── style.css           # Desain Swiss-editorial, mode gelap/terang, responsif & admin
├── tema.css, tema.js   # Token tema bawaan, font, nama toko, & mode
├── img/                # Folder gambar logo & foto cadangan produk
├── backend-gas/
│   └── Code.gs         # Backend Google Apps Script (setup, API toko, Admin CRUD, Fonnte)
└── PANDUAN_SETUP.md    # Panduan setup teknis lengkap
```

---

<!-- kredit-maliki -->
## Lisensi & Kredit

Template dasar ini dibuat oleh **Maliki Saputra** ([@malikisaputra](https://malikisaputra.biz.id)) dengan lisensi **MIT + syarat atribusi wajib** (lihat [`LICENSE`](LICENSE)).
- Gratis dipakai untuk keperluan usaha atau organisasi Anda dan bebas dimodifikasi.
- **Kredit di footer halaman (`index.html`), komentar kepala berkas, dan `LICENSE` wajib dipertahankan** serta tidak boleh dijual kembali sebagai template tanpa izin kreatornya.
