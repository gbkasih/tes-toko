/* kredit-maliki: Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id. Lisensi MIT + wajib atribusi (lihat LICENSE). */
(function (root) {
  'use strict';

  var ORDER_STATUSES = [
    'Menunggu Pembayaran',
    'Menunggu Verifikasi Admin',
    'Diproses',
    'Dikirim',
    'Selesai',
    'Dibatalkan'
  ];

  var DEFAULT_DESIGN = {
    tema_utama: '#111111',
    tema_latar: '#ffffff',
    tema_panel: '#f7f7f5',
    tema_teks: '#111111',
    tema_mode: 'auto',
    tema_radius: '3px',
    tema_font: 'Inter',
    hero_judul: 'Koleksi pilihan & rilisan studio.',
    hero_deskripsi: 'Dikirim langsung dengan konfirmasi tagihan dan status otomatis via WhatsApp.'
  };

  function rupiah(n, mu) {
    return (mu || 'Rp') + Math.round(Number(n) || 0).toLocaleString('id-ID');
  }

  function normalizeHex(val, fallback) {
    var s = String(val || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    }
    return fallback || '#111111';
  }

  function contrastTextColor(hex) {
    var h = normalizeHex(hex, '#111111').slice(1);
    var rgb = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    var lin = rgb.map(function (c) {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    var L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return L > 0.4 ? '#111111' : '#ffffff';
  }

  function filterOrders(orders, query, statusFilter) {
    var q = String(query || '').trim().toLowerCase();
    var st = String(statusFilter || 'Semua');
    return (orders || []).filter(function (o) {
      var matchStatus = st === 'Semua' || o.status_order === st;
      var hay = (String(o.invoice || '') + ' ' + String(o.nama_pelanggan || '') + ' ' + String(o.no_wa || '')).toLowerCase();
      var matchQuery = !q || hay.indexOf(q) > -1;
      return matchStatus && matchQuery;
    });
  }

  function filterProducts(products, query, statusFilter) {
    var q = String(query || '').trim().toLowerCase();
    var st = String(statusFilter || 'Semua');
    return (products || []).filter(function (p) {
      var matchStatus = st === 'Semua' || p.status === st;
      var hay = (String(p.id || '') + ' ' + String(p.nama || '') + ' ' + String(p.kategori || '')).toLowerCase();
      var matchQuery = !q || hay.indexOf(q) > -1;
      return matchStatus && matchQuery;
    });
  }

  var ADMIN_API = {
    ORDER_STATUSES: ORDER_STATUSES,
    DEFAULT_DESIGN: DEFAULT_DESIGN,
    rupiah: rupiah,
    normalizeHex: normalizeHex,
    contrastTextColor: contrastTextColor,
    filterOrders: filterOrders,
    filterProducts: filterProducts
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ADMIN_API;
    return;
  }
  root.__admin = ADMIN_API;

  // ================= Browser Dashboard =================
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeHttpUrl(u) {
    var s = String(u || '').trim();
    return /^https?:\/\/\S+$/i.test(s) ? s : '';
  }

  var tt;
  function toast(m) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('tampil');
    clearTimeout(tt);
    tt = setTimeout(function () { t.classList.remove('tampil'); }, 2400);
  }

  var state = {
    pin: '',
    orders: [],
    products: [],
    settings: {}
  };

  function getGasUrl() {
    return typeof root.GAS_WEB_APP_URL === 'string' ? root.GAS_WEB_APP_URL.trim() : '';
  }

  function callGAS(payload) {
    var url = getGasUrl();
    if (!url) {
      return Promise.reject(new Error('GAS_WEB_APP_URL di config.js masih kosong.'));
    }
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (res) {
        if (!res || res.status !== 'success') {
          var err = new Error((res && res.message) || 'Terjadi kesalahan server.');
          err.code = res && res.code;
          throw err;
        }
        return res;
      });
  }

  // ---------- Auth & Boot ----------
  function showLogin(showWarn) {
    $('#loginSection').hidden = false;
    $('#dashboardSection').hidden = true;
    $('#btnRefreshAdmin').hidden = true;
    $('#btnLogout').hidden = true;
    $('#gasUrlWarning').hidden = !showWarn;
  }

  function showDashboard() {
    $('#loginSection').hidden = true;
    $('#dashboardSection').hidden = false;
    $('#btnRefreshAdmin').hidden = false;
    $('#btnLogout').hidden = false;
  }

  function renderAll() {
    var storeName = (state.settings && state.settings.nama_toko) || (root.TOKO && root.TOKO.nama) || 'Rupa Lokal';
    $('#adminStoreName').textContent = storeName;
    $('#namaTokoAdminKaki').textContent = storeName;
    renderStats();
    renderOrders();
    renderProducts();
    populateSettingsForm();
  }

  function loginWithPin(pin) {
    var btn = $('#btnLogin');
    var origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Memeriksa...';

    return callGAS({ action: 'admin_login', pin: pin })
      .then(function (res) {
        state.pin = pin;
        state.orders = res.orders || [];
        state.products = res.products || [];
        state.settings = res.settings || {};
        try { sessionStorage.setItem('katalog-admin-pin', pin); } catch (ignore) {}
        showDashboard();
        renderAll();
        toast('Berhasil masuk dashboard');
      })
      .catch(function (err) {
        if (err && err.code === 'UNAUTHORIZED') {
          try { sessionStorage.removeItem('katalog-admin-pin'); } catch (ignore) {}
          showLogin(!getGasUrl());
        }
        toast(err && err.message ? err.message : 'Gagal masuk');
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = origText;
      });
  }

  function refreshDashboard() {
    if (!state.pin) return;
    var btn = $('#btnRefreshAdmin');
    btn.disabled = true;
    btn.textContent = 'Memuat...';
    callGAS({ action: 'admin_dashboard', pin: state.pin })
      .then(function (res) {
        state.orders = res.orders || [];
        state.products = res.products || [];
        state.settings = res.settings || {};
        renderAll();
        toast('Data diperbarui');
      })
      .catch(function (err) {
        toast(err && err.message ? err.message : 'Gagal memuat ulang');
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = 'Muat Ulang';
      });
  }

  // ---------- Stats ----------
  function renderStats() {
    var totalOrder = state.orders.length;
    var menunggu = state.orders.filter(function (o) {
      return o.status_order === 'Menunggu Pembayaran' || o.status_order === 'Menunggu Verifikasi Admin';
    }).length;
    var aktifProduk = state.products.filter(function (p) { return p.status === 'Aktif'; }).length;
    var omzet = state.orders
      .filter(function (o) { return o.status_order !== 'Dibatalkan'; })
      .reduce(function (s, o) { return s + (Number(o.total_harga) || 0); }, 0);

    $('#statTotalOrder').textContent = totalOrder;
    $('#statMenunggu').textContent = menunggu;
    $('#statProdukAktif').textContent = aktifProduk + ' / ' + state.products.length;
    $('#statOmzet').textContent = rupiah(omzet);
  }

  // ---------- Tab 1: Pesanan ----------
  function renderOrders() {
    var list = filterOrders(state.orders, $('#cariPesanan').value, $('#filterStatusPesanan').value);
    $('#jumlahPesananTampil').textContent = list.length + ' pesanan';

    var body = $('#tabelPesananBody');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:36px;color:var(--redup)">Belum ada pesanan yang sesuai filter.</td></tr>';
      return;
    }

    body.innerHTML = list.map(function (o) {
      var waClean = String(o.no_wa || '').replace(/\D/g, '');
      var buktiUrl = safeHttpUrl(o.bukti_transfer);
      var hasAlamat = !!(o.alamat && o.alamat !== '-');
      var showResi = o.status_order === 'Dikirim' || !!o.resi;
      var options = ORDER_STATUSES.map(function (st) {
        return '<option value="' + esc(st) + '"' + (o.status_order === st ? ' selected' : '') + '>' + esc(st) + '</option>';
      }).join('');
      return '<tr data-invoice="' + esc(o.invoice) + '">' +
        '<td><div class="mono" style="font-weight:600">' + esc(o.invoice) + '</div><div class="mono redup" style="font-size:11.5px;margin-top:4px">' + esc(o.timestamp) + '</div></td>' +
        '<td><div style="font-weight:500">' + esc(o.nama_pelanggan) + '</div><div class="mono redup" style="font-size:12px;margin:2px 0 6px">' + esc(o.no_wa) + '</div>' +
          (hasAlamat ? '<div class="redup" style="font-size:12px;margin-bottom:8px;max-width:240px;white-space:pre-line">' + esc(o.alamat) + '</div>' : '') +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            (waClean ? '<a class="btn-mini" href="https://wa.me/' + esc(waClean) + '" target="_blank" rel="noopener">Chat WA</a>' : '') +
            (hasAlamat ? '<button type="button" class="btn-mini btn-copy-alamat">Salin Alamat</button>' : '') +
          '</div>' +
        '</td>' +
        '<td><div style="white-space:pre-line;line-height:1.45">' + esc(o.detail_pesanan) + '</div>' +
          (o.catatan && o.catatan !== '-' ? '<div class="redup" style="font-size:12px;margin-top:6px">Catatan: ' + esc(o.catatan) + '</div>' : '') +
          (o.resi ? '<div class="mono" style="font-size:12px;margin-top:6px">Resi: <strong>' + esc(o.resi) + '</strong></div>' : '') +
          (o.status_wa ? '<div class="redup" style="font-size:11.5px;margin-top:4px">WA: ' + esc(o.status_wa) + '</div>' : '') +
          (buktiUrl ? '<div style="margin-top:8px"><a class="btn-mini" href="' + esc(buktiUrl) + '" target="_blank" rel="noopener">Lihat Bukti Transfer</a></div>' : '') +
        '</td>' +
        '<td class="mono" style="font-weight:600;white-space:nowrap">' + rupiah(o.total_harga) + '</td>' +
        '<td><div class="order-aksi">' +
          '<select class="order-status-select" aria-label="Status ' + esc(o.invoice) + '">' + options + '</select>' +
          '<input type="text" class="order-resi-input" placeholder="No. Resi / Kurir (opsional)" value="' + esc(o.resi || '') + '"' + (showResi ? '' : ' hidden') + '>' +
          '<div class="order-aksi-baris">' +
            '<span class="redup" style="font-size:11.5px">WA otomatis</span>' +
            '<button type="button" class="btn-mini utama btn-save-order">Simpan</button>' +
          '</div>' +
          '<div class="order-aksi-baris" style="padding-top:4px;border-top:1px solid var(--garis)">' +
            '<a class="btn-mini" href="invoice.html?inv=' + encodeURIComponent(o.invoice) + '" target="_blank" rel="noopener">Print Invoice</a>' +
            '<button type="button" class="btn-mini bahaya btn-hapus-order">Hapus</button>' +
          '</div>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  // ---------- Tab 2: Produk ----------
  function renderProducts() {
    var list = filterProducts(state.products, $('#cariProdukAdmin').value, $('#filterStatusProduk').value);
    var body = $('#tabelProdukBody');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:36px;color:var(--redup)">Belum ada produk yang sesuai filter.</td></tr>';
      return;
    }

    body.innerHTML = list.map(function (p) {
      var firstImg = String(p.gambar || '').split('|')[0].trim();
      var thumbHtml = firstImg
        ? '<img class="admin-thumb" src="' + esc(firstImg) + '" alt="' + esc(p.nama) + '">'
        : '<div class="admin-thumb" style="display:grid;place-items:center;font-size:11px;color:var(--redup)">—</div>';
      var isAktif = p.status === 'Aktif';
      return '<tr data-id="' + esc(p.id) + '">' +
        '<td>' + thumbHtml + '</td>' +
        '<td><div class="mono redup" style="font-size:11.5px">' + esc(p.id) + '</div><div style="font-weight:500;margin-top:2px">' + esc(p.nama) + '</div>' +
          (p.deskripsi ? '<div class="redup" style="font-size:12px;margin-top:4px;max-width:320px">' + esc(p.deskripsi) + '</div>' : '') +
        '</td>' +
        '<td>' + esc(p.kategori || 'Lainnya') + '</td>' +
        '<td class="mono" style="white-space:nowrap">' + rupiah(p.harga) + (p.satuan ? ' <span class="redup">/ ' + esc(p.satuan) + '</span>' : '') + '<div class="redup" style="font-size:11.5px;margin-top:3px">Stok: ' + esc(p.stok != null ? p.stok : 99) + '</div></td>' +
        '<td><button type="button" class="badge-status ' + (isAktif ? 'aktif' : 'nonaktif') + ' btn-toggle-produk" title="Klik untuk ubah status">' + esc(p.status) + '</button></td>' +
        '<td><div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn-mini btn-edit-produk">Edit</button>' +
          '<button type="button" class="btn-mini bahaya btn-hapus-produk">Hapus</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function updateProductImagePreview(urlVal) {
    var box = $('#produkPreviewImg');
    var first = String(urlVal || '').split('|')[0].trim();
    if (!first) {
      box.innerHTML = 'Pratinjau gambar akan tampil di sini';
      return;
    }
    box.innerHTML = '<img src="' + esc(first) + '" alt="Pratinjau produk">';
    var img = box.querySelector('img');
    img.onerror = function () {
      box.innerHTML = 'URL gambar gagal dimuat — periksa kembali link gambar';
    };
  }

  function openProductModal(product) {
    var p = product || {};
    var isEdit = !!(product && product.id);
    $('#produkModalTitle').textContent = isEdit ? 'Edit Produk' : 'Tambah Produk Baru';
    $('#produkOrigId').value = isEdit ? p.id : '';
    $('#produkIdInput').value = p.id || '';
    $('#produkStatusInput').value = p.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
    $('#produkNamaInput').value = p.nama || '';
    $('#produkKategoriInput').value = p.kategori || '';
    $('#produkSatuanInput').value = p.satuan || '';
    $('#produkHargaInput').value = p.harga != null ? p.harga : '';
    if ($('#produkStokInput')) $('#produkStokInput').value = p.stok != null ? p.stok : 99;
    $('#produkDeskripsiInput').value = p.deskripsi || '';
    $('#produkGambarInput').value = p.gambar || '';
    updateProductImagePreview(p.gambar || '');
    var modal = $('#produkModal');
    if (!modal.open) modal.showModal();
  }

  // ---------- Tab 3: Pengaturan & Design Editor ----------
  function populateSettingsForm() {
    var s = state.settings || {};
    var f = $('#settingsForm');
    if (!f) return;

    var fields = ['nama_toko', 'slogan', 'alamat_toko', 'link_toko', 'wa_admin', 'fonnte_token', 'admin_pin', 'info_pembayaran', 'template_konfirmasi', 'hero_judul', 'hero_deskripsi'];
    fields.forEach(function (k) {
      if (f.elements[k]) {
        var fallback = k === 'link_toko' ? 'https://katalog-toko-indol.vercel.app/' : (k === 'alamat_toko' ? 'Jl. Kemang Raya No. 42, Jakarta Selatan' : (DEFAULT_DESIGN[k] || ''));
        f.elements[k].value = s[k] != null ? s[k] : fallback;
      }
    });

    setColorPair('Utama', s.tema_utama || DEFAULT_DESIGN.tema_utama);
    setColorPair('Latar', s.tema_latar || DEFAULT_DESIGN.tema_latar);
    setColorPair('Panel', s.tema_panel || DEFAULT_DESIGN.tema_panel);
    setColorPair('Teks', s.tema_teks || DEFAULT_DESIGN.tema_teks);

    $('#selectMode').value = s.tema_mode || DEFAULT_DESIGN.tema_mode;
    $('#selectRadius').value = s.tema_radius || DEFAULT_DESIGN.tema_radius;
    $('#selectFont').value = s.tema_font || DEFAULT_DESIGN.tema_font;
    updateDesignPreview();
  }

  function setColorPair(suffix, hexVal) {
    var norm = normalizeHex(hexVal, '#111111');
    var picker = $('#picker' + suffix);
    var hexInput = $('#hex' + suffix);
    if (picker) picker.value = norm;
    if (hexInput) hexInput.value = norm;
  }

  function updateDesignPreview() {
    var box = $('#designPreviewBox');
    if (!box) return;
    var f = $('#settingsForm');
    var utama = normalizeHex($('#hexUtama').value, DEFAULT_DESIGN.tema_utama);
    var latar = normalizeHex($('#hexLatar').value, DEFAULT_DESIGN.tema_latar);
    var panel = normalizeHex($('#hexPanel').value, DEFAULT_DESIGN.tema_panel);
    var teks = normalizeHex($('#hexTeks').value, DEFAULT_DESIGN.tema_teks);
    var radius = $('#selectRadius').value || '3px';
    var fontName = $('#selectFont').value || 'Inter';
    var fontStack = fontName === 'Serif Editorial' ? '"Newsreader", Georgia, serif' : '"' + fontName + '", system-ui, sans-serif';

    box.style.setProperty('--pv-utama', utama);
    box.style.setProperty('--pv-utama-teks', contrastTextColor(utama));
    box.style.setProperty('--pv-latar', latar);
    box.style.setProperty('--pv-panel', panel);
    box.style.setProperty('--pv-teks', teks);
    box.style.setProperty('--pv-radius', radius);
    box.style.setProperty('--pv-font', fontStack);

    $('#pvStoreName').textContent = (f.elements.nama_toko && f.elements.nama_toko.value.trim()) || 'Rupa Lokal';
    $('#pvHeroJudul').textContent = $('#inputHeroJudul').value.trim() || DEFAULT_DESIGN.hero_judul;
    $('#pvHeroDesc').textContent = $('#inputHeroDeskripsi').value.trim() || DEFAULT_DESIGN.hero_deskripsi;
  }

  // ---------- Event Listeners ----------
  function bindEvents() {
    $('#tahunAdmin').textContent = new Date().getFullYear();

    $('#btnTemaAdmin').onclick = function () {
      var gelap = document.documentElement.getAttribute('data-mode') !== 'gelap';
      document.documentElement.setAttribute('data-mode', gelap ? 'gelap' : 'terang');
      try { localStorage.setItem('katalog-tema', gelap ? 'gelap' : 'terang'); } catch (ignore) {}
    };

    $('#loginForm').onsubmit = function (e) {
      e.preventDefault();
      var pin = $('#pinInput').value.trim();
      if (!pin) return toast('Masukkan PIN admin');
      loginWithPin(pin);
    };

    $('#btnRefreshAdmin').onclick = refreshDashboard;
    $('#btnLogout').onclick = function () {
      state.pin = '';
      try { sessionStorage.removeItem('katalog-admin-pin'); } catch (ignore) {}
      $('#pinInput').value = '';
      showLogin(!getGasUrl());
      toast('Anda telah keluar');
    };

    // Tabs
    $('#adminTabs').onclick = function (e) {
      var btn = e.target.closest('.admin-tab');
      if (!btn) return;
      var target = btn.dataset.tab;
      $$('.admin-tab').forEach(function (t) {
        var on = t === btn;
        t.classList.toggle('aktif', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      $('#tabPesanan').hidden = target !== 'pesanan';
      $('#tabProduk').hidden = target !== 'produk';
      $('#tabPengaturan').hidden = target !== 'pengaturan';
    };

    // Tab 1: Orders events
    $('#cariPesanan').oninput = renderOrders;
    $('#filterStatusPesanan').onchange = renderOrders;
    $('#tabelPesananBody').onchange = function (e) {
      var sel = e.target.closest('.order-status-select');
      if (!sel) return;
      var tr = sel.closest('tr');
      var resiInput = tr.querySelector('.order-resi-input');
      if (resiInput) {
        resiInput.hidden = sel.value !== 'Dikirim' && !resiInput.value.trim();
      }
    };
    $('#tabelPesananBody').onclick = function (e) {
      var tr = e.target.closest('tr');
      if (!tr) return;
      var invoice = tr.dataset.invoice;
      var orderObj = state.orders.find(function (o) { return o.invoice === invoice; });

      var btnCopyAlamat = e.target.closest('.btn-copy-alamat');
      if (btnCopyAlamat && orderObj) {
        var teksAlamat = [orderObj.nama_pelanggan, orderObj.no_wa, orderObj.alamat].filter(Boolean).join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(teksAlamat).then(function () { toast('Alamat pengiriman disalin'); }).catch(function () {});
        } else {
          toast(teksAlamat);
        }
        return;
      }

      var btnHapusOrder = e.target.closest('.btn-hapus-order');
      if (btnHapusOrder) {
        if (!root.confirm('Hapus pesanan "' + invoice + '" dari Google Sheets?')) return;
        btnHapusOrder.disabled = true;
        callGAS({ action: 'delete_order', pin: state.pin, invoice: invoice })
          .then(function (res) {
            state.orders = res.orders || state.orders.filter(function (o) { return o.invoice !== invoice; });
            renderStats();
            renderOrders();
            toast('Pesanan ' + invoice + ' dihapus');
          })
          .catch(function (err) {
            toast(err && err.message ? err.message : 'Gagal menghapus pesanan');
            btnHapusOrder.disabled = false;
          });
        return;
      }

      var btn = e.target.closest('.btn-save-order');
      if (!btn) return;
      var newStatus = tr.querySelector('.order-status-select').value;
      var resiInput = tr.querySelector('.order-resi-input');
      var resiVal = resiInput ? resiInput.value.trim() : '';
      var orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = '...';

      callGAS({
        action: 'update_order_status',
        pin: state.pin,
        invoice: invoice,
        status_order: newStatus,
        resi: resiVal,
        notify_wa: true
      })
        .then(function (res) {
          if (orderObj) {
            var prevStatus = orderObj.status_order;
            orderObj.status_order = newStatus;
            orderObj.resi = resiVal;
            if (res.wa_status) orderObj.status_wa = 'Update Status: ' + res.wa_status + (res.pdf_url ? ' (+PDF)' : '');
            if ((prevStatus !== 'Dibatalkan' && newStatus === 'Dibatalkan') || (prevStatus === 'Dibatalkan' && newStatus !== 'Dibatalkan')) {
              refreshDashboard();
              toast('Status ' + invoice + ' diperbarui, stok & WA diproses');
              return;
            }
          }
          renderStats();
          renderOrders();
          toast('Status ' + invoice + ' diperbarui (' + (res.wa_status || 'WA diproses') + ')');
        })
        .catch(function (err) {
          toast(err && err.message ? err.message : 'Gagal memperbarui status');
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = orig;
        });
    };

    // Tab 2: Products events
    $('#cariProdukAdmin').oninput = renderProducts;
    $('#filterStatusProduk').onchange = renderProducts;
    $('#btnTambahProduk').onclick = function () { openProductModal(null); };
    $('#tutupProdukModal').onclick = $('#btnBatalProduk').onclick = function () { $('#produkModal').close(); };
    $('#produkModal').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $('#produkGambarInput').oninput = function () { updateProductImagePreview(this.value); };

    $('#tabelProdukBody').onclick = function (e) {
      var tr = e.target.closest('tr');
      if (!tr) return;
      var id = tr.dataset.id;
      var product = state.products.find(function (p) { return p.id === id; });
      if (!product) return;

      if (e.target.closest('.btn-edit-produk')) {
        openProductModal(product);
        return;
      }

      if (e.target.closest('.btn-toggle-produk')) {
        var btnToggle = e.target.closest('.btn-toggle-produk');
        var nextStatus = product.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
        btnToggle.disabled = true;
        callGAS({
          action: 'save_product',
          pin: state.pin,
          original_id: product.id,
          product: {
            id: product.id,
            nama: product.nama,
            kategori: product.kategori,
            harga: product.harga,
            satuan: product.satuan,
            deskripsi: product.deskripsi,
            gambar: product.gambar,
            status: nextStatus,
            stok: product.stok
          }
        })
          .then(function (res) {
            if (res.products) state.products = res.products;
            else product.status = nextStatus;
            renderStats();
            renderProducts();
            toast('Status produk diubah menjadi ' + nextStatus);
          })
          .catch(function (err) {
            toast(err && err.message ? err.message : 'Gagal mengubah status produk');
          })
          .then(function () {
            btnToggle.disabled = false;
          });
        return;
      }

      if (e.target.closest('.btn-hapus-produk')) {
        if (!root.confirm('Hapus produk "' + product.nama + '" dari Google Sheets?')) return;
        var btnDel = e.target.closest('.btn-hapus-produk');
        btnDel.disabled = true;
        callGAS({ action: 'delete_product', pin: state.pin, id: product.id })
          .then(function (res) {
            if (res.products) state.products = res.products;
            else state.products = state.products.filter(function (x) { return x.id !== product.id; });
            renderStats();
            renderProducts();
            toast('Produk "' + product.nama + '" dihapus');
          })
          .catch(function (err) {
            toast(err && err.message ? err.message : 'Gagal menghapus produk');
            btnDel.disabled = false;
          });
      }
    };

    $('#produkForm').onsubmit = function (e) {
      e.preventDefault();
      var btn = $('#btnSimpanProduk');
      var orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var payload = {
        action: 'save_product',
        pin: state.pin,
        original_id: $('#produkOrigId').value.trim(),
        product: {
          id: $('#produkIdInput').value.trim(),
          nama: $('#produkNamaInput').value.trim(),
          kategori: $('#produkKategoriInput').value.trim() || 'Lainnya',
          harga: Number($('#produkHargaInput').value) || 0,
          stok: $('#produkStokInput') && $('#produkStokInput').value !== '' ? Number($('#produkStokInput').value) : 99,
          satuan: $('#produkSatuanInput').value.trim(),
          deskripsi: $('#produkDeskripsiInput').value.trim(),
          gambar: $('#produkGambarInput').value.trim(),
          status: $('#produkStatusInput').value
        }
      };

      callGAS(payload)
        .then(function (res) {
          if (res.products) state.products = res.products;
          renderStats();
          renderProducts();
          $('#produkModal').close();
          toast('Produk berhasil disimpan');
        })
        .catch(function (err) {
          toast(err && err.message ? err.message : 'Gagal menyimpan produk');
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = orig;
        });
    };

    // Tab 3: Settings & Design Editor events
    if ($('#btnSalinLinkToko')) {
      $('#btnSalinLinkToko').onclick = function () {
        var val = ($('#inputLinkToko') && $('#inputLinkToko').value.trim()) || '';
        if (!val) return toast('Link toko masih kosong');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).then(function () { toast('Link toko disalin'); }).catch(function () { toast(val); });
        } else {
          toast(val);
        }
      };
    }

    if ($('#btnSimpanLinkToko')) {
      $('#btnSimpanLinkToko').onclick = function () {
        var btnLink = $('#btnSimpanLinkToko');
        var val = ($('#inputLinkToko') && $('#inputLinkToko').value.trim()) || '';
        if (!val) return toast('Masukkan link katalog toko dulu');
        var orig = btnLink.textContent;
        btnLink.disabled = true;
        btnLink.textContent = '...';
        callGAS({
          action: 'save_settings',
          pin: state.pin,
          settings: { link_toko: val }
        })
          .then(function (res) {
            state.settings = res.settings || Object.assign({}, state.settings, { link_toko: val });
            toast('Link toko disimpan ke Google Sheets');
          })
          .catch(function (err) {
            toast(err && err.message ? err.message : 'Gagal menyimpan link toko');
          })
          .then(function () {
            btnLink.disabled = false;
            btnLink.textContent = orig;
          });
      };
    }

    $$('[data-toggle-secret]').forEach(function (btn) {
      btn.onclick = function () {
        var inp = $('#' + btn.dataset.toggleSecret);
        if (!inp) return;
        var isPass = inp.type === 'password';
        inp.type = isPass ? 'text' : 'password';
        btn.textContent = isPass ? 'Sembunyi' : 'Lihat';
      };
    });

    ['Utama', 'Latar', 'Panel', 'Teks'].forEach(function (suffix) {
      var picker = $('#picker' + suffix);
      var hex = $('#hex' + suffix);
      if (picker && hex) {
        picker.oninput = function () {
          hex.value = picker.value;
          updateDesignPreview();
        };
        hex.oninput = function () {
          if (/^#[0-9a-fA-F]{6}$/.test(hex.value.trim())) {
            picker.value = hex.value.trim();
          }
          updateDesignPreview();
        };
      }
    });

    ['selectMode', 'selectRadius', 'selectFont', 'inputHeroJudul', 'inputHeroDeskripsi'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.oninput = el.onchange = updateDesignPreview;
    });
    if ($('#settingsForm').elements.nama_toko) {
      $('#settingsForm').elements.nama_toko.oninput = updateDesignPreview;
    }

    $('#btnResetDesign').onclick = function () {
      setColorPair('Utama', DEFAULT_DESIGN.tema_utama);
      setColorPair('Latar', DEFAULT_DESIGN.tema_latar);
      setColorPair('Panel', DEFAULT_DESIGN.tema_panel);
      setColorPair('Teks', DEFAULT_DESIGN.tema_teks);
      $('#selectMode').value = DEFAULT_DESIGN.tema_mode;
      $('#selectRadius').value = DEFAULT_DESIGN.tema_radius;
      $('#selectFont').value = DEFAULT_DESIGN.tema_font;
      $('#inputHeroJudul').value = DEFAULT_DESIGN.hero_judul;
      $('#inputHeroDeskripsi').value = DEFAULT_DESIGN.hero_deskripsi;
      updateDesignPreview();
      toast('Desain direset ke default minimalis (klik Simpan Perubahan untuk menerapkan)');
    };

    $('#settingsForm').onsubmit = function (e) {
      e.preventDefault();
      var f = e.target;
      var btn = $('#btnSimpanSettings');
      var orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';

      var newSettings = {
        nama_toko: f.elements.nama_toko.value.trim(),
        slogan: f.elements.slogan.value.trim(),
        alamat_toko: f.elements.alamat_toko ? f.elements.alamat_toko.value.trim() : '',
        link_toko: f.elements.link_toko ? f.elements.link_toko.value.trim() : '',
        wa_admin: String(f.elements.wa_admin.value || '').replace(/\D/g, ''),
        fonnte_token: f.elements.fonnte_token.value.trim(),
        admin_pin: f.elements.admin_pin.value.trim() || state.pin,
        info_pembayaran: f.elements.info_pembayaran.value.trim(),
        template_konfirmasi: f.elements.template_konfirmasi.value.trim(),
        tema_utama: normalizeHex($('#hexUtama').value, DEFAULT_DESIGN.tema_utama),
        tema_latar: normalizeHex($('#hexLatar').value, DEFAULT_DESIGN.tema_latar),
        tema_panel: normalizeHex($('#hexPanel').value, DEFAULT_DESIGN.tema_panel),
        tema_teks: normalizeHex($('#hexTeks').value, DEFAULT_DESIGN.tema_teks),
        tema_mode: $('#selectMode').value,
        tema_radius: $('#selectRadius').value,
        tema_font: $('#selectFont').value,
        hero_judul: $('#inputHeroJudul').value.trim(),
        hero_deskripsi: $('#inputHeroDeskripsi').value.trim()
      };

      callGAS({
        action: 'save_settings',
        pin: state.pin,
        settings: newSettings
      })
        .then(function (res) {
          state.settings = res.settings || newSettings;
          if (newSettings.admin_pin && newSettings.admin_pin !== state.pin) {
            state.pin = newSettings.admin_pin;
            try { sessionStorage.setItem('katalog-admin-pin', state.pin); } catch (ignore) {}
          }
          renderAll();
          toast('Pengaturan & desain berhasil disimpan ke Google Sheets');
        })
        .catch(function (err) {
          toast(err && err.message ? err.message : 'Gagal menyimpan pengaturan');
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = orig;
        });
    };
  }

  function init() {
    bindEvents();
    var hasUrl = !!getGasUrl();
    var savedPin = '';
    try { savedPin = sessionStorage.getItem('katalog-admin-pin') || ''; } catch (ignore) {}
    if (hasUrl && savedPin) {
      loginWithPin(savedPin);
    } else {
      showLogin(!hasUrl);
    }
  }

  init();
})(typeof window !== 'undefined' ? window : this);
