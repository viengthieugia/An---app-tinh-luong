(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  const DEFAULT_APP_NAME = 'Salon của tôi';
  const STORAGE_KEY = 'so_luong_5nv_pln_v1';
  const AI_KEY_STORAGE = 'so_luong_5nv_ai_v1';
  const UNDO_KEY = 'so_luong_5nv_undo_v1';
  const QUOTA_BYTES = 5 * 1024 * 1024; // ~5 MB standard LocalStorage quota

  function createDefaultEmployees() {
    const period =
      utils && typeof utils.getDefaultMonthPeriod === 'function'
        ? utils.getDefaultMonthPeriod(1)
        : { startDate: '2026-12-01', endDate: '2026-12-31' };
    return [1, 2, 3].map(function (idx) {
      return {
        id: 'emp_default_' + idx,
        name: 'Nhân viên ' + idx,
        baseSalary: 0,
        periodStart: period.startDate,
        periodEnd: period.endDate,
        cycleDay: 1,
        isHidden: false
      };
    });
  }

  function createDefaultState() {
    const employees = createDefaultEmployees();
    return {
      version: 2,
      settings: {
        appName: DEFAULT_APP_NAME,
        geminiApiKey: '',
        geminiModel: 'gemini-2.5-flash',
        salonStreet: '',
        salonHouseNumber: '',
        salonPostalCode: '',
        salonCity: '',
        salonPostalCity: '',
        salonEmail: '',
        salonPhone: '',
        roundingMode: 'floor',
        reviewBonusEnabled: true,
        reviewMode1Enabled: true,
        reviewPenaltyCountMode: 'all',
        reviewBonusCountMode: 'all',
        reviewMode2Enabled: false,
        goodReviewBonus: 0,
        reviewMode2ExcludeMin: 1,
        reviewMode2ExcludeMax: 3,
        reviewStarRules: {
          '1': { type: 'penalty', amount: 0 },
          '2': { type: 'penalty', amount: 0 },
          '3': { type: 'penalty', amount: 0 },
          '4': { type: 'bonus', amount: 0 },
          '5': { type: 'bonus', amount: 0 }
        },
        bonusSlotLabels: ['CN 1', 'CN 2', 'CN 3'],
        supportLabel: 'Hỗ trợ ăn nhậu'
      },
      employees: employees,
      dailyEntries: [],
      staffDayEntries: [],
      bonuses: [],
      penalties: [],
      advances: [],
      ratings: [],
      periodSupports: {},
      salonClosedDays: [],
      salonClosedOverrides: {},
      manualHolidays: [],
      ignoredHolidays: [],
      holidayOffOverrides: {},
      attendanceOffOverrides: {},
      salonDailyFinance: {},
      salonCashCollections: {},
      empTipPayments: {},
      salonExpenses: {},
      closedPeriods: [],
      auditLogs: [],
      meta: {
        createdAt: new Date().toISOString(),
        lastBackupAt: null,
        changesSinceBackup: 0,
        backupSnoozedUntil: null,
        migratedDefaultAppName: true
      }
    };
  }

  function cloneBusinessData(state) {
    return JSON.parse(
      JSON.stringify({
        settings: state.settings,
        employees: state.employees,
        dailyEntries: state.dailyEntries,
        staffDayEntries: state.staffDayEntries || [],
        bonuses: state.bonuses,
        penalties: state.penalties,
        advances: state.advances,
        ratings: state.ratings || [],
        periodSupports: state.periodSupports || {},
        salonClosedDays: state.salonClosedDays || [],
        salonClosedOverrides: state.salonClosedOverrides || {},
        manualHolidays: state.manualHolidays || [],
        ignoredHolidays: state.ignoredHolidays || [],
        holidayOffOverrides: state.holidayOffOverrides || {},
        attendanceOffOverrides: state.attendanceOffOverrides || {},
        salonDailyFinance: state.salonDailyFinance || {},
        salonCashCollections: state.salonCashCollections || {},
        empTipPayments: state.empTipPayments || {},
        salonExpenses: state.salonExpenses || {},
        closedPeriods: state.closedPeriods
      })
    );
  }

  function syncClosedDaysToEmployees(st) {
    if (!st || !Array.isArray(st.salonClosedDays) || !st.salonClosedDays.length) return false;
    const employees = Array.isArray(st.employees) ? st.employees : [];
    const overrides =
      st.salonClosedOverrides && typeof st.salonClosedOverrides === 'object'
        ? st.salonClosedOverrides
        : {};
    const closedPeriods = Array.isArray(st.closedPeriods) ? st.closedPeriods : [];
    let changed = false;

    st.salonClosedDays.forEach(function (dateISO) {
      if (!utils.parseISODate(dateISO)) return;
      const dateOverrides = Array.isArray(overrides[dateISO]) ? overrides[dateISO] : [];
      employees.forEach(function (emp) {
        if (!emp || !emp.id || emp.isHidden) return;
        if (dateOverrides.indexOf(emp.id) !== -1) return;
        const isLocked = closedPeriods.some(function (p) {
          return (
            p &&
            p.employeeId === emp.id &&
            (p.status === 'locked' || p.status === 'paid') &&
            utils.isDateInRange(dateISO, p.startDate, p.endDate)
          );
        });
        if (isLocked) return;

        const existing = st.dailyEntries.find(function (e) {
          return e.employeeId === emp.id && e.date === dateISO;
        });
        if (!existing) {
          st.dailyEntries.push({
            id: utils.genId('off'),
            employeeId: emp.id,
            date: dateISO,
            revenue: null,
            tip: 0,
            isOffDay: true,
            note: '',
            salonClosedAuto: true
          });
          changed = true;
        }
      });
    });

    return changed;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const def = createDefaultState();
        saveStateRaw(def);
        return def;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.employees)) {
        return createDefaultState();
      }
      parsed.settings = parsed.settings || {};
      parsed.meta = parsed.meta || {
        createdAt: new Date().toISOString(),
        lastBackupAt: null,
        changesSinceBackup: 0,
        backupSnoozedUntil: null
      };
      let needsSave = false;
      if (!parsed.settings.appName) {
        parsed.settings.appName = DEFAULT_APP_NAME;
        parsed.meta.migratedSoLuong = true;
        needsSave = true;
      } else if (
        (!parsed.meta.migratedDefaultAppName && parsed.settings.appName === 'Sổ lương 5N') ||
        (!parsed.meta.migratedSoLuong && parsed.settings.appName === 'Số lương')
      ) {
        parsed.settings.appName = DEFAULT_APP_NAME;
        parsed.meta.migratedDefaultAppName = true;
        parsed.meta.migratedSoLuong = true;
        needsSave = true;
      } else if (!parsed.meta.migratedDefaultAppName || !parsed.meta.migratedSoLuong) {
        parsed.meta.migratedDefaultAppName = true;
        parsed.meta.migratedSoLuong = true;
        needsSave = true;
      }
      if (!parsed.settings.roundingMode) parsed.settings.roundingMode = 'floor';
      if (typeof parsed.settings.reviewBonusEnabled !== 'boolean') {
        parsed.settings.reviewBonusEnabled = true;
      }
      if (
        parsed.settings.reviewPenaltyCountMode !== 'once' &&
        parsed.settings.reviewPenaltyCountMode !== 'all'
      ) {
        parsed.settings.reviewPenaltyCountMode = 'all';
      }
      if (
        parsed.settings.reviewBonusCountMode !== 'once' &&
        parsed.settings.reviewBonusCountMode !== 'all'
      ) {
        parsed.settings.reviewBonusCountMode = 'all';
      }
      if (typeof parsed.settings.reviewMode2Enabled !== 'boolean') {
        parsed.settings.reviewMode2Enabled = false;
      }
      if (typeof parsed.settings.reviewMode1Enabled !== 'boolean') {
        parsed.settings.reviewMode1Enabled = !parsed.settings.reviewMode2Enabled;
      }
      if (parsed.settings.reviewMode1Enabled && parsed.settings.reviewMode2Enabled) {
        parsed.settings.reviewMode2Enabled = false;
      }
      if (
        parsed.settings.goodReviewBonus === undefined ||
        parsed.settings.goodReviewBonus === null ||
        !Number.isFinite(Number(parsed.settings.goodReviewBonus)) ||
        Number(parsed.settings.goodReviewBonus) < 0
      ) {
        parsed.settings.goodReviewBonus = 0;
      } else {
        parsed.settings.goodReviewBonus = Math.trunc(Number(parsed.settings.goodReviewBonus));
      }
      let mode2Min = Math.trunc(Number(parsed.settings.reviewMode2ExcludeMin));
      let mode2Max = Math.trunc(Number(parsed.settings.reviewMode2ExcludeMax));
      if (!Number.isFinite(mode2Min) || mode2Min < 1 || mode2Min > 5) mode2Min = 1;
      if (!Number.isFinite(mode2Max) || mode2Max < 1 || mode2Max > 5) mode2Max = 3;
      if (mode2Min > mode2Max) {
        const tmp = mode2Min;
        mode2Min = mode2Max;
        mode2Max = tmp;
      }
      parsed.settings.reviewMode2ExcludeMin = mode2Min;
      parsed.settings.reviewMode2ExcludeMax = mode2Max;
      const defaultStarRules = {
        '1': { type: 'penalty', amount: 0 },
        '2': { type: 'penalty', amount: 0 },
        '3': { type: 'penalty', amount: 0 },
        '4': { type: 'bonus', amount: 0 },
        '5': { type: 'bonus', amount: 0 }
      };
      const rawStarRules =
        parsed.settings.reviewStarRules &&
        typeof parsed.settings.reviewStarRules === 'object' &&
        !Array.isArray(parsed.settings.reviewStarRules)
          ? parsed.settings.reviewStarRules
          : {};
      const normalizedStarRules = {};
      ['1', '2', '3', '4', '5'].forEach(function (k) {
        const item = rawStarRules[k];
        const defItem = defaultStarRules[k];
        const t =
          item && (item.type === 'penalty' || item.type === 'bonus' || item.type === 'none')
            ? item.type
            : defItem.type;
        const amt =
          item && Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0
            ? Math.trunc(Number(item.amount))
            : defItem.amount;
        normalizedStarRules[k] = { type: t, amount: t === 'none' ? 0 : amt };
      });
      parsed.settings.reviewStarRules = normalizedStarRules;
      if (
        typeof parsed.settings.supportLabel !== 'string' ||
        !parsed.settings.supportLabel.trim()
      ) {
        parsed.settings.supportLabel =
          typeof parsed.settings.zusLabel === 'string' && parsed.settings.zusLabel.trim() && parsed.settings.zusLabel.trim() !== 'ZUS'
            ? parsed.settings.zusLabel.trim()
            : 'Hỗ trợ ăn nhậu';
        needsSave = true;
      }
      if (
        !Array.isArray(parsed.settings.bonusSlotLabels) ||
        parsed.settings.bonusSlotLabels.length !== 3
      ) {
        parsed.settings.bonusSlotLabels = ['CN 1', 'CN 2', 'CN 3'];
      }
      parsed.employees = parsed.employees.map(function (e) {
        return Object.assign({ isHidden: false, cycleDay: 1 }, e);
      });
      parsed.dailyEntries = Array.isArray(parsed.dailyEntries) ? parsed.dailyEntries : [];
      parsed.staffDayEntries = Array.isArray(parsed.staffDayEntries) ? parsed.staffDayEntries : [];
      parsed.bonuses = Array.isArray(parsed.bonuses) ? parsed.bonuses : [];
      parsed.penalties = Array.isArray(parsed.penalties) ? parsed.penalties : [];
      parsed.advances = Array.isArray(parsed.advances) ? parsed.advances : [];
      parsed.ratings = Array.isArray(parsed.ratings) ? parsed.ratings : [];
      parsed.periodSupports =
        parsed.periodSupports &&
        typeof parsed.periodSupports === 'object' &&
        !Array.isArray(parsed.periodSupports)
          ? parsed.periodSupports
          : {};
      parsed.salonClosedDays = Array.isArray(parsed.salonClosedDays) ? parsed.salonClosedDays : [];
      parsed.salonClosedOverrides =
        parsed.salonClosedOverrides &&
        typeof parsed.salonClosedOverrides === 'object' &&
        !Array.isArray(parsed.salonClosedOverrides)
          ? parsed.salonClosedOverrides
          : {};
      parsed.manualHolidays = Array.isArray(parsed.manualHolidays) ? parsed.manualHolidays : [];
      parsed.ignoredHolidays = Array.isArray(parsed.ignoredHolidays) ? parsed.ignoredHolidays : [];
      parsed.holidayOffOverrides =
        parsed.holidayOffOverrides &&
        typeof parsed.holidayOffOverrides === 'object' &&
        !Array.isArray(parsed.holidayOffOverrides)
          ? parsed.holidayOffOverrides
          : {};
      parsed.attendanceOffOverrides =
        parsed.attendanceOffOverrides &&
        typeof parsed.attendanceOffOverrides === 'object' &&
        !Array.isArray(parsed.attendanceOffOverrides)
          ? parsed.attendanceOffOverrides
          : {};
      parsed.salonDailyFinance =
        parsed.salonDailyFinance &&
        typeof parsed.salonDailyFinance === 'object' &&
        !Array.isArray(parsed.salonDailyFinance)
          ? parsed.salonDailyFinance
          : {};
      parsed.salonCashCollections =
        parsed.salonCashCollections &&
        typeof parsed.salonCashCollections === 'object' &&
        !Array.isArray(parsed.salonCashCollections)
          ? parsed.salonCashCollections
          : {};
      parsed.empTipPayments =
        parsed.empTipPayments &&
        typeof parsed.empTipPayments === 'object' &&
        !Array.isArray(parsed.empTipPayments)
          ? parsed.empTipPayments
          : {};
      parsed.salonExpenses =
        parsed.salonExpenses &&
        typeof parsed.salonExpenses === 'object' &&
        !Array.isArray(parsed.salonExpenses)
          ? parsed.salonExpenses
          : {};
      parsed.closedPeriods = Array.isArray(parsed.closedPeriods) ? parsed.closedPeriods : [];
      parsed.auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
      parsed.meta = parsed.meta || {
        createdAt: new Date().toISOString(),
        lastBackupAt: null,
        changesSinceBackup: 0,
        backupSnoozedUntil: null
      };
      const pruned = pruneOrphanEmployeeRecords(parsed);
      const syncedClosed = syncClosedDaysToEmployees(parsed);
      if (pruned.removedCount > 0 || syncedClosed || needsSave) {
        saveStateRaw(parsed);
      }
      return parsed;
    } catch (e) {
      console.error('Lỗi đọc LocalStorage:', e);
      return createDefaultState();
    }
  }

  function pruneOrphanEmployeeRecords(st) {
    const validIds = new Set(
      (st && Array.isArray(st.employees) ? st.employees : []).map(function (e) {
        return e.id;
      })
    );
    const collections = [
      'dailyEntries',
      'staffDayEntries',
      'bonuses',
      'penalties',
      'advances',
      'ratings',
      'closedPeriods'
    ];
    let removedCount = 0;
    const counts = {};
    collections.forEach(function (key) {
      if (!Array.isArray(st[key])) {
        st[key] = [];
        counts[key] = 0;
        return;
      }
      const before = st[key].length;
      st[key] = st[key].filter(function (item) {
        return item && validIds.has(item.employeeId);
      });
      const diff = before - st[key].length;
      counts[key] = diff;
      removedCount += diff;
    });
    if (st && st.salonClosedOverrides && typeof st.salonClosedOverrides === 'object') {
      Object.keys(st.salonClosedOverrides).forEach(function (dateKey) {
        if (!Array.isArray(st.salonClosedOverrides[dateKey])) {
          delete st.salonClosedOverrides[dateKey];
          return;
        }
        const filtered = st.salonClosedOverrides[dateKey].filter(function (id) {
          return validIds.has(id);
        });
        if (filtered.length !== st.salonClosedOverrides[dateKey].length) {
          removedCount += st.salonClosedOverrides[dateKey].length - filtered.length;
          if (filtered.length) st.salonClosedOverrides[dateKey] = filtered;
          else delete st.salonClosedOverrides[dateKey];
        }
      });
    }
    return { removedCount: removedCount, counts: counts };
  }

  function saveStateRaw(state) {
    if (
      App.supabaseSync &&
      typeof App.supabaseSync.isReadOnlyInspect === 'function' &&
      App.supabaseSync.isReadOnlyInspect() &&
      !(App.supabaseSync.authState && App.supabaseSync.authState.applyingRemote)
    ) {
      if (utils && typeof utils.showToast === 'function') {
        utils.showToast('Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để thao tác.', 'warning');
      }
      return { ok: false, readOnly: true };
    }
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, serialized);
      if (App.supabaseSync && typeof App.supabaseSync.scheduleSyncFromLocalSave === 'function') {
        App.supabaseSync.scheduleSyncFromLocalSave(state);
      }
      return { ok: true };
    } catch (e) {
      if (e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014)) {
        utils.showToast(
          'Bộ nhớ LocalStorage đã đầy! Vui lòng xuất sao lưu JSON và dọn bớt lịch sử cũ.',
          'error',
          7000
        );
        return { ok: false, error: 'QuotaExceededError' };
      }
      utils.showToast('Không thể lưu dữ liệu vào LocalStorage.', 'error');
      return { ok: false, error: e ? e.message : 'Unknown error' };
    }
  }

  function loadUndoStack() {
    try {
      const raw = localStorage.getItem(UNDO_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveUndoStack(stack) {
    try {
      const trimmed = stack.slice(0, 15);
      localStorage.setItem(UNDO_KEY, JSON.stringify(trimmed));
    } catch (e) {
      try {
        localStorage.setItem(UNDO_KEY, JSON.stringify(stack.slice(0, 3)));
      } catch (err) {
        // Ignore
      }
    }
  }

  function clearUndoStack() {
    try {
      localStorage.removeItem(UNDO_KEY);
    } catch (e) {
      // Ignore
    }
  }

  function loadAIConfig() {
    try {
      const raw = localStorage.getItem(AI_KEY_STORAGE);
      const parsed = raw ? JSON.parse(raw) : {};
      const obj = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      return {
        apiKey: typeof obj.apiKey === 'string' ? obj.apiKey : '',
        model: typeof obj.model === 'string' && obj.model ? obj.model : 'gemini-2.5-flash'
      };
    } catch (e) {
      return { apiKey: '', model: 'gemini-2.5-flash' };
    }
  }

  function saveAIConfig(cfg) {
    try {
      localStorage.setItem(
        AI_KEY_STORAGE,
        JSON.stringify({
          apiKey: (cfg && cfg.apiKey ? cfg.apiKey : '').trim(),
          model: (cfg && cfg.model) || 'gemini-2.5-flash'
        })
      );
    } catch (e) {
      // Ignore
    }
  }

  function clearAIConfig() {
    try {
      localStorage.removeItem(AI_KEY_STORAGE);
    } catch (e) {
      // Ignore
    }
  }

  const REVENUE_TRACKED_TYPES = {
    dailyEntry: true,
    revenue: true,
    offday: true,
    advance: true,
    aiScanImport: true,
    record: true
  };
  const REV_UPDATE_DELAY_MS = 10 * 60 * 1000;

  function getEmpDayNumericSnap(st, empId, dateISO) {
    const entries = Array.isArray(st && st.dailyEntries) ? st.dailyEntries : [];
    const advances = Array.isArray(st && st.advances) ? st.advances : [];
    const entry = entries.find(function (e) {
      return e && e.employeeId === empId && e.date === dateISO;
    });
    const advTotal = advances
      .filter(function (a) { return a && a.employeeId === empId && a.date === dateISO; })
      .reduce(function (s, a) { return s + Math.max(0, Math.trunc(Number(a.amount) || 0)); }, 0);
    const isOff = Boolean(entry && entry.isOffDay === true);
    const cash = entry && !isOff && entry.cash !== undefined && entry.cash !== null
      ? Math.max(0, Math.trunc(Number(entry.cash) || 0))
      : 0;
    const card = entry && !isOff && entry.card !== undefined && entry.card !== null
      ? Math.max(0, Math.trunc(Number(entry.card) || 0))
      : 0;
    const rev = entry && !isOff && entry.revenue !== undefined && entry.revenue !== null
      ? Math.max(0, Math.trunc(Number(entry.revenue) || 0))
      : 0;
    const tip = entry ? Math.max(0, Math.trunc(Number(entry.tip) || 0)) : 0;
    return { cash: cash, card: card, revenue: rev, tip: tip, advance: advTotal };
  }

  function recordEmpRevenueUpdateWithDelay(st, empId, dateISO, beforeSnap, afterSnap) {
    if (!st || !empId || !dateISO || !beforeSnap || !afterSnap) return;
    const hasAnyChange =
      beforeSnap.cash !== afterSnap.cash ||
      beforeSnap.card !== afterSnap.card ||
      beforeSnap.revenue !== afterSnap.revenue ||
      beforeSnap.tip !== afterSnap.tip ||
      beforeSnap.advance !== afterSnap.advance;
    if (!hasAnyChange) return;

    st.settings = st.settings && typeof st.settings === 'object' ? st.settings : {};
    st.settings.empDayLastSavedAt =
      st.settings.empDayLastSavedAt && typeof st.settings.empDayLastSavedAt === 'object'
        ? st.settings.empDayLastSavedAt
        : {};
    const dayKey = empId + '|' + dateISO;
    const prevTs = Number(st.settings.empDayLastSavedAt[dayKey]) || 0;
    const nowTs = Date.now();
    st.settings.empDayLastSavedAt[dayKey] = nowTs;

    const wasAllZero =
      beforeSnap.cash === 0 &&
      beforeSnap.card === 0 &&
      beforeSnap.revenue === 0 &&
      beforeSnap.tip === 0 &&
      beforeSnap.advance === 0;
    if (!prevTs && wasAllZero) return;
    if (prevTs <= 0 || nowTs - prevTs < REV_UPDATE_DELAY_MS) return;

    const changes = [];
    const fmt = function (n) { return utils.formatPLN(n, false); };
    if (beforeSnap.cash !== afterSnap.cash) {
      changes.push('TM ' + fmt(beforeSnap.cash) + ' - ' + fmt(afterSnap.cash));
    }
    if (beforeSnap.card !== afterSnap.card) {
      changes.push('Thẻ ' + fmt(beforeSnap.card) + ' - ' + fmt(afterSnap.card));
    }
    if (beforeSnap.cash === afterSnap.cash && beforeSnap.card === afterSnap.card && beforeSnap.revenue !== afterSnap.revenue) {
      changes.push('DT ' + fmt(beforeSnap.revenue) + ' - ' + fmt(afterSnap.revenue));
    }
    if (beforeSnap.tip !== afterSnap.tip) {
      changes.push('Tip ' + fmt(beforeSnap.tip) + ' - ' + fmt(afterSnap.tip));
    }
    if (beforeSnap.advance !== afterSnap.advance) {
      changes.push('Ứng ' + fmt(beforeSnap.advance) + ' - ' + fmt(afterSnap.advance));
    }
    if (!changes.length) return;

    st.settings.empRevenueUpdateLogs =
      st.settings.empRevenueUpdateLogs && typeof st.settings.empRevenueUpdateLogs === 'object'
        ? st.settings.empRevenueUpdateLogs
        : {};
    const empLogs = Array.isArray(st.settings.empRevenueUpdateLogs[empId])
      ? st.settings.empRevenueUpdateLogs[empId].slice()
      : [];
    empLogs.unshift({
      id: utils.genId('revlog'),
      date: dateISO,
      createdAt: new Date(nowTs).toISOString(),
      changes: changes
    });
    if (empLogs.length > 200) empLogs.length = 200;
    st.settings.empRevenueUpdateLogs[empId] = empLogs;
  }

  function commitMutation(state, options) {
    if (App.supabaseSync && typeof App.supabaseSync.isReadOnlyInspect === 'function' && App.supabaseSync.isReadOnlyInspect()) {
      if (utils && typeof utils.showToast === 'function') {
        utils.showToast('Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để sửa.', 'warning');
      }
      return false;
    }
    const beforeSnapshot = cloneBusinessData(state);
    const shouldTrackRevDelay = Boolean(
      options &&
      REVENUE_TRACKED_TYPES[options.entityType] &&
      options.employeeId &&
      typeof options.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(options.date)
    );
    const beforeDaySnap = shouldTrackRevDelay
      ? getEmpDayNumericSnap(state, options.employeeId, options.date)
      : null;
    const result = options.mutate(state);
    if (result === false) return false;
    if (shouldTrackRevDelay) {
      const afterDaySnap = getEmpDayNumericSnap(state, options.employeeId, options.date);
      recordEmpRevenueUpdateWithDelay(state, options.employeeId, options.date, beforeDaySnap, afterDaySnap);
    }

    const logEntry = {
      id: utils.genId('log'),
      timestamp: new Date().toISOString(),
      action: options.action || 'EDIT',
      entityType: options.entityType || 'record',
      entityId: options.entityId || '',
      employeeId: options.employeeId || '',
      employeeName: options.employeeName || '',
      date: options.date || '',
      oldValue: options.oldValue !== undefined ? options.oldValue : null,
      newValue: options.newValue !== undefined ? options.newValue : null,
      reason: options.reason || '',
      description: options.description || ''
    };

    state.auditLogs.unshift(logEntry);
    if (state.auditLogs.length > 500) {
      state.auditLogs = state.auditLogs.slice(0, 500);
    }

    state.meta = state.meta || {};
    state.meta.changesSinceBackup = (state.meta.changesSinceBackup || 0) + 1;

    if (
      App.supabaseSync &&
      typeof App.supabaseSync.markPendingAffectedEmployee === 'function' &&
      options &&
      options.date &&
      options.employeeId
    ) {
      App.supabaseSync.markPendingAffectedEmployee(options.date, options.employeeId);
    }

    const saved = saveStateRaw(state);
    if (!saved.ok) {
      Object.assign(state, beforeSnapshot);
      return false;
    }

    if (
      App.supabaseSync &&
      typeof App.supabaseSync.recordDailyAuditLog === 'function' &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(logEntry.date || ''))
    ) {
      App.supabaseSync.recordDailyAuditLog(logEntry);
    }

    if (!options.skipUndo) {
      const stack = loadUndoStack();
      stack.unshift({
        id: utils.genId('undo'),
        logId: logEntry.id,
        timestamp: logEntry.timestamp,
        description:
          options.description ||
          logEntry.action + ' ' + (logEntry.employeeName || '') + ' ' + (logEntry.date || ''),
        beforeData: beforeSnapshot
      });
      saveUndoStack(stack);
    }

    return true;
  }

  function getLatestUndoItem() {
    const stack = loadUndoStack();
    return stack.length > 0 ? stack[0] : null;
  }

  function undoLastAction(state) {
    const stack = loadUndoStack();
    if (!stack.length) return { ok: false, error: 'Không có thao tác nào để hoàn tác.' };

    const item = stack.shift();
    const before = item.beforeData;
    const currentSnapshot = cloneBusinessData(state);

    if (before.settings) state.settings = before.settings;
    state.employees = before.employees;
    state.dailyEntries = before.dailyEntries;
    state.staffDayEntries = before.staffDayEntries || [];
    state.bonuses = before.bonuses;
    state.penalties = before.penalties;
    state.advances = before.advances;
    state.ratings = before.ratings || [];
    state.periodSupports = before.periodSupports || {};
    state.salonClosedDays = before.salonClosedDays || [];
    state.salonClosedOverrides = before.salonClosedOverrides || {};
    state.manualHolidays = before.manualHolidays || [];
    state.ignoredHolidays = before.ignoredHolidays || [];
    state.holidayOffOverrides = before.holidayOffOverrides || {};
    state.attendanceOffOverrides = before.attendanceOffOverrides || {};
    state.salonDailyFinance = before.salonDailyFinance || {};
    state.salonCashCollections = before.salonCashCollections || {};
    state.empTipPayments = before.empTipPayments || {};
    state.salonExpenses = before.salonExpenses || {};
    state.closedPeriods = before.closedPeriods;

    state.auditLogs.unshift({
      id: utils.genId('log'),
      timestamp: new Date().toISOString(),
      action: 'UNDO',
      entityType: 'system',
      entityId: item.logId || '',
      employeeId: '',
      employeeName: '',
      date: '',
      oldValue: { undoneDescription: item.description },
      newValue: { restoredFromTimestamp: item.timestamp },
      reason: 'Hoàn tác thao tác gần nhất',
      description: 'Hoàn tác: ' + item.description
    });

    const saved = saveStateRaw(state);
    if (!saved.ok) {
      Object.assign(state, currentSnapshot);
      return { ok: false, error: 'Lỗi ghi LocalStorage khi hoàn tác.' };
    }
    saveUndoStack(stack);
    return { ok: true, description: item.description };
  }

  function getStorageUsageInfo() {
    let totalChars = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        totalChars += (k ? k.length : 0) + v.length;
      }
    } catch (e) {
      totalChars = 0;
    }
    const usedBytes = totalChars * 2;
    const percent = Math.min(100, Math.round((usedBytes / QUOTA_BYTES) * 100));
    let level = 'ok';
    if (percent >= 90) level = 'danger';
    else if (percent >= 75) level = 'warn';

    return {
      usedBytes: usedBytes,
      usedKB: Math.round((usedBytes / 1024) * 10) / 10,
      quotaMB: 5,
      percent: percent,
      level: level
    };
  }

  function getBackupMetaStorageKey() {
    try {
      const uid = localStorage.getItem('active_salon_owner_id') || localStorage.getItem('so_luong_last_auth_uid_v1') || 'local';
      const sid = localStorage.getItem('active_salon_id') || 'default';
      return 'so_luong_backup_meta_v1_' + uid + '_' + sid;
    } catch (e) {
      return 'so_luong_backup_meta_v1_local_default';
    }
  }

  function readScopedBackupMeta() {
    try {
      const raw = localStorage.getItem(getBackupMetaStorageKey());
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeScopedBackupMeta(patch) {
    try {
      const cur = readScopedBackupMeta();
      const next = Object.assign({}, cur, patch || {});
      localStorage.setItem(getBackupMetaStorageKey(), JSON.stringify(next));
    } catch (e) { /* ignore */ }
  }

  function checkBackupReminder(state) {
    try {
      if (!state || typeof state !== 'object') return { needed: false };
      const meta = state.meta || {};
      const scoped = readScopedBackupMeta();
      const lastBackupAt = scoped.lastBackupAt || meta.lastBackupAt || null;
      const snoozedUntil = scoped.backupSnoozedUntil || meta.backupSnoozedUntil || null;

      const hasData =
        (state.dailyEntries && state.dailyEntries.length > 0) ||
        (state.bonuses && state.bonuses.length > 0) ||
        (state.penalties && state.penalties.length > 0) ||
        (state.advances && state.advances.length > 0) ||
        (state.ratings && state.ratings.length > 0) ||
        (state.periodSupports && Object.keys(state.periodSupports).length > 0) ||
        (state.salonClosedDays && state.salonClosedDays.length > 0) ||
        (state.salonDailyFinance && Object.keys(state.salonDailyFinance).length > 0) ||
        (state.salonCashCollections && Object.keys(state.salonCashCollections).length > 0) ||
        (state.empTipPayments && Object.keys(state.empTipPayments).length > 0) ||
        (state.salonExpenses && Object.keys(state.salonExpenses).length > 0) ||
        (state.closedPeriods && state.closedPeriods.length > 0);

      if (!hasData) return { needed: false };

      if (snoozedUntil && Date.now() < new Date(snoozedUntil).getTime()) {
        return { needed: false };
      }

      const changes = meta.changesSinceBackup || 0;
      if (!lastBackupAt && changes >= 8) {
        return {
          needed: true,
          reason: 'Bạn đã thực hiện ' + changes + ' thay đổi nhưng chưa từng sao lưu dữ liệu JSON.'
        };
      }
      const nowDt = new Date();
      const isWeekendOrMonthEnd = nowDt.getDay() === 0 || nowDt.getDate() >= 28;
      if (lastBackupAt) {
        const lastMs = new Date(lastBackupAt).getTime();
        if (Number.isFinite(lastMs)) {
          const days = (Date.now() - lastMs) / (1000 * 60 * 60 * 24);
          if (days >= 7 && isWeekendOrMonthEnd && changes > 0) {
            return {
              needed: true,
              reason:
                'Cuối tuần / cuối kỳ lương — nên tải file sao lưu JSON & CSV về máy, Google Drive hoặc iCloud (' +
                Math.floor(days) +
                ' ngày chưa sao lưu).'
            };
          }
          if (days >= 14) {
            return {
              needed: true,
              reason:
                'Đã ' +
                Math.floor(days) +
                ' ngày kể từ lần sao lưu gần nhất (' +
                changes +
                ' thay đổi mới). Nên lưu file về máy / Drive / iCloud.'
            };
          }
        }
      }
      return { needed: false };
    } catch (e) {
      return { needed: false };
    }
  }

  function markBackupCompleted(state) {
    try {
      const nowIso = new Date().toISOString();
      if (state) {
        state.meta = state.meta || {};
        state.meta.lastBackupAt = nowIso;
        state.meta.changesSinceBackup = 0;
        state.meta.backupSnoozedUntil = null;
        saveStateRaw(state);
      }
      writeScopedBackupMeta({ lastBackupAt: nowIso, backupSnoozedUntil: null });
    } catch (e) { /* ignore */ }
  }

  function snoozeBackupReminder(state) {
    try {
      const untilIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      if (state) {
        state.meta = state.meta || {};
        state.meta.backupSnoozedUntil = untilIso;
        saveStateRaw(state);
      }
      writeScopedBackupMeta({ backupSnoozedUntil: untilIso });
    } catch (e) { /* ignore */ }
  }

  App.storage = {
    STORAGE_KEY: STORAGE_KEY,
    createDefaultEmployees: createDefaultEmployees,
    createDefaultState: createDefaultState,
    loadState: loadState,
    pruneOrphanEmployeeRecords: pruneOrphanEmployeeRecords,
    syncClosedDaysToEmployees: syncClosedDaysToEmployees,
    saveStateRaw: saveStateRaw,
    loadAIConfig: loadAIConfig,
    saveAIConfig: saveAIConfig,
    clearAIConfig: clearAIConfig,
    commitMutation: commitMutation,
    getLatestUndoItem: getLatestUndoItem,
    undoLastAction: undoLastAction,
    clearUndoStack: clearUndoStack,
    getStorageUsageInfo: getStorageUsageInfo,
    checkBackupReminder: checkBackupReminder,
    markBackupCompleted: markBackupCompleted,
    snoozeBackupReminder: snoozeBackupReminder
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = App.storage;
  }
})(typeof window !== 'undefined' ? window : globalThis);
