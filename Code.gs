/**
 * ============================================================================
 * NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING
 * Backend Google Apps Script (Code.gs)
 * Zona Waktu : Asia/Makassar (WITA / UTC+8)
 * Integrasi  : Google Sheets "DAILY CHECK LIST" + AppSheet
 * ============================================================================
 * Fitur Utama:
 * 1. Web App LIVE (doGet) + API JSON & Write-back Tindak Lanjut Complain.
 * 2. Normalisasi Otomatis Jam (12.05.00 / 12.05 -> 12:05:00 valid Time Sheets)
 *    tanpa bug LMT 1899 sehingga AppSheet membaca tipe Time dengan akurat.
 * 3. Deteksi & Perbaikan Otomatis Tanggal Tertukar (MM/DD/YYYY <-> DD/MM/YYYY)
 *    serta tahun typo (mis. 0202 -> tahun berjalan) ke format seragam dd/mm/yyyy.
 * 4. Deduplikasi KETAT 1 ID Unik = 1 Data (case-insensitive & trim) di seluruh
 *    KPI, grafik, rekap fungsi, kinerja staf, dan tabel monitoring.
 * 5. Trigger AppSheet-Safe (LockService + skip sel rumus + idempoten).
 */

const CONFIG = {
  SPREADSHEET_ID: '1vXKVv3U5PhGMDSSQ1BKaEpH_0xX2wv2Xm1XqLIryGDU',
  TIMEZONE: 'Asia/Makassar',
  APP_TITLE: 'NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING',
  SHEETS: {
    INSPEKSI: 'INSPEKSI',
    COMPLAIN: 'COMPLAIN_TEMUAN',
    REKAP_SEMUA: 'REKAP SEMUA',
    UTILITY_MALL: 'UTILITY MALL',
    UTILITY_CHILLER: 'UTILITY CHILLER',
    PUTR: 'PUTR',
    GAS: 'GAS',
    HYDRANT: 'HYDRANT',
    AC_DC: 'REKAP AC DAILY CHECK',
    AC_PM: 'REKAP AC PM',
    ELEC_DC: 'REKAP ELECTRICAL DAILY CHECK',
    ELEC_PM: 'REKAP ELECTRICAL PM',
    PLUMB_ALL: 'REKAP PLUMBING & STP',
    PLUMB_DC: 'REKAP PLUMBING & STP DAILY CHECK',
    PLUMB_PM: 'REKAP PLUMBING & STP PM',
    GENSET_DC: 'REKAP GENSET DAILY CHECK',
    GENSET_PM: 'REKAP GENSET PM',
    GWT_DC: 'REKAP GWT',
    GWT_PM: 'REKAP GWT PM',
    LIFT: 'REKAP LIFT',
    LIFT_PM: 'REKAP LIFT PM',
    ESCALATOR: 'REKAP ESCALATOR',
    ESCALATOR_PM: 'REKAP ESCALATOR PM',
    DETAIL: 'inspeksi detail'
  },
  // Sheet yang menjadi target normalisasi jam & tanggal (sel rumus selalu dilewati otomatis)
  NORMALIZE_TARGETS: [
    'INSPEKSI',
    'COMPLAIN_TEMUAN',
    'PUTR',
    'GAS',
    'HYDRANT',
    'UTILITY MALL',
    'UTILITY CHILLER',
    'REKAP SEMUA',
    'REKAP AC DAILY CHECK',
    'REKAP AC PM',
    'REKAP ELECTRICAL DAILY CHECK',
    'REKAP ELECTRICAL PM',
    'REKAP PLUMBING & STP',
    'REKAP PLUMBING & STP DAILY CHECK',
    'REKAP PLUMBING & STP PM',
    'REKAP GENSET DAILY CHECK',
    'REKAP GENSET PM',
    'REKAP GWT',
    'REKAP GWT PM',
    'REKAP LIFT',
    'REKAP LIFT PM',
    'REKAP ESCALATOR',
    'REKAP ESCALATOR PM'
  ],
  // Sheet input utama dari AppSheet untuk pemindaian cepat pada trigger onChange
  FAST_SYNC_SHEETS: [
    'INSPEKSI',
    'COMPLAIN_TEMUAN',
    'PUTR',
    'GAS',
    'HYDRANT',
    'UTILITY MALL',
    'UTILITY CHILLER',
    'REKAP SEMUA'
  ]
};

// ============================================================================
// 1. WEB APP ENTRYPOINT & CUSTOM MENU
// ============================================================================

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const api = e && e.parameter ? e.parameter.api : '';
  if (api === 'ping') {
    return jsonResponse_({
      ok: true,
      app: CONFIG.APP_TITLE,
      spreadsheetId: CONFIG.SPREADSHEET_ID,
      timezone: CONFIG.TIMEZONE,
      timestamp: getTodayWitaParts_().timestamp
    });
  }
  if (api === 'data') {
    return jsonResponse_(getDashboardData());
  }

  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.APP_TITLE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/**
 * Endpoint POST untuk write-back langsung dari Dashboard Web Cepat (Node.js / External Web)
 * Mendukung action: 'ping', 'updateComplain', 'normalizeAll', 'setupTriggers'.
 */
function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);
    const action = String(body.action || '').trim();

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        app: CONFIG.APP_TITLE,
        spreadsheetId: CONFIG.SPREADSHEET_ID,
        timezone: CONFIG.TIMEZONE,
        timestamp: getTodayWitaParts_().timestamp
      });
    }

    if (action === 'updateComplain') {
      const res = updateComplainStatus(body.payload || body);
      return jsonResponse_(res);
    }

    if (action === 'normalizeAll') {
      const res = normalizeAllSheetsManual();
      return jsonResponse_(res);
    }

    if (action === 'setupTriggers') {
      setupTriggers();
      return jsonResponse_({ ok: true, message: 'Trigger otomatis AppSheet-Safe berhasil dipasang.' });
    }

    return jsonResponse_({ ok: false, error: 'Action tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('NIPAH Engineering')
      .addItem('Normalisasi Jam & Tanggal (Semua Sheet)', 'normalizeAllSheetsManual')
      .addItem('Pasang Trigger Otomatis (AppSheet-Safe)', 'setupTriggers')
      .addItem('Hapus Semua Trigger Normalisasi', 'removeTriggers')
      .addToUi();
  } catch (err) {
    Logger.log('onOpen skipped (non-UI context): ' + err.message);
  }
}

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

// ============================================================================
// 2. TRIGGER MANAGEMENT (APPSHEET-SAFE)
// ============================================================================

/**
 * Jalankan fungsi ini SEKALI dari editor Apps Script atau menu "NIPAH Engineering"
 * untuk memasang trigger onChange (menangkap sync AppSheet) & safety sweep 5 menit.
 */
function setupTriggers() {
  removeTriggers();
  const ss = getSpreadsheet_();

  // 1) Installable onChange: terpanggil setiap AppSheet menambah/mengubah baris
  ScriptApp.newTrigger('onSheetChange')
    .forSpreadsheet(ss)
    .onChange()
    .create();

  // 2) Time-driven safety sweep setiap 5 menit (ringan, hanya 50 baris terakhir sheet utama)
  ScriptApp.newTrigger('scheduledNormalizeRecent')
    .timeBased()
    .everyMinutes(5)
    .create();

  try {
    SpreadsheetApp.getUi().alert(
      'Trigger Berhasil Dipasang',
      'Trigger onChange (AppSheet-Safe) dan sinkronisasi berkala 5 menit telah aktif untuk zona waktu Asia/Makassar (WITA).',
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  } catch (e) {
    Logger.log('Trigger berhasil dipasang.');
  }
}

function removeTriggers() {
  const managed = {
    onSheetChange: true,
    scheduledNormalizeRecent: true,
    scheduledNormalizeAll: true
  };
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (managed[triggers[i].getHandlerFunction()]) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

/**
 * Simple trigger untuk edit manual langsung di Google Sheets (sangat ringan).
 */
function onEdit(e) {
  if (!e || !e.range) return;
  try {
    const sheet = e.range.getSheet();
    const name = sheet.getName();
    if (CONFIG.NORMALIZE_TARGETS.indexOf(name) === -1) return;

    const startRow = e.range.getRow();
    const numRows = e.range.getNumRows();
    if (startRow === 1 && numRows === 1) return; // header saja

    const lock = LockService.getDocumentLock();
    if (!lock.tryLock(3000)) return;
    try {
      normalizeSheetRange_(sheet, Math.max(2, startRow), Math.min(sheet.getLastRow(), startRow + numRows - 1));
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('onEdit normalize error: ' + err.message);
  }
}

/**
 * Installable trigger untuk menangkap perubahan dari AppSheet / Import / API.
 */
function onSheetChange(e) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(4000)) return; // Hindari bentrok saat AppSheet sync paralel
  try {
    const ss = getSpreadsheet_();
    // Pindai 40 baris terakhir pada sheet input utama agar cepat & tidak timeout
    for (let i = 0; i < CONFIG.FAST_SYNC_SHEETS.length; i++) {
      const sh = ss.getSheetByName(CONFIG.FAST_SYNC_SHEETS[i]);
      if (sh && sh.getLastRow() >= 2) {
        const lastRow = sh.getLastRow();
        const fromRow = Math.max(2, lastRow - 40);
        normalizeSheetRange_(sh, fromRow, lastRow);
      }
    }
    clearDashboardCache_();
  } catch (err) {
    Logger.log('onSheetChange error: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

function scheduledNormalizeRecent() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(4000)) return;
  try {
    const ss = getSpreadsheet_();
    for (let i = 0; i < CONFIG.FAST_SYNC_SHEETS.length; i++) {
      const sh = ss.getSheetByName(CONFIG.FAST_SYNC_SHEETS[i]);
      if (sh && sh.getLastRow() >= 2) {
        const lastRow = sh.getLastRow();
        const fromRow = Math.max(2, lastRow - 60);
        normalizeSheetRange_(sh, fromRow, lastRow);
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pembersihan penuh seluruh baris di semua sheet target (jalankan sekali saat migrasi awal).
 */
function normalizeAllSheetsManual() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Spreadsheet sedang diproses proses lain. Coba lagi sebentar.');
  }
  let totalTimeFixed = 0;
  let totalDateFixed = 0;
  try {
    const ss = getSpreadsheet_();
    for (let i = 0; i < CONFIG.NORMALIZE_TARGETS.length; i++) {
      const sh = ss.getSheetByName(CONFIG.NORMALIZE_TARGETS[i]);
      if (!sh || sh.getLastRow() < 2) continue;
      const res = normalizeSheetRange_(sh, 2, sh.getLastRow());
      totalTimeFixed += res.timeFixed;
      totalDateFixed += res.dateFixed;
    }
  } finally {
    lock.releaseLock();
  }

  const msg = 'Normalisasi selesai. Jam diperbaiki: ' + totalTimeFixed + ' sel, Tanggal diperbaiki: ' + totalDateFixed + ' sel.';
  clearDashboardCache_();
  try {
    SpreadsheetApp.getUi().alert('Normalisasi Selesai', msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    Logger.log(msg);
  }
  return { ok: true, timeFixed: totalTimeFixed, dateFixed: totalDateFixed, message: msg };
}

// ============================================================================
// 3. ENGINE NORMALISASI JAM (12.05.00 -> 12:05:00) & TANGGAL TERTUKAR
// ============================================================================

function isDateHeader_(headerText) {
  const h = String(headerText || '').trim().toLowerCase();
  return h === 'tanggal' || h === 'tgl' || h === 'date' || h.indexOf('tanggal') === 0;
}

function isTimeHeader_(headerText) {
  const h = String(headerText || '').trim().toLowerCase();
  return h === 'jam' || h === 'waktu' || h === 'time' ||
         h.indexOf('jam ') === 0 || h.indexOf('jam_') === 0 ||
         h === 'jam mulai' || h === 'jam selesai';
}

function getTodayWitaParts_() {
  const now = new Date();
  return {
    year: parseInt(Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy'), 10),
    month: parseInt(Utilities.formatDate(now, CONFIG.TIMEZONE, 'MM'), 10),
    day: parseInt(Utilities.formatDate(now, CONFIG.TIMEZONE, 'dd'), 10),
    iso: Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    display: Utilities.formatDate(now, CONFIG.TIMEZONE, 'dd/MM/yyyy'),
    timestamp: Utilities.formatDate(now, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss')
  };
}

/**
 * Mengurai berbagai format jam termasuk titik ("12.05.00", "12.05", "9.30")
 * menjadi string waktu valid "HH:mm:ss" untuk Google Sheets & AppSheet.
 */
function parseTimeToHHMMSS_(rawVal, displayVal) {
  if (rawVal === '' || rawVal === null || rawVal === undefined) return null;

  // 1) Jika sudah objek Date valid dari Google Sheets
  if (Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime())) {
    const disp = String(displayVal || '').trim();
    // Jika tampilan mengandung titik (mis. "10.01.00") tetap kita standarkan ke "HH:mm:ss"
    const mDisp = disp.match(/^(\d{1,2})[.:,](\d{1,2})(?:[.:,](\d{1,2}))?$/);
    if (mDisp) {
      const hh = parseInt(mDisp[1], 10);
      const mm = parseInt(mDisp[2], 10);
      const ss = mDisp[3] !== undefined ? parseInt(mDisp[3], 10) : 0;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return pad2_(hh) + ':' + pad2_(mm) + ':' + pad2_(ss);
      }
    }
    // Deteksi kasus nyata Sheets: user ketik "10.01.00" -> Sheets salah parse jadi Date 10 Jan 2000 00:00:00!
    const dtYear = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'yyyy'), 10);
    const dtTime = Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'HH:mm:ss');
    if (dtYear >= 2000 && dtYear <= 2059 && dtTime === '00:00:00') {
      const recHH = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'dd'), 10);
      const recMM = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'MM'), 10);
      const recSS = dtYear % 100;
      if (recHH >= 0 && recHH <= 23 && recMM >= 0 && recMM <= 59 && recSS >= 0 && recSS <= 59) {
        return pad2_(recHH) + ':' + pad2_(recMM) + ':' + pad2_(recSS);
      }
    }
    return dtTime;
  }

  // 2) Jika berupa angka desimal (misal user ketik 12.05 atau serial pecahan hari Sheets 0..1)
  if (typeof rawVal === 'number' && !isNaN(rawVal)) {
    const disp = String(displayVal || '').trim();
    const mNumDisp = disp.match(/^(\d{1,2})[.,](\d{1,2})(?:[.,](\d{1,2}))?$/);
    if (mNumDisp && rawVal >= 1) {
      const hh = parseInt(mNumDisp[1], 10);
      const mm = parseInt(mNumDisp[2], 10);
      const ss = mNumDisp[3] !== undefined ? parseInt(mNumDisp[3], 10) : 0;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return pad2_(hh) + ':' + pad2_(mm) + ':' + pad2_(ss);
      }
    }
    // Pecahan hari Sheets (0 <= rawVal < 1)
    if (rawVal >= 0 && rawVal < 1) {
      const totalSec = Math.round(rawVal * 86400) % 86400;
      const hh = Math.floor(totalSec / 3600);
      const mm = Math.floor((totalSec % 3600) / 60);
      const ss = totalSec % 60;
      return pad2_(hh) + ':' + pad2_(mm) + ':' + pad2_(ss);
    }
    return null;
  }

  // 3) Jika string (contoh: "12.05.00", "12.05", "10.01.00", "14:30", "08,15,00", "9.5 PM")
  const str = String(displayVal || rawVal || '').trim();
  if (!str || str === '#ERROR!' || str === '-') return null;

  // Kasus stringified Date dari rumus/salinan Sheets (mis. "Mon Jan 10 2000 00:00:00 GMT+0800")
  const mJsDate = str.match(/^[A-Za-z]{3}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(20\d{2})\s+00:00:00/i);
  if (mJsDate) {
    const monMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const recHH = parseInt(mJsDate[2], 10);
    const recMM = monMap[mJsDate[1].toLowerCase()];
    const recSS = parseInt(mJsDate[3], 10) % 100;
    if (recHH >= 0 && recHH <= 23 && recMM >= 0 && recMM <= 59 && recSS >= 0 && recSS <= 59) {
      return pad2_(recHH) + ':' + pad2_(recMM) + ':' + pad2_(recSS);
    }
  }

  const m = str.match(/^(\d{1,2})\s*[:.,]\s*(\d{1,2})(?:\s*[:.,]\s*(\d{1,2}))?\s*(AM|PM)?$/i);
  if (!m) return null;

  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ss = m[3] !== undefined ? parseInt(m[3], 10) : 0;
  const ampm = m[4] ? m[4].toUpperCase() : '';

  if (ampm === 'PM' && hh < 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;

  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return pad2_(hh) + ':' + pad2_(mm) + ':' + pad2_(ss);
}

/**
 * Validasi komponen kalender & buat UTC-safe day index untuk selisih hari.
 */
function isValidYMD_(y, m, d) {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return dt.getFullYear() === y && (dt.getMonth() + 1) === m && dt.getDate() === d;
}

function dayStamp_(y, m, d) {
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Parse & deteksi tanggal tertukar (MM/DD/YYYY <-> DD/MM/YYYY) serta perbaikan tahun typo (0202 -> 2026).
 * Mengembalikan { year, month, day, iso, display, changed } atau null.
 */
function parseAndFixDate_(rawVal, displayVal, refDayStamp, todayParts) {
  if (rawVal === '' || rawVal === null || rawVal === undefined) return null;

  const todayStamp = dayStamp_(todayParts.year, todayParts.month, todayParts.day);
  const anchorStamp = refDayStamp || todayStamp;

  let y = 0, m = 0, d = 0;
  let wasString = false;
  let hadYearTypo = false;

  if (Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime())) {
    y = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'yyyy'), 10);
    m = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'MM'), 10);
    d = parseInt(Utilities.formatDate(rawVal, CONFIG.TIMEZONE, 'dd'), 10);
    if (y < 2000) {
      y = todayParts.year;
      hadYearTypo = true;
    }
  } else {
    wasString = true;
    const str = String(displayVal || rawVal || '').trim();
    if (!str || str === '#ERROR!' || str === '-') return null;

    // Format ISO: yyyy-mm-dd atau yyyy/mm/dd
    let isoM = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (isoM) {
      y = parseInt(isoM[1], 10);
      m = parseInt(isoM[2], 10);
      d = parseInt(isoM[3], 10);
      if (y < 2000) { y = todayParts.year; hadYearTypo = true; }
    } else {
      // Format dd/mm/yyyy atau mm/dd/yyyy (mendukung pemisah / - .)
      let slashM = str.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
      if (!slashM) return null;
      const p1 = parseInt(slashM[1], 10);
      const p2 = parseInt(slashM[2], 10);
      let py = parseInt(slashM[3], 10);

      if (py < 100) {
        py = 2000 + py;
        hadYearTypo = true;
      } else if (py < 2000) {
        // Contoh nyata di sheet: "09/10/0202" atau "12/09/0202" -> perbaiki ke tahun berjalan
        py = todayParts.year;
        hadYearTypo = true;
      }
      y = py;

      // Jika salah satu > 12, langsung jelas posisinya
      if (p1 > 12 && p2 <= 12) {
        d = p1; m = p2;
      } else if (p2 > 12 && p1 <= 12) {
        // Jelas MM/DD/YYYY (mis. 12/25/2026) -> balik ke DD/MM/YYYY
        d = p2; m = p1;
      } else {
        // Default asumsi DD/MM/YYYY; deteksi swap dilakukan di langkah bawah
        d = p1; m = p2;
      }
    }
  }

  if (!isValidYMD_(y, m, d)) {
    // Coba tukar jika awalnya invalid
    if (isValidYMD_(y, d, m)) {
      const tmp = d; d = m; m = tmp;
    } else {
      return null;
    }
  }

  let swapped = false;
  // Deteksi Bulan <-> Tanggal tertukar saat keduanya <= 12 dan berbeda
  if (d >= 1 && d <= 12 && m >= 1 && m <= 12 && d !== m && isValidYMD_(y, d, m)) {
    const currStamp = dayStamp_(y, m, d);
    const swapStamp = dayStamp_(y, d, m);

    const currFutureDays = currStamp - todayStamp;
    const swapFutureDays = swapStamp - todayStamp;
    const distCurrAnchor = Math.abs(currStamp - anchorStamp);
    const distSwapAnchor = Math.abs(swapStamp - anchorStamp);
    const distCurrToday = Math.abs(currStamp - todayStamp);
    const distSwapToday = Math.abs(swapStamp - todayStamp);

    // Aturan 1: Tanggal terbaca di masa depan (> 2 hari ke depan), sedangkan versi tukar <= hari ini + 1
    if (currFutureDays > 2 && swapFutureDays <= 1 && distSwapToday < distCurrToday) {
      const tmp = d; d = m; m = tmp;
      swapped = true;
    }
    // Aturan 2: Tanggal terbaca jauh menyimpang (> 30 hari dari referensi & hari ini),
    // sedangkan versi tukar tepat berada di rentang operasional terbaru (<= 21 hari dari anchor / hari ini)
    else if (distCurrToday > 30 && distCurrAnchor > 30 &&
             swapFutureDays <= 2 && (distSwapToday <= 21 || distSwapAnchor <= 14)) {
      const tmp = d; d = m; m = tmp;
      swapped = true;
    }
  }

  const iso = y + '-' + pad2_(m) + '-' + pad2_(d);
  const display = pad2_(d) + '/' + pad2_(m) + '/' + y;
  return {
    year: y,
    month: m,
    day: d,
    iso: iso,
    display: display,
    changed: wasString || hadYearTypo || swapped
  };
}

/**
 * Normalisasi jam (titik -> titik dua, valid Time HH:mm:ss) & tanggal tertukar pada rentang baris sheet.
 * 100% aman untuk AppSheet: melewatkan sel ber-rumus dan hanya menulis jika benar-benar perlu perubahan.
 */
function normalizeSheetRange_(sheet, startRow, endRow) {
  let timeFixed = 0;
  let dateFixed = 0;
  if (!sheet || endRow < startRow) return { timeFixed: 0, dateFixed: 0 };

  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return { timeFixed: 0, dateFixed: 0 };

  const headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  const dateCols = [];
  const timeCols = [];
  for (let c = 0; c < headers.length; c++) {
    if (isDateHeader_(headers[c])) dateCols.push(c);
    else if (isTimeHeader_(headers[c])) timeCols.push(c);
  }
  if (!dateCols.length && !timeCols.length) return { timeFixed: 0, dateFixed: 0 };

  const numRows = endRow - startRow + 1;
  const range = sheet.getRange(startRow, 1, numRows, lastCol);
  const values = range.getValues();
  const displays = range.getDisplayValues();
  const formulas = range.getFormulas();
  const formats = range.getNumberFormats();

  const todayParts = getTodayWitaParts_();
  const todayStamp = dayStamp_(todayParts.year, todayParts.month, todayParts.day);

  // Hitung referensi tanggal ambigu dari baris-baris yang jelas (hari > 12 atau dekat hari ini)
  const unambiguousStamps = [];
  if (dateCols.length) {
    const dc = dateCols[0];
    for (let r = 0; r < numRows; r++) {
      const rv = values[r][dc];
      if (Object.prototype.toString.call(rv) === '[object Date]' && !isNaN(rv.getTime())) {
        const y = parseInt(Utilities.formatDate(rv, CONFIG.TIMEZONE, 'yyyy'), 10);
        const m = parseInt(Utilities.formatDate(rv, CONFIG.TIMEZONE, 'MM'), 10);
        const d = parseInt(Utilities.formatDate(rv, CONFIG.TIMEZONE, 'dd'), 10);
        if (y >= 2020 && (d > 12 || Math.abs(dayStamp_(y, m, d) - todayStamp) <= 21)) {
          unambiguousStamps.push(dayStamp_(y, m, d));
        }
      }
    }
  }
  unambiguousStamps.sort(function (a, b) { return a - b; });
  const refDayStamp = unambiguousStamps.length
    ? unambiguousStamps[Math.floor(unambiguousStamps.length / 2)]
    : todayStamp;

  for (let r = 0; r < numRows; r++) {
    const sheetRow = startRow + r;

    // 1) Normalisasi kolom JAM -> "HH:mm:ss" sebagai objek waktu valid Google Sheets
    for (let ti = 0; ti < timeCols.length; ti++) {
      const c = timeCols[ti];
      if (formulas[r][c]) continue; // Jangan pernah timpa sel rumus!
      const rawVal = values[r][c];
      const dispVal = String(displays[r][c] || '').trim();
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;

      const normalizedTime = parseTimeToHHMMSS_(rawVal, dispVal);
      if (!normalizedTime) continue;

      const isAlreadyDateObj = Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime());
      const fmt = String(formats[r][c] || '').toLowerCase();
      const fmtOk = fmt === 'hh:mm:ss' || fmt === 'h:mm:ss';

      // Tulis ulang jika nilai bukan Date/Time valid, tampilan mengandung titik/koma, atau format belum HH:mm:ss
      if (!isAlreadyDateObj || dispVal !== normalizedTime || !fmtOk) {
        const cell = sheet.getRange(sheetRow, c + 1);
        // Set numberFormat dulu sebelum setValue("HH:mm:ss") agar Sheets mem-parse
        // menjadi nilai serial Time sejati tanpa bug LMT tahun 1899 di WITA/WIB!
        cell.setNumberFormat('HH:mm:ss');
        cell.setValue(normalizedTime);
        timeFixed++;
      }
    }

    // 2) Normalisasi kolom TANGGAL -> perbaiki tertukar MM/DD <-> DD/MM & seragamkan dd/mm/yyyy
    for (let di = 0; di < dateCols.length; di++) {
      const c = dateCols[di];
      if (formulas[r][c]) continue; // Jangan pernah timpa sel rumus!
      const rawVal = values[r][c];
      const dispVal = String(displays[r][c] || '').trim();
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;

      const parsed = parseAndFixDate_(rawVal, dispVal, refDayStamp, todayParts);
      if (!parsed) continue;

      const isDateObj = Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime());
      const fmt = String(formats[r][c] || '').toLowerCase();
      const fmtOk = fmt === 'dd/mm/yyyy';

      if (!isDateObj || parsed.changed || dispVal !== parsed.display || !fmtOk) {
        const cell = sheet.getRange(sheetRow, c + 1);
        // Gunakan jam 12:00:00 siang agar tidak pernah bergeser hari karena offset zona waktu
        cell.setValue(new Date(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
        cell.setNumberFormat('dd/mm/yyyy');
        dateFixed++;
      }
    }
  }

  return { timeFixed: timeFixed, dateFixed: dateFixed };
}

// ============================================================================
// 4. DEDUPLIKASI & AGREGASI DATA LIVE UNTUK WEBSITE
// ============================================================================

function pad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

function normalizeId_(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizeShift_(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === '-') return '';
  if (s.indexOf('1') !== -1) return 'SHIFT 1';
  if (s.indexOf('2') !== -1) return 'SHIFT 2';
  if (s.indexOf('3') !== -1) return 'SHIFT 3';
  return s;
}

function normalizeActivity_(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'DAILY CHECK';
  if (s.indexOf('COMPLAIN') !== -1 || s.indexOf('TEMUAN') !== -1) return 'COMPLAIN';
  if (s === 'PM' || s.indexOf('PREVENTIVE') !== -1 || s.indexOf('PLAN PM') !== -1) return 'PM';
  if (s.indexOf('DAILY') !== -1 || s.indexOf('CHECK') !== -1) return 'DAILY CHECK';
  return s;
}

function normalizeFungsi_(raw, fallbackId) {
  let s = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!s && fallbackId) {
    s = String(fallbackId).replace(/\d+.*$/, '').trim().toUpperCase();
  }
  if (!s) return 'LAINNYA';
  if (s.indexOf('PUTR') === 0) return 'PUTR';
  if (s === 'AC PM' || s === 'AC DAILY CHECK') return 'AC';
  if (s === 'ELECTRICAL PM' || s === 'ELECTRICAL DAILY CHECK') return 'ELECTRICAL';
  if (s.indexOf('PLUMBING') !== -1 || s.indexOf('STP') !== -1) return 'PLUMBING & STP';
  if (s.indexOf('GENSET') === 0) return 'GENSET';
  if (s.indexOf('GWT') === 0) return 'GWT';
  if (s.indexOf('ESCALATOR') === 0) return 'ESCALATOR';
  if (s.indexOf('LIFT') === 0) return 'LIFT';
  if (s.indexOf('HYDRANT') === 0) return 'HYDRANT';
  if (s.indexOf('UTILITY MALL') === 0) return 'UTILITY MALL';
  if (s.indexOf('UTILITY CHILLER') === 0) return 'UTILITY CHILLER';
  if (s.indexOf('GAS') === 0) return 'GAS';
  if (s.indexOf('CIVIL') === 0) return 'CIVIL';
  return s;
}

function parseStaffList_(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '-') return [];
  const parts = s.split(/[,;&\/]+/);
  const seen = {};
  const list = [];
  for (let i = 0; i < parts.length; i++) {
    const clean = parts[i].trim().toUpperCase().replace(/\s+/g, ' ');
    if (clean && clean !== '-' && !seen[clean]) {
      seen[clean] = true;
      list.push(clean);
    }
  }
  return list;
}

function mergeUniqueArray_(baseArr, addArr) {
  const seen = {};
  const out = [];
  for (let i = 0; i < baseArr.length; i++) {
    if (!seen[baseArr[i]]) { seen[baseArr[i]] = true; out.push(baseArr[i]); }
  }
  for (let j = 0; j < addArr.length; j++) {
    if (!seen[addArr[j]]) { seen[addArr[j]] = true; out.push(addArr[j]); }
  }
  return out;
}

function normalizeKondisi_(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (s.indexOf('TIDAK') !== -1 || s === 'RUSAK' || s === 'NOK' || s === 'BURUK') return 'TIDAK BAIK';
  if (s.indexOf('KURANG') !== -1 || s.indexOf('PERLU') !== -1) return 'KURANG BAIK';
  if (s.indexOf('BAIK') !== -1 || s === 'OK' || s === 'NORMAL') return 'BAIK';
  return s;
}

function normalizeComplainStatus_(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'BELUM DONE';
  if (s === 'DONE' || s === 'SELESAI' || s === 'CLOSED' || s === 'OK') return s === 'SELESAI' ? 'SELESAI' : 'DONE';
  if (s.indexOf('BELUM') !== -1 || s.indexOf('OPEN') !== -1 || s.indexOf('PROSES') !== -1 || s.indexOf('PENDING') !== -1) {
    return 'BELUM DONE';
  }
  return s;
}

function isStatusDone_(status) {
  const s = String(status || '').trim().toUpperCase();
  return s === 'DONE' || s === 'SELESAI' || s === 'CLOSED';
}

function parsePercentValue_(raw) {
  if (raw === null || raw === undefined || raw === '') return { percent: null, rawText: '' };
  if (typeof raw === 'number' && !isNaN(raw)) {
    const pct = raw <= 1 && raw > 0 ? Math.round(raw * 1000) / 10 : Math.round(raw * 10) / 10;
    return { percent: Math.max(0, Math.min(100, pct)), rawText: pct + '%' };
  }
  const str = String(raw).trim();
  if (!str || str === '-') return { percent: null, rawText: '' };

  const numMatch = str.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  if (numMatch) {
    const num = parseFloat(numMatch[1]);
    if (!isNaN(num)) {
      const pct = Math.max(0, Math.min(100, Math.round(num * 10) / 10));
      return { percent: pct, rawText: str };
    }
  }
  // Penanganan teks kualitatif (mis. di HYDRANT: "Kurang", "Penuh", "Normal", "Habis")
  const up = str.toUpperCase();
  if (up.indexOf('PENUH') !== -1 || up.indexOf('FULL') !== -1) return { percent: 100, rawText: str };
  if (up.indexOf('NORMAL') !== -1 || up.indexOf('BAIK') !== -1 || up.indexOf('CUKUP') !== -1) return { percent: 75, rawText: str };
  if (up.indexOf('SEDANG') !== -1 || up.indexOf('SETENGAH') !== -1) return { percent: 50, rawText: str };
  if (up.indexOf('KURANG') !== -1 || up.indexOf('RENDAH') !== -1 || up.indexOf('LOW') !== -1) return { percent: 25, rawText: str };
  if (up.indexOf('HABIS') !== -1 || up.indexOf('KOSONG') !== -1 || up.indexOf('KRITIS') !== -1) return { percent: 5, rawText: str };
  return { percent: null, rawText: str };
}

function readSheetData_(ss, sheetName) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return null;
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return { headers: [], values: [], displays: [] };
  const range = sh.getRange(1, 1, lastRow, lastCol);
  const values = range.getValues();
  const displays = range.getDisplayValues();
  return {
    headers: displays[0].map(function (h) { return String(h || '').trim(); }),
    values: values.slice(1),
    displays: displays.slice(1)
  };
}

function findCol_(headers, candidates) {
  const lowHeaders = headers.map(function (h) { return String(h || '').trim().toLowerCase(); });
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i].toLowerCase();
    const idx = lowHeaders.indexOf(c);
    if (idx !== -1) return idx;
  }
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i].toLowerCase();
    for (let j = 0; j < lowHeaders.length; j++) {
      if (lowHeaders[j] && lowHeaders[j].indexOf(c) !== -1) return j;
    }
  }
  return -1;
}

// ============================================================================
// CACHE CEPAT (CacheService 20 detik, otomatis dibersihkan saat ada update)
// ============================================================================

function clearDashboardCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const countStr = cache.get('NIPAH_DASH_CHUNKS');
    if (countStr) {
      const n = parseInt(countStr, 10) || 0;
      const keys = ['NIPAH_DASH_CHUNKS'];
      for (let i = 0; i < n; i++) keys.push('NIPAH_DASH_C_' + i);
      cache.removeAll(keys);
    }
  } catch (e) {
    // Abaikan jika cache tidak tersedia
  }
}

function readDashboardCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const countStr = cache.get('NIPAH_DASH_CHUNKS');
    if (!countStr) return null;
    const n = parseInt(countStr, 10) || 0;
    if (n <= 0 || n > 20) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push('NIPAH_DASH_C_' + i);
    const map = cache.getAll(keys);
    let jsonStr = '';
    for (let i = 0; i < n; i++) {
      const part = map['NIPAH_DASH_C_' + i];
      if (!part) return null;
      jsonStr += part;
    }
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

function writeDashboardCache_(payload) {
  try {
    const jsonStr = JSON.stringify(payload);
    const chunkSize = 85000;
    const totalChunks = Math.ceil(jsonStr.length / chunkSize);
    if (totalChunks > 18) return;
    const batch = { NIPAH_DASH_CHUNKS: String(totalChunks) };
    for (let i = 0; i < totalChunks; i++) {
      batch['NIPAH_DASH_C_' + i] = jsonStr.slice(i * chunkSize, (i + 1) * chunkSize);
    }
    CacheService.getScriptCache().putAll(batch, 20);
  } catch (e) {
    // Abaikan bila ukuran melebihi batas CacheService
  }
}

/**
 * Mengambil seluruh data LIVE untuk frontend website dengan deduplikasi ketat 1 ID = 1 Data.
 */
function getDashboardData(forceRefresh) {
  const t0 = new Date().getTime();
  if (!forceRefresh) {
    const cached = readDashboardCache_();
    if (cached && cached.meta) {
      cached.meta.latencyMs = new Date().getTime() - t0;
      cached.meta.fromCache = true;
      return cached;
    }
  }

  const ss = getSpreadsheet_();
  const todayParts = getTodayWitaParts_();
  const todayStamp = dayStamp_(todayParts.year, todayParts.month, todayParts.day);
  const nowMs = new Date().getTime();

  // Map deduplikasi utama berdasarkan ID UNIK (case-insensitive & trim)
  const inspectionMap = {}; // idKey -> object
  const complainMap = {};   // idKey -> object

  // Helper memasukkan baris inspeksi ke inspectionMap (1 ID = 1 record, item digabung & dideduplikasi)
  function upsertInspection_(rec) {
    const idKey = normalizeId_(rec.id);
    if (!idKey) return;

    if (!inspectionMap[idKey]) {
      inspectionMap[idKey] = {
        id: idKey,
        dateIso: rec.dateIso || '',
        dateDisplay: rec.dateDisplay || '',
        time: rec.time || '',
        shift: rec.shift || '',
        activity: rec.activity || 'DAILY CHECK',
        fungsi: rec.fungsi || 'LAINNYA',
        unit: rec.unit || '',
        lokasi: rec.lokasi || '',
        staffList: rec.staffList || [],
        catatan: rec.catatan || '',
        sourceSheet: rec.sourceSheet || '',
        items: [],
        _itemKeys: {},
        fuelDaily: rec.fuelDaily || '',
        fuelMonthly: rec.fuelMonthly || ''
      };
    }

    const target = inspectionMap[idKey];
    if (!target.dateIso && rec.dateIso) {
      target.dateIso = rec.dateIso;
      target.dateDisplay = rec.dateDisplay;
    }
    if (!target.time && rec.time) target.time = rec.time;
    if (!target.shift && rec.shift) target.shift = rec.shift;
    if ((!target.activity || target.activity === 'DAILY CHECK') && rec.activity && rec.activity !== 'DAILY CHECK') {
      target.activity = rec.activity;
    }
    if ((!target.fungsi || target.fungsi === 'LAINNYA') && rec.fungsi && rec.fungsi !== 'LAINNYA') {
      target.fungsi = rec.fungsi;
    }
    if (!target.unit && rec.unit) target.unit = rec.unit;
    if (!target.lokasi && rec.lokasi) target.lokasi = rec.lokasi;
    if (!target.catatan && rec.catatan) target.catatan = rec.catatan;
    if (rec.staffList && rec.staffList.length) {
      target.staffList = mergeUniqueArray_(target.staffList, rec.staffList);
    }
    if (!target.fuelDaily && rec.fuelDaily) target.fuelDaily = rec.fuelDaily;
    if (!target.fuelMonthly && rec.fuelMonthly) target.fuelMonthly = rec.fuelMonthly;

    if (rec.isDetailItem && (rec.itemName || rec.detailId)) {
      const kondisiRaw = normalizeKondisi_(rec.kondisi);
      const kondisi = kondisiRaw || 'BELUM DIISI';
      const cleanName = String(rec.itemName || '').trim() || '(Item Pemeriksaan)';
      const itemKey = rec.detailId
        ? 'DID::' + normalizeId_(rec.detailId)
        : cleanName.toUpperCase() + '||' + kondisi;
      if (!target._itemKeys[itemKey]) {
        target._itemKeys[itemKey] = true;
        target.items.push({
          detailId: rec.detailId ? String(rec.detailId).trim() : '',
          item: cleanName,
          kondisi: kondisi,
          catatan: String(rec.itemCatatan || '').trim(),
          statusCek: String(rec.statusCek || '').trim()
        });
      }
    }
  }

  // Fungsi pembaca generik untuk sheet gaya REKAP (mendukung carry-forward saat baris lanjutan ID sama)
  function ingestRekapSheet_(sheetName, defaultActivity, defaultFungsi) {
    const data = readSheetData_(ss, sheetName);
    if (!data || !data.values.length) return [];

    const h = data.headers;
    const cDate = findCol_(h, ['tanggal', 'tgl', 'date']);
    const cId = findCol_(h, ['id', 'id inspeksi']);
    const cStaff = findCol_(h, ['nama_staff', 'nama staff', 'operator', 'staff']);
    const cShift = findCol_(h, ['shift']);
    const cAkt = findCol_(h, ['aktivitas']);
    const cJakt = findCol_(h, ['jenis aktivitas', 'kategori', 'fungsi']);
    const cUnit = findCol_(h, ['unit', 'lokasi/tenant']);
    const cLok = findCol_(h, ['lokasi', 'lantai/gedung']);
    const cJam = findCol_(h, ['jam mulai', 'jam', 'waktu']);
    const cItem = findCol_(h, ['item pemeriksaan', 'item']);
    const cKond = findCol_(h, ['kondisi']);
    const cCat = findCol_(h, ['catatan']);
    const cStat = findCol_(h, ['status cek', 'cek']);
    const cFuelDay = findCol_(h, [
      '(setelah)level bahan bakar harian',
      '(setelah) level bahan bakar harian',
      '(setelah) level bahan bakar',
      '(setelah)level bahan bakar',
      'setelah',
      'level bahan bakar harian',
      'bbm harian'
    ]);
    const cFuelMon = findCol_(h, ['level bahan bakar bulanan', 'bbm bulanan']);

    const fuelEvents = [];
    let lastContext = null;

    for (let i = 0; i < data.values.length; i++) {
      const rv = data.values[i];
      const dv = data.displays[i];
      const rawId = cId !== -1 ? dv[cId] : '';
      const idKey = normalizeId_(rawId);
      if (!idKey) continue;

      const parsedDate = cDate !== -1 ? parseAndFixDate_(rv[cDate], dv[cDate], todayStamp, todayParts) : null;
      const parsedTime = cJam !== -1 ? parseTimeToHHMMSS_(rv[cJam], dv[cJam]) : '';
      const staffList = cStaff !== -1 ? parseStaffList_(dv[cStaff]) : [];
      const shift = cShift !== -1 ? normalizeShift_(dv[cShift]) : '';
      const rawAkt = cAkt !== -1 ? dv[cAkt] : '';
      const rawJakt = cJakt !== -1 ? dv[cJakt] : '';
      const unit = cUnit !== -1 ? String(dv[cUnit] || '').trim() : '';
      const lokasi = cLok !== -1 ? String(dv[cLok] || '').trim() : '';
      const itemName = cItem !== -1 ? String(dv[cItem] || '').trim() : '';
      const kondisi = cKond !== -1 ? String(dv[cKond] || '').trim() : '';
      const catatan = cCat !== -1 ? String(dv[cCat] || '').trim() : '';
      const statusCek = cStat !== -1 ? String(dv[cStat] || '').trim() : '';
      const fuelDaily = cFuelDay !== -1 ? String(dv[cFuelDay] || '').trim() : '';
      const fuelMonthly = cFuelMon !== -1 ? String(dv[cFuelMon] || '').trim() : '';

      // Carry-forward metadata bila baris kedua dst pada ID yang sama kosong di kolom tanggal/staff
      let ctx = {
        dateIso: parsedDate ? parsedDate.iso : '',
        dateDisplay: parsedDate ? parsedDate.display : '',
        time: parsedTime || '',
        staffList: staffList,
        shift: shift,
        activity: rawAkt ? normalizeActivity_(rawAkt) : (defaultActivity || ''),
        fungsi: rawJakt ? normalizeFungsi_(rawJakt, idKey) : (defaultFungsi || normalizeFungsi_('', idKey)),
        unit: unit,
        lokasi: lokasi
      };

      if (lastContext && lastContext.idKey === idKey) {
        if (!ctx.dateIso) { ctx.dateIso = lastContext.dateIso; ctx.dateDisplay = lastContext.dateDisplay; }
        if (!ctx.time) ctx.time = lastContext.time;
        if (!ctx.staffList.length) ctx.staffList = lastContext.staffList;
        if (!ctx.shift) ctx.shift = lastContext.shift;
        if (!ctx.activity) ctx.activity = lastContext.activity;
        if (!ctx.fungsi || ctx.fungsi === 'LAINNYA') ctx.fungsi = lastContext.fungsi;
        if (!ctx.unit) ctx.unit = lastContext.unit;
        if (!ctx.lokasi) ctx.lokasi = lastContext.lokasi;
      } else {
        if (!ctx.activity) ctx.activity = defaultActivity || 'DAILY CHECK';
      }
      lastContext = Object.assign({ idKey: idKey }, ctx);

      if (fuelDaily || fuelMonthly) {
        fuelEvents.push({
          id: idKey,
          dateIso: ctx.dateIso,
          dateDisplay: ctx.dateDisplay,
          unit: ctx.unit || 'GENSET',
          fuelDaily: fuelDaily,
          fuelMonthly: fuelMonthly,
          rowIdx: i
        });
      }

      upsertInspection_({
        id: idKey,
        dateIso: ctx.dateIso,
        dateDisplay: ctx.dateDisplay,
        time: ctx.time,
        shift: ctx.shift,
        activity: ctx.activity,
        fungsi: ctx.fungsi,
        unit: ctx.unit,
        lokasi: ctx.lokasi,
        staffList: ctx.staffList,
        catatan: catatan,
        itemName: itemName,
        kondisi: kondisi,
        itemCatatan: catatan,
        statusCek: statusCek,
        fuelDaily: fuelDaily,
        fuelMonthly: fuelMonthly,
        sourceSheet: sheetName
      });
    }
    return fuelEvents;
  }

  // A. Sumber EKSKLUSIF Daily Check & PM: sheet "INSPEKSI" (1 ID Unik = 1 Data)
  const gensetFuelEvents = [];
  (function ingestInspeksiOnly_() {
    const data = readSheetData_(ss, CONFIG.SHEETS.INSPEKSI);
    if (!data || !data.values.length) return;
    const h = data.headers;
    const cDate = findCol_(h, ['tanggal', 'tgl', 'date']);
    const cId = findCol_(h, ['id', 'id inspeksi']);
    const cStaff = findCol_(h, ['nama_staff', 'nama staff', 'operator', 'staff']);
    const cShift = findCol_(h, ['shift']);
    const cAkt = findCol_(h, ['aktivitas']);
    const cJakt = findCol_(h, ['jenis aktivitas', 'kategori', 'fungsi']);
    const cUnit = findCol_(h, ['lokasi/tenant', 'unit']);
    const cLok = findCol_(h, ['lantai/gedung', 'lokasi']);
    const cJam = findCol_(h, ['jam mulai', 'jam', 'waktu']);
    const cCat = findCol_(h, ['catatan']);
    const cFuelDay = findCol_(h, [
      '(setelah)level bahan bakar harian',
      '(setelah) level bahan bakar harian',
      '(setelah) level bahan bakar',
      '(setelah)level bahan bakar',
      'setelah',
      'level bahan bakar harian',
      'bbm harian'
    ]);
    const cFuelMon = findCol_(h, ['level bahan bakar bulanan', 'bbm bulanan']);

    for (let i = 0; i < data.values.length; i++) {
      const rv = data.values[i];
      const dv = data.displays[i];
      const idKey = normalizeId_(cId !== -1 ? dv[cId] : '');
      if (!idKey) continue;

      const rawAkt = cAkt !== -1 ? dv[cAkt] : '';
      const activity = rawAkt ? normalizeActivity_(rawAkt) : '';
      if (activity !== 'DAILY CHECK' && activity !== 'PM') continue;

      const parsedDate = cDate !== -1 ? parseAndFixDate_(rv[cDate], dv[cDate], todayStamp, todayParts) : null;
      const parsedTime = cJam !== -1 ? parseTimeToHHMMSS_(rv[cJam], dv[cJam]) : '';
      const staffList = cStaff !== -1 ? parseStaffList_(dv[cStaff]) : [];
      const shift = cShift !== -1 ? normalizeShift_(dv[cShift]) : '';
      const rawJakt = cJakt !== -1 ? dv[cJakt] : '';
      const fungsi = rawJakt ? normalizeFungsi_(rawJakt, idKey) : normalizeFungsi_('', idKey);
      const unit = cUnit !== -1 ? String(dv[cUnit] || '').trim() : '';
      const lokasi = cLok !== -1 ? String(dv[cLok] || '').trim() : '';
      const catatan = cCat !== -1 ? String(dv[cCat] || '').trim() : '';
      const fuelDaily = cFuelDay !== -1 ? String(dv[cFuelDay] || '').trim() : '';
      const fuelMonthly = cFuelMon !== -1 ? String(dv[cFuelMon] || '').trim() : '';

      if (fuelDaily || fuelMonthly) {
        gensetFuelEvents.push({
          id: idKey,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          unit: unit || 'GENSET',
          fuelDaily: fuelDaily,
          fuelMonthly: fuelMonthly,
          rowIdx: i
        });
      }

      upsertInspection_({
        id: idKey,
        dateIso: parsedDate ? parsedDate.iso : '',
        dateDisplay: parsedDate ? parsedDate.display : '',
        time: parsedTime || '',
        shift: shift,
        activity: activity,
        fungsi: fungsi,
        unit: unit,
        lokasi: lokasi,
        staffList: staffList,
        catatan: catatan,
        fuelDaily: fuelDaily,
        fuelMonthly: fuelMonthly,
        sourceSheet: CONFIG.SHEETS.INSPEKSI
      });
    }
  })();

  // Sumber EKSKLUSIF Item Pemeriksaan: sheet "inspeksi detail" (tidak menambah ID inspeksi baru)
  const detailItems = [];
  const seenDetailId = {};
  const detailData = readSheetData_(ss, CONFIG.SHEETS.DETAIL);
  if (detailData && detailData.values.length) {
    const dh = detailData.headers;
    const dcRowId = findCol_(dh, ['id']);
    const dcId = findCol_(dh, ['id_inspeksi', 'id inspeksi']);
    const dcItem = findCol_(dh, ['item pemeriksaan', 'item']);
    const dcKond = findCol_(dh, ['kondisi']);
    const dcKat = findCol_(dh, ['kategori', 'jenis aktivitas']);
    const dcAkt = findCol_(dh, ['aktivitas']);
    const dcCat = findCol_(dh, ['catatan']);
    for (let i = 0; i < detailData.values.length; i++) {
      const dv = detailData.displays[i];
      const idKey = normalizeId_(dcId !== -1 ? dv[dcId] : '');
      if (!idKey) continue;
      const detailId = dcRowId !== -1 && dv[dcRowId] ? String(dv[dcRowId]).trim() : (idKey + '-R' + (i + 2));
      const dKey = normalizeId_(detailId);
      if (seenDetailId[dKey]) continue;
      seenDetailId[dKey] = true;

      const kondisi = normalizeKondisi_(dcKond !== -1 ? dv[dcKond] : '') || 'BELUM DIISI';
      const cleanName = (dcItem !== -1 ? String(dv[dcItem] || '').trim() : '') || '(Item Pemeriksaan)';
      const itemCatatan = dcCat !== -1 ? String(dv[dcCat] || '').trim() : '';
      const parent = inspectionMap[idKey] || null;
      const fungsi = (parent && parent.fungsi) || (dcKat !== -1 && dv[dcKat] ? normalizeFungsi_(dv[dcKat], idKey) : normalizeFungsi_('', idKey));
      const activity = (parent && parent.activity) || (dcAkt !== -1 && dv[dcAkt] ? normalizeActivity_(dv[dcAkt]) : 'DAILY CHECK');

      detailItems.push({
        detailId: detailId,
        idInspeksi: idKey,
        item: cleanName,
        kondisi: kondisi,
        catatan: itemCatatan,
        fungsi: fungsi,
        activity: activity,
        dateIso: parent ? parent.dateIso : '',
        dateDisplay: parent ? parent.dateDisplay : '',
        shift: parent ? parent.shift : '',
        staffList: parent ? parent.staffList : [],
        staffDisplay: parent ? parent.staffList.join(', ') : '',
        unit: parent ? parent.unit : '',
        lokasi: parent ? parent.lokasi : ''
      });

      if (parent) {
        parent.items.push({
          detailId: detailId,
          item: cleanName,
          kondisi: kondisi,
          catatan: itemCatatan,
          statusCek: ''
        });
      }
    }
  }

  // B. Baca sheet operasional khusus (dengan kolom domain spesifik & deduplikasi 1 ID = 1 baris)
  function readSpecializedSheet_(sheetName, fungsiName, customMapper) {
    const data = readSheetData_(ss, sheetName);
    if (!data || !data.values.length) return [];

    const h = data.headers;
    const cDate = findCol_(h, ['tanggal', 'tgl']);
    const cId = findCol_(h, ['id']);
    const cStaff = findCol_(h, ['operator', 'nama_staff', 'nama staff']);
    const cShift = findCol_(h, ['shift']);
    const cAkt = findCol_(h, ['aktivitas']);
    const cUnit = findCol_(h, ['unit', 'lokasi']);
    const cJam = findCol_(h, ['jam', 'jam mulai']);

    const byId = {};
    const orderedIds = [];

    for (let i = 0; i < data.values.length; i++) {
      const rv = data.values[i];
      const dv = data.displays[i];
      const idKey = normalizeId_(cId !== -1 ? dv[cId] : '');
      if (!idKey) continue;

      const parsedDate = cDate !== -1 ? parseAndFixDate_(rv[cDate], dv[cDate], todayStamp, todayParts) : null;
      const parsedTime = cJam !== -1 ? parseTimeToHHMMSS_(rv[cJam], dv[cJam]) : '';
      const staffList = cStaff !== -1 ? parseStaffList_(dv[cStaff]) : [];
      const shift = cShift !== -1 ? normalizeShift_(dv[cShift]) : '';
      const activity = cAkt !== -1 ? normalizeActivity_(dv[cAkt]) : 'DAILY CHECK';
      const unit = cUnit !== -1 ? String(dv[cUnit] || '').trim() : '';

      const extra = customMapper ? customMapper(rv, dv, h) : {};

      if (!byId[idKey]) {
        byId[idKey] = Object.assign({
          id: idKey,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime || '',
          shift: shift,
          activity: activity,
          fungsi: fungsiName,
          unit: unit,
          staffList: staffList,
          staffDisplay: staffList.join(', '),
          rowCount: 1,
          _order: i
        }, extra);
        orderedIds.push(idKey);
      } else {
        // Deduplikasi: gabungkan data terbaru non-kosong ke 1 ID unik
        const existing = byId[idKey];
        existing.rowCount++;
        existing.staffList = mergeUniqueArray_(existing.staffList, staffList);
        existing.staffDisplay = existing.staffList.join(', ');
        if (parsedDate && (!existing.dateIso || parsedDate.iso >= existing.dateIso)) {
          existing.dateIso = parsedDate.iso;
          existing.dateDisplay = parsedDate.display;
        }
        if (parsedTime) existing.time = parsedTime;
        if (unit && existing.unit.indexOf(unit) === -1) {
          existing.unit = existing.unit ? existing.unit + ' / ' + unit : unit;
        }
        Object.keys(extra).forEach(function (k) {
          if (extra[k] !== '' && extra[k] !== null && extra[k] !== undefined) {
            existing[k] = extra[k];
          }
        });
      }
    }

    return orderedIds.map(function (k) { return byId[k]; }).sort(function (a, b) {
      if (b.dateIso !== a.dateIso) return b.dateIso.localeCompare(a.dateIso);
      return b._order - a._order;
    });
  }

  const gasRows = readSpecializedSheet_(CONFIG.SHEETS.GAS, 'GAS', function (rv, dv, h) {
    const iSuhu = findCol_(h, ['suhu vapor', 'suhu']);
    const iTek = findCol_(h, ['tekanan supply', 'tekanan']);
    const iVol1 = findCol_(h, ['volume tangki gas 1', 'tangki gas 1']);
    const iVol2 = findCol_(h, ['volume tangki gas 2', 'tangki gas 2']);
    return {
      suhuVapor: iSuhu !== -1 ? String(dv[iSuhu] || '').trim() : '',
      tekananSupply: iTek !== -1 ? String(dv[iTek] || '').trim() : '',
      volumeGas1: iVol1 !== -1 ? String(dv[iVol1] || '').trim() : '',
      volumeGas2: iVol2 !== -1 ? String(dv[iVol2] || '').trim() : '',
      summaryText: 'Gas Tangki 1: ' + (iVol1 !== -1 ? dv[iVol1] : '-') + ' | Tangki 2: ' + (iVol2 !== -1 ? dv[iVol2] : '-')
    };
  });

  const hydrantRows = readSpecializedSheet_(CONFIG.SHEETS.HYDRANT, 'HYDRANT', function (rv, dv, h) {
    const iTek = findCol_(h, ['tekanan']);
    const iAki = findCol_(h, ['kondisi aki', 'aki']);
    const iSol = findCol_(h, ['level solar', 'solar']);
    return {
      tekanan: iTek !== -1 ? String(dv[iTek] || '').trim() : '',
      kondisiAki: iAki !== -1 ? String(dv[iAki] || '').trim() : '',
      levelSolar: iSol !== -1 ? String(dv[iSol] || '').trim() : '',
      levelSolarRaw: iSol !== -1 ? rv[iSol] : '',
      summaryText: 'Tekanan: ' + (iTek !== -1 ? dv[iTek] : '-') + ' | Solar: ' + (iSol !== -1 ? dv[iSol] : '-')
    };
  });

  const utilityMallRows = readSpecializedSheet_(CONFIG.SHEETS.UTILITY_MALL, 'UTILITY MALL', function (rv, dv, h) {
    const iPdam = findCol_(h, ['meteran pdam', 'pdam']);
    const iBp = findCol_(h, ['meteran pln (bp)', 'pln (bp)']);
    const iLbp = findCol_(h, ['meteran pln (lbp)', 'pln (lbp)']);
    const iTot = findCol_(h, ['meteran pln (total)', 'pln (total)']);
    const iKvar = findCol_(h, ['meteran pln (kvar)', 'kvar']);
    const iGwt = findCol_(h, ['gwt']);
    const iRec = findCol_(h, ['tangki recycle', 'recycle']);
    return {
      pdam: iPdam !== -1 ? String(dv[iPdam] || '').trim() : '',
      plnBp: iBp !== -1 ? String(dv[iBp] || '').trim() : '',
      plnLbp: iLbp !== -1 ? String(dv[iLbp] || '').trim() : '',
      plnTotal: iTot !== -1 ? String(dv[iTot] || '').trim() : '',
      plnKvar: iKvar !== -1 ? String(dv[iKvar] || '').trim() : '',
      gwt: iGwt !== -1 ? String(dv[iGwt] || '').trim() : '',
      gwtRaw: iGwt !== -1 ? rv[iGwt] : '',
      recycle: iRec !== -1 ? String(dv[iRec] || '').trim() : '',
      recycleRaw: iRec !== -1 ? rv[iRec] : '',
      summaryText: 'GWT: ' + (iGwt !== -1 ? dv[iGwt] : '-') + ' | Recycle: ' + (iRec !== -1 ? dv[iRec] : '-')
    };
  });

  const utilityChillerRows = readSpecializedSheet_(CONFIG.SHEETS.UTILITY_CHILLER, 'UTILITY CHILLER', function (rv, dv, h) {
    const iLok = findCol_(h, ['lokasi']);
    const iPlts = findCol_(h, ['kwh plts', 'plts']);
    const iCt = findCol_(h, ['kwh cooling tower', 'cooling tower']);
    const iCh = findCol_(h, ['kwh chiller', 'chiller']);
    return {
      lokasi: iLok !== -1 ? String(dv[iLok] || '').trim() : '',
      kwhPlts: iPlts !== -1 ? String(dv[iPlts] || '').trim() : '',
      kwhCoolingTower: iCt !== -1 ? String(dv[iCt] || '').trim() : '',
      kwhChiller: iCh !== -1 ? String(dv[iCh] || '').trim() : '',
      summaryText: 'PLTS: ' + (iPlts !== -1 ? dv[iPlts] : '-') + ' | Chiller: ' + (iCh !== -1 ? dv[iCh] : '-')
    };
  });

  const putrRows = readSpecializedSheet_(CONFIG.SHEETS.PUTR, 'PUTR', function (rv, dv, h) {
    const iR = findCol_(h, ['r (a)']);
    const iS = findCol_(h, ['s (a)']);
    const iT = findCol_(h, ['t (a)']);
    const iCr = findCol_(h, ['cf (r)']);
    const iCs = findCol_(h, ['cf (s)']);
    const iCt = findCol_(h, ['cf (t)']);
    return {
      rAmp: iR !== -1 ? String(dv[iR] || '').trim() : '',
      sAmp: iS !== -1 ? String(dv[iS] || '').trim() : '',
      tAmp: iT !== -1 ? String(dv[iT] || '').trim() : '',
      cfR: iCr !== -1 ? String(dv[iCr] || '').trim() : '',
      cfS: iCs !== -1 ? String(dv[iCs] || '').trim() : '',
      cfT: iCt !== -1 ? String(dv[iCt] || '').trim() : '',
      summaryText: 'R/S/T: ' + (iR !== -1 ? dv[iR] : '-') + '/' + (iS !== -1 ? dv[iS] : '-') + '/' + (iT !== -1 ? dv[iT] : '-') + ' A'
    };
  });

  // C. Baca COMPLAIN_TEMUAN (Deduplikasi ketat 1 ID Complain = 1 Tiket!)
  const compData = readSheetData_(ss, CONFIG.SHEETS.COMPLAIN);
  if (compData && compData.values.length) {
    const h = compData.headers;
    const cId = findCol_(h, ['id complain', 'id']);
    const cWoPrev = findCol_(h, ['id wo sebelumnya', 'wo sebelumnya']);
    const cDate = findCol_(h, ['tanggal', 'tgl']);
    const cShift = findCol_(h, ['shift pelapor', 'shift']);
    const cStaff = findCol_(h, ['nama staff', 'nama_staff', 'staff']);
    const cFungsi = findCol_(h, ['jenis aktivitas', 'fungsi', 'kategori']);
    const cLok = findCol_(h, ['lokasi/tenant', 'lokasi']);
    const cLantai = findCol_(h, ['lantai/gedung', 'lantai']);
    const cJamMulai = findCol_(h, ['jam mulai', 'jam']);
    const cTemuan = findCol_(h, ['temuan/complain', 'temuan']);
    const cJenisComp = findCol_(h, ['jenis complain']);
    const cStatus = findCol_(h, ['status', 'status complain']);
    const cAlasan = findCol_(h, ['alasan belum done']);
    const cSerahShift = findCol_(h, ['serah terima ke shift']);
    const cCatatanSerah = findCol_(h, ['catatan serah terima']);
    const cJamSelesai = findCol_(h, ['jam selesai']);
    const cTindakan = findCol_(h, ['tindakan penyelesaian', 'tindakan']);

    for (let i = 0; i < compData.values.length; i++) {
      const rv = compData.values[i];
      const dv = compData.displays[i];
      const idKey = normalizeId_(cId !== -1 ? dv[cId] : '');
      if (!idKey) continue;

      const parsedDate = cDate !== -1 ? parseAndFixDate_(rv[cDate], dv[cDate], todayStamp, todayParts) : null;
      const jamMulai = cJamMulai !== -1 ? (parseTimeToHHMMSS_(rv[cJamMulai], dv[cJamMulai]) || String(dv[cJamMulai] || '').trim()) : '';
      const jamSelesai = cJamSelesai !== -1 ? (parseTimeToHHMMSS_(rv[cJamSelesai], dv[cJamSelesai]) || String(dv[cJamSelesai] || '').trim()) : '';
      const staffList = cStaff !== -1 ? parseStaffList_(dv[cStaff]) : [];
      const status = cStatus !== -1 ? normalizeComplainStatus_(dv[cStatus]) : 'BELUM DONE';
      const fungsi = cFungsi !== -1 ? normalizeFungsi_(dv[cFungsi], idKey) : normalizeFungsi_('', idKey);
      const woPrev = cWoPrev !== -1 ? String(dv[cWoPrev] || '').trim() : '';
      const shift = cShift !== -1 ? normalizeShift_(dv[cShift]) : '';
      const lokasi = cLok !== -1 ? String(dv[cLok] || '').trim() : '';
      const lantai = cLantai !== -1 ? String(dv[cLantai] || '').trim() : '';
      const temuan = cTemuan !== -1 ? String(dv[cTemuan] || '').trim() : '';
      const jenisComplain = cJenisComp !== -1 ? String(dv[cJenisComp] || '').trim() : '';
      const alasan = cAlasan !== -1 ? String(dv[cAlasan] || '').trim() : '';
      const serahShift = cSerahShift !== -1 ? normalizeShift_(dv[cSerahShift]) : '';
      const catatanSerah = cCatatanSerah !== -1 ? String(dv[cCatatanSerah] || '').trim() : '';
      const tindakan = cTindakan !== -1 ? String(dv[cTindakan] || '').trim() : '';
      const sheetRowNum = i + 2;

      if (!complainMap[idKey]) {
        complainMap[idKey] = {
          id: idKey,
          woSebelumnya: woPrev,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          shift: shift,
          staffList: staffList,
          fungsi: fungsi,
          lokasi: lokasi,
          lantai: lantai,
          jamMulai: jamMulai,
          temuan: temuan,
          jenisComplain: jenisComplain,
          status: status,
          isDone: isStatusDone_(status),
          alasanBelumDone: alasan,
          serahTerimaShift: serahShift,
          catatanSerahTerima: catatanSerah,
          jamSelesai: jamSelesai,
          tindakan: tindakan,
          rowNumbers: [sheetRowNum],
          canEdit: true,
          _order: i
        };
      } else {
        const cur = complainMap[idKey];
        cur.rowNumbers.push(sheetRowNum);
        cur.staffList = mergeUniqueArray_(cur.staffList, staffList);
        if (!cur.woSebelumnya && woPrev) cur.woSebelumnya = woPrev;
        if (!cur.dateIso && parsedDate) { cur.dateIso = parsedDate.iso; cur.dateDisplay = parsedDate.display; }
        if (!cur.shift && shift) cur.shift = shift;
        if ((!cur.fungsi || cur.fungsi === 'LAINNYA') && fungsi) cur.fungsi = fungsi;
        if (!cur.lokasi && lokasi) cur.lokasi = lokasi;
        if (!cur.lantai && lantai) cur.lantai = lantai;
        if (!cur.jamMulai && jamMulai) cur.jamMulai = jamMulai;
        if (!cur.temuan && temuan) cur.temuan = temuan;
        if (!cur.jenisComplain && jenisComplain) cur.jenisComplain = jenisComplain;
        // Jika salah satu baris untuk ID yang sama sudah DONE/SELESAI, konsolidasikan sebagai selesai
        if (!cur.isDone && isStatusDone_(status)) {
          cur.status = status;
          cur.isDone = true;
        }
        if (!cur.alasanBelumDone && alasan) cur.alasanBelumDone = alasan;
        if (!cur.serahTerimaShift && serahShift) cur.serahTerimaShift = serahShift;
        if (!cur.catatanSerahTerima && catatanSerah) cur.catatanSerahTerima = catatanSerah;
        if (!cur.jamSelesai && jamSelesai) cur.jamSelesai = jamSelesai;
        if (!cur.tindakan && tindakan) cur.tindakan = tindakan;
      }
    }
  }

  // Finalisasi daftar inspeksi (Temuan & Complain 100% eksklusif dari sheet COMPLAIN_TEMUAN, 1 ID Unik = 1 Data)
  const inspections = [];

  Object.keys(inspectionMap).forEach(function (idKey) {
    const rec = inspectionMap[idKey];
    let baik = 0, kurang = 0, tidak = 0, belum = 0;
    for (let i = 0; i < rec.items.length; i++) {
      const k = rec.items[i].kondisi;
      if (k === 'TIDAK BAIK') tidak++;
      else if (k === 'KURANG BAIK') kurang++;
      else if (k === 'BAIK') baik++;
      else belum++;
    }
    delete rec._itemKeys;
    rec.staffDisplay = rec.staffList.join(', ');
    rec.itemSummary = {
      total: rec.items.length,
      baik: baik,
      kurangBaik: kurang,
      tidakBaik: tidak,
      belumDiisi: belum
    };

    inspections.push(rec);
  });

  // Urutkan inspeksi dari yang terbaru
  inspections.sort(function (a, b) {
    if (b.dateIso !== a.dateIso) return (b.dateIso || '').localeCompare(a.dateIso || '');
    return (b.time || '').localeCompare(a.time || '');
  });

  // Finalisasi daftar complain & hitung umur (jam) untuk deteksi BELUM DONE > 24 jam
  const complains = Object.keys(complainMap).map(function (idKey) {
    const c = complainMap[idKey];
    c.staffDisplay = c.staffList.join(', ');
    c.isHandover = !!(c.woSebelumnya && c.woSebelumnya !== '-');

    // Hitung umur complain dalam jam (WITA)
    let ageHours = 0;
    if (c.dateIso) {
      const parts = c.dateIso.split('-');
      const tParts = (c.jamMulai || '08:00:00').split(':');
      const dtMs = Date.UTC(
        parseInt(parts[0], 10),
        parseInt(parts[1], 10) - 1,
        parseInt(parts[2], 10),
        (parseInt(tParts[0], 10) || 8) - 8, // WITA UTC+8 -> UTC
        parseInt(tParts[1], 10) || 0,
        parseInt(tParts[2], 10) || 0
      );
      ageHours = Math.max(0, Math.round(((nowMs - dtMs) / 3600000) * 10) / 10);
    }
    c.ageHours = ageHours;
    c.overdue24h = !c.isDone && ageHours > 24;
    return c;
  });

  complains.sort(function (a, b) {
    if (b.dateIso !== a.dateIso) return (b.dateIso || '').localeCompare(a.dateIso || '');
    return (b._order || 0) - (a._order || 0);
  });

  // D. Monitoring Level Tangki & Bahan Bakar (Data Terbaru Otomatis)
  const tankFuel = buildTankFuelMonitoring_(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows);

  const resultPayload = {
    meta: {
      appTitle: CONFIG.APP_TITLE,
      spreadsheetId: CONFIG.SPREADSHEET_ID,
      timezone: CONFIG.TIMEZONE,
      todayIso: todayParts.iso,
      todayDisplay: todayParts.display,
      syncedAt: todayParts.timestamp,
      latencyMs: new Date().getTime() - t0,
      tabsLoaded: 8,
      tabsTotal: 8,
      writeBackReady: true
    },
    inspections: inspections,
    detailItems: detailItems,
    complains: complains,
    tankFuel: tankFuel,
    specialized: {
      gas: gasRows,
      hydrant: hydrantRows,
      utilityMall: utilityMallRows,
      utilityChiller: utilityChillerRows,
      putr: putrRows
    }
  };
  writeDashboardCache_(resultPayload);
  return resultPayload;
}

function buildTankFuelMonitoring_(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows) {
  // 1) Level Air GWT (dari UTILITY MALL terbaru yang terisi)
  let gwtItem = null;
  for (let i = 0; i < utilityMallRows.length; i++) {
    const p = parsePercentValue_(utilityMallRows[i].gwtRaw !== '' ? utilityMallRows[i].gwtRaw : utilityMallRows[i].gwt);
    if (p.percent !== null) {
      gwtItem = {
        key: 'gwt',
        label: 'Level Air GWT',
        source: 'UTILITY MALL',
        percent: p.percent,
        displayValue: utilityMallRows[i].gwt || (p.percent + '%'),
        updatedAt: utilityMallRows[i].dateDisplay || '-',
        unitCode: utilityMallRows[i].id,
        thresholdWarn: 60,
        thresholdCrit: 40
      };
      break;
    }
  }

  // 2) Tangki Recycle (dari UTILITY MALL terbaru yang terisi)
  let recycleItem = null;
  for (let i = 0; i < utilityMallRows.length; i++) {
    const p = parsePercentValue_(utilityMallRows[i].recycleRaw !== '' ? utilityMallRows[i].recycleRaw : utilityMallRows[i].recycle);
    if (p.percent !== null) {
      recycleItem = {
        key: 'recycle',
        label: 'Tangki Recycle',
        source: 'UTILITY MALL',
        percent: p.percent,
        displayValue: utilityMallRows[i].recycle || (p.percent + '%'),
        updatedAt: utilityMallRows[i].dateDisplay || '-',
        unitCode: utilityMallRows[i].id,
        thresholdWarn: 60,
        thresholdCrit: 40
      };
      break;
    }
  }

  // 3) Solar Hydrant Pump (dari HYDRANT terbaru yang terisi)
  let hydrantItem = null;
  for (let i = 0; i < hydrantRows.length; i++) {
    const p = parsePercentValue_(hydrantRows[i].levelSolarRaw !== '' ? hydrantRows[i].levelSolarRaw : hydrantRows[i].levelSolar);
    if (p.percent !== null || hydrantRows[i].levelSolar) {
      hydrantItem = {
        key: 'hydrant_solar',
        label: 'Solar Hydrant Pump',
        source: 'HYDRANT',
        percent: p.percent !== null ? p.percent : 0,
        displayValue: hydrantRows[i].levelSolar || (p.percent + '%'),
        updatedAt: hydrantRows[i].dateDisplay || '-',
        unitCode: hydrantRows[i].id,
        thresholdWarn: 60,
        thresholdCrit: 40
      };
      break;
    }
  }

  // 4 & 5) BBM Harian & Bulanan Genset (urutkan terbaru dari REKAP GENSET / REKAP SEMUA / INSPEKSI)
  gensetFuelEvents.sort(function (a, b) {
    if (b.dateIso !== a.dateIso) return (b.dateIso || '').localeCompare(a.dateIso || '');
    return (b.rowIdx || 0) - (a.rowIdx || 0);
  });

  let bbmHarian = null;
  let bbmBulanan = null;
  for (let i = 0; i < gensetFuelEvents.length; i++) {
    const ev = gensetFuelEvents[i];
    if (!bbmHarian && ev.fuelDaily) {
      const p = parsePercentValue_(ev.fuelDaily);
      bbmHarian = {
        key: 'genset_harian',
        label: 'BBM Harian Genset',
        source: 'GENSET',
        percent: p.percent,
        displayValue: ev.fuelDaily,
        updatedAt: ev.dateDisplay || '-',
        unitCode: ev.unit || ev.id,
        thresholdWarn: 60,
        thresholdCrit: 40
      };
    }
    if (!bbmBulanan && ev.fuelMonthly) {
      const p = parsePercentValue_(ev.fuelMonthly);
      bbmBulanan = {
        key: 'genset_bulanan',
        label: 'BBM Bulanan Genset',
        source: 'GENSET',
        percent: p.percent,
        displayValue: ev.fuelMonthly,
        updatedAt: ev.dateDisplay || '-',
        unitCode: ev.unit || ev.id,
        thresholdWarn: 60,
        thresholdCrit: 40
      };
    }
    if (bbmHarian && bbmBulanan) break;
  }

  // Bonus: Tangki Gas Central (1 & 2) jika tersedia
  let gas1Item = null;
  let gas2Item = null;
  for (let i = 0; i < gasRows.length; i++) {
    if (!gas1Item && gasRows[i].volumeGas1) {
      const p1 = parsePercentValue_(gasRows[i].volumeGas1);
      if (p1.percent !== null) {
        gas1Item = {
          key: 'gas_1',
          label: 'Tangki Gas Central 1',
          source: 'GAS',
          percent: p1.percent,
          displayValue: p1.percent + '%',
          updatedAt: gasRows[i].dateDisplay || '-',
          unitCode: gasRows[i].id,
          thresholdWarn: 50,
          thresholdCrit: 30
        };
      }
    }
    if (!gas2Item && gasRows[i].volumeGas2) {
      const p2 = parsePercentValue_(gasRows[i].volumeGas2);
      if (p2.percent !== null) {
        gas2Item = {
          key: 'gas_2',
          label: 'Tangki Gas Central 2',
          source: 'GAS',
          percent: p2.percent,
          displayValue: p2.percent + '%',
          updatedAt: gasRows[i].dateDisplay || '-',
          unitCode: gasRows[i].id,
          thresholdWarn: 50,
          thresholdCrit: 30
        };
      }
    }
    if (gas1Item && gas2Item) break;
  }

  const list = [
    gwtItem || { key: 'gwt', label: 'Level Air GWT', source: 'UTILITY MALL', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
    recycleItem || { key: 'recycle', label: 'Tangki Recycle', source: 'UTILITY MALL', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
    hydrantItem || { key: 'hydrant_solar', label: 'Solar Hydrant Pump', source: 'HYDRANT', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
    bbmHarian || { key: 'genset_harian', label: 'BBM Harian Genset', source: 'GENSET', percent: null, displayValue: 'Belum ada input', updatedAt: '-', unitCode: 'GENSET', thresholdWarn: 60, thresholdCrit: 40 },
    bbmBulanan || { key: 'genset_bulanan', label: 'BBM Bulanan Genset', source: 'GENSET', percent: null, displayValue: 'Belum ada input', updatedAt: '-', unitCode: 'GENSET', thresholdWarn: 60, thresholdCrit: 40 }
  ];

  if (gas1Item) list.push(gas1Item);
  if (gas2Item) list.push(gas2Item);

  return list;
}

// ============================================================================
// 5. WRITE-BACK: UPDATE STATUS & TINDAK LANJUT COMPLAIN KE SPREADSHEET
// ============================================================================

/**
 * Memperbarui status & tindak lanjut complain di sheet COMPLAIN_TEMUAN
 * untuk SEMUA baris yang memiliki ID Complain yang sama (agar konsisten dengan AppSheet).
 */
function updateComplainStatus(payload) {
  if (!payload || !payload.id) {
    throw new Error('ID Complain tidak valid.');
  }

  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) {
    throw new Error('Spreadsheet sedang sibuk. Silakan coba lagi.');
  }

  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(CONFIG.SHEETS.COMPLAIN);
    if (!sh) throw new Error('Sheet COMPLAIN_TEMUAN tidak ditemukan.');

    const targetId = normalizeId_(payload.id);
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];

    const cId = findCol_(headers, ['id complain', 'id']);
    const cStatus = findCol_(headers, ['status', 'status complain']);
    const cAlasan = findCol_(headers, ['alasan belum done']);
    const cSerahShift = findCol_(headers, ['serah terima ke shift']);
    const cCatatanSerah = findCol_(headers, ['catatan serah terima']);
    const cJamSelesai = findCol_(headers, ['jam selesai']);
    const cTindakan = findCol_(headers, ['tindakan penyelesaian', 'tindakan']);

    if (cId === -1 || cStatus === -1) {
      throw new Error('Kolom ID Complain atau Status tidak ditemukan di sheet COMPLAIN_TEMUAN.');
    }

    const normalizedStatus = normalizeComplainStatus_(payload.status);
    let normalizedJamSelesai = '';
    if (payload.jamSelesai) {
      normalizedJamSelesai = parseTimeToHHMMSS_(payload.jamSelesai, payload.jamSelesai) || '';
    } else if (isStatusDone_(normalizedStatus)) {
      normalizedJamSelesai = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'HH:mm:ss');
    }

    let updatedRows = 0;
    if (lastRow >= 2) {
      const idDisplays = sh.getRange(2, cId + 1, lastRow - 1, 1).getDisplayValues();
      for (let i = 0; i < idDisplays.length; i++) {
        if (normalizeId_(idDisplays[i][0]) === targetId) {
          const rowNum = i + 2;
          sh.getRange(rowNum, cStatus + 1).setValue(normalizedStatus);
          if (cTindakan !== -1 && payload.tindakan !== undefined) {
            sh.getRange(rowNum, cTindakan + 1).setValue(String(payload.tindakan || '').trim());
          }
          if (cAlasan !== -1 && payload.alasanBelumDone !== undefined) {
            sh.getRange(rowNum, cAlasan + 1).setValue(isStatusDone_(normalizedStatus) ? '' : String(payload.alasanBelumDone || '').trim());
          }
          if (cSerahShift !== -1 && payload.serahTerimaShift !== undefined) {
            sh.getRange(rowNum, cSerahShift + 1).setValue(String(payload.serahTerimaShift || '').trim());
          }
          if (cCatatanSerah !== -1 && payload.catatanSerahTerima !== undefined) {
            sh.getRange(rowNum, cCatatanSerah + 1).setValue(String(payload.catatanSerahTerima || '').trim());
          }
          if (cJamSelesai !== -1 && normalizedJamSelesai) {
            const cellJam = sh.getRange(rowNum, cJamSelesai + 1);
            cellJam.setNumberFormat('HH:mm:ss');
            cellJam.setValue(normalizedJamSelesai);
          }
          updatedRows++;
        }
      }
    }

    // Jika tiket berasal dari INSPEKSI/REKAP SEMUA dan belum ada di COMPLAIN_TEMUAN, buat baris baru
    if (updatedRows === 0) {
      const todayParts = getTodayWitaParts_();
      const newRow = new Array(lastCol).fill('');
      const cDate = findCol_(headers, ['tanggal', 'tgl']);
      const cShift = findCol_(headers, ['shift pelapor', 'shift']);
      const cStaff = findCol_(headers, ['nama staff', 'nama_staff']);
      const cFungsi = findCol_(headers, ['jenis aktivitas', 'fungsi']);
      const cLok = findCol_(headers, ['lokasi/tenant', 'lokasi']);
      const cLantai = findCol_(headers, ['lantai/gedung', 'lantai']);
      const cTemuan = findCol_(headers, ['temuan/complain', 'temuan']);

      newRow[cId] = targetId;
      if (cDate !== -1) newRow[cDate] = new Date(todayParts.year, todayParts.month - 1, todayParts.day, 12, 0, 0);
      if (cShift !== -1) newRow[cShift] = payload.shift || '';
      if (cStaff !== -1) newRow[cStaff] = payload.staffDisplay || '';
      if (cFungsi !== -1) newRow[cFungsi] = payload.fungsi || '';
      if (cLok !== -1) newRow[cLok] = payload.lokasi || '';
      if (cLantai !== -1) newRow[cLantai] = payload.lantai || '';
      if (cTemuan !== -1) newRow[cTemuan] = payload.temuan || '';
      newRow[cStatus] = normalizedStatus;
      if (cAlasan !== -1) newRow[cAlasan] = isStatusDone_(normalizedStatus) ? '' : (payload.alasanBelumDone || '');
      if (cSerahShift !== -1) newRow[cSerahShift] = payload.serahTerimaShift || '';
      if (cCatatanSerah !== -1) newRow[cCatatanSerah] = payload.catatanSerahTerima || '';
      if (cTindakan !== -1) newRow[cTindakan] = payload.tindakan || '';

      sh.appendRow(newRow);
      const appendedRow = sh.getLastRow();
      if (cDate !== -1) sh.getRange(appendedRow, cDate + 1).setNumberFormat('dd/mm/yyyy');
      if (cJamSelesai !== -1 && normalizedJamSelesai) {
        const cellJam = sh.getRange(appendedRow, cJamSelesai + 1);
        cellJam.setNumberFormat('HH:mm:ss');
        cellJam.setValue(normalizedJamSelesai);
      }
      updatedRows = 1;
    }

    SpreadsheetApp.flush();
    clearDashboardCache_();
    return {
      ok: true,
      updatedRows: updatedRows,
      message: 'Complain ' + targetId + ' berhasil diperbarui (' + updatedRows + ' baris disinkronkan).',
      data: getDashboardData(true)
    };
  } finally {
    lock.releaseLock();
  }
}
