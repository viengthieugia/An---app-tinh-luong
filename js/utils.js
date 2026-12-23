(function (root) {
  'use strict';

  const App = (root.App = root.App || {});

  function genId(prefix) {
    const p = prefix ? prefix + '_' : 'id_';
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return p + crypto.randomUUID().slice(0, 12);
    }
    return p + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Parse an integer PLN amount from string or number.
   * Strips dots, commas, spaces, and currency text.
   */
  function parsePLN(input, allowNegative) {
    if (typeof input === 'number') {
      if (!Number.isFinite(input)) return NaN;
      const n = Math.trunc(input);
      return !allowNegative && n < 0 ? NaN : n;
    }
    if (input === null || input === undefined) return NaN;
    const raw = String(input).trim();
    if (!raw) return NaN;
    const isNeg = raw.startsWith('-');
    const digitsOnly = raw.replace(/[^\d]/g, '');
    if (!digitsOnly) return NaN;
    const n = parseInt(digitsOnly, 10);
    if (!Number.isFinite(n)) return NaN;
    const val = isNeg ? -n : n;
    if (!allowNegative && val < 0) return NaN;
    return val;
  }

  /**
   * Format integer PLN with dot thousand separators: e.g. 6000 -> "6.000" or "6.000 PLN"
   */
  function formatPLN(amount) {
    const n = Math.trunc(Number(amount) || 0);
    const sign = n < 0 ? '-' : '';
    const absStr = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return sign + absStr;
  }

  function formatSignedPLN(amount) {
    const n = Math.trunc(Number(amount) || 0);
    const prefix = n > 0 ? '+' : '';
    return prefix + formatPLN(n);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseISODate(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const da = parseInt(m[3], 10);
    const dt = new Date(y, mo, da);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== da) return null;
    return dt;
  }

  function toISODate(dt) {
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  }

  function addDaysISO(iso, days) {
    const dt = parseISODate(iso);
    if (!dt) return todayISO();
    dt.setDate(dt.getDate() + days);
    return toISODate(dt);
  }

  function addMonthsISO(iso, months) {
    const dt = parseISODate(iso);
    if (!dt) return todayISO();
    const targetDay = dt.getDate();
    dt.setDate(1);
    dt.setMonth(dt.getMonth() + months);
    const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    dt.setDate(Math.min(targetDay, maxDay));
    return toISODate(dt);
  }

  function getMondayISO(dateISO) {
    const dt = parseISODate(dateISO) || parseISODate(todayISO());
    const day = dt.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return toISODate(dt);
  }

  function getSundayISO(mondayISO, weeksCount) {
    const weeks = Math.max(1, Math.trunc(Number(weeksCount) || 1));
    const mon = getMondayISO(mondayISO);
    return addDaysISO(mon, weeks * 7 - 1);
  }

  function inferPayCycle(startDate, endDate, savedCycle) {
    const clean = String(savedCycle || '').trim().toLowerCase();
    if (clean === 'weekly' || clean === 'biweekly' || clean === 'monthly') {
      return clean;
    }
    const sDt = parseISODate(startDate);
    const eDt = parseISODate(endDate);
    if (sDt && eDt && sDt <= eDt) {
      const diffDays = Math.round((eDt.getTime() - sDt.getTime()) / 86400000) + 1;
      if (diffDays <= 7) return 'weekly';
      if (diffDays <= 14) return 'biweekly';
    }
    return 'monthly';
  }

  function computePayPeriodByCycle(baseDateISO, payCycle) {
    const cycle = payCycle === 'weekly' || payCycle === 'biweekly' ? payCycle : 'monthly';
    const anchor = parseISODate(baseDateISO) ? baseDateISO : todayISO();
    if (cycle === 'weekly') {
      const s = getMondayISO(anchor);
      return { startDate: s, endDate: getSundayISO(s, 1), payCycle: 'weekly' };
    }
    if (cycle === 'biweekly') {
      const s = getMondayISO(anchor);
      return { startDate: s, endDate: getSundayISO(s, 2), payCycle: 'biweekly' };
    }
    return {
      startDate: anchor,
      endDate: addDaysISO(addMonthsISO(anchor, 1), -1),
      payCycle: 'monthly'
    };
  }

  function getDefaultMonthPeriod(anchorDay) {
    const now = new Date();
    const day = Math.max(1, Math.min(28, parseInt(anchorDay || 1, 10)));
    let start;
    if (day === 1) {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }
    if (now.getDate() >= day) {
      start = new Date(now.getFullYear(), now.getMonth(), day);
    } else {
      start = new Date(now.getFullYear(), now.getMonth() - 1, day);
    }
    const nextStart = new Date(start.getFullYear(), start.getMonth() + 1, day);
    nextStart.setDate(nextStart.getDate() - 1);
    return { startDate: toISODate(start), endDate: toISODate(nextStart) };
  }

  function enumerateDatesISO(startISO, endISO) {
    const start = parseISODate(startISO);
    const end = parseISODate(endISO);
    if (!start || !end || start > end) return [];
    const list = [];
    const cur = new Date(start.getTime());
    let guard = 0;
    while (cur <= end && guard < 400) {
      list.push(toISODate(cur));
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    return list;
  }

  function isDateInRange(dateISO, startISO, endISO) {
    if (!dateISO || !startISO || !endISO) return false;
    return dateISO >= startISO && dateISO <= endISO;
  }

  function formatDateVN(iso) {
    if (!iso || typeof iso !== 'string') return '';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso;
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  function formatDateTimeVN(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return String(ts);
    return (
      pad2(d.getDate()) +
      '/' +
      pad2(d.getMonth() + 1) +
      '/' +
      d.getFullYear() +
      ' ' +
      pad2(d.getHours()) +
      ':' +
      pad2(d.getMinutes()) +
      ':' +
      pad2(d.getSeconds())
    );
  }

  function showToast(message, type, durationMs) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const t = document.createElement('div');
    const kind = type || 'info';
    const icon =
      kind === 'success' ? '✅' : kind === 'warning' ? '⚠️' : kind === 'error' ? '❌' : 'ℹ️';
    t.className = 'toast toast-' + kind;
    t.innerHTML = '<span>' + icon + '</span><span>' + escapeHTML(message) + '</span>';
    container.appendChild(t);
    setTimeout(function () {
      t.style.opacity = '0';
      t.style.transition = 'opacity 0.2s ease';
      setTimeout(function () {
        if (t.parentNode) t.parentNode.removeChild(t);
      }, 220);
    }, durationMs || 3600);
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {
        // Fallback below
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  /**
   * Bind live dot-formatting preview or clean integer helper to money inputs
   */
  function attachMoneyInputBehavior(inputEl) {
    if (!inputEl || inputEl.dataset.moneyBound) return;
    inputEl.dataset.moneyBound = '1';
    inputEl.addEventListener('blur', function () {
      const val = parsePLN(inputEl.value, false);
      if (!isNaN(val)) {
        inputEl.value = formatPLN(val);
      }
    });
    inputEl.addEventListener('focus', function () {
      const val = parsePLN(inputEl.value, false);
      if (!isNaN(val)) {
        inputEl.value = String(val);
      }
    });
  }

  const _polandHolidayCache = {};

  function computeEasterSundayISO(year) {
    const y = Math.trunc(Number(year));
    if (!Number.isFinite(y) || y < 1583 || y > 4099) return '';
    const a = y % 19;
    const b = Math.floor(y / 100);
    const c = y % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return y + '-' + pad2(month) + '-' + pad2(day);
  }

  function getPolandHolidaysForYear(year) {
    const y = Math.trunc(Number(year));
    if (!Number.isFinite(y) || y < 1583 || y > 4099) return {};
    if (_polandHolidayCache[y]) return _polandHolidayCache[y];

    const map = {};
    map[y + '-01-01'] = 'Tết Dương lịch (Nowy Rok)';
    map[y + '-01-06'] = 'Lễ Hiển Linh (Trzech Króli)';
    map[y + '-05-01'] = 'Quốc tế Lao động (Święto Pracy)';
    map[y + '-05-03'] = 'Ngày Hiến pháp 3/5 (Konstytucji 3 Maja)';
    map[y + '-08-15'] = 'Lễ Đức Mẹ Lên Trời (Wniebowzięcie NMP)';
    map[y + '-11-01'] = 'Lễ Các Thánh (Wszystkich Świętych)';
    map[y + '-11-11'] = 'Ngày Độc lập (Święto Niepodległości)';
    map[y + '-12-24'] = 'Đêm Giáng sinh (Wigilia)';
    map[y + '-12-25'] = 'Giáng sinh ngày 1 (Boże Narodzenie)';
    map[y + '-12-26'] = 'Giáng sinh ngày 2 (Drugi dzień Świąt)';

    const easterISO = computeEasterSundayISO(y);
    if (easterISO) {
      map[easterISO] = 'Lễ Phục sinh (Wielkanoc)';
      map[addDaysISO(easterISO, 1)] = 'Thứ Hai Phục sinh (Poniedziałek Wielkanocny)';
      map[addDaysISO(easterISO, 49)] = 'Lễ Ngũ Tuần (Zielone Świątki)';
      map[addDaysISO(easterISO, 60)] = 'Lễ Mình & Máu Thánh Chúa (Boże Ciało)';
    }

    _polandHolidayCache[y] = map;
    return map;
  }

  function getPolandHoliday(dateISO) {
    if (typeof dateISO !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return '';
    const y = parseInt(dateISO.slice(0, 4), 10);
    const map = getPolandHolidaysForYear(y);
    return (map && map[dateISO]) || '';
  }

  function sanitizeEmailInput(raw) {
    return String(raw || '').replace(/[^a-zA-Z0-9@._+-]/g, '');
  }

  function hasInvalidEmailChars(raw) {
    return /[^a-zA-Z0-9@._+-]/.test(String(raw || ''));
  }

  App.utils = {
    genId: genId,
    escapeHTML: escapeHTML,
    sanitizeEmailInput: sanitizeEmailInput,
    hasInvalidEmailChars: hasInvalidEmailChars,
    parsePLN: parsePLN,
    formatPLN: formatPLN,
    formatSignedPLN: formatSignedPLN,
    parseVND: parsePLN,
    formatVND: formatPLN,
    formatSignedVND: formatSignedPLN,
    pad2: pad2,
    todayISO: todayISO,
    parseISODate: parseISODate,
    toISODate: toISODate,
    addDaysISO: addDaysISO,
    addMonthsISO: addMonthsISO,
    getMondayISO: getMondayISO,
    getSundayISO: getSundayISO,
    inferPayCycle: inferPayCycle,
    computePayPeriodByCycle: computePayPeriodByCycle,
    getDefaultMonthPeriod: getDefaultMonthPeriod,
    enumerateDatesISO: enumerateDatesISO,
    isDateInRange: isDateInRange,
    formatDateVN: formatDateVN,
    formatDateTimeVN: formatDateTimeVN,
    getPolandHolidaysForYear: getPolandHolidaysForYear,
    getPolandHoliday: getPolandHoliday,
    showToast: showToast,
    copyText: copyText,
    attachMoneyInputBehavior: attachMoneyInputBehavior
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = App.utils;
  }
})(typeof window !== 'undefined' ? window : globalThis);
