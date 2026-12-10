/**
 * ============================================================================
 * NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING
 * Ultra-Fast Live Sync & SSE Server (server.js)
 * Zona Waktu : Asia/Makassar (WITA / UTC+8)
 * Integrasi  : Google Sheets "DAILY CHECK LIST" (Parallel Live Fetch)
 *              + Google Apps Script Write-Back Bridge (AppSheet-Safe)
 * ============================================================================
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;
const CONFIG_FILE = path.join(ROOT_DIR, 'config.json');
const INDEX_FILE = path.join(ROOT_DIR, 'index.html');
const CLIENT_JS_FILE = path.join(ROOT_DIR, 'sheets-live-client.js');
const CODE_GS_FILE = path.join(ROOT_DIR, 'Code.gs');

const DEFAULT_CONFIG = {
  spreadsheetId: '1vXKVv3U5PhGMDSSQ1BKaEpH_0xX2wv2Xm1XqLIryGDU',
  appsScriptUrl: process.env.APPS_SCRIPT_URL || '',
  pollIntervalMs: 15000,
  timezone: 'Asia/Makassar',
  appTitle: 'NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING'
};

// 8 sheet inti sumber data langsung (super cepat, tanpa duplikasi dari sheet rekap)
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

// ============================================================================
// KONFIGURASI PERSISTEN (config.json)
// ============================================================================

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return Object.assign({}, DEFAULT_CONFIG, parsed);
    }
  } catch (err) {
    console.warn('[config] Gagal membaca config.json:', err.message);
  }
  return Object.assign({}, DEFAULT_CONFIG);
}

function saveConfig(next) {
  const merged = Object.assign({}, loadConfig(), next);
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

let APP_CONFIG = loadConfig();

// ============================================================================
// HELPER WAKTU WITA (Asia/Makassar), NORMALISASI JAM & TANGGAL TERTUKAR
// ============================================================================

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}

function getTodayWitaParts() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = {};
  for (const p of fmt.formatToParts(now)) {
    parts[p.type] = p.value;
  }
  const year = parseInt(parts.year, 10);
  const month = parseInt(parts.month, 10);
  const day = parseInt(parts.day, 10);
  const hh = parts.hour === '24' ? '00' : parts.hour;
  const mm = parts.minute;
  const ss = parts.second;
  return {
    year,
    month,
    day,
    iso: `${year}-${pad2(month)}-${pad2(day)}`,
    display: `${pad2(day)}/${pad2(month)}/${year}`,
    time: `${hh}:${mm}:${ss}`,
    timestamp: `${pad2(day)}/${pad2(month)}/${year} ${hh}:${mm}:${ss}`
  };
}

function isValidYMD(y, m, d) {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
}

function dayStamp(y, m, d) {
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Normalisasi jam titik ("12.05.00", "10.01.00", "12.05") & stringified Date
 * hasil salah-parse Sheets ("Mon Jan 10 2000 00:00:00 GMT+0800" -> "10:01:00")
 * menjadi format valid "HH:mm:ss".
 */
function parseTimeToHHMMSS(rawStr) {
  const str = String(rawStr || '').trim();
  if (!str || str === '#ERROR!' || str === '-') return { value: '', fixed: false };

  // 1) Kasus stringified Date dari Sheets (mis. "Mon Jan 10 2000 00:00:00 GMT+0800")
  const mJsDate = str.match(/^[A-Za-z]{3}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(20\d{2})\s+00:00:00/i);
  if (mJsDate) {
    const monMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const hh = parseInt(mJsDate[2], 10);
    const mm = monMap[mJsDate[1].toLowerCase()];
    const ss = parseInt(mJsDate[3], 10) % 100;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
      return { value: `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`, fixed: true };
    }
  }

  // 2) Format umum HH:mm:ss, HH.mm.ss, HH.mm, HH,mm,ss, H:mm PM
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
  const normalized = `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  const fixed = sep !== ':';
  return { value: normalized, fixed };
}

/**
 * Parse & deteksi otomatis tanggal tertukar (MM/DD/YYYY <-> DD/MM/YYYY)
 * serta perbaikan tahun typo (mis. 0202 -> tahun berjalan) ke dd/mm/yyyy WITA.
 */
function parseAndFixDate(rawStr, refDayStamp, todayParts) {
  const str = String(rawStr || '').trim();
  if (!str || str === '#ERROR!' || str === '-') return null;

  const todayStamp = dayStamp(todayParts.year, todayParts.month, todayParts.day);
  const anchorStamp = refDayStamp || todayStamp;

  let y = 0, m = 0, d = 0;
  let hadYearTypo = false;
  let swapped = false;

  const isoM = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoM) {
    y = parseInt(isoM[1], 10);
    m = parseInt(isoM[2], 10);
    d = parseInt(isoM[3], 10);
    if (y < 2000) { y = todayParts.year; hadYearTypo = true; }
  } else {
    const slashM = str.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (!slashM) return null;
    const p1 = parseInt(slashM[1], 10);
    const p2 = parseInt(slashM[2], 10);
    let py = parseInt(slashM[3], 10);

    if (py < 100) {
      py = 2000 + py;
      hadYearTypo = true;
    } else if (py < 2000) {
      py = todayParts.year;
      hadYearTypo = true;
    }
    y = py;

    if (p1 > 12 && p2 <= 12) {
      d = p1; m = p2;
    } else if (p2 > 12 && p1 <= 12) {
      d = p2; m = p1;
      swapped = true;
    } else {
      d = p1; m = p2;
    }
  }

  if (!isValidYMD(y, m, d)) {
    if (isValidYMD(y, d, m)) {
      const tmp = d; d = m; m = tmp;
      swapped = true;
    } else {
      return null;
    }
  }

  // Deteksi Bulan <-> Tanggal tertukar saat keduanya <= 12 dan berbeda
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
      const tmp = d; d = m; m = tmp;
      swapped = true;
    } else if (distCurrToday > 30 && distCurrAnchor > 30 &&
               swapFutureDays <= 2 && (distSwapToday <= 21 || distSwapAnchor <= 14)) {
      const tmp = d; d = m; m = tmp;
      swapped = true;
    }
  }

  return {
    year: y,
    month: m,
    day: d,
    iso: `${y}-${pad2(m)}-${pad2(d)}`,
    display: `${pad2(d)}/${pad2(m)}/${y}`,
    fixed: hadYearTypo || swapped,
    reason: hadYearTypo && swapped ? 'tahun_typo+swap' : (hadYearTypo ? 'tahun_typo' : (swapped ? 'mmdd_swap' : ''))
  };
}

// ============================================================================
// CSV PARSER RFC-4180 (HANDLES QUOTES, COMMAS, NEWLINES)
// ============================================================================

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        if (i + 1 < len && text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ============================================================================
// NORMALISASI DOMAIN & DEDUPLIKASI 1 ID UNIK = 1 DATA
// ============================================================================

function normalizeId(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizeShift(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === '-') return '';
  if (s.includes('1')) return 'SHIFT 1';
  if (s.includes('2')) return 'SHIFT 2';
  if (s.includes('3')) return 'SHIFT 3';
  return s;
}

function normalizeActivity(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'DAILY CHECK';
  if (s.includes('COMPLAIN') || s.includes('TEMUAN')) return 'COMPLAIN';
  if (s === 'PM' || s.includes('PREVENTIVE') || s.includes('PLAN PM')) return 'PM';
  if (s.includes('DAILY') || s.includes('CHECK')) return 'DAILY CHECK';
  return s;
}

function normalizeFungsi(raw, fallbackId) {
  let s = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!s && fallbackId) {
    s = String(fallbackId).replace(/\d+.*$/, '').trim().toUpperCase();
  }
  if (!s) return 'LAINNYA';
  if (s.startsWith('PUTR')) return 'PUTR';
  if (s === 'AC PM' || s === 'AC DAILY CHECK') return 'AC';
  if (s === 'ELECTRICAL PM' || s === 'ELECTRICAL DAILY CHECK') return 'ELECTRICAL';
  if (s.includes('PLUMBING') || s.includes('STP')) return 'PLUMBING & STP';
  if (s.startsWith('GENSET')) return 'GENSET';
  if (s.startsWith('GWT')) return 'GWT';
  if (s.startsWith('ESCALATOR')) return 'ESCALATOR';
  if (s.startsWith('LIFT')) return 'LIFT';
  if (s.startsWith('HYDRANT')) return 'HYDRANT';
  if (s.startsWith('UTILITY MALL')) return 'UTILITY MALL';
  if (s.startsWith('UTILITY CHILLER')) return 'UTILITY CHILLER';
  if (s.startsWith('GAS')) return 'GAS';
  if (s.startsWith('CIVIL')) return 'CIVIL';
  return s;
}

function parseStaffList(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '-') return [];
  const parts = s.split(/[,;&\/]+/);
  const seen = new Set();
  const list = [];
  for (const p of parts) {
    const clean = p.trim().toUpperCase().replace(/\s+/g, ' ');
    if (clean && clean !== '-' && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
    }
  }
  return list;
}

function mergeUniqueArray(baseArr, addArr) {
  const seen = new Set(baseArr);
  const out = baseArr.slice();
  for (const x of addArr) {
    if (!seen.has(x)) {
      seen.add(x);
      out.push(x);
    }
  }
  return out;
}

function normalizeKondisi(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (s.includes('TIDAK') || s === 'RUSAK' || s === 'NOK' || s === 'BURUK') return 'TIDAK BAIK';
  if (s.includes('KURANG') || s.includes('PERLU')) return 'KURANG BAIK';
  if (s.includes('BAIK') || s === 'OK' || s === 'NORMAL') return 'BAIK';
  return s;
}

function normalizeComplainStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'BELUM DONE';
  if (s === 'DONE' || s === 'SELESAI' || s === 'CLOSED' || s === 'OK') return s === 'SELESAI' ? 'SELESAI' : 'DONE';
  if (s.includes('BELUM') || s.includes('OPEN') || s.includes('PROSES') || s.includes('PENDING')) return 'BELUM DONE';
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
    if (!Number.isNaN(num)) {
      const pct = Math.max(0, Math.min(100, Math.round(num * 10) / 10));
      return { percent: pct, rawText: str };
    }
  }
  const up = str.toUpperCase();
  if (up.includes('PENUH') || up.includes('FULL')) return { percent: 100, rawText: str };
  if (up.includes('NORMAL') || up.includes('BAIK') || up.includes('CUKUP')) return { percent: 75, rawText: str };
  if (up.includes('SEDANG') || up.includes('SETENGAH')) return { percent: 50, rawText: str };
  if (up.includes('KURANG') || up.includes('RENDAH') || up.includes('LOW')) return { percent: 25, rawText: str };
  if (up.includes('HABIS') || up.includes('KOSONG') || up.includes('KRITIS')) return { percent: 5, rawText: str };
  return { percent: null, rawText: str };
}

function findCol(headers, candidates) {
  const low = headers.map((h) => String(h || '').trim().toLowerCase());
  for (const c of candidates) {
    const idx = low.indexOf(c.toLowerCase());
    if (idx !== -1) return idx;
  }
  for (const c of candidates) {
    const lc = c.toLowerCase();
    for (let j = 0; j < low.length; j++) {
      if (low[j] && low[j].includes(lc)) return j;
    }
  }
  return -1;
}

// ============================================================================
// PARALLEL LIVE FETCHER & AGGREGATOR (GOOGLE SHEETS -> JSON DASHBOARD)
// ============================================================================

async function fetchSheetCsv(spreadsheetId, tab) {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&gid=${tab.gid}&_=${Date.now()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NipahEngineeringLiveMonitor/2.0', 'Cache-Control': 'no-cache' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} untuk tab ${tab.name}`);
    const text = await res.text();
    const rows = parseCsv(text);
    if (!rows.length) return { tab, headers: [], rows: [] };
    return {
      tab,
      headers: rows[0].map((h) => String(h || '').trim()),
      rows: rows.slice(1)
    };
  } catch (err) {
    console.warn(`[sync] Gagal ambil tab ${tab.name}:`, err.message);
    return { tab, headers: [], rows: [], error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function buildLiveDashboardPayload() {
  const t0 = Date.now();
  const spreadsheetId = APP_CONFIG.spreadsheetId;
  const todayParts = getTodayWitaParts();
  const todayStamp = dayStamp(todayParts.year, todayParts.month, todayParts.day);
  const nowMs = Date.now();

  // Fetch seluruh 24 tab Google Sheets secara PARALEL (super cepat!)
  const fetchedList = await Promise.all(SHEET_TABS.map((t) => fetchSheetCsv(spreadsheetId, t)));
  const byKey = {};
  let tabsOk = 0;
  for (const item of fetchedList) {
    byKey[item.tab.key] = item;
    if (!item.error) tabsOk++;
  }

  const inspectionMap = Object.create(null);
  const complainMap = Object.create(null);
  const gensetFuelEvents = [];
  const anomalies = { dateFixes: [], timeFixes: [] };
  const seenAnomaly = new Set();

  function recordAnomaly(kind, id, sheetName, fromVal, toVal) {
    const k = `${kind}|${id}|${fromVal}|${toVal}`;
    if (seenAnomaly.has(k)) return;
    seenAnomaly.add(k);
    const list = kind === 'date' ? anomalies.dateFixes : anomalies.timeFixes;
    if (list.length < 30) {
      list.push({ id, sheet: sheetName, from: fromVal, to: toVal });
    }
  }

  function upsertInspection(rec) {
    const idKey = normalizeId(rec.id);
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
        _itemKeys: Object.create(null),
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
      target.staffList = mergeUniqueArray(target.staffList, rec.staffList);
    }
    if (!target.fuelDaily && rec.fuelDaily) target.fuelDaily = rec.fuelDaily;
    if (!target.fuelMonthly && rec.fuelMonthly) target.fuelMonthly = rec.fuelMonthly;

    if (rec.isDetailItem && (rec.itemName || rec.detailId)) {
      const kondisiRaw = normalizeKondisi(rec.kondisi);
      const kondisi = kondisiRaw || 'BELUM DIISI';
      const cleanName = String(rec.itemName || '').trim() || '(Item Pemeriksaan)';
      const itemKey = rec.detailId
        ? 'DID::' + normalizeId(rec.detailId)
        : cleanName.toUpperCase() + '||' + kondisi;
      if (!target._itemKeys[itemKey]) {
        target._itemKeys[itemKey] = true;
        target.items.push({
          detailId: rec.detailId ? String(rec.detailId).trim() : '',
          item: cleanName,
          kondisi,
          catatan: String(rec.itemCatatan || '').trim(),
          statusCek: String(rec.statusCek || '').trim()
        });
      }
    }
  }

  // A. Sumber EKSKLUSIF Daily Check & PM: sheet "INSPEKSI" (1 ID Unik = 1 Data)
  {
    const ds = byKey.INSPEKSI;
    if (ds && ds.rows.length) {
      const h = ds.headers;
      const sheetName = ds.tab.name;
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
        if (activity !== 'DAILY CHECK' && activity !== 'PM') continue;

        const rawDate = cDate !== -1 ? row[cDate] : '';
        const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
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
            id: idKey,
            dateIso: parsedDate ? parsedDate.iso : '',
            dateDisplay: parsedDate ? parsedDate.display : '',
            unit: unit || 'GENSET',
            fuelDaily,
            fuelMonthly,
            rowIdx: i
          });
        }

        upsertInspection({
          id: idKey,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime.value || '',
          shift,
          activity,
          fungsi,
          unit,
          lokasi,
          staffList,
          catatan,
          fuelDaily,
          fuelMonthly,
          sourceSheet: sheetName
        });
      }
    }
  }

  // A2. Sumber EKSKLUSIF Item Pemeriksaan: sheet "inspeksi detail" (tidak menambah ID inspeksi baru)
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

      detailItems.push({
        detailId,
        idInspeksi: idKey,
        item: cleanName,
        kondisi,
        catatan: itemCatatan,
        fungsi,
        activity,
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
          detailId, item: cleanName, kondisi, catatan: itemCatatan, statusCek: ''
        });
      }
    }
  }

  // B. Sheet operasional khusus (GAS, HYDRANT, UTILITY MALL, UTILITY CHILLER, PUTR)
  function readSpecialized(key, customMapper) {
    const ds = byKey[key];
    if (!ds || !ds.rows.length) return [];
    const h = ds.headers;
    const sheetName = ds.tab.name;
    const fungsiName = ds.tab.fn;

    const cDate = findCol(h, ['tanggal', 'tgl']);
    const cId = findCol(h, ['id']);
    const cStaff = findCol(h, ['operator', 'nama_staff', 'nama staff']);
    const cShift = findCol(h, ['shift']);
    const cAkt = findCol(h, ['aktivitas']);
    const cUnit = findCol(h, ['unit', 'lokasi']);
    const cJam = findCol(h, ['jam', 'jam mulai']);

    const byId = Object.create(null);
    const orderedIds = [];

    for (let i = 0; i < ds.rows.length; i++) {
      const row = ds.rows[i];
      const idKey = normalizeId(cId !== -1 ? row[cId] : '');
      if (!idKey) continue;

      const rawDate = cDate !== -1 ? row[cDate] : '';
      const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
      if (parsedDate && parsedDate.fixed) {
        recordAnomaly('date', idKey, sheetName, rawDate, parsedDate.display);
      }

      const rawJam = cJam !== -1 ? row[cJam] : '';
      const parsedTime = rawJam ? parseTimeToHHMMSS(rawJam) : { value: '', fixed: false };
      if (parsedTime.value && parsedTime.fixed) {
        recordAnomaly('time', idKey, sheetName, rawJam, parsedTime.value);
      }

      const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
      const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
      const activity = cAkt !== -1 ? normalizeActivity(row[cAkt]) : 'DAILY CHECK';
      const unit = cUnit !== -1 ? String(row[cUnit] || '').trim() : '';
      const extra = customMapper ? customMapper(row, h) : {};

      if (!byId[idKey]) {
        byId[idKey] = Object.assign({
          id: idKey,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          time: parsedTime.value || '',
          shift,
          activity,
          fungsi: fungsiName,
          unit,
          staffList,
          staffDisplay: staffList.join(', '),
          rowCount: 1,
          _order: i
        }, extra);
        orderedIds.push(idKey);
      } else {
        const existing = byId[idKey];
        existing.rowCount++;
        existing.staffList = mergeUniqueArray(existing.staffList, staffList);
        existing.staffDisplay = existing.staffList.join(', ');
        if (parsedDate && (!existing.dateIso || parsedDate.iso >= existing.dateIso)) {
          existing.dateIso = parsedDate.iso;
          existing.dateDisplay = parsedDate.display;
        }
        if (parsedTime.value) existing.time = parsedTime.value;
        if (unit && !existing.unit.includes(unit)) {
          existing.unit = existing.unit ? `${existing.unit} / ${unit}` : unit;
        }
        for (const k of Object.keys(extra)) {
          if (extra[k] !== '' && extra[k] !== null && extra[k] !== undefined) {
            existing[k] = extra[k];
          }
        }
      }
    }

    return orderedIds
      .map((k) => byId[k])
      .sort((a, b) => (b.dateIso !== a.dateIso ? b.dateIso.localeCompare(a.dateIso) : b._order - a._order));
  }

  const gasRows = readSpecialized('GAS', (row, h) => {
    const iSuhu = findCol(h, ['suhu vapor', 'suhu']);
    const iTek = findCol(h, ['tekanan supply', 'tekanan']);
    const iVol1 = findCol(h, ['volume tangki gas 1', 'tangki gas 1']);
    const iVol2 = findCol(h, ['volume tangki gas 2', 'tangki gas 2']);
    const v1 = iVol1 !== -1 ? String(row[iVol1] || '').trim() : '';
    const v2 = iVol2 !== -1 ? String(row[iVol2] || '').trim() : '';
    return {
      suhuVapor: iSuhu !== -1 ? String(row[iSuhu] || '').trim() : '',
      tekananSupply: iTek !== -1 ? String(row[iTek] || '').trim() : '',
      volumeGas1: v1,
      volumeGas2: v2,
      summaryText: `Gas Tangki 1: ${v1 || '-'} | Tangki 2: ${v2 || '-'}`
    };
  });

  const hydrantRows = readSpecialized('HYDRANT', (row, h) => {
    const iTek = findCol(h, ['tekanan']);
    const iAki = findCol(h, ['kondisi aki', 'aki']);
    const iSol = findCol(h, ['level solar', 'solar']);
    const sol = iSol !== -1 ? String(row[iSol] || '').trim() : '';
    return {
      tekanan: iTek !== -1 ? String(row[iTek] || '').trim() : '',
      kondisiAki: iAki !== -1 ? String(row[iAki] || '').trim() : '',
      levelSolar: sol,
      summaryText: `Tekanan: ${iTek !== -1 ? row[iTek] || '-' : '-'} | Solar: ${sol || '-'}`
    };
  });

  const utilityMallRows = readSpecialized('UTILITY_MALL', (row, h) => {
    const iPdam = findCol(h, ['meteran pdam', 'pdam']);
    const iBp = findCol(h, ['meteran pln (bp)', 'pln (bp)']);
    const iLbp = findCol(h, ['meteran pln (lbp)', 'pln (lbp)']);
    const iTot = findCol(h, ['meteran pln (total)', 'pln (total)']);
    const iKvar = findCol(h, ['meteran pln (kvar)', 'kvar']);
    const iGwt = findCol(h, ['gwt']);
    const iRec = findCol(h, ['tangki recycle', 'recycle']);
    const gwt = iGwt !== -1 ? String(row[iGwt] || '').trim() : '';
    const rec = iRec !== -1 ? String(row[iRec] || '').trim() : '';
    return {
      pdam: iPdam !== -1 ? String(row[iPdam] || '').trim() : '',
      plnBp: iBp !== -1 ? String(row[iBp] || '').trim() : '',
      plnLbp: iLbp !== -1 ? String(row[iLbp] || '').trim() : '',
      plnTotal: iTot !== -1 ? String(row[iTot] || '').trim() : '',
      plnKvar: iKvar !== -1 ? String(row[iKvar] || '').trim() : '',
      gwt,
      recycle: rec,
      summaryText: `GWT: ${gwt || '-'} | Recycle: ${rec || '-'}`
    };
  });

  const utilityChillerRows = readSpecialized('UTILITY_CHILLER', (row, h) => {
    const iLok = findCol(h, ['lokasi']);
    const iPlts = findCol(h, ['kwh plts', 'plts']);
    const iCt = findCol(h, ['kwh cooling tower', 'cooling tower']);
    const iCh = findCol(h, ['kwh chiller', 'chiller']);
    const plts = iPlts !== -1 ? String(row[iPlts] || '').trim() : '';
    const ch = iCh !== -1 ? String(row[iCh] || '').trim() : '';
    return {
      lokasi: iLok !== -1 ? String(row[iLok] || '').trim() : '',
      kwhPlts: plts,
      kwhCoolingTower: iCt !== -1 ? String(row[iCt] || '').trim() : '',
      kwhChiller: ch,
      summaryText: `PLTS: ${plts || '-'} | Chiller: ${ch || '-'}`
    };
  });

  const putrRows = readSpecialized('PUTR', (row, h) => {
    const iR = findCol(h, ['r (a)']);
    const iS = findCol(h, ['s (a)']);
    const iT = findCol(h, ['t (a)']);
    const iCr = findCol(h, ['cf (r)']);
    const iCs = findCol(h, ['cf (s)']);
    const iCt = findCol(h, ['cf (t)']);
    const rA = iR !== -1 ? String(row[iR] || '').trim() : '';
    const sA = iS !== -1 ? String(row[iS] || '').trim() : '';
    const tA = iT !== -1 ? String(row[iT] || '').trim() : '';
    return {
      rAmp: rA,
      sAmp: sA,
      tAmp: tA,
      cfR: iCr !== -1 ? String(row[iCr] || '').trim() : '',
      cfS: iCs !== -1 ? String(row[iCs] || '').trim() : '',
      cfT: iCt !== -1 ? String(row[iCt] || '').trim() : '',
      summaryText: `R/S/T: ${rA || '-'}/${sA || '-'}/${tA || '-'} A`
    };
  });

  // C. Sheet COMPLAIN_TEMUAN (Deduplikasi ketat 1 ID Complain = 1 Tiket!)
  const compDs = byKey.COMPLAIN;
  if (compDs && compDs.rows.length) {
    const h = compDs.headers;
    const cId = findCol(h, ['id complain', 'id']);
    const cWoPrev = findCol(h, ['id wo sebelumnya', 'wo sebelumnya']);
    const cDate = findCol(h, ['tanggal', 'tgl']);
    const cShift = findCol(h, ['shift pelapor', 'shift']);
    const cStaff = findCol(h, ['nama staff', 'nama_staff', 'staff']);
    const cFungsi = findCol(h, ['jenis aktivitas', 'fungsi', 'kategori']);
    const cLok = findCol(h, ['lokasi/tenant', 'lokasi']);
    const cLantai = findCol(h, ['lantai/gedung', 'lantai']);
    const cJamMulai = findCol(h, ['jam mulai', 'jam']);
    const cTemuan = findCol(h, ['temuan/complain', 'temuan']);
    const cJenisComp = findCol(h, ['jenis complain']);
    const cStatus = findCol(h, ['status', 'status complain']);
    const cAlasan = findCol(h, ['alasan belum done']);
    const cSerahShift = findCol(h, ['serah terima ke shift']);
    const cCatatanSerah = findCol(h, ['catatan serah terima']);
    const cJamSelesai = findCol(h, ['jam selesai']);
    const cTindakan = findCol(h, ['tindakan penyelesaian', 'tindakan']);

    for (let i = 0; i < compDs.rows.length; i++) {
      const row = compDs.rows[i];
      const idKey = normalizeId(cId !== -1 ? row[cId] : '');
      if (!idKey) continue;

      const rawDate = cDate !== -1 ? row[cDate] : '';
      const parsedDate = rawDate ? parseAndFixDate(rawDate, todayStamp, todayParts) : null;
      if (parsedDate && parsedDate.fixed) {
        recordAnomaly('date', idKey, 'COMPLAIN_TEMUAN', rawDate, parsedDate.display);
      }

      const rawJM = cJamMulai !== -1 ? row[cJamMulai] : '';
      const pJM = parseTimeToHHMMSS(rawJM);
      if (pJM.value && pJM.fixed) recordAnomaly('time', idKey, 'COMPLAIN_TEMUAN', rawJM, pJM.value);
      const jamMulai = pJM.value || String(rawJM || '').trim();

      const rawJS = cJamSelesai !== -1 ? row[cJamSelesai] : '';
      const pJS = parseTimeToHHMMSS(rawJS);
      if (pJS.value && pJS.fixed) recordAnomaly('time', idKey, 'COMPLAIN_TEMUAN', rawJS, pJS.value);
      const jamSelesai = pJS.value || String(rawJS || '').trim();

      const staffList = cStaff !== -1 ? parseStaffList(row[cStaff]) : [];
      const status = cStatus !== -1 ? normalizeComplainStatus(row[cStatus]) : 'BELUM DONE';
      const fungsi = cFungsi !== -1 ? normalizeFungsi(row[cFungsi], idKey) : normalizeFungsi('', idKey);
      const woPrev = cWoPrev !== -1 ? String(row[cWoPrev] || '').trim() : '';
      const shift = cShift !== -1 ? normalizeShift(row[cShift]) : '';
      const lokasi = cLok !== -1 ? String(row[cLok] || '').trim() : '';
      const lantai = cLantai !== -1 ? String(row[cLantai] || '').trim() : '';
      const temuan = cTemuan !== -1 ? String(row[cTemuan] || '').trim() : '';
      const jenisComplain = cJenisComp !== -1 ? String(row[cJenisComp] || '').trim() : '';
      const alasan = cAlasan !== -1 ? String(row[cAlasan] || '').trim() : '';
      const serahShift = cSerahShift !== -1 ? normalizeShift(row[cSerahShift]) : '';
      const catatanSerah = cCatatanSerah !== -1 ? String(row[cCatatanSerah] || '').trim() : '';
      const tindakan = cTindakan !== -1 ? String(row[cTindakan] || '').trim() : '';

      if (!complainMap[idKey]) {
        complainMap[idKey] = {
          id: idKey,
          woSebelumnya: woPrev,
          dateIso: parsedDate ? parsedDate.iso : '',
          dateDisplay: parsedDate ? parsedDate.display : '',
          shift,
          staffList,
          fungsi,
          lokasi,
          lantai,
          jamMulai,
          temuan,
          jenisComplain,
          status,
          isDone: isStatusDone(status),
          alasanBelumDone: alasan,
          serahTerimaShift: serahShift,
          catatanSerahTerima: catatanSerah,
          jamSelesai,
          tindakan,
          rowNumbers: [i + 2],
          canEdit: true,
          _order: i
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
        if (!cur.isDone && isStatusDone(status)) {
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

  // Finalisasi inspeksi (Temuan & Complain 100% eksklusif dari sheet COMPLAIN_TEMUAN, 1 ID Unik = 1 Data)
  const inspections = [];

  for (const idKey of Object.keys(inspectionMap)) {
    const rec = inspectionMap[idKey];
    let baik = 0, kurang = 0, tidak = 0, belum = 0;
    for (const it of rec.items) {
      if (it.kondisi === 'TIDAK BAIK') tidak++;
      else if (it.kondisi === 'KURANG BAIK') kurang++;
      else if (it.kondisi === 'BAIK') baik++;
      else belum++;
    }
    delete rec._itemKeys;
    rec.staffDisplay = rec.staffList.join(', ');
    rec.itemSummary = { total: rec.items.length, baik, kurangBaik: kurang, tidakBaik: tidak, belumDiisi: belum };

    inspections.push(rec);
  }

  inspections.sort((a, b) => {
    if (b.dateIso !== a.dateIso) return (b.dateIso || '').localeCompare(a.dateIso || '');
    return (b.time || '').localeCompare(a.time || '');
  });

  // Finalisasi complain + hitung umur (jam) WITA
  const complains = Object.keys(complainMap).map((idKey) => {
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
  });

  complains.sort((a, b) => {
    if (b.dateIso !== a.dateIso) return (b.dateIso || '').localeCompare(a.dateIso || '');
    return (b._order || 0) - (a._order || 0);
  });

  // Monitoring Level Tangki & BBM (otomatis data terbaru)
  const tankFuel = buildTankFuelMonitoring(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows);

  const latencyMs = Date.now() - t0;
  return {
    meta: {
      appTitle: APP_CONFIG.appTitle,
      spreadsheetId,
      timezone: APP_CONFIG.timezone,
      todayIso: todayParts.iso,
      todayDisplay: todayParts.display,
      syncedAt: todayParts.timestamp,
      latencyMs,
      tabsLoaded: tabsOk,
      tabsTotal: SHEET_TABS.length,
      writeBackReady: !!APP_CONFIG.appsScriptUrl,
      anomalies
    },
    inspections,
    detailItems,
    complains,
    tankFuel,
    specialized: {
      gas: gasRows,
      hydrant: hydrantRows,
      utilityMall: utilityMallRows,
      utilityChiller: utilityChillerRows,
      putr: putrRows
    }
  };
}

function buildTankFuelMonitoring(utilityMallRows, hydrantRows, gensetFuelEvents, gasRows) {
  let gwtItem = null;
  for (const r of utilityMallRows) {
    const p = parsePercentValue(r.gwt);
    if (p.percent !== null) {
      gwtItem = {
        key: 'gwt', label: 'Level Air GWT', source: 'UTILITY MALL',
        percent: p.percent, displayValue: r.gwt || `${p.percent}%`,
        updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40
      };
      break;
    }
  }

  let recycleItem = null;
  for (const r of utilityMallRows) {
    const p = parsePercentValue(r.recycle);
    if (p.percent !== null) {
      recycleItem = {
        key: 'recycle', label: 'Tangki Recycle', source: 'UTILITY MALL',
        percent: p.percent, displayValue: r.recycle || `${p.percent}%`,
        updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40
      };
      break;
    }
  }

  let hydrantItem = null;
  for (const r of hydrantRows) {
    const p = parsePercentValue(r.levelSolar);
    if (p.percent !== null || r.levelSolar) {
      hydrantItem = {
        key: 'hydrant_solar', label: 'Solar Hydrant Pump', source: 'HYDRANT',
        percent: p.percent !== null ? p.percent : 0, displayValue: r.levelSolar || `${p.percent}%`,
        updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 60, thresholdCrit: 40
      };
      break;
    }
  }

  gensetFuelEvents.sort((a, b) => (b.dateIso !== a.dateIso ? (b.dateIso || '').localeCompare(a.dateIso || '') : (b.rowIdx || 0) - (a.rowIdx || 0)));
  let bbmHarian = null;
  let bbmBulanan = null;
  for (const ev of gensetFuelEvents) {
    if (!bbmHarian && ev.fuelDaily) {
      const p = parsePercentValue(ev.fuelDaily);
      bbmHarian = {
        key: 'genset_harian', label: 'BBM Harian Genset', source: 'GENSET',
        percent: p.percent, displayValue: ev.fuelDaily,
        updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40
      };
    }
    if (!bbmBulanan && ev.fuelMonthly) {
      const p = parsePercentValue(ev.fuelMonthly);
      bbmBulanan = {
        key: 'genset_bulanan', label: 'BBM Bulanan Genset', source: 'GENSET',
        percent: p.percent, displayValue: ev.fuelMonthly,
        updatedAt: ev.dateDisplay || '-', unitCode: ev.unit || ev.id, thresholdWarn: 60, thresholdCrit: 40
      };
    }
    if (bbmHarian && bbmBulanan) break;
  }

  let gas1Item = null;
  let gas2Item = null;
  for (const r of gasRows) {
    if (!gas1Item && r.volumeGas1) {
      const p1 = parsePercentValue(r.volumeGas1);
      if (p1.percent !== null) {
        gas1Item = {
          key: 'gas_1', label: 'Tangki Gas Central 1', source: 'GAS',
          percent: p1.percent, displayValue: `${p1.percent}%`,
          updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 50, thresholdCrit: 30
        };
      }
    }
    if (!gas2Item && r.volumeGas2) {
      const p2 = parsePercentValue(r.volumeGas2);
      if (p2.percent !== null) {
        gas2Item = {
          key: 'gas_2', label: 'Tangki Gas Central 2', source: 'GAS',
          percent: p2.percent, displayValue: `${p2.percent}%`,
          updatedAt: r.dateDisplay || '-', unitCode: r.id, thresholdWarn: 50, thresholdCrit: 30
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
// HOT CACHE + LIVE POLLING + SERVER-SENT EVENTS (SSE) BROADCAST
// ============================================================================

let CACHE = {
  data: null,
  hash: '',
  updatedAtMs: 0,
  inflight: null
};

const SSE_CLIENTS = new Set();

function computeDataHash(payload) {
  const stable = {
    inspections: payload.inspections,
    complains: payload.complains,
    tankFuel: payload.tankFuel,
    specialized: payload.specialized
  };
  return crypto.createHash('sha1').update(JSON.stringify(stable)).digest('hex');
}

function broadcastSse(eventName, dataObj) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
  for (const res of SSE_CLIENTS) {
    try {
      res.write(msg);
    } catch {
      SSE_CLIENTS.delete(res);
    }
  }
}

async function refreshCache(forceBroadcast = false) {
  if (CACHE.inflight) return CACHE.inflight;
  CACHE.inflight = (async () => {
    try {
      const payload = await buildLiveDashboardPayload();
      const nextHash = computeDataHash(payload);
      const changed = nextHash !== CACHE.hash;
      CACHE.data = payload;
      CACHE.hash = nextHash;
      CACHE.updatedAtMs = Date.now();

      if ((changed || forceBroadcast) && SSE_CLIENTS.size > 0) {
        broadcastSse('update', {
          changed,
          syncedAt: payload.meta.syncedAt,
          latencyMs: payload.meta.latencyMs,
          counts: {
            inspections: payload.inspections.length,
            complains: payload.complains.length
          }
        });
      }
      return payload;
    } finally {
      CACHE.inflight = null;
    }
  })();
  return CACHE.inflight;
}

// Background polling otomatis setiap 15 detik untuk deteksi perubahan live dari AppSheet/Sheets
setInterval(() => {
  refreshCache(false).catch((err) => console.warn('[poll] Error:', err.message));
}, APP_CONFIG.pollIntervalMs || 15000);

// Keep-alive heartbeat untuk koneksi SSE
setInterval(() => {
  if (SSE_CLIENTS.size > 0) {
    broadcastSse('heartbeat', { ts: getTodayWitaParts().timestamp, clients: SSE_CLIENTS.size });
  }
}, 25000);

// ============================================================================
// BRIDGE WRITE-BACK KE GOOGLE APPS SCRIPT (POST)
// ============================================================================

async function callAppsScriptBridge(action, payload) {
  const url = String(APP_CONFIG.appsScriptUrl || '').trim();
  if (!url) {
    return {
      ok: false,
      needsSetup: true,
      error: 'URL Web App Google Apps Script belum dihubungkan. Klik tombol "Koneksi Sheet" di pojok kanan atas untuk menghubungkan write-back langsung ke Google Sheets.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload })
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      return json;
    } catch {
      return {
        ok: false,
        error: `Respons Apps Script bukan JSON (HTTP ${res.status}). Pastikan Web App sudah di-deploy ulang dengan akses "Anyone" dan kode Code.gs terbaru.`
      };
    }
  } catch (err) {
    return { ok: false, error: `Gagal menghubungi Apps Script: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// HTTP SERVER & REST + SSE ROUTES
// ============================================================================

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error('Payload terlalu besar'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON tidak valid'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // 1) Frontend HTML & static JS client
  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html' || pathname === '/Index.html')) {
    try {
      const html = fs.readFileSync(INDEX_FILE, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(html);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Gagal memuat index.html: ' + err.message);
    }
  }

  if (req.method === 'GET' && pathname === '/sheets-live-client.js') {
    try {
      const js = fs.readFileSync(CLIENT_JS_FILE, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(js);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('sheets-live-client.js tidak ditemukan');
    }
  }

  // 2) Download / Copy Code.gs (untuk mempermudah user paste ke Apps Script)
  if (req.method === 'GET' && (pathname === '/api/code-gs' || pathname === '/Code.gs')) {
    try {
      const gs = fs.readFileSync(CODE_GS_FILE, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(gs);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // 3) Live Dashboard JSON (super cepat dari hot cache, atau ?force=1 untuk sync langsung)
  if (req.method === 'GET' && pathname === '/api/data') {
    try {
      const force = parsedUrl.searchParams.get('force') === '1';
      const stale = !CACHE.data || (Date.now() - CACHE.updatedAtMs > 12000);
      const data = (force || stale) ? await refreshCache(false) : CACHE.data;
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // 4) Server-Sent Events (SSE) Real-Time Stream
  if (req.method === 'GET' && pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: getTodayWitaParts().timestamp })}\n\n`);
    SSE_CLIENTS.add(res);
    req.on('close', () => SSE_CLIENTS.delete(res));
    return;
  }

  // 5) Konfigurasi Koneksi Spreadsheet / Apps Script Write-Back
  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, {
      ok: true,
      spreadsheetId: APP_CONFIG.spreadsheetId,
      appsScriptUrl: APP_CONFIG.appsScriptUrl,
      writeBackReady: !!APP_CONFIG.appsScriptUrl,
      pollIntervalMs: APP_CONFIG.pollIntervalMs,
      sseClients: SSE_CLIENTS.size,
      cacheAgeMs: CACHE.updatedAtMs ? Date.now() - CACHE.updatedAtMs : null
    });
  }

  if (req.method === 'POST' && pathname === '/api/config') {
    try {
      const body = await readJsonBody(req);
      const nextUrl = typeof body.appsScriptUrl === 'string' ? body.appsScriptUrl.trim() : APP_CONFIG.appsScriptUrl;
      const nextSheetId = typeof body.spreadsheetId === 'string' && body.spreadsheetId.trim()
        ? body.spreadsheetId.trim()
        : APP_CONFIG.spreadsheetId;

      APP_CONFIG = saveConfig({ appsScriptUrl: nextUrl, spreadsheetId: nextSheetId });

      let pingResult = null;
      if (body.testConnection && nextUrl) {
        pingResult = await callAppsScriptBridge('ping', {});
      }
      if (CACHE.data && CACHE.data.meta) {
        CACHE.data.meta.writeBackReady = !!APP_CONFIG.appsScriptUrl;
      }
      return sendJson(res, 200, {
        ok: true,
        writeBackReady: !!APP_CONFIG.appsScriptUrl,
        appsScriptUrl: APP_CONFIG.appsScriptUrl,
        ping: pingResult
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 6) Write-Back Update Complain -> langsung update sheet COMPLAIN_TEMUAN
  if (req.method === 'POST' && pathname === '/api/complain/update') {
    try {
      const payload = await readJsonBody(req);
      const result = await callAppsScriptBridge('updateComplain', payload);
      if (!result || !result.ok) {
        return sendJson(res, result && result.needsSetup ? 428 : 502, result || { ok: false, error: 'Gagal update spreadsheet.' });
      }
      const freshData = await refreshCache(true);
      return sendJson(res, 200, {
        ok: true,
        updatedRows: result.updatedRows || 1,
        message: result.message || 'Status complain berhasil disimpan langsung ke Google Sheets.',
        data: freshData
      });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // 7) Write-Back Normalisasi Jam & Tanggal langsung di file Spreadsheet
  if (req.method === 'POST' && pathname === '/api/normalize') {
    try {
      const result = await callAppsScriptBridge('normalizeAll', {});
      if (!result || !result.ok) {
        return sendJson(res, result && result.needsSetup ? 428 : 502, result || { ok: false, error: 'Gagal normalisasi spreadsheet.' });
      }
      const freshData = await refreshCache(true);
      return sendJson(res, 200, {
        ok: true,
        timeFixed: result.timeFixed || 0,
        dateFixed: result.dateFixed || 0,
        message: result.message || 'Normalisasi jam & tanggal di spreadsheet selesai.',
        data: freshData
      });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // 8) Health check
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      app: APP_CONFIG.appTitle,
      timezone: APP_CONFIG.timezone,
      time: getTodayWitaParts().timestamp,
      cached: !!CACHE.data,
      writeBackReady: !!APP_CONFIG.appsScriptUrl
    });
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, error: 'Endpoint tidak ditemukan.' }));
});

server.listen(PORT, HOST, () => {
  console.log('====================================================================');
  console.log(`  NIPAH ENGINEERING — OPERATIONAL ENGINEERING MONITORING (LIVE)`);
  console.log(`  URL Lokal   : http://localhost:${PORT}`);
  console.log(`  Spreadsheet : ${APP_CONFIG.spreadsheetId}`);
  console.log(`  Write-Back  : ${APP_CONFIG.appsScriptUrl ? 'TERHUBUNG' : 'Belum diatur (atur via tombol Koneksi Sheet)'}`);
  console.log(`  Auto-Sync   : Tiap ${(APP_CONFIG.pollIntervalMs || 15000) / 1000} detik + SSE Real-Time Push`);
  console.log('====================================================================');
  // Pre-warm cache langsung saat startup agar buka browser langsung instan (< 50ms)!
  refreshCache(false)
    .then((d) => console.log(`[warmup] Siap! ${d.inspections.length} inspeksi unik, ${d.complains.length} complain unik (${d.meta.latencyMs} ms)`))
    .catch((e) => console.warn('[warmup] Peringatan:', e.message));
});
