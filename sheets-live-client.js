/**
 * ============================================================================
 * NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING
 * Direct Browser Google Sheets Parallel Sync & Write-Back Client
 * (Untuk GitHub Pages / Hosting Statis 100% Gratis 24/7 tanpa Server Node.js)
 * Zona Waktu : Asia/Makassar (WITA / UTC+8)
 * ============================================================================
 */
(function (global) {
  'use strict';

  // Opsional: isi URL Web App Apps Script (/exec) di sini lalu commit ke GitHub
  // agar SELURUH perangkat (HP/Laptop) otomatis tersambung write-back tanpa setup manual!
  const DEFAULT_APPS_SCRIPT_URL = '';

  const SPREADSHEET_ID = '1vXKVv3U5PhGMDSSQ1BKaEpH_0xX2wv2Xm1XqLIryGDU';
  const APP_TITLE = 'NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING';
  const TIMEZONE = 'Asia/Makassar';
  const STORAGE_KEY_URL = 'nipah_apps_script_url_v2';

  const SHEET_TABS = [
    { key: 'REKAP_SEMUA', name: 'REKAP SEMUA', gid: '449646365', kind: 'rekap', defAct: null, defFn: null },
    { key: 'INSPEKSI', name: 'INSPEKSI', gid: '1037320155', kind: 'rekap', defAct: null, defFn: null },
    { key: 'COMPLAIN', name: 'COMPLAIN_TEMUAN', gid: '1855575384', kind: 'complain' },
    { key: 'UTILITY_CHILLER', name: 'UTILITY CHILLER', gid: '858293190', kind: 'spec', fn: 'UTILITY CHILLER' },
    { key: 'UTILITY_MALL', name: 'UTILITY MALL', gid: '1731455112', kind: 'spec', fn: 'UTILITY MALL' },
    { key: 'PUTR', name: 'PUTR', gid: '1719278117', kind: 'spec', fn: 'PUTR' },
    { key: 'GAS', name: 'GAS', gid: '1022352429', kind: 'spec', fn: 'GAS' },
    { key: 'HYDRANT', name: 'HYDRANT', gid: '1982304493', kind: 'spec', fn: 'HYDRANT' },
    { key: 'AC_DC', name: 'REKAP AC DAILY CHECK', gid: '551843075', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'AC' },
    { key: 'AC_PM', name: 'REKAP AC PM', gid: '1332539004', kind: 'rekap', defAct: 'PM', defFn: 'AC' },
    { key: 'ELEC_DC', name: 'REKAP ELECTRICAL DAILY CHECK', gid: '2076161632', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'ELECTRICAL' },
    { key: 'ELEC_PM', name: 'REKAP ELECTRICAL PM', gid: '1774324121', kind: 'rekap', defAct: 'PM', defFn: 'ELECTRICAL' },
    { key: 'PLUMB_ALL', name: 'REKAP PLUMBING & STP', gid: '2092902654', kind: 'rekap', defAct: null, defFn: 'PLUMBING & STP' },
    { key: 'PLUMB_DC', name: 'REKAP PLUMBING & STP DAILY CHECK', gid: '1960774247', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'PLUMBING & STP' },
    { key: 'PLUMB_PM', name: 'REKAP PLUMBING & STP PM', gid: '1608584993', kind: 'rekap', defAct: 'PM', defFn: 'PLUMBING & STP' },
    { key: 'GENSET_DC', name: 'REKAP GENSET DAILY CHECK', gid: '1462359089', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'GENSET' },
    { key: 'GENSET_PM', name: 'REKAP GENSET PM', gid: '1491349576', kind: 'rekap', defAct: 'PM', defFn: 'GENSET' },
    { key: 'GWT_DC', name: 'REKAP GWT', gid: '925538438', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'GWT' },
    { key: 'GWT_PM', name: 'REKAP GWT PM', gid: '1473908825', kind: 'rekap', defAct: 'PM', defFn: 'GWT' },
    { key: 'LIFT_DC', name: 'REKAP LIFT', gid: '2064333854', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'LIFT' },
    { key: 'LIFT_PM', name: 'REKAP LIFT PM', gid: '1429302145', kind: 'rekap', defAct: 'PM', defFn: 'LIFT' },
    { key: 'ESC_DC', name: 'REKAP ESCALATOR', gid: '1412514893', kind: 'rekap', defAct: 'DAILY CHECK', defFn: 'ESCALATOR' },
    { key: 'ESC_PM', name: 'REKAP ESCALATOR PM', gid: '7733406', kind: 'rekap', defAct: 'PM', defFn: 'ESCALATOR' },
    { key: 'DETAIL', name: 'inspeksi detail', gid: '558661802', kind: 'detail' }
  ];

  function getAppsScriptUrl() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_URL);
      if (saved && saved.trim()) return saved.trim();
    } catch (e) {}
    return DEFAULT_APPS_SCRIPT_URL;
  }

  function setAppsScriptUrl(url) {
    const clean = String(url || '').trim();
    try {
      if (clean) localStorage.setItem(STORAGE_KEY_URL, clean);
      else localStorage.removeItem(STORAGE_KEY_URL);
    } catch (e) {}
    return clean;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function getTodayWitaParts() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
    });
    const parts = {};
    fmt.formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
    const year = parseInt(parts.year, 10);
    const month = parseInt(parts.month, 10);
    const day = parseInt(parts.day, 10);
    const hh = parts.hour === '24' ? '00' : parts.hour;
    const mm = parts.minute;
    const ss = parts.second;
    return {
      year: year, month: month, day: day,
      iso: year + '-' + pad2(month) + '-' + pad2(day),
      display: pad2(day) + '/' + pad2(month) + '/' + year,
      time: hh + ':' + mm + ':' + ss,
      timestamp: pad2(day) + '/' + pad2(month) + '/' + year + ' ' + hh + ':' + mm + ':' + ss
    };
  }

  function isValidYMD(y, m, d) {
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
  }

  function dayStamp(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }

  function parseTimeToHHMMSS(rawStr) {
    const str = String(rawStr || '').trim();
    if (!str || str === '#ERROR!' || str === '-') return { value: '', fixed: false };

    const mJsDate = str.match(/^[A-Za-z]{3}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(20\d{2})\s+00:00:00/i);
    if (mJsDate) {
      const monMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
      const hh = parseInt(mJsDate[2], 10);
      const mm = monMap[mJsDate[1].toLowerCase()];
      const ss = parseInt(mJsDate[3], 10) % 100;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return { value: pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss), fixed: true };
      }
    }

    const m = str.match(/^(\d{1,2})\s*([:.,])\s*(\d{1,2})(?:\s*[:.,]\s*(\d{1,2}))?\s*(AM|PM)?$/i);
    if (!m) return { value: '', fixed: false };

    let hh = parseInt(m[1], 10);
    const sep = m[2];
    const mm = parseInt(m[3], 10);
    const ss = m[4] !== undefined ? parseInt(m[4], 10) : 0;
    const ampm = m[5] ? m[5].toUpperCase() : '';
    if (ampm === 'PM' && hh < 12) hh += 12;
    if (ampm === 'AM' && hh === 12) hh = 0;

    if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return { value: '', fixed: false };
    const normalized = pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
    return { value: normalized, fixed: sep !== ':' || m[4] === undefined || str !== normalized };
  }

  function parseAndFixDate(rawStr, refDayStamp, todayParts) {
    const str = String(rawStr || '').trim();
    if (!str || str === '#ERROR!' || str === '-') return null;

    const todayStamp = dayStamp(todayParts.year, todayParts.month, todayParts.day);
    const anchorStamp = refDayStamp || todayStamp;
    let y = 0, m = 0, d = 0, hadYearTypo = false, swapped = false;

    const isoM = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (isoM) {
      y = parseInt(isoM[1], 10); m = parseInt(isoM[2], 10); d = parseInt(isoM[3], 10);
      if (y < 2000) { y = todayParts.year; hadYearTypo = true; }
    } else {
      const slashM = str.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
      if (!slashM) return null;
      const p1 = parseInt(slashM[1], 10);
      const p2 = parseInt(slashM[2], 10);
      let py = parseInt(slashM[3], 10);
      if (py < 100) { py = 2000 + py; hadYearTypo = true; }
      else if (py < 2000) { py = todayParts.year; hadYearTypo = true; }
      y = py;

      if (p1 > 12 && p2 <= 12) { d = p1; m = p2; }
      else if (p2 > 12 && p1 <= 12) { d = p2; m = p1; swapped = true; }
      else { d = p1; m = p2; }
    }

    if (!isValidYMD(y, m, d)) {
      if (isValidYMD(y, d, m)) { const tmp = d; d = m; m = tmp; swapped = true; }
      else return null;
    }

    if (d >= 1 && d <= 12 && m >= 1 && m <= 12 && d !== m && isValidYMD(y, d, m)) {
      const currStamp = dayStamp(y, m, d);
      const swapStamp = dayStamp(y, d, m);
      const currFutureDays = currStamp - todayStamp;
      const swapFutureDays = swapStamp - todayStamp;
      const distCurrAnchor = Math.abs(currStamp - anchorStamp);
      const distSwapAnchor = Math.abs(swapStamp - anchorStamp);
      const distCurrToday = Math.abs(currStamp - todayStamp);
      const distSwapToday = Math.abs(swapStamp - todayStamp);

      if (currFutureDays > 2 && swapFutureDays <= 1 && distSwapToday < distCurrToday) {
        const tmp = d; d = m; m = tmp; swapped = true;
      } else if (distCurrToday > 30 && distCurrAnchor > 30 &&
                 swapFutureDays <= 2 && (distSwapToday <= 21 || distSwapAnchor <= 14)) {
        const tmp = d; d = m; m = tmp; swapped = true;
      }
    }

    return {
      year: y, month: m, day: d,
      iso: y + '-' + pad2(m) + '-' + pad2(d),
      display: pad2(d) + '/' + pad2(m) + '/' + y,
      fixed: hadYearTypo || swapped
    };
  }

  function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', inQuotes = false;
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\r') {
          if (i + 1 < len && text[i + 1] === '\n') i++;
          row.push(cell); rows.push(row); row = []; cell = '';
        } else if (ch === '\n') {
          row.push(cell); rows.push(row); row = []; cell = '';
        } else cell += ch;
      }
    }
    if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
    return rows;
  }

  function normalizeId(raw) { return String(raw || '').trim().toUpperCase().replace(/\s+/g, ' '); }
  function normalizeShift(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s || s === '-') return '';
    if (s.indexOf('1') !== -1) return 'SHIFT 1';
    if (s.indexOf('2') !== -1) return 'SHIFT 2';
    if (s.indexOf('3') !== -1) return 'SHIFT 3';
    return s;
  }
  function normalizeActivity(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s) return 'DAILY CHECK';
    if (s.indexOf('COMPLAIN') !== -1 || s.indexOf('TEMUAN') !== -1) return 'COMPLAIN';
    if (s === 'PM' || s.indexOf('PREVENTIVE') !== -1 || s.indexOf('PLAN PM') !== -1) return 'PM';
    if (s.indexOf('DAILY') !== -1 || s.indexOf('CHECK') !== -1) return 'DAILY CHECK';
    return s;
  }
  function normalizeFungsi(raw, fallbackId) {
    let s = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!s && fallbackId) s = String(fallbackId).replace(/\d+.*$/, '').trim().toUpperCase();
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
  function parseStaffList(raw) {
    const s = String(raw || '').trim();
    if (!s || s === '-') return [];
    const parts = s.split(/[,;&\/]+/);
    const seen = new Set(), list = [];
    for (let i = 0; i < parts.length; i++) {
      const clean = parts[i].trim().toUpperCase().replace(/\s+/g, ' ');
      if (clean && clean !== '-' && !seen.has(clean)) { seen.add(clean); list.push(clean); }
    }
    return list;
  }
  function mergeUniqueArray(baseArr, addArr) {
    const seen = new Set(baseArr), out = baseArr.slice();
    for (let i = 0; i < addArr.length; i++) {
      if (!seen.has(addArr[i])) { seen.add(addArr[i]); out.push(addArr[i]); }
    }
    return out;
  }
  function normalizeKondisi(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s) return '';
    if (s.indexOf('TIDAK') !== -1 || s === 'RUSAK' || s === 'NOK' || s === 'BURUK') return 'TIDAK BAIK';
    if (s.indexOf('KURANG') !== -1 || s.indexOf('PERLU') !== -1) return 'KURANG BAIK';
    if (s.indexOf('BAIK') !== -1 || s === 'OK' || s === 'NORMAL') return 'BAIK';
    return s;
  }
  function normalizeComplainStatus(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (!s) return 'BELUM DONE';
    if (s === 'DONE' || s === 'SELESAI' || s === 'CLOSED' || s === 'OK') return s === 'SELESAI' ? 'SELESAI' : 'DONE';
    if (s.indexOf('BELUM') !== -1 || s.indexOf('OPEN') !== -1 || s.indexOf('PROSES') !== -1 || s.indexOf('PENDING') !== -1) return 'BELUM DONE';
    return s;
  }
  function isStatusDone(status) {
    const s = String(status || '').trim().toUpperCase();
    return s === 'DONE' || s === 'SELESAI' || s === 'CLOSED';
  }
  function parsePercentValue(raw) {
    const str = String(raw === null || raw === undefined ? '' : raw).trim();
    if (!str || str === '-') return { percent: null, rawText: '' };
    const numMatch = str.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      const num = parseFloat(numMatch[1]);
      if (!isNaN(num)) return { percent: Math.max(0, Math.min(100, Math.round(num * 10) / 10)), rawText: str };
    }
    const up = str.toUpperCase();
    if (up.indexOf('PENUH') !== -1 || up.indexOf('FULL') !== -1) return { percent: 100, rawText: str };
    if (up.indexOf('NORMAL') !== -1 || up.indexOf('BAIK') !== -1 || up.indexOf('CUKUP') !== -1) return { percent: 75, rawText: str };
    if (up.indexOf('SEDANG') !== -1 || up.indexOf('SETENGAH') !== -1) return { percent: 50, rawText: str };
    if (up.indexOf('KURANG') !== -1 || up.indexOf('RENDAH') !== -1 || up.indexOf('LOW') !== -1) return { percent: 25, rawText: str };
    if (up.indexOf('HABIS') !== -1 || up.indexOf('KOSONG') !== -1 || up.indexOf('KRITIS') !== -1) return { percent: 5, rawText: str };
    return { percent: null, rawText: str };
  }
  function findCol(headers, candidates) {
    const low = headers.map(function (h) { return String(h || '').trim().toLowerCase(); });
    for (let i = 0; i < candidates.length; i++) {
      const idx = low.indexOf(candidates[i].toLowerCase());
      if (idx !== -1) return idx;
    }
    for (let i = 0; i < candidates.length; i++) {
      const lc = candidates[i].toLowerCase();
      for (let j = 0; j < low.length; j++) {
        if (low[j] && low[j].indexOf(lc) !== -1) return j;
      }
    }
    return -1;
  }

  async function fetchTabCsv(tab) {
    const url = 'https://docs.google.com/spreadsheets/d/' + SPREADSHEET_ID + '/gviz/tq?tqx=out:csv&gid=' + tab.gid + '&_=' + Date.now();
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      const rows = parseCsv(text);
      if (!rows.length) return { tab: tab, headers: [], rows: [] };
      return { tab: tab, headers: rows[0].map(function (h) { return String(h || '').trim(); }), rows: rows.slice(1) };
    } catch (err) {
      return { tab: tab, headers: [], rows: [], error: err && err.message ? err.message : String(err) };
    }
  }

  async function fetchLiveDashboardDirect() {
    const t0 = Date.now();
    const todayParts = getTodayWitaParts();
    const todayStamp = dayStamp(todayParts.year, todayParts.month, todayParts.day);
    const nowMs = Date.now();

    const fetchedList = await Promise.all(SHEET_TABS.map(fetchTabCsv));
    const byKey = {};
    let tabsOk = 0;
    fetchedList.forEach(function (item) {
      byKey[item.tab.key] = item;
      if (!item.error) tabsOk++;
    });

    if (tabsOk === 0) {
      throw new Error('Tidak dapat terhubung ke Google Sheets. Periksa koneksi internet atau akses berbagi spreadsheet.');
    }

    const inspectionMap = Object.create(null);
    const complainMap = Object.create(null);
    const gensetFuelEvents = [];
    const anomalies = { dateFixes: [], timeFixes: [] };
    const seenAnomaly = new Set();

    function recordAnomaly(kind, id, sheetName, fromVal, toVal) {
      const k = kind + '|' + id + '|' + fromVal + '|' + toVal;
      if (seenAnomaly.has(k)) return;
      seenAnomaly.add(k);
      const list = kind === 'date' ? anomalies.dateFixes : anomalies.timeFixes;
      if (list.length < 30) list.push({ id: id, sheet: sheetName, from: fromVal, to: toVal });
    }

    function upsertInspection(rec) {
      const idKey = normalizeId(rec.id);
      if (!idKey) return;
      if (!inspectionMap[idKey]) {
        inspectionMap[idKey] = {
          id: idKey, dateIso: rec.dateIso || '', dateDisplay: rec.dateDisplay || '',
          time: rec.time || '', shift: rec.shift || '',
          activity: rec.activity || 'DAILY CHECK', fungsi: rec.fungsi || 'LAINNYA',
          unit: rec.unit || '', lokasi: rec.lokasi || '',
          staffList: rec.staffList || [], catatan: rec.catatan || '',
          sourceSheet: rec.sourceSheet || '', items: [], _itemKeys: Object.create(null),
          fuelDaily: rec.fuelDaily || '', fuelMonthly: rec.fuelMonthly || ''
        };
      }
      const target = inspectionMap[idKey];
      if (!target.dateIso && rec.dateIso) { target.dateIso = rec.dateIso; target.dateDisplay = rec.dateDisplay; }
      if (!target.time && rec.time) target.time = rec.time;
      if (!target.shift && rec.shift) target.shift = rec.shift;
      if ((!target.activity || target.activity === 'DAILY CHECK') && rec.activity && rec.activity !== 'DAILY CHECK') target.activity = rec.activity;
      if ((!target.fungsi || target.fungsi === 'LAINNYA') && rec.fungsi && rec.fungsi !== 'LAINNYA') target.fungsi = rec.fungsi;
      if (!target.unit && rec.unit) target.unit = rec.unit;
      if (!target.lokasi && rec.lokasi) target.lokasi = rec.lokasi;
      if (!target.catatan && rec.catatan) target.catatan = rec.catatan;
      if (rec.staffList && rec.staffList.length) target.staffList = mergeUniqueArray(target.staffList, rec.staffList);
      if (!target.fuelDaily && rec.fuelDaily) target.fuelDaily = rec.fuelDaily;
      if (!target.fuelMonthly && rec.fuelMonthly) target.fuelMonthly = rec.fuelMonthly;

      if (rec.isDetailItem && (rec.itemName || rec.detailId)) {
        const kondisi = normalizeKondisi(rec.kondisi) || 'BELUM DIISI';
        const cleanName = String(rec.itemName || '').trim() || '(Item Pemeriksaan)';
        const itemKey = rec.detailId ? 'DID::' + normalizeId(rec.detailId) : cleanName.toUpperCase() + '||' + kondisi;
        if (!target._itemKeys[itemKey]) {
          target._itemKeys[itemKey] = true;
          target.items.push({
            detailId: rec.detailId ? String(rec.detailId).trim() : '',
            item: cleanName, kondisi: kondisi,
            catatan: String(rec.itemCatatan || '').trim(),
            statusCek: String(rec.statusCek || '').trim()
          });
        }
      }
    }

    function ingestRekap(key) {
      const ds = byKey[key];
      if (!ds || !ds.rows.length) return;
      const h = ds.headers, sheetName = ds.tab.name, defAct = ds.tab.defAct, defFn = ds.tab.defFn;
      const cDate = findCol(h, ['tanggal', 'tgl', 'date']);
      const cId = findCol(h, ['id', 'id inspeksi']);
      const cStaff = findCol(h, ['nama_staff', 'nama staff', 'operator', 'staff']);
      const cShift = findCol(h, ['shift']);
      const cAkt = findCol(h, ['aktivitas']);
      const cJakt = findCol(h, ['jenis aktivitas', 'kategori', 'fungsi']);
      const cUnit = findCol(h, ['unit', 'lokasi/tenant']);
      const cLok = findCol(h, ['lokasi', 'lantai/gedung']);
      const cJam = findCol(h, ['jam mulai', 'jam', 'waktu']);
      const cCat = findCol(h, ['catatan']);
      const cFuelDay = findCol(h, ['level bahan bakar harian', 'bbm harian']);
      const cFuelMon = findCol(h, ['level bahan bakar bulanan', 'bbm bulanan']);

      let lastCtx = null;
      for (let i = 0; i < ds.rows.length; i++) {
        const row = ds.rows[i];
        const idKey = normalizeId(cId !== -1 ? row[cId] : '');
        if (!idKey) continue;

        const rawDate = cDate !== -1 ? row[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
        if (parsedDate && parsedDate.fixed) recordAnomaly('date', idKey, sheetName, rawDate, parsedDate.display);

        const rawJam = cJam !== -1 ? row[cJam] : '';
        const parsedTime = rawJam ? parseTimeToHHMMSS(rawJam) : { value: '', fixed: false };
        if (parsedTime.value && parsedTime.fixed) recordAnomaly('time', idKey, sheetName, rawJam, parsedTime.value);

        const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
        const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
        const rawAkt = cAkt !== -1 ? row[cAkt] : '';
        const rawJakt = cJakt !== -1 ? row[cJakt] : '';
        const unit = cUnit !== -1 ? String(row[cUnit] || '').trim() : '';
        const lokasi = cLok !== -1 ? String(row[cLok] || '').trim() : '';
        const catatan = cCat !== -1 ? String(row[cCat] || '').trim() : '';
        const fuelDaily = cFuelDay !== -1 ? String(row[cFuelDay] || '').trim() : '';
        const fuelMonthly = cFuelMon !== -1 ? String(row[cFuelMon] || '').trim() : '';

        const ctx = {
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime.value || '',
          staffList: staffList, shift: shift,
          activity: rawAkt ? normalizeActivity(rawAkt) : (defAct || ''),
          fungsi: rawJakt ? normalizeFungsi(rawJakt, idKey) : (defFn || normalizeFungsi('', idKey)),
          unit: unit, lokasi: lokasi
        };
        if (lastCtx && lastCtx.idKey === idKey) {
          if (!ctx.dateIso) { ctx.dateIso = lastCtx.dateIso; ctx.dateDisplay = lastCtx.dateDisplay; }
          if (!ctx.time) ctx.time = lastCtx.time;
          if (!ctx.staffList.length) ctx.staffList = lastCtx.staffList;
          if (!ctx.shift) ctx.shift = lastCtx.shift;
          if (!ctx.activity) ctx.activity = lastCtx.activity;
          if (!ctx.fungsi || ctx.fungsi === 'LAINNYA') ctx.fungsi = lastCtx.fungsi;
          if (!ctx.unit) ctx.unit = lastCtx.unit;
          if (!ctx.lokasi) ctx.lokasi = lastCtx.lokasi;
        } else if (!ctx.activity) {
          ctx.activity = defAct || 'DAILY CHECK';
        }
        lastCtx = Object.assign({ idKey: idKey }, ctx);

        if (fuelDaily || fuelMonthly) {
          gensetFuelEvents.push({
            id: idKey, dateIso: ctx.dateIso, dateDisplay: ctx.dateDisplay,
            unit: ctx.unit || 'GENSET', fuelDaily: fuelDaily, fuelMonthly: fuelMonthly, rowIdx: i
          });
        }
        upsertInspection({
          id: idKey, dateIso: ctx.dateIso, dateDisplay: ctx.dateDisplay, time: ctx.time,
          shift: ctx.shift, activity: ctx.activity, fungsi: ctx.fungsi, unit: ctx.unit,
          lokasi: ctx.lokasi, staffList: ctx.staffList, catatan: catatan,
          fuelDaily: fuelDaily, fuelMonthly: fuelMonthly, sourceSheet: sheetName
        });
      }
    }

    ['REKAP_SEMUA', 'GENSET_DC', 'GENSET_PM', 'AC_DC', 'AC_PM', 'ELEC_DC', 'ELEC_PM',
     'PLUMB_ALL', 'PLUMB_DC', 'PLUMB_PM', 'GWT_DC', 'GWT_PM', 'LIFT_DC', 'LIFT_PM',
     'ESC_DC', 'ESC_PM', 'INSPEKSI'].forEach(ingestRekap);

    // Item Pemeriksaan eksklusif dari sheet "inspeksi detail"
    const detailDs = byKey.DETAIL;
    if (detailDs && detailDs.rows.length) {
      const dh = detailDs.headers;
      const dcRowId = findCol(dh, ['id']);
      const dcId = findCol(dh, ['id_inspeksi', 'id inspeksi']);
      const dcItem = findCol(dh, ['item pemeriksaan', 'item']);
      const dcKond = findCol(dh, ['kondisi']);
      const dcKat = findCol(dh, ['kategori', 'jenis aktivitas']);
      const dcAkt = findCol(dh, ['aktivitas']);
      const dcCat = findCol(dh, ['catatan']);
      for (let i = 0; i < detailDs.rows.length; i++) {
        const row = detailDs.rows[i];
        const idKey = normalizeId(dcId !== -1 ? row[dcId] : '');
        if (!idKey) continue;
        const detailId = dcRowId !== -1 && row[dcRowId] ? String(row[dcRowId]).trim() : (idKey + '-R' + (i + 2));
        upsertInspection({
          id: idKey,
          activity: dcAkt !== -1 && row[dcAkt] ? normalizeActivity(row[dcAkt]) : '',
          fungsi: dcKat !== -1 && row[dcKat] ? normalizeFungsi(row[dcKat], idKey) : normalizeFungsi('', idKey),
          isDetailItem: true, detailId: detailId,
          itemName: dcItem !== -1 ? String(row[dcItem] || '').trim() : '',
          kondisi: dcKond !== -1 ? String(row[dcKond] || '').trim() : '',
          itemCatatan: dcCat !== -1 ? String(row[dcCat] || '').trim() : '',
          sourceSheet: 'inspeksi detail'
        });
      }
    }

    function readSpecialized(key, mapper) {
      const ds = byKey[key];
      if (!ds || !ds.rows.length) return [];
      const h = ds.headers, sheetName = ds.tab.name, fn = ds.tab.fn;
      const cDate = findCol(h, ['tanggal', 'tgl']);
      const cId = findCol(h, ['id']);
      const cStaff = findCol(h, ['operator', 'nama_staff', 'nama staff']);
      const cShift = findCol(h, ['shift']);
      const cAkt = findCol(h, ['aktivitas']);
      const cUnit = findCol(h, ['unit', 'lokasi']);
      const cJam = findCol(h, ['jam', 'jam mulai']);
      const byId = Object.create(null), ordered = [];

      for (let i = 0; i < ds.rows.length; i++) {
        const row = ds.rows[i];
        const idKey = normalizeId(cId !== -1 ? row[cId] : '');
        if (!idKey) continue;

        const rawDate = cDate !== -1 ? row[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
        if (parsedDate && parsedDate.fixed) recordAnomaly('date', idKey, sheetName, rawDate, parsedDate.display);

        const rawJam = cJam !== -1 ? row[cJam] : '';
        const parsedTime = rawJam ? parseTimeToHHMMSS(rawJam) : { value: '', fixed: false };
        if (parsedTime.value && parsedTime.fixed) recordAnomaly('time', idKey, sheetName, rawJam, parsedTime.value);

        const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
        const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
        const activity = cAkt !== -1 ? normalizeActivity(row[cAkt]) : 'DAILY CHECK';
        const unit = cUnit !== -1 ? String(row[cUnit] || '').trim() : '';
        const extra = mapper ? mapper(row, h) : {};

        upsertInspection({
          id: idKey, dateIso: parsedDate ? parsedDate.iso : '', dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime.value || '', shift: shift, activity: activity, fungsi: fn,
          unit: unit, lokasi: extra.lokasi || unit, staffList: staffList,
          catatan: extra.summaryText || '', sourceSheet: sheetName
        });

        if (!byId[idKey]) {
          byId[idKey] = Object.assign({
            id: idKey, dateIso: parsedDate ? parsedDate.iso : '', dateDisplay: parsedDate ? parsedDate.display : '',
            time: parsedTime.value || '', shift: shift, activity: activity, fungsi: fn,
            unit: unit, staffList: staffList, staffDisplay: staffList.join(', '), rowCount: 1, _order: i
          }, extra);
          ordered.push(idKey);
        } else {
          const ex = byId[idKey];
          ex.rowCount++;
          ex.staffList = mergeUniqueArray(ex.staffList, staffList);
          ex.staffDisplay = ex.staffList.join(', ');
          if (parsedDate && (!ex.dateIso || parsedDate.iso >= ex.dateIso)) { ex.dateIso = parsedDate.iso; ex.dateDisplay = parsedDate.display; }
          if (parsedTime.value) ex.time = parsedTime.value;
          if (unit && ex.unit.indexOf(unit) === -1) ex.unit = ex.unit ? ex.unit + ' / ' + unit : unit;
          Object.keys(extra).forEach(function (k) {
            if (extra[k] !== '' && extra[k] !== null && extra[k] !== undefined) ex[k] = extra[k];
          });
        }
      }
      return ordered.map(function (k) { return byId[k]; }).sort(function (a, b) {
        return b.dateIso !== a.dateIso ? b.dateIso.localeCompare(a.dateIso) : b._order - a._order;
      });
    }

    const gasRows = readSpecialized('GAS', function (row, h) {
      const iS = findCol(h, ['suhu vapor', 'suhu']), iT = findCol(h, ['tekanan supply', 'tekanan']);
      const iV1 = findCol(h, ['volume tangki gas 1', 'tangki gas 1']), iV2 = findCol(h, ['volume tangki gas 2', 'tangki gas 2']);
      const v1 = iV1 !== -1 ? String(row[iV1] || '').trim() : '', v2 = iV2 !== -1 ? String(row[iV2] || '').trim() : '';
      return { suhuVapor: iS !== -1 ? String(row[iS] || '').trim() : '', tekananSupply: iT !== -1 ? String(row[iT] || '').trim() : '', volumeGas1: v1, volumeGas2: v2, summaryText: 'Gas Tangki 1: ' + (v1 || '-') + ' | Tangki 2: ' + (v2 || '-') };
    });
    const hydrantRows = readSpecialized('HYDRANT', function (row, h) {
      const iT = findCol(h, ['tekanan']), iA = findCol(h, ['kondisi aki', 'aki']), iS = findCol(h, ['level solar', 'solar']);
      const sol = iS !== -1 ? String(row[iS] || '').trim() : '';
      return { tekanan: iT !== -1 ? String(row[iT] || '').trim() : '', kondisiAki: iA !== -1 ? String(row[iA] || '').trim() : '', levelSolar: sol, summaryText: 'Tekanan: ' + (iT !== -1 ? row[iT] || '-' : '-') + ' | Solar: ' + (sol || '-') };
    });
    const utilityMallRows = readSpecialized('UTILITY_MALL', function (row, h) {
      const iP = findCol(h, ['meteran pdam', 'pdam']), iB = findCol(h, ['meteran pln (bp)', 'pln (bp)']);
      const iL = findCol(h, ['meteran pln (lbp)', 'pln (lbp)']), iTo = findCol(h, ['meteran pln (total)', 'pln (total)']);
      const iK = findCol(h, ['meteran pln (kvar)', 'kvar']), iG = findCol(h, ['gwt']), iR = findCol(h, ['tangki recycle', 'recycle']);
      const gwt = iG !== -1 ? String(row[iG] || '').trim() : '', rec = iR !== -1 ? String(row[iR] || '').trim() : '';
      return { pdam: iP !== -1 ? String(row[iP] || '').trim() : '', plnBp: iB !== -1 ? String(row[iB] || '').trim() : '', plnLbp: iL !== -1 ? String(row[iL] || '').trim() : '', plnTotal: iTo !== -1 ? String(row[iTo] || '').trim() : '', plnKvar: iK !== -1 ? String(row[iK] || '').trim() : '', gwt: gwt, recycle: rec, summaryText: 'GWT: ' + (gwt || '-') + ' | Recycle: ' + (rec || '-') };
    });
    const utilityChillerRows = readSpecialized('UTILITY_CHILLER', function (row, h) {
      const iL = findCol(h, ['lokasi']), iP = findCol(h, ['kwh plts', 'plts']), iCt = findCol(h, ['kwh cooling tower', 'cooling tower']), iCh = findCol(h, ['kwh chiller', 'chiller']);
      const p = iP !== -1 ? String(row[iP] || '').trim() : '', c = iCh !== -1 ? String(row[iCh] || '').trim() : '';
      return { lokasi: iL !== -1 ? String(row[iL] || '').trim() : '', kwhPlts: p, kwhCoolingTower: iCt !== -1 ? String(row[iCt] || '').trim() : '', kwhChiller: c, summaryText: 'PLTS: ' + (p || '-') + ' | Chiller: ' + (c || '-') };
    });
    const putrRows = readSpecialized('PUTR', function (row, h) {
      const iR = findCol(h, ['r (a)']), iS = findCol(h, ['s (a)']), iT = findCol(h, ['t (a)']);
      const iCr = findCol(h, ['cf (r)']), iCs = findCol(h, ['cf (s)']), iCt = findCol(h, ['cf (t)']);
      const rA = iR !== -1 ? String(row[iR] || '').trim() : '', sA = iS !== -1 ? String(row[iS] || '').trim() : '', tA = iT !== -1 ? String(row[iT] || '').trim() : '';
      return { rAmp: rA, sAmp: sA, tAmp: tA, cfR: iCr !== -1 ? String(row[iCr] || '').trim() : '', cfS: iCs !== -1 ? String(row[iCs] || '').trim() : '', cfT: iCt !== -1 ? String(row[iCt] || '').trim() : '', summaryText: 'R/S/T: ' + (rA || '-') + '/' + (sA || '-') + '/' + (tA || '-') + ' A' };
    });

    // COMPLAIN_TEMUAN (1 ID Unik = 1 Tiket)
    const compDs = byKey.COMPLAIN;
    if (compDs && compDs.rows.length) {
      const h = compDs.headers;
      const cId = findCol(h, ['id complain', 'id']), cWo = findCol(h, ['id wo sebelumnya', 'wo sebelumnya']);
      const cDate = findCol(h, ['tanggal', 'tgl']), cShift = findCol(h, ['shift pelapor', 'shift']);
      const cStaff = findCol(h, ['nama staff', 'nama_staff', 'staff']), cFn = findCol(h, ['jenis aktivitas', 'fungsi', 'kategori']);
      const cLok = findCol(h, ['lokasi/tenant', 'lokasi']), cLan = findCol(h, ['lantai/gedung', 'lantai']);
      const cJM = findCol(h, ['jam mulai', 'jam']), cTem = findCol(h, ['temuan/complain', 'temuan']);
      const cJC = findCol(h, ['jenis complain']), cSt = findCol(h, ['status', 'status complain']);
      const cAl = findCol(h, ['alasan belum done']), cSS = findCol(h, ['serah terima ke shift']);
      const cCS = findCol(h, ['catatan serah terima']), cJS = findCol(h, ['jam selesai']), cTin = findCol(h, ['tindakan penyelesaian', 'tindakan']);

      for (let i = 0; i < compDs.rows.length; i++) {
        const row = compDs.rows[i];
        const idKey = normalizeId(cId !== -1 ? row[cId] : '');
        if (!idKey) continue;
        const rawDate = cDate !== -1 ? row[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
        if (parsedDate && parsedDate.fixed) recordAnomaly('date', idKey, 'COMPLAIN_TEMUAN', rawDate, parsedDate.display);

        const rawJM = cJM !== -1 ? row[cJM] : '';
        const pJM = parseTimeToHHMMSS(rawJM);
        if (pJM.value && pJM.fixed) recordAnomaly('time', idKey, 'COMPLAIN_TEMUAN', rawJM, pJM.value);
        const jamMulai = pJM.value || String(rawJM || '').trim();

        const rawJS = cJS !== -1 ? row[cJS] : '';
        const pJS = parseTimeToHHMMSS(rawJS);
        if (pJS.value && pJS.fixed) recordAnomaly('time', idKey, 'COMPLAIN_TEMUAN', rawJS, pJS.value);
        const jamSelesai = pJS.value || String(rawJS || '').trim();

        const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
        const status = cSt !== -1 ? normalizeComplainStatus(row[cSt]) : 'BELUM DONE';
        const fungsi = cFn !== -1 ? normalizeFungsi(row[cFn], idKey) : normalizeFungsi('', idKey);
        const woPrev = cWo !== -1 ? String(row[cWo] || '').trim() : '';
        const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
        const lokasi = cLok !== -1 ? String(row[cLok] || '').trim() : '';
        const lantai = cLan !== -1 ? String(row[cLan] || '').trim() : '';
        const temuan = cTem !== -1 ? String(row[cTem] || '').trim() : '';
        const jenisComplain = cJC !== -1 ? String(row[cJC] || '').trim() : '';
        const alasan = cAl !== -1 ? String(row[cAl] || '').trim() : '';
        const serahShift = cSS !== -1 ? normalizeShift(row[cSS]) : '';
        const catatanSerah = cCS !== -1 ? String(row[cCS] || '').trim() : '';
        const tindakan = cTin !== -1 ? String(row[cTin] || '').trim() : '';

        if (!complainMap[idKey]) {
          complainMap[idKey] = {
            id: idKey, woSebelumnya: woPrev, dateIso: parsedDate ? parsedDate.iso : '', dateDisplay: parsedDate ? parsedDate.display : '',
            shift: shift, staffList: staffList, fungsi: fungsi, lokasi: lokasi, lantai: lantai,
            jamMulai: jamMulai, temuan: temuan, jenisComplain: jenisComplain, status: status, isDone: isStatusDone(status),
            alasanBelumDone: alasan, serahTerimaShift: serahShift, catatanSerahTerima: catatanSerah,
            jamSelesai: jamSelesai, tindakan: tindakan, rowNumbers: [i + 2], canEdit: true, _order: i
          };
        } else {
          const cur = complainMap[idKey];
          cur.rowNumbers.push(i + 2);
          cur.staffList = mergeUniqueArray(cur.staffList, staffList);
          if (!cur.woSebelumnya && woPrev) cur.woSebelumnya = woPrev;
          if (!cur.dateIso && parsedDate) { cur.dateIso = parsedDate.iso; cur.dateDisplay = parsedDate.display; }
          if (!cur.shift && shift) cur.shift = shift;
          if ((!cur.fungsi || cur.fungsi === 'LAINNYA') && fungsi) cur.fungsi = fungsi;
          if (!cur.lokasi && lokasi) cur.lokasi = lokasi;
          if (!cur.lantai && lantai) cur.lantai = lantai;
          if (!cur.jamMulai && jamMulai) cur.jamMulai = jamMulai;
          if (!cur.temuan && temuan) cur.temuan = temuan;
          if (!cur.jenisComplain && jenisComplain) cur.jenisComplain = jenisComplain;
          if (!cur.isDone && isStatusDone(status)) { cur.status = status; cur.isDone = true; }
          if (!cur.alasanBelumDone && alasan) cur.alasanBelumDone = alasan;
          if (!cur.serahTerimaShift && serahShift) cur.serahTerimaShift = serahShift;
          if (!cur.catatanSerahTerima && catatanSerah) cur.catatanSerahTerima = catatanSerah;
          if (!cur.jamSelesai && jamSelesai) cur.jamSelesai = jamSelesai;
          if (!cur.tindakan && tindakan) cur.tindakan = tindakan;
        }
      }
    }

    const inspections = [];
    const complainIdsInSheet = new Set(Object.keys(complainMap));
    Object.keys(inspectionMap).forEach(function (idKey) {
      const rec = inspectionMap[idKey];
      let baik = 0, kurang = 0, tidak = 0, belum = 0;
      rec.items.forEach(function (it) {
        if (it.kondisi === 'TIDAK BAIK') tidak++;
        else if (it.kondisi === 'KURANG BAIK') kurang++;
        else if (it.kondisi === 'BAIK') baik++;
        else belum++;
      });
      delete rec._itemKeys;
      rec.staffDisplay = rec.staffList.join(', ');
      rec.itemSummary = { total: rec.items.length, baik: baik, kurangBaik: kurang, tidakBaik: tidak, belumDiisi: belum };

      if (rec.activity === 'COMPLAIN' && !complainIdsInSheet.has(idKey)) {
        complainMap[idKey] = {
          id: idKey, woSebelumnya: '', dateIso: rec.dateIso, dateDisplay: rec.dateDisplay,
          shift: rec.shift, staffList: rec.staffList, fungsi: rec.fungsi,
          lokasi: rec.unit || rec.lokasi, lantai: rec.lokasi, jamMulai: rec.time,
          temuan: rec.catatan || (rec.items[0] ? rec.items[0].item : 'Temuan Inspeksi'),
          jenisComplain: '', status: 'BELUM DONE', isDone: false,
          alasanBelumDone: '', serahTerimaShift: '', catatanSerahTerima: '',
          jamSelesai: '', tindakan: '', rowNumbers: [], canEdit: true, _order: 99999
        };
      }
      inspections.push(rec);
    });
    inspections.sort(function (a, b) {
      return b.dateIso !== a.dateIso ? (b.dateIso || '').localeCompare(a.dateIso || '') : (b.time || '').localeCompare(a.time || '');
    });

    const complains = Object.keys(complainMap).map(function (idKey) {
      const c = complainMap[idKey];
      c.staffDisplay = c.staffList.join(', ');
      c.isHandover = !!(c.woSebelumnya && c.woSebelumnya !== '-');
      let ageHours = 0;
      if (c.dateIso) {
        const parts = c.dateIso.split('-').map(Number);
        const tParts = (c.jamMulai || '08:00:00').split(':').map(Number);
        const dtMs = Date.UTC(parts[0], parts[1] - 1, parts[2], (tParts[0] || 8) - 8, tParts[1] || 0, tParts[2] || 0);
        ageHours = Math.max(0, Math.round(((nowMs - dtMs) / 3600000) * 10) / 10);
      }
      c.ageHours = ageHours;
      c.overdue24h = !c.isDone && ageHours > 24;
      return c;
    }).sort(function (a, b) {
      return b.dateIso !== a.dateIso ? (b.dateIso || '').localeCompare(a.dateIso || '') : (b._order || 0) - (a._order || 0);
    });

    const tankFuel = buildTankFuel(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows);

    return {
      meta: {
        appTitle: APP_TITLE,
        spreadsheetId: SPREADSHEET_ID,
        timezone: TIMEZONE,
        todayIso: todayParts.iso,
        todayDisplay: todayParts.display,
        syncedAt: todayParts.timestamp,
        latencyMs: Date.now() - t0,
        tabsLoaded: tabsOk,
        tabsTotal: SHEET_TABS.length,
        writeBackReady: !!getAppsScriptUrl(),
        directMode: true,
        anomalies: anomalies
      },
      inspections: inspections,
      complains: complains,
      tankFuel: tankFuel,
      specialized: {
        gas: gasRows, hydrant: hydrantRows, utilityMall: utilityMallRows,
        utilityChiller: utilityChillerRows, putr: putrRows
      }
    };
  }

  function buildTankFuel(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows) {
    let gwt = null, rec = null, hyd = null, day = null, mon = null, g1 = null, g2 = null;
    for (let i = 0; i < utilityMallRows.length; i++) {
      const r = utilityMallRows[i];
      if (!gwt) {
        const p = parsePercentValue(r.gwt);
        if (p.percent !== null) gwt = { key: 'gwt', label: 'Level Air GWT', source: 'UTILITY MALL', percent: p.percent, displayValue: r.gwt || (p.percent + '%'), updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40 };
      }
      if (!rec) {
        const p = parsePercentValue(r.recycle);
        if (p.percent !== null) rec = { key: 'recycle', label: 'Tangki Recycle', source: 'UTILITY MALL', percent: p.percent, displayValue: r.recycle || (p.percent + '%'), updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40 };
      }
      if (gwt && rec) break;
    }
    for (let i = 0; i < hydrantRows.length; i++) {
      const r = hydrantRows[i];
      const p = parsePercentValue(r.levelSolar);
      if (p.percent !== null || r.levelSolar) {
        hyd = { key: 'hydrant_solar', label: 'Solar Hydrant Pump', source: 'HYDRANT', percent: p.percent !== null ? p.percent : 0, displayValue: r.levelSolar || (p.percent + '%'), updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40 };
        break;
      }
    }
    gensetFuelEvents.sort(function (a, b) {
      return b.dateIso !== a.dateIso ? (b.dateIso || '').localeCompare(a.dateIso || '') : (b.rowIdx || 0) - (a.rowIdx || 0);
    });
    for (let i = 0; i < gensetFuelEvents.length; i++) {
      const ev = gensetFuelEvents[i];
      if (!day && ev.fuelDaily) {
        const p = parsePercentValue(ev.fuelDaily);
        day = { key: 'genset_harian', label: 'BBM Harian Genset', source: 'GENSET', percent: p.percent, displayValue: ev.fuelDaily, updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40 };
      }
      if (!mon && ev.fuelMonthly) {
        const p = parsePercentValue(ev.fuelMonthly);
        mon = { key: 'genset_bulanan', label: 'BBM Bulanan Genset', source: 'GENSET', percent: p.percent, displayValue: ev.fuelMonthly, updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40 };
      }
      if (day && mon) break;
    }
    for (let i = 0; i < gasRows.length; i++) {
      const r = gasRows[i];
      if (!g1 && r.volumeGas1) {
        const p = parsePercentValue(r.volumeGas1);
        if (p.percent !== null) g1 = { key: 'gas_1', label: 'Tangki Gas Central 1', source: 'GAS', percent: p.percent, displayValue: p.percent + '%', updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 50, thresholdCrit: 30 };
      }
      if (!g2 && r.volumeGas2) {
        const p = parsePercentValue(r.volumeGas2);
        if (p.percent !== null) g2 = { key: 'gas_2', label: 'Tangki Gas Central 2', source: 'GAS', percent: p.percent, displayValue: p.percent + '%', updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 50, thresholdCrit: 30 };
      }
      if (g1 && g2) break;
    }
    const list = [
      gwt || { key: 'gwt', label: 'Level Air GWT', source: 'UTILITY MALL', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
      rec || { key: 'recycle', label: 'Tangki Recycle', source: 'UTILITY MALL', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
      hyd || { key: 'hydrant_solar', label: 'Solar Hydrant Pump', source: 'HYDRANT', percent: null, displayValue: 'Belum ada data', updatedAt: '-', unitCode: '-', thresholdWarn: 60, thresholdCrit: 40 },
      day || { key: 'genset_harian', label: 'BBM Harian Genset', source: 'GENSET', percent: null, displayValue: 'Belum ada input', updatedAt: '-', unitCode: 'GENSET', thresholdWarn: 60, thresholdCrit: 40 },
      mon || { key: 'genset_bulanan', label: 'BBM Bulanan Genset', source: 'GENSET', percent: null, displayValue: 'Belum ada input', updatedAt: '-', unitCode: 'GENSET', thresholdWarn: 60, thresholdCrit: 40 }
    ];
    if (g1) list.push(g1);
    if (g2) list.push(g2);
    return list;
  }

  async function postAppsScriptDirect(action, payload, overrideUrl) {
    const url = String(overrideUrl !== undefined ? overrideUrl : getAppsScriptUrl()).trim();
    if (!url) {
      return {
        ok: false,
        needsSetup: true,
        error: 'URL Web App Google Apps Script belum diatur. Klik "Read Live (Setup Write)" untuk menghubungkan write-back ke Spreadsheet.'
      };
    }
    try {
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, payload: payload || {} })
      });
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch (e) {
        return {
          ok: false,
          error: 'Respons Apps Script bukan JSON (HTTP ' + res.status + '). Pastikan Web App di-deploy dengan akses "Anyone".'
        };
      }
    } catch (err) {
      return { ok: false, error: 'Gagal menghubungi Apps Script: ' + (err && err.message ? err.message : err) };
    }
  }

  global.NipahDirectClient = {
    SPREADSHEET_ID: SPREADSHEET_ID,
    getAppsScriptUrl: getAppsScriptUrl,
    setAppsScriptUrl: setAppsScriptUrl,
    fetchLiveDashboardDirect: fetchLiveDashboardDirect,
    postAppsScriptDirect: postAppsScriptDirect
  };
})(window);
