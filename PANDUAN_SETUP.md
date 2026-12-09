# Panduan Setup Sistem Pemesanan Otomatis (Google Sheets + Fonnte WhatsApp)

Panduan ini menjelaskan langkah demi langkah menghubungkan katalog toko web statis Anda dengan **Google Sheets** sebagai database produk & pesanan, serta **Fonnte API** untuk auto-reply dan notifikasi WhatsApp otomatis.

---

## Prasyarat
- Akun **Google** (untuk Google Sheets & Google Apps Script).
- Akun **Fonnte** ([fonnte.com](https://fonnte.com)) dengan perangkat WhatsApp yang sudah terhubung (*Connected*).
- Hosting statis untuk frontend (misalnya GitHub Pages, Vercel, Netlify, atau Cloudflare Pages) — atau jalankan lokal dengan server statis untuk pengujian.

---

## Langkah 1: Membuat Google Sheets & Menempelkan Kode `backend-gas/Code.gs`

1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru (**Blank spreadsheet**).
2. Beri nama spreadsheet, misalnya: `Database Toko Katalog WA`.
3. Di menu atas Google Sheets, klik **Extensions > Apps Script** (*Ekstensi > Apps Script*).
4. Editor Google Apps Script akan terbuka di tab baru. Hapus seluruh kode bawaan (`function myFunction() { ... }`) di file `Code.gs`.
5. Buka file [`backend-gas/Code.gs`](backend-gas/Code.gs) di proyek ini, salin **seluruh** isinya, lalu tempelkan ke dalam editor `Code.gs` di Google Apps Script.
6. Klik ikon **Save project** (atau tekan `Ctrl + S` / `Cmd + S`) dan beri nama proyek, misalnya `Backend Katalog WA`.

---

## Langkah 2: Menjalankan Fungsi `setupSheets` Pertama Kali

Fungsi `setupSheets` (tabel kosong) atau `setupDenganDataDummy` (tabel + 6 produk & 2 pesanan contoh) akan otomatis membuat 3 tab wajib (`Produk`, `Pesanan`, dan `Pengaturan`) beserta seluruh kolom header dan nilai bawaannya.

1. Di editor Google Apps Script, lihat dropdown pemilih fungsi di toolbar atas (di sebelah tombol **Run** dan **Debug**).
2. Pilih fungsi **`setupDenganDataDummy`** (disarankan untuk uji coba awal) atau **`setupSheets`**.
3. Klik tombol **Run** (*Jalankan*).
4. Saat pertama kali dijalankan, Google akan meminta izin akses (**Authorization required**):
   - Klik **Review permissions** (*Tinjau izin*).
   - Pilih akun Google Anda.
   - Jika muncul peringatan *"Google hasn't verified this app"*, klik **Advanced** (*Lanjutan*), lalu klik **Go to Backend Katalog WA (unsafe)**.
   - Klik **Allow** (*Izinkan*).
5. Setelah eksekusi selesai tanpa error, kembali ke tab **Google Sheets** Anda. Pastikan sudah muncul 3 tab baru:
   - **`Produk`**: kolom `id`, `nama`, `kategori`, `harga`, `satuan`, `deskripsi`, `gambar`, `status`
   - **`Pesanan`**: kolom `timestamp`, `invoice`, `nama_pelanggan`, `no_wa`, `detail_pesanan`, `total_harga`, `catatan`, `status_order`, `status_wa`
   - **`Pengaturan`**: kolom `key`, `value` berisi default `fonnte_token`, `wa_admin`, `info_pembayaran`, `template_konfirmasi`, `admin_pin` (`123456`), `nama_toko`, `slogan`, `hero_judul`, `hero_deskripsi`, serta token tema (`tema_utama`, `tema_latar`, `tema_panel`, `tema_teks`, `tema_mode`, `tema_radius`, `tema_font`).

### Mengisi Data Awal di Google Sheets
1. Buka tab **`Produk`**, lalu isi daftar produk Anda.
   - Pastikan kolom **`status`** diisi tepat **`Aktif`** agar produk tampil di website (baris dengan status selain `Aktif`, misalnya `Nonaktif`, tidak akan dikirim ke frontend).
   - Kolom `gambar` bisa diisi URL gambar langsung (atau beberapa URL dipisah tanda `|`). Jika dikosongkan, frontend akan menampilkan ilustrasi bawaan.
2. Buka tab **`Pengaturan`**, lalu sesuaikan nilainya (atau kelola nanti dari `admin.html`):
   - `fonnte_token`: isi dengan Token API perangkat dari dashboard Fonnte (lihat Langkah 4).
   - `wa_admin`: isi nomor WhatsApp admin dengan format `628...` (tanpa `+` atau spasi, contoh `6281234567890`).
   - `admin_pin`: PIN login untuk membuka [`admin.html`](admin.html) (default `123456`, segera ubah demi keamanan).
   - `info_pembayaran`: isi nomor rekening bank, QRIS, atau instruksi pembayaran toko Anda.
   - `template_konfirmasi`: boleh disesuaikan seperlunya; pertahankan placeholder `{{nama}}`, `{{invoice}}`, `{{rincian}}`, `{{total}}`, `{{catatan}}`, dan `{{info_pembayaran}}`.

---

## Langkah 3: Deploy Apps Script sebagai Web App & Hubungkan ke `config.js`

1. Di editor Google Apps Script, klik tombol **Deploy > New deployment** di pojok kanan atas.
2. Klik ikon roda gigi di samping **Select type** dan pilih **Web app**.
3. Isi konfigurasi deployment:
   - **Description**: misalnya `API Katalog v1`
   - **Execute as**: **`Me`** *(email Google Anda)*
   - **Who has access**: **`Anyone`** *(Siapa saja)*
   > **Penting:** Pilihan *Who has access: Anyone* wajib dipilih agar halaman web katalog dan webhook Fonnte dapat memanggil endpoint `doGet` dan `doPost` tanpa perlu login Google.
4. Klik **Deploy**.
5. Salin **Web app URL** yang muncul (berakhiran `/exec`, contoh: `https://script.google.com/macros/s/AKfycb.../exec`).
6. Buka file [`config.js`](config.js) di proyek frontend Anda, lalu tempelkan URL tersebut ke variabel `GAS_WEB_APP_URL`:
   ```js
   var GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycb.../exec";
   ```
7. Simpan file `config.js`.

> **Catatan saat memperbarui `Code.gs`:** Setiap kali Anda mengubah kode di Google Apps Script di kemudian hari, lakukan **Deploy > Manage deployments > Edit (ikon pensil) > Version: New version > Deploy** agar perubahan aktif di URL Web App yang sama (atau buat deployment baru dan perbarui URL di `config.js` serta Webhook Fonnte).

---

## Langkah 4: Menghubungkan Token API & Webhook di Dashboard Fonnte

### A. Mengambil Token API Fonnte
1. Login ke dashboard **Fonnte** ([md.fonnte.com](https://md.fonnte.com)).
2. Pastikan perangkat WhatsApp Anda sudah di-scan QR dan berstatus **Connect**.
3. Masuk ke menu **Device**, pilih perangkat Anda, lalu salin **Token** API perangkat tersebut.
4. Tempelkan token tersebut ke sheet **`Pengaturan`** pada baris **`fonnte_token`** (kolom `value`).

### B. Mengatur URL Webhook (Balasan 2-Arah Otomatis)
1. Masih di dashboard Fonnte pada menu **Device**, klik tombol **Edit** pada perangkat Anda.
2. Pada kolom **Webhook URL**, tempelkan **Web app URL** Google Apps Script Anda (URL yang sama dengan yang ada di `config.js`, berakhiran `/exec`).
3. Pastikan fitur **Webhook** / auto-read pesan masuk aktif sesuai pengaturan perangkat di Fonnte, lalu klik **Save / Update**.

### C. Pengujian Alur End-to-End
1. Buka website katalog Anda (misalnya via GitHub Pages / Vercel / server lokal).
2. Pastikan produk dari sheet **`Produk`** berstatus `Aktif` muncul di halaman (ketika `GAS_WEB_APP_URL` masih kosong, web otomatis memakai data cadangan dari `produk.js`).
3. Tambahkan produk ke keranjang, isi **Nama Pelanggan**, **Nomor WhatsApp** (mis. `081234567890` akan otomatis dinormalisasi menjadi `6281234567890`), dan **Catatan**, lalu klik **Pesan Sekarang**.
4. Cek hasil yang diharapkan:
   - Muncul popup konfirmasi sukses berisi Nomor Invoice (`INV-YYYYMMDD-XXXX`).
   - Pesanan tercatat di tab **`Pesanan`** dengan `status_order` = `Menunggu Pembayaran`.
   - WhatsApp pelanggan menerima pesan tagihan otomatis + `info_pembayaran`.
   - WhatsApp admin menerima notifikasi pesanan baru.
5. Uji balasan interaktif 2-arah dengan membalas pesan WhatsApp toko:
   - Kirim `STATUS INV-YYYYMMDD-XXXX` -> sistem membalas status terkini pesanan.
   - Kirim `KONFIRMASI INV-YYYYMMDD-XXXX` -> sistem mengubah `status_order` di Google Sheets menjadi `Menunggu Verifikasi Admin`, membalas konfirmasi ke pelanggan, dan mengirim notifikasi ke `wa_admin`.

---

## Langkah 5: Menggunakan Dashboard Admin (`admin.html`)

1. Pastikan kode terbaru [`backend-gas/Code.gs`](backend-gas/Code.gs) sudah ditempel ke Apps Script, fungsi `setupSheets()` sudah dijalankan untuk menambahkan `admin_pin` & token tema, dan Anda sudah membuat deployment baru (**Deploy > Manage deployments > Edit > Version: New version > Deploy**).
2. Buka `admin.html` di browser dan masuk dengan `admin_pin` (default awal `123456`).
3. Anda dapat mengelola:
   - **Tab Pesanan**: filter status, cari invoice/nama/WA, klik **Chat WA**, serta perbarui status pesanan (dengan opsi centang **Kirim WA** untuk notifikasi otomatis ke pembeli via Fonnte).
   - **Tab Produk**: tambah, edit, hapus produk beserta pratinjau gambar URL, dan toggle cepat status `Aktif` / `Nonaktif`.
   - **Tab Pengaturan & Design Web**: ubah data toko, token Fonnte, `admin_pin`, serta warna/radius/font/teks header toko dengan **Live Preview** yang langsung tersimpan ke Google Sheets dan otomatis diterapkan di `index.html`.
