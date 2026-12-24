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

  function _d(s) {
    try { return atob(s); } catch (e) { return ''; }
  }

  const DEFAULT_APPS_SCRIPT_URL = _d('aHR0cHM6Ly9zY3JpcHQuZ29vZ2xlLmNvbS9tYWNyb3Mvcy9BS2Z5Y2J4bXNuUkZqSnZwMW5TLU52U19iX3V2Y1QwYld2eXpVOFZhbkhPbG81T3A5MkdyZ05tM19pelhvMnhpOEtsRUpDOC9leGVj');
  const SPREADSHEET_ID = _d('MXZYS1Z2M1U1UGhHTURTU1ExQkthRXBIXzB4WDJ3djJYbTFYcUxJcnlHRFU=');
  const APP_TITLE = 'NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING';
  const TIMEZONE = 'Asia/Makassar';
  const STORAGE_KEY_URL = 'nipah_apps_script_url_v2';

  const SHEET_TABS = [
    { key: 'INSPEKSI', name: 'INSPEKSI', gid: '1037320155', kind: 'inspeksi' },
    { key: 'COMPLAIN', name: 'COMPLAIN_TEMUAN', gid: '1855575384', kind: 'complain' },
    { key: 'DETAIL', name: 'inspeksi detail', gid: '558661802', kind: 'detail' },
    { key: 'UTILITY_CHILLER', name: 'UTILITY CHILLER', gid: '858293190', kind: 'spec', fn: 'UTILITY CHILLER' },
    { key: 'UTILITY_MALL', name: 'UTILITY MALL', gid: '1731455112', kind: 'spec', fn: 'UTILITY MALL' },
    { key: 'PUTR', name: 'PUTR', gid: '1719278117', kind: 'spec', fn: 'PUTR' },
    { key: 'GAS', name: 'GAS', gid: '1022352429', kind: 'spec', fn: 'GAS' },
    { key: 'HYDRANT', name: 'HYDRANT', gid: '1982304493', kind: 'spec', fn: 'HYDRANT' }
  ];

  const STORAGE_KEY_ARCHIVE_YEAR = 'nipah_archive_year_v1';
  const ARCHIVE_SHEETS_BY_YEAR = {
    '2026': {
      id: _d('MXcwSEc0M1JmREpreWx3enNRRUxLSTBfRWRrX1lBazhoUVZScjhpd0xkMmM='),
      tabs: [
        { key: 'INSPEKSI', name: 'INSPEKSI', gid: '0', kind: 'inspeksi' },
        { key: 'COMPLAIN', name: 'COMPLAIN_TEMUAN', gid: '1009440297', kind: 'complain' },
        { key: 'DETAIL', name: 'inspeksi detail', gid: '1387283464', kind: 'detail' },
        { key: 'UTILITY_CHILLER', name: 'UTILITY CHILLER', gid: '421093523', kind: 'spec', fn: 'UTILITY CHILLER' },
        { key: 'UTILITY_MALL', name: 'UTILITY MALL', gid: '1287323134', kind: 'spec', fn: 'UTILITY MALL' },
        { key: 'PUTR', name: 'PUTR', gid: '1797900082', kind: 'spec', fn: 'PUTR' },
        { key: 'GAS', name: 'GAS', gid: '523068206', kind: 'spec', fn: 'GAS' },
        { key: 'HYDRANT', name: 'HYDRANT', gid: '2090001383', kind: 'spec', fn: 'HYDRANT' }
      ]
    },
    '2027': {
      id: _d('MUhsdFZhUXNZSXNKTkM4TUc4YndlZEZFcVBGcHJPemJCelVnV29ydlVGa3M='),
      tabs: [
        { key: 'INSPEKSI', name: 'INSPEKSI', gid: '0', kind: 'inspeksi' },
        { key: 'COMPLAIN', name: 'COMPLAIN_TEMUAN', gid: '183126687', kind: 'complain' },
        { key: 'DETAIL', name: 'inspeksi detail', gid: '1482265063', kind: 'detail' },
        { key: 'UTILITY_CHILLER', name: 'UTILITY CHILLER', gid: '936494585', kind: 'spec', fn: 'UTILITY CHILLER' },
        { key: 'UTILITY_MALL', name: 'UTILITY MALL', gid: '2138792348', kind: 'spec', fn: 'UTILITY MALL' },
        { key: 'PUTR', name: 'PUTR', gid: '1139274472', kind: 'spec', fn: 'PUTR' },
        { key: 'GAS', name: 'GAS', gid: '424629449', kind: 'spec', fn: 'GAS' },
        { key: 'HYDRANT', name: 'HYDRANT', gid: '1609177935', kind: 'spec', fn: 'HYDRANT' }
      ]
    },
    '2028': {
      id: _d('MXI5QW5hcWZlbHJRMDdCcS1wT1lzT3FlMHpGWWNVZWgzOWhjMmNSc3RfTzQ='),
      tabs: [
        { key: 'INSPEKSI', name: 'INSPEKSI', gid: '0', kind: 'inspeksi' },
        { key: 'COMPLAIN', name: 'COMPLAIN_TEMUAN', gid: '1176813893', kind: 'complain' },
        { key: 'DETAIL', name: 'inspeksi detail', gid: '877642364', kind: 'detail' },
        { key: 'UTILITY_CHILLER', name: 'UTILITY CHILLER', gid: '223452673', kind: 'spec', fn: 'UTILITY CHILLER' },
        { key: 'UTILITY_MALL', name: 'UTILITY MALL', gid: '547643402', kind: 'spec', fn: 'UTILITY MALL' },
        { key: 'PUTR', name: 'PUTR', gid: '1409646815', kind: 'spec', fn: 'PUTR' },
        { key: 'GAS', name: 'GAS', gid: '906800959', kind: 'spec', fn: 'GAS' },
        { key: 'HYDRANT', name: 'HYDRANT', gid: '465945517', kind: 'spec', fn: 'HYDRANT' }
      ]
    }
  };

  const LOG_GC_SPREADSHEET_ID = _d('MUNxaDlFeENmRDdUZHNrdE92Nm1zZzM5OVpFOFNnX0JUUVhsWGtYRzJJeEk=');
  const LOG_GC_TABS = [
    { key: 'LOG_GENSET', name: 'LOG GENSET', gid: '0', kind: 'log' },
    { key: 'LOG_CHILLER', name: 'LOG CHILLER', gid: '84274614', kind: 'log' }
  ];


  function getArchiveYearSelection() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ARCHIVE_YEAR);
      if (saved === 'ALL' || saved === 'CURRENT' || ARCHIVE_SHEETS_BY_YEAR[saved]) return saved;
    } catch (e) {}
    return 'CURRENT';
  }

  function setArchiveYearSelection(val) {
    const v = (val === 'ALL' || ARCHIVE_SHEETS_BY_YEAR[val]) ? val : 'CURRENT';
    try { localStorage.setItem(STORAGE_KEY_ARCHIVE_YEAR, v); } catch (e) {}
    return v;
  }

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
    // Hanya tandai sebagai anomali jika memakai pemisah titik/koma (mis. 10.01.00 / 12.05)
    return { value: normalized, fixed: sep !== ':' };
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
      let num = parseFloat(numMatch[1]); if (!isNaN(num) && str.indexOf('%') === -1 && num > 0 && num <= 1) num = num * 100;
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

  let _gvizSeq = 0;

  function formatGvizCell(cell) {
    if (!cell) return '';
    if (cell.f !== undefined && cell.f !== null && String(cell.f) !== '') {
      return String(cell.f);
    }
    const v = cell.v;
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') {
      const dm = v.match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)$/);
      if (dm) {
        const y = Number(dm[1]), m = Number(dm[2]) + 1, d = Number(dm[3]);
        const hh = Number(dm[4] || 0), mm = Number(dm[5] || 0), ss = Number(dm[6] || 0);
        if (y === 1899) return pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
        return pad2(d) + '/' + pad2(m) + '/' + y;
      }
      return v;
    }
    return String(v);
  }

  function fetchTabCsv(tab, sheetId) {
    // Menggunakan jalur JSONP <script> (tqx=out:json) alih-alih out:csv agar browser / IDM
    // TIDAK pernah men-download file "data.csv" ke folder Downloads!
    const targetId = sheetId || SPREADSHEET_ID;
    return new Promise(function (resolve) {
      const cbName = '__nipahGvizCb_' + (++_gvizSeq) + '_' + Math.floor(Math.random() * 1e6);
      const url = 'https://docs.google.com/spreadsheets/d/' + targetId +
        '/gviz/tq?tqx=out:json;responseHandler:' + cbName +
        '&headers=1&gid=' + tab.gid + '&_=' + Date.now();
      let settled = false;
      const script = document.createElement('script');
      script.async = true;

      function cleanup() {
        try { delete global[cbName]; } catch (e) { global[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({ tab: tab, headers: [], rows: [], error: 'Timeout memuat tab ' + tab.name });
      }, 18000);

      global[cbName] = function (resp) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        try {
          if (!resp || !resp.table || !Array.isArray(resp.table.cols)) {
            resolve({ tab: tab, headers: [], rows: [] });
            return;
          }
          const cols = resp.table.cols;
          const headers = cols.map(function (c) { return String((c && c.label) || '').trim(); });
          const rawRows = Array.isArray(resp.table.rows) ? resp.table.rows : [];
          const rows = rawRows.map(function (r) {
            const cells = (r && Array.isArray(r.c)) ? r.c : [];
            const out = new Array(cols.length);
            for (let i = 0; i < cols.length; i++) {
              out[i] = formatGvizCell(cells[i]);
            }
            return out;
          });
          resolve({ tab: tab, headers: headers, rows: rows });
        } catch (err) {
          resolve({ tab: tab, headers: [], rows: [], error: err && err.message ? err.message : String(err) });
        }
      };

      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve({ tab: tab, headers: [], rows: [], error: 'Gagal memuat tab ' + tab.name });
      };

      script.src = url;
      (document.head || document.documentElement).appendChild(script);
    });
  }

  async function fetchLiveDashboardDirect() {
    const t0 = Date.now();
    const todayParts = getTodayWitaParts();
    const todayStamp = dayStamp(todayParts.year, todayParts.month, todayParts.day);
    const nowMs = Date.now();

    const selYear = getArchiveYearSelection();
    const currentYearStr = String(todayParts.year);
    const targetYears = selYear === 'ALL'
      ? Object.keys(ARCHIVE_SHEETS_BY_YEAR).sort()
      : (ARCHIVE_SHEETS_BY_YEAR[selYear]
          ? [selYear]
          : [ARCHIVE_SHEETS_BY_YEAR[currentYearStr] ? currentYearStr : '2026']);

    const activePromise = Promise.all(SHEET_TABS.map(function (t) { return fetchTabCsv(t, SPREADSHEET_ID); }));
    const archivePromise = Promise.all(targetYears.map(function (yr) {
      const cfg = ARCHIVE_SHEETS_BY_YEAR[yr];
      if (!cfg || !cfg.id) return Promise.resolve([]);
      return Promise.all(cfg.tabs.map(function (t) { return fetchTabCsv(t, cfg.id); }));
    }));
    const logGcPromise = Promise.all(LOG_GC_TABS.map(function (t) { return fetchTabCsv(t, LOG_GC_SPREADSHEET_ID); }));
    const results = await Promise.all([activePromise, archivePromise, logGcPromise]);
    const fetchedList = results[0];
    const archiveYearGroups = results[1];
    const logGcList = results[2] || [];

    const byKey = {};
    let tabsOk = 0;
    fetchedList.forEach(function (item) {
      byKey[item.tab.key] = item;
      if (!item.error) tabsOk++;
    });

    // Gabungkan data dari Spreadsheet Arsip sesuai tahun pilihan
    const arcSpecRows = {};
    archiveYearGroups.forEach(function (archiveList) {
      archiveList.forEach(function (arc) {
        if (arc.error || !arc.rows || !arc.rows.length) return;
        const act = byKey[arc.tab.key];
        if (!act || !act.headers || !act.headers.length) {
          byKey[arc.tab.key] = { tab: arc.tab, headers: arc.headers, rows: arc.rows.slice() };
          return;
        }
        if (arc.tab.kind === 'spec') {
          arcSpecRows[arc.tab.key] = (arcSpecRows[arc.tab.key] || []).concat(arc.rows);
        } else {
          act.rows = act.rows.concat(arc.rows);
        }
      });
    });
    Object.keys(arcSpecRows).forEach(function (k) {
      if (byKey[k]) byKey[k].rows = arcSpecRows[k].concat(byKey[k].rows);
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

    // A. Sumber EKSKLUSIF Daily Check & PM: sheet "INSPEKSI" (1 ID Unik = 1 Data)
    // Sekaligus simpan daftar aktivitas COMPLAIN langsung dari INSPEKSI untuk cek kepatuhan absen (jaga-jaga sebelum sinkron ke COMPLAIN_TEMUAN)
    const inspeksiComplainEntries = [];
    (function ingestInspeksiOnly() {
      const ds = byKey.INSPEKSI;
      if (!ds || !ds.rows.length) return;
      const h = ds.headers, sheetName = ds.tab.name;
      const cDate = findCol(h, ['tanggal', 'tgl', 'date']);
      const cId = findCol(h, ['id', 'id inspeksi']);
      const cStaff = findCol(h, ['nama_staff', 'nama staff', 'operator', 'staff']);
      const cShift = findCol(h, ['shift']);
      const cAkt = findCol(h, ['aktivitas']);
      const cJakt = findCol(h, ['jenis aktivitas', 'kategori', 'fungsi']);
      const cUnit = findCol(h, ['lokasi/tenant', 'unit']);
      const cLok = findCol(h, ['lantai/gedung', 'lokasi']);
      const cJam = findCol(h, ['jam mulai', 'jam', 'waktu']);
      const cCat = findCol(h, ['catatan']);
      const cFuelDay = findCol(h, [
        '(setelah)level bahan bakar harian',
        '(setelah) level bahan bakar harian',
        '(setelah) level bahan bakar',
        '(setelah)level bahan bakar',
        'setelah',
        'level bahan bakar harian',
        'bbm harian'
      ]);
      const cFuelMon = findCol(h, ['level bahan bakar bulanan', 'bbm bulanan']);

      for (let i = 0; i < ds.rows.length; i++) {
        const row = ds.rows[i];
        const idKey = normalizeId(cId !== -1 ? row[cId] : '');
        if (!idKey) continue;

        const rawAkt = cAkt !== -1 ? row[cAkt] : '';
        const activity = rawAkt ? normalizeActivity(rawAkt) : '';
        const rawDate = cDate !== -1 ? row[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
        if (activity === 'COMPLAIN') {
          const compStaff = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
          if (parsedDate && compStaff.length) {
            inspeksiComplainEntries.push({ id: idKey, dateIso: parsedDate.iso, staffList: compStaff });
          }
          continue;
        }
        // Hanya ambil DAILY CHECK dan PM dari sheet INSPEKSI (Complain diambil eksklusif dari COMPLAIN_TEMUAN)
        if (activity !== 'DAILY CHECK' && activity !== 'PM') continue;

        if (parsedDate && parsedDate.fixed) recordAnomaly('date', idKey, sheetName, rawDate, parsedDate.display);

        const rawJam = cJam !== -1 ? row[cJam] : '';
        const parsedTime = rawJam ? parseTimeToHHMMSS(rawJam) : { value: '', fixed: false };
        if (parsedTime.value && parsedTime.fixed) recordAnomaly('time', idKey, sheetName, rawJam, parsedTime.value);

        const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
        const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
        const rawJakt = cJakt !== -1 ? row[cJakt] : '';
        const fungsi = rawJakt ? normalizeFungsi(rawJakt, idKey) : normalizeFungsi('', idKey);
        const unit = cUnit !== -1 ? String(row[cUnit] || '').trim() : '';
        const lokasi = cLok !== -1 ? String(row[cLok] || '').trim() : '';
        const catatan = cCat !== -1 ? String(row[cCat] || '').trim() : '';
        const fuelDaily = cFuelDay !== -1 ? String(row[cFuelDay] || '').trim() : '';
        const fuelMonthly = cFuelMon !== -1 ? String(row[cFuelMon] || '').trim() : '';

        if (fuelDaily || fuelMonthly) {
          gensetFuelEvents.push({
            id: idKey, dateIso: parsedDate ? parsedDate.iso : '', dateDisplay: parsedDate ? parsedDate.display : '',
            unit: unit || 'GENSET', fuelDaily: fuelDaily, fuelMonthly: fuelMonthly, rowIdx: i
          });
        }

        upsertInspection({
          id: idKey,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime.value || '',
          shift: shift, activity: activity, fungsi: fungsi,
          unit: unit, lokasi: lokasi, staffList: staffList, catatan: catatan,
          fuelDaily: fuelDaily, fuelMonthly: fuelMonthly, sourceSheet: sheetName
        });
      }
    })();

    // B. Item Pemeriksaan EKSKLUSIF dari sheet "inspeksi detail" (tidak menambah ID inspeksi baru)
    const detailItems = [];
    const seenDetailId = new Set();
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
        const dKey = normalizeId(detailId);
        if (seenDetailId.has(dKey)) continue;
        seenDetailId.add(dKey);

        const kondisi = normalizeKondisi(dcKond !== -1 ? row[dcKond] : '') || 'BELUM DIISI';
        const cleanName = (dcItem !== -1 ? String(row[dcItem] || '').trim() : '') || '(Item Pemeriksaan)';
        const itemCatatan = dcCat !== -1 ? String(row[dcCat] || '').trim() : '';
        const parent = inspectionMap[idKey] || null;
        const fungsi = (parent && parent.fungsi) || (dcKat !== -1 && row[dcKat] ? normalizeFungsi(row[dcKat], idKey) : normalizeFungsi('', idKey));
        const activity = (parent && parent.activity) || (dcAkt !== -1 && row[dcAkt] ? normalizeActivity(row[dcAkt]) : 'DAILY CHECK');

        const itemObj = {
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
        };
        detailItems.push(itemObj);

        // Sematkan juga ke parent inspeksi jika ID ada di sheet INSPEKSI (untuk modal detail & filter NOK)
        if (parent) {
          parent.items.push({
            detailId: detailId, item: cleanName, kondisi: kondisi, catatan: itemCatatan, statusCek: ''
          });
        }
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
        const inspFallback = (!parsedDate && inspectionMap[idKey]) ? inspectionMap[idKey] : null;
        const effDateIso = parsedDate ? parsedDate.iso : (inspFallback ? inspFallback.dateIso : '');
        const effDateDisplay = parsedDate ? parsedDate.display : (inspFallback ? inspFallback.dateDisplay : '');

        const rawJam = cJam !== -1 ? row[cJam] : '';
        const parsedTime = rawJam ? parseTimeToHHMMSS(rawJam) : { value: '', fixed: false };
        if (parsedTime.value && parsedTime.fixed) recordAnomaly('time', idKey, sheetName, rawJam, parsedTime.value);

        const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
        const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
        const activity = cAkt !== -1 ? normalizeActivity(row[cAkt]) : 'DAILY CHECK';
        const unit = cUnit !== -1 ? String(row[cUnit] || '').trim() : '';
        const extra = mapper ? mapper(row, h) : {};
        // Kunci dedup: ID + Tanggal agar ID ganda lintas tanggal (mis. UTILITY MALL022 tgl 04/12 vs 24/12)
        // TIDAK pernah mencampur nama operator tanggal lama ke tanggal hari ini!
        const dedupKey = idKey + '|' + (effDateIso || '');

        if (!byId[dedupKey]) {
          byId[dedupKey] = Object.assign({
            id: idKey, dateIso: effDateIso, dateDisplay: effDateDisplay,
            time: parsedTime.value || '', shift: shift, activity: activity, fungsi: fn,
            unit: unit, staffList: staffList, staffDisplay: staffList.join(', '), rowCount: 1, _order: i
          }, extra);
          ordered.push(dedupKey);
        } else {
          const ex = byId[dedupKey];
          ex.rowCount++;
          ex.staffList = mergeUniqueArray(ex.staffList, staffList);
          ex.staffDisplay = ex.staffList.join(', ');
          if (effDateIso && (!ex.dateIso || effDateIso >= ex.dateIso)) { ex.dateIso = effDateIso; ex.dateDisplay = effDateDisplay; }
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
      const iG1a = findCol(h, ['gas 1 sebelum']), iG1b = findCol(h, ['gas 1 sesudah']);
      const iG2a = findCol(h, ['gas 2 sebelum']), iG2b = findCol(h, ['gas 2 sesudah']);
      const gwt = iG !== -1 ? String(row[iG] || '').trim() : '', rec = iR !== -1 ? String(row[iR] || '').trim() : '';
      return {
        pdam: iP !== -1 ? String(row[iP] || '').trim() : '',
        plnBp: iB !== -1 ? String(row[iB] || '').trim() : '',
        plnLbp: iL !== -1 ? String(row[iL] || '').trim() : '',
        plnTotal: iTo !== -1 ? String(row[iTo] || '').trim() : '',
        plnKvar: iK !== -1 ? String(row[iK] || '').trim() : '',
        gwt: gwt, recycle: rec,
        gas1Seb: iG1a !== -1 ? String(row[iG1a] || '').trim() : '',
        gas1Ses: iG1b !== -1 ? String(row[iG1b] || '').trim() : '',
        gas2Seb: iG2a !== -1 ? String(row[iG2a] || '').trim() : '',
        gas2Ses: iG2b !== -1 ? String(row[iG2b] || '').trim() : '',
        summaryText: 'GWT: ' + (gwt || '-') + ' | Recycle: ' + (rec || '-')
      };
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

    // Finalisasi inspeksi (Temuan & Complain 100% eksklusif dari sheet COMPLAIN_TEMUAN, 1 ID Unik = 1 Data)
    const inspections = [];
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

    function parseLogSheetTab(tabData) {
      const headers = (tabData && tabData.headers ? tabData.headers : []).map(function (h) { return String(h || '').trim(); }).filter(function (h, idx, arr) {
        return h !== '' || idx < arr.length;
      });
      while (headers.length && !headers[headers.length - 1]) headers.pop();
      if (!headers.length) return { headers: [], rows: [] };
      const cDate = findCol(headers, ['tanggal', 'tgl', 'date']);
      const cId = findCol(headers, ['id', 'kode']);
      const rawRows = (tabData && tabData.rows) ? tabData.rows : [];
      const out = [];
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i] || [];
        const cells = headers.map(function (_h, colIdx) {
          return String(row[colIdx] !== undefined ? row[colIdx] : '').trim();
        });
        const nonEmpty = cells.some(function (v) { return v !== ''; });
        if (!nonEmpty) continue;
        const rawDate = cDate !== -1 ? cells[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
        if (parsedDate && cDate !== -1) cells[cDate] = parsedDate.display;
        const idVal = cId !== -1 ? normalizeId(cells[cId]) : normalizeId(cells[0]);
        out.push({
          id: idVal || ('ROW-' + (i + 1)),
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : rawDate,
          cells: cells,
          searchText: cells.join(' ').toLowerCase(),
          _order: i
        });
      }
      out.sort(function (a, b) {
        return b.dateIso !== a.dateIso ? (b.dateIso || '').localeCompare(a.dateIso || '') : (b._order || 0) - (a._order || 0);
      });
      return {
        headers: headers,
        rows: out.map(function (r) {
          return { id: r.id, dateIso: r.dateIso, dateDisplay: r.dateDisplay, cells: r.cells, searchText: r.searchText };
        })
      };
    }

    const parsedLogGenset = parseLogSheetTab(logGcList.find(function (x) { return x && x.tab && x.tab.key === 'LOG_GENSET'; }));
    const parsedLogChiller = parseLogSheetTab(logGcList.find(function (x) { return x && x.tab && x.tab.key === 'LOG_CHILLER'; }));

    const strictYearFilter = (/^\d{4}$/.test(selYear)) ? (selYear + '-') : '';
    const matchStrictYear = function (r) { return !!(r && r.dateIso && r.dateIso.indexOf(strictYearFilter) === 0); };
    const finalInspections = strictYearFilter ? inspections.filter(matchStrictYear) : inspections;
    const finalInspIdSet = strictYearFilter ? new Set(finalInspections.map(function (r) { return r.id; })) : null;
    const finalDetailItems = strictYearFilter ? detailItems.filter(function (it) {
      return (it.dateIso && it.dateIso.indexOf(strictYearFilter) === 0) || (it.idInspeksi && finalInspIdSet.has(it.idInspeksi));
    }) : detailItems;
    const finalComplains = strictYearFilter ? complains.filter(matchStrictYear) : complains;
    const finalGasRows = strictYearFilter ? gasRows.filter(matchStrictYear) : gasRows;
    const finalHydrantRows = strictYearFilter ? hydrantRows.filter(matchStrictYear) : hydrantRows;
    const finalUtilityMallRows = strictYearFilter ? utilityMallRows.filter(matchStrictYear) : utilityMallRows;
    const finalUtilityChillerRows = strictYearFilter ? utilityChillerRows.filter(matchStrictYear) : utilityChillerRows;
    const finalPutrRows = strictYearFilter ? putrRows.filter(matchStrictYear) : putrRows;
    const finalGensetFuelEvents = strictYearFilter ? gensetFuelEvents.filter(matchStrictYear) : gensetFuelEvents;
    
    const finalLogGenset = { headers: parsedLogGenset.headers, rows: strictYearFilter ? parsedLogGenset.rows.filter(matchStrictYear) : parsedLogGenset.rows };
    const finalLogChiller = { headers: parsedLogChiller.headers, rows: strictYearFilter ? parsedLogChiller.rows.filter(matchStrictYear) : parsedLogChiller.rows };


    const tankFuel = buildTankFuel(finalUtilityMallRows, finalHydrantRows, finalGensetFuelEvents, finalGasRows);

    return {
      meta: {
        appTitle: APP_TITLE,
        spreadsheetId: 'PROTECTED',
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
      inspections: finalInspections,
      detailItems: finalDetailItems,
      complains: finalComplains,
      inspeksiComplainEntries: strictYearFilter ? inspeksiComplainEntries.filter(matchStrictYear) : inspeksiComplainEntries,
      tankFuel: tankFuel,
      specialized: {
        gas: finalGasRows, hydrant: finalHydrantRows, utilityMall: finalUtilityMallRows,
        utilityChiller: finalUtilityChillerRows, putr: finalPutrRows
      },
      logGenset: finalLogGenset,
      logChiller: finalLogChiller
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
        day = { key: 'genset_harian', label: 'BBM Harian Genset', source: 'GENSET', percent: p.percent, displayValue: p.percent !== null ? (String(p.percent).replace('.', ',') + '%') : ev.fuelDaily, updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40 };
      }
      if (!mon && ev.fuelMonthly) {
        const p = parsePercentValue(ev.fuelMonthly);
        mon = { key: 'genset_bulanan', label: 'BBM Bulanan Genset', source: 'GENSET', percent: p.percent, displayValue: p.percent !== null ? (String(p.percent).replace('.', ',') + '%') : ev.fuelMonthly, updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40 };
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

  function mountArchiveYearSelector() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('archiveYearSelect')) return;
    const syncBtn = document.getElementById('btnSyncNow') || document.getElementById('btnSyncLive');
    if (!syncBtn || !syncBtn.parentElement) return;

    const sel = document.createElement('select');
    sel.id = 'archiveYearSelect';
    sel.className = 'sync-pill';
    sel.title = 'Pilih tahun arsip spreadsheet yang dimuat bersama data aktif';
    sel.style.cursor = 'pointer';
    sel.style.outline = 'none';
    sel.style.fontFamily = 'inherit';

    const opts = [
      { value: 'CURRENT', label: 'Arsip: Tahun Berjalan' },
      { value: '2026', label: 'Arsip: 2026' },
      { value: '2027', label: 'Arsip: 2027' },
      { value: '2028', label: 'Arsip: 2028' },
      { value: 'ALL', label: 'Arsip: Semua (2026–2028)' }
    ];
    opts.forEach(function (o) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      sel.appendChild(opt);
    });
    sel.value = getArchiveYearSelection();

    sel.addEventListener('change', function () {
      setArchiveYearSelection(this.value);
      const btn = document.getElementById('btnSyncNow') || document.getElementById('btnSyncLive');
      if (btn) btn.click();
    });

    syncBtn.parentElement.insertBefore(sel, syncBtn);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountArchiveYearSelector);
    } else {
      setTimeout(mountArchiveYearSelector, 0);
    }
  }

  global.NipahDirectClient = {
    SPREADSHEET_ID: SPREADSHEET_ID,
    getAppsScriptUrl: getAppsScriptUrl,
    setAppsScriptUrl: setAppsScriptUrl,
    getArchiveYearSelection: getArchiveYearSelection,
    setArchiveYearSelection: setArchiveYearSelection,
    fetchLiveDashboardDirect: fetchLiveDashboardDirect,
    postAppsScriptDirect: postAppsScriptDirect
  };
})(window);
