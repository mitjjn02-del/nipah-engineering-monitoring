/**
 * ============================================================================
 * NIPAH ENGINEERING — ADMIN CONTROL MODULE (PRIVATE PIN-LOCKED)
 * Fitur khusus Admin (tersembunyi total pada Mode Publik / link yang dibagikan):
 * 1. Login PIN Admin (verifikasi SHA-256, sesi hanya di browser Admin)
 * 2. Upload 1x/bulan Jadwal Absen/Shift (.pdf, .xlsx, .xls, .csv) ->
 *    cek otomatis karyawan masuk kerja yang belum mengisi AppSheet + WA reminder
 * 3. Upload 1x/bulan Jadwal PM AC FCU (.pdf, .xlsx, .xls, .csv) ->
 *    cek otomatis tenant/unit FCU yang belum di-PM di AppSheet + WA reminder
 * ============================================================================
 */
(function (global) {
  'use strict';

  // SHA-256 hash dari PIN Admin (PIN tidak disimpan sebagai teks biasa)
  const ADMIN_PIN_HASH = '0c8d4190f389b599a0c0625c52602eb9fb4b7a1e769f07ac1f553caaf34b19cb';

  const KEY_SESSION = 'nipah_admin_unlocked_v1';
  const KEY_ABSEN = 'nipah_admin_absen_data_v1';
  const KEY_FCU = 'nipah_admin_fcu_data_v1';
  const KEY_EXCLUDE_NON_TECH = 'nipah_admin_excl_nontech_v1';
  const KEY_FCU_EXEMPT = 'nipah_admin_fcu_exempt_v1';
  const KEY_FCU_AC_ONLY = 'nipah_admin_fcu_ac_only_v1';
  const KEY_FCU_TARGET_MODE = 'nipah_admin_fcu_target_mode_v1';
  const KEY_FCU_OVERRIDES = 'nipah_admin_fcu_overrides_v1';

  const MONTH_NAMES_ID = [
    'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
    'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
  ];

  const ADMIN_STATE = {
    unlocked: false,
    activeTab: 'ABSEN',
    selectedDateIso: '',
    fcuFilter: 'PENDING', // PENDING (Hari Ini + Terlewat), TODAY, OVERDUE, DONE, UPCOMING, ALL
    complainFilter: 'OPEN', // OPEN | ALL
    excludeNonTech: true,
    fcuAcOnly: false,
    fcuTargetMode: 'UNIT', // 'UNIT' (kolom Jumlah Unit) | 'PHASE' (kolom Jenis FCU / Phase)
    fcuExemptMap: {},
    fcuOverrides: {},
    absenData: null,
    fcuData: null,
    lastAbsenSummary: null,
    lastFcuSummary: null,
    domMounted: false
  };

  // ==========================================================================
  // UTILITAS DASAR & HASH SHA-256
  // ==========================================================================

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function getTodayWitaIso() {
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit'
      });
      const parts = fmt.formatToParts(new Date());
      const map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      if (map.year && map.month && map.day) return map.year + '-' + map.month + '-' + map.day;
    } catch (e) {}
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function isoToDmy(iso) {
    if (!iso || iso.length < 10) return '-';
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  }

  async function sha256Hex(str) {
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    // Fallback murni JS jika dibuka di non-HTTPS localhost
    function rightRotate(v, a) { return (v >>> a) | (v << (32 - a)); }
    const mathPow = Math.pow, maxWord = mathPow(2, 32);
    let result = '', words = [], asciiBitLength = str.length * 8;
    const hash = [], k = [];
    let primeCounter = 0, isComposite = {};
    for (let cand = 2; primeCounter < 64; cand++) {
      if (!isComposite[cand]) {
        for (let i = 0; i < 313; i += cand) isComposite[i] = cand;
        hash[primeCounter] = (mathPow(cand, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(cand, 1 / 3) * maxWord) | 0;
      }
    }
    let ascii = str + '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((asciiBitLength / maxWord) | 0);
    words[words.length] = (asciiBitLength);
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16), oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? 0 : '') + b.toString(16);
      }
    }
    return result;
  }

  function showAdminToast(msg, isError) {
    if (typeof global.showToast === 'function') {
      global.showToast(msg, isError ? 'error' : 'success');
      return;
    }
    alert(msg);
  }

  function loadStoredState() {
    try {
      ADMIN_STATE.unlocked = localStorage.getItem(KEY_SESSION) === ADMIN_PIN_HASH;
      const excl = localStorage.getItem(KEY_EXCLUDE_NON_TECH);
      ADMIN_STATE.excludeNonTech = excl === null ? true : (excl === '1');
      ADMIN_STATE.fcuAcOnly = localStorage.getItem(KEY_FCU_AC_ONLY) === '1';
      ADMIN_STATE.fcuTargetMode = 'UNIT';
      try { localStorage.removeItem(KEY_FCU_TARGET_MODE); } catch (e) {}
      const rawExempt = localStorage.getItem(KEY_FCU_EXEMPT);
      ADMIN_STATE.fcuExemptMap = rawExempt ? (JSON.parse(rawExempt) || {}) : {};
      const rawOv = localStorage.getItem(KEY_FCU_OVERRIDES);
      ADMIN_STATE.fcuOverrides = rawOv ? (JSON.parse(rawOv) || {}) : {};
      const rawAbsen = localStorage.getItem(KEY_ABSEN);
      if (rawAbsen) ADMIN_STATE.absenData = JSON.parse(rawAbsen);
      const rawFcu = localStorage.getItem(KEY_FCU);
      if (rawFcu) ADMIN_STATE.fcuData = JSON.parse(rawFcu);
    } catch (e) {}
    ADMIN_STATE.selectedDateIso = getTodayWitaIso();
  }

  function fcuExemptKey(dateIso, staffName) {
    return String(dateIso || '').trim() + '|' + normName(staffName);
  }

  function isStaffExemptFromFcu(dateIso, staffName) {
    const map = ADMIN_STATE.fcuExemptMap || {};
    return Boolean(map[fcuExemptKey(dateIso, staffName)] || map['ALL|' + normName(staffName)]);
  }

  function saveFcuExemptMap() {
    try {
      localStorage.setItem(KEY_FCU_EXEMPT, JSON.stringify(ADMIN_STATE.fcuExemptMap || {}));
    } catch (e) {}
  }

  function fcuRowOverrideKey(fcu, sched) {
    return String(fcu.year) + '-' + pad2(fcu.month) + '#' + String(sched.no);
  }

  function saveFcuOverrides() {
    try {
      localStorage.setItem(KEY_FCU_OVERRIDES, JSON.stringify(ADMIN_STATE.fcuOverrides || {}));
    } catch (e) {}
  }

  function saveAbsenData(data) {
    ADMIN_STATE.absenData = data;
    try {
      if (data) localStorage.setItem(KEY_ABSEN, JSON.stringify(data));
      else localStorage.removeItem(KEY_ABSEN);
    } catch (e) {
      showAdminToast('Gagal menyimpan absen ke browser: ' + e.message, true);
    }
  }

  function saveFcuData(data) {
    ADMIN_STATE.fcuData = data;
    try {
      if (data) localStorage.setItem(KEY_FCU, JSON.stringify(data));
      else localStorage.removeItem(KEY_FCU);
    } catch (e) {
      showAdminToast('Gagal menyimpan jadwal FCU ke browser: ' + e.message, true);
    }
  }

  function getLiveRaw() {
    try {
      if (typeof STATE !== 'undefined' && STATE && STATE.raw) return STATE.raw;
    } catch (e) {}
    return null;
  }

  // ==========================================================================
  // NORMALISASI NAMA STAF & TENANT (FUZZY MATCHING AKURAT)
  // ==========================================================================

  function normName(s) {
    return String(s || '')
      .toUpperCase()
      .replace(/[.,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normTenant(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\btenant\b/g, ' ')
      .replace(/\blantai\b/g, ' lt ')
      .replace(/\b(\d+)(st|nd|rd|th)\b/g, '$1')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripTenantNoise(cleanStr) {
    return String(cleanStr || '')
      .replace(/\b(fcu|ac|standing|split|cassette|ducting|unit|maintenance|cuci|pencucian|cek|indoor|outdoor|lt|gdg|gedung|lg|gf|ug|bs|basement|office|dekat|samping|depan|belakang|kasir|gudang|ruang|kelas|titik|phase)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function phoneticTenantKey(noSpaceStr) {
    let s = String(noSpaceStr || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/ph|fh/g, 'f')
      .replace(/v/g, 'f')
      .replace(/ck|ch|q|k/g, 'c')
      .replace(/sh|z/g, 's')
      .replace(/th/g, 't')
      .replace(/ou|au/g, 'o')
      .replace(/ae|ei|ey/g, 'e')
      .replace(/y/g, 'i')
      .replace(/(.)\1+/g, '$1');
    if (s.length >= 6 && s.endsWith('s')) s = s.slice(0, -1);
    return s;
  }

  function extractTenantAliases(rawTenant) {
    const raw = String(rawTenant || '').trim();
    const aliases = new Set();
    const fullClean = normTenant(raw);
    if (fullClean) aliases.add(fullClean);

    // Versi tanpa kurung mis. "Uniqlo (FCU 1, 2, 3)" -> "uniqlo"
    const noParen = normTenant(raw.replace(/\([^)]*\)/g, ' '));
    if (noParen) aliases.add(noParen);

    // Versi isi dalam kurung (kecuali FCU 1,2,3) mis. "White Mode (Bellagio)" -> "bellagio", "Hardware (ZAP)" -> "zap"
    // Khusus "(ex ...)" mis. "New Fun World (ex Miniso)": JANGAN ambil "miniso" atau "exminiso" berdiri sendiri
    // agar tidak bentrok dengan tenant "Miniso" atau "Fun World Frenzy"!
    const parenMatches = raw.match(/\(([^)]+)\)/g) || [];
    parenMatches.forEach(function (pm) {
      const rawInner = pm.slice(1, -1).trim();
      if (/^fcu\b/i.test(rawInner)) return;
      if (/^ex\s+/i.test(rawInner)) {
        const afterEx = rawInner.replace(/^ex\s+/i, '').trim();
        const baseShort = noParen.replace(/^new\s+/i, '').trim();
        if (baseShort && afterEx) {
          aliases.add(normTenant(baseShort + ' ex ' + afterEx));
          aliases.add(normTenant(baseShort + ' x' + afterEx));
          aliases.add(normTenant(baseShort.replace(/\s+/g, '') + ' x' + afterEx));
          aliases.add(normTenant(baseShort.replace(/\s+/g, '') + ' ex' + afterEx));
        }
      } else {
        const cleanInner = normTenant(rawInner);
        if (cleanInner && cleanInner.length >= 2) aliases.add(cleanInner);
      }
    });

    // Singkatan & variasi penulisan populer di Nipah Mall
    if (noParen.indexOf('kalla business school') !== -1) aliases.add('kbs');
    if (noParen.indexOf('urban fashion') !== -1) {
      aliases.add('ufcs');
      aliases.add('urban co');
      aliases.add('urbanco');
      aliases.add('urban fashion');
    }
    if (noParen.indexOf('bakso lapangan tembak') !== -1) aliases.add('blt');
    if (noParen.indexOf('ramen1') !== -1 || noParen.indexOf('ramen 1') !== -1) {
      aliases.add('ramen1');
      aliases.add('ramen 1');
    }
    if (noParen.indexOf('4finger') !== -1 || noParen.indexOf('4 finger') !== -1) {
      aliases.add('4finger');
      aliases.add('4 finger');
      aliases.add('4fingers');
    }
    if ((noParen.indexOf('fun world') !== -1 || noParen.indexOf('funworld') !== -1) && fullClean.indexOf('miniso') !== -1) {
      aliases.add('funworld xminiso');
      aliases.add('funworld exminiso');
      aliases.add('funworld ex miniso');
      aliases.add('fun world xminiso');
      aliases.add('fun world ex miniso');
    }
    if (noParen.indexOf('kidzilandia') !== -1 || noParen.indexOf('kidzlandia') !== -1) {
      aliases.add('kidzlandia');
      aliases.add('kidzilandia');
      aliases.add('kidslandia');
    }
    if (noParen.indexOf('photomatics') !== -1) {
      aliases.add('photomatic');
      aliases.add('fhotometik');
      aliases.add('fotomatik');
    }
    if (noParen === 'd sound' || noParen === 'dsound') {
      aliases.add('dsound');
      aliases.add('d sound');
      aliases.add('desound');
    }
    if (noParen.indexOf('timezone') !== -1 || noParen.indexOf('time zone') !== -1) {
      aliases.add('timezone');
      aliases.add('time zone');
    }
    if (noParen.indexOf('fit hub') !== -1 || noParen.indexOf('fithub') !== -1) {
      aliases.add('fithub');
      aliases.add('fit hub');
    }
    if (noParen.indexOf('mr diy') !== -1 || noParen.indexOf('mrdiy') !== -1) {
      aliases.add('mr diy');
      aliases.add('mrdiy');
      aliases.add('diy');
    }
    if (noParen.indexOf('bikin bikin') !== -1) {
      aliases.add('bikin bikin');
      aliases.add('bikinbikin');
    }
    if (noParen.indexOf('sport station') !== -1) {
      aliases.add('sportstation');
      aliases.add('sports station');
    }
    if (noParen.indexOf('bodyshop') !== -1 || noParen.indexOf('body shop') !== -1) {
      aliases.add('bodyshop');
      aliases.add('body shop');
    }
    return Array.from(aliases);
  }

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = new Array(n + 1);
    for (let j = 0; j <= n; j++) dp[j] = j;
    for (let i = 1; i <= m; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= n; j++) {
        const temp = dp[j];
        dp[j] = a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
        prev = temp;
      }
    }
    return dp[n];
  }

  function tenantMatchesText(schedAliases, inspUnit, inspLokasi, inspCatatan) {
    const unitRaw = String(inspUnit || '').trim();
    const lokRaw = String(inspLokasi || '').trim();
    const catRaw = String(inspCatatan || '').trim();
    const unitClean = normTenant(unitRaw);
    const unitNoSpace = unitClean.replace(/\s+/g, '');
    const combinedClean = normTenant(unitRaw + ' ' + lokRaw + ' ' + catRaw);
    const combinedNoSpace = combinedClean.replace(/\s+/g, '');
    if (!combinedNoSpace || combinedNoSpace.length < 2) return false;

    // Pecah multi-tenant pada kolom Unit (mis. "Excelso dan timur resto", "HAVA/Huawei")
    // serta siapkan versi bersih tanpa kata pengganggu ("FCU", "AC", "Tenant", "Lt 1", dll.)
    const candidateParts = [];
    const seenParts = new Set();
    function pushCandidate(str) {
      const c = normTenant(str);
      if (c && c.length >= 2 && !seenParts.has(c)) {
        seenParts.add(c);
        candidateParts.push(c);
      }
      const core = stripTenantNoise(c);
      if (core && core.length >= 2 && !seenParts.has(core)) {
        seenParts.add(core);
        candidateParts.push(core);
      }
      const coreNoTrailingNum = core.replace(/\s+\d+$/, '').trim();
      if (coreNoTrailingNum && coreNoTrailingNum.length >= 2 && !seenParts.has(coreNoTrailingNum)) {
        seenParts.add(coreNoTrailingNum);
        candidateParts.push(coreNoTrailingNum);
      }
    }

    pushCandidate(unitRaw);
    unitRaw.split(/\s*(?:\/|,|\bdan\b)\s*/i).forEach(pushCandidate);

    // Jika kolom Unit kosong atau cuma angka/kata generik ("1", "2", "3", "FCU", "AC standing"), ikutkan kolom Lokasi
    const unitCoreCheck = stripTenantNoise(unitClean).replace(/\d+/g, '').trim();
    if (!unitCoreCheck || unitCoreCheck.length < 2) {
      pushCandidate(lokRaw);
      lokRaw.split(/\s*(?:\/|,|\bdan\b)\s*/i).forEach(pushCandidate);
    }

    function fuzzyPairMatch(alNoSpace, alPhon, candNoSpace) {
      if (!alNoSpace || !candNoSpace) return false;
      if (candNoSpace === alNoSpace) return true;
      const candPhon = phoneticTenantKey(candNoSpace);
      if (alPhon.length >= 4 && candPhon === alPhon) return true;

      // Substring aman (spasi sudah dihapus -> "time zone" == "timezone", "fit hub" == "fithub", "d sound" == "dsound")
      if (alNoSpace.length >= 4 && candNoSpace.length >= 4) {
        if (candNoSpace.indexOf(alNoSpace) !== -1) return true;
        if (alNoSpace.indexOf(candNoSpace) !== -1 && candNoSpace.length >= alNoSpace.length * 0.72) return true;
      }

      // Toleransi typo huruf (Levenshtein + Phonetic) hanya untuk nama >= 5 karakter agar nama pendek (Azko/Acer/Gosh/Hero) tidak saling tertukar
      const maxLen = Math.max(alNoSpace.length, candNoSpace.length);
      if (alNoSpace.length >= 5 && candNoSpace.length >= 5 && Math.abs(alNoSpace.length - candNoSpace.length) <= 3) {
        const dist = levenshtein(alNoSpace, candNoSpace);
        if ((1 - dist / maxLen) >= 0.72) return true;
        const maxPhon = Math.max(alPhon.length, candPhon.length);
        if (alPhon.length >= 5 && candPhon.length >= 5 && Math.abs(alPhon.length - candPhon.length) <= 3) {
          const distPhon = levenshtein(alPhon, candPhon);
          if ((1 - distPhon / maxPhon) >= 0.75) return true;
        }
      }
      return false;
    }

    for (let i = 0; i < schedAliases.length; i++) {
      const al = schedAliases[i];
      if (!al || al.length < 2) continue;
      const alNoSpace = al.replace(/\s+/g, '');
      const alPhon = phoneticTenantKey(alNoSpace);
      const alWordCount = al.split(/\s+/).length;

      // 1. Exact match, tanpa-spasi match, atau word-boundary match (menangkap spasi salah: "time zone" <-> "timezone", "d sound" <-> "dsound", "C&F", "H&M", "KBS")
      const escTokens = al.split(/\s+/).map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
      const wbRegex = new RegExp('(?:^|\\s)' + escTokens.join('\\s*') + '(?:$|\\s)', 'i');
      if (unitClean && (unitClean === al || unitNoSpace === alNoSpace || wbRegex.test(unitClean))) return true;
      if (wbRegex.test(combinedClean)) return true;

      // 2. Cek setiap kandidat bagian Unit (dan Lokasi jika Unit hanya angka/"FCU"), termasuk sliding-window kata
      for (let p = 0; p < candidateParts.length; p++) {
        const up = candidateParts[p];
        const upNoSpace = up.replace(/\s+/g, '');
        if (fuzzyPairMatch(alNoSpace, alPhon, upNoSpace)) return true;

        // Sliding window kata untuk kalimat panjang (mis. "ac mr dir gudang" -> window "mr dir" cocok "mr diy")
        const words = up.split(/\s+/).filter(Boolean);
        if (words.length > alWordCount && alNoSpace.length >= 5) {
          const minW = Math.max(1, alWordCount);
          const maxW = Math.min(words.length, alWordCount + 1);
          for (let wLen = minW; wLen <= maxW; wLen++) {
            for (let start = 0; start <= words.length - wLen; start++) {
              const winNoSpace = words.slice(start, start + wLen).join('');
              if (fuzzyPairMatch(alNoSpace, alPhon, winNoSpace)) return true;
            }
          }
        }
      }

      // 3. Substring fallback tanpa spasi untuk nama panjang >= 5 huruf di gabungan Unit + Lokasi + Catatan
      if (alNoSpace.length >= 5 && combinedNoSpace.indexOf(alNoSpace) !== -1) return true;
    }
    return false;
  }

  // ==========================================================================
  // PARSER PDF (PDF.JS) & EXCEL/CSV (SHEETJS)
  // ==========================================================================

  async function extractPdfPageLines(arrayBuffer) {
    if (!global.pdfjsLib) {
      throw new Error('Library PDF.js belum termuat. Muat ulang halaman atau gunakan file Excel (.xlsx/.csv).');
    }
    if (global.pdfjsLib.GlobalWorkerOptions && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    const pdf = await global.pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
    const allPages = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const rawItems = tc.items
        .map(function (it) {
          return {
            str: String(it.str || '').trim(),
            x: it.transform ? it.transform[4] : 0,
            y: it.transform ? it.transform[5] : 0,
            w: it.width || 0
          };
        })
        .filter(function (it) { return it.str !== ''; });

      // Kelompokkan menjadi baris berdasarkan koordinat Y (toleransi 4px)
      rawItems.sort(function (a, b) {
        if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
        return a.x - b.x;
      });

      const lines = [];
      rawItems.forEach(function (it) {
        let matchedLine = null;
        for (let k = lines.length - 1; k >= Math.max(0, lines.length - 3); k--) {
          if (Math.abs(lines[k].y - it.y) <= 4.5) {
            matchedLine = lines[k];
            break;
          }
        }
        if (!matchedLine) {
          lines.push({ y: it.y, items: [it] });
        } else {
          matchedLine.items.push(it);
        }
      });

      lines.forEach(function (ln) {
        ln.items.sort(function (a, b) { return a.x - b.x; });
        ln.text = ln.items.map(function (it) { return it.str; }).join(' ');
      });

      allPages.push({ pageNum: p, lines: lines });
    }
    return allPages;
  }

  function detectMonthYearFromText(text, fallbackYear) {
    const up = String(text || '').toUpperCase();
    let month = 0;
    for (let i = 0; i < MONTH_NAMES_ID.length; i++) {
      if (up.indexOf(MONTH_NAMES_ID[i]) !== -1) {
        month = i + 1;
        break;
      }
    }
    const yrMatch = up.match(/\b(202[4-9]|203\d)\b/);
    const year = yrMatch ? Number(yrMatch[1]) : (fallbackYear || Number(getTodayWitaIso().slice(0, 4)));
    return { month: month || Number(getTodayWitaIso().slice(5, 7)), year: year };
  }

  function parseDateCellToIso(val, fallbackYear) {
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val.getFullYear() + '-' + pad2(val.getMonth() + 1) + '-' + pad2(val.getDate());
    }
    if (typeof val === 'number' && val > 30000 && val < 60000) {
      // Excel serial date
      const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
      return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
    }
    const s = String(val || '').trim();
    if (!s) return '';
    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) return iso[1] + '-' + pad2(Number(iso[2])) + '-' + pad2(Number(iso[3]));
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmy) {
      const d = Number(dmy[1]), m = Number(dmy[2]);
      let y = Number(dmy[3]);
      if (y < 100) y += 2000;
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) return y + '-' + pad2(m) + '-' + pad2(d);
    }
    return '';
  }

  // --- PARSER ABSEN / JADWAL SHIFT (PDF) ---
  async function parseAbsenPdf(file) {
    const buf = await file.arrayBuffer();
    const pages = await extractPdfPageLines(buf);
    const fullText = pages.map(function (p) { return p.lines.map(function (l) { return l.text; }).join('\n'); }).join('\n');
    const detected = detectMonthYearFromText(fullText + ' ' + file.name);

    const rows = [];
    const seenStaff = new Set();

    pages.forEach(function (pg) {
      // Cari baris header tanggal 1..31 untuk mendapatkan koordinat X tiap tanggal
      let dayCols = null; // [{ day: 1, x: ... }, ...]
      let headerIdx = -1;

      for (let i = 0; i < pg.lines.length; i++) {
        const ln = pg.lines[i];
        const nums = [];
        ln.items.forEach(function (it) {
          // Bisa jadi 1 item berisi "1 2 3" atau masing-masing "1", "2", "3"
          const tokens = it.str.split(/\s+/).filter(Boolean);
          if (tokens.length === 1 && /^\d{1,2}$/.test(tokens[0])) {
            const v = Number(tokens[0]);
            if (v >= 1 && v <= 31) nums.push({ day: v, x: it.x + (it.w || 0) / 2 });
          } else if (tokens.length > 1 && tokens.every(function (t) { return /^\d{1,2}$/.test(t); })) {
            const step = (it.w || tokens.length * 14) / tokens.length;
            tokens.forEach(function (t, ti) {
              const v = Number(t);
              if (v >= 1 && v <= 31) nums.push({ day: v, x: it.x + step * (ti + 0.5) });
            });
          }
        });
        const uniqueDays = new Set(nums.map(function (n) { return n.day; }));
        if (uniqueDays.size >= 25 && uniqueDays.has(1) && uniqueDays.has(28)) {
          dayCols = nums.sort(function (a, b) { return a.day - b.day; });
          headerIdx = i;
          break;
        }
      }

      if (!dayCols || dayCols.length < 25) return;

      const firstDayX = dayCols[0].x;
      const avgGap = dayCols.length > 1
        ? (dayCols[dayCols.length - 1].x - dayCols[0].x) / (dayCols.length - 1)
        : 20;

      const knownJobs = new Set([
        'SPV', 'AC', 'PLUMBING', 'GENSET', 'CIVIL', 'ELECTRICAL', 'ESC&LIFT',
        'ESC & LIFT', 'LIFT', 'ESCALATOR', 'PKL', 'GWT', 'MEP', 'UTILITY', 'ADMIN', 'OPERATOR'
      ]);

      for (let i = headerIdx + 1; i < pg.lines.length; i++) {
        const ln = pg.lines[i];
        const leftItems = ln.items.filter(function (it) { return it.x < firstDayX - avgGap * 0.45; });
        const rightItems = ln.items.filter(function (it) { return it.x >= firstDayX - avgGap * 0.45; });
        if (!leftItems.length) continue;

        const leftText = leftItems.map(function (it) { return it.str; }).join(' ').trim();
        if (/^(SHIFT\s*\d|CUTI|DIBUAT|DIKETAHUI|TOTAL|\d+\s+DESEMBER|\d+\s+JANUARI)/i.test(leftText)) continue;

        // Format kiri: "<NO> <NAMA> <JOBDESC>"
        const mNo = leftText.match(/^(\d{1,3})\s+(.+)$/);
        if (!mNo) continue;
        let rest = mNo[2].trim();
        let jobdesc = '';

        // Pisahkan JOBDESC dari kata terakhir (atau 2 kata terakhir jika "ESC & LIFT")
        const parts = rest.split(/\s+/);
        if (parts.length >= 2) {
          const lastUp = parts[parts.length - 1].toUpperCase();
          if (knownJobs.has(lastUp)) {
            jobdesc = lastUp;
            rest = parts.slice(0, -1).join(' ');
          } else if (parts.length >= 4 && parts.slice(-3).join(' ').toUpperCase() === 'ESC & LIFT') {
            jobdesc = 'ESC&LIFT';
            rest = parts.slice(0, -3).join(' ');
          }
        }

        const staffName = normName(rest);
        if (!staffName || staffName.length < 2 || /^\d+$/.test(staffName)) continue;

        // Petakan angka shift (1/2/3/0) berdasarkan posisi X terdekat ke dayCols
        const shifts = {};
        rightItems.forEach(function (it) {
          const toks = it.str.split(/\s+/).filter(Boolean);
          const step = toks.length > 1 ? ((it.w || toks.length * avgGap) / toks.length) : 0;
          toks.forEach(function (tok, ti) {
            const cx = toks.length > 1 ? (it.x + step * (ti + 0.5)) : (it.x + (it.w || 0) / 2);
            let bestDay = -1, bestDist = Infinity;
            for (let d = 0; d < dayCols.length; d++) {
              const dist = Math.abs(cx - dayCols[d].x);
              if (dist < bestDist) { bestDist = dist; bestDay = dayCols[d].day; }
            }
            if (bestDay !== -1 && bestDist <= avgGap * 0.75) {
              const upTok = tok.toUpperCase();
              if (upTok === '1' || upTok === '2' || upTok === '3') {
                shifts[String(bestDay)] = 'SHIFT ' + upTok;
              } else if (upTok === 'SAKIT' || upTok === 'S') {
                shifts[String(bestDay)] = 'SAKIT';
              } else if (upTok === '0' || upTok === 'OFF' || upTok === 'L' || upTok === 'CUTI') {
                shifts[String(bestDay)] = 'OFF';
              }
            }
          });
        });

        if (Object.keys(shifts).length === 0) continue;
        if (!seenStaff.has(staffName)) {
          seenStaff.add(staffName);
          rows.push({ name: staffName, jobdesc: jobdesc || '-', shifts: shifts });
        }
      }
    });

    if (!rows.length) {
      throw new Error('Tidak ditemukan tabel jadwal shift (1–31) di PDF ini. Pastikan file PDF bukan hasil scan gambar.');
    }

    return {
      fileName: file.name,
      uploadedAt: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
      month: detected.month,
      year: detected.year,
      rows: rows
    };
  }

  // --- PARSER ABSEN / JADWAL SHIFT (EXCEL / CSV) ---
  async function parseAbsenSpreadsheet(file) {
    if (!global.XLSX) throw new Error('Library SheetJS (XLSX) belum termuat.');
    const buf = await file.arrayBuffer();
    const wb = global.XLSX.read(buf, { type: 'array', cellDates: true });
    const sh = wb.Sheets[wb.SheetNames[0]];
    const grid = global.XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' });

    const topText = grid.slice(0, 6).map(function (r) { return r.join(' '); }).join(' ') + ' ' + file.name;
    const detected = detectMonthYearFromText(topText);

    // Deteksi format Matriks (1..31)
    let headerRowIdx = -1;
    let dayColMap = {}; // colIndex -> dayNum (1..31)
    for (let r = 0; r < Math.min(grid.length, 15); r++) {
      const row = grid[r];
      const map = {};
      let cnt = 0;
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c] || '').trim();
        if (/^\d{1,2}$/.test(val)) {
          const n = Number(val);
          if (n >= 1 && n <= 31 && !Object.values(map).includes(n)) {
            map[c] = n;
            cnt++;
          }
        }
      }
      if (cnt >= 25) {
        headerRowIdx = r;
        dayColMap = map;
        break;
      }
    }

    const rows = [];
    if (headerRowIdx !== -1) {
      // Cari kolom NAMA dan JOBDESC di header atau baris di atasnya
      let colName = 1, colJob = 2;
      for (let r = Math.max(0, headerRowIdx - 2); r <= headerRowIdx; r++) {
        (grid[r] || []).forEach(function (h, idx) {
          const low = String(h || '').trim().toLowerCase();
          if (low === 'nama' || low.indexOf('nama') !== -1) colName = idx;
          if (low.indexOf('job') !== -1 || low.indexOf('divisi') !== -1 || low.indexOf('bagian') !== -1) colJob = idx;
        });
      }

      for (let r = headerRowIdx + 1; r < grid.length; r++) {
        const row = grid[r] || [];
        const rawName = String(row[colName] || '').trim();
        if (!rawName || /^(shift\s*\d|cuti|total|dibuat|diketahui)/i.test(rawName)) continue;
        const staffName = normName(rawName);
        if (!staffName || /^\d+$/.test(staffName)) continue;
        const jobdesc = String(row[colJob] || '').trim().toUpperCase() || '-';

        const shifts = {};
        let hasAny = false;
        Object.keys(dayColMap).forEach(function (cIdx) {
          const day = dayColMap[cIdx];
          const v = String(row[Number(cIdx)] || '').trim().toUpperCase();
          if (v === '1' || v === '2' || v === '3' || v === 'S1' || v === 'S2' || v === 'S3' || v === 'SHIFT 1' || v === 'SHIFT 2' || v === 'SHIFT 3') {
            shifts[String(day)] = 'SHIFT ' + v.replace(/[^123]/g, '');
            hasAny = true;
          } else if (v === 'HADIR' || v === 'MASUK' || v === 'H' || v === 'P' || v === 'M') {
            shifts[String(day)] = 'HADIR';
            hasAny = true;
          } else if (v === 'SAKIT' || v === 'S') {
            shifts[String(day)] = 'SAKIT';
          } else if (v === '0' || v === 'OFF' || v === 'CUTI' || v === 'LIBUR' || v === 'L') {
            shifts[String(day)] = 'OFF';
          }
        });
        if (hasAny) rows.push({ name: staffName, jobdesc: jobdesc, shifts: shifts });
      }
    } else {
      // Fallback: format daftar baris (Tanggal | Nama | Shift/Status)
      const hdr = (grid[0] || []).map(function (x) { return String(x || '').trim().toLowerCase(); });
      const cTgl = hdr.findIndex(function (h) { return h.indexOf('tanggal') !== -1 || h === 'tgl'; });
      const cNama = hdr.findIndex(function (h) { return h.indexOf('nama') !== -1 || h.indexOf('staf') !== -1; });
      const cShift = hdr.findIndex(function (h) { return h.indexOf('shift') !== -1 || h.indexOf('status') !== -1 || h.indexOf('ket') !== -1; });
      const cJob = hdr.findIndex(function (h) { return h.indexOf('job') !== -1 || h.indexOf('divisi') !== -1; });

      if (cTgl === -1 || cNama === -1) {
        throw new Error('Format Excel/CSV absen tidak dikenali. Gunakan format matriks 1–31 atau kolom Tanggal + Nama + Shift.');
      }
      const byStaff = {};
      for (let r = 1; r < grid.length; r++) {
        const row = grid[r] || [];
        const iso = parseDateCellToIso(row[cTgl], detected.year);
        const nm = normName(row[cNama]);
        if (!iso || !nm) continue;
        const day = Number(iso.slice(8, 10));
        detected.month = Number(iso.slice(5, 7));
        detected.year = Number(iso.slice(0, 4));
        const st = cShift !== -1 ? String(row[cShift] || '').trim().toUpperCase() : 'HADIR';
        if (/^(0|OFF|LIBUR|CUTI|IZIN|SAKIT|ALPA|TIDAK HADIR)$/.test(st)) continue;
        if (!byStaff[nm]) byStaff[nm] = { name: nm, jobdesc: cJob !== -1 ? String(row[cJob] || '-').trim().toUpperCase() : '-', shifts: {} };
        byStaff[nm].shifts[String(day)] = /^[123]$/.test(st) ? ('SHIFT ' + st) : (st || 'HADIR');
      }
      Object.values(byStaff).forEach(function (obj) { rows.push(obj); });
    }

    if (!rows.length) throw new Error('Tidak ada data karyawan yang terbaca dari file absen.');
    return {
      fileName: file.name,
      uploadedAt: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
      month: detected.month,
      year: detected.year,
      rows: rows
    };
  }

  // --- PARSER JADWAL PM AC FCU (PDF) ---
  async function parseFcuPdf(file) {
    const buf = await file.arrayBuffer();
    const pages = await extractPdfPageLines(buf);
    const items = [];
    let monthLabel = '';

    pages.forEach(function (pg) {
      pg.lines.forEach(function (ln) {
        const txt = ln.text.replace(/\s+/g, ' ').trim();
        if (!monthLabel && /SCHEDULE\s+PENCUCIAN/i.test(txt)) monthLabel = txt;

        // Cocokkan pola: "<NO> <TENANT> <DD/MM/YYYY> <Pagi|Sore|Malam> <HH.MM - HH.MM> <JUMLAH> <LANTAI> <GEDUNG> <N Phase>"
        const m = txt.match(/^(\d{1,3})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})\s+(Pagi|Sore|Malam)\s+([\d.:\s\-]+?)\s+(\d{1,2})\s+(\S+)\s+(\S+)\s+(\d+\s*Phase)$/i);
        if (m) {
          const iso = parseDateCellToIso(m[3]);
          items.push({
            no: Number(m[1]),
            tenant: m[2].trim(),
            dateIso: iso,
            dateDisplay: m[3],
            sesi: m[4].trim(),
            jam: m[5].trim(),
            jumlahUnit: Number(m[6]) || 1,
            lantai: m[7].trim(),
            gedung: m[8].trim(),
            jenisFcu: m[9].trim()
          });
          return;
        }

        // Pola cadangan bila Phase atau Gedung sedikit berbeda
        const m2 = txt.match(/^(\d{1,3})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})\s+(Pagi|Sore|Malam)\s+([\d.:]+\s*-\s*[\d.:]+)\s+(\d{1,2})\s+(.+)$/i);
        if (m2) {
          const tail = m2[7].trim().split(/\s+/);
          const iso = parseDateCellToIso(m2[3]);
          items.push({
            no: Number(m2[1]),
            tenant: m2[2].trim(),
            dateIso: iso,
            dateDisplay: m2[3],
            sesi: m2[4].trim(),
            jam: m2[5].trim(),
            jumlahUnit: Number(m2[6]) || 1,
            lantai: tail[0] || '-',
            gedung: tail[1] || '-',
            jenisFcu: tail.slice(2).join(' ') || '-'
          });
        }
      });
    });

    if (!items.length) {
      throw new Error('Tidak ditemukan baris jadwal PM FCU (DD/MM/YYYY) pada PDF ini.');
    }

    items.sort(function (a, b) {
      if (a.dateIso !== b.dateIso) return a.dateIso.localeCompare(b.dateIso);
      return a.no - b.no;
    });

    const firstIso = items[0].dateIso || getTodayWitaIso();
    return {
      fileName: file.name,
      uploadedAt: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
      month: Number(firstIso.slice(5, 7)),
      year: Number(firstIso.slice(0, 4)),
      title: monthLabel || file.name,
      rows: items
    };
  }

  // --- PARSER JADWAL PM AC FCU (EXCEL / CSV) ---
  async function parseFcuSpreadsheet(file) {
    if (!global.XLSX) throw new Error('Library SheetJS (XLSX) belum termuat.');
    const buf = await file.arrayBuffer();
    const wb = global.XLSX.read(buf, { type: 'array', cellDates: true });
    const sh = wb.Sheets[wb.SheetNames[0]];
    const grid = global.XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' });

    let hdrIdx = -1, cNo = -1, cTenant = -1, cTgl = -1, cSesi = -1, cJam = -1, cJml = -1, cLantai = -1, cGedung = -1, cJenis = -1;
    for (let r = 0; r < Math.min(grid.length, 12); r++) {
      const low = (grid[r] || []).map(function (x) { return String(x || '').trim().toLowerCase(); });
      const idxT = low.findIndex(function (h) { return h.indexOf('tenant') !== -1 || h.indexOf('lokasi') !== -1 || h.indexOf('unit') === 0; });
      const idxD = low.findIndex(function (h) { return h.indexOf('tanggal') !== -1 || h === 'tgl'; });
      if (idxT !== -1 && idxD !== -1) {
        hdrIdx = r;
        cTenant = idxT;
        cTgl = idxD;
        cNo = low.findIndex(function (h) { return h === 'no' || h === 'no.'; });
        low.forEach(function (h, i) {
          if (h.indexOf('waktu') !== -1 || h.indexOf('sesi') !== -1) {
            if (cSesi === -1) cSesi = i;
            else if (cJam === -1) cJam = i;
          } else if (h.indexOf('jam') !== -1 && cJam === -1) cJam = i;
          else if (h.indexOf('jumlah') !== -1) cJml = i;
          else if (h.indexOf('lantai') !== -1) cLantai = i;
          else if (h.indexOf('gedung') !== -1) cGedung = i;
          else if (h.indexOf('jenis') !== -1 || h.indexOf('phase') !== -1) cJenis = i;
        });
        break;
      }
    }
    if (hdrIdx === -1) {
      throw new Error('Header TENANT & TANGGAL tidak ditemukan di Excel/CSV jadwal PM FCU.');
    }

    const items = [];
    for (let r = hdrIdx + 1; r < grid.length; r++) {
      const row = grid[r] || [];
      const tenant = String(row[cTenant] || '').trim();
      const iso = parseDateCellToIso(row[cTgl]);
      if (!tenant || !iso) continue;
      items.push({
        no: cNo !== -1 && row[cNo] ? Number(row[cNo]) : (items.length + 1),
        tenant: tenant,
        dateIso: iso,
        dateDisplay: isoToDmy(iso),
        sesi: cSesi !== -1 ? String(row[cSesi] || '').trim() : '',
        jam: cJam !== -1 ? String(row[cJam] || '').trim() : '',
        jumlahUnit: cJml !== -1 && Number(row[cJml]) ? Number(row[cJml]) : 1,
        lantai: cLantai !== -1 ? String(row[cLantai] || '-').trim() : '-',
        gedung: cGedung !== -1 ? String(row[cGedung] || '-').trim() : '-',
        jenisFcu: cJenis !== -1 ? String(row[cJenis] || '-').trim() : '-'
      });
    }

    if (!items.length) throw new Error('Tidak ada baris jadwal PM FCU yang valid.');
    const firstIso = items[0].dateIso || getTodayWitaIso();
    return {
      fileName: file.name,
      uploadedAt: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
      month: Number(firstIso.slice(5, 7)),
      year: Number(firstIso.slice(0, 4)),
      title: file.name,
      rows: items
    };
  }

  // ==========================================================================
  // EVALUASI KEPATUHAN ABSEN VS APPSHEET & JADWAL PM FCU VS APPSHEET
  // ==========================================================================

  function buildAppSheetActivityIndex(raw) {
    // activityIndex[dateIso][normStaffName] = { total, dc, pm, comp, ids: Set }
    const idx = Object.create(null);
    if (!raw) return idx;

    function addEntry(dateIso, staffArr, kind, id) {
      if (!dateIso || !staffArr || !staffArr.length) return;
      if (!idx[dateIso]) idx[dateIso] = Object.create(null);
      staffArr.forEach(function (st) {
        const nm = normName(st);
        if (!nm) return;
        if (!idx[dateIso][nm]) idx[dateIso][nm] = { total: 0, dc: 0, pm: 0, comp: 0, ids: {} };
        const bucket = idx[dateIso][nm];
        const key = kind + ':' + (id || Math.random());
        if (bucket.ids[key]) return;
        bucket.ids[key] = true;
        bucket.total++;
        if (kind === 'PM') bucket.pm++;
        else if (kind === 'COMP') bucket.comp++;
        else bucket.dc++;
      });
    }

    (raw.inspections || []).forEach(function (r) {
      addEntry(r.dateIso, r.staffList || [], r.activity === 'PM' ? 'PM' : 'DC', r.id);
    });
    (raw.complains || []).forEach(function (c) {
      addEntry(c.dateIso, c.staffList || [], 'COMP', c.id);
    });
    (raw.inspeksiComplainEntries || []).forEach(function (c) {
      addEntry(c.dateIso, c.staffList || [], 'COMP', c.id);
    });
    const spec = raw.specialized || {};
    ['gas', 'hydrant', 'utilityMall', 'utilityChiller', 'putr'].forEach(function (k) {
      (spec[k] || []).forEach(function (s) {
        addEntry(s.dateIso, s.staffList || [], 'DC', s.id);
      });
    });
    ['gasRows', 'hydrantRows', 'utilityMallRows', 'utilityChillerRows', 'putrRows'].forEach(function (k) {
      (raw[k] || []).forEach(function (s) {
        addEntry(s.dateIso, s.staffList || [], 'DC', s.id);
      });
    });

    // Hitung juga inputan LOG CHILLER & LOG GENSET berdasarkan kolom PIC / Operator / Nama Staff
    [raw.logChiller, raw.logGenset].forEach(function (logTab) {
      if (!logTab || !logTab.headers || !logTab.rows) return;
      const cPic = logTab.headers.findIndex(function (h) {
        const low = String(h || '').trim().toLowerCase();
        return low === 'pic' || low.indexOf('operator') !== -1 || low.indexOf('staff') !== -1 || low.indexOf('staf') !== -1 || low.indexOf('nama') !== -1;
      });
      if (cPic === -1) return;
      logTab.rows.forEach(function (r) {
        const picRaw = (r.cells && r.cells[cPic]) ? String(r.cells[cPic]).trim() : '';
        if (!picRaw) return;
        const staffList = picRaw.split(/[,;/\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
        addEntry(r.dateIso, staffList, 'DC', r.id);
      });
    });

    return idx;
  }

  function findStaffActivityOnDate(dayMap, staffName) {
    if (!dayMap) return null;
    if (dayMap[staffName]) return dayMap[staffName];
    // Toleransi titik/spasi ringan tanpa mencampur "FIRMANSYAH" dengan "M FIRMANSYAH ISRA"
    const clean = staffName.replace(/\s+/g, '');
    const keys = Object.keys(dayMap);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].replace(/\s+/g, '') === clean) return dayMap[keys[i]];
    }
    return null;
  }

  function evaluateAbsenCompliance() {
    const absen = ADMIN_STATE.absenData;
    const raw = getLiveRaw();
    if (!absen || !absen.rows || !absen.rows.length) return null;

    const actIdx = buildAppSheetActivityIndex(raw);
    const todayIso = getTodayWitaIso();
    const selIso = ADMIN_STATE.selectedDateIso || todayIso;
    const selDay = Number(selIso.slice(8, 10));
    const selMonth = Number(selIso.slice(5, 7));
    const selYear = Number(selIso.slice(0, 4));
    const sameMonthAsAbsen = (selMonth === Number(absen.month) && selYear === Number(absen.year));

    const filteredStaff = absen.rows.filter(function (r) {
      if (!ADMIN_STATE.excludeNonTech) return true;
      const jb = String(r.jobdesc || '').toUpperCase();
      return jb !== 'SPV' && jb !== 'PKL';
    });

    const isNonWorkingShift = function (sh) {
      return !sh || sh === 'OFF' || sh === 'SAKIT';
    };

    // 1. Evaluasi tanggal terpilih (dailyRows)
    const dailyRows = [];
    let scheduledTodayCount = 0, filledCount = 0, missingCount = 0;

    filteredStaff.forEach(function (st) {
      const sh = sameMonthAsAbsen ? (st.shifts[String(selDay)] || 'OFF') : 'OFF';
      const isWorking = !isNonWorkingShift(sh);
      const act = findStaffActivityOnDate(actIdx[selIso], st.name);
      const hasFilled = Boolean(act && act.total > 0);
      if (isWorking) {
        scheduledTodayCount++;
        if (hasFilled) filledCount++;
        else missingCount++;
      }
      dailyRows.push({
        name: st.name,
        jobdesc: st.jobdesc || '-',
        shift: sh,
        isWorking: isWorking,
        filled: hasFilled,
        act: act || { total: 0, dc: 0, pm: 0, comp: 0 }
      });
    });

    // Urutkan: BELUM ISI paling atas -> SUDAH ISI -> SAKIT -> OFF
    dailyRows.sort(function (a, b) {
      const rank = function (x) {
        if (x.isWorking) return x.filled ? 1 : 0;
        return x.shift === 'SAKIT' ? 2 : 3;
      };
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return a.name.localeCompare(b.name);
    });

    // 2. Evaluasi Rekap 1 Bulan (dari tanggal 1 s/d hari ini / akhir bulan absen)
    const daysInMonth = new Date(absen.year, absen.month, 0).getDate();
    const maxDayToCheck = (absen.year < Number(todayIso.slice(0, 4)) ||
      (absen.year === Number(todayIso.slice(0, 4)) && absen.month < Number(todayIso.slice(5, 7))))
      ? daysInMonth
      : (absen.year === Number(todayIso.slice(0, 4)) && absen.month === Number(todayIso.slice(5, 7))
        ? Number(todayIso.slice(8, 10))
        : 0);

    const monthlySummary = filteredStaff.map(function (st) {
      let workDays = 0, filledDays = 0, sakitDays = 0;
      const missingDates = [];
      const missingDateIsoMap = {};
      for (let d = 1; d <= maxDayToCheck; d++) {
        const sh = st.shifts[String(d)] || 'OFF';
        if (sh === 'SAKIT') { sakitDays++; continue; }
        if (isNonWorkingShift(sh)) continue;
        workDays++;
        const dIso = absen.year + '-' + pad2(absen.month) + '-' + pad2(d);
        const act = findStaffActivityOnDate(actIdx[dIso], st.name);
        if (act && act.total > 0) filledDays++;
        else {
          missingDates.push(pad2(d) + '/' + pad2(absen.month) + ' (' + sh.replace('SHIFT ', 'S') + ')');
          missingDateIsoMap[dIso] = sh;
        }
      }
      return {
        name: st.name,
        jobdesc: st.jobdesc || '-',
        workDays: workDays,
        filledDays: filledDays,
        sakitDays: sakitDays,
        missingCount: missingDates.length,
        missingDates: missingDates,
        missingDateIsoMap: missingDateIsoMap,
        shifts: st.shifts,
        missingFcuItems: []
      };
    }).sort(function (a, b) {
      if (b.missingCount !== a.missingCount) return b.missingCount - a.missingCount;
      return a.name.localeCompare(b.name);
    });

    // Hitung khusus missing HARI INI (WITA) untuk badge notifikasi
    const todayDay = Number(todayIso.slice(8, 10));
    let todayMissingList = [];
    if (Number(todayIso.slice(5, 7)) === Number(absen.month) && Number(todayIso.slice(0, 4)) === Number(absen.year)) {
      filteredStaff.forEach(function (st) {
        const sh = st.shifts[String(todayDay)] || 'OFF';
        if (isNonWorkingShift(sh)) return;
        const act = findStaffActivityOnDate(actIdx[todayIso], st.name);
        if (!act || act.total === 0) todayMissingList.push({ name: st.name, shift: sh, jobdesc: st.jobdesc });
      });
    }

    return {
      selectedDateIso: selIso,
      sameMonthAsAbsen: sameMonthAsAbsen,
      scheduledCount: scheduledTodayCount,
      filledCount: filledCount,
      missingCount: missingCount,
      dailyRows: dailyRows,
      monthlySummary: monthlySummary,
      todayMissingList: todayMissingList
    };
  }

  function mapSesiToShift(sesi) {
    const s = String(sesi || '').trim().toLowerCase();
    if (s.indexOf('pagi') !== -1) return 'SHIFT 1';
    if (s.indexOf('sore') !== -1) return 'SHIFT 2';
    if (s.indexOf('malam') !== -1) return 'SHIFT 3';
    return '';
  }

  function mapSesiJamToShifts(sesi, jam) {
    const s = String(sesi || '').trim().toLowerCase();
    const j = String(jam || '').trim();
    if (s.indexOf('pagi') !== -1) return ['SHIFT 1'];
    if (s.indexOf('sore') !== -1) return ['SHIFT 2'];
    if (s.indexOf('malam') !== -1) {
      // Jadwal mulai 22.00 beririsan dengan akhir Shift 2 (16.00-23.00) dan awal Shift 3 (22.00-08.00)
      if (/^22[.:]/.test(j)) return ['SHIFT 2', 'SHIFT 3'];
      return ['SHIFT 3'];
    }
    return [];
  }

  function getShiftStaffOnDate(dateIso, targetShift) {
    const absen = ADMIN_STATE.absenData;
    if (!absen || !absen.rows || !absen.rows.length || !dateIso || !targetShift) {
      return { hasAbsen: false, sameMonth: false, shift: targetShift || '-', acStaff: [], otherStaff: [], otherStaffRaw: [], exemptStaff: [], allStaff: [] };
    }
    const y = Number(dateIso.slice(0, 4));
    const m = Number(dateIso.slice(5, 7));
    const d = Number(dateIso.slice(8, 10));
    if (y !== Number(absen.year) || m !== Number(absen.month)) {
      return { hasAbsen: true, sameMonth: false, shift: targetShift, acStaff: [], otherStaff: [], otherStaffRaw: [], exemptStaff: [], allStaff: [] };
    }

    const acStaff = [];
    const otherStaff = [];
    const otherStaffRaw = [];
    const exemptStaff = [];
    absen.rows.forEach(function (st) {
      const jb = String(st.jobdesc || '').toUpperCase();
      if (ADMIN_STATE.excludeNonTech && (jb === 'SPV' || jb === 'PKL')) return;
      const sh = st.shifts[String(d)] || 'OFF';
      if (sh === targetShift) {
        if (isStaffExemptFromFcu(dateIso, st.name)) {
          exemptStaff.push(st.name);
          return;
        }
        if (ADMIN_STATE.fcuAcOnly && jb !== 'AC') return;
        if (jb === 'AC') acStaff.push(st.name);
        else {
          otherStaff.push(st.name + (jb && jb !== '-' ? ' (' + jb + ')' : ''));
          otherStaffRaw.push({ name: st.name, jobdesc: jb });
        }
      }
    });

    return {
      hasAbsen: true,
      sameMonth: true,
      shift: targetShift,
      acStaff: acStaff,
      otherStaff: otherStaff,
      otherStaffRaw: otherStaffRaw,
      exemptStaff: exemptStaff,
      allStaff: acStaff.concat(otherStaff)
    };
  }

  function evaluateFcuSchedule() {
    const fcu = ADMIN_STATE.fcuData;
    const raw = getLiveRaw();
    if (!fcu || !fcu.rows || !fcu.rows.length) return null;

    const todayIso = getTodayWitaIso();
    const ymPrefix = fcu.year + '-' + pad2(fcu.month) + '-';

    // Ambil seluruh PM AC dari live INSPEKSI pada bulan yang sama (plus toleransi ±2 hari lintas bulan)
    const pmAcList = ((raw && raw.inspections) || []).filter(function (r) {
      if (r.activity !== 'PM') return false;
      const fn = String(r.fungsi || '').toUpperCase();
      return fn === 'AC' || fn === 'AC PM' || fn.indexOf('AC') !== -1;
    });

    function dayDiff(isoA, isoB) {
      if (!isoA || !isoB) return 999;
      const a = Date.UTC(Number(isoA.slice(0, 4)), Number(isoA.slice(5, 7)) - 1, Number(isoA.slice(8, 10)));
      const b = Date.UTC(Number(isoB.slice(0, 4)), Number(isoB.slice(5, 7)) - 1, Number(isoB.slice(8, 10)));
      return Math.abs(Math.round((a - b) / 86400000));
    }

    function getFcuTargetRequirement(sched) {
      const cnt = Math.max(1, Number(sched.jumlahUnit) || 1);
      return { count: cnt, label: 'Unit' };
    }

    // Track pemakaian ID inspeksi untuk tenant yang muncul lebih dari 1 kali (mis. Uniqlo / H&M / Azko / KBS)
    // dengan 3-PASS MATCHING agar inputan tanggal & shift yang tepat TIDAK pernah dicuri oleh tanggal jadwal sebelumnya!
    const tenantOccCount = {};
    fcu.rows.forEach(function (r) {
      const k = normTenant(r.tenant.replace(/\([^)]*\)/g, ' '));
      tenantOccCount[k] = (tenantOccCount[k] || 0) + 1;
    });
    const usedInspIdsByTenant = {};
    // Cegah 1 ID PM AC single-tenant (mis. AC283/AC284 milik "Miniso" 15/12) dicuri oleh tenant lain
    // (kecuali input gabungan seperti "Excelso dan timur resto" / "HAVA/Huawei")
    const usedInspIdsGlobal = new Set();
    function isCombinedMultiTenantUnit(unitStr) {
      return /(?:\/|,|\bdan\b)/i.test(String(unitStr || ''));
    }

    const preparedRows = fcu.rows.map(function (sched) {
      const rowKey = fcuRowOverrideKey(fcu, sched);
      const ov = (ADMIN_STATE.fcuOverrides && ADMIN_STATE.fcuOverrides[rowKey]) || null;
      const effDateIso = (ov && ov.dateIso) ? ov.dateIso : sched.dateIso;
      const effDateDisplay = effDateIso ? isoToDmy(effDateIso) : sched.dateDisplay;
      const defaultShift = mapSesiToShift(sched.sesi);
      const targetShift = (ov && ov.shift) ? ov.shift : defaultShift;
      const isShiftSwapped = Boolean(ov && ov.shift);
      const isDateMoved = Boolean(ov && ov.dateIso && ov.dateIso !== sched.dateIso);
      const isManualDone = Boolean(ov && ov.manualDone);
      const manualNote = (ov && ov.note) ? String(ov.note) : '';
      const isNotWashed = Boolean(!isManualDone && ov && ov.notWashed);
      const notWashedNote = (ov && ov.notWashedNote) ? String(ov.notWashedNote) : '';
      const redirDateIso = (ov && ov.redirDateIso) ? String(ov.redirDateIso) : '';
      const redirShift = (ov && ov.redirShift) ? String(ov.redirShift).trim().toUpperCase() : '';
      const redirNote = (ov && ov.redirNote) ? String(ov.redirNote) : '';
      const aliases = extractTenantAliases(sched.tenant);
      const baseKey = normTenant(sched.tenant.replace(/\([^)]*\)/g, ' '));
      const isMultiScheduleTenant = (tenantOccCount[baseKey] || 0) > 1;
      const reqInfo = getFcuTargetRequirement(sched);
      const isSplitNightShift = Boolean(
        !isShiftSwapped &&
        /malam/i.test(String(sched.sesi || '')) &&
        /^22[.:]/.test(String(sched.jam || '').trim()) &&
        reqInfo.count >= 2
      );
      const validShiftsForRow = isShiftSwapped && targetShift ? [targetShift] : mapSesiJamToShifts(sched.sesi, sched.jam);
      if (!usedInspIdsByTenant[baseKey]) usedInspIdsByTenant[baseKey] = new Set();

      return {
        sched: sched,
        rowKey: rowKey,
        effDateIso: effDateIso,
        effDateDisplay: effDateDisplay,
        defaultShift: defaultShift,
        targetShift: targetShift,
        validShiftsForRow: validShiftsForRow,
        isShiftSwapped: isShiftSwapped,
        isDateMoved: isDateMoved,
        isManualDone: isManualDone,
        manualNote: manualNote,
        isNotWashed: isNotWashed,
        notWashedNote: notWashedNote,
        isSplitNightShift: isSplitNightShift,
        redirDateIso: redirDateIso,
        redirShift: redirShift,
        redirNote: redirNote,
        aliases: aliases,
        baseKey: baseKey,
        isMultiScheduleTenant: isMultiScheduleTenant,
        requiredCount: reqInfo.count,
        unitLabel: reqInfo.label,
        matched: []
      };
    });

    function claimMatches(pRow, filterFn) {
      const need = pRow.requiredCount - pRow.matched.length;
      if (pRow.isMultiScheduleTenant && need <= 0) return;
      const usedSet = usedInspIdsByTenant[pRow.baseKey];
      const alreadyIds = new Set(pRow.matched.map(function (m) { return m.id; }));
      const cands = pmAcList.filter(function (insp) {
        if (!insp.dateIso || alreadyIds.has(insp.id)) return false;
        if (pRow.isMultiScheduleTenant && usedSet.has(insp.id)) return false;
        if (!isCombinedMultiTenantUnit(insp.unit) && usedInspIdsGlobal.has(insp.id)) return false;
        if (!filterFn(insp)) return false;
        return tenantMatchesText(pRow.aliases, insp.unit, insp.lokasi, insp.catatan);
      }).sort(function (a, b) {
        return dayDiff(pRow.effDateIso, a.dateIso) - dayDiff(pRow.effDateIso, b.dateIso);
      });
      const toTake = pRow.isMultiScheduleTenant ? cands.slice(0, need) : cands;
      toTake.forEach(function (m) {
        pRow.matched.push(m);
        if (pRow.isMultiScheduleTenant) usedSet.add(m.id);
        if (!isCombinedMultiTenantUnit(m.unit)) usedInspIdsGlobal.add(m.id);
      });
    }

    // PASS 1: Tanggal persis sama (atau tanggal alihan sisa) + Shift cocok
    preparedRows.forEach(function (pRow) {
      claimMatches(pRow, function (insp) {
        const sh = String(insp.shift || '').trim().toUpperCase();
        if (insp.dateIso === pRow.effDateIso) {
          return !sh || pRow.validShiftsForRow.indexOf(sh) !== -1 || sh === pRow.targetShift;
        }
        if (pRow.redirDateIso && insp.dateIso === pRow.redirDateIso) {
          return !sh || !pRow.redirShift || sh === pRow.redirShift;
        }
        return false;
      });
    });

    // PASS 2: Tanggal persis sama (atau tanggal alihan sisa) tanpa syarat shift
    preparedRows.forEach(function (pRow) {
      claimMatches(pRow, function (insp) {
        return insp.dateIso === pRow.effDateIso || (pRow.redirDateIso && insp.dateIso === pRow.redirDateIso);
      });
    });

    // PASS 3: Toleransi tanggal (bulan sama / ±3 hari) HANYA untuk tenant jadwal tunggal (1x/bulan).
    // Untuk tenant multi-jadwal beda hari (mis. Uniqlo tgl 3/4/5, H&M tgl 6/7, Azko tgl 13/14, KBS tgl 15/16/17),
    // WAJIB tanggal persis sama agar inputan tanggal 5 TIDAK pernah bocor masuk ke jadwal tanggal 4!
    preparedRows.forEach(function (pRow) {
      if (pRow.isMultiScheduleTenant) return;
      claimMatches(pRow, function (insp) {
        const diff = dayDiff(pRow.effDateIso, insp.dateIso);
        return insp.dateIso.indexOf(ymPrefix) === 0 || diff <= 3;
      });
    });

    let doneCount = 0, todayPendingCount = 0, overdueCount = 0, upcomingCount = 0, partialCount = 0, notWashedCount = 0;

    const evaluatedRows = preparedRows.map(function (pRow) {
      const sched = pRow.sched;
      const matched = pRow.matched;
      const matchedCount = matched.length;
      const remainingCount = pRow.isManualDone ? 0 : Math.max(0, pRow.requiredCount - matchedCount);
      const isPartial = !pRow.isManualDone && matchedCount > 0 && remainingCount > 0;
      if (isPartial) partialCount++;
      if (pRow.isNotWashed && remainingCount > 0) notWashedCount++;

      // Hitung pembagian jatah Shift 2 (1 Unit) & Shift 3 (sisa Unit) untuk jadwal Malam 22.00 (>= 2 Unit)
      let splitInfo = null;
      if (pRow.isSplitNightShift) {
        const s2Target = 1;
        const s3Target = Math.max(1, pRow.requiredCount - 1);
        let redirMatches = [];
        if (pRow.redirDateIso) {
          redirMatches = matched.filter(function (m) {
            const sh = String(m.shift || '').trim().toUpperCase();
            if (pRow.redirDateIso !== pRow.effDateIso) {
              return m.dateIso === pRow.redirDateIso && (!pRow.redirShift || sh === pRow.redirShift);
            }
            return pRow.redirShift && pRow.redirShift !== 'SHIFT 2' && sh === pRow.redirShift;
          });
        }
        const origMatches = matched.filter(function (m) { return redirMatches.indexOf(m) === -1; });
        const s2Matches = origMatches.filter(function (m) { return String(m.shift || '').trim().toUpperCase() === 'SHIFT 2'; });
        const s3Matches = origMatches.filter(function (m) { return String(m.shift || '').trim().toUpperCase() === 'SHIFT 3'; }).concat(redirMatches);
        const s2Done = s2Matches.length;
        const s3Done = s3Matches.length;
        const s2Need = Math.max(0, s2Target - s2Done);
        const s3Need = Math.max(0, s3Target - s3Done);
        const s2Remain = remainingCount === 0 ? 0 : Math.min(remainingCount, s2Need);
        const s3Remain = remainingCount === 0 ? 0 : Math.min(remainingCount - s2Remain, s3Need);
        const effS3DateIso = pRow.redirDateIso || pRow.effDateIso;
        const effS3Shift = pRow.redirShift || 'SHIFT 3';
        splitInfo = {
          s2Target: s2Target,
          s3Target: s3Target,
          s2Done: s2Done,
          s3Done: s3Done,
          s2Remain: s2Remain,
          s3Remain: s3Remain,
          s2Ids: s2Matches.map(function (m) { return m.id; }),
          s3Ids: s3Matches.map(function (m) { return m.id; }),
          s2Staff: Array.from(new Set(s2Matches.reduce(function (a, m) { return a.concat(m.staffList || []); }, []))),
          s3Staff: Array.from(new Set(s3Matches.reduce(function (a, m) { return a.concat(m.staffList || []); }, []))),
          s2Duty: getShiftStaffOnDate(pRow.effDateIso, 'SHIFT 2'),
          s3Duty: getShiftStaffOnDate(effS3DateIso, effS3Shift),
          redirDateIso: pRow.redirDateIso,
          redirDateDisplay: pRow.redirDateIso ? isoToDmy(pRow.redirDateIso) : '',
          redirShift: pRow.redirShift,
          redirNote: pRow.redirNote,
          effS3DateIso: effS3DateIso,
          effS3DateDisplay: isoToDmy(effS3DateIso),
          effS3Shift: effS3Shift
        };
      }

      const redirInfo = pRow.redirDateIso ? {
        dateIso: pRow.redirDateIso,
        dateDisplay: isoToDmy(pRow.redirDateIso),
        shift: pRow.redirShift || pRow.targetShift,
        note: pRow.redirNote,
        dutyInfo: getShiftStaffOnDate(pRow.redirDateIso, pRow.redirShift || pRow.targetShift)
      } : null;

      // Jika seluruh sisa unit dialihkan ke tanggal baru (mis. S2 sudah 1/1 dan sisa S3 dialihkan ke besok),
      // acuan jatuh tempo mengikuti tanggal alihan tersebut
      const dueDateIso = (pRow.redirDateIso && (!splitInfo || splitInfo.s2Remain === 0))
        ? pRow.redirDateIso
        : pRow.effDateIso;

      let status = 'UPCOMING';
      if (pRow.isManualDone || remainingCount === 0) {
        status = 'DONE';
        doneCount++;
      } else if (dueDateIso === todayIso) {
        status = 'TODAY';
        todayPendingCount++;
      } else if (dueDateIso < todayIso) {
        status = 'OVERDUE';
        overdueCount++;
      } else {
        status = 'UPCOMING';
        upcomingCount++;
      }

      const dutyInfo = getShiftStaffOnDate(pRow.effDateIso, pRow.targetShift);

      return Object.assign({}, sched, {
        rowKey: pRow.rowKey,
        dateIso: pRow.effDateIso,
        dateDisplay: pRow.effDateDisplay,
        dueDateIso: dueDateIso,
        origDateIso: sched.dateIso,
        origDateDisplay: sched.dateDisplay,
        status: status,
        defaultShift: pRow.defaultShift,
        targetShift: pRow.targetShift,
        isShiftSwapped: pRow.isShiftSwapped,
        isDateMoved: pRow.isDateMoved,
        isManualDone: pRow.isManualDone,
        manualNote: pRow.manualNote,
        isNotWashed: Boolean(pRow.isNotWashed && remainingCount > 0),
        notWashedNote: pRow.notWashedNote,
        splitInfo: splitInfo,
        redirInfo: redirInfo,
        dutyInfo: dutyInfo,
        requiredCount: pRow.requiredCount,
        unitLabel: pRow.unitLabel,
        matchedCount: matchedCount,
        remainingCount: remainingCount,
        isPartial: isPartial,
        matchedIds: matched.map(function (m) { return m.id; }),
        matchedDates: Array.from(new Set(matched.map(function (m) { return m.dateDisplay; }))),
        matchedStaff: Array.from(new Set(matched.reduce(function (acc, m) { return acc.concat(m.staffList || []); }, [])))
      });
    });

    return {
      total: evaluatedRows.length,
      doneCount: doneCount,
      todayPendingCount: todayPendingCount,
      overdueCount: overdueCount,
      upcomingCount: upcomingCount,
      partialCount: partialCount,
      notWashedCount: notWashedCount,
      pendingTotal: todayPendingCount + overdueCount,
      targetMode: ADMIN_STATE.fcuTargetMode === 'PHASE' ? 'PHASE' : 'UNIT',
      rows: evaluatedRows
    };
  }

  // ==========================================================================
  // WHATSAPP BUILDER (ABSEN & PM FCU)
  // ==========================================================================

  function openWhatsAppText(text) {
    let num = '';
    try {
      if (typeof global.getMyWaNumber === 'function') num = global.getMyWaNumber();
    } catch (e) {}
    const url = num
      ? ('https://wa.me/' + num + '?text=' + encodeURIComponent(text))
      : ('https://wa.me/?text=' + encodeURIComponent(text));
    global.open(url, '_blank');
  }

  function copyPlainText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showAdminToast(successMsg);
      }).catch(function () {
        fallbackCopy(text, successMsg);
      });
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showAdminToast(successMsg); } catch (e) {}
    document.body.removeChild(ta);
  }

  function buildAbsenWaText(singleStaffObj) {
    const sum = ADMIN_STATE.lastAbsenSummary;
    if (!sum) return '';
    const dmy = isoToDmy(sum.selectedDateIso);

    if (singleStaffObj) {
      return 'Halo *' + singleStaffObj.name + '* (' + singleStaffObj.shift + '),\n' +
        'Berdasarkan jadwal absen tanggal *' + dmy + '*, inputan AppSheet *DAILY CHECKLIST ENGINEERING* Anda belum tercatat.\n' +
        'Mohon segera melengkapi pengisian AppSheet hari ini. Terima kasih 🙏';
    }

    const missing = sum.dailyRows.filter(function (r) { return r.isWorking && !r.filled; });
    if (!missing.length) {
      return '✅ Seluruh karyawan yang masuk pada tanggal *' + dmy + '* sudah mengisi AppSheet!';
    }
    const lines = [
      '📋 *PENGINGAT PENGISIAN APPSHEET*',
      '*NIPAH ENGINEERING* | Tanggal: *' + dmy + '*',
      'Tercatat *' + missing.length + ' karyawan* masuk kerja yang belum mengisi AppSheet:',
      ''
    ];
    missing.forEach(function (m, idx) {
      lines.push((idx + 1) + '. *' + m.name + '* (' + m.jobdesc + ' • ' + m.shift + ')');
    });
    lines.push('');
    lines.push('Mohon segera melengkapi inputan di AppSheet sebelum pergantian shift. Terima kasih 🙏');
    return lines.join('\n');
  }

  function buildFcuWaText(singleRow) {
    const sum = ADMIN_STATE.lastFcuSummary;
    if (!sum) return '';
    const todayDmy = isoToDmy(getTodayWitaIso());

    if (singleRow) {
      let staffLines = '';
      if (singleRow.splitInfo) {
        const sp = singleRow.splitInfo;
        staffLines += '\n📊 *Pembagian Jatah Malam (22.00 - 01.00):*';
        staffLines += '\n• SHIFT 2 (22.00-23.00): ' + (sp.s2Remain === 0 ? ('✅ ' + sp.s2Done + '/' + sp.s2Target + ' Unit Selesai') : ('❌ ' + sp.s2Done + '/' + sp.s2Target + ' Unit (kurang ' + sp.s2Remain + ')'));
        if (sp.redirDateIso) {
          staffLines += '\n• Sisa ' + sp.s3Target + ' Unit *DIALIHKAN ke ' + sp.effS3Shift + ' (' + sp.effS3DateDisplay + ')*: ' + (sp.s3Remain === 0 ? '✅ Selesai' : ('❌ kurang ' + sp.s3Remain + ' Unit'));
        } else {
          staffLines += '\n• SHIFT 3 (23.00-01.00): ' + (sp.s3Remain === 0 ? ('✅ ' + sp.s3Done + '/' + sp.s3Target + ' Unit Selesai') : ('❌ ' + sp.s3Done + '/' + sp.s3Target + ' Unit (kurang ' + sp.s3Remain + ')'));
        }
        if (sp.s2Remain > 0 && sp.s2Duty && sp.s2Duty.sameMonth && sp.s2Duty.allStaff.length) {
          staffLines += '\n👷 *Staf Piket SHIFT 2 (kurang ' + sp.s2Remain + ' Unit):*';
          if (sp.s2Duty.acStaff.length) staffLines += '\n• PIC AC: *' + sp.s2Duty.acStaff.join(', ') + '*';
          if (sp.s2Duty.otherStaff.length) staffLines += '\n• Tim Shift: ' + sp.s2Duty.otherStaff.join(', ');
        }
        if (sp.s3Remain > 0 && sp.s3Duty && sp.s3Duty.sameMonth && sp.s3Duty.allStaff.length) {
          staffLines += '\n👷 *Staf Piket ' + sp.effS3Shift + (sp.redirDateIso ? (' tgl ' + sp.effS3DateDisplay) : '') + ' (kurang ' + sp.s3Remain + ' Unit):*';
          if (sp.s3Duty.acStaff.length) staffLines += '\n• PIC AC: *' + sp.s3Duty.acStaff.join(', ') + '*';
          if (sp.s3Duty.otherStaff.length) staffLines += '\n• Tim Shift: ' + sp.s3Duty.otherStaff.join(', ');
        }
      } else if (singleRow.redirInfo && singleRow.redirInfo.dateIso) {
        const rd = singleRow.redirInfo;
        staffLines = '\n⇄ *Sisa ' + singleRow.remainingCount + ' Unit dialihkan ke:* ' + rd.shift + ' (' + rd.dateDisplay + ')';
        if (rd.dutyInfo && rd.dutyInfo.sameMonth && rd.dutyInfo.allStaff.length) {
          staffLines += '\n👷 *Staf Piket (' + rd.shift + '):*';
          if (rd.dutyInfo.acStaff.length) staffLines += '\n• PIC AC: *' + rd.dutyInfo.acStaff.join(', ') + '*';
          if (rd.dutyInfo.otherStaff.length) staffLines += '\n• Tim Shift: ' + rd.dutyInfo.otherStaff.join(', ');
        }
      } else {
        const dInfo = singleRow.dutyInfo;
        if (dInfo && dInfo.sameMonth && dInfo.allStaff.length) {
          staffLines = '\n👷 *Staf Piket (' + dInfo.shift + '):*';
          if (dInfo.acStaff.length) staffLines += '\n• PIC AC: *' + dInfo.acStaff.join(', ') + '*';
          if (dInfo.otherStaff.length) staffLines += '\n• Tim Shift: ' + dInfo.otherStaff.join(', ');
        } else if (singleRow.targetShift) {
          staffLines = '\n👷 *Shift Jadwal:* ' + singleRow.targetShift;
        }
      }
      const progressTxt = singleRow.isPartial
        ? ('BARU ' + singleRow.matchedCount + '/' + singleRow.requiredCount + ' ' + singleRow.unitLabel.toUpperCase() + ' (MASIH ADA ' + singleRow.remainingCount + ' ' + singleRow.unitLabel.toUpperCase() + ' BELUM DIINPUT)')
        : (singleRow.requiredCount > 1
          ? ('BELUM TERINPUT (0/' + singleRow.requiredCount + ' ' + singleRow.unitLabel.toUpperCase() + ')')
          : 'BELUM TERINPUT (PM AC)');
      return '❄️ *PENGINGAT JADWAL PM AC FCU*\n' +
        'Tenant: *' + singleRow.tenant + '* (' + singleRow.jumlahUnit + ' Unit, ' + singleRow.lantai + ' / ' + singleRow.gedung + ', ' + singleRow.jenisFcu + ')\n' +
        'Jadwal: *' + singleRow.dateDisplay + '* (' + singleRow.sesi + ' ' + singleRow.jam + ')' +
        staffLines + '\n' +
        'Status di AppSheet: *' + progressTxt + '*\n' +
        'Mohon tim bertugas segera melengkapi inputan PM AC ke AppSheet. Terima kasih 🙏';
    }

    const todayList = sum.rows.filter(function (r) { return r.status === 'TODAY'; });
    const overdueList = sum.rows.filter(function (r) { return r.status === 'OVERDUE'; });
    if (!todayList.length && !overdueList.length) {
      return '✅ Seluruh jadwal PM AC FCU s/d *' + todayDmy + '* sudah terinput lengkap di AppSheet!';
    }

    function fmtShortfall(r) {
      if (r.isNotWashed) return ' — *[TIDAK DICUCI' + (r.notWashedNote ? (': ' + r.notWashedNote) : '') + ']*';
      if (r.splitInfo) {
        const sp = r.splitInfo;
        const parts = [];
        if (sp.s2Remain === 0) parts.push('S2 ✅');
        else parts.push('S2 kurang ' + sp.s2Remain);
        if (sp.s3Remain === 0) parts.push('S3 ✅');
        else if (sp.redirDateIso) parts.push('sisa ' + sp.s3Remain + ' dialihkan ke ' + sp.effS3Shift + ' ' + sp.effS3DateDisplay.slice(0, 5));
        else parts.push('S3 kurang ' + sp.s3Remain);
        return ' — *' + r.matchedCount + '/' + r.requiredCount + ' Unit (' + parts.join(', ') + ')*';
      }
      if (r.isPartial) return ' — *baru ' + r.matchedCount + '/' + r.requiredCount + ' (kurang ' + r.remainingCount + ' ' + r.unitLabel + ')*';
      if (r.requiredCount > 1) return ' — *(0/' + r.requiredCount + ' ' + r.unitLabel + ')*';
      return '';
    }

    function fmtOneDuty(d, fallbackShift) {
      if (d && d.sameMonth && d.allStaff.length) {
        const pic = d.acStaff.length ? ('PIC AC: ' + d.acStaff.join(', ')) : '';
        const team = d.otherStaff.length ? ('Tim: ' + d.otherStaff.map(function (s) { return s.replace(/\s*\([^)]*\)$/, ''); }).join(', ')) : '';
        return '*' + d.shift + '* (' + [pic, team].filter(Boolean).join(' • ') + ')';
      }
      return fallbackShift ? ('*' + fallbackShift + '*') : '';
    }

    function fmtDutyShort(r) {
      if (r.splitInfo) {
        const sp = r.splitInfo;
        const arr = [];
        if (sp.s2Remain > 0) arr.push(fmtOneDuty(sp.s2Duty, 'SHIFT 2'));
        if (sp.s3Remain > 0) arr.push(fmtOneDuty(sp.s3Duty, sp.effS3Shift));
        return arr.length ? (' | ' + arr.join(' + ')) : '';
      }
      if (r.redirInfo && r.redirInfo.dateIso) {
        return ' | ⇄ ' + fmtOneDuty(r.redirInfo.dutyInfo, r.redirInfo.shift);
      }
      const out = fmtOneDuty(r.dutyInfo, r.targetShift);
      return out ? (' | ' + out) : '';
    }

    const lines = [
      '❄️ *LAPORAN JADWAL PM AC FCU BELUM LENGKAP / BELUM TERINPUT APPSHEET*',
      '*NIPAH ENGINEERING* | Update: *' + todayDmy + '*',
      'Total Belum Lengkap: *' + (todayList.length + overdueList.length) + ' Jadwal* (' + todayList.length + ' Hari Ini • ' + overdueList.length + ' Terlewat)',
      ''
    ];
    if (todayList.length) {
      lines.push('⏰ *JADWAL HARI INI (' + todayList.length + '):*');
      todayList.forEach(function (r, i) {
        lines.push((i + 1) + '. *' + r.tenant + '* — ' + r.sesi + ' (' + r.jam + ') | ' + r.jumlahUnit + ' Unit • ' + r.lantai + '/' + r.gedung + fmtShortfall(r) + fmtDutyShort(r));
      });
      lines.push('');
    }
    if (overdueList.length) {
      lines.push('🔴 *TERLEWAT / BELUM LENGKAP (' + overdueList.length + '):*');
      overdueList.slice(0, 25).forEach(function (r, i) {
        lines.push((i + 1) + '. *[' + r.dateDisplay + '] ' + r.tenant + '* — ' + r.jumlahUnit + ' Unit • ' + r.lantai + '/' + r.gedung + fmtShortfall(r) + fmtDutyShort(r));
      });
      if (overdueList.length > 25) lines.push('... dan ' + (overdueList.length - 25) + ' jadwal lainnya.');
      lines.push('');
    }
    lines.push('Mohon staf piket terkait segera menindaklanjuti dan menginput PM AC ke AppSheet. Terima kasih 🙏');
    return lines.join('\n');
  }

  // ==========================================================================
  // RENDER UI ADMIN (HANYA TAMPIL SAAT MODE ADMIN UNLOCKED!)
  // ==========================================================================

  function injectAdminStyles() {
    if (document.getElementById('nipahAdminStyles')) return;
    const st = document.createElement('style');
    st.id = 'nipahAdminStyles';
    st.textContent = [
      '.admin-only-banner{background:linear-gradient(135deg,#FEF2F2,#FFF7ED);border:1.5px solid #FCA5A5;border-radius:14px;padding:14px 16px;margin-bottom:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;}',
      '.admin-pill-lock{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;background:#4F46E5;color:#fff;}',
      '.admin-card{background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:18px;box-shadow:0 1px 3px rgba(15,23,42,.04);margin-bottom:16px;}',
      '.admin-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;}',
      '.admin-tab-btn{padding:9px 16px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#334155;font-weight:600;font-size:13px;cursor:pointer;transition:.15s;}',
      '.admin-tab-btn.active{background:#1E293B;color:#fff;border-color:#1E293B;}',
      '.admin-upload-box{border:1.5px dashed #94A3B8;border-radius:12px;padding:14px 16px;background:#F8FAFC;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;}',
      '.admin-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px;}',
      '.admin-kpi{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;}',
      '.admin-kpi-lbl{font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;}',
      '.admin-kpi-val{font-size:24px;font-weight:800;color:#0F172A;margin-top:4px;}',
      '.admin-table-wrap{overflow-x:auto;border:1px solid #E2E8F0;border-radius:10px;}',
      '.admin-tbl{width:100%;border-collapse:collapse;font-size:12.5px;}',
      '.admin-tbl th{background:#F1F5F9;color:#334155;font-weight:700;text-align:left;padding:9px 10px;border-bottom:1px solid #E2E8F0;white-space:nowrap;}',
      '.admin-tbl td{padding:8px 10px;border-bottom:1px solid #F1F5F9;color:#1E293B;vertical-align:middle;}',
      '.admin-tbl tr.row-miss{background:#FEF2F2;}',
      '.admin-tbl tr.row-today{background:#FFFBEB;}',
      '.admin-badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;}',
      '.ab-red{background:#FEE2E2;color:#B91C1C;}',
      '.ab-green{background:#DCFCE7;color:#15803D;}',
      '.ab-amber{background:#FEF3C7;color:#B45309;}',
      '.ab-slate{background:#E2E8F0;color:#475569;}',
      '.ab-blue{background:#DBEAFE;color:#1D4ED8;}',
      '.admin-btn-wa{background:#16A34A;color:#fff;border:none;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:600;cursor:pointer;}',
      '.admin-btn-wa:hover{background:#15803D;}',
      '.admin-btn-sm{padding:4px 9px;font-size:11px;border-radius:7px;}',
      '.admin-modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9999;display:none;align-items:center;justify-content:center;padding:16px;}',
      '.admin-modal-bg.open{display:flex;}',
      '.admin-modal-box{background:#fff;border-radius:16px;max-width:390px;width:100%;padding:22px;box-shadow:0 20px 50px rgba(15,23,42,.25);}',
      '.admin-pin-input{width:100%;padding:11px 14px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:16px;letter-spacing:3px;text-align:center;margin:12px 0;outline:none;}',
      '.admin-pin-input:focus{border-color:#2563EB;}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function ensureAuthModal() {
    if (document.getElementById('adminAuthModal')) return;
    const modal = document.createElement('div');
    modal.id = 'adminAuthModal';
    modal.className = 'admin-modal-bg';
    modal.innerHTML =
      '<div class="admin-modal-box">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<div style="font-size:16px;font-weight:800;color:#0F172A;">🔐 Mode Admin Engineering</div>' +
          '<button type="button" onclick="window.NipahAdmin.closeAuthModal()" style="border:none;background:none;font-size:20px;cursor:pointer;color:#64748B;">&times;</button>' +
        '</div>' +
        '<div id="adminAuthBody"></div>' +
      '</div>';
    modal.addEventListener('click', function (ev) {
      if (ev.target === modal) closeAuthModal();
    });
    document.body.appendChild(modal);
  }

  function openAuthModal() {
    injectAdminStyles();
    ensureAuthModal();
    const modal = document.getElementById('adminAuthModal');
    const body = document.getElementById('adminAuthBody');

    if (ADMIN_STATE.unlocked) {
      body.innerHTML =
        '<p style="font-size:13px;color:#334155;margin:8px 0 14px;">Mode Admin saat ini <strong>AKTIF</strong> di perangkat ini. Panel Upload Absen, Jadwal PM FCU, dan Notifikasi Karyawan hanya terlihat oleh Anda.</p>' +
        '<div style="display:flex;flex-direction:column;gap:8px;">' +
          '<button type="button" class="btn-primary" onclick="window.NipahAdmin.closeAuthModal();switchView(\'ADMIN_CONTROL\')">🛡 Buka Panel Kontrol Admin</button>' +
          '<button type="button" class="btn-outline" onclick="window.NipahAdmin.copyPublicLink()">🔗 Salin Link Publik (Aman Dibagikan)</button>' +
          '<button type="button" class="btn-outline" style="color:#DC2626;border-color:#FCA5A5;" onclick="window.NipahAdmin.logoutAdmin()">🔒 Keluar Mode Admin (Kembali ke Publik)</button>' +
        '</div>';
    } else {
      body.innerHTML =
        '<p style="font-size:13px;color:#475569;margin:6px 0 4px;">Masukkan <strong>PIN Admin</strong> untuk membuka fitur khusus Admin (Upload Absen, Jadwal PM AC FCU &amp; Pemberitahuan Karyawan Belum Isi AppSheet).</p>' +
        '<input id="adminPinInput" class="admin-pin-input" type="password" inputmode="numeric" placeholder="•••••••••" autocomplete="off" />' +
        '<div id="adminPinErr" style="color:#DC2626;font-size:12px;min-height:18px;margin-bottom:6px;text-align:center;"></div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
          '<button type="button" class="btn-outline" onclick="window.NipahAdmin.closeAuthModal()">Batal</button>' +
          '<button type="button" class="btn-primary" onclick="window.NipahAdmin.submitPin()">Masuk Admin</button>' +
        '</div>';
      setTimeout(function () {
        const inp = document.getElementById('adminPinInput');
        if (inp) {
          inp.focus();
          inp.onkeydown = function (ev) { if (ev.key === 'Enter') submitPin(); };
        }
      }, 40);
    }
    modal.classList.add('open');
  }

  function closeAuthModal() {
    const modal = document.getElementById('adminAuthModal');
    if (modal) modal.classList.remove('open');
  }

  async function submitPin() {
    const inp = document.getElementById('adminPinInput');
    const err = document.getElementById('adminPinErr');
    const val = inp ? String(inp.value || '').trim() : '';
    if (!val) { if (err) err.textContent = 'PIN tidak boleh kosong.'; return; }

    const h = await sha256Hex(val);
    if (h === ADMIN_PIN_HASH) {
      ADMIN_STATE.unlocked = true;
      try { localStorage.setItem(KEY_SESSION, ADMIN_PIN_HASH); } catch (e) {}
      closeAuthModal();
      mountAdminUI();
      refreshAdminViews();
      showAdminToast('Mode Admin aktif! Menu Kontrol Admin kini tersedia.');
      if (typeof global.switchView === 'function') global.switchView('ADMIN_CONTROL');
    } else {
      if (err) err.textContent = 'PIN salah. Silakan coba lagi.';
      if (inp) { inp.value = ''; inp.focus(); }
    }
  }

  function logoutAdmin() {
    ADMIN_STATE.unlocked = false;
    try { localStorage.removeItem(KEY_SESSION); } catch (e) {}
    closeAuthModal();
    unmountAdminUI();
    const lcPanel = document.getElementById('logChillerAdminPanel');
    if (lcPanel) { lcPanel.style.display = 'none'; lcPanel.innerHTML = ''; }
    CHILLER_FORM_STATE.mounted = false;
    if (typeof STATE !== 'undefined' && STATE.activeView === 'ADMIN_CONTROL' && typeof global.switchView === 'function') {
      global.switchView('DASHBOARD');
    } else if (typeof global.renderTableView === 'function' && typeof STATE !== 'undefined' && STATE.activeView !== 'DASHBOARD') {
      global.renderTableView();
    }
    showAdminToast('Mode Admin dinonaktifkan (kembali ke tampilan Publik).');
  }

  function copyPublicLink() {
    const cleanUrl = global.location.origin + global.location.pathname;
    copyPlainText(cleanUrl, 'Link publik berhasil disalin! Penerima link tidak akan melihat menu & notifikasi Admin.');
  }

  function updateHeaderBadgeState() {
    const chip = document.querySelector('.profile-chip');
    if (!chip) return;
    chip.style.cursor = 'pointer';
    chip.title = ADMIN_STATE.unlocked
      ? 'Mode Admin AKTIF (klik untuk opsi / keluar)'
      : 'ADMIN ENGINEERING';

    let indicator = document.getElementById('adminHeaderActiveDot');
    if (ADMIN_STATE.unlocked) {
      if (!indicator) {
        indicator = document.createElement('span');
        indicator.id = 'adminHeaderActiveDot';
        indicator.style.cssText = 'display:inline-block;width:8px;height:8px;border-radius:50%;background:#16A34A;margin-left:5px;vertical-align:middle;';
        indicator.title = 'Mode Admin Aktif';
        const nameEl = chip.querySelector('.profile-name');
        if (nameEl) nameEl.appendChild(indicator);
      }
    } else if (indicator) {
      indicator.remove();
    }
  }

  function mountAdminUI() {
    injectAdminStyles();
    updateHeaderBadgeState();
    if (!ADMIN_STATE.unlocked) return;

    // 1. Sidebar Nav Item khusus Admin (hanya dibuat saat unlocked)
    const nav = document.getElementById('sidebarNav');
    if (nav && !document.getElementById('navAdminControl')) {
      const btn = document.createElement('button');
      btn.id = 'navAdminControl';
      btn.className = 'nav-item';
      btn.setAttribute('data-view', 'ADMIN_CONTROL');
      btn.setAttribute('onclick', "switchView('ADMIN_CONTROL')");
      btn.innerHTML =
        '<span class="nav-left">' +
          '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' +
          'KONTROL ADMIN' +
        '</span>' +
        '<span id="navAdminAlertBadge" class="nav-badge" style="background:#DC2626;color:#fff;display:none;">0</span>';
      const complainBtn = nav.querySelector('[data-view="COMPLAIN"]');
      if (complainBtn && complainBtn.nextSibling) {
        nav.insertBefore(btn, complainBtn.nextSibling);
      } else {
        nav.appendChild(btn);
      }
    }

    // 2. Banner Notifikasi Khusus Admin di atas Dashboard (hanya saat unlocked)
    const viewDash = document.getElementById('viewDashboard');
    if (viewDash && !document.getElementById('adminDashBanner')) {
      const banner = document.createElement('div');
      banner.id = 'adminDashBanner';
      banner.className = 'admin-only-banner';
      banner.style.display = 'none';
      viewDash.insertBefore(banner, viewDash.firstChild);
    }

    // 3. Container halaman penuh Panel Kontrol Admin (#viewAdminControl)
    const viewTable = document.getElementById('viewTablePage');
    if (viewTable && viewTable.parentNode && !document.getElementById('viewAdminControl')) {
      const sec = document.createElement('section');
      sec.id = 'viewAdminControl';
      sec.style.display = 'none';
      viewTable.parentNode.appendChild(sec);
    }
  }

  function unmountAdminUI() {
    updateHeaderBadgeState();
    ['navAdminControl', 'adminDashBanner', 'viewAdminControl'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    ['btnNormalizeSheet', 'btnOpenConnSidebar'].forEach(function (id) {
      const b = document.getElementById(id);
      if (b) b.style.display = 'none';
    });
  }

  function renderAdminDashboardBanner() {
    const banner = document.getElementById('adminDashBanner');
    const navBadge = document.getElementById('navAdminAlertBadge');
    if (!ADMIN_STATE.unlocked) return;

    const absenSum = ADMIN_STATE.lastAbsenSummary;
    const fcuSum = ADMIN_STATE.lastFcuSummary;
    const todayMissAbsen = absenSum ? absenSum.todayMissingList.length : 0;
    const pendingFcu = fcuSum ? fcuSum.pendingTotal : 0;
    const totalAlerts = todayMissAbsen + pendingFcu;

    if (navBadge) {
      navBadge.textContent = totalAlerts;
      navBadge.style.display = totalAlerts > 0 ? 'inline-flex' : 'none';
    }
    if (!banner) return;

    if (!ADMIN_STATE.absenData && !ADMIN_STATE.fcuData) {
      banner.style.display = 'flex';
      banner.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
          '<span class="admin-pill-lock">🛡 KHUSUS ADMIN</span>' +
          '<span style="font-size:13px;color:#334155;">Belum ada file <strong>Absen</strong> / <strong>Jadwal PM AC FCU</strong> bulan ini yang diunggah.</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn-primary" style="padding:6px 12px;font-size:12px;" onclick="switchView(\'ADMIN_CONTROL\')">Upload Absen &amp; Jadwal FCU</button>' +
          '<button type="button" class="btn-outline" style="padding:6px 10px;font-size:12px;" onclick="window.NipahAdmin.copyPublicLink()">🔗 Salin Link Publik</button>' +
        '</div>';
      return;
    }

    const chips = [];
    if (todayMissAbsen > 0) {
      chips.push('<span class="admin-badge ab-red">⚠ ' + todayMissAbsen + ' Karyawan Masuk Hari Ini Belum Isi AppSheet</span>');
    } else if (ADMIN_STATE.absenData) {
      chips.push('<span class="admin-badge ab-green">✅ Absen Hari Ini: Semua Sudah Isi</span>');
    }
    if (pendingFcu > 0) {
      chips.push('<span class="admin-badge ab-red">❄️ ' + pendingFcu + ' Jadwal PM AC FCU Belum Input (' + fcuSum.todayPendingCount + ' Hari Ini • ' + fcuSum.overdueCount + ' Terlewat)</span>');
    } else if (ADMIN_STATE.fcuData) {
      chips.push('<span class="admin-badge ab-green">✅ PM AC FCU: Semua On-Schedule</span>');
    }

    banner.style.display = 'flex';
    banner.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<span class="admin-pill-lock">🛡 PEMBERITAHUAN KHUSUS ADMIN</span>' +
          '<span style="font-size:11.5px;color:#64748B;">(Tersembunyi otomatis saat link web dibagikan ke orang lain)</span>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + chips.join('') + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn-primary" style="padding:6px 12px;font-size:12px;" onclick="switchView(\'ADMIN_CONTROL\')">Buka Kontrol Admin</button>' +
        '<button type="button" class="btn-outline" style="padding:6px 10px;font-size:12px;" onclick="window.NipahAdmin.copyPublicLink()">🔗 Salin Link Publik</button>' +
        '<button type="button" class="btn-outline" style="padding:6px 10px;font-size:12px;color:#DC2626;" onclick="window.NipahAdmin.logoutAdmin()">🔒 Keluar Admin</button>' +
      '</div>';
  }

  function attachMissingFcuToAbsenSummary(absenSum, fcuSum) {
    if (!absenSum || !fcuSum || !fcuSum.rows) return;
    const absen = ADMIN_STATE.absenData;
    if (!absen) return;
    const todayIso = getTodayWitaIso();

    // HANYA ambil jadwal PM FCU yang MEMANG BELUM DI-INPUT siapapun (TODAY / OVERDUE) dan BUKAN status "Tidak Dicuci".
    // Khusus jadwal Malam 22.00 dengan split Shift 2 (1 Unit) + Shift 3 (sisa Unit):
    // hanya menagih shift yang jatahnya masih kurang (jika Shift 2 sudah 1/1 Unit, Shift 2 TIDAK ditagih lagi!).
    const pendingAssignments = [];
    fcuSum.rows.forEach(function (r) {
      if (r.isNotWashed || (r.status !== 'TODAY' && r.status !== 'OVERDUE')) return;
      if (r.splitInfo) {
        const sp = r.splitInfo;
        if (sp.s2Remain > 0) {
          pendingAssignments.push({
            row: r,
            dateIso: r.dateIso,
            dateDisplay: r.dateDisplay,
            shift: 'SHIFT 2',
            remainSuffix: ' (jatah S2: kurang ' + sp.s2Remain + '/' + sp.s2Target + ' Unit)',
            isPartial: r.isPartial || sp.s2Done > 0
          });
        }
        if (sp.s3Remain > 0) {
          pendingAssignments.push({
            row: r,
            dateIso: sp.effS3DateIso,
            dateDisplay: sp.effS3DateDisplay,
            shift: sp.effS3Shift,
            remainSuffix: sp.redirDateIso
              ? (' (alihan sisa ' + sp.s3Remain + ' Unit)')
              : (' (jatah S3: kurang ' + sp.s3Remain + '/' + sp.s3Target + ' Unit)'),
            isPartial: r.isPartial || sp.s3Done > 0
          });
        }
      } else if (r.redirInfo && r.redirInfo.dateIso) {
        pendingAssignments.push({
          row: r,
          dateIso: r.redirInfo.dateIso,
          dateDisplay: r.redirInfo.dateDisplay,
          shift: r.redirInfo.shift || r.targetShift,
          remainSuffix: ' (alihan sisa ' + r.remainingCount + ' ' + r.unitLabel + ')',
          isPartial: r.isPartial
        });
      } else {
        const effShifts = r.isShiftSwapped && r.targetShift ? [r.targetShift] : mapSesiJamToShifts(r.sesi, r.jam);
        const remainSuffix = r.isPartial
          ? (' (baru ' + r.matchedCount + '/' + r.requiredCount + ' — kurang ' + r.remainingCount + ' ' + r.unitLabel + ')')
          : (r.requiredCount > 1 ? (' (0/' + r.requiredCount + ' ' + r.unitLabel + ')') : '');
        effShifts.forEach(function (sh) {
          pendingAssignments.push({
            row: r,
            dateIso: r.dateIso,
            dateDisplay: r.dateDisplay,
            shift: sh,
            remainSuffix: remainSuffix,
            isPartial: r.isPartial
          });
        });
      }
    });

    const activeAssignments = pendingAssignments.filter(function (a) {
      return a.dateIso && a.dateIso <= todayIso &&
        Number(a.dateIso.slice(0, 4)) === Number(absen.year) &&
        Number(a.dateIso.slice(5, 7)) === Number(absen.month);
    });

    const byStaffOnSelDate = Object.create(null);
    const hasUnfilledShiftOnSelDate = Object.create(null);

    activeAssignments.forEach(function (a) {
      if (a.dateIso === absenSum.selectedDateIso && a.shift) {
        hasUnfilledShiftOnSelDate[a.shift] = true;
      }
    });

    absenSum.monthlySummary.forEach(function (m) {
      const isAcStaff = String(m.jobdesc || '').toUpperCase() === 'AC';
      const items = [];

      activeAssignments.forEach(function (a) {
        const r = a.row;
        const dayNum = Number(a.dateIso.slice(8, 10));
        const staffShift = (m.shifts && m.shifts[String(dayNum)]) || 'OFF';
        if (!staffShift || staffShift === 'OFF' || staffShift !== a.shift) return;

        // Jika karyawan SUDAH mengisi salah satu (Daily Check, PM, atau Complain) di tanggal ini,
        // tanggal tersebut sudah tercatat menginput -> tidak lagi muncul di peringatan Rekap Absen.
        const isMissingDateForStaff = Boolean(m.missingDateIsoMap && m.missingDateIsoMap[a.dateIso]);
        if (!isMissingDateForStaff) return;

        // Lewati jika karyawan ditandai "Tidak Ikut Cuci" pada tanggal ini atau filter Khusus Divisi AC aktif
        if (isStaffExemptFromFcu(a.dateIso, m.name)) return;
        if (ADMIN_STATE.fcuAcOnly && !isAcStaff) return;

        const dShort = a.dateDisplay ? a.dateDisplay.slice(0, 5) : '';
        const shShort = staffShift.replace('SHIFT ', 'S');
        items.push({
          dateIso: a.dateIso,
          dateShort: dShort,
          shiftShort: shShort,
          tenant: r.tenant,
          remainSuffix: a.remainSuffix,
          isPartial: a.isPartial,
          isPicAc: isAcStaff,
          globallyUnfilled: true
        });

        if (a.dateIso === absenSum.selectedDateIso) {
          if (!byStaffOnSelDate[m.name]) byStaffOnSelDate[m.name] = [];
          byStaffOnSelDate[m.name].push((isAcStaff ? '⭐ ' : '') + r.tenant + a.remainSuffix);
        }
      });

      m.missingFcuItems = items;
    });

    absenSum.dailyRows.forEach(function (dr) {
      dr.missingFcuToday = dr.filled ? [] : (byStaffOnSelDate[dr.name] || []);
      dr.isFcuExemptToday = isStaffExemptFromFcu(absenSum.selectedDateIso, dr.name);
      dr.hasUnfilledFcuOnShiftToday = Boolean(dr.isWorking && !dr.filled && hasUnfilledShiftOnSelDate[dr.shift]);
    });
  }

  function formatMissingFcuGroupedHtml(items, missingCount) {
    if (!items || !items.length) {
      return missingCount === 0
        ? '<span style="color:#15803D;font-weight:600;">Sudah tercatat menginput di semua hari masuk ✓</span>'
        : '<span style="color:#15803D;">Tidak ada jadwal FCU di tgl belum isi</span>';
    }
    const byDate = {};
    const order = [];
    items.forEach(function (it) {
      const k = it.dateShort + ' (' + it.shiftShort + ')';
      if (!byDate[k]) { byDate[k] = []; order.push(k); }
      const tag = it.isPartial
        ? '<span style="color:#B45309;font-weight:600;">' + (it.isPicAc ? '⭐ ' : '') + escHtml(it.tenant + (it.remainSuffix || '')) + '</span>'
        : '<span style="color:#B91C1C;font-weight:600;">' + (it.isPicAc ? '⭐ ' : '') + escHtml(it.tenant + (it.remainSuffix || '')) + '</span>';
      byDate[k].push(tag);
    });
    return order.map(function (k) {
      return '<div style="margin-bottom:3px;line-height:1.4;"><strong>' + escHtml(k) + ':</strong> ' + byDate[k].join(', ') + '</div>';
    }).join('');
  }

  function buildMonthlyStaffWaText(m) {
    const absen = ADMIN_STATE.absenData;
    const monthLbl = absen ? (MONTH_NAMES_ID[(absen.month || 1) - 1] + ' ' + absen.year) : '';
    const lines = [
      'Halo *' + m.name + '* (' + m.jobdesc + '),',
      'Berikut rekap pengingat pengisian AppSheet bulan *' + monthLbl + '*:'
    ];
    if (m.missingDates && m.missingDates.length) {
      lines.push('');
      lines.push('📋 *Tanggal Masuk Belum Isi AppSheet (' + m.missingDates.length + ' hari):*');
      lines.push('• ' + m.missingDates.join(', '));
    }
    if (m.missingFcuItems && m.missingFcuItems.length) {
      const byDate = {};
      const order = [];
      m.missingFcuItems.forEach(function (it) {
        const k = it.dateShort + ' (' + it.shiftShort + ')';
        if (!byDate[k]) { byDate[k] = []; order.push(k); }
        byDate[k].push(it.tenant + (it.remainSuffix || ''));
      });
      lines.push('');
      lines.push('❄️ *Jadwal PM AC FCU Belum Terinput Saat Piket (' + m.missingFcuItems.length + '):*');
      order.forEach(function (k) {
        lines.push('• *' + k + ':* ' + byDate[k].join(', '));
      });
    }
    lines.push('');
    lines.push('Mohon dibantu melengkapi inputan di AppSheet ya. Terima kasih 🙏');
    return lines.join('\n');
  }

  function renderAdminControlPage() {
    const container = document.getElementById('viewAdminControl');
    if (!container || !ADMIN_STATE.unlocked) return;

    const absenSum = ADMIN_STATE.lastAbsenSummary;
    const fcuSum = ADMIN_STATE.lastFcuSummary;
    const tab = ADMIN_STATE.activeTab === 'DONE_COMP' ? 'ABSEN' : ADMIN_STATE.activeTab;

    let html =
      '<div class="admin-card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">' +
        '<div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<span class="admin-pill-lock">🛡 MODE ADMIN AKTIF</span>' +
            '<span style="font-size:15px;font-weight:800;color:#0F172A;">Kontrol Admin — Absen, PM AC FCU &amp; Input Daily Check / Utility Mall</span>' +
          '</div>' +
          '<div style="font-size:12.5px;color:#64748B;margin-top:4px;">Area privat khusus Admin (tersembunyi total pada link publik yang dibagikan). Untuk kelola/input Complain mandiri, buka langsung menu <strong>COMPLAIN</strong> di sidebar kiri.</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn-outline" style="padding:7px 12px;font-size:12px;" onclick="window.NipahAdmin.copyPublicLink()">🔗 Salin Link Publik</button>' +
          '<button type="button" class="btn-outline" style="padding:7px 12px;font-size:12px;color:#DC2626;border-color:#FCA5A5;" onclick="window.NipahAdmin.logoutAdmin()">🔒 Keluar Mode Admin</button>' +
        '</div>' +
      '</div>' +
      '<div class="admin-tabs">' +
        '<button type="button" class="admin-tab-btn ' + (tab === 'ABSEN' ? 'active' : '') + '" onclick="window.NipahAdmin.setTab(\'ABSEN\')">👥 Cek Absen vs AppSheet' +
          (absenSum && absenSum.todayMissingList.length ? ' (' + absenSum.todayMissingList.length + ')' : '') +
        '</button>' +
        '<button type="button" class="admin-tab-btn ' + (tab === 'FCU' ? 'active' : '') + '" onclick="window.NipahAdmin.setTab(\'FCU\')">❄️ Cek Jadwal PM AC FCU' +
          (fcuSum && fcuSum.pendingTotal ? ' (' + fcuSum.pendingTotal + ')' : '') +
        '</button>' +
        '<button type="button" class="admin-tab-btn ' + (tab === 'EDITOR' ? 'active' : '') + '" onclick="window.NipahAdmin.setTab(\'EDITOR\')">✏️ Input / Edit Daily Check &amp; Utility Mall</button>' +
      '</div>';

    if (tab === 'ABSEN') html += renderAbsenTabHtml(absenSum);
    else if (tab === 'FCU') html += renderFcuTabHtml(fcuSum);
    else if (tab === 'EDITOR') html += renderAdminEditorTabHtml();

    container.innerHTML = html;
  }

  function renderAbsenTabHtml(sum) {
    const absen = ADMIN_STATE.absenData;
    const monthLbl = absen ? (MONTH_NAMES_ID[(absen.month || 1) - 1] + ' ' + absen.year) : 'Belum diunggah';

    let html =
      '<div class="admin-card">' +
        '<div class="admin-upload-box">' +
          '<div>' +
            '<div style="font-weight:700;font-size:13.5px;color:#0F172A;">📄 Upload Jadwal Absen / Shift Bulanan (.pdf, .xlsx, .xls, .csv)</div>' +
            '<div style="font-size:12px;color:#64748B;margin-top:2px;">' +
              (absen
                ? ('File aktif: <strong>' + escHtml(absen.fileName) + '</strong> • Periode: <strong>' + escHtml(monthLbl) + '</strong> (' + absen.rows.length + ' karyawan) • Diunggah: ' + escHtml(absen.uploadedAt))
                : 'Unggah file PDF / Excel jadwal shift bulanan Engineering Dept Nipah (matriks tanggal 1–31).') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
            '<label class="btn-primary" style="cursor:pointer;padding:7px 14px;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">' +
              '⬆ Pilih File Absen<input type="file" accept=".pdf,.xlsx,.xls,.csv" style="display:none;" onchange="window.NipahAdmin.handleAbsenUpload(this)" />' +
            '</label>' +
            (absen ? '<button type="button" class="btn-outline" style="padding:7px 10px;font-size:12px;color:#DC2626;" onclick="window.NipahAdmin.clearAbsen()">Hapus</button>' : '') +
          '</div>' +
        '</div>';

    if (!absen || !sum) {
      html += '<div style="text-align:center;padding:28px 12px;color:#64748B;font-size:13px;">Silakan unggah file <strong>Jadwal Absen / Shift</strong> bulan ini (PDF atau Excel) untuk langsung mengecek karyawan yang belum mengisi AppSheet.</div></div>';
      return html;
    }

    // Bar kontrol tanggal, bulan/tahun koreksi, filter SPV/PKL, dan tombol WA
    html +=
      '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between;margin-bottom:14px;">' +
        '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;">' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:4px;">CEK TANGGAL</label>' +
            '<input type="date" value="' + escHtml(sum.selectedDateIso) + '" onchange="window.NipahAdmin.setAbsenDate(this.value)" style="padding:6px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;" />' +
          '</div>' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:4px;">BULAN FILE ABSEN</label>' +
            '<select onchange="window.NipahAdmin.setAbsenMonthYear(Number(this.value),' + absen.year + ')" style="padding:6px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;">' +
              MONTH_NAMES_ID.map(function (m, idx) {
                return '<option value="' + (idx + 1) + '"' + ((idx + 1) === Number(absen.month) ? ' selected' : '') + '>' + m + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:4px;">TAHUN</label>' +
            '<select onchange="window.NipahAdmin.setAbsenMonthYear(' + absen.month + ',Number(this.value))" style="padding:6px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;">' +
              [2025, 2026, 2027, 2028].map(function (y) {
                return '<option value="' + y + '"' + (y === Number(absen.year) ? ' selected' : '') + '>' + y + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#334155;cursor:pointer;padding-bottom:6px;">' +
            '<input type="checkbox" ' + (ADMIN_STATE.excludeNonTech ? 'checked' : '') + ' onchange="window.NipahAdmin.toggleExcludeNonTech(this.checked)" /> Kecualikan SPV &amp; PKL' +
          '</label>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="admin-btn-wa" onclick="window.NipahAdmin.sendAbsenWaAll()">📱 Kirim WA Belum Isi (' + sum.missingCount + ')</button>' +
          '<button type="button" class="btn-outline" style="padding:6px 11px;font-size:12px;" onclick="window.NipahAdmin.copyAbsenWaAll()">📋 Salin Daftar WA</button>' +
        '</div>' +
      '</div>';

    if (!sum.sameMonthAsAbsen) {
      html += '<div style="background:#FFFBEB;border:1px solid #FCD34D;color:#92400E;padding:10px 12px;border-radius:9px;font-size:12.5px;margin-bottom:14px;">⚠ Tanggal yang dipilih (<strong>' + isoToDmy(sum.selectedDateIso) + '</strong>) berada di luar bulan file absen (<strong>' + escHtml(monthLbl) + '</strong>). Ubah <em>Cek Tanggal</em> ke bulan ' + escHtml(monthLbl) + ' atau unggah file absen bulan tersebut.</div>';
    }

    html +=
      '<div class="admin-kpi-grid">' +
        '<div class="admin-kpi"><div class="admin-kpi-lbl">Jadwal Masuk (' + isoToDmy(sum.selectedDateIso) + ')</div><div class="admin-kpi-val">' + sum.scheduledCount + '</div></div>' +
        '<div class="admin-kpi" style="border-color:#86EFAC;background:#F0FDF4;"><div class="admin-kpi-lbl" style="color:#15803D;">Sudah Isi AppSheet</div><div class="admin-kpi-val" style="color:#15803D;">' + sum.filledCount + '</div></div>' +
        '<div class="admin-kpi" style="border-color:#FCA5A5;background:#FEF2F2;"><div class="admin-kpi-lbl" style="color:#B91C1C;">Belum Isi AppSheet</div><div class="admin-kpi-val" style="color:#B91C1C;">' + sum.missingCount + '</div></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">' +
        '<div style="font-weight:700;font-size:13px;color:#0F172A;">Status Kepatuhan Tanggal ' + isoToDmy(sum.selectedDateIso) + ' <span style="font-weight:500;color:#64748B;font-size:11.5px;">(FCU yang sudah dicuci rekan otomatis hilang; klik <strong>✕ Tidak Cuci</strong> jika karyawan dibagi tugas lain)</span></div>' +
        '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
          '<button type="button" class="' + (ADMIN_STATE.fcuAcOnly ? 'btn-primary' : 'btn-outline') + ' admin-btn-sm" onclick="window.NipahAdmin.toggleFcuAcOnly()" title="Hanya tampilkan pengingat FCU pada Divisi AC saja">' +
            (ADMIN_STATE.fcuAcOnly ? '⭐ FCU: Khusus Divisi AC (Aktif)' : '❄️ FCU: Semua Tim Shift') +
          '</button>' +
          (Object.keys(ADMIN_STATE.fcuExemptMap || {}).length > 0
            ? '<button type="button" class="btn-outline admin-btn-sm" onclick="window.NipahAdmin.resetAllFcuExempt()" title="Kembalikan semua karyawan yang ditandai Tidak Cuci">↩ Reset Tidak Cuci (' + Object.keys(ADMIN_STATE.fcuExemptMap).length + ')</button>'
            : '') +
        (sum.sameMonthAsAbsen
          ? ('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#F8FAFC;border:1px solid #E2E8F0;padding:5px 9px;border-radius:9px;">' +
              '<span style="font-size:11.5px;font-weight:700;color:#334155;">🔄 Tukar Shift:</span>' +
              '<select id="admSwapA" style="padding:4px 7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px;">' +
                sum.dailyRows.map(function (r) { return '<option value="' + escHtml(r.name) + '">' + escHtml(r.name) + ' (' + escHtml(r.shift) + ')</option>'; }).join('') +
              '</select>' +
              '<span style="font-size:12px;color:#64748B;">↔</span>' +
              '<select id="admSwapB" style="padding:4px 7px;border:1px solid #CBD5E1;border-radius:6px;font-size:11.5px;">' +
                sum.dailyRows.map(function (r, idx) { return '<option value="' + escHtml(r.name) + '"' + (idx === 1 ? ' selected' : '') + '>' + escHtml(r.name) + ' (' + escHtml(r.shift) + ')</option>'; }).join('') +
              '</select>' +
              '<button type="button" class="btn-primary admin-btn-sm" onclick="window.NipahAdmin.swapStaffShift()">Tukar</button>' +
            '</div>')
          : '') +
        '</div>' +
      '</div>' +
      '<div class="admin-table-wrap" style="margin-bottom:18px;">' +
        '<table class="admin-tbl">' +
          '<thead><tr><th>Nama Karyawan</th><th>Divisi</th><th>Jadwal Shift (Bisa Diedit)</th><th>Input AppSheet</th><th>Status</th><th>Aksi</th></tr></thead>' +
          '<tbody>' +
            sum.dailyRows.map(function (r, idx) {
              const cls = (r.isWorking && !r.filled) ? 'row-miss' : '';
              const badge = r.shift === 'SAKIT'
                ? '<span class="admin-badge" style="background:#FFE4E6;color:#BE123C;">🤒 SAKIT</span>'
                : (!r.isWorking
                  ? '<span class="admin-badge ab-slate">OFF / LIBUR</span>'
                  : (r.filled
                    ? '<span class="admin-badge ab-green">✅ SUDAH ISI</span>'
                    : '<span class="admin-badge ab-red">❌ BELUM ISI</span>'));
              const inputDetail = r.act.total > 0
                ? ('<strong>' + r.act.total + '</strong> (DC: ' + r.act.dc + ' • PM: ' + r.act.pm + ' • Comp: ' + r.act.comp + ')')
                : '<span style="color:#94A3B8;">0 input</span>';
              const safeStaffAttr = escHtml(r.name).replace(/'/g, '&#39;');
              const selDateSafe = escHtml(sum.selectedDateIso);
              let fcuNoteHtml = '';
              if (r.missingFcuToday && r.missingFcuToday.length) {
                fcuNoteHtml = '<div style="margin-top:4px;font-size:11px;color:#B91C1C;font-weight:600;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
                  '<span>❄️ PM FCU Belum Input: ' + escHtml(r.missingFcuToday.join(', ')) + '</span>' +
                  '<button type="button" onclick="window.NipahAdmin.toggleFcuExempt(\'' + selDateSafe + '\',\'' + safeStaffAttr + '\')" style="border:1px solid #FCA5A5;background:#FFF;color:#991B1B;border-radius:6px;padding:1px 7px;font-size:10.5px;font-weight:700;cursor:pointer;" title="Sembunyikan nama ini dari tugas cuci FCU tanggal ini">✕ Tidak Cuci</button>' +
                '</div>';
              } else if (r.isFcuExemptToday && r.hasUnfilledFcuOnShiftToday) {
                fcuNoteHtml = '<div style="margin-top:4px;font-size:11px;color:#64748B;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
                  '<span>🚫 Tidak tugas cuci FCU tgl ini</span>' +
                  '<button type="button" onclick="window.NipahAdmin.toggleFcuExempt(\'' + selDateSafe + '\',\'' + safeStaffAttr + '\')" style="border:1px solid #CBD5E1;background:#FFF;color:#334155;border-radius:6px;padding:1px 7px;font-size:10.5px;cursor:pointer;">↩ Ikut Cuci</button>' +
                '</div>';
              }
              const actionBtn = (r.isWorking && (!r.filled || (r.missingFcuToday && r.missingFcuToday.length)))
                ? '<button type="button" class="admin-btn-wa admin-btn-sm" onclick="window.NipahAdmin.sendAbsenWaSingle(' + idx + ')">📱 Ingatkan WA</button>'
                : '<span style="color:#94A3B8;font-size:11px;">-</span>';
              const shiftBg = r.shift === 'SHIFT 1' ? '#DBEAFE;color:#1D4ED8'
                : (r.shift === 'SHIFT 2' ? '#FEF3C7;color:#B45309'
                  : (r.shift === 'SHIFT 3' ? '#EDE9FE;color:#6D28D9'
                    : (r.shift === 'SAKIT' ? '#FFE4E6;color:#BE123C' : '#E2E8F0;color:#475569')));
              const shiftCtrl = sum.sameMonthAsAbsen
                ? ('<select onchange="window.NipahAdmin.updateStaffShift(\'' + safeStaffAttr + '\',this.value)" style="padding:4px 8px;border-radius:8px;border:1px solid #CBD5E1;font-size:11.5px;font-weight:700;cursor:pointer;background:' + shiftBg + ';">' +
                    ['SHIFT 1', 'SHIFT 2', 'SHIFT 3', 'SAKIT', 'OFF'].map(function (opt) {
                      const optLbl = opt === 'OFF' ? 'OFF / LIBUR' : (opt === 'SAKIT' ? '🤒 SAKIT' : opt);
                      return '<option value="' + opt + '"' + (r.shift === opt ? ' selected' : '') + ' style="background:#fff;color:#0F172A;">' + optLbl + '</option>';
                    }).join('') +
                  '</select>')
                : ('<span class="admin-badge ' + (r.isWorking ? 'ab-blue' : 'ab-slate') + '">' + escHtml(r.shift) + '</span>');
              return '<tr class="' + cls + '">' +
                '<td><strong>' + escHtml(r.name) + '</strong></td>' +
                '<td>' + escHtml(r.jobdesc) + '</td>' +
                '<td>' + shiftCtrl + '</td>' +
                '<td>' + inputDetail + fcuNoteHtml + '</td>' +
                '<td>' + badge + '</td>' +
                '<td>' + actionBtn + '</td>' +
              '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>' +
      '<div style="font-weight:700;font-size:13px;color:#0F172A;margin-bottom:8px;">Rekap Kepatuhan Bulan ' + escHtml(monthLbl) + ' (s/d Hari Ini) — Termasuk PM FCU Belum Diisi</div>' +
      '<div class="admin-table-wrap">' +
        '<table class="admin-tbl">' +
          '<thead><tr><th>Nama Karyawan</th><th>Divisi</th><th>Masuk</th><th>Isi</th><th>Lupa</th><th>Tanggal Belum Isi AppSheet</th><th>PM FCU Belum Diisi (Sesuai Shift)</th><th>Aksi</th></tr></thead>' +
          '<tbody>' +
            sum.monthlySummary.map(function (m, mIdx) {
              const hasIssue = m.missingCount > 0 || (m.missingFcuItems && m.missingFcuItems.length > 0);
              const cls = hasIssue ? 'row-miss' : '';
              const fcuColHtml = ADMIN_STATE.fcuData
                ? formatMissingFcuGroupedHtml(m.missingFcuItems, m.missingCount)
                : '<span style="color:#94A3B8;font-size:11px;">Upload Jadwal FCU dulu</span>';
              const waBtn = hasIssue
                ? '<button type="button" class="admin-btn-wa admin-btn-sm" onclick="window.NipahAdmin.sendMonthlyStaffWa(' + mIdx + ')">📱 WA</button>'
                : '<span style="color:#94A3B8;font-size:11px;">-</span>';
              return '<tr class="' + cls + '">' +
                '<td><strong>' + escHtml(m.name) + '</strong></td>' +
                '<td>' + escHtml(m.jobdesc) + '</td>' +
                '<td>' + m.workDays + (m.sakitDays > 0 ? '<div style="font-size:10px;color:#BE123C;font-weight:600;margin-top:2px;">🤒 ' + m.sakitDays + ' sakit</div>' : '') + '</td>' +
                '<td><strong style="color:#15803D;">' + m.filledDays + '</strong></td>' +
                '<td><span class="admin-badge ' + (m.missingCount > 0 ? 'ab-red' : 'ab-green') + '">' + m.missingCount + ' hari</span></td>' +
                '<td style="font-size:11.5px;color:#475569;max-width:260px;">' + (m.missingDates.length ? escHtml(m.missingDates.join(', ')) : '<span style="color:#15803D;">Lengkap 100%</span>') + '</td>' +
                '<td style="font-size:11.5px;color:#991B1B;max-width:300px;">' + fcuColHtml + '</td>' +
                '<td>' + waBtn + '</td>' +
              '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';

    return html;
  }

  function renderFcuTabHtml(sum) {
    const fcu = ADMIN_STATE.fcuData;
    const monthLbl = fcu ? (MONTH_NAMES_ID[(fcu.month || 1) - 1] + ' ' + fcu.year) : 'Belum diunggah';

    let html =
      '<div class="admin-card">' +
        '<div class="admin-upload-box">' +
          '<div>' +
            '<div style="font-weight:700;font-size:13.5px;color:#0F172A;">❄️ Upload Jadwal Maintenance (PM) AC FCU Bulanan (.pdf, .xlsx, .xls, .csv)</div>' +
            '<div style="font-size:12px;color:#64748B;margin-top:2px;">' +
              (fcu
                ? ('File aktif: <strong>' + escHtml(fcu.fileName) + '</strong> • Periode: <strong>' + escHtml(monthLbl) + '</strong> (' + fcu.rows.length + ' jadwal tenant) • Diunggah: ' + escHtml(fcu.uploadedAt))
                : 'Unggah file PDF / Excel Schedule Pencucian Unit FCU Tenant bulanan.') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
            '<label class="btn-primary" style="cursor:pointer;padding:7px 14px;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">' +
              '⬆ Pilih File Jadwal FCU<input type="file" accept=".pdf,.xlsx,.xls,.csv" style="display:none;" onchange="window.NipahAdmin.handleFcuUpload(this)" />' +
            '</label>' +
            (fcu ? '<button type="button" class="btn-outline" style="padding:7px 10px;font-size:12px;color:#DC2626;" onclick="window.NipahAdmin.clearFcu()">Hapus</button>' : '') +
          '</div>' +
        '</div>';

    if (!fcu || !sum) {
      html += '<div style="text-align:center;padding:28px 12px;color:#64748B;font-size:13px;">Silakan unggah file <strong>Schedule Pencucian Unit FCU Tenant</strong> (PDF atau Excel) untuk mencocokkan otomatis dengan inputan <strong>PM AC</strong> dari AppSheet.</div></div>';
      return html;
    }

    const filterBtns = [
      { id: 'PENDING', lbl: 'Belum PM (' + sum.pendingTotal + ')' },
      { id: 'TODAY', lbl: 'Hari Ini (' + sum.todayPendingCount + ')' },
      { id: 'OVERDUE', lbl: 'Terlewat (' + sum.overdueCount + ')' },
      { id: 'DONE', lbl: 'Sudah PM (' + sum.doneCount + ')' },
      { id: 'UPCOMING', lbl: 'Mendatang (' + sum.upcomingCount + ')' },
      { id: 'ALL', lbl: 'Semua (' + sum.total + ')' }
    ];

    const shownRows = sum.rows.filter(function (r) {
      if (ADMIN_STATE.fcuFilter === 'ALL') return true;
      if (ADMIN_STATE.fcuFilter === 'PENDING') return r.status === 'TODAY' || r.status === 'OVERDUE';
      return r.status === ADMIN_STATE.fcuFilter;
    });

    html +=
      '<div class="admin-kpi-grid">' +
        '<div class="admin-kpi"><div class="admin-kpi-lbl">Total Jadwal FCU</div><div class="admin-kpi-val">' + sum.total + '</div></div>' +
        '<div class="admin-kpi" style="border-color:#86EFAC;background:#F0FDF4;"><div class="admin-kpi-lbl" style="color:#15803D;">Sudah PM (AppSheet)</div><div class="admin-kpi-val" style="color:#15803D;">' + sum.doneCount + '</div></div>' +
        '<div class="admin-kpi" style="border-color:#FCD34D;background:#FFFBEB;"><div class="admin-kpi-lbl" style="color:#B45309;">Hari Ini Belum PM</div><div class="admin-kpi-val" style="color:#B45309;">' + sum.todayPendingCount + '</div></div>' +
        '<div class="admin-kpi" style="border-color:#FCA5A5;background:#FEF2F2;"><div class="admin-kpi-lbl" style="color:#B91C1C;">Terlewat Belum PM</div><div class="admin-kpi-val" style="color:#B91C1C;">' + sum.overdueCount + '</div></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:12px;">' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          filterBtns.map(function (fb) {
            const act = ADMIN_STATE.fcuFilter === fb.id;
            return '<button type="button" onclick="window.NipahAdmin.setFcuFilter(\'' + fb.id + '\')" style="padding:5px 11px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid ' + (act ? '#2563EB' : '#CBD5E1') + ';background:' + (act ? '#2563EB' : '#fff') + ';color:' + (act ? '#fff' : '#334155') + ';">' + fb.lbl + '</button>';
          }).join('') +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="' + (ADMIN_STATE.fcuAcOnly ? 'btn-primary' : 'btn-outline') + '" style="padding:6px 11px;font-size:12px;" onclick="window.NipahAdmin.toggleFcuAcOnly()">' + (ADMIN_STATE.fcuAcOnly ? '⭐ Khusus Divisi AC (Aktif)' : '❄️ Semua Tim Shift') + '</button>' +
          (Object.keys(ADMIN_STATE.fcuOverrides || {}).length > 0
            ? '<button type="button" class="btn-outline" style="padding:6px 11px;font-size:12px;color:#B45309;border-color:#FCD34D;" onclick="window.NipahAdmin.resetAllFcuOverrides()" title="Kembalikan semua perubahan tukar shift, tanggal, dan selesai manual ke jadwal PDF asli">↩ Reset Tukar/Selesai (' + Object.keys(ADMIN_STATE.fcuOverrides).length + ')</button>'
            : '') +
          '<button type="button" class="admin-btn-wa" onclick="window.NipahAdmin.sendFcuWaAll()">📱 Kirim WA Belum PM (' + sum.pendingTotal + ')</button>' +
          '<button type="button" class="btn-outline" style="padding:6px 11px;font-size:12px;" onclick="window.NipahAdmin.copyFcuWaAll()">📋 Salin Daftar WA</button>' +
        '</div>' +
      '</div>' +
      '<div class="admin-table-wrap">' +
        '<table class="admin-tbl">' +
          '<thead><tr><th>No</th><th>Tanggal (Bisa Tukar)</th><th>Sesi &amp; Jam</th><th>Tenant</th><th>Unit / Lokasi</th><th>Shift &amp; Staf Piket (Bisa Tukar Shift)</th><th>Match AppSheet (PM AC)</th><th>Status</th><th>Aksi</th></tr></thead>' +
          '<tbody>' +
            (shownRows.length === 0
              ? '<tr><td colspan="9" style="text-align:center;padding:24px;color:#64748B;">Tidak ada jadwal FCU pada filter ini.</td></tr>'
              : shownRows.map(function (r) {
                const cls = r.status === 'OVERDUE' ? 'row-miss' : (r.status === 'TODAY' ? 'row-today' : '');
                const lblUp = (r.unitLabel || 'Unit').toUpperCase();
                const rkSafe = escHtml(r.rowKey || '').replace(/'/g, '&#39;');
                const tenantSafe = escHtml(r.tenant || '').replace(/'/g, '&#39;');
                const dIsoSafe = escHtml(r.dateIso || '');
                let badge = '';
                if (r.isManualDone) {
                  badge = '<span class="admin-badge ab-green">✅ SELESAI (MANUAL)</span>';
                } else if (r.status === 'DONE') {
                  badge = '<span class="admin-badge ab-green">✅ SUDAH PM' + (r.requiredCount > 1 ? (' (' + r.matchedCount + '/' + r.requiredCount + ')') : '') + '</span>';
                } else if (r.isNotWashed) {
                  badge = '<span class="admin-badge ab-slate" style="background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;">🚫 TIDAK DICUCI</span>';
                } else if (r.isPartial) {
                  badge = '<span class="admin-badge ' + (r.status === 'OVERDUE' ? 'ab-red' : 'ab-amber') + '">⚠️ KURANG ' + r.remainingCount + ' ' + lblUp + ' (' + r.matchedCount + '/' + r.requiredCount + ')</span>';
                } else if (r.status === 'TODAY') {
                  badge = '<span class="admin-badge ab-amber">⏰ HARI INI BELUM' + (r.requiredCount > 1 ? (' (0/' + r.requiredCount + ')') : '') + '</span>';
                } else if (r.status === 'OVERDUE') {
                  badge = '<span class="admin-badge ab-red">🔴 TERLEWAT' + (r.requiredCount > 1 ? (' (0/' + r.requiredCount + ')') : '') + '</span>';
                } else {
                  badge = '<span class="admin-badge ab-slate">🗓 MENDATANG' + (r.requiredCount > 1 ? (' (' + r.matchedCount + '/' + r.requiredCount + ')') : '') + '</span>';
                }
                function renderStaffChipsHtml(dObj, dateIsoEsc) {
                  if (!dObj || !dObj.sameMonth) {
                    return '<div style="font-size:10.5px;color:#94A3B8;margin-top:2px;">' + (dObj && !dObj.hasAbsen ? 'Upload Absen dulu' : 'Beda bulan absen') + '</div>';
                  }
                  const picHtml = dObj.acStaff.length
                    ? ('<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;">' +
                        dObj.acStaff.map(function (nm) {
                          const sNm = escHtml(nm).replace(/'/g, '&#39;');
                          return '<span style="display:inline-flex;align-items:center;gap:3px;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:700;">⭐ ' + escHtml(nm) +
                            '<button type="button" onclick="window.NipahAdmin.toggleFcuExempt(\'' + dateIsoEsc + '\',\'' + sNm + '\')" style="border:none;background:transparent;color:#B91C1C;cursor:pointer;font-weight:800;padding:0 1px;line-height:1;" title="Keluarkan dari daftar cuci tgl ini">×</button></span>';
                        }).join('') +
                      '</div>')
                    : '';
                  const teamObjs = dObj.otherStaffRaw || [];
                  const teamHtml = teamObjs.length
                    ? ('<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;">' +
                        teamObjs.map(function (obj) {
                          const sNm = escHtml(obj.name).replace(/'/g, '&#39;');
                          return '<span style="display:inline-flex;align-items:center;gap:3px;background:#F1F5F9;border:1px solid #CBD5E1;color:#334155;border-radius:999px;padding:1px 7px;font-size:10.5px;">' + escHtml(obj.name) +
                            '<button type="button" onclick="window.NipahAdmin.toggleFcuExempt(\'' + dateIsoEsc + '\',\'' + sNm + '\')" style="border:none;background:transparent;color:#64748B;cursor:pointer;font-weight:800;padding:0 1px;line-height:1;" title="Tidak ikut cuci tgl ini — klik untuk sembunyikan">×</button></span>';
                        }).join('') +
                      '</div>')
                    : '';
                  const exemptHtml = (dObj.exemptStaff && dObj.exemptStaff.length)
                    ? ('<div style="margin-top:3px;font-size:10.5px;color:#64748B;">' + dObj.exemptStaff.length + ' staf tidak ikut cuci ' +
                        '<button type="button" onclick="window.NipahAdmin.restoreFcuExemptDate(\'' + dateIsoEsc + '\')" style="border:none;background:transparent;color:#2563EB;text-decoration:underline;cursor:pointer;font-size:10.5px;padding:0;">Kembalikan</button></div>')
                    : '';
                  return picHtml + teamHtml + exemptHtml;
                }

                const d = r.dutyInfo;
                const shBg = r.targetShift === 'SHIFT 1' ? '#DBEAFE;color:#1D4ED8' : (r.targetShift === 'SHIFT 2' ? '#FEF3C7;color:#B45309' : '#EDE9FE;color:#6D28D9');
                const shiftSelectHtml =
                  '<select onchange="window.NipahAdmin.setFcuRowShift(\'' + rkSafe + '\',this.value)" style="padding:2px 6px;border-radius:7px;border:1px solid #CBD5E1;font-size:11px;font-weight:700;cursor:pointer;background:' + (r.splitInfo ? '#F1F5F9;color:#0F172A' : shBg) + ';" title="Tukar shift pembersihan khusus tenant ini">' +
                    (r.splitInfo || (/malam/i.test(r.sesi || '') && /^22[.:]/.test(String(r.jam || '').trim()) && r.requiredCount >= 2)
                      ? ('<option value=""' + (!r.isShiftSwapped ? ' selected' : '') + ' style="background:#fff;color:#0F172A;">SPLIT (S2:1 + S3:' + (r.requiredCount - 1) + ')</option>')
                      : '') +
                    ['SHIFT 1', 'SHIFT 2', 'SHIFT 3'].map(function (opt) {
                      return '<option value="' + opt + '"' + ((!r.splitInfo && r.targetShift === opt) ? ' selected' : '') + ' style="background:#fff;color:#0F172A;">' + opt + '</option>';
                    }).join('') +
                  '</select>' +
                  (r.isShiftSwapped ? '<span style="font-size:10px;font-weight:700;color:#7C3AED;background:#F3E8FF;padding:1px 5px;border-radius:5px;" title="Ditukar dari jadwal asli ' + escHtml(r.defaultShift) + '">⇄ Ditukar</span>' : '');
                let dutyHtml = '';
                if (r.splitInfo) {
                  const sp = r.splitInfo;
                  const s2DoneBadge = sp.s2Remain === 0
                    ? '<span style="background:#DCFCE7;color:#15803D;border:1px solid #86EFAC;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;">✓ ' + sp.s2Done + '/' + sp.s2Target + ' Unit Selesai</span>'
                    : '<span style="background:#FEE2E2;color:#B91C1C;border:1px solid #FECACA;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;">Kurang ' + sp.s2Remain + '/' + sp.s2Target + ' Unit</span>';
                  const s3DoneBadge = sp.s3Remain === 0
                    ? '<span style="background:#DCFCE7;color:#15803D;border:1px solid #86EFAC;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;">✓ ' + sp.s3Done + '/' + sp.s3Target + ' Unit Selesai</span>'
                    : '<span style="background:#FEE2E2;color:#B91C1C;border:1px solid #FECACA;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;">Kurang ' + sp.s3Remain + '/' + sp.s3Target + ' Unit</span>';
                  const s3DateEsc = escHtml(sp.effS3DateIso || '');
                  dutyHtml =
                    '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:5px;">' + shiftSelectHtml + '</div>' +
                    '<div style="padding:5px 7px;border-radius:8px;background:' + (sp.s2Remain === 0 ? '#F0FDF4' : '#FFFBEB') + ';border:1px solid ' + (sp.s2Remain === 0 ? '#BBF7D0' : '#FDE68A') + ';margin-bottom:5px;">' +
                      '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
                        '<span style="font-size:10.5px;font-weight:800;color:#B45309;">SHIFT 2 (1 Unit)</span>' + s2DoneBadge +
                        (sp.s2Remain > 0 ? '<button type="button" onclick="window.NipahAdmin.jumpToEditShift(\'' + dIsoSafe + '\')" style="border:1px solid #CBD5E1;background:#fff;color:#334155;border-radius:6px;padding:0px 5px;font-size:10px;cursor:pointer;">✏️ Absen</button>' : '') +
                      '</div>' +
                      (sp.s2Remain === 0
                        ? ('<div style="font-size:10.5px;color:#15803D;margin-top:2px;">Sudah dicuci' + (sp.s2Staff.length ? (': ' + escHtml(sp.s2Staff.join(', '))) : '') + '</div>')
                        : renderStaffChipsHtml(sp.s2Duty, dIsoSafe)) +
                    '</div>' +
                    '<div style="padding:5px 7px;border-radius:8px;background:' + (sp.s3Remain === 0 ? '#F0FDF4' : (sp.redirDateIso ? '#F5F3FF' : '#FEF2F2')) + ';border:1px solid ' + (sp.s3Remain === 0 ? '#BBF7D0' : (sp.redirDateIso ? '#DDD6FE' : '#FECACA')) + ';">' +
                      '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
                        (sp.redirDateIso
                          ? ('<span style="font-size:10.5px;font-weight:800;color:#6D28D9;">⇄ ALIHAN: ' + escHtml(sp.effS3Shift) + ' (' + escHtml(sp.effS3DateDisplay.slice(0, 5)) + ')</span>')
                          : ('<span style="font-size:10.5px;font-weight:800;color:#6D28D9;">SHIFT 3 (' + sp.s3Target + ' Unit)</span>')) +
                        s3DoneBadge +
                        (sp.s3Remain > 0 ? '<button type="button" onclick="window.NipahAdmin.jumpToEditShift(\'' + s3DateEsc + '\')" style="border:1px solid #CBD5E1;background:#fff;color:#334155;border-radius:6px;padding:0px 5px;font-size:10px;cursor:pointer;">✏️ Absen</button>' : '') +
                        (sp.redirDateIso ? '<button type="button" onclick="window.NipahAdmin.clearFcuRedirect(\'' + rkSafe + '\')" style="border:1px solid #C4B5FD;background:#fff;color:#6D28D9;border-radius:6px;padding:0px 5px;font-size:10px;cursor:pointer;" title="Batalkan pengalihan sisa unit">↩ Batal</button>' : '') +
                      '</div>' +
                      (sp.s3Remain === 0
                        ? ('<div style="font-size:10.5px;color:#15803D;margin-top:2px;">Sudah dicuci' + (sp.s3Staff.length ? (': ' + escHtml(sp.s3Staff.join(', '))) : '') + '</div>')
                        : renderStaffChipsHtml(sp.s3Duty, s3DateEsc)) +
                    '</div>';
                } else if (d && d.sameMonth && (d.allStaff.length || (d.exemptStaff && d.exemptStaff.length))) {
                  dutyHtml = '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' + shiftSelectHtml +
                    '<button type="button" onclick="window.NipahAdmin.jumpToEditShift(\'' + dIsoSafe + '\')" style="border:1px solid #CBD5E1;background:#fff;color:#334155;border-radius:6px;padding:1px 6px;font-size:10px;cursor:pointer;" title="Ubah jadwal absen karyawan tanggal ini">✏️ Absen</button></div>' +
                    renderStaffChipsHtml(d, dIsoSafe);
                } else {
                  dutyHtml = '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' + shiftSelectHtml + '</div>' +
                    '<div style="font-size:10.5px;color:#94A3B8;margin-top:2px;">' + (d && !d.hasAbsen ? 'Upload Absen dulu' : 'Beda bulan absen') + '</div>';
                }
                if (!r.splitInfo && r.redirInfo && r.redirInfo.dateIso && r.remainingCount > 0) {
                  const rd = r.redirInfo;
                  const rdDateEsc = escHtml(rd.dateIso);
                  dutyHtml += '<div style="margin-top:5px;padding:5px 7px;border-radius:8px;background:#F5F3FF;border:1px solid #DDD6FE;">' +
                    '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
                      '<span style="font-size:10.5px;font-weight:800;color:#6D28D9;">⇄ Sisa ' + r.remainingCount + ' Unit → ' + escHtml(rd.shift) + ' (' + escHtml(rd.dateDisplay.slice(0, 5)) + ')</span>' +
                      '<button type="button" onclick="window.NipahAdmin.clearFcuRedirect(\'' + rkSafe + '\')" style="border:1px solid #C4B5FD;background:#fff;color:#6D28D9;border-radius:6px;padding:0px 5px;font-size:10px;cursor:pointer;">↩ Batal</button>' +
                    '</div>' +
                    renderStaffChipsHtml(rd.dutyInfo, rdDateEsc) +
                  '</div>';
                }
                let matchTxt = '';
                if (r.matchedCount > 0) {
                  matchTxt = '<strong style="color:#15803D;">' + escHtml(r.matchedIds.join(', ')) + '</strong><br>' +
                    '<span style="font-size:11px;color:#64748B;">' + escHtml(r.matchedDates.join(', ')) + (r.matchedStaff.length ? ' • ' + escHtml(r.matchedStaff.slice(0, 2).join(', ')) : '') + '</span>';
                  if (r.isManualDone) {
                    matchTxt += '<div style="margin-top:3px;font-size:11px;font-weight:700;color:#15803D;">✓ Ditandai selesai' + (r.manualNote ? (': ' + escHtml(r.manualNote)) : '') + '</div>';
                  } else if (r.remainingCount > 0) {
                    if (r.splitInfo) {
                      const sp = r.splitInfo;
                      const s2Txt = sp.s2Remain === 0 ? '✓ S2: 1/1 Unit' : ('⚠️ S2 kurang ' + sp.s2Remain);
                      const s3Txt = sp.s3Remain === 0 ? ('✓ S3: ' + sp.s3Target + '/' + sp.s3Target)
                        : (sp.redirDateIso ? ('⇄ Sisa ' + sp.s3Remain + ' Unit → ' + escHtml(sp.effS3Shift) + ' (' + escHtml(sp.effS3DateDisplay) + ')')
                          : ('⚠️ S3 kurang ' + sp.s3Remain + '/' + sp.s3Target + ' Unit'));
                      matchTxt += '<div style="margin-top:4px;font-size:11px;font-weight:700;color:#B91C1C;">' + s2Txt + ' • ' + s3Txt + '</div>';
                    } else {
                      matchTxt += '<div style="margin-top:4px;font-size:11px;font-weight:700;color:#B91C1C;">⚠️ Baru ' + r.matchedCount + '/' + r.requiredCount + ' ' + escHtml(r.unitLabel) + ' — masih ada ' + r.remainingCount + ' ' + escHtml(r.unitLabel) + ' belum diinput</div>';
                    }
                  } else if (r.requiredCount > 1) {
                    matchTxt += '<div style="margin-top:3px;font-size:11px;font-weight:700;color:#15803D;">✓ Lengkap ' + r.matchedCount + '/' + r.requiredCount + ' ' + escHtml(r.unitLabel) + '</div>';
                  }
                } else if (r.isManualDone) {
                  matchTxt = '<span style="color:#15803D;font-weight:700;font-size:11.5px;">✓ Diselesaikan manual' + (r.manualNote ? (' (' + escHtml(r.manualNote) + ')') : '') + '</span>';
                } else if (r.isNotWashed) {
                  matchTxt = '<span style="color:#92400E;font-weight:700;font-size:11.5px;">🚫 Tidak dicuci' + (r.notWashedNote ? (': ' + escHtml(r.notWashedNote)) : '') + '</span><div style="font-size:10.5px;color:#64748B;margin-top:2px;">Tetap tercatat di Belum PM (absen staf tidak terkena penalti)</div>';
                } else {
                  matchTxt = '<span style="color:#94A3B8;">Belum ada input PM AC' + (r.requiredCount > 1 ? (' (0/' + r.requiredCount + ' ' + escHtml(r.unitLabel) + ')') : '') + '</span>';
                }
                if (r.redirInfo && r.redirInfo.dateIso && r.remainingCount > 0 && !r.splitInfo) {
                  matchTxt += '<div style="margin-top:3px;font-size:10.5px;font-weight:700;color:#6D28D9;">⇄ Sisa ' + r.remainingCount + ' Unit dialihkan ke ' + escHtml(r.redirInfo.shift) + ' (' + escHtml(r.redirInfo.dateDisplay) + ')</div>';
                }
                const alihBtnHtml = (!r.isManualDone && !r.isNotWashed && r.requiredCount > 1 && r.remainingCount > 0)
                  ? ('<button type="button" class="btn-outline admin-btn-sm" style="color:#6D28D9;border-color:#C4B5FD;background:#F5F3FF;" onclick="window.NipahAdmin.redirectFcuRemaining(\'' + rkSafe + '\',\'' + tenantSafe + '\',' + r.remainingCount + ',\'' + dIsoSafe + '\')" title="Alihkan sisa ' + r.remainingCount + ' unit ke tanggal &amp; shift lain">⇄ Alihkan Sisa (' + r.remainingCount + ')</button>')
                  : '';
                let btn = '<span style="color:#94A3B8;font-size:11px;">-</span>';
                if (r.isManualDone) {
                  btn = '<button type="button" class="btn-outline admin-btn-sm" onclick="window.NipahAdmin.unmarkFcuRowDone(\'' + rkSafe + '\')" title="Batalkan tanda selesai manual">↩ Batal</button>';
                } else if (r.isNotWashed) {
                  btn = '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                    '<button type="button" class="btn-outline admin-btn-sm" onclick="window.NipahAdmin.unmarkFcuRowNotWashed(\'' + rkSafe + '\')" title="Batalkan status Tidak Dicuci">↩ Batal</button>' +
                    '<button type="button" class="btn-outline admin-btn-sm" style="color:#15803D;border-color:#86EFAC;background:#F0FDF4;" onclick="window.NipahAdmin.markFcuRowDone(\'' + rkSafe + '\',\'' + tenantSafe + '\',\'' + escHtml(r.targetShift) + '\')" title="Tandai tenant ini sudah diselesaikan">✅ Selesai</button>' +
                  '</div>';
                } else if (r.status === 'TODAY' || r.status === 'OVERDUE') {
                  btn = '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                    alihBtnHtml +
                    '<button type="button" class="btn-outline admin-btn-sm" style="color:#15803D;border-color:#86EFAC;background:#F0FDF4;" onclick="window.NipahAdmin.markFcuRowDone(\'' + rkSafe + '\',\'' + tenantSafe + '\',\'' + escHtml(r.targetShift) + '\')" title="Tandai tenant ini sudah diselesaikan">✅ Selesai</button>' +
                    '<button type="button" class="btn-outline admin-btn-sm" style="color:#92400E;border-color:#FCD34D;background:#FFFBEB;" onclick="window.NipahAdmin.markFcuRowNotWashed(\'' + rkSafe + '\',\'' + tenantSafe + '\')" title="Tandai tenant tidak dicuci (tetap muncul di Belum PM, tidak membebani absen karyawan)">🚫 Tdk Dicuci</button>' +
                    '<button type="button" class="admin-btn-wa admin-btn-sm" onclick="window.NipahAdmin.sendFcuWaSingle(' + r.no + ')">📱 WA</button>' +
                  '</div>';
                } else if (r.redirInfo && r.redirInfo.dateIso) {
                  btn = '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                    '<button type="button" class="btn-outline admin-btn-sm" style="color:#6D28D9;border-color:#C4B5FD;background:#F5F3FF;" onclick="window.NipahAdmin.clearFcuRedirect(\'' + rkSafe + '\')">↩ Batal Alihan</button>' +
                    '<button type="button" class="btn-outline admin-btn-sm" style="color:#15803D;border-color:#86EFAC;background:#F0FDF4;" onclick="window.NipahAdmin.markFcuRowDone(\'' + rkSafe + '\',\'' + tenantSafe + '\',\'' + escHtml(r.redirInfo.shift) + '\')">✅ Selesai</button>' +
                  '</div>';
                }
                const dateCellHtml =
                  '<div style="display:flex;align-items:center;gap:4px;">' +
                    '<strong>' + escHtml(r.dateDisplay) + '</strong>' +
                    '<button type="button" onclick="window.NipahAdmin.editFcuRowDate(\'' + rkSafe + '\',\'' + dIsoSafe + '\',\'' + tenantSafe + '\')" style="border:1px solid #CBD5E1;background:#fff;border-radius:5px;padding:1px 4px;font-size:10px;cursor:pointer;" title="Tukar tanggal pembersihan tenant ini">📅</button>' +
                  '</div>' +
                  (r.isDateMoved ? '<div style="font-size:10px;color:#7C3AED;margin-top:2px;">⇄ dari ' + escHtml(r.origDateDisplay.slice(0, 5)) + '</div>' : '');
                return '<tr class="' + cls + '">' +
                  '<td>' + r.no + '</td>' +
                  '<td style="white-space:nowrap;">' + dateCellHtml + '</td>' +
                  '<td style="white-space:nowrap;font-size:11.5px;">' + escHtml(r.sesi) + '<br><span style="color:#64748B;">' + escHtml(r.jam) + '</span></td>' +
                  '<td><strong>' + escHtml(r.tenant) + '</strong><div style="font-size:11px;color:#64748B;">' + escHtml(r.jenisFcu) + '</div></td>' +
                  '<td style="white-space:nowrap;">' + r.jumlahUnit + ' Unit<br><span style="font-size:11px;color:#64748B;">' + escHtml(r.lantai) + ' / ' + escHtml(r.gedung) + '</span></td>' +
                  '<td style="min-width:210px;">' + dutyHtml + '</td>' +
                  '<td>' + matchTxt + '</td>' +
                  '<td>' + badge + '</td>' +
                  '<td style="white-space:nowrap;">' + btn + '</td>' +
                '</tr>';
              }).join('')) +
          '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';

    return html;
  }

  function renderAdminEditorTabHtml() {
    const raw = getLiveRaw();
    const todayIso = getTodayWitaIso();
    const umRows = ((raw && raw.specialized && raw.specialized.utilityMall) || (raw && raw.utilityMallRows) || []).slice(0, 40);
    const inspRows = ((raw && raw.inspections) || []).slice(0, 60);
    const staffOptions = [
      'HAERIL', 'ABDUL KADIR', 'RIZAL KAWASAN', 'HASAN BASRI', 'ANDI ASDAR',
      'M ALIF SAPUTRA', 'ACHMAD FADHLY', 'FIRMANSYAH', 'NASRULLAH',
      'ABDUL RIDWAN SAUD', 'ALDY', 'DAYUNG KUMORO', 'FEBRIYANTO', 'ASRIADI',
      'SULFIKAR', 'RYAN ARDIANSYAH', 'A MUH AMINUL ASKAR'
    ];
    const fungsiOptions = [
      'AC', 'ELECTRICAL', 'PLUMBING & STP', 'LIFT', 'ESCALATOR', 'GENSET', 'GWT',
      'CIVIL', 'GAS', 'HYDRANT', 'PUTR', 'UTILITY MALL', 'UTILITY CHILLER'
    ];

    return '' +
      '<datalist id="adminStaffDatalist">' + staffOptions.map(function (s) { return '<option value="' + s + '">'; }).join('') + '</datalist>' +
      '<div class="admin-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div>' +
            '<div style="font-size:14.5px;font-weight:800;color:#0F172A;">🏢 Input / Edit Data UTILITY MALL</div>' +
            '<div style="font-size:12px;color:#64748B;">Otomatis tersimpan ke sheet <strong>UTILITY MALL</strong>, <strong>INSPEKSI</strong>, dan <strong>REKAP SEMUA</strong>.</div>' +
          '</div>' +
          '<select id="admUmPicker" onchange="window.NipahAdmin.pickUtilityMall(this.value)" style="padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;max-width:280px;">' +
            '<option value="">➕ Input Data Baru UTILITY MALL</option>' +
            umRows.map(function (r) {
              return '<option value="' + escHtml(r.id) + '">✏️ Edit: ' + escHtml(r.id) + ' (' + escHtml(r.dateDisplay || '-') + ' • ' + escHtml(r.staffDisplay || '-') + ')</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;">' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">TANGGAL</label><input id="admUmDate" type="date" value="' + todayIso + '" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">ID (KOSONG = AUTO)</label><input id="admUmId" type="text" placeholder="otomatis mis. UTILITY MALL013" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">OPERATOR</label><input id="admUmOp" list="adminStaffDatalist" placeholder="Pilih / ketik nama" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">SHIFT</label><select id="admUmShift" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;"><option>SHIFT 1</option><option>SHIFT 2</option><option>SHIFT 3</option></select></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">METERAN PDAM</label><input id="admUmPdam" type="text" placeholder="mis. 314418" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">PLN (BP)</label><input id="admUmPlnBp" type="text" placeholder="mis. 2430" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">PLN (LBP)</label><input id="admUmPlnLbp" type="text" placeholder="mis. 6710" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">PLN (TOTAL)</label><input id="admUmPlnTot" type="text" placeholder="otomatis jika kosong" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">PLN (KVAR)</label><input id="admUmPlnKvar" type="text" placeholder="mis. 3885" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">LEVEL GWT (%)</label><input id="admUmGwt" type="text" placeholder="mis. 95%" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">TANGKI RECYCLE (%)</label><input id="admUmRecycle" type="text" placeholder="mis. 70%" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">GAS 1 SEBELUM (OPSIONAL)</label><input id="admUmGas1Seb" type="text" placeholder="Bulanan" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">GAS 1 SESUDAH (OPSIONAL)</label><input id="admUmGas1Ses" type="text" placeholder="Bulanan" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">GAS 2 SEBELUM (OPSIONAL)</label><input id="admUmGas2Seb" type="text" placeholder="Bulanan" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">GAS 2 SESUDAH (OPSIONAL)</label><input id="admUmGas2Ses" type="text" placeholder="Bulanan" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
          '<button type="button" class="btn-outline" style="padding:7px 12px;font-size:12.5px;" onclick="window.NipahAdmin.pickUtilityMall(\'\')">Reset Form</button>' +
          '<button id="btnAdmSaveUm" type="button" class="btn-primary" style="padding:8px 16px;font-size:12.5px;" onclick="window.NipahAdmin.submitUtilityMall()">💾 Simpan UTILITY MALL ke Spreadsheet</button>' +
        '</div>' +
      '</div>' +
      '<div class="admin-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div>' +
            '<div style="font-size:14.5px;font-weight:800;color:#0F172A;">📋 Input / Edit Data DAILY CHECK / PM (INSPEKSI)</div>' +
            '<div style="font-size:12px;color:#64748B;">Otomatis tersimpan ke <strong>INSPEKSI</strong>, <strong>REKAP SEMUA</strong>, dan <strong>REKAP DIVISI</strong>.</div>' +
          '</div>' +
          '<select id="admInspPicker" onchange="window.NipahAdmin.pickInspeksi(this.value)" style="padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;max-width:310px;">' +
            '<option value="">➕ Input Data Baru INSPEKSI</option>' +
            inspRows.map(function (r) {
              return '<option value="' + escHtml(r.id) + '">✏️ Edit: ' + escHtml(r.id) + ' (' + escHtml(r.dateDisplay || '-') + ' • ' + escHtml(r.activity) + ' ' + escHtml(r.fungsi) + ')</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;">' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">TANGGAL</label><input id="admInspDate" type="date" value="' + todayIso + '" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">ID (KOSONG = AUTO)</label><input id="admInspId" type="text" placeholder="otomatis 3 digit" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">NAMA STAF</label><input id="admInspStaff" list="adminStaffDatalist" placeholder="Pisah koma jika >1 staf" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">SHIFT</label><select id="admInspShift" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;"><option>SHIFT 1</option><option>SHIFT 2</option><option>SHIFT 3</option></select></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">AKTIVITAS</label><select id="admInspAkt" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;"><option>DAILY CHECK</option><option>PM</option><option>COMPLAIN</option></select></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">JENIS AKTIVITAS</label><select id="admInspJenis" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;">' + fungsiOptions.map(function (f) { return '<option>' + f + '</option>'; }).join('') + '</select></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">LOKASI / TENANT</label><input id="admInspUnit" type="text" placeholder="mis. Chiller Mall / Gramedia" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">LANTAI / GEDUNG</label><input id="admInspLok" type="text" placeholder="mis. GF F / Basement" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">JAM MULAI</label><input id="admInspJam" type="text" placeholder="mis. 09:00:00" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
          '<div style="grid-column:1 / -1;"><label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:3px;">CATATAN / TEMUAN</label><input id="admInspCat" type="text" placeholder="Keterangan pekerjaan / catatan" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;" /></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
          '<button type="button" class="btn-outline" style="padding:7px 12px;font-size:12.5px;" onclick="window.NipahAdmin.pickInspeksi(\'\')">Reset Form</button>' +
          '<button id="btnAdmSaveInsp" type="button" class="btn-primary" style="padding:8px 16px;font-size:12.5px;" onclick="window.NipahAdmin.submitInspeksi()">💾 Simpan INSPEKSI ke Spreadsheet</button>' +
        '</div>' +
      '</div>';
  }

  function renderAdminDoneComplainTabHtml() {
    const raw = getLiveRaw();
    const allList = ((raw && raw.complains) || []).slice()
      .sort(function (a, b) { return String(b.dateIso || '').localeCompare(String(a.dateIso || '')); });
    const openList = allList.filter(function (c) { return !c.isDone; })
      .sort(function (a, b) { return String(a.dateIso || '').localeCompare(String(b.dateIso || '')); });
    const filterMode = ADMIN_STATE.complainFilter || 'OPEN';
    const rows = filterMode === 'ALL' ? allList : openList;

    let html =
      '<div class="admin-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">' +
          '<div>' +
            '<div style="font-size:14.5px;font-weight:800;color:#0F172A;">✅ Kelola &amp; Selesaikan Complain (Format AppSheet &amp; COMPLAIN_TEMUAN)</div>' +
            '<div style="font-size:12px;color:#64748B;">Semua kolom disamakan dengan AppSheet (<strong>ID WO Sebelumnya, Nama Staff, Shift, Jenis Complain, Serah Terima</strong>). Klik <strong>✅ DONE</strong> untuk selesai cepat, <strong>🔁 Lanjut</strong> untuk buat tiket lanjutan shift baru, atau <strong>✏️ Edit</strong> untuk ubah semua kolom termasuk Nama Staff.</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
            '<button type="button" class="btn-primary admin-btn-sm" style="background:#16A34A;border-color:#16A34A;" onclick="openComplainModal(\'\', \'create\')">📩 Input Complain dari WA</button>' +
            '<button type="button" class="' + (filterMode === 'OPEN' ? 'btn-primary' : 'btn-outline') + ' admin-btn-sm" onclick="window.NipahAdmin.setComplainFilter(\'OPEN\')">Belum Done (' + openList.length + ')</button>' +
            '<button type="button" class="' + (filterMode === 'ALL' ? 'btn-primary' : 'btn-outline') + ' admin-btn-sm" onclick="window.NipahAdmin.setComplainFilter(\'ALL\')">Semua (' + allList.length + ')</button>' +
          '</div>' +
        '</div>';

    if (!rows.length) {
      html += '<div style="text-align:center;padding:28px;color:#15803D;font-weight:700;">🎉 Semua Complain sudah berstatus DONE!</div></div>';
      return html;
    }

    html +=
      '<div class="admin-table-wrap">' +
        '<table class="admin-tbl">' +
          '<thead><tr>' +
            '<th>ID Complain</th><th>ID WO Sebelumnya</th><th>Tanggal</th><th>Shift</th><th>Nama Staff</th>' +
            '<th>Jenis Aktivitas</th><th>Lokasi / Tenant</th><th>Lantai / Gedung</th><th>Jam Mulai</th>' +
            '<th>Temuan / Complain</th><th>Jenis Complain</th><th>Status</th><th>Alasan Belum Done</th>' +
            '<th>Serah Terima Shift</th><th>Catatan Serah Terima</th><th>Jam Selesai</th><th>Tindakan Penyelesaian</th><th>Aksi</th>' +
          '</tr></thead>' +
          '<tbody>' +
            rows.map(function (c) {
              const safeId = escHtml(c.id);
              const inpId = 'admDoneTind_' + c.id.replace(/[^a-zA-Z0-9]/g, '_');
              const isOpen = !c.isDone;
              const woBadge = c.isHandover
                ? '<span class="admin-badge ab-blue" style="font-family:JetBrains Mono,monospace;">' + escHtml(c.woSebelumnya) + '</span>'
                : '<span style="color:#94A3B8;">-</span>';
              const jcBadge = String(c.jenisComplain || '').toUpperCase().includes('EKS')
                ? '<span class="admin-badge ab-amber">EKSTERNAL</span>'
                : '<span class="admin-badge ab-slate">' + escHtml(c.jenisComplain || 'INTERNAL') + '</span>';
              const stBadge = isOpen
                ? '<span class="admin-badge ab-red">BELUM DONE</span>'
                : '<span class="admin-badge ab-green">' + escHtml(c.status || 'DONE') + '</span>';
              const tindCell = isOpen
                ? '<input id="' + inpId + '" type="text" value="' + escHtml(c.tindakan || '') + '" placeholder="Ketik tindakan selesai..." style="width:100%;min-width:150px;padding:5px 8px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;" />'
                : '<span style="font-size:12px;color:#334155;">' + escHtml(c.tindakan || '-') + '</span>';
              return '<tr class="' + (isOpen ? 'row-miss' : '') + '">' +
                '<td style="white-space:nowrap;"><strong style="font-family:JetBrains Mono,monospace;">' + safeId + '</strong></td>' +
                '<td style="white-space:nowrap;">' + woBadge + '</td>' +
                '<td style="white-space:nowrap;"><strong>' + escHtml(c.dateDisplay || '-') + '</strong></td>' +
                '<td style="white-space:nowrap;">' + escHtml(c.shift || '-') + '</td>' +
                '<td style="min-width:135px;">' + (c.staffDisplay ? '<strong>' + escHtml(c.staffDisplay) + '</strong>' : '<span class="admin-badge ab-amber">⏳ Menunggu Staf</span>') + '</td>' +
                '<td style="white-space:nowrap;"><span class="admin-badge ab-blue">' + escHtml(c.fungsi || '-') + '</span></td>' +
                '<td style="min-width:115px;">' + escHtml(c.lokasi || '-') + '</td>' +
                '<td style="white-space:nowrap;">' + escHtml(c.lantai || '-') + '</td>' +
                '<td style="white-space:nowrap;">' + escHtml(c.jamMulai || '-') + '</td>' +
                '<td style="min-width:170px;max-width:230px;font-size:12px;color:#0F172A;">' + escHtml(c.temuan || '-') + '</td>' +
                '<td style="white-space:nowrap;">' + jcBadge + '</td>' +
                '<td style="white-space:nowrap;">' + stBadge + '</td>' +
                '<td style="font-size:11.5px;color:#64748B;min-width:130px;max-width:190px;">' + escHtml(c.alasanBelumDone || '-') + '</td>' +
                '<td style="white-space:nowrap;">' + escHtml(c.serahTerimaShift || '-') + '</td>' +
                '<td style="font-size:11.5px;color:#64748B;min-width:130px;max-width:190px;">' + escHtml(c.catatanSerahTerima || '-') + '</td>' +
                '<td style="white-space:nowrap;">' + escHtml(c.jamSelesai || '-') + '</td>' +
                '<td style="min-width:165px;">' + tindCell + '</td>' +
                '<td style="white-space:nowrap;">' +
                  (isOpen ? '<button type="button" class="admin-btn-wa admin-btn-sm" onclick="window.NipahAdmin.quickDoneComplain(\'' + safeId + '\',\'' + inpId + '\')">✅ DONE</button> ' : '') +
                  (isOpen ? '<button type="button" class="btn-outline admin-btn-sm" title="Kirim tugas & ID WO ini ke Grup WhatsApp agar diselesaikan staf" onclick="sendComplainTaskWaById(\'' + safeId + '\')">📲 WA</button> ' : '') +
                  (isOpen ? '<button type="button" class="btn-outline admin-btn-sm" title="Buat tiket Lanjutan Shift (ID Baru)" onclick="openComplainModal(\'' + safeId + '\', \'continue\')">🔁 Lanjut</button> ' : '') +
                  '<button type="button" class="btn-outline admin-btn-sm" title="Edit semua kolom AppSheet" onclick="openComplainModal(\'' + safeId + '\', \'edit\')">✏️ Edit</button>' +
                '</td>' +
              '</tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';

    return html;
  }

  function refreshAdminViews(forceRender) {
    if (!ADMIN_STATE.unlocked) return;
    mountAdminUI();
    ['btnNormalizeSheet', 'btnOpenConnSidebar'].forEach(function (id) {
      const b = document.getElementById(id);
      if (b) b.style.display = '';
    });
    ADMIN_STATE.lastAbsenSummary = evaluateAbsenCompliance();
    ADMIN_STATE.lastFcuSummary = evaluateFcuSchedule();
    attachMissingFcuToAbsenSummary(ADMIN_STATE.lastAbsenSummary, ADMIN_STATE.lastFcuSummary);
    renderAdminDashboardBanner();
    if (typeof STATE !== 'undefined' && STATE.activeView === 'ADMIN_CONTROL') {
      // PENTING: Jangan timpa ulang form saat Auto-Sync 20 detik berjalan jika Admin sedang di tab EDITOR
      // atau sedang mengetik di input/select/textarea agar isian PDAM/PLN/Tanggal TIDAK ter-reset!
      const viewEl = document.getElementById('viewAdminControl');
      const activeEl = document.activeElement;
      const isTypingInside = Boolean(
        viewEl && activeEl && viewEl.contains(activeEl) &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName)
      );
      if (!forceRender && (ADMIN_STATE.activeTab === 'EDITOR' || isTypingInside)) {
        return;
      }
      renderAdminControlPage();
    } else if (typeof STATE !== 'undefined' && STATE.activeView === 'COMPLAIN' && forceRender && typeof global.renderTableView === 'function') {
      global.renderTableView();
    }
    syncLogChillerPanel();
  }

  // ==========================================================================
  // LOGSHEET CHILLER VIA FOTO PANEL (AI VISION + OCR LOKAL -> SHEET CHILLER)
  // ==========================================================================

  const CHILLER_FORM_STATE = {
    mounted: false,
    chillerNo: 'CHILLER 1',
    photos: [], // [{ name, mimeType, dataUrl, dataBase64 }]
    geminiConfigured: null,
    scanning: false
  };

  const CHILLER_PARAM_GROUPS = [
    {
      title: 'A. System & Setpoint (1–2)',
      items: [
        { k: 'p1', lbl: '(1) Operating Hours / Number of Starts', ph: 'mis. 12450 / 320' },
        { k: 'p2', lbl: '(2) Set Point Temp & Current Limit', ph: 'mis. 7.0 °C / 100%' }
      ]
    },
    {
      title: 'B. Evaporator & Condenser (3–14)',
      items: [
        { k: 'p3', lbl: '(3) Leaving Chilled Liquid Temp', ph: '°C' },
        { k: 'p4', lbl: '(4) Entering Chilled Liquid Temp', ph: '°C' },
        { k: 'p5', lbl: '(5) Evaporator Small Temp Diff', ph: '°C' },
        { k: 'p6', lbl: '(6) Evaporator Refrigerant Pressure', ph: 'kPa / bar' },
        { k: 'p7', lbl: '(7) Evaporator Saturation Temp', ph: '°C' },
        { k: 'p8', lbl: '(8) Entering Condenser Liquid Temp', ph: '°C' },
        { k: 'p9', lbl: '(9) Leaving Condenser Liquid Temp', ph: '°C' },
        { k: 'p10', lbl: '(10) Condenser Saturation Temp', ph: '°C' },
        { k: 'p11', lbl: '(11) Condenser Small Temp Diff', ph: '°C' },
        { k: 'p12', lbl: '(12) Condenser Pressure', ph: 'kPa / bar' },
        { k: 'p13', lbl: '(13) Sub Cooling Temperature', ph: '°C' },
        { k: 'p14', lbl: '(14) Condenser Refrigerant Level', ph: '%' }
      ]
    },
    {
      title: 'C. Oil & Compressor (15–21)',
      items: [
        { k: 'p15', lbl: '(15) Set Point Oil Press / Pump Freq', ph: 'kPa / Hz' },
        { k: 'p16', lbl: '(16) Oil Sump Temperature', ph: '°C' },
        { k: 'p17', lbl: '(17) Pump Oil Pressure', ph: 'kPa / bar' },
        { k: 'p18', lbl: '(18) Sump Oil Pressure', ph: 'kPa / bar' },
        { k: 'p19', lbl: '(19) Compressor Discharge Temp', ph: '°C' },
        { k: 'p20', lbl: '(20) Discharge Superheat', ph: '°C' },
        { k: 'p21', lbl: '(21) PRV Position / Motor % FLA', ph: '% / %' }
      ]
    },
    {
      title: 'D. VSD / Electrical & Suhu Panel (22–29)',
      items: [
        { k: 'p22', lbl: '(22) Output Voltage', ph: 'V' },
        { k: 'p23', lbl: '(23) VSD Output Frequency', ph: 'Hz' },
        { k: 'p24', lbl: '(24) Input Power KW', ph: 'kW' },
        { k: 'p25', lbl: '(25) Output Current (A)', ph: 'A' },
        { k: 'p26', lbl: '(26) Output Current (B)', ph: 'A' },
        { k: 'p27', lbl: '(27) Output Current (C)', ph: 'A' },
        { k: 'p28', lbl: '(28) Base Plate Temperature', ph: '°C' },
        { k: 'p29', lbl: '(29) Heat Sink Temperature', ph: '°C' }
      ]
    },
    {
      title: 'E. Expansion Tank (30–31)',
      items: [
        { k: 'p30', lbl: '(30) Expansion Tank Evap', ph: 'bar / %' },
        { k: 'p31', lbl: '(31) Expansion Tank Condensor', ph: 'bar / %' }
      ]
    }
  ];

  function getNowWitaTimeStr() {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      }).formatToParts(new Date());
      const get = function (t) { const p = parts.find(function (x) { return x.type === t; }); return p ? p.value : '00'; };
      return get('hour') + ':' + get('minute') + ':' + get('second');
    } catch (e) {
      return '08:00:00';
    }
  }

  function compressImageFileToJpeg(file, maxDim, quality) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Gagal membaca file gambar ' + file.name)); };
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = function () { reject(new Error('File bukan gambar valid: ' + file.name)); };
        img.onload = function () {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality || 0.85);
          const b64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
          resolve({ name: file.name, mimeType: 'image/jpeg', dataUrl: dataUrl, dataBase64: b64 });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderChillerPhotoThumbs() {
    const box = document.getElementById('lcPhotoThumbs');
    if (!box) return;
    if (!CHILLER_FORM_STATE.photos.length) {
      box.innerHTML = '<div style="font-size:12px;color:#64748B;">Belum ada foto dipilih. Anda bisa memilih <strong>1 atau beberapa foto layar panel sekaligus</strong> (System, Evap/Cond, Oil, VSD, Expansion Tank).</div>';
      return;
    }
    box.innerHTML = CHILLER_FORM_STATE.photos.map(function (ph, idx) {
      return '<div style="position:relative;display:inline-block;border:1px solid #CBD5E1;border-radius:10px;overflow:hidden;background:#0F172A;width:110px;height:82px;">' +
        '<img src="' + ph.dataUrl + '" style="width:100%;height:100%;object-fit:cover;display:block;" title="' + escHtml(ph.name) + '" />' +
        '<button type="button" onclick="window.NipahAdmin.removeChillerPhoto(' + idx + ')" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:999px;border:none;background:rgba(220,38,38,.92);color:#fff;font-weight:800;font-size:12px;cursor:pointer;line-height:1;" title="Hapus foto ini">×</button>' +
      '</div>';
    }).join('');
  }

  function updateGeminiStatusBadge() {
    const el = document.getElementById('lcGeminiStatusBadge');
    if (!el) return;
    if (CHILLER_FORM_STATE.geminiConfigured === true) {
      el.innerHTML = '<span class="admin-badge ab-green">✨ AI Vision Siap</span>';
    } else if (CHILLER_FORM_STATE.geminiConfigured === false) {
      el.innerHTML = '<span class="admin-badge ab-amber">🔑 API Key AI Belum Diatur</span>';
    } else {
      el.innerHTML = '<span class="admin-badge ab-slate">Memeriksa AI...</span>';
    }
  }

  function checkGeminiStatusQuietly() {
    if (!ADMIN_STATE.unlocked || !global.NipahDirectClient || typeof global.NipahDirectClient.postAppsScriptDirect !== 'function') return;
    global.NipahDirectClient.postAppsScriptDirect('getGeminiStatus', {}).then(function (res) {
      if (res && res.ok) {
        CHILLER_FORM_STATE.geminiConfigured = Boolean(res.configured);
        updateGeminiStatusBadge();
      }
    }).catch(function () {});
  }

  function syncLogChillerPanel() {
    const panel = document.getElementById('logChillerAdminPanel');
    if (!panel) return;
    const isChillerView = typeof STATE !== 'undefined' && STATE.activeView === 'LOG CHILLER';
    if (!ADMIN_STATE.unlocked || !isChillerView) {
      panel.style.display = 'none';
      return;
    }
    panel.style.display = 'block';
    if (CHILLER_FORM_STATE.mounted && document.getElementById('lcOpInput')) {
      updateGeminiStatusBadge();
      return;
    }

    const staffOptions = [
      'HAERIL', 'ABDUL KADIR', 'RIZAL KAWASAN', 'HASAN BASRI', 'ANDI ASDAR',
      'M ALIF SAPUTRA', 'ACHMAD FADHLY', 'FIRMANSYAH', 'NASRULLAH',
      'ABDUL RIDWAN SAUD', 'ALDY', 'DAYUNG KUMORO', 'FEBRIYANTO', 'ASRIADI',
      'SULFIKAR', 'RYAN ARDIANSYAH', 'A MUH AMINUL ASKAR'
    ];
    const todayIso = getTodayWitaIso();
    const nowTime = getNowWitaTimeStr();

    const groupsHtml = CHILLER_PARAM_GROUPS.map(function (grp) {
      return '<div style="margin-bottom:12px;padding:12px;border:1px solid #E2E8F0;border-radius:10px;background:#F8FAFC;">' +
        '<div style="font-size:12px;font-weight:800;color:#1E293B;margin-bottom:8px;">' + escHtml(grp.title) + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px;">' +
          grp.items.map(function (it) {
            return '<div>' +
              '<label for="lc_' + it.k + '" style="display:block;font-size:10.5px;font-weight:700;color:#475569;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + escHtml(it.lbl) + '">' + escHtml(it.lbl) + '</label>' +
              '<input id="lc_' + it.k + '" type="text" placeholder="' + escHtml(it.ph) + '" style="width:100%;padding:6px 8px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;background:#fff;transition:.15s;" />' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('');

    panel.innerHTML =
      '<datalist id="lcStaffList">' + staffOptions.map(function (s) { return '<option value="' + s + '">'; }).join('') + '</datalist>' +
      '<div class="admin-card" style="border:1.5px solid #93C5FD;background:linear-gradient(180deg,#F8FAFF 0%,#FFFFFF 100%);">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;margin-bottom:14px;">' +
          '<div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span class="admin-pill-lock">📷 INPUT LOGSHEET CHILLER VIA FOTO</span>' +
              '<span id="lcGeminiStatusBadge"></span>' +
            '</div>' +
            '<div style="font-size:12px;color:#475569;margin-top:4px;">Cukup pilih <strong>Operator</strong> &amp; <strong>Nomor Chiller (1/2/4)</strong> lalu unggah foto layar panel Chiller — <strong>Tanggal, Jam, dan 31 parameter</strong> otomatis terbaca dari foto &amp; langsung tersimpan ke Spreadsheet + AppSheet <strong>CHILLER</strong>!</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn-outline" style="padding:6px 10px;font-size:11.5px;" onclick="window.NipahAdmin.configureGeminiApiKey()" title="Atur API Key gratis Google AI Studio (tersimpan aman di Apps Script, bukan di browser)">🔑 Atur API Key AI (Gratis)</button>' +
            '<button type="button" class="btn-outline" style="padding:6px 10px;font-size:11.5px;color:#DC2626;" onclick="window.NipahAdmin.resetLogChillerForm()">↺ Reset Form</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-bottom:14px;padding:12px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;">' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">1. OPERATOR (PIC) *</label>' +
            '<input id="lcOpInput" list="lcStaffList" placeholder="Pilih / ketik nama operator" style="width:100%;padding:7px 9px;border:1px solid #93C5FD;border-radius:8px;font-size:12.5px;background:#fff;" />' +
          '</div>' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">2. NOMOR CHILLER *</label>' +
            '<div id="lcChillerBtns" style="display:flex;gap:6px;">' +
              ['CHILLER 1', 'CHILLER 2', 'CHILLER 4'].map(function (ch) {
                const act = CHILLER_FORM_STATE.chillerNo === ch;
                return '<button type="button" data-ch="' + ch + '" onclick="window.NipahAdmin.selectChillerNo(\'' + ch + '\')" style="flex:1;padding:7px 6px;border-radius:8px;font-size:11.5px;font-weight:800;cursor:pointer;border:1.5px solid ' + (act ? '#2563EB' : '#CBD5E1') + ';background:' + (act ? '#2563EB' : '#fff') + ';color:' + (act ? '#fff' : '#334155') + ';">' + ch.replace('CHILLER ', 'CH ') + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:800;color:#475569;margin-bottom:4px;">TANGGAL <span style="font-weight:600;color:#7C3AED;">(Otomatis dari Foto)</span></label>' +
            '<input id="lcDateInput" type="date" value="' + todayIso + '" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;background:#fff;" />' +
          '</div>' +
          '<div>' +
            '<label style="display:block;font-size:11px;font-weight:800;color:#475569;margin-bottom:4px;">JAM <span style="font-weight:600;color:#7C3AED;">(Otomatis dari Foto)</span></label>' +
            '<input id="lcJamInput" type="text" value="' + nowTime + '" placeholder="HH:mm:ss" style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;background:#fff;" />' +
          '</div>' +
        '</div>' +
        '<div style="border:1.5px dashed #60A5FA;border-radius:12px;padding:14px;background:#F8FAFC;margin-bottom:14px;">' +
          '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
              '<label class="btn-primary" style="cursor:pointer;padding:8px 14px;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">' +
                '📸 Pilih / Ambil Foto Panel Chiller<input id="lcPhotoInput" type="file" accept="image/*" multiple style="display:none;" onchange="window.NipahAdmin.handleChillerPhotos(this)" />' +
              '</label>' +
              '<button id="btnLcScanAi" type="button" class="btn-primary" style="padding:8px 14px;font-size:12.5px;background:#7C3AED;border-color:#7C3AED;" onclick="window.NipahAdmin.scanChillerPhotosAi()">✨ Baca Foto Otomatis (AI Vision)</button>' +
              '<button id="btnLcScanOcr" type="button" class="btn-outline" style="padding:8px 12px;font-size:12px;" onclick="window.NipahAdmin.scanChillerPhotosLocalOcr()" title="Alternatif pembacaan langsung di browser tanpa API Key">🔍 OCR Lokal</button>' +
            '</div>' +
            '<div id="lcScanStatus" style="font-size:12px;font-weight:600;color:#475569;"></div>' +
          '</div>' +
          '<div id="lcPhotoThumbs" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;"></div>' +
        '</div>' +
        '<details id="lcParamsDetails" open style="margin-bottom:14px;">' +
          '<summary style="cursor:pointer;font-size:13px;font-weight:800;color:#0F172A;margin-bottom:10px;user-select:none;">📋 Hasil Pembacaan 31 Parameter Logsheet Chiller (Bisa Dicek / Diedit Sebelum Simpan)</summary>' +
          groupsHtml +
        '</details>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px;align-items:center;flex-wrap:wrap;">' +
          '<span id="lcFillCountHint" style="font-size:12px;color:#64748B;">0 / 31 parameter terisi</span>' +
          '<button id="btnLcSave" type="button" class="btn-primary" style="padding:9px 18px;font-size:13px;background:#16A34A;border-color:#16A34A;" onclick="window.NipahAdmin.submitLogChiller()">💾 Simpan Logsheet ke Spreadsheet &amp; AppSheet CHILLER</button>' +
        '</div>' +
      '</div>';

    CHILLER_FORM_STATE.mounted = true;
    renderChillerPhotoThumbs();
    updateGeminiStatusBadge();
    if (CHILLER_FORM_STATE.geminiConfigured === null) checkGeminiStatusQuietly();

    for (let i = 1; i <= 31; i++) {
      const inp = document.getElementById('lc_p' + i);
      if (inp) inp.addEventListener('input', updateChillerFillCount);
    }
  }

  function updateChillerFillCount() {
    let filled = 0;
    for (let i = 1; i <= 31; i++) {
      const el = document.getElementById('lc_p' + i);
      if (el && el.value.trim()) filled++;
    }
    const hint = document.getElementById('lcFillCountHint');
    if (hint) hint.textContent = filled + ' / 31 parameter terisi';
  }

  function applyDetectedDateTimeFromPhoto(dateIso, timeStr, sourceLabel) {
    const info = [];
    if (dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      const dtEl = document.getElementById('lcDateInput');
      if (dtEl) {
        dtEl.value = dateIso;
        dtEl.style.background = '#F0FDF4';
        dtEl.style.borderColor = '#4ADE80';
        dtEl.title = 'Tanggal terbaca otomatis (' + sourceLabel + ')';
        info.push('Tgl ' + isoToDmy(dateIso));
      }
    }
    if (timeStr && /^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) {
      const jmEl = document.getElementById('lcJamInput');
      if (jmEl) {
        jmEl.value = timeStr.length === 5 ? (timeStr + ':00') : timeStr;
        jmEl.style.background = '#F0FDF4';
        jmEl.style.borderColor = '#4ADE80';
        jmEl.title = 'Jam terbaca otomatis (' + sourceLabel + ')';
        info.push('Jam ' + jmEl.value);
      }
    }
    return info;
  }

  function applyParsedChillerValues(valuesObj, sourceLabel) {
    let newlyFilled = 0;
    for (let i = 1; i <= 31; i++) {
      const k = 'p' + i;
      const val = valuesObj && valuesObj[k] ? String(valuesObj[k]).trim() : '';
      if (!val) continue;
      const el = document.getElementById('lc_' + k);
      if (el) {
        el.value = val;
        el.style.background = '#F0FDF4';
        el.style.borderColor = '#4ADE80';
        el.title = 'Terbaca otomatis (' + sourceLabel + ')';
        newlyFilled++;
      }
    }
    updateChillerFillCount();
    return newlyFilled;
  }

  function parseYorkOcrTextFallback(rawText) {
    const txt = String(rawText || '').replace(/\r/g, '\n');
    const out = {};
    const numUnit = '([+-]?\\d+(?:[.,]\\d+)?(?:\\s*(?:°?C|°?F|kPa|bar|psi|Hz|kW|V|A|%))?)';
    const patterns = [
      { k: 'p1', re: /(?:operating\s*hours?|run\s*hours?)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?)/i },
      { k: 'p2', re: /(?:set\s*point|leaving\s*chilled.*?setpoint)\s*[:=\-]?\s*([+-]?\d+(?:[.,]\d+)?(?:\s*°?[CF])?)/i },
      { k: 'p3', re: new RegExp('leaving\\s*chilled(?:\\s*liquid)?(?:\\s*temp(?:erature)?)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p4', re: new RegExp('(?:return|entering)\\s*chilled(?:\\s*liquid)?(?:\\s*temp(?:erature)?)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p5', re: new RegExp('evap(?:orator)?\\s*small\\s*temp(?:erature)?\\s*diff(?:erence)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p6', re: new RegExp('evap(?:orator)?(?:\\s*refrigerant)?\\s*press(?:ure)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p7', re: new RegExp('evap(?:orator)?\\s*sat(?:uration)?\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p8', re: new RegExp('entering\\s*cond(?:enser)?(?:\\s*liquid)?(?:\\s*temp(?:erature)?)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p9', re: new RegExp('leaving\\s*cond(?:enser)?(?:\\s*liquid)?(?:\\s*temp(?:erature)?)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p10', re: new RegExp('cond(?:enser)?\\s*sat(?:uration)?\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p11', re: new RegExp('cond(?:enser)?\\s*small\\s*temp(?:erature)?\\s*diff(?:erence)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p12', re: new RegExp('cond(?:enser)?\\s*press(?:ure)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p13', re: new RegExp('sub\\s*cool(?:ing)?(?:\\s*temp(?:erature)?)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p14', re: new RegExp('(?:cond(?:enser)?\\s*)?(?:refrigerant|liquid)\\s*level\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p16', re: new RegExp('oil\\s*sump\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p17', re: new RegExp('(?:pump\\s*oil|oil\\s*pump|discharge\\s*oil)\\s*press(?:ure)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p18', re: new RegExp('sump\\s*oil\\s*press(?:ure)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p19', re: new RegExp('(?:compressor\\s*)?discharge\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p20', re: new RegExp('discharge\\s*super\\s*heat\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p21', re: new RegExp('(?:prv\\s*pos(?:ition)?|%\\s*full\\s*load\\s*amps|fla)\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p22', re: new RegExp('output\\s*voltage\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p23', re: new RegExp('(?:vsd\\s*)?output\\s*freq(?:uency)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p24', re: new RegExp('input\\s*power\\s*(?:kw)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p25', re: new RegExp('(?:output\\s*current\\s*\\(?a\\)?|phase\\s*a\\s*current)\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p26', re: new RegExp('(?:output\\s*current\\s*\\(?b\\)?|phase\\s*b\\s*current)\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p27', re: new RegExp('(?:output\\s*current\\s*\\(?c\\)?|phase\\s*c\\s*current)\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p28', re: new RegExp('base\\s*plate\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') },
      { k: 'p29', re: new RegExp('heat\\s*sink\\s*temp(?:erature)?\\s*[:=\\-]?\\s*' + numUnit, 'i') }
    ];
    patterns.forEach(function (pt) {
      const m = txt.match(pt.re);
      if (m && m[1]) out[pt.k] = m[1].trim();
    });
    // Coba deteksi tanggal & jam pada layar York OptiView (mis. "13 DEC 2026" atau "13/12/2026" & "14:14:00")
    const monMap = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', MEI: '05', JUN: '06', JUL: '07', AUG: '08', AGU: '08', SEP: '09', OCT: '10', OKT: '10', NOV: '11', DEC: '12', DES: '12' };
    const mNamed = txt.match(/\b(\d{1,2})\s+(JAN|FEB|MAR|APR|MAY|MEI|JUN|JUL|AUG|AGU|SEP|OCT|OKT|NOV|DEC|DES)[A-Z]*\s+(20\d{2})\b/i);
    if (mNamed) {
      out._dateIso = mNamed[3] + '-' + (monMap[mNamed[2].toUpperCase().slice(0, 3)] || '01') + '-' + pad2(Number(mNamed[1]));
    } else {
      const mSlash = txt.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
      if (mSlash) {
        const a = Number(mSlash[1]), b = Number(mSlash[2]), y = Number(mSlash[3]);
        const d = a > 12 ? a : (b > 12 ? b : a);
        const mo = a > 12 ? b : (b > 12 ? a : b);
        out._dateIso = y + '-' + pad2(mo) + '-' + pad2(d);
      }
    }
    const mTime = txt.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\b/i);
    if (mTime) {
      let hh = Number(mTime[1]);
      const mm = Number(mTime[2]);
      const ss = mTime[3] !== undefined ? Number(mTime[3]) : 0;
      const ap = (mTime[4] || '').toUpperCase();
      if (ap === 'PM' && hh < 12) hh += 12;
      if (ap === 'AM' && hh === 12) hh = 0;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        out._timeStr = pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
      }
    }
    return out;
  }

  function loadTesseractScript() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = function () { resolve(global.Tesseract); };
      s.onerror = function () { reject(new Error('Gagal memuat library OCR Tesseract.js dari CDN.')); };
      document.head.appendChild(s);
    });
  }

  // ==========================================================================
  // HOOK KE switchView & applyFilters DI index.html
  // ==========================================================================

  function hookHostApp() {
    // 1. Klik badge ADMIN ENGINEERING di pojok kanan atas untuk buka modal PIN Admin
    const chip = document.querySelector('.profile-chip');
    if (chip && !chip.dataset.adminBound) {
      chip.dataset.adminBound = '1';
      chip.addEventListener('click', function () { openAuthModal(); });
    }

    // 2. Hook switchView agar mendukung view 'ADMIN_CONTROL'
    if (typeof global.switchView === 'function' && !global.switchView.__adminWrapped) {
      const origSwitch = global.switchView;
      const wrappedSwitch = function (viewName, subTab) {
        if (viewName === 'ADMIN_CONTROL') {
          if (!ADMIN_STATE.unlocked) { openAuthModal(); return; }
          if (typeof STATE !== 'undefined') {
            STATE.activeView = 'ADMIN_CONTROL';
            STATE.activeSubTab = subTab || 'ALL';
          }
          if (typeof global.toggleSidebar === 'function') global.toggleSidebar(false);
          document.querySelectorAll('.nav-item').forEach(function (el) {
            el.classList.toggle('active', el.getAttribute('data-view') === 'ADMIN_CONTROL');
          });
          const vd = document.getElementById('viewDashboard');
          const vt = document.getElementById('viewTablePage');
          const fr = document.getElementById('followUpRadarCard');
          const va = document.getElementById('viewAdminControl');
          if (vd) vd.style.display = 'none';
          if (vt) vt.style.display = 'none';
          if (fr) fr.style.display = 'none';
          if (va) va.style.display = 'block';
          const ht = document.getElementById('headerTitle');
          const hs = document.getElementById('headerSubtitle');
          if (ht) ht.textContent = 'KONTROL ADMIN — ABSEN & JADWAL PM AC FCU';
          if (hs) hs.textContent = 'Area privat khusus Admin (tersembunyi pada link publik yang dibagikan)';
          refreshAdminViews();
          return;
        }
        const va = document.getElementById('viewAdminControl');
        if (va) va.style.display = 'none';
        origSwitch(viewName, subTab);
        if (ADMIN_STATE.unlocked && viewName === 'DASHBOARD') {
          renderAdminDashboardBanner();
        }
        syncLogChillerPanel();
      };
      wrappedSwitch.__adminWrapped = true;
      global.switchView = wrappedSwitch;
    }

    // 3. Hook applyFilters agar notifikasi Admin selalu ikut data live terbaru
    if (typeof global.applyFilters === 'function' && !global.applyFilters.__adminWrapped) {
      const origApply = global.applyFilters;
      const wrappedApply = function () {
        const res = origApply.apply(this, arguments);
        if (ADMIN_STATE.unlocked) refreshAdminViews();
        return res;
      };
      wrappedApply.__adminWrapped = true;
      global.applyFilters = wrappedApply;
    }

    // 4. Hook postAppsScriptDirect agar otomatis menyertakan adminPinHash saat Mode Admin aktif
    if (global.NipahDirectClient && typeof global.NipahDirectClient.postAppsScriptDirect === 'function' && !global.NipahDirectClient.postAppsScriptDirect.__adminWrapped) {
      const origPost = global.NipahDirectClient.postAppsScriptDirect;
      const wrappedPost = function (action, payload, overrideUrl) {
        const merged = Object.assign({}, payload || {});
        if (ADMIN_STATE.unlocked) merged.adminPinHash = ADMIN_PIN_HASH;
        return origPost.call(this, action, merged, overrideUrl);
      };
      wrappedPost.__adminWrapped = true;
      global.NipahDirectClient.postAppsScriptDirect = wrappedPost;
    }
  }

  // ==========================================================================
  // HANDLER UPLOAD & AKSI INTERAKTIF
  // ==========================================================================

  async function handleAbsenUpload(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    try {
      showAdminToast('Membaca file absen ' + file.name + '...');
      const ext = file.name.toLowerCase().split('.').pop();
      const parsed = (ext === 'pdf') ? await parseAbsenPdf(file) : await parseAbsenSpreadsheet(file);
      saveAbsenData(parsed);
      // Jika hari ini tidak di bulan file absen, arahkan tanggal cek ke tanggal 1 bulan file absen atau hari ini jika sama
      const todayIso = getTodayWitaIso();
      if (Number(todayIso.slice(5, 7)) === parsed.month && Number(todayIso.slice(0, 4)) === parsed.year) {
        ADMIN_STATE.selectedDateIso = todayIso;
      } else {
        ADMIN_STATE.selectedDateIso = parsed.year + '-' + pad2(parsed.month) + '-01';
      }
      refreshAdminViews();
      showAdminToast('Berhasil membaca ' + parsed.rows.length + ' karyawan dari ' + file.name + '!');
    } catch (err) {
      showAdminToast('Gagal membaca file absen: ' + (err && err.message ? err.message : err), true);
    } finally {
      inputEl.value = '';
    }
  }

  async function handleFcuUpload(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    try {
      showAdminToast('Membaca jadwal PM AC FCU ' + file.name + '...');
      const ext = file.name.toLowerCase().split('.').pop();
      const parsed = (ext === 'pdf') ? await parseFcuPdf(file) : await parseFcuSpreadsheet(file);
      saveFcuData(parsed);
      refreshAdminViews();
      showAdminToast('Berhasil membaca ' + parsed.rows.length + ' jadwal PM AC FCU dari ' + file.name + '!');
    } catch (err) {
      showAdminToast('Gagal membaca jadwal FCU: ' + (err && err.message ? err.message : err), true);
    } finally {
      inputEl.value = '';
    }
  }

  // ==========================================================================
  // PUBLIC API & INIT
  // ==========================================================================

  global.NipahAdmin = {
    isUnlocked: function () { return !!ADMIN_STATE.unlocked; },
    getDutyStaffNamesForShift: function (dateIso, shiftName) {
      const absen = ADMIN_STATE.absenData;
      if (!absen || !absen.rows || !dateIso || !shiftName) return [];
      const y = Number(String(dateIso).slice(0, 4));
      const m = Number(String(dateIso).slice(5, 7));
      const d = Number(String(dateIso).slice(8, 10));
      if (y !== Number(absen.year) || m !== Number(absen.month)) return [];
      const targetSh = String(shiftName).trim().toUpperCase();
      const out = [];
      absen.rows.forEach(function (st) {
        const jb = String(st.jobdesc || '').toUpperCase();
        if (ADMIN_STATE.excludeNonTech && (jb === 'SPV' || jb === 'PKL')) return;
        if ((st.shifts && st.shifts[String(d)]) === targetSh) out.push(st.name);
      });
      return out;
    },
    openAuthModal: openAuthModal,
    closeAuthModal: closeAuthModal,
    submitPin: submitPin,
    logoutAdmin: logoutAdmin,
    copyPublicLink: copyPublicLink,
    refresh: refreshAdminViews,
    setTab: function (tab) {
      ADMIN_STATE.activeTab = tab;
      renderAdminControlPage();
    },
    setComplainFilter: function (mode) {
      ADMIN_STATE.complainFilter = mode === 'ALL' ? 'ALL' : 'OPEN';
      renderAdminControlPage();
    },
    toggleFcuExempt: function (dateIso, staffName) {
      if (!dateIso || !staffName) return;
      const k = fcuExemptKey(dateIso, staffName);
      if (!ADMIN_STATE.fcuExemptMap) ADMIN_STATE.fcuExemptMap = {};
      if (ADMIN_STATE.fcuExemptMap[k]) {
        delete ADMIN_STATE.fcuExemptMap[k];
        saveFcuExemptMap();
        refreshAdminViews();
        showAdminToast(staffName + ' dikembalikan ke daftar tugas cuci FCU tanggal ' + isoToDmy(dateIso) + '.');
      } else {
        ADMIN_STATE.fcuExemptMap[k] = true;
        saveFcuExemptMap();
        refreshAdminViews();
        showAdminToast(staffName + ' disembunyikan dari daftar cuci FCU tanggal ' + isoToDmy(dateIso) + ' (sinkron ke Absen & Jadwal FCU).');
      }
    },
    restoreFcuExemptDate: function (dateIso) {
      if (!dateIso || !ADMIN_STATE.fcuExemptMap) return;
      const prefix = String(dateIso).trim() + '|';
      Object.keys(ADMIN_STATE.fcuExemptMap).forEach(function (k) {
        if (k.indexOf(prefix) === 0) delete ADMIN_STATE.fcuExemptMap[k];
      });
      saveFcuExemptMap();
      refreshAdminViews();
      showAdminToast('Semua staf tanggal ' + isoToDmy(dateIso) + ' dikembalikan ke daftar FCU.');
    },
    toggleFcuAcOnly: function () {
      ADMIN_STATE.fcuAcOnly = !ADMIN_STATE.fcuAcOnly;
      try { localStorage.setItem(KEY_FCU_AC_ONLY, ADMIN_STATE.fcuAcOnly ? '1' : '0'); } catch (e) {}
      refreshAdminViews();
      showAdminToast(ADMIN_STATE.fcuAcOnly
        ? 'Pengingat PM FCU sekarang hanya ditampilkan untuk Divisi AC.'
        : 'Pengingat PM FCU ditampilkan untuk seluruh tim shift (yang belum dikecualikan).');
    },
    toggleFcuTargetMode: function () {
      ADMIN_STATE.fcuTargetMode = (ADMIN_STATE.fcuTargetMode === 'PHASE') ? 'UNIT' : 'PHASE';
      try { localStorage.setItem(KEY_FCU_TARGET_MODE, ADMIN_STATE.fcuTargetMode); } catch (e) {}
      refreshAdminViews(true);
      showAdminToast(ADMIN_STATE.fcuTargetMode === 'PHASE'
        ? 'Target input PM FCU diubah ke JUMLAH PHASE (1/2/3 Phase = 1/2/3x input).'
        : 'Target input PM FCU diubah ke JUMLAH UNIT (1/2/3 Unit = 1/2/3x input).');
    },
    setFcuRowShift: function (rowKey, newShift) {
      if (!rowKey) return;
      if (!ADMIN_STATE.fcuOverrides) ADMIN_STATE.fcuOverrides = {};
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey] || {});
      const norm = String(newShift || '').trim().toUpperCase();
      if (!norm) {
        delete cur.shift;
        if (Object.keys(cur).length === 0) delete ADMIN_STATE.fcuOverrides[rowKey];
        else ADMIN_STATE.fcuOverrides[rowKey] = cur;
        saveFcuOverrides();
        refreshAdminViews(true);
        showAdminToast('Mode pembagian shift dikembalikan ke SPLIT (Shift 2 + Shift 3).');
        return;
      }
      cur.shift = norm;
      ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Shift jadwal FCU berhasil ditukar ke ' + cur.shift + ' (staf piket & WA otomatis menyesuaikan).');
    },
    redirectFcuRemaining: function (rowKey, tenantName, remainCnt, baseDateIso) {
      if (!rowKey) return;
      let defaultIso = getTodayWitaIso();
      if (baseDateIso && /^\d{4}-\d{2}-\d{2}$/.test(baseDateIso)) {
        const dt = new Date(Number(baseDateIso.slice(0, 4)), Number(baseDateIso.slice(5, 7)) - 1, Number(baseDateIso.slice(8, 10)) + 1);
        defaultIso = dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
      }
      const enteredDate = window.prompt(
        'Alihkan sisa ' + remainCnt + ' Unit FCU "' + (tenantName || '') + '" ke tanggal baru?\nMasukkan tanggal tujuan (DD/MM/YYYY, mis. ' + isoToDmy(defaultIso) + '):',
        isoToDmy(defaultIso)
      );
      if (enteredDate === null) return;
      const iso = parseDateCellToIso(enteredDate.trim());
      if (!iso) {
        showAdminToast('Format tanggal tidak valid. Gunakan DD/MM/YYYY.', true);
        return;
      }
      const enteredShift = window.prompt(
        'Pilih shift tujuan untuk sisa ' + remainCnt + ' Unit pada ' + isoToDmy(iso) + '\nKetik: 1 (SHIFT 1), 2 (SHIFT 2), atau 3 (SHIFT 3):',
        '3'
      );
      if (enteredShift === null) return;
      const sRaw = enteredShift.trim().toUpperCase();
      let targetSh = '';
      if (sRaw === '1' || sRaw === 'S1' || sRaw === 'SHIFT 1') targetSh = 'SHIFT 1';
      else if (sRaw === '2' || sRaw === 'S2' || sRaw === 'SHIFT 2') targetSh = 'SHIFT 2';
      else if (sRaw === '3' || sRaw === 'S3' || sRaw === 'SHIFT 3') targetSh = 'SHIFT 3';
      if (!targetSh) {
        showAdminToast('Shift tidak valid. Ketik 1, 2, atau 3.', true);
        return;
      }
      if (!ADMIN_STATE.fcuOverrides) ADMIN_STATE.fcuOverrides = {};
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey] || {});
      cur.redirDateIso = iso;
      cur.redirShift = targetSh;
      delete cur.notWashed;
      delete cur.notWashedNote;
      ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Sisa ' + remainCnt + ' Unit ' + (tenantName || '') + ' dialihkan ke ' + targetSh + ' (' + isoToDmy(iso) + '). Inputan AppSheet pada tanggal tersebut otomatis terdeteksi!');
    },
    clearFcuRedirect: function (rowKey) {
      if (!rowKey || !ADMIN_STATE.fcuOverrides || !ADMIN_STATE.fcuOverrides[rowKey]) return;
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey]);
      delete cur.redirDateIso;
      delete cur.redirShift;
      delete cur.redirNote;
      if (Object.keys(cur).length === 0) delete ADMIN_STATE.fcuOverrides[rowKey];
      else ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Pengalihan sisa unit dibatalkan.');
    },
    editFcuRowDate: function (rowKey, currentIso, tenantName) {
      if (!rowKey) return;
      const curDmy = isoToDmy(currentIso);
      const entered = window.prompt('Tukar tanggal pembersihan untuk ' + (tenantName || 'tenant ini') + '\nMasukkan tanggal baru (format DD/MM/YYYY, mis. 05/12/2026):', curDmy);
      if (entered === null) return;
      const trimmed = entered.trim();
      const iso = parseDateCellToIso(trimmed);
      if (!iso) {
        showAdminToast('Format tanggal tidak valid. Gunakan DD/MM/YYYY (mis. 05/12/2026).', true);
        return;
      }
      if (!ADMIN_STATE.fcuOverrides) ADMIN_STATE.fcuOverrides = {};
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey] || {});
      cur.dateIso = iso;
      ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Tanggal pembersihan ' + (tenantName || '') + ' dipindahkan ke ' + isoToDmy(iso) + '.');
    },
    markFcuRowDone: function (rowKey, tenantName, shiftName) {
      if (!rowKey) return;
      const note = window.prompt('Tandai PM AC FCU "' + (tenantName || '') + '" sebagai SELESAI?\nCatatan opsional (mis. Diselesaikan ' + (shiftName || 'Shift 2') + '):', 'Diselesaikan ' + (shiftName || 'tim shift'));
      if (note === null) return;
      if (!ADMIN_STATE.fcuOverrides) ADMIN_STATE.fcuOverrides = {};
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey] || {});
      cur.manualDone = true;
      cur.note = note.trim();
      delete cur.notWashed;
      delete cur.notWashedNote;
      ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Jadwal FCU ' + (tenantName || '') + ' berhasil ditandai SELESAI.');
    },
    markFcuRowNotWashed: function (rowKey, tenantName) {
      if (!rowKey) return;
      const reason = window.prompt('Tandai tenant "' + (tenantName || '') + '" sebagai TIDAK DICUCI?\n(Tetap muncul di daftar Belum PM, tetapi tidak lagi menagih/mengurangi kepatuhan absen karyawan)\n\nAlasan (opsional):', 'Tenant tutup / tidak diizinkan cuci');
      if (reason === null) return;
      if (!ADMIN_STATE.fcuOverrides) ADMIN_STATE.fcuOverrides = {};
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey] || {});
      cur.notWashed = true;
      cur.notWashedNote = reason.trim();
      delete cur.manualDone;
      delete cur.note;
      ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Tenant ' + (tenantName || '') + ' ditandai TIDAK DICUCI (tetap di Belum PM, absen staf bersih).');
    },
    unmarkFcuRowNotWashed: function (rowKey) {
      if (!rowKey || !ADMIN_STATE.fcuOverrides || !ADMIN_STATE.fcuOverrides[rowKey]) return;
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey]);
      delete cur.notWashed;
      delete cur.notWashedNote;
      if (Object.keys(cur).length === 0) delete ADMIN_STATE.fcuOverrides[rowKey];
      else ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Status Tidak Dicuci dibatalkan.');
    },
    unmarkFcuRowDone: function (rowKey) {
      if (!rowKey || !ADMIN_STATE.fcuOverrides || !ADMIN_STATE.fcuOverrides[rowKey]) return;
      const cur = Object.assign({}, ADMIN_STATE.fcuOverrides[rowKey]);
      delete cur.manualDone;
      delete cur.note;
      if (Object.keys(cur).length === 0) delete ADMIN_STATE.fcuOverrides[rowKey];
      else ADMIN_STATE.fcuOverrides[rowKey] = cur;
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Tanda selesai manual dibatalkan.');
    },
    resetAllFcuOverrides: function () {
      if (!confirm('Reset semua perubahan tukar shift, tukar tanggal, dan selesai manual ke jadwal PDF asli?')) return;
      ADMIN_STATE.fcuOverrides = {};
      saveFcuOverrides();
      refreshAdminViews(true);
      showAdminToast('Semua perubahan jadwal FCU dikembalikan ke jadwal PDF asli.');
    },
    resetAllFcuExempt: function () {
      ADMIN_STATE.fcuExemptMap = {};
      saveFcuExemptMap();
      refreshAdminViews();
      showAdminToast('Semua pengecualian Tidak Cuci FCU telah direset.');
    },
    setAbsenDate: function (iso) {
      if (iso) ADMIN_STATE.selectedDateIso = iso;
      refreshAdminViews();
    },
    updateStaffShift: function (staffName, newShift) {
      const absen = ADMIN_STATE.absenData;
      if (!absen || !absen.rows) return;
      const selIso = ADMIN_STATE.selectedDateIso || getTodayWitaIso();
      const day = String(Number(selIso.slice(8, 10)));
      const row = absen.rows.find(function (r) { return normName(r.name) === normName(staffName); });
      if (!row) return;
      const oldShift = row.shifts[day] || 'OFF';
      row.shifts[day] = newShift;
      saveAbsenData(absen);
      refreshAdminViews();
      showAdminToast('Shift ' + row.name + ' (' + isoToDmy(selIso) + ') diubah: ' + oldShift + ' → ' + newShift + ' (sinkron ke Absen & Jadwal FCU).');
    },
    swapStaffShift: function () {
      const absen = ADMIN_STATE.absenData;
      if (!absen || !absen.rows) return;
      const selA = document.getElementById('admSwapA');
      const selB = document.getElementById('admSwapB');
      if (!selA || !selB) return;
      const nameA = selA.value, nameB = selB.value;
      if (!nameA || !nameB || nameA === nameB) {
        showAdminToast('Pilih 2 karyawan yang berbeda untuk tukar shift.', true);
        return;
      }
      const selIso = ADMIN_STATE.selectedDateIso || getTodayWitaIso();
      const day = String(Number(selIso.slice(8, 10)));
      const rowA = absen.rows.find(function (r) { return normName(r.name) === normName(nameA); });
      const rowB = absen.rows.find(function (r) { return normName(r.name) === normName(nameB); });
      if (!rowA || !rowB) return;
      const shA = rowA.shifts[day] || 'OFF';
      const shB = rowB.shifts[day] || 'OFF';
      rowA.shifts[day] = shB;
      rowB.shifts[day] = shA;
      saveAbsenData(absen);
      refreshAdminViews();
      showAdminToast('Tukar shift ' + isoToDmy(selIso) + ' berhasil: ' + rowA.name + ' (' + shB + ') ↔ ' + rowB.name + ' (' + shA + ')!');
    },
    jumpToEditShift: function (dateIso) {
      if (dateIso) ADMIN_STATE.selectedDateIso = dateIso;
      ADMIN_STATE.activeTab = 'ABSEN';
      refreshAdminViews();
      showAdminToast('Menampilkan jadwal absen tanggal ' + isoToDmy(dateIso) + ' — silakan ubah/tukar shift langsung di kolom Jadwal Shift.');
    },
    setAbsenMonthYear: function (m, y) {
      if (!ADMIN_STATE.absenData) return;
      ADMIN_STATE.absenData.month = m;
      ADMIN_STATE.absenData.year = y;
      saveAbsenData(ADMIN_STATE.absenData);
      refreshAdminViews();
    },
    toggleExcludeNonTech: function (checked) {
      ADMIN_STATE.excludeNonTech = Boolean(checked);
      try { localStorage.setItem(KEY_EXCLUDE_NON_TECH, checked ? '1' : '0'); } catch (e) {}
      refreshAdminViews();
    },
    setFcuFilter: function (f) {
      ADMIN_STATE.fcuFilter = f;
      renderAdminControlPage();
    },
    handleAbsenUpload: handleAbsenUpload,
    handleFcuUpload: handleFcuUpload,
    clearAbsen: function () {
      if (!confirm('Hapus data absen yang tersimpan di browser Admin?')) return;
      saveAbsenData(null);
      ADMIN_STATE.lastAbsenSummary = null;
      refreshAdminViews();
      showAdminToast('Data absen dihapus.');
    },
    clearFcu: function () {
      if (!confirm('Hapus data jadwal PM AC FCU yang tersimpan di browser Admin?')) return;
      saveFcuData(null);
      ADMIN_STATE.lastFcuSummary = null;
      refreshAdminViews();
      showAdminToast('Data jadwal PM AC FCU dihapus.');
    },
    sendAbsenWaAll: function () {
      const txt = buildAbsenWaText(null);
      if (txt) openWhatsAppText(txt);
    },
    copyAbsenWaAll: function () {
      const txt = buildAbsenWaText(null);
      if (txt) copyPlainText(txt, 'Daftar pengingat Absen/AppSheet WA berhasil disalin!');
    },
    sendAbsenWaSingle: function (rowIdx) {
      const sum = ADMIN_STATE.lastAbsenSummary;
      if (!sum || !sum.dailyRows[rowIdx]) return;
      openWhatsAppText(buildAbsenWaText(sum.dailyRows[rowIdx]));
    },
    sendFcuWaAll: function () {
      const txt = buildFcuWaText(null);
      if (txt) openWhatsAppText(txt);
    },
    copyFcuWaAll: function () {
      const txt = buildFcuWaText(null);
      if (txt) copyPlainText(txt, 'Daftar pengingat PM AC FCU WA berhasil disalin!');
    },
    sendFcuWaSingle: function (schedNo) {
      const sum = ADMIN_STATE.lastFcuSummary;
      if (!sum) return;
      const row = sum.rows.find(function (r) { return r.no === schedNo; });
      if (row) openWhatsAppText(buildFcuWaText(row));
    },
    sendMonthlyStaffWa: function (mIdx) {
      const sum = ADMIN_STATE.lastAbsenSummary;
      if (!sum || !sum.monthlySummary[mIdx]) return;
      openWhatsAppText(buildMonthlyStaffWaText(sum.monthlySummary[mIdx]));
    },
    pickUtilityMall: function (idVal) {
      const raw = getLiveRaw();
      const umList = (raw && raw.specialized && raw.specialized.utilityMall) || (raw && raw.utilityMallRows) || [];
      const row = idVal ? umList.find(function (r) { return r.id === idVal; }) : null;
      const setV = function (id, v) { const el = document.getElementById(id); if (el) el.value = v || ''; };
      setV('admUmDate', row && row.dateIso ? row.dateIso : getTodayWitaIso());
      setV('admUmId', row ? row.id : '');
      setV('admUmOp', row ? (row.staffDisplay || '') : '');
      setV('admUmShift', row && row.shift ? row.shift : 'SHIFT 1');
      setV('admUmPdam', row ? row.pdam : '');
      setV('admUmPlnBp', row ? row.plnBp : '');
      setV('admUmPlnLbp', row ? row.plnLbp : '');
      setV('admUmPlnTot', row ? row.plnTotal : '');
      setV('admUmPlnKvar', row ? row.plnKvar : '');
      setV('admUmGwt', row ? row.gwt : '');
      setV('admUmRecycle', row ? row.recycle : '');
      setV('admUmGas1Seb', row ? row.gas1Seb : '');
      setV('admUmGas1Ses', row ? row.gas1Ses : '');
      setV('admUmGas2Seb', row ? row.gas2Seb : '');
      setV('admUmGas2Ses', row ? row.gas2Ses : '');
      const picker = document.getElementById('admUmPicker');
      if (picker && !idVal) picker.value = '';
    },
    submitUtilityMall: async function () {
      const btn = document.getElementById('btnAdmSaveUm');
      const getV = function (id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
      const dateIsoVal = getV('admUmDate');
      if (!dateIsoVal) { showAdminToast('Tanggal wajib dipilih!', true); return; }
      const payload = {
        dateIso: dateIsoVal,
        id: getV('admUmId'),
        operator: getV('admUmOp'),
        shift: getV('admUmShift') || 'SHIFT 1',
        pdam: getV('admUmPdam'),
        plnBp: getV('admUmPlnBp'),
        plnLbp: getV('admUmPlnLbp'),
        plnTotal: getV('admUmPlnTot'),
        plnKvar: getV('admUmPlnKvar'),
        gwt: getV('admUmGwt'),
        recycle: getV('admUmRecycle'),
        gas1Seb: getV('admUmGas1Seb'),
        gas1Ses: getV('admUmGas1Ses'),
        gas2Seb: getV('admUmGas2Seb'),
        gas2Ses: getV('admUmGas2Ses')
      };
      if (!payload.operator) { showAdminToast('Nama Operator wajib diisi!', true); return; }
      if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
      try {
        const res = await global.NipahDirectClient.postAppsScriptDirect('saveUtilityMall', payload);
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan ke Spreadsheet.');
        showAdminToast(res.message || 'Data UTILITY MALL berhasil disimpan!');
        if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
        refreshAdminViews(true);
      } catch (err) {
        showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan UTILITY MALL ke Spreadsheet'; }
      }
    },
    pickInspeksi: function (idVal) {
      const raw = getLiveRaw();
      const row = idVal ? ((raw && raw.inspections) || []).find(function (r) { return r.id === idVal; }) : null;
      const setV = function (id, v) { const el = document.getElementById(id); if (el) el.value = v || ''; };
      setV('admInspDate', row && row.dateIso ? row.dateIso : getTodayWitaIso());
      setV('admInspId', row ? row.id : '');
      setV('admInspStaff', row ? (row.staffDisplay || (row.staffList || []).join(' , ')) : '');
      setV('admInspShift', row && row.shift ? row.shift : 'SHIFT 1');
      setV('admInspAkt', row && row.activity ? row.activity : 'DAILY CHECK');
      setV('admInspJenis', row && row.fungsi ? row.fungsi : 'AC');
      setV('admInspUnit', row ? row.unit : '');
      setV('admInspLok', row ? row.lokasi : '');
      setV('admInspJam', row ? row.time : '');
      setV('admInspCat', row ? row.catatan : '');
      const picker = document.getElementById('admInspPicker');
      if (picker && !idVal) picker.value = '';
    },
    submitInspeksi: async function () {
      const btn = document.getElementById('btnAdmSaveInsp');
      const getV = function (id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
      const payload = {
        dateIso: getV('admInspDate') || getTodayWitaIso(),
        id: getV('admInspId'),
        staff: getV('admInspStaff'),
        shift: getV('admInspShift') || 'SHIFT 1',
        aktivitas: getV('admInspAkt') || 'DAILY CHECK',
        jenisAktivitas: getV('admInspJenis') || 'AC',
        unit: getV('admInspUnit'),
        lokasi: getV('admInspLok'),
        jamMulai: getV('admInspJam'),
        catatan: getV('admInspCat')
      };
      if (!payload.staff) { showAdminToast('Nama Staf wajib diisi!', true); return; }
      if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
      try {
        const res = await global.NipahDirectClient.postAppsScriptDirect('saveInspeksi', payload);
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan ke Spreadsheet.');
        showAdminToast(res.message || 'Data INSPEKSI berhasil disimpan!');
        if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
      } catch (err) {
        showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan INSPEKSI ke Spreadsheet'; }
      }
    },
    quickDoneComplain: async function (compId, tindakanInputId) {
      const el = document.getElementById(tindakanInputId);
      const tindakan = el ? el.value.trim() : '';
      if (!confirm('Tandai Complain ' + compId + ' sebagai DONE di Spreadsheet?')) return;
      try {
        showAdminToast('Memperbarui ' + compId + ' ke DONE...');
        const res = await global.NipahDirectClient.postAppsScriptDirect('updateComplain', {
          id: compId,
          status: 'DONE',
          tindakan: tindakan || 'Selesai ditindaklanjuti (Admin Web)'
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal memperbarui status Complain.');
        showAdminToast(res.message || ('Complain ' + compId + ' berhasil ditandai DONE!'));
        if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
      } catch (err) {
        showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
      }
    },
    quickDoneComplainPrompt: async function (compId) {
      if (!compId) return;
      const tindakan = window.prompt(
        'Tandai Complain "' + compId + '" sebagai DONE di Spreadsheet?\nMasukkan Tindakan Penyelesaian (opsional):',
        'Selesai ditindaklanjuti'
      );
      if (tindakan === null) return;
      try {
        showAdminToast('Memperbarui ' + compId + ' ke DONE...');
        const res = await global.NipahDirectClient.postAppsScriptDirect('updateComplain', {
          id: compId,
          status: 'DONE',
          tindakan: tindakan.trim() || 'Selesai ditindaklanjuti (Admin Web)'
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal memperbarui status Complain.');
        showAdminToast(res.message || ('Complain ' + compId + ' berhasil ditandai DONE!'));
        if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
        if (typeof global.renderTableView === 'function') global.renderTableView();
        refreshAdminViews(true);
      } catch (err) {
        showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
      }
    },
    selectChillerNo: function (chName) {
      CHILLER_FORM_STATE.chillerNo = chName || 'CHILLER 1';
      const wrap = document.getElementById('lcChillerBtns');
      if (wrap) {
        wrap.querySelectorAll('button[data-ch]').forEach(function (btn) {
          const act = btn.getAttribute('data-ch') === CHILLER_FORM_STATE.chillerNo;
          btn.style.borderColor = act ? '#2563EB' : '#CBD5E1';
          btn.style.background = act ? '#2563EB' : '#fff';
          btn.style.color = act ? '#fff' : '#334155';
        });
      }
    },
    handleChillerPhotos: async function (inputEl) {
      const files = Array.from((inputEl && inputEl.files) || []);
      if (!files.length) return;
      const statusEl = document.getElementById('lcScanStatus');
      if (statusEl) statusEl.textContent = 'Memproses ' + files.length + ' foto...';
      try {
        for (let i = 0; i < files.length; i++) {
          if (CHILLER_FORM_STATE.photos.length >= 10) {
            showAdminToast('Maksimal 10 foto sekaligus per logsheet.', true);
            break;
          }
          const comp = await compressImageFileToJpeg(files[i], 1200, 0.80);
          CHILLER_FORM_STATE.photos.push(comp);
        }
        renderChillerPhotoThumbs();
        if (statusEl) statusEl.textContent = CHILLER_FORM_STATE.photos.length + ' foto siap dibaca — klik "✨ Baca Foto Otomatis (AI Vision)"';
      } catch (err) {
        showAdminToast('Gagal memproses foto: ' + (err && err.message ? err.message : err), true);
        if (statusEl) statusEl.textContent = '';
      } finally {
        if (inputEl) inputEl.value = '';
      }
    },
    removeChillerPhoto: function (idx) {
      CHILLER_FORM_STATE.photos.splice(idx, 1);
      renderChillerPhotoThumbs();
      const statusEl = document.getElementById('lcScanStatus');
      if (statusEl) statusEl.textContent = CHILLER_FORM_STATE.photos.length ? (CHILLER_FORM_STATE.photos.length + ' foto siap dibaca') : '';
    },
    configureGeminiApiKey: async function () {
      const key = window.prompt(
        'Masukkan Gemini API Key gratis dari Google AI Studio (https://aistudio.google.com/apikey).\n' +
        'Key disimpan aman di Script Properties Apps Script (TIDAK terlihat di kode web / GitHub).\n\n' +
        'Tempel API Key (kosongkan untuk menghapus):',
        ''
      );
      if (key === null) return;
      try {
        const res = await global.NipahDirectClient.postAppsScriptDirect('saveGeminiKey', { apiKey: key.trim() });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan API Key.');
        CHILLER_FORM_STATE.geminiConfigured = Boolean(res.configured);
        updateGeminiStatusBadge();
        showAdminToast(res.message || 'API Key AI berhasil diperbarui!');
      } catch (err) {
        showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
      }
    },
    scanChillerPhotosAi: async function () {
      if (!CHILLER_FORM_STATE.photos.length) {
        showAdminToast('Pilih minimal 1 foto panel Chiller terlebih dahulu!', true);
        return;
      }
      const btn = document.getElementById('btnLcScanAi');
      const statusEl = document.getElementById('lcScanStatus');
      if (btn) { btn.disabled = true; btn.textContent = '⏳ AI Membaca Foto...'; }
      if (statusEl) statusEl.textContent = 'Mengirim ' + CHILLER_FORM_STATE.photos.length + ' foto ke Gemini Vision AI...';
      try {
        const payloadImgs = CHILLER_FORM_STATE.photos.map(function (p) {
          return { mimeType: p.mimeType, dataBase64: p.dataBase64 };
        });
        const res = await global.NipahDirectClient.postAppsScriptDirect('parseChillerPhoto', { images: payloadImgs });
        if (!res || !res.ok) {
          if (res && res.needKey) {
            CHILLER_FORM_STATE.geminiConfigured = false;
            updateGeminiStatusBadge();
            if (statusEl) statusEl.textContent = '⚠️ API Key AI belum diatur — klik "🔑 Atur API Key AI (Gratis)" atau coba "🔍 OCR Lokal"';
            showAdminToast(res.error, true);
            return;
          }
          throw new Error((res && res.error) || 'Gagal membaca foto.');
        }
        CHILLER_FORM_STATE.geminiConfigured = true;
        updateGeminiStatusBadge();
        const cnt = applyParsedChillerValues(res.values || {}, 'AI Vision');
        const dtInfo = applyDetectedDateTimeFromPhoto(res.detectedDate || '', res.detectedTime || '', 'AI Vision');
        const dtTxt = dtInfo.length ? (' • ' + dtInfo.join(', ')) : '';
        const noteTxt = res.notes ? (' — ' + res.notes) : '';
        if (statusEl) statusEl.innerHTML = '<span style="color:#15803D;">✅ Terbaca ' + cnt + '/31 parameter' + escHtml(dtTxt) + ' (' + escHtml(res.modelUsed || 'Gemini') + ')' + escHtml(noteTxt) + '</span>';
        showAdminToast('AI Vision berhasil membaca ' + cnt + ' parameter' + dtTxt + ' dari ' + CHILLER_FORM_STATE.photos.length + ' foto! Silakan cek lalu klik Simpan.');
      } catch (err) {
        if (statusEl) statusEl.innerHTML = '<span style="color:#DC2626;">❌ ' + escHtml(err && err.message ? err.message : String(err)) + '</span>';
        showAdminToast('Error AI Vision: ' + (err && err.message ? err.message : err), true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '✨ Baca Foto Otomatis (AI Vision)'; }
      }
    },
    scanChillerPhotosLocalOcr: async function () {
      if (!CHILLER_FORM_STATE.photos.length) {
        showAdminToast('Pilih minimal 1 foto panel Chiller terlebih dahulu!', true);
        return;
      }
      const btn = document.getElementById('btnLcScanOcr');
      const statusEl = document.getElementById('lcScanStatus');
      if (btn) { btn.disabled = true; btn.textContent = '⏳ OCR Lokal...'; }
      if (statusEl) statusEl.textContent = 'Memuat mesin OCR lokal & membaca ' + CHILLER_FORM_STATE.photos.length + ' foto...';
      try {
        const Tess = await loadTesseractScript();
        let allText = '';
        for (let i = 0; i < CHILLER_FORM_STATE.photos.length; i++) {
          if (statusEl) statusEl.textContent = 'Membaca foto ' + (i + 1) + '/' + CHILLER_FORM_STATE.photos.length + ' (OCR lokal)...';
          const r = await Tess.recognize(CHILLER_FORM_STATE.photos[i].dataUrl, 'eng');
          if (r && r.data && r.data.text) allText += '\n' + r.data.text;
        }
        const parsed = parseYorkOcrTextFallback(allText);
        const cnt = applyParsedChillerValues(parsed, 'OCR Lokal');
        const dtInfo = applyDetectedDateTimeFromPhoto(parsed._dateIso || '', parsed._timeStr || '', 'OCR Lokal');
        const dtTxt = dtInfo.length ? (' • ' + dtInfo.join(', ')) : '';
        if (statusEl) statusEl.innerHTML = '<span style="color:#1D4ED8;">🔍 OCR Lokal menangkap ' + cnt + '/31 parameter' + escHtml(dtTxt) + '. (Untuk akurasi layar gelap/tulisan tangan 99%, gunakan AI Vision)</span>';
        showAdminToast('OCR Lokal selesai (' + cnt + ' parameter terbaca' + dtTxt + '). Silakan lengkapi/cek lalu Simpan.');
      } catch (err) {
        if (statusEl) statusEl.innerHTML = '<span style="color:#DC2626;">❌ OCR Lokal gagal: ' + escHtml(err && err.message ? err.message : String(err)) + '</span>';
        showAdminToast('Error OCR Lokal: ' + (err && err.message ? err.message : err), true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🔍 OCR Lokal'; }
      }
    },
    resetLogChillerForm: function (keepHeader) {
      CHILLER_FORM_STATE.photos = [];
      renderChillerPhotoThumbs();
      const statusEl = document.getElementById('lcScanStatus');
      if (statusEl) statusEl.textContent = '';
      if (!keepHeader) {
        const op = document.getElementById('lcOpInput');
        if (op) op.value = '';
        const dt = document.getElementById('lcDateInput');
        if (dt) { dt.value = getTodayWitaIso(); dt.style.background = '#fff'; dt.style.borderColor = '#CBD5E1'; }
      }
      const jm = document.getElementById('lcJamInput');
      if (jm) { jm.value = getNowWitaTimeStr(); jm.style.background = '#fff'; jm.style.borderColor = '#CBD5E1'; }
      for (let i = 1; i <= 31; i++) {
        const el = document.getElementById('lc_p' + i);
        if (el) {
          el.value = '';
          el.style.background = '#fff';
          el.style.borderColor = '#CBD5E1';
          el.title = '';
        }
      }
      updateChillerFillCount();
    },
    submitLogChiller: async function () {
      const opEl = document.getElementById('lcOpInput');
      const dtEl = document.getElementById('lcDateInput');
      const jmEl = document.getElementById('lcJamInput');
      const btn = document.getElementById('btnLcSave');
      const pic = opEl ? opEl.value.trim() : '';
      const dateIso = dtEl ? dtEl.value.trim() : '';
      const jam = jmEl ? jmEl.value.trim() : '';
      if (!pic) { showAdminToast('Nama Operator (PIC) wajib diisi!', true); if (opEl) opEl.focus(); return; }
      if (!dateIso) { showAdminToast('Tanggal wajib dipilih!', true); if (dtEl) dtEl.focus(); return; }

      const values = {};
      let filled = 0;
      for (let i = 1; i <= 31; i++) {
        const k = 'p' + i;
        const el = document.getElementById('lc_' + k);
        const v = el ? el.value.trim() : '';
        values[k] = v;
        if (v) filled++;
      }
      if (filled === 0 && !confirm('Semua 31 parameter Chiller masih kosong. Tetap simpan baris kosong?')) return;

      if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan ke Spreadsheet...'; }
      try {
        const res = await global.NipahDirectClient.postAppsScriptDirect('saveLogChiller', {
          dateIso: dateIso,
          jam: jam || getNowWitaTimeStr(),
          chiller: CHILLER_FORM_STATE.chillerNo,
          pic: pic,
          values: values
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan Logsheet Chiller.');
        showAdminToast(res.message || 'Logsheet Chiller berhasil disimpan ke Spreadsheet & AppSheet!');
        global.NipahAdmin.resetLogChillerForm(true);
        if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
        if (typeof global.renderTableView === 'function') global.renderTableView();
      } catch (err) {
        showAdminToast('Error simpan Logsheet Chiller: ' + (err && err.message ? err.message : err), true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Logsheet ke Spreadsheet & AppSheet CHILLER'; }
      }
    },
    openStaffEditorModal: function (recordId) {
      if (!ADMIN_STATE.unlocked) { openAuthModal(); return; }
      const raw = getLiveRaw() || {};
      const idUp = String(recordId || '').trim().toUpperCase();
      if (!idUp) return;

      // Cari metadata baris dari inspections, complains, specialized, atau logChiller
      let rec = (raw.inspections || []).find(function (x) { return String(x.id || '').toUpperCase() === idUp; }) ||
        (raw.complains || []).find(function (x) { return String(x.id || '').toUpperCase() === idUp; });
      let currentStaffList = rec ? (rec.staffList || []).slice() : [];
      let metaText = rec
        ? ((rec.dateDisplay || '-') + ' • ' + (rec.activity || 'COMPLAIN') + ' (' + (rec.fungsi || '-') + ')' + (rec.unit || rec.lokasi ? (' • ' + (rec.unit || rec.lokasi)) : ''))
        : '';

      if (!rec && raw.specialized) {
        ['gas', 'hydrant', 'utilityMall', 'utilityChiller', 'putr'].some(function (k) {
          const hit = (raw.specialized[k] || []).find(function (x) { return String(x.id || '').toUpperCase() === idUp; });
          if (hit) {
            rec = hit;
            currentStaffList = (hit.staffList || []).slice();
            metaText = (hit.dateDisplay || '-') + ' • ' + (hit.fungsi || k.toUpperCase());
            return true;
          }
          return false;
        });
      }
      if (!rec && raw.logChiller && raw.logChiller.rows) {
        const cPic = (raw.logChiller.headers || []).findIndex(function (h) { return String(h || '').trim().toUpperCase() === 'PIC'; });
        const hit = raw.logChiller.rows.find(function (x) { return String(x.id || '').toUpperCase() === idUp; });
        if (hit) {
          rec = hit;
          const picTxt = cPic !== -1 && hit.cells ? String(hit.cells[cPic] || '') : '';
          currentStaffList = picTxt.split(/[,;\n]+/).map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
          metaText = (hit.dateDisplay || '-') + ' • LOG CHILLER (' + ((hit.cells && hit.cells[2]) || '-') + ')';
        }
      }

      const staffSet = new Set([
        'A MUH AMINUL ASKAR', 'ABDUL KADIR', 'ABDUL RIDWAN SAUD', 'ACHMAD FADHLY',
        'ALDY', 'ANDI ASDAR', 'ASRIADI', 'DAYUNG KUMORO', 'FEBRIYANTO',
        'FIRMANSYAH', 'HAERIL', 'HASAN BASRI', 'M ALIF SAPUTRA', 'NASRULLAH',
        'RIZAL KAWASAN', 'RYAN ARDIANSYAH', 'SULFIKAR'
      ]);
      currentStaffList.forEach(function (s) { if (s) staffSet.add(String(s).trim().toUpperCase()); });
      const allStaff = Array.from(staffSet).sort();

      let modal = document.getElementById('adminStaffEditorModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'adminStaffEditorModal';
        modal.className = 'admin-modal-bg';
        modal.addEventListener('click', function (ev) { if (ev.target === modal) modal.classList.remove('open'); });
        document.body.appendChild(modal);
      }

      const selectedSet = new Set(currentStaffList.map(function (s) { return String(s).trim().toUpperCase(); }).filter(Boolean));

      function renderChipsInModal() {
        const box = document.getElementById('admStaffChipsBox');
        const inp = document.getElementById('admStaffValInput');
        if (inp) inp.value = Array.from(selectedSet).join(' , ');
        if (!box) return;
        box.innerHTML = allStaff.map(function (nm) {
          const on = selectedSet.has(nm);
          const safeNm = escHtml(nm).replace(/'/g, '&#39;');
          return '<button type="button" data-nm="' + safeNm + '" style="padding:6px 11px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;border:1.5px solid ' +
            (on ? '#2563EB' : '#CBD5E1') + ';background:' + (on ? '#2563EB' : '#F8FAFC') + ';color:' + (on ? '#fff' : '#334155') + ';transition:.12s;">' +
            (on ? '✓ ' : '+ ') + escHtml(nm) + '</button>';
        }).join('');
        box.querySelectorAll('button[data-nm]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const nm = btn.getAttribute('data-nm');
            if (selectedSet.has(nm)) selectedSet.delete(nm);
            else selectedSet.add(nm);
            renderChipsInModal();
          });
        });
      }

      modal.innerHTML =
        '<div class="admin-modal-box" style="width:540px;max-width:96vw;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
            '<div style="font-size:15.5px;font-weight:800;color:#0F172A;">👥 Tambah / Ubah Nama Staf — <span style="font-family:JetBrains Mono,monospace;color:#2563EB;">' + escHtml(idUp) + '</span></div>' +
            '<button type="button" onclick="document.getElementById(\'adminStaffEditorModal\').classList.remove(\'open\')" style="border:none;background:transparent;font-size:20px;cursor:pointer;color:#64748B;">×</button>' +
          '</div>' +
          (metaText ? '<div style="font-size:12px;color:#475569;background:#F1F5F9;padding:8px 10px;border-radius:8px;margin-bottom:12px;">' + escHtml(metaText) + '</div>' : '') +
          '<div style="font-size:11.5px;font-weight:700;color:#334155;margin-bottom:6px;">Klik nama staf di bawah untuk menambah atau menghapus:</div>' +
          '<div id="admStaffChipsBox" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;max-height:210px;overflow-y:auto;padding:4px 0;"></div>' +
          '<div style="margin-bottom:12px;">' +
            '<label style="display:block;font-size:11px;font-weight:700;color:#64748B;margin-bottom:4px;">DAFTAR STAF TERPILIH (BISA JUGA KETIK NAMA BARU DIPISAH KOMA):</label>' +
            '<input id="admStaffValInput" type="text" style="width:100%;padding:8px 10px;border:1.5px solid #93C5FD;border-radius:9px;font-size:12.5px;font-weight:600;" />' +
          '</div>' +
          '<div style="font-size:11.5px;color:#64748B;margin-bottom:14px;">Perubahan langsung tersimpan ke <strong>INSPEKSI</strong> dan otomatis tersinkron ke <strong>COMPLAIN_TEMUAN</strong>, <strong>REKAP SEMUA</strong>, dan semua sheet terkait!</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" class="btn-outline" style="padding:8px 14px;font-size:12.5px;" onclick="document.getElementById(\'adminStaffEditorModal\').classList.remove(\'open\')">Batal</button>' +
            '<button id="btnAdmSaveStaffQuick" type="button" class="btn-primary" style="padding:8px 16px;font-size:12.5px;background:#16A34A;border-color:#16A34A;">💾 Simpan ke Spreadsheet</button>' +
          '</div>' +
        '</div>';

      modal.classList.add('open');
      renderChipsInModal();

      const saveBtn = document.getElementById('btnAdmSaveStaffQuick');
      if (saveBtn) {
        saveBtn.addEventListener('click', async function () {
          const valInp = document.getElementById('admStaffValInput');
          const staffStr = valInp ? valInp.value.trim() : '';
          if (!staffStr) { showAdminToast('Pilih minimal 1 nama staf!', true); return; }
          saveBtn.disabled = true;
          saveBtn.textContent = '⏳ Menyimpan...';
          try {
            const res = await global.NipahDirectClient.postAppsScriptDirect('updateStaffById', {
              id: idUp,
              staff: staffStr
            });
            if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menyimpan nama staf.');
            modal.classList.remove('open');
            showAdminToast(res.message || ('Nama staf ' + idUp + ' berhasil disimpan!'));
            if (typeof global.fetchLiveData === 'function') await global.fetchLiveData(true);
            if (typeof global.renderTableView === 'function') global.renderTableView();
            refreshAdminViews(true);
          } catch (err) {
            showAdminToast('Error: ' + (err && err.message ? err.message : err), true);
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Simpan ke Spreadsheet';
          }
        });
      }
    }
  };

  function boot() {
    loadStoredState();
    hookHostApp();
    if (ADMIN_STATE.unlocked) {
      mountAdminUI();
      refreshAdminViews();
    } else {
      updateHeaderBadgeState();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 50); });
  } else {
    setTimeout(boot, 50);
  }
})(window);
