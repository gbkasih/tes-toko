/**
 * Backend Google Apps Script untuk Katalog Toko Online + WhatsApp Otomatis (Fonnte)
 *
 * Cara pakai singkat:
 * 1. Jalankan fungsi setupSheets() (tabel kosong) ATAU setupDenganDataDummy() (tabel + data contoh) sekali dari editor Apps Script.
 * 2. Isi nilai di sheet "Pengaturan" (fonnte_token, wa_admin, info_pembayaran, template_konfirmasi).
 * 3. Isi data produk di sheet "Produk" dengan kolom status = "Aktif".
 * 4. Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
 */

var SHEET_PRODUK = 'Produk';
var SHEET_PESANAN = 'Pesanan';
var SHEET_PENGATURAN = 'Pengaturan';
var FONNTE_API_URL = 'https://api.fonnte.com/send';

var HEADER_PRODUK = ['id', 'nama', 'kategori', 'harga', 'satuan', 'deskripsi', 'gambar', 'status'];
var HEADER_PESANAN = ['timestamp', 'invoice', 'nama_pelanggan', 'no_wa', 'detail_pesanan', 'total_harga', 'catatan', 'status_order', 'status_wa', 'bukti_transfer'];
var HEADER_PENGATURAN = ['key', 'value'];
var DEFAULT_LINK_TOKO = 'https://katalog-toko-indol.vercel.app/';

var DEFAULT_PENGATURAN = [
  ['fonnte_token', 'ISI_TOKEN_FONNTE_ANDA'],
  ['wa_admin', '6281234567890'],
  ['link_toko', DEFAULT_LINK_TOKO],
  ['info_pembayaran', 'Bank BCA 1234567890 a.n. Nama Toko\nBank Mandiri 0987654321 a.n. Nama Toko'],
  ['template_konfirmasi', 'Halo *{{nama}}*, terima kasih sudah berbelanja!\n\nNo. Invoice: *{{invoice}}*\n\n*Rincian Pesanan:*\n{{rincian}}\n\n*Total Tagihan:* {{total}}\n*Catatan:* {{catatan}}\n\n*Informasi Pembayaran:*\n{{info_pembayaran}}\n\nSetelah transfer, kirim *FOTO BUKTI TRANSFER* dengan caption:\n*KONFIRMASI {{invoice}}*\n\nUntuk cek status pesanan:\n*STATUS {{invoice}}*'],
  ['admin_pin', '123456'],
  ['nama_toko', 'Rupa Lokal'],
  ['slogan', 'Barang harian pilihan & perlengkapan studio.'],
  ['hero_judul', 'Koleksi pilihan & rilisan studio.'],
  ['hero_deskripsi', 'Dikirim langsung dengan konfirmasi tagihan dan status otomatis via WhatsApp.'],
  ['tema_utama', '#111111'],
  ['tema_latar', '#ffffff'],
  ['tema_panel', '#f7f7f5'],
  ['tema_teks', '#111111'],
  ['tema_mode', 'auto'],
  ['tema_radius', '3px'],
  ['tema_font', 'Inter']
];

var PUBLIC_SETTING_KEYS = [
  'link_toko',
  'nama_toko',
  'slogan',
  'hero_judul',
  'hero_deskripsi',
  'tema_utama',
  'tema_latar',
  'tema_panel',
  'tema_teks',
  'tema_mode',
  'tema_radius',
  'tema_font'
];

var DUMMY_PRODUK = [
  ['kopi-gayo', 'Kopi Arabika Gayo 250g', 'Minuman', 65000, 'pack', 'Biji kopi arabika Gayo sangrai medium, aroma cokelat dan karamel.', '', 'Aktif'],
  ['madu-hutan', 'Madu Hutan Asli 500ml', 'Kesehatan', 95000, 'botol', 'Madu hutan murni tanpa campuran gula, dipanen secara alami.', '', 'Aktif'],
  ['tote-kanvas', 'Tote Bag Kanvas Tebal', 'Tas', 69000, 'pcs', 'Kanvas 12 oz dengan saku dalam dan resleting, muat laptop 14 inci.', '', 'Aktif'],
  ['kaos-katun', 'Kaos Katun Combed 30s', 'Pakaian', 89000, 'pcs', 'Kaos katun adem tidak menerawang dengan jahitan rantai rapi.', '', 'Aktif'],
  ['mug-keramik', 'Mug Keramik Glasir 300ml', 'Dapur', 75000, 'pcs', 'Mug keramik buatan tangan, aman untuk minuman panas dan microwave.', '', 'Aktif'],
  ['lilin-aroma', 'Lilin Aromaterapi Soy Wax', 'Rumah', 59000, 'pcs', 'Contoh produk berstatus Nonaktif (tidak tampil di website).', '', 'Nonaktif']
];

/**
 * Fungsi bantuan yang dijalankan manual sekali oleh admin untuk membuat
 * 3 tab (Produk, Pesanan, Pengaturan) beserta header dan nilai default.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheetWithHeaders_(ss, SHEET_PRODUK, HEADER_PRODUK);
  var pesananSheet = ensureSheetWithHeaders_(ss, SHEET_PESANAN, HEADER_PESANAN);
  ensureColumnHeader_(pesananSheet, 'bukti_transfer');
  ensureSheetWithHeaders_(ss, SHEET_PENGATURAN, HEADER_PENGATURAN);
  ensureMissingSettings_(ss);

  Logger.log('Setup sheets selesai: Produk, Pesanan, dan Pengaturan siap digunakan.');
}

/**
 * Fungsi bantuan untuk pemula: otomatis membuat seluruh tabel (Produk, Pesanan,
 * Pengaturan) sekaligus mengisi data dummy siap coba tanpa menduplikasi data yang sudah ada.
 */
function setupDenganDataDummy() {
  setupSheets();

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var produkSheet = ss.getSheetByName(SHEET_PRODUK);
  var pesananSheet = ss.getSheetByName(SHEET_PESANAN);

  // Kumpulkan id produk yang sudah ada agar aman jika fungsi dijalankan lebih dari sekali
  var existingIds = collectColumnSet_(produkSheet, 1);
  var produkDitambah = 0;
  for (var i = 0; i < DUMMY_PRODUK.length; i++) {
    var pRow = DUMMY_PRODUK[i];
    if (!existingIds[String(pRow[0]).trim().toLowerCase()]) {
      produkSheet.appendRow(pRow);
      produkDitambah++;
    }
  }

  // Isi contoh pesanan dummy agar admin bisa langsung melihat struktur pesanan & uji webhook
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
  var dummyPesanan = [
    [timestamp, 'INV-DUMMY-0001', 'Budi Santoso (Contoh)', '6281234567890', '1. Kopi Arabika Gayo 250g x 2 pack = Rp130.000', 130000, 'Contoh pesanan dummy - belum bayar', 'Menunggu Pembayaran', 'Dummy', ''],
    [timestamp, 'INV-DUMMY-0002', 'Siti Aminah (Contoh)', '6289876543210', '1. Madu Hutan Asli 500ml x 1 botol = Rp95.000', 95000, 'Contoh pesanan dummy - selesai', 'Selesai', 'Dummy', '']
  ];

  var existingInvoices = collectColumnSet_(pesananSheet, 2);
  var pesananDitambah = 0;
  for (var j = 0; j < dummyPesanan.length; j++) {
    var oRow = dummyPesanan[j];
    if (!existingInvoices[String(oRow[1]).trim().toLowerCase()]) {
      pesananSheet.appendRow(oRow);
      pesananDitambah++;
    }
  }

  formatTableRows_(produkSheet, HEADER_PRODUK.length);
  formatTableRows_(pesananSheet, HEADER_PESANAN.length);
  formatTableRows_(ss.getSheetByName(SHEET_PENGATURAN), HEADER_PENGATURAN.length);

  Logger.log('Setup + data dummy selesai! Ditambahkan: ' + produkDitambah + ' produk dummy, ' + pesananDitambah + ' pesanan dummy.');
}

/**
 * Endpoint GET: mengambil seluruh produk dengan status "Aktif" dalam format JSON.
 */
function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_PRODUK);
    if (!sheet) {
      return jsonResponse_({
        status: 'error',
        message: 'Sheet "Produk" belum ditemukan. Jalankan fungsi setupSheets terlebih dahulu.'
      });
    }

    var values = sheet.getDataRange().getValues();
    var settingsPublic = getPublicSettings_(ss);
    if (values.length <= 1) {
      return jsonResponse_({ status: 'success', data: [], settings: settingsPublic });
    }

    var headers = normalizeHeaders_(values[0]);
    var produkAktif = [];

    for (var i = 1; i < values.length; i++) {
      var rowObj = rowToObject_(headers, values[i]);
      var status = String(rowObj.status || '').trim().toLowerCase();
      var nama = String(rowObj.nama || '').trim();

      if (status === 'aktif' && nama) {
        produkAktif.push({
          id: String(rowObj.id || ('p-' + i)).trim(),
          nama: nama,
          kategori: String(rowObj.kategori || 'Lainnya').trim(),
          harga: parseNumber_(rowObj.harga),
          satuan: String(rowObj.satuan || '').trim(),
          deskripsi: String(rowObj.deskripsi || '').trim(),
          gambar: String(rowObj.gambar || '').trim(),
          status: String(rowObj.status || '').trim()
        });
      }
    }

    return jsonResponse_({
      status: 'success',
      data: produkAktif,
      settings: settingsPublic
    });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err.message || String(err)
    });
  }
}

/**
 * Endpoint POST: menangani checkout dari web, webhook 2-arah Fonnte, dan API Admin CRUD.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    var payload = parsePostPayload_(e);

    // Deteksi apakah request berasal dari Webhook Fonnte
    if (isFonnteWebhook_(payload)) {
      return handleFonnteWebhook_(payload);
    }

    // Deteksi request dari halaman Admin (dilindungi PIN)
    if (payload && payload.action) {
      return handleAdminAction_(payload);
    }

    // Jika bukan webhook/admin, proses sebagai checkout dari frontend web
    return handleWebCheckout_(payload);
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err.message || String(err)
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menangani proses checkout baru dari frontend katalog.
 */
function handleWebCheckout_(payload) {
  var nama = String(payload.nama || '').trim();
  var noWa = normalizeWaNumber_(payload.no_wa || payload.noWa || '');
  var items = Array.isArray(payload.items) ? payload.items : [];
  var catatan = String(payload.catatan || '').trim();

  if (!nama || !noWa || items.length === 0) {
    return jsonResponse_({
      status: 'error',
      message: 'Data checkout tidak lengkap (nama, no_wa, dan items wajib diisi).'
    });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var pesananSheet = ensureSheetWithHeaders_(ss, SHEET_PESANAN, HEADER_PESANAN);
  var settings = getSettingsMap_(ss);

  var invoice = generateUniqueInvoice_(pesananSheet);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');

  var rincianInfo = formatOrderDetails_(items, payload);
  var totalHarga = payload.total != null ? parseNumber_(payload.total) : rincianInfo.computedTotal;

  // Simpan pesanan baru dengan status awal "Menunggu Pembayaran"
  var newRow = [
    timestamp,
    invoice,
    nama,
    noWa,
    rincianInfo.text,
    totalHarga,
    catatan || '-',
    'Menunggu Pembayaran',
    'Memproses...',
    ''
  ];
  pesananSheet.appendRow(newRow);
  var insertedRowIndex = pesananSheet.getLastRow();

  // Susun pesan konfirmasi untuk pelanggan dari template Pengaturan
  var pesanPelanggan = buildCustomerConfirmationMessage_(settings, {
    nama: nama,
    invoice: invoice,
    rincian: rincianInfo.text,
    total: formatRupiah_(totalHarga),
    catatan: catatan || '-'
  });

  // Kirim WhatsApp ke pelanggan & notifikasi ke admin
  var resPelanggan = kirimFonnte(noWa, pesanPelanggan, settings);

  var pesanAdmin = [
    '*PESANAN BARU MASUK*',
    'Invoice: *' + invoice + '*',
    'Pelanggan: ' + nama,
    'WhatsApp: ' + noWa,
    '',
    '*Detail Pesanan:*',
    rincianInfo.text,
    '',
    '*Total:* ' + formatRupiah_(totalHarga),
    '*Catatan:* ' + (catatan || '-'),
    'Status: Menunggu Pembayaran'
  ].join('\n');

  var waAdmin = normalizeWaNumber_(settings.wa_admin || '');
  var resAdmin = waAdmin ? kirimFonnte(waAdmin, pesanAdmin, settings) : { ok: false, detail: 'wa_admin kosong' };

  var statusWa = 'Pelanggan: ' + resPelanggan.detail + ' | Admin: ' + resAdmin.detail;
  var statusWaCol = HEADER_PESANAN.indexOf('status_wa') + 1;
  pesananSheet.getRange(insertedRowIndex, statusWaCol).setValue(statusWa);

  return jsonResponse_({
    status: 'success',
    invoice: invoice,
    status_wa: statusWa
  });
}

/**
 * Menangani webhook 2-arah dari Fonnte:
 * - KONFIRMASI <INVOICE> (wajib lampiran foto bukti transfer)
 * - STATUS <INVOICE>
 * - ADMIN / BANTUAN
 * - Auto-reply menu bantuan & link katalog untuk pesan umum dari pembeli
 */
function handleFonnteWebhook_(payload) {
  if (isGroupMessage_(payload)) {
    return jsonResponse_({ status: 'ignored', reason: 'Pesan grup diabaikan' });
  }

  var sender = normalizeWaNumber_(payload.sender || payload.pengirim || '');
  var rawMessage = String(payload.message != null ? payload.message : (payload.pesan != null ? payload.pesan : (payload.caption || ''))).trim();
  var mediaUrl = String(payload.url || payload.file || payload.media || '').trim();

  if (!sender) {
    return jsonResponse_({ status: 'ignored', reason: 'Payload sender kosong' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var pesananSheet = ensureSheetWithHeaders_(ss, SHEET_PESANAN, HEADER_PESANAN);
  ensureSettingKey_(ss, 'link_toko', DEFAULT_LINK_TOKO);
  var settings = getSettingsMap_(ss);

  var waAdmin = normalizeWaNumber_(settings.wa_admin || '');
  var namaToko = settings.nama_toko || 'Toko Kami';
  var linkToko = settings.link_toko || DEFAULT_LINK_TOKO;
  var upperMsg = rawMessage.replace(/\s+/g, ' ').toUpperCase();

  // 1. Cek perintah STATUS INV-XXXX
  if (/^STATUS\b/.test(upperMsg)) {
    var statusMatch = upperMsg.match(/^STATUS\s+#?([A-Z0-9-]+)$/);
    if (!statusMatch) {
      kirimFonnte(sender, 'Format cek status tidak valid.\nGunakan format: *STATUS INV-XXXX*\nContoh: *STATUS INV-20261209-1234*', settings);
      return jsonResponse_({ status: 'ok', action: 'status_invalid_format' });
    }

    var invStatus = statusMatch[1];
    var orderStatus = findOrderByInvoice_(pesananSheet, invStatus);

    if (!orderStatus) {
      kirimFonnte(sender, 'Maaf, nomor invoice *' + invStatus + '* tidak ditemukan.\nPastikan format dan nomor invoice benar, contoh: *STATUS INV-20261209-1234*.', settings);
      return jsonResponse_({ status: 'ok', action: 'status_not_found', invoice: invStatus });
    }

    var replyStatus = [
      '*INFO STATUS PESANAN*',
      'Nomor Invoice: *' + orderStatus.data.invoice + '*',
      'Nama Pembeli: ' + orderStatus.data.nama_pelanggan,
      '',
      '*Rincian Item:*',
      orderStatus.data.detail_pesanan || '-',
      '',
      'Total Tagihan: *' + formatRupiah_(orderStatus.data.total_harga) + '*',
      'Status Pesanan: *' + orderStatus.data.status_order + '*'
    ].join('\n');

    kirimFonnte(sender, replyStatus, settings);
    return jsonResponse_({ status: 'ok', action: 'status_sent', invoice: orderStatus.data.invoice });
  }

  // 2. Cek perintah KONFIRMASI INV-XXXX (wajib disertai lampiran gambar bukti transfer)
  if (/^KONFIRMASI\b/.test(upperMsg)) {
    var konfirmasiMatch = upperMsg.match(/^KONFIRMASI\s+#?([A-Z0-9-]+)$/);
    if (!konfirmasiMatch) {
      kirimFonnte(sender, 'Format konfirmasi tidak valid.\nKirim foto/screenshot bukti transfer Anda dengan caption:\n*KONFIRMASI INV-XXXX*', settings);
      return jsonResponse_({ status: 'ok', action: 'konfirmasi_invalid_format' });
    }

    var invKonfirmasi = konfirmasiMatch[1];
    var orderKonfirmasi = findOrderByInvoice_(pesananSheet, invKonfirmasi);

    if (!orderKonfirmasi) {
      kirimFonnte(sender, 'Maaf, nomor invoice *' + invKonfirmasi + '* tidak ditemukan. Periksa kembali nomor invoice Anda.', settings);
      return jsonResponse_({ status: 'ok', action: 'konfirmasi_not_found', invoice: invKonfirmasi });
    }

    if (!mediaUrl) {
      kirimFonnte(
        sender,
        '⚠️ Konfirmasi pembayaran membutuhkan bukti transfer. Silakan kirim foto/screenshot bukti transfer Anda dengan caption: KONFIRMASI ' + orderKonfirmasi.data.invoice,
        settings
      );
      return jsonResponse_({ status: 'ok', action: 'konfirmasi_rejected_no_media', invoice: orderKonfirmasi.data.invoice });
    }

    var buktiCol = ensureColumnHeader_(pesananSheet, 'bukti_transfer');
    pesananSheet.getRange(orderKonfirmasi.rowIndex, buktiCol).setValue(mediaUrl);

    var statusOrderCol = ensureColumnHeader_(pesananSheet, 'status_order');
    pesananSheet.getRange(orderKonfirmasi.rowIndex, statusOrderCol).setValue('Menunggu Verifikasi Admin');

    var replyPelanggan = [
      'Terima kasih *' + orderKonfirmasi.data.nama_pelanggan + '*!',
      'Bukti transfer untuk invoice *' + orderKonfirmasi.data.invoice + '* telah kami terima dan sedang diverifikasi oleh admin.',
      'Status pesanan Anda kini: *Menunggu Verifikasi Admin*.'
    ].join('\n');
    kirimFonnte(sender, replyPelanggan, settings);

    if (waAdmin) {
      var notifAdmin = [
        '*KONFIRMASI BUKTI TRANSFER BARU*',
        'Invoice: *' + orderKonfirmasi.data.invoice + '*',
        'Nama Pembeli: ' + orderKonfirmasi.data.nama_pelanggan,
        'No. WA Pengirim: ' + sender,
        'Total Tagihan: ' + formatRupiah_(orderKonfirmasi.data.total_harga),
        'Status: *Menunggu Verifikasi Admin*',
        'Bukti Transfer: ' + mediaUrl
      ].join('\n');
      kirimFonnte(waAdmin, notifAdmin, settings);
    }

    return jsonResponse_({
      status: 'ok',
      action: 'konfirmasi_updated',
      invoice: orderKonfirmasi.data.invoice,
      bukti_transfer: mediaUrl
    });
  }

  // Jangan kirim menu auto-reply jika pengirim adalah admin sendiri
  if (waAdmin && sender === waAdmin) {
    return jsonResponse_({ status: 'ok', action: 'ignored_admin_self' });
  }

  // 3. Cek perintah ADMIN / BANTUAN
  if (/^(ADMIN|BANTUAN)(?:\s+.*)?$/.test(upperMsg)) {
    kirimFonnte(
      sender,
      'Pesan Anda telah diteruskan ke admin *' + namaToko + '*. Mohon tunggu sebentar, admin kami akan segera menghubungi Anda.',
      settings
    );
    if (waAdmin) {
      var notifBantuan = [
        '*PERMINTAAN BANTUAN PELANGGAN*',
        'Dari: ' + sender + (payload.name ? ' (' + payload.name + ')' : ''),
        'Pesan: ' + (rawMessage || '(tanpa teks)')
      ].join('\n');
      kirimFonnte(waAdmin, notifBantuan, settings);
    }
    return jsonResponse_({ status: 'ok', action: 'admin_notified' });
  }

  // 4. Pesan umum lainnya -> kirim auto-reply menu bantuan & link katalog
  var menuPesan = [
    'Halo! Ini adalah layanan otomatis ' + namaToko + '. Gunakan format berikut:',
    '• Cek status: STATUS INV-XXXX',
    '• Konfirmasi bayar: Kirim foto bukti transfer dengan caption KONFIRMASI INV-XXXX',
    '• Hubungi admin: ADMIN',
    '',
    'Atau untuk order langsung silakan klik link katalog kami:',
    linkToko
  ].join('\n');

  kirimFonnte(sender, menuPesan, settings);
  return jsonResponse_({ status: 'ok', action: 'menu_sent' });
}

/**
 * Menangani seluruh operasi Admin CRUD & Pengaturan (diamankan dengan admin_pin).
 */
function handleAdminAction_(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var settings = getSettingsMap_(ss);
  var expectedPin = String(settings.admin_pin || '123456').trim();
  var providedPin = String(payload.pin || '').trim();

  if (!providedPin || providedPin !== expectedPin) {
    return jsonResponse_({
      status: 'error',
      code: 'UNAUTHORIZED',
      message: 'PIN Admin salah.'
    });
  }

  var action = String(payload.action || '').trim();

  if (action === 'admin_login' || action === 'admin_dashboard') {
    ensureSettingKey_(ss, 'link_toko', DEFAULT_LINK_TOKO);
    settings = getSettingsMap_(ss);
    return jsonResponse_({
      status: 'success',
      orders: getAllOrders_(ss),
      products: getAllProducts_(ss),
      settings: settings
    });
  }

  if (action === 'update_order_status') {
    var invoice = String(payload.invoice || '').trim();
    var newStatus = String(payload.status_order || '').trim();
    var notifyWa = !!payload.notify_wa;

    if (!invoice || !newStatus) {
      return jsonResponse_({ status: 'error', message: 'Invoice dan status baru wajib diisi.' });
    }

    var pesananSheet = ss.getSheetByName(SHEET_PESANAN);
    if (!pesananSheet) {
      return jsonResponse_({ status: 'error', message: 'Sheet Pesanan belum dibuat.' });
    }

    var found = findOrderByInvoice_(pesananSheet, invoice);
    if (!found) {
      return jsonResponse_({ status: 'error', message: 'Invoice ' + invoice + ' tidak ditemukan.' });
    }

    var statusCol = found.headers.indexOf('status_order') + 1;
    pesananSheet.getRange(found.rowIndex, statusCol).setValue(newStatus);

    var waResult = { ok: false, detail: 'Tidak dikirim' };
    if (notifyWa && found.data.no_wa) {
      var msgUpdate = [
        '*UPDATE STATUS PESANAN*',
        'Halo *' + (found.data.nama_pelanggan || 'Pelanggan') + '*,',
        'Pesanan dengan invoice *' + found.data.invoice + '* kini berstatus:',
        '*' + newStatus + '*',
        '',
        'Terima kasih telah berbelanja di *' + (settings.nama_toko || 'Toko Kami') + '*.'
      ].join('\n');
      waResult = kirimFonnte(found.data.no_wa, msgUpdate, settings);

      var statusWaCol = found.headers.indexOf('status_wa') + 1;
      if (statusWaCol > 0) {
        pesananSheet.getRange(found.rowIndex, statusWaCol).setValue('Update Status: ' + waResult.detail);
      }
    }

    return jsonResponse_({
      status: 'success',
      invoice: found.data.invoice,
      status_order: newStatus,
      wa_status: waResult.detail
    });
  }

  if (action === 'save_product') {
    var p = payload.product || {};
    var nama = String(p.nama || '').trim();
    if (!nama) {
      return jsonResponse_({ status: 'error', message: 'Nama produk wajib diisi.' });
    }

    var produkSheet = ensureSheetWithHeaders_(ss, SHEET_PRODUK, HEADER_PRODUK);
    var origId = String(payload.original_id || '').trim();
    var id = String(p.id || '').trim() || slugify_(nama);
    var kategori = String(p.kategori || 'Lainnya').trim();
    var harga = parseNumber_(p.harga);
    var satuan = String(p.satuan || '').trim();
    var deskripsi = String(p.deskripsi || '').trim();
    var gambar = String(p.gambar || '').trim();
    var status = String(p.status || 'Aktif').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif';

    var values = produkSheet.getDataRange().getValues();
    var headers = values.length ? normalizeHeaders_(values[0]) : HEADER_PRODUK;
    var idIdx = headers.indexOf('id');

    var targetRowIndex = -1;
    var lookupId = (origId || id).toLowerCase();
    for (var i = 1; i < values.length; i++) {
      var curId = String(values[i][idIdx] || '').trim().toLowerCase();
      if (curId && curId === lookupId) {
        targetRowIndex = i + 1;
        break;
      }
    }

    // Jika membuat produk baru, pastikan ID unik
    if (!origId && targetRowIndex !== -1) {
      id = id + '-' + String(Date.now()).slice(-4);
      targetRowIndex = -1;
    }

    var rowData = [id, nama, kategori, harga, satuan, deskripsi, gambar, status];
    if (targetRowIndex > 0) {
      produkSheet.getRange(targetRowIndex, 1, 1, HEADER_PRODUK.length).setValues([rowData]);
    } else {
      produkSheet.appendRow(rowData);
    }

    return jsonResponse_({
      status: 'success',
      product: {
        id: id,
        nama: nama,
        kategori: kategori,
        harga: harga,
        satuan: satuan,
        deskripsi: deskripsi,
        gambar: gambar,
        status: status
      },
      products: getAllProducts_(ss)
    });
  }

  if (action === 'delete_product') {
    var delId = String(payload.id || '').trim().toLowerCase();
    if (!delId) {
      return jsonResponse_({ status: 'error', message: 'ID produk wajib diisi.' });
    }
    var pSheet = ss.getSheetByName(SHEET_PRODUK);
    if (!pSheet) {
      return jsonResponse_({ status: 'error', message: 'Sheet Produk belum dibuat.' });
    }
    var pVals = pSheet.getDataRange().getValues();
    var pHeaders = pVals.length ? normalizeHeaders_(pVals[0]) : HEADER_PRODUK;
    var pIdIdx = pHeaders.indexOf('id');

    var delRow = -1;
    for (var r = 1; r < pVals.length; r++) {
      if (String(pVals[r][pIdIdx] || '').trim().toLowerCase() === delId) {
        delRow = r + 1;
        break;
      }
    }
    if (delRow === -1) {
      return jsonResponse_({ status: 'error', message: 'Produk dengan ID "' + payload.id + '" tidak ditemukan.' });
    }

    pSheet.deleteRow(delRow);
    return jsonResponse_({
      status: 'success',
      deleted_id: payload.id,
      products: getAllProducts_(ss)
    });
  }

  if (action === 'save_settings') {
    var incoming = payload.settings || {};
    var pengSheet = ensureSheetWithHeaders_(ss, SHEET_PENGATURAN, HEADER_PENGATURAN);
    var sValues = pengSheet.getDataRange().getValues();
    var keyRowMap = {};

    for (var k = 1; k < sValues.length; k++) {
      var keyName = String(sValues[k][0] || '').trim();
      if (keyName) keyRowMap[keyName] = k + 1;
    }

    var incomingKeys = Object.keys(incoming);
    for (var m = 0; m < incomingKeys.length; m++) {
      var key = String(incomingKeys[m] || '').trim();
      if (!key) continue;
      var val = String(incoming[key] == null ? '' : incoming[key]);
      if (keyRowMap[key]) {
        pengSheet.getRange(keyRowMap[key], 2).setValue(val);
      } else {
        pengSheet.appendRow([key, val]);
      }
    }

    return jsonResponse_({
      status: 'success',
      settings: getSettingsMap_(ss)
    });
  }

  return jsonResponse_({
    status: 'error',
    message: 'Action admin tidak dikenali: ' + action
  });
}

/**
 * Mengirim pesan WhatsApp menggunakan Fonnte API.
 * @param {string} target Nomor tujuan format 628xxx
 * @param {string} message Isi pesan
 * @param {Object=} settingsMap Opsional map pengaturan agar tidak membaca sheet berulang
 * @return {{ok: boolean, detail: string}}
 */
function kirimFonnte(target, message, settingsMap) {
  var settings = settingsMap || getSettingsMap_(SpreadsheetApp.getActiveSpreadsheet());
  var token = String(settings.fonnte_token || '').trim();
  var cleanTarget = normalizeWaNumber_(target);

  if (!token || token === 'ISI_TOKEN_FONNTE_ANDA') {
    return { ok: false, detail: 'Token Fonnte belum diatur' };
  }
  if (!cleanTarget) {
    return { ok: false, detail: 'Nomor tujuan tidak valid' };
  }

  try {
    var response = UrlFetchApp.fetch(FONNTE_API_URL, {
      method: 'post',
      headers: {
        Authorization: token
      },
      payload: {
        target: cleanTarget,
        message: String(message || ''),
        countryCode: '62'
      },
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    var bodyText = response.getContentText();
    var parsed = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch (ignore) {}

    if (code >= 200 && code < 300 && parsed && parsed.status) {
      return { ok: true, detail: 'Terkirim' };
    }

    var reason = (parsed && (parsed.reason || parsed.detail || parsed.message)) || ('HTTP ' + code);
    return { ok: false, detail: 'Gagal (' + reason + ')' };
  } catch (err) {
    return { ok: false, detail: 'Error (' + (err.message || String(err)) + ')' };
  }
}

// ================= Helper Internal =================

function ensureSheetWithHeaders_(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setFontWeight('bold');
    if (typeof headerRange.setBackground === 'function') headerRange.setBackground('#111111');
    if (typeof headerRange.setFontColor === 'function') headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    formatTableRows_(sheet, headers.length);
  }
  return sheet;
}

function ensureColumnHeader_(sheet, columnName) {
  if (!sheet) return -1;
  var target = String(columnName || '').trim().toLowerCase();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([columnName]);
    return 1;
  }
  var lastCol = sheet.getLastColumn ? sheet.getLastColumn() : sheet.getDataRange().getValues()[0].length;
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headerRow.length; i++) {
    if (String(headerRow[i] || '').trim().toLowerCase() === target) {
      return i + 1;
    }
  }
  var newCol = headerRow.length + 1;
  var cell = sheet.getRange(1, newCol, 1, 1);
  cell.setValue(columnName);
  cell.setFontWeight('bold');
  if (typeof cell.setBackground === 'function') cell.setBackground('#111111');
  if (typeof cell.setFontColor === 'function') cell.setFontColor('#ffffff');
  return newCol;
}

function ensureSettingKey_(ss, key, defaultValue) {
  var sheet = ensureSheetWithHeaders_(ss, SHEET_PENGATURAN, HEADER_PENGATURAN);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim() === key) {
        return false;
      }
    }
  }
  sheet.appendRow([key, defaultValue]);
  return true;
}

function ensureMissingSettings_(ss) {
  var sheet = ensureSheetWithHeaders_(ss, SHEET_PENGATURAN, HEADER_PENGATURAN);
  var existingKeys = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var keyValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keyValues.length; i++) {
      var k = String(keyValues[i][0] || '').trim();
      if (k) existingKeys[k] = true;
    }
  }
  for (var j = 0; j < DEFAULT_PENGATURAN.length; j++) {
    var row = DEFAULT_PENGATURAN[j];
    if (!existingKeys[row[0]]) {
      sheet.appendRow(row);
    }
  }
}

function collectColumnSet_(sheet, colIndex) {
  var set = {};
  if (!sheet || sheet.getLastRow() <= 1) return set;
  var vals = sheet.getRange(2, colIndex, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    var v = String(vals[i][0] || '').trim().toLowerCase();
    if (v) set[v] = true;
  }
  return set;
}

function formatTableRows_(sheet, colCount) {
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow > 0) {
    var tableRange = sheet.getRange(1, 1, lastRow, colCount);
    if (typeof tableRange.setBorder === 'function') {
      tableRange.setBorder(true, true, true, true, true, true, '#d4d9cf', null);
    }
    if (typeof tableRange.setVerticalAlignment === 'function') {
      tableRange.setVerticalAlignment('top');
    }
    if (typeof tableRange.setWrap === 'function') {
      tableRange.setWrap(true);
    }
  }
  if (typeof sheet.autoResizeColumns === 'function') {
    sheet.autoResizeColumns(1, colCount);
  }
}

function getSettingsMap_(ss) {
  var sheet = ss.getSheetByName(SHEET_PENGATURAN);
  var map = {};
  for (var d = 0; d < DEFAULT_PENGATURAN.length; d++) {
    map[DEFAULT_PENGATURAN[d][0]] = DEFAULT_PENGATURAN[d][1];
  }
  if (!sheet || sheet.getLastRow() <= 1) {
    return map;
  }
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var key = String(values[i][0] || '').trim();
    if (key) {
      map[key] = String(values[i][1] == null ? '' : values[i][1]).trim();
    }
  }
  return map;
}

function getPublicSettings_(ss) {
  var all = getSettingsMap_(ss);
  var pub = {};
  for (var i = 0; i < PUBLIC_SETTING_KEYS.length; i++) {
    var k = PUBLIC_SETTING_KEYS[i];
    if (all[k] !== undefined) pub[k] = all[k];
  }
  return pub;
}

function getAllProducts_(ss) {
  var sheet = ss.getSheetByName(SHEET_PRODUK);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
  var headers = normalizeHeaders_(values[0]);
  var list = [];
  for (var i = 1; i < values.length; i++) {
    var o = rowToObject_(headers, values[i]);
    if (!String(o.nama || '').trim() && !String(o.id || '').trim()) continue;
    list.push({
      id: String(o.id || '').trim(),
      nama: String(o.nama || '').trim(),
      kategori: String(o.kategori || 'Lainnya').trim(),
      harga: parseNumber_(o.harga),
      satuan: String(o.satuan || '').trim(),
      deskripsi: String(o.deskripsi || '').trim(),
      gambar: String(o.gambar || '').trim(),
      status: String(o.status || 'Aktif').trim()
    });
  }
  return list;
}

function getAllOrders_(ss) {
  var sheet = ss.getSheetByName(SHEET_PESANAN);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
  var headers = normalizeHeaders_(values[0]);
  var list = [];
  for (var i = 1; i < values.length; i++) {
    var o = rowToObject_(headers, values[i]);
    if (!String(o.invoice || '').trim()) continue;
    var ts = o.timestamp;
    if (ts instanceof Date) {
      ts = Utilities.formatDate(ts, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
    }
    list.push({
      timestamp: String(ts || '').trim(),
      invoice: String(o.invoice || '').trim(),
      nama_pelanggan: String(o.nama_pelanggan || '').trim(),
      no_wa: String(o.no_wa || '').trim(),
      detail_pesanan: String(o.detail_pesanan || '').trim(),
      total_harga: parseNumber_(o.total_harga),
      catatan: String(o.catatan || '').trim(),
      status_order: String(o.status_order || 'Menunggu Pembayaran').trim(),
      status_wa: String(o.status_wa || '').trim(),
      bukti_transfer: String(o.bukti_transfer || '').trim()
    });
  }
  return list.reverse();
}

function slugify_(str) {
  var s = String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return s || ('produk-' + String(Date.now()).slice(-4));
}

function normalizeHeaders_(headerRow) {
  return headerRow.map(function (h) {
    return String(h || '').trim().toLowerCase();
  });
}

function rowToObject_(headers, row) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    if (headers[i]) {
      obj[headers[i]] = row[i];
    }
  }
  return obj;
}

function parsePostPayload_(e) {
  if (e && e.postData && e.postData.contents) {
    var raw = String(e.postData.contents).trim();
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (ignore) {}
    }
  }
  return (e && e.parameter) ? e.parameter : {};
}

function isFonnteWebhook_(payload) {
  if (!payload || typeof payload !== 'object') return false;
  var hasSender = payload.sender != null || payload.pengirim != null;
  var hasMessageOrMedia = payload.message != null || payload.pesan != null || payload.url != null || payload.file != null || payload.media != null;
  return hasSender && hasMessageOrMedia && !payload.action;
}

function isGroupMessage_(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.isgroup === true || payload.isgroup === 'true' || payload.isGroup === true) return true;
  if (payload.group === true || (typeof payload.group === 'string' && payload.group.trim() !== '')) return true;
  var rawSender = String(payload.sender || payload.pengirim || '').toLowerCase();
  if (rawSender.indexOf('@g.us') > -1) return true;
  return false;
}

function normalizeWaNumber_(num) {
  var digits = String(num || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('08') === 0) {
    return '62' + digits.slice(1);
  }
  if (digits.indexOf('0') === 0) {
    return '62' + digits.slice(1);
  }
  if (digits.indexOf('8') === 0) {
    return '62' + digits;
  }
  return digits;
}

function generateUniqueInvoice_(pesananSheet) {
  var dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyyMMdd');
  var existing = {};
  var lastRow = pesananSheet.getLastRow();

  if (lastRow > 1) {
    var values = pesananSheet.getDataRange().getValues();
    var headers = normalizeHeaders_(values[0]);
    var invIdx = headers.indexOf('invoice');
    if (invIdx >= 0) {
      for (var i = 1; i < values.length; i++) {
        var val = String(values[i][invIdx] || '').trim().toUpperCase();
        if (val) existing[val] = true;
      }
    }
  }

  for (var attempt = 0; attempt < 50; attempt++) {
    var rand = ('0000' + Math.floor(1000 + Math.random() * 9000)).slice(-4);
    var candidate = 'INV-' + dateStr + '-' + rand;
    if (!existing[candidate]) {
      return candidate;
    }
  }

  // Fallback berbasis waktu jika terjadi tabrakan acak
  var fallbackDigits = String(Date.now()).slice(-4);
  return 'INV-' + dateStr + '-' + fallbackDigits;
}

function findOrderByInvoice_(pesananSheet, invoice) {
  var values = pesananSheet.getDataRange().getValues();
  if (values.length <= 1) return null;

  var headers = normalizeHeaders_(values[0]);
  var target = String(invoice || '').trim().toUpperCase();

  for (var i = 1; i < values.length; i++) {
    var obj = rowToObject_(headers, values[i]);
    if (String(obj.invoice || '').trim().toUpperCase() === target) {
      return {
        rowIndex: i + 1,
        headers: headers,
        data: obj
      };
    }
  }
  return null;
}

function formatOrderDetails_(items, payload) {
  var lines = [];
  var computedTotal = 0;

  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var nama = String(it.nama || 'Produk').trim();
    var varian = String(it.varian || it.label || '').trim();
    var satuan = String(it.satuan || '').trim();
    var qty = parseNumber_(it.qty) || 1;
    var harga = parseNumber_(it.harga);
    var lineTotal = qty * harga;
    computedTotal += lineTotal;

    var line = (i + 1) + '. ' + nama + (varian ? ' (' + varian + ')' : '') + ' x ' + qty + (satuan ? ' ' + satuan : '');
    if (harga > 0) {
      line += ' = ' + formatRupiah_(lineTotal);
    }
    lines.push(line);
  }

  if (payload && payload.kota) {
    var ongkirText = payload.ongkir > 0 ? formatRupiah_(payload.ongkir) : 'Rp0 / Gratis';
    lines.push('Ongkir (' + payload.kota + '): ' + ongkirText);
    computedTotal += parseNumber_(payload.ongkir);
  }

  return {
    text: lines.join('\n'),
    computedTotal: computedTotal
  };
}

function buildCustomerConfirmationMessage_(settings, data) {
  var template = settings.template_konfirmasi || DEFAULT_PENGATURAN[3][1];
  var infoPembayaran = settings.info_pembayaran || DEFAULT_PENGATURAN[2][1];

  var msg = template
    .replace(/\{\{nama\}\}/g, data.nama)
    .replace(/\{\{invoice\}\}/g, data.invoice)
    .replace(/\{\{rincian\}\}/g, data.rincian)
    .replace(/\{\{total\}\}/g, data.total)
    .replace(/\{\{catatan\}\}/g, data.catatan)
    .replace(/\{\{info_pembayaran\}\}/g, infoPembayaran);

  // Pastikan info_pembayaran tetap muncul jika admin mengubah template tanpa placeholder {{info_pembayaran}}
  if (template.indexOf('{{info_pembayaran}}') === -1 && infoPembayaran) {
    msg += '\n\n*Informasi Pembayaran:*\n' + infoPembayaran;
  }

  return msg;
}

function parseNumber_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  var cleaned = String(val || '').replace(/[^\d.-]/g, '');
  var num = Number(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatRupiah_(num) {
  var n = Math.round(parseNumber_(num));
  var str = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return 'Rp' + str;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
