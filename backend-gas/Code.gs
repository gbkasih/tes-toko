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
var SHEET_WEBHOOK_LOG = 'Webhook_Log';
var FONNTE_API_URL = 'https://api.fonnte.com/send';

var HEADER_PRODUK = ['id', 'nama', 'kategori', 'harga', 'satuan', 'deskripsi', 'gambar', 'status', 'stok'];
var HEADER_PESANAN = ['timestamp', 'invoice', 'nama_pelanggan', 'no_wa', 'detail_pesanan', 'total_harga', 'catatan', 'status_order', 'status_wa', 'bukti_transfer', 'alamat', 'resi', 'items_json'];
var HEADER_PENGATURAN = ['key', 'value'];
var HEADER_WEBHOOK_LOG = ['timestamp', 'tipe_request', 'raw_postData', 'parameter_json', 'sender', 'message', 'url', 'hasil_aksi', 'status_fonnte', 'error_detail'];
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
  ['alamat_toko', 'Jl. Kemang Raya No. 42, Jakarta Selatan'],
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
  'alamat_toko',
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
  ['kopi-gayo', 'Kopi Arabika Gayo 250g', 'Minuman', 65000, 'pack', 'Biji kopi arabika Gayo sangrai medium, aroma cokelat dan karamel.', '', 'Aktif', 50],
  ['madu-hutan', 'Madu Hutan Asli 500ml', 'Kesehatan', 95000, 'botol', 'Madu hutan murni tanpa campuran gula, dipanen secara alami.', '', 'Aktif', 30],
  ['tote-kanvas', 'Tote Bag Kanvas Tebal', 'Tas', 69000, 'pcs', 'Kanvas 12 oz dengan saku dalam dan resleting, muat laptop 14 inci.', '', 'Aktif', 25],
  ['kaos-katun', 'Kaos Katun Combed 30s', 'Pakaian', 89000, 'pcs', 'Kaos katun adem tidak menerawang dengan jahitan rantai rapi.', '', 'Aktif', 40],
  ['mug-keramik', 'Mug Keramik Glasir 300ml', 'Dapur', 75000, 'pcs', 'Mug keramik buatan tangan, aman untuk minuman panas dan microwave.', '', 'Aktif', 18],
  ['lilin-aroma', 'Lilin Aromaterapi Soy Wax', 'Rumah', 59000, 'pcs', 'Contoh produk berstatus Nonaktif (tidak tampil di website).', '', 'Nonaktif', 10]
];

/**
 * Fungsi bantuan yang dijalankan manual sekali oleh admin untuk membuat
 * 3 tab (Produk, Pesanan, Pengaturan) beserta header dan nilai default.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var produkSheet = ensureSheetWithHeaders_(ss, SHEET_PRODUK, HEADER_PRODUK);
  ensureColumnHeader_(produkSheet, 'stok');
  var pesananSheet = ensureSheetWithHeaders_(ss, SHEET_PESANAN, HEADER_PESANAN);
  ensureColumnHeader_(pesananSheet, 'bukti_transfer');
  ensureColumnHeader_(pesananSheet, 'alamat');
  ensureColumnHeader_(pesananSheet, 'resi');
  ensureColumnHeader_(pesananSheet, 'items_json');
  ensureSheetWithHeaders_(ss, SHEET_PENGATURAN, HEADER_PENGATURAN);
  ensureSheetWithHeaders_(ss, SHEET_WEBHOOK_LOG, HEADER_WEBHOOK_LOG);
  ensureMissingSettings_(ss);

  Logger.log('Setup sheets selesai: Produk, Pesanan, Pengaturan, dan Webhook_Log siap digunakan.');
}

/**
 * Fungsi simulasi tes webhook untuk dijalankan langsung dari tombol Run di editor Apps Script.
 */
function testSimulasiWebhook() {
  var fakeEvent = {
    postData: {
      contents: JSON.stringify({
        sender: '6281234567890',
        message: 'STATUS INV-20261209-5835',
        name: 'Tes Simulasi',
        url: ''
      })
    },
    parameter: {}
  };
  var result = doPost(fakeEvent);
  var outputText = result && typeof result.getContent === 'function' ? result.getContent() : JSON.stringify(result);
  Logger.log('Hasil testSimulasiWebhook: ' + outputText);
  return outputText;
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
    [timestamp, 'INV-DUMMY-0001', 'Budi Santoso (Contoh)', '6281234567890', '1. Kopi Arabika Gayo 250g x 2 pack = Rp130.000', 130000, 'Contoh pesanan dummy - belum bayar', 'Menunggu Pembayaran', 'Dummy', '', 'Jl. Melati No. 10, Jakarta Selatan', '', JSON.stringify([{ id: 'kopi-gayo', nama: 'Kopi Arabika Gayo 250g', qty: 2, harga: 65000 }])],
    [timestamp, 'INV-DUMMY-0002', 'Siti Aminah (Contoh)', '6289876543210', '1. Madu Hutan Asli 500ml x 1 botol = Rp95.000', 95000, 'Contoh pesanan dummy - selesai', 'Selesai', 'Dummy', '', 'Jl. Dago No. 25, Bandung', 'JNE-123456789', JSON.stringify([{ id: 'madu-hutan', nama: 'Madu Hutan Asli 500ml', qty: 1, harga: 95000 }])]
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

    // Jika ada parameter ?inv=..., kembalikan detail invoice & info toko untuk invoice.html
    if (e && e.parameter && e.parameter.inv) {
      var reqInv = String(e.parameter.inv || '').trim();
      var pesananSheet = ss.getSheetByName(SHEET_PESANAN);
      if (!pesananSheet) {
        return jsonResponse_({ status: 'error', message: 'Sheet Pesanan belum ditemukan.' });
      }
      var foundInv = findOrderByInvoice_(pesananSheet, reqInv);
      if (!foundInv) {
        return jsonResponse_({ status: 'error', message: 'Invoice ' + reqInv + ' tidak ditemukan.' });
      }
      var allSettings = getSettingsMap_(ss);
      return jsonResponse_({
        status: 'success',
        order: formatOrderObject_(foundInv.data),
        store: {
          nama_toko: allSettings.nama_toko || 'Rupa Lokal',
          slogan: allSettings.slogan || '',
          alamat_toko: allSettings.alamat_toko || '',
          wa_admin: allSettings.wa_admin || '',
          info_pembayaran: allSettings.info_pembayaran || '',
          link_toko: allSettings.link_toko || DEFAULT_LINK_TOKO
        }
      });
    }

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
        var stokVal = (rowObj.stok === '' || rowObj.stok == null) ? 99 : parseNumber_(rowObj.stok);
        produkAktif.push({
          id: String(rowObj.id || ('p-' + i)).trim(),
          nama: nama,
          kategori: String(rowObj.kategori || 'Lainnya').trim(),
          harga: parseNumber_(rowObj.harga),
          satuan: String(rowObj.satuan || '').trim(),
          deskripsi: String(rowObj.deskripsi || '').trim(),
          gambar: String(rowObj.gambar || '').trim(),
          status: String(rowObj.status || '').trim(),
          stok: stokVal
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
 * Endpoint POST: menangani webhook 2-arah Fonnte, API Admin CRUD, dan checkout web.
 * Setiap panggilan dicatat ke tab Webhook_Log untuk debugging real-time.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);

  var rawPostData = (e && e.postData && e.postData.contents != null) ? String(e.postData.contents) : '';
  var paramJson = safeJsonStringify_((e && e.parameter) || {});
  var logEntry = {
    tipe_request: 'unknown',
    raw_postData: rawPostData,
    parameter_json: paramJson,
    sender: '',
    message: '',
    url: '',
    hasil_aksi: '',
    status_fonnte: '',
    error_detail: ''
  };

  try {
    var payload = parsePostPayload_(e);

    // 1. Deteksi request dari halaman Admin (memiliki field action)
    if (payload && payload.action) {
      logEntry.tipe_request = 'admin_action';
      logEntry.message = String(payload.action || '');
      var adminOut = handleAdminAction_(payload);
      logEntry.hasil_aksi = adminOut.status || 'done';
      if (adminOut.wa_status) logEntry.status_fonnte = adminOut.wa_status;
      writeWebhookLog_(logEntry);
      return jsonResponse_(adminOut);
    }

    // 2. Deteksi apakah request berasal dari Webhook Fonnte (memiliki sender dan bukan checkout web)
    if (isFonnteWebhook_(payload)) {
      logEntry.tipe_request = 'webhook_fonnte';
      try {
        var whRes = handleFonnteWebhook_(payload, logEntry);
        logEntry.hasil_aksi = logEntry.hasil_aksi || whRes.action || 'ok';
      } catch (whErr) {
        logEntry.hasil_aksi = 'webhook_error';
        logEntry.error_detail = formatErrorDetail_(whErr);
      }
      writeWebhookLog_(logEntry);
      // Selalu kembalikan { status: 'ok' } agar Fonnte tidak menganggap webhook gagal
      return jsonResponse_({ status: 'ok' });
    }

    // 3. Proses sebagai checkout baru dari frontend web
    logEntry.tipe_request = 'web_checkout';
    logEntry.sender = normalizeWaNumber_(payload && (payload.no_wa || payload.noWa) || '');
    logEntry.message = 'checkout (' + ((payload && Array.isArray(payload.items)) ? payload.items.length : 0) + ' items)';
    var checkoutOut = handleWebCheckout_(payload);
    logEntry.hasil_aksi = checkoutOut.status === 'success' ? ('checkout:' + checkoutOut.invoice) : ('checkout_error:' + (checkoutOut.message || ''));
    logEntry.status_fonnte = checkoutOut.status_wa || '';
    writeWebhookLog_(logEntry);
    return jsonResponse_(checkoutOut);
  } catch (err) {
    logEntry.hasil_aksi = 'fatal_error';
    logEntry.error_detail = formatErrorDetail_(err);
    writeWebhookLog_(logEntry);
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
    return {
      status: 'error',
      message: 'Data checkout tidak lengkap (nama, no_wa, dan items wajib diisi).'
    };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var pesananSheet = ensureSheetWithHeaders_(ss, SHEET_PESANAN, HEADER_PESANAN);
  ensureColumnHeader_(pesananSheet, 'bukti_transfer');
  ensureColumnHeader_(pesananSheet, 'alamat');
  ensureColumnHeader_(pesananSheet, 'resi');
  ensureColumnHeader_(pesananSheet, 'items_json');
  var settings = getSettingsMap_(ss);

  var invoice = generateUniqueInvoice_(pesananSheet);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');

  var rincianInfo = formatOrderDetails_(items, payload);
  var totalHarga = payload.total != null ? parseNumber_(payload.total) : rincianInfo.computedTotal;
  var alamat = String(payload.alamat || payload.kota || '-').trim() || '-';
  var itemsJson = safeJsonStringify_(items);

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
    '',
    alamat,
    '',
    itemsJson
  ];
  pesananSheet.appendRow(newRow);
  var insertedRowIndex = pesananSheet.getLastRow();

  // Kurangi stok produk di tab Produk secara otomatis
  adjustProductStock_(ss, items, -1);

  var invoiceUrl = buildInvoiceUrl_(settings.link_toko, invoice);

  // Susun pesan konfirmasi untuk pelanggan dari template Pengaturan
  var pesanPelanggan = buildCustomerConfirmationMessage_(settings, {
    nama: nama,
    invoice: invoice,
    rincian: rincianInfo.text,
    total: formatRupiah_(totalHarga),
    catatan: catatan || '-',
    link_invoice: invoiceUrl
  });

  // Kirim WhatsApp ke pelanggan & notifikasi ke admin
  var resPelanggan = kirimFonnte(noWa, pesanPelanggan, settings);

  var pesanAdmin = [
    '*PESANAN BARU MASUK*',
    'Invoice: *' + invoice + '*',
    'Pelanggan: ' + nama,
    'WhatsApp: ' + noWa,
    'Alamat: ' + alamat,
    '',
    '*Detail Pesanan:*',
    rincianInfo.text,
    '',
    '*Total:* ' + formatRupiah_(totalHarga),
    '*Catatan:* ' + (catatan || '-'),
    'Status: Menunggu Pembayaran',
    'Invoice URL: ' + invoiceUrl
  ].join('\n');

  var waAdmin = normalizeWaNumber_(settings.wa_admin || '');
  var resAdmin = waAdmin ? kirimFonnte(waAdmin, pesanAdmin, settings) : { ok: false, detail: 'wa_admin kosong' };

  var statusWa = 'Pelanggan: ' + resPelanggan.detail + ' | Admin: ' + resAdmin.detail;
  var statusWaCol = ensureColumnHeader_(pesananSheet, 'status_wa');
  pesananSheet.getRange(insertedRowIndex, statusWaCol).setValue(statusWa);

  return {
    status: 'success',
    invoice: invoice,
    status_wa: statusWa
  };
}

/**
 * Menangani webhook 2-arah dari Fonnte:
 * - KONFIRMASI <INVOICE> (wajib lampiran foto bukti transfer)
 * - STATUS <INVOICE>
 * - ADMIN / BANTUAN
 * - Auto-reply menu bantuan & link katalog untuk pesan umum
 * Catatan: hanya blokir jika pesan grup (@g.us / isgroup) atau sender kosong,
 * agar admin tetap bisa mengetes command dari nomor wa_admin sendiri.
 */
function handleFonnteWebhook_(payload, logEntry) {
  var rawSender = String(payload.sender || payload.pengirim || '').trim();
  var sender = normalizeWaNumber_(rawSender);
  var rawMessage = String(payload.message != null ? payload.message : (payload.pesan != null ? payload.pesan : (payload.caption || ''))).trim();
  var mediaUrl = String(payload.url || payload.file || payload.media || '').trim();

  if (logEntry) {
    logEntry.sender = sender || rawSender;
    logEntry.message = rawMessage;
    logEntry.url = mediaUrl;
  }

  if (isGroupMessage_(payload)) {
    if (logEntry) logEntry.hasil_aksi = 'ignored_group';
    return { status: 'ok', action: 'ignored_group' };
  }

  if (!sender) {
    if (logEntry) logEntry.hasil_aksi = 'ignored_empty_sender';
    return { status: 'ok', action: 'ignored_empty_sender' };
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
      var resInvalidStatus = kirimFonnte(sender, 'Format cek status tidak valid.\nGunakan format: *STATUS INV-XXXX*\nContoh: *STATUS INV-20261209-1234*', settings);
      if (logEntry) {
        logEntry.hasil_aksi = 'status_invalid_format';
        logEntry.status_fonnte = formatFonnteLog_(resInvalidStatus);
      }
      return { status: 'ok', action: 'status_invalid_format' };
    }

    var invStatus = statusMatch[1];
    var orderStatus = findOrderByInvoice_(pesananSheet, invStatus);

    if (!orderStatus) {
      var resNotFoundStatus = kirimFonnte(sender, 'Maaf, nomor invoice *' + invStatus + '* tidak ditemukan.\nPastikan format dan nomor invoice benar, contoh: *STATUS INV-20261209-1234*.', settings);
      if (logEntry) {
        logEntry.hasil_aksi = 'status_not_found:' + invStatus;
        logEntry.status_fonnte = formatFonnteLog_(resNotFoundStatus);
      }
      return { status: 'ok', action: 'status_not_found', invoice: invStatus };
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

    var resStatus = kirimFonnte(sender, replyStatus, settings);
    if (logEntry) {
      logEntry.hasil_aksi = 'status_sent:' + orderStatus.data.invoice;
      logEntry.status_fonnte = formatFonnteLog_(resStatus);
    }
    return { status: 'ok', action: 'status_sent', invoice: orderStatus.data.invoice };
  }

  // 2. Cek perintah KONFIRMASI INV-XXXX (wajib disertai lampiran gambar bukti transfer)
  if (/^KONFIRMASI\b/.test(upperMsg)) {
    var konfirmasiMatch = upperMsg.match(/^KONFIRMASI\s+#?([A-Z0-9-]+)$/);
    if (!konfirmasiMatch) {
      var resInvalidKonf = kirimFonnte(sender, 'Format konfirmasi tidak valid.\nKirim foto/screenshot bukti transfer Anda dengan caption:\n*KONFIRMASI INV-XXXX*', settings);
      if (logEntry) {
        logEntry.hasil_aksi = 'konfirmasi_invalid_format';
        logEntry.status_fonnte = formatFonnteLog_(resInvalidKonf);
      }
      return { status: 'ok', action: 'konfirmasi_invalid_format' };
    }

    var invKonfirmasi = konfirmasiMatch[1];
    var orderKonfirmasi = findOrderByInvoice_(pesananSheet, invKonfirmasi);

    if (!orderKonfirmasi) {
      var resNotFoundKonf = kirimFonnte(sender, 'Maaf, nomor invoice *' + invKonfirmasi + '* tidak ditemukan. Periksa kembali nomor invoice Anda.', settings);
      if (logEntry) {
        logEntry.hasil_aksi = 'konfirmasi_not_found:' + invKonfirmasi;
        logEntry.status_fonnte = formatFonnteLog_(resNotFoundKonf);
      }
      return { status: 'ok', action: 'konfirmasi_not_found', invoice: invKonfirmasi };
    }

    if (!mediaUrl) {
      var resNoMedia = kirimFonnte(
        sender,
        '⚠️ Konfirmasi pembayaran membutuhkan bukti transfer. Silakan kirim foto/screenshot bukti transfer Anda dengan caption: KONFIRMASI ' + orderKonfirmasi.data.invoice,
        settings
      );
      if (logEntry) {
        logEntry.hasil_aksi = 'konfirmasi_rejected_no_media:' + orderKonfirmasi.data.invoice;
        logEntry.status_fonnte = formatFonnteLog_(resNoMedia);
      }
      return { status: 'ok', action: 'konfirmasi_rejected_no_media', invoice: orderKonfirmasi.data.invoice };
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
    var resKonfUser = kirimFonnte(sender, replyPelanggan, settings);

    var resKonfAdmin = { detail: 'wa_admin kosong' };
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
      resKonfAdmin = kirimFonnte(waAdmin, notifAdmin, settings);
    }

    if (logEntry) {
      logEntry.hasil_aksi = 'konfirmasi_updated:' + orderKonfirmasi.data.invoice;
      logEntry.status_fonnte = 'Pembeli: ' + formatFonnteLog_(resKonfUser) + ' | Admin: ' + formatFonnteLog_(resKonfAdmin);
    }

    return {
      status: 'ok',
      action: 'konfirmasi_updated',
      invoice: orderKonfirmasi.data.invoice,
      bukti_transfer: mediaUrl
    };
  }

  // 3. Cek perintah ADMIN / BANTUAN
  if (/^(ADMIN|BANTUAN)(?:\s+.*)?$/.test(upperMsg)) {
    var resAdminUser = kirimFonnte(
      sender,
      'Pesan Anda telah diteruskan ke admin *' + namaToko + '*. Mohon tunggu sebentar, admin kami akan segera menghubungi Anda.',
      settings
    );
    var resAdminNotif = { detail: 'wa_admin kosong' };
    if (waAdmin) {
      var notifBantuan = [
        '*PERMINTAAN BANTUAN PELANGGAN*',
        'Dari: ' + sender + (payload.name ? ' (' + payload.name + ')' : ''),
        'Pesan: ' + (rawMessage || '(tanpa teks)')
      ].join('\n');
      resAdminNotif = kirimFonnte(waAdmin, notifBantuan, settings);
    }
    if (logEntry) {
      logEntry.hasil_aksi = 'admin_notified';
      logEntry.status_fonnte = 'Pembeli: ' + formatFonnteLog_(resAdminUser) + ' | Admin: ' + formatFonnteLog_(resAdminNotif);
    }
    return { status: 'ok', action: 'admin_notified' };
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

  var resMenu = kirimFonnte(sender, menuPesan, settings);
  if (logEntry) {
    logEntry.hasil_aksi = 'menu_sent';
    logEntry.status_fonnte = formatFonnteLog_(resMenu);
  }
  return { status: 'ok', action: 'menu_sent' };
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
    return {
      status: 'error',
      code: 'UNAUTHORIZED',
      message: 'PIN Admin salah.'
    };
  }

  var action = String(payload.action || '').trim();

  if (action === 'admin_login' || action === 'admin_dashboard') {
    ensureSettingKey_(ss, 'link_toko', DEFAULT_LINK_TOKO);
    ensureSettingKey_(ss, 'alamat_toko', getDefaultSetting_('alamat_toko'));
    settings = getSettingsMap_(ss);
    return {
      status: 'success',
      orders: getAllOrders_(ss),
      products: getAllProducts_(ss),
      settings: settings
    };
  }

  if (action === 'update_order_status') {
    var invoice = String(payload.invoice || '').trim();
    var newStatus = String(payload.status_order || '').trim();
    var resi = String(payload.resi != null ? payload.resi : '').trim();
    // Otomatis kirim WA setiap perubahan status (kecuali secara eksplisit diset false)
    var notifyWa = payload.notify_wa !== false;

    if (!invoice || !newStatus) {
      return { status: 'error', message: 'Invoice dan status baru wajib diisi.' };
    }

    var pesananSheet = ss.getSheetByName(SHEET_PESANAN);
    if (!pesananSheet) {
      return { status: 'error', message: 'Sheet Pesanan belum dibuat.' };
    }

    var found = findOrderByInvoice_(pesananSheet, invoice);
    if (!found) {
      return { status: 'error', message: 'Invoice ' + invoice + ' tidak ditemukan.' };
    }

    var oldStatus = String(found.data.status_order || '').trim();
    var statusCol = ensureColumnHeader_(pesananSheet, 'status_order');
    pesananSheet.getRange(found.rowIndex, statusCol).setValue(newStatus);

    if (payload.resi !== undefined) {
      var resiCol = ensureColumnHeader_(pesananSheet, 'resi');
      pesananSheet.getRange(found.rowIndex, resiCol).setValue(resi);
      found.data.resi = resi;
    } else {
      resi = String(found.data.resi || '').trim();
    }

    // Kelola stok otomatis saat status berubah ke/dari "Dibatalkan"
    var parsedItems = parseOrderItemsSafe_(found.data.items_json);
    if (parsedItems.length) {
      if (oldStatus !== 'Dibatalkan' && newStatus === 'Dibatalkan') {
        adjustProductStock_(ss, parsedItems, 1);
      } else if (oldStatus === 'Dibatalkan' && newStatus !== 'Dibatalkan') {
        adjustProductStock_(ss, parsedItems, -1);
      }
    }

    found.data.status_order = newStatus;
    var invoiceUrl = buildInvoiceUrl_(settings.link_toko, found.data.invoice);
    var pdfUrl = '';
    if (newStatus === 'Diproses') {
      pdfUrl = generateInvoicePdfUrl_(ss, found.data, settings);
    }

    var waResult = { ok: false, detail: 'Tidak dikirim' };
    if (notifyWa && found.data.no_wa) {
      var msgLines = [
        '*UPDATE STATUS PESANAN*',
        'Halo *' + (found.data.nama_pelanggan || 'Pelanggan') + '*,',
        'Pesanan dengan invoice *' + found.data.invoice + '* kini berstatus:',
        '*' + newStatus + '*'
      ];
      if (resi) {
        msgLines.push('No. Resi / Kurir: *' + resi + '*');
      }
      if (newStatus === 'Diproses' || newStatus === 'Dikirim' || newStatus === 'Selesai') {
        msgLines.push('', 'Pembayaran telah dikonfirmasi LUNAS.', 'Lihat & cetak invoice resmi:', invoiceUrl);
      } else {
        msgLines.push('', 'Detail invoice:', invoiceUrl);
      }
      msgLines.push('', 'Terima kasih telah berbelanja di *' + (settings.nama_toko || 'Toko Kami') + '*.');

      var extraOpts = pdfUrl ? { mediaUrl: pdfUrl, filename: found.data.invoice + '-PAID.pdf' } : null;
      waResult = kirimFonnte(found.data.no_wa, msgLines.join('\n'), settings, extraOpts);

      var statusWaCol = ensureColumnHeader_(pesananSheet, 'status_wa');
      pesananSheet.getRange(found.rowIndex, statusWaCol).setValue('Update Status: ' + waResult.detail + (pdfUrl ? ' (+PDF)' : ''));
    }

    return {
      status: 'success',
      invoice: found.data.invoice,
      status_order: newStatus,
      resi: resi,
      pdf_url: pdfUrl,
      invoice_url: invoiceUrl,
      wa_status: waResult.detail
    };
  }

  if (action === 'delete_order') {
    var delInv = String(payload.invoice || '').trim();
    if (!delInv) {
      return { status: 'error', message: 'Nomor invoice wajib diisi.' };
    }
    var pOrderSheet = ss.getSheetByName(SHEET_PESANAN);
    if (!pOrderSheet) {
      return { status: 'error', message: 'Sheet Pesanan belum dibuat.' };
    }
    var foundDel = findOrderByInvoice_(pOrderSheet, delInv);
    if (!foundDel) {
      return { status: 'error', message: 'Invoice "' + delInv + '" tidak ditemukan.' };
    }
    pOrderSheet.deleteRow(foundDel.rowIndex);
    return {
      status: 'success',
      deleted_invoice: foundDel.data.invoice,
      orders: getAllOrders_(ss)
    };
  }

  if (action === 'save_product') {
    var p = payload.product || {};
    var nama = String(p.nama || '').trim();
    if (!nama) {
      return { status: 'error', message: 'Nama produk wajib diisi.' };
    }

    var produkSheet = ensureSheetWithHeaders_(ss, SHEET_PRODUK, HEADER_PRODUK);
    ensureColumnHeader_(produkSheet, 'stok');
    var origId = String(payload.original_id || '').trim();
    var id = String(p.id || '').trim() || slugify_(nama);
    var kategori = String(p.kategori || 'Lainnya').trim();
    var harga = parseNumber_(p.harga);
    var satuan = String(p.satuan || '').trim();
    var deskripsi = String(p.deskripsi || '').trim();
    var gambar = String(p.gambar || '').trim();
    var status = String(p.status || 'Aktif').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
    var stok = (p.stok === '' || p.stok == null) ? 99 : Math.max(0, parseNumber_(p.stok));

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

    var rowData = [id, nama, kategori, harga, satuan, deskripsi, gambar, status, stok];
    if (targetRowIndex > 0) {
      produkSheet.getRange(targetRowIndex, 1, 1, HEADER_PRODUK.length).setValues([rowData]);
    } else {
      produkSheet.appendRow(rowData);
    }

    return {
      status: 'success',
      product: {
        id: id,
        nama: nama,
        kategori: kategori,
        harga: harga,
        satuan: satuan,
        deskripsi: deskripsi,
        gambar: gambar,
        status: status,
        stok: stok
      },
      products: getAllProducts_(ss)
    };
  }

  if (action === 'delete_product') {
    var delId = String(payload.id || '').trim().toLowerCase();
    if (!delId) {
      return { status: 'error', message: 'ID produk wajib diisi.' };
    }
    var pSheet = ss.getSheetByName(SHEET_PRODUK);
    if (!pSheet) {
      return { status: 'error', message: 'Sheet Produk belum dibuat.' };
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
      return { status: 'error', message: 'Produk dengan ID "' + payload.id + '" tidak ditemukan.' };
    }

    pSheet.deleteRow(delRow);
    return {
      status: 'success',
      deleted_id: payload.id,
      products: getAllProducts_(ss)
    };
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

    return {
      status: 'success',
      settings: getSettingsMap_(ss)
    };
  }

  return {
    status: 'error',
    message: 'Action admin tidak dikenali: ' + action
  };
}

/**
 * Mengirim pesan WhatsApp menggunakan Fonnte API.
 * @param {string} target Nomor tujuan format 628xxx
 * @param {string} message Isi pesan
 * @param {Object=} settingsMap Opsional map pengaturan agar tidak membaca sheet berulang
 * @return {{ok: boolean, detail: string}}
 */
function kirimFonnte(target, message, settingsMap, extraOptions) {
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
    var apiPayload = {
      target: cleanTarget,
      message: String(message || ''),
      countryCode: '62'
    };
    if (extraOptions && extraOptions.mediaUrl) {
      apiPayload.url = String(extraOptions.mediaUrl);
      if (extraOptions.filename) {
        apiPayload.filename = String(extraOptions.filename);
      }
    }

    var response = UrlFetchApp.fetch(FONNTE_API_URL, {
      method: 'post',
      headers: {
        Authorization: token
      },
      payload: apiPayload,
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    var bodyText = response.getContentText();
    var parsed = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch (ignore) {}

    if (code >= 200 && code < 300 && parsed && parsed.status) {
      return { ok: true, detail: 'Terkirim', httpCode: code, rawResponse: bodyText };
    }

    var reason = (parsed && (parsed.reason || parsed.detail || parsed.message)) || ('HTTP ' + code);
    return { ok: false, detail: 'Gagal (' + reason + ')', httpCode: code, rawResponse: bodyText };
  } catch (err) {
    return { ok: false, detail: 'Error (' + (err.message || String(err)) + ')', httpCode: 0, rawResponse: '' };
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
    var stokVal = (o.stok === '' || o.stok == null) ? 99 : parseNumber_(o.stok);
    list.push({
      id: String(o.id || '').trim(),
      nama: String(o.nama || '').trim(),
      kategori: String(o.kategori || 'Lainnya').trim(),
      harga: parseNumber_(o.harga),
      satuan: String(o.satuan || '').trim(),
      deskripsi: String(o.deskripsi || '').trim(),
      gambar: String(o.gambar || '').trim(),
      status: String(o.status || 'Aktif').trim(),
      stok: stokVal
    });
  }
  return list;
}

function formatOrderObject_(o) {
  var ts = o.timestamp;
  if (ts instanceof Date) {
    ts = Utilities.formatDate(ts, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
  }
  return {
    timestamp: String(ts || '').trim(),
    invoice: String(o.invoice || '').trim(),
    nama_pelanggan: String(o.nama_pelanggan || '').trim(),
    no_wa: String(o.no_wa || '').trim(),
    detail_pesanan: String(o.detail_pesanan || '').trim(),
    total_harga: parseNumber_(o.total_harga),
    catatan: String(o.catatan || '').trim(),
    status_order: String(o.status_order || 'Menunggu Pembayaran').trim(),
    status_wa: String(o.status_wa || '').trim(),
    bukti_transfer: String(o.bukti_transfer || '').trim(),
    alamat: String(o.alamat || '').trim(),
    resi: String(o.resi || '').trim(),
    items_json: String(o.items_json || '').trim()
  };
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
    list.push(formatOrderObject_(o));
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
  var result = {};
  if (e && e.parameter && typeof e.parameter === 'object') {
    var paramKeys = Object.keys(e.parameter);
    for (var i = 0; i < paramKeys.length; i++) {
      result[paramKeys[i]] = e.parameter[paramKeys[i]];
    }
  }

  if (e && e.postData && e.postData.contents) {
    var raw = String(e.postData.contents).trim();
    if (raw) {
      // 1. Coba parse sebagai JSON (application/json atau text/plain)
      try {
        var jsonObj = JSON.parse(raw);
        if (jsonObj && typeof jsonObj === 'object') {
          return jsonObj;
        }
      } catch (ignore) {}

      // 2. Fallback: parse manual application/x-www-form-urlencoded (key=val&...)
      if (raw.indexOf('=') > -1) {
        var pairs = raw.split('&');
        for (var j = 0; j < pairs.length; j++) {
          var eqIdx = pairs[j].indexOf('=');
          if (eqIdx > -1) {
            var k = decodeFormPart_(pairs[j].slice(0, eqIdx));
            var v = decodeFormPart_(pairs[j].slice(eqIdx + 1));
            if (k && result[k] === undefined) {
              result[k] = v;
            }
          }
        }
      }
    }
  }
  return result;
}

function decodeFormPart_(str) {
  try {
    return decodeURIComponent(String(str || '').replace(/\+/g, ' '));
  } catch (e) {
    return String(str || '');
  }
}

function isFonnteWebhook_(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.action || Array.isArray(payload.items)) return false;
  var hasSender = payload.sender != null || payload.pengirim != null;
  var hasWebhookSignal = payload.message != null || payload.pesan != null || payload.caption != null || payload.url != null || payload.file != null || payload.media != null || payload.device != null;
  return hasSender && hasWebhookSignal;
}

function writeWebhookLog_(entry) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ensureSheetWithHeaders_(ss, SHEET_WEBHOOK_LOG, HEADER_WEBHOOK_LOG);
    var ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow([
      ts,
      String(entry.tipe_request || ''),
      String(entry.raw_postData || '').slice(0, 4000),
      String(entry.parameter_json || '').slice(0, 4000),
      String(entry.sender || ''),
      String(entry.message || '').slice(0, 1000),
      String(entry.url || ''),
      String(entry.hasil_aksi || ''),
      String(entry.status_fonnte || '').slice(0, 1000),
      String(entry.error_detail || '').slice(0, 4000)
    ]);
  } catch (ignore) {}
}

function formatFonnteLog_(res) {
  if (!res) return '-';
  var base = res.detail || '-';
  if (res.httpCode) base = 'HTTP ' + res.httpCode + ' | ' + base;
  if (res.rawResponse) base += ' | ' + String(res.rawResponse).slice(0, 250);
  return base;
}

function formatErrorDetail_(err) {
  if (!err) return '';
  var msg = err.message || String(err);
  var stack = err.stack ? ('\n' + err.stack) : '';
  return msg + stack;
}

function safeJsonStringify_(obj) {
  try {
    return JSON.stringify(obj || {});
  } catch (e) {
    return '{}';
  }
}

function getDefaultSetting_(key) {
  for (var i = 0; i < DEFAULT_PENGATURAN.length; i++) {
    if (DEFAULT_PENGATURAN[i][0] === key) return DEFAULT_PENGATURAN[i][1];
  }
  return '';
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
  var template = settings.template_konfirmasi || getDefaultSetting_('template_konfirmasi');
  var infoPembayaran = settings.info_pembayaran || getDefaultSetting_('info_pembayaran');
  var linkInvoice = data.link_invoice || buildInvoiceUrl_(settings.link_toko, data.invoice);

  var msg = template
    .replace(/\{\{nama\}\}/g, data.nama)
    .replace(/\{\{invoice\}\}/g, data.invoice)
    .replace(/\{\{rincian\}\}/g, data.rincian)
    .replace(/\{\{total\}\}/g, data.total)
    .replace(/\{\{catatan\}\}/g, data.catatan)
    .replace(/\{\{info_pembayaran\}\}/g, infoPembayaran)
    .replace(/\{\{link_invoice\}\}/g, linkInvoice);

  // Pastikan info_pembayaran tetap muncul jika admin mengubah template tanpa placeholder {{info_pembayaran}}
  if (template.indexOf('{{info_pembayaran}}') === -1 && infoPembayaran) {
    msg += '\n\n*Informasi Pembayaran:*\n' + infoPembayaran;
  }
  // Sertakan link invoice resmi secara otomatis jika belum ada di template
  if (template.indexOf('{{link_invoice}}') === -1 && linkInvoice) {
    msg += '\n\n*Lihat & Cetak Invoice Resmi:*\n' + linkInvoice;
  }

  return msg;
}

function buildInvoiceUrl_(linkToko, invoice) {
  var base = String(linkToko || DEFAULT_LINK_TOKO).trim().replace(/\/+$/, '');
  return base + '/invoice.html?inv=' + encodeURIComponent(String(invoice || '').trim());
}

function parseOrderItemsSafe_(itemsJsonStr) {
  if (!itemsJsonStr) return [];
  try {
    var parsed = JSON.parse(String(itemsJsonStr));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * Menyesuaikan stok di tab Produk.
 * deltaSign = -1 untuk pengurangan (checkout), +1 untuk pengembalian (dibatalkan).
 */
function adjustProductStock_(ss, items, deltaSign) {
  if (!items || !items.length) return;
  var produkSheet = ss.getSheetByName(SHEET_PRODUK);
  if (!produkSheet || produkSheet.getLastRow() <= 1) return;

  var stokCol = ensureColumnHeader_(produkSheet, 'stok');
  var values = produkSheet.getDataRange().getValues();
  var headers = normalizeHeaders_(values[0]);
  var idIdx = headers.indexOf('id');
  var namaIdx = headers.indexOf('nama');

  var rowById = {};
  var rowByNama = {};
  for (var r = 1; r < values.length; r++) {
    var pid = String(values[r][idIdx] || '').trim().toLowerCase();
    var pnama = String(values[r][namaIdx] || '').trim().toLowerCase();
    if (pid) rowById[pid] = r + 1;
    if (pnama) rowByNama[pnama] = r + 1;
  }

  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var qty = parseNumber_(it.qty) || 0;
    if (qty <= 0) continue;

    var keyId = String(it.id || '').trim().toLowerCase();
    var keyNama = String(it.nama || '').trim().toLowerCase();
    var targetRow = (keyId && rowById[keyId]) || (keyNama && rowByNama[keyNama]) || -1;
    if (targetRow <= 1) continue;

    var curCell = values[targetRow - 1][stokCol - 1];
    // Hanya ubah jika kolom stok bernilai angka (atau kosong -> tidak diubah kecuali diisi)
    if (curCell === '' || curCell == null) continue;
    var curStok = parseNumber_(curCell);
    var nextStok = Math.max(0, curStok + (deltaSign * qty));
    values[targetRow - 1][stokCol - 1] = nextStok;
    produkSheet.getRange(targetRow, stokCol).setValue(nextStok);
  }
}

/**
 * Generate file PDF Invoice (PAID) via HtmlService -> Google Drive folder Invoices_PDF (public view)
 * dan kembalikan URL unduh langsung untuk dikirim melalui Fonnte.
 */
function generateInvoicePdfUrl_(ss, orderData, settings) {
  try {
    if (typeof HtmlService === 'undefined' || typeof DriveApp === 'undefined') {
      return '';
    }
    var html = buildInvoiceHtml_(orderData, settings);
    var pdfBlob = HtmlService.createHtmlOutput(html)
      .getAs('application/pdf')
      .setName(String(orderData.invoice || 'INV') + '-PAID.pdf');

    var folderName = 'Invoices_PDF';
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    var file = folder.createFile(pdfBlob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/uc?export=download&id=' + file.getId();
  } catch (err) {
    Logger.log('Gagal membuat PDF invoice: ' + (err.message || String(err)));
    return '';
  }
}

function escapeHtml_(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInvoiceHtml_(orderData, settings) {
  var namaToko = escapeHtml_(settings.nama_toko || 'Rupa Lokal');
  var alamatToko = escapeHtml_(settings.alamat_toko || '');
  var waAdmin = escapeHtml_(settings.wa_admin || '');
  var inv = escapeHtml_(orderData.invoice || '');
  var ts = orderData.timestamp instanceof Date
    ? Utilities.formatDate(orderData.timestamp, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss')
    : escapeHtml_(orderData.timestamp || '');
  var namaPel = escapeHtml_(orderData.nama_pelanggan || '');
  var noWa = escapeHtml_(orderData.no_wa || '');
  var alamatPel = escapeHtml_(orderData.alamat || '-');
  var resi = escapeHtml_(orderData.resi || '');
  var detail = escapeHtml_(orderData.detail_pesanan || '').replace(/\n/g, '<br>');
  var catatan = escapeHtml_(orderData.catatan || '-');
  var total = formatRupiah_(orderData.total_harga || 0);

  return '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'body{font-family:Helvetica,Arial,sans-serif;color:#111111;margin:32px;font-size:13px;line-height:1.5}' +
    '.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e5e5e5;padding-bottom:16px;margin-bottom:20px}' +
    '.stamp{border:2px solid #15803d;color:#15803d;padding:4px 12px;font-weight:700;font-size:14px;letter-spacing:2px;display:inline-block}' +
    '.meta{margin-bottom:20px}.box{border:1px solid #e5e5e5;padding:14px;background:#f7f7f5;margin-bottom:16px}' +
    '.total{font-size:16px;font-weight:700;border-top:1px solid #111111;padding-top:10px;margin-top:10px;text-align:right}' +
    '</style></head><body>' +
    '<div class="top"><div><h1 style="margin:0;font-size:20px">' + namaToko + '</h1>' +
    (alamatToko ? '<div style="color:#6b6b6b;font-size:12px">' + alamatToko + '</div>' : '') +
    (waAdmin ? '<div style="color:#6b6b6b;font-size:12px">WhatsApp: ' + waAdmin + '</div>' : '') +
    '</div><div style="text-align:right"><div class="stamp">PAID</div>' +
    '<div style="margin-top:8px;font-weight:700">' + inv + '</div>' +
    '<div style="color:#6b6b6b;font-size:11px">' + ts + '</div></div></div>' +
    '<div class="meta"><strong>Ditagihkan Kepada:</strong><br>' + namaPel + ' (' + noWa + ')<br>' +
    'Alamat: ' + alamatPel + (resi ? '<br>No. Resi / Kurir: <strong>' + resi + '</strong>' : '') + '</div>' +
    '<div class="box"><strong>Rincian Pesanan:</strong><div style="margin-top:8px">' + detail + '</div>' +
    '<div class="total">Total Dibayar: ' + total + '</div></div>' +
    '<div style="font-size:12px;color:#6b6b6b">Catatan: ' + catatan + '</div>' +
    '</body></html>';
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
