(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function getEffectiveHolidayName(dateISO, state) {
    if (!dateISO || !utils || !utils.parseISODate || !utils.parseISODate(dateISO)) return '';
    const ignored = Array.isArray(state && state.ignoredHolidays) ? state.ignoredHolidays : [];
    if (ignored.indexOf(dateISO) !== -1) return '';
    const manual = Array.isArray(state && state.manualHolidays) ? state.manualHolidays : [];
    const autoName = typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(dateISO) : '';
    if (manual.indexOf(dateISO) !== -1) return autoName || 'Ngày lễ';
    return autoName || '';
  }

  /**
   * Classify a calendar date for Sunday/Holiday priority.
   * When a holiday falls on a Sunday, Sunday takes priority by default.
   * Returns 'sunday' | 'holiday' | 'regular'.
   */
  function classifyPayrollDayType(dateISO, state) {
    const dtObj = utils && utils.parseISODate ? utils.parseISODate(dateISO) : null;
    if (dtObj && dtObj.getDay() === 0) return 'sunday';
    if (getEffectiveHolidayName(dateISO, state)) return 'holiday';
    return 'regular';
  }

  function normalizeTimeHHMMCalc(val) {
    if (typeof val !== 'string') return '';
    const m = val.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return '';
    const hh = Math.trunc(Number(m[1]));
    const mm = Math.trunc(Number(m[2]));
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
    return (hh < 10 ? '0' + hh : String(hh)) + ':' + (mm < 10 ? '0' + mm : String(mm));
  }

  function resolveCloseTimeHHMMCalc(dateISO, employee, state) {
    const stSettings = (state && state.settings) || {};
    const overrides =
      stSettings.attendanceDateOverrides && typeof stSettings.attendanceDateOverrides === 'object'
        ? stSettings.attendanceDateOverrides
        : null;
    const dateOvr = overrides && dateISO ? overrides[dateISO] : null;
    const ovrClose = dateOvr && typeof dateOvr === 'object' ? normalizeTimeHHMMCalc(dateOvr.close) : '';
    if (ovrClose) return ovrClose;

    const empClose = employee ? normalizeTimeHHMMCalc(employee.workEndTime) : '';
    if (empClose) return empClose;

    const dtObj = utils && utils.parseISODate ? utils.parseISODate(dateISO) : null;
    if (dtObj) {
      const wdMap =
        stSettings.attendanceWeekdayHours && typeof stSettings.attendanceWeekdayHours === 'object'
          ? stSettings.attendanceWeekdayHours
          : null;
      const wd = wdMap ? wdMap[String(dtObj.getDay())] : null;
      const wdClose = wd && typeof wd === 'object' ? normalizeTimeHHMMCalc(wd.close) : '';
      if (wdClose) return wdClose;
    }

    return normalizeTimeHHMMCalc(stSettings.attendanceDefaultClose) || '19:00';
  }

  /**
   * Only past dates, or today after the configured closing time, are eligible
   * for automatic absence/off-day detection. Future dates never auto-mark off.
   */
  function isDateEligibleForAutoOff(dateISO, employee, state) {
    if (!dateISO || !utils || typeof utils.todayISO !== 'function') return false;
    const todayISO = utils.todayISO();
    if (dateISO > todayISO) return false;
    if (dateISO < todayISO) return true;
    const closeHHMM = resolveCloseTimeHHMMCalc(dateISO, employee, state);
    const now = new Date();
    const hh = now.getHours();
    const mm = now.getMinutes();
    const nowHHMM = (hh < 10 ? '0' + hh : String(hh)) + ':' + (mm < 10 ? '0' + mm : String(mm));
    return nowHHMM >= closeHHMM;
  }

  function hasAttendanceWorkOverride(dateISO, employeeId, entry, state) {
    if (entry && entry.manualWorkOverride === true) return true;
    const attOverrides =
      state && state.attendanceOffOverrides && Array.isArray(state.attendanceOffOverrides[dateISO])
        ? state.attendanceOffOverrides[dateISO]
        : [];
    return Boolean(employeeId && attOverrides.indexOf(employeeId) !== -1);
  }

  function applySplitRounding(totalRevenue, roundingMode) {
    const rev = Math.max(0, Math.trunc(Number(totalRevenue) || 0));
    const mode = roundingMode || 'floor';
    if (mode === 'ceil') return Math.ceil(rev / 2);
    if (mode === 'round') return Math.round(rev / 2);
    return Math.floor(rev / 2);
  }

  function roundingModeLabel(roundingMode) {
    const mode = roundingMode || 'floor';
    if (mode === 'ceil') return 'Làm tròn lên (Math.ceil)';
    if (mode === 'round') return 'Làm tròn gần nhất (Math.round)';
    return 'Làm tròn xuống (Math.floor)';
  }

  function isReviewFeatureEnabled(state) {
    if (!state || !state.settings) return true;
    return state.settings.reviewBonusEnabled !== false;
  }

  function getGoodReviewBonusSetting(state) {
    const val = state && state.settings ? state.settings.goodReviewBonus : undefined;
    if (val === undefined || val === null || val === '') return 200;
    const n = Math.trunc(Number(val));
    return Number.isFinite(n) && n >= 0 ? n : 200;
  }

  function getReviewMode1Settings(state) {
    const s = (state && state.settings) || {};
    const mode2ExplicitOn = s.reviewMode2Enabled === true;
    const enabled =
      typeof s.reviewMode1Enabled === 'boolean'
        ? s.reviewMode1Enabled
        : !mode2ExplicitOn;
    return {
      enabled: enabled,
      penaltyMode: s.reviewPenaltyCountMode === 'once' ? 'once' : 'all',
      bonusMode: s.reviewBonusCountMode === 'once' ? 'once' : 'all'
    };
  }

  function getReviewMode2Settings(state) {
    const s = (state && state.settings) || {};
    const mode1 = getReviewMode1Settings(state);
    const enabled = !mode1.enabled && s.reviewMode2Enabled === true;
    const bonusAmount = getGoodReviewBonusSetting(state);
    let excludeMin = Math.trunc(Number(s.reviewMode2ExcludeMin));
    let excludeMax = Math.trunc(Number(s.reviewMode2ExcludeMax));
    if (!Number.isFinite(excludeMin) || excludeMin < 1 || excludeMin > 5) excludeMin = 1;
    if (!Number.isFinite(excludeMax) || excludeMax < 1 || excludeMax > 5) excludeMax = 3;
    if (excludeMin > excludeMax) {
      const tmp = excludeMin;
      excludeMin = excludeMax;
      excludeMax = tmp;
    }
    return {
      enabled: enabled,
      bonusAmount: bonusAmount,
      excludeMin: excludeMin,
      excludeMax: excludeMax
    };
  }

  function getDefaultReviewStarRules() {
    return {
      '1': { type: 'penalty', amount: 0 },
      '2': { type: 'penalty', amount: 0 },
      '3': { type: 'penalty', amount: 0 },
      '4': { type: 'bonus', amount: 0 },
      '5': { type: 'bonus', amount: 0 }
    };
  }

  function getReviewStarRules(state) {
    const defaults = getDefaultReviewStarRules();
    const raw =
      state &&
      state.settings &&
      state.settings.reviewStarRules &&
      typeof state.settings.reviewStarRules === 'object' &&
      !Array.isArray(state.settings.reviewStarRules)
        ? state.settings.reviewStarRules
        : {};
    const out = {};
    ['1', '2', '3', '4', '5'].forEach(function (k) {
      const item = raw[k];
      const def = defaults[k];
      const t =
        item && (item.type === 'penalty' || item.type === 'bonus' || item.type === 'none')
          ? item.type
          : def.type;
      const amt =
        item && Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0
          ? Math.trunc(Number(item.amount))
          : def.amount;
      out[k] = { type: t, amount: t === 'none' ? 0 : amt };
    });
    return out;
  }

  function getStarRule(state, stars) {
    const n = Math.trunc(Number(stars) || 0);
    if (n < 1 || n > 5) return { type: 'none', amount: 0 };
    const rules = getReviewStarRules(state);
    return rules[String(n)] || { type: 'none', amount: 0 };
  }

  function getBonusSlotLabels(state) {
    const defaults = ['CN 1', 'CN 2', 'CN 3'];
    const raw = state && state.settings && Array.isArray(state.settings.bonusSlotLabels)
      ? state.settings.bonusSlotLabels
      : null;
    if (!raw) return defaults.slice();
    return defaults.map(function (defLabel, idx) {
      const val = typeof raw[idx] === 'string' ? raw[idx].trim() : '';
      return val || defLabel;
    });
  }

  /**
   * Compute live payroll summary for a single employee over [startDate, endDate].
   * Strictly integer PLN arithmetic per Mục 4.
   * TongTip is added 100% directly to ThucLanh, NOT split 50/50 and NOT mixed into Owner revenue.
   * Review system (when reviewBonusEnabled is true):
   * - End-of-month good review bonus (goodReviewBonus) applies if no rating falls in a 'penalty' star tier.
   * - Per-star rules (1..5★) add configured bonus amounts and deduct configured penalty amounts.
   * - When reviewBonusEnabled is false, all review bonuses and penalties are 0.
   * Custom/manual bonuses (totalBonus) are added to ThucLanh and deducted from Owner remaining / Salon profit.
   * Days marked isOffDay are excluded from totalRevenue (even if a reference revenue amount is preserved on the entry).
   */
  function getSupportLabel(state) {
    const raw =
      state && state.settings && typeof state.settings.supportLabel === 'string'
        ? state.settings.supportLabel.trim()
        : '';
    if (raw) return raw;
    const legacy =
      state && state.settings && typeof state.settings.zusLabel === 'string'
        ? state.settings.zusLabel.trim()
        : '';
    if (legacy && legacy !== 'ZUS') return legacy;
    return 'Hỗ trợ ăn nhậu';
  }

  function getPeriodSupportKey(employeeId, startDate, endDate) {
    if (!employeeId || !startDate || !endDate) return '';
    return String(employeeId) + '__' + String(startDate) + '__' + String(endDate);
  }

  function getPeriodSupportAmount(employeeId, startDate, endDate, state) {
    const key = getPeriodSupportKey(employeeId, startDate, endDate);
    if (!key) return 0;
    const map =
      state && state.periodSupports && typeof state.periodSupports === 'object' && !Array.isArray(state.periodSupports)
        ? state.periodSupports
        : null;
    if (!map) return 0;
    return Math.max(0, Math.trunc(Number(map[key]) || 0));
  }

  function normalizePenaltyItem(p) {
    const item = p && typeof p === 'object' ? p : {};
    const fineAmount = Math.max(0, Math.trunc(Number(item.amount) || 0));
    let rawWaived = 0;
    if (item.waivedAmount !== undefined && item.waivedAmount !== null && Number.isFinite(Number(item.waivedAmount))) {
      rawWaived = Math.trunc(Number(item.waivedAmount));
    } else if (item.tha !== undefined && item.tha !== null && Number.isFinite(Number(item.tha))) {
      rawWaived = Math.trunc(Number(item.tha));
    } else if (item.employeeShare !== undefined && item.employeeShare !== null && Number.isFinite(Number(item.employeeShare))) {
      rawWaived = fineAmount - Math.max(0, Math.trunc(Number(item.employeeShare)));
    }
    const waivedAmount = Math.min(Math.max(rawWaived, 0), fineAmount);
    const employeePenalty = fineAmount - waivedAmount;
    return {
      amount: fineAmount,
      fineAmount: fineAmount,
      waivedAmount: waivedAmount,
      employeePenalty: employeePenalty
    };
  }

  function isEntryOffDeductEnabledCalc(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.offDeduct === false || entry.off_deduct === false) return false;
    const isTruthy = function (v) {
      return v === true || v === 'true' || v === 1 || v === '1';
    };
    const offTypeVal = String(
      entry.offType || entry.off_type || entry.leaveType || entry.leave_type || entry.status || ''
    ).toLowerCase().trim();
    const isDeductType = offTypeVal === 'deducted' || offTypeVal === 'unpaid' || offTypeVal === 'off_deduct';
    const rawAmt = Math.max(
      0,
      Math.trunc(
        Number(
          entry.offDeductAmount !== undefined
            ? entry.offDeductAmount
            : entry.off_deduct_amount !== undefined
            ? entry.off_deduct_amount
            : entry.deductAmount !== undefined
            ? entry.deductAmount
            : entry.deduct_amount
        ) || 0
      )
    );
    if (rawAmt > 0) return true;
    return Boolean(
      isTruthy(entry.offDeduct) ||
      isTruthy(entry.off_deduct) ||
      isTruthy(entry.isOffDeduct) ||
      isTruthy(entry.is_off_deduct) ||
      isTruthy(entry.deductSalary) ||
      isTruthy(entry.deduct_salary) ||
      isTruthy(entry.unpaidLeave) ||
      isTruthy(entry.unpaid_leave) ||
      isTruthy(entry.deductedLeave) ||
      isTruthy(entry.deducted_leave) ||
      isTruthy(entry.leaveWithoutPay) ||
      isTruthy(entry.leave_without_pay) ||
      isTruthy(entry.isUnpaidOff) ||
      isTruthy(entry.is_unpaid_off) ||
      isDeductType
    );
  }

  function resolveEntryOffDeductAmountCalc(entry, baseSalary, allowedSundaysOff) {
    const rawAmt = Math.max(
      0,
      Math.trunc(
        Number(
          entry && entry.offDeductAmount !== undefined
            ? entry.offDeductAmount
            : entry && entry.off_deduct_amount !== undefined
            ? entry.off_deduct_amount
            : entry && entry.deductAmount !== undefined
            ? entry.deductAmount
            : entry && entry.deduct_amount
        ) || 0
      )
    );
    if (rawAmt > 0) return rawAmt;
    if (entry && entry.offDeductManualZero === true) return 0;
    const baseSal = Math.max(0, Math.trunc(Number(baseSalary) || 0));
    if (baseSal <= 0) return 0;
    const sundaysOff =
      allowedSundaysOff !== undefined && allowedSundaysOff !== null && Number.isFinite(Number(allowedSundaysOff))
        ? Math.max(0, Math.trunc(Number(allowedSundaysOff)))
        : 2;
    return Math.max(0, Math.round(baseSal / Math.max(1, 30 - sundaysOff)));
  }

  function calculateEmployeePayroll(employee, startDate, endDate, state, overrideBaseSalary) {
    employee = employee && typeof employee === 'object' ? employee : {};
    state = state && typeof state === 'object' ? state : {};
    const baseSalary = Math.trunc(
      Number(overrideBaseSalary !== undefined ? overrideBaseSalary : employee.baseSalary) || 0
    );
    const allowedSundaysOff =
      employee.allowedSundaysOff !== undefined &&
      employee.allowedSundaysOff !== null &&
      employee.allowedSundaysOff !== '' &&
      Number.isFinite(Number(employee.allowedSundaysOff))
        ? Math.max(0, Math.trunc(Number(employee.allowedSundaysOff)))
        : 2;
    const supportLabel = getSupportLabel(state);
    let supportAmount = getPeriodSupportAmount(employee.id, startDate, endDate, state);
    if (
      supportAmount === 0 &&
      employee.periodStart &&
      employee.periodEnd &&
      typeof endDate === 'string' &&
      employee.periodEnd.slice(0, 7) === endDate.slice(0, 7) &&
      (employee.periodStart !== startDate || employee.periodEnd !== endDate)
    ) {
      supportAmount = getPeriodSupportAmount(employee.id, employee.periodStart, employee.periodEnd, state);
    }
    const splitThreshold = baseSalary * 2;
    const roundingMode =
      (state && state.settings && state.settings.roundingMode) || 'floor';
    const reviewEnabled = isReviewFeatureEnabled(state);
    const mode1 = getReviewMode1Settings(state);
    const mode2 = getReviewMode2Settings(state);
    const reviewBonusConfig = reviewEnabled && mode2.enabled ? mode2.bonusAmount : 0;
    const starRules = getReviewStarRules(state);

    const supaAuthAtt =
      App && App.supabaseSync && App.supabaseSync.authState
        ? App.supabaseSync.authState
        : null;
    const attendanceInDateSet = new Set();
    const collectAttendanceInLogs = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (log) {
        if (!log || log.employeeId !== employee.id) return;
        if (log.type !== 'in') return;
        const d = typeof log.dateISO === 'string' ? log.dateISO : '';
        if (d && utils.isDateInRange(d, startDate, endDate)) {
          attendanceInDateSet.add(d);
        }
      });
    };
    collectAttendanceInLogs(supaAuthAtt && supaAuthAtt.attendanceLogs);
    collectAttendanceInLogs(state && state.attendanceLogs);

    const closedSet = new Set(Array.isArray(state && state.salonClosedDays) ? state.salonClosedDays : []);

    const paidTipDateSet = new Set();
    if (state && state.empTipPayments && typeof state.empTipPayments === 'object') {
      Object.keys(state.empTipPayments).forEach(function (ymKey) {
        const arr = state.empTipPayments[ymKey];
        if (!Array.isArray(arr)) return;
        arr.forEach(function (rec) {
          if (rec && rec.employeeId === employee.id && Array.isArray(rec.dates)) {
            rec.dates.forEach(function (d) {
              if (utils.isDateInRange(d, startDate, endDate)) {
                paidTipDateSet.add(d);
              }
            });
          }
        });
      });
    }

    const entries = (state.dailyEntries || []).filter(function (e) {
      return e.employeeId === employee.id && utils.isDateInRange(e.date, startDate, endDate);
    });
    const entryByDate = {};
    entries.forEach(function (e) {
      entryByDate[e.date] = e;
    });

    const ratings = (state.ratings || [])
      .filter(function (r) {
        return r.employeeId === employee.id && utils.isDateInRange(r.date, startDate, endDate);
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });
    const ratingByDate = {};
    ratings.forEach(function (r) {
      ratingByDate[r.date] = r;
    });

    const bonuses = (state.bonuses || [])
      .filter(function (b) {
        return b.employeeId === employee.id && utils.isDateInRange(b.date, startDate, endDate);
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });

    const penalties = (state.penalties || [])
      .filter(function (p) {
        return p.employeeId === employee.id && utils.isDateInRange(p.date, startDate, endDate);
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });

    const advances = (state.advances || [])
      .filter(function (a) {
        return a.employeeId === employee.id && utils.isDateInRange(a.date, startDate, endDate);
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });

    let totalRevenue = 0;
    let totalTip = 0;
    let paidTip = 0;
    let workingDays = 0;
    let offDays = 0;
    let noDataDays = 0;

    const allDates = utils.enumerateDatesISO(startDate, endDate);
    let totalOffDeduction = 0;
    let offDeductDaysCount = 0;
    let holidayOffDays = 0;

    let baseRev = 0;
    let sundayExtraRev = 0;
    let holidayExtraRev = 0;
    let otherExtraRev = 0;
    let workedSundaysCount = 0;
    let extraSundaysCount = 0;
    let extraHolidaysCount = 0;
    let overtimeDaysCount = 0;

    const dailyBreakdown = allDates.map(function (date) {
      const entry = entryByDate[date] || null;
      const ratingObj = ratingByDate[date] || null;
      const dayBonuses = bonuses.filter(function (b) { return b.date === date; });
      const dayPenalties = penalties.filter(function (p) { return p.date === date; });
      const dayAdvances = advances.filter(function (a) { return a.date === date; });
      const hasCheckIn = attendanceInDateSet.has(date);

      let status = 'nodata';
      let rev = 0;
      let tip = 0;
      let offDayRefRevenue = 0;
      let note = '';
      let isOvertimeDay = false;
      let isAutoOff = false;
      let autoOffReason = '';
      let offDeduct = false;
      let offDeductAmount = 0;
      const isHolidayDate = Boolean(getEffectiveHolidayName(date, state));

      const hasAdvance = dayAdvances.some(function (a) {
        return Math.max(0, Math.trunc(Number(a.amount) || 0)) > 0;
      });
      const hasManualWorkOverride = hasAttendanceWorkOverride(date, employee.id, entry, state);

      if (entry) {
        note = entry.note || '';
        tip = Math.max(0, Math.trunc(Number(entry.tip) || 0));
        if (entry.isOffDay === true || entry.is_off_day === true) {
          status = 'off';
          offDays++;
          if (isHolidayDate) {
            holidayOffDays++;
          } else if (isEntryOffDeductEnabledCalc(entry)) {
            offDeduct = true;
            const amt = resolveEntryOffDeductAmountCalc(entry, baseSalary, allowedSundaysOff);
            offDeductAmount = amt;
            totalOffDeduction += amt;
            offDeductDaysCount++;
          }
          if (entry.revenue !== null && entry.revenue !== undefined) {
            offDayRefRevenue = Math.max(0, Math.trunc(Number(entry.revenue) || 0));
          }
          if (tip > 0) {
            totalTip += tip;
            if (paidTipDateSet.has(date)) paidTip += tip;
          }
        } else {
          if (!isHolidayDate && isEntryOffDeductEnabledCalc(entry)) {
            offDeduct = true;
            const amt = resolveEntryOffDeductAmountCalc(entry, baseSalary, allowedSundaysOff);
            offDeductAmount = amt;
            totalOffDeduction += amt;
            offDeductDaysCount++;
          }
          const hasPositiveRev =
            entry.revenue !== null && entry.revenue !== undefined && Number(entry.revenue) > 0;
          if (hasCheckIn || hasPositiveRev || tip > 0 || hasAdvance) {
            status = 'worked';
            rev = Math.max(0, Math.trunc(Number(entry.revenue) || 0));
            isOvertimeDay = entry.isOvertimeDay === true;
            totalRevenue += rev;
            totalTip += tip;
            if (tip > 0 && paidTipDateSet.has(date)) paidTip += tip;
            workingDays++;
            if (isOvertimeDay) {
              overtimeDaysCount++;
              const dayType = classifyPayrollDayType(date, state);
              if (dayType === 'sunday') {
                workedSundaysCount++;
                extraSundaysCount++;
                sundayExtraRev += rev;
              } else if (dayType === 'holiday') {
                extraHolidaysCount++;
                holidayExtraRev += rev;
              } else {
                otherExtraRev += rev;
              }
            } else {
              baseRev += rev;
            }
          } else {
            const effHoliday = getEffectiveHolidayName(date, state);
            const hOverrides =
              state && state.holidayOffOverrides && Array.isArray(state.holidayOffOverrides[date])
                ? state.holidayOffOverrides[date]
                : [];
            if (effHoliday && employee.id && hOverrides.indexOf(employee.id) === -1) {
              status = 'off';
              isAutoOff = true;
              autoOffReason = 'holiday';
              offDays++;
              holidayOffDays++;
            } else {
              noDataDays++;
            }
          }
        }
      } else if (hasCheckIn || hasAdvance) {
        status = 'worked';
        workingDays++;
      } else {
        const effHoliday = getEffectiveHolidayName(date, state);
        const hOverrides =
          state && state.holidayOffOverrides && Array.isArray(state.holidayOffOverrides[date])
            ? state.holidayOffOverrides[date]
            : [];
        if (effHoliday && employee.id && hOverrides.indexOf(employee.id) === -1) {
          status = 'off';
          isAutoOff = true;
          autoOffReason = 'holiday';
          offDays++;
          holidayOffDays++;
        } else {
          noDataDays++;
        }
      }

      const starsVal = ratingObj ? Math.trunc(Number(ratingObj.stars) || 0) : null;

      return {
        date: date,
        status: status, // 'worked' | 'off' | 'nodata'
        isAutoOff: isAutoOff,
        autoOffReason: autoOffReason,
        offDeduct: offDeduct,
        offDeductAmount: offDeductAmount,
        isOvertimeDay: isOvertimeDay,
        isSalonClosed: closedSet.has(date),
        revenue: rev,
        offDayRefRevenue: offDayRefRevenue,
        tip: tip,
        rating: reviewEnabled && starsVal >= 1 && starsVal <= 5 ? starsVal : null,
        ratingNote: reviewEnabled && ratingObj ? ratingObj.note || '' : '',
        hasEntry: !!entry,
        entryId: entry ? entry.id : null,
        note: note,
        bonusTotal: dayBonuses.reduce(function (s, x) { return s + Math.max(0, Math.trunc(Number(x.amount) || 0)); }, 0),
        penaltyTotal: dayPenalties.reduce(function (s, x) { return s + normalizePenaltyItem(x).employeePenalty; }, 0),
        advanceTotal: dayAdvances.reduce(function (s, x) { return s + Math.max(0, Math.trunc(Number(x.amount) || 0)); }, 0),
        bonuses: dayBonuses,
        penalties: dayPenalties,
        advances: dayAdvances
      };
    });

    const totalBonus = bonuses.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);
    const totalPenaltyAmount = penalties.reduce(function (s, x) {
      return s + normalizePenaltyItem(x).fineAmount;
    }, 0);
    const totalPenaltyWaived = penalties.reduce(function (s, x) {
      return s + normalizePenaltyItem(x).waivedAmount;
    }, 0);
    const totalPenalty = penalties.reduce(function (s, x) {
      return s + normalizePenaltyItem(x).employeePenalty;
    }, 0);
    const totalAdvance = advances.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);

    let badRatingCount = 0;
    let goodRatingCount = 0;
    let mode2BadRatingCount = 0;
    let starBonusTotal = 0;
    let starPenaltyTotal = 0;
    let goodReviewBonusEarned = 0;
    let reviewBonusEligible = false;

    if (reviewEnabled) {
      let lowestPenaltyStar = null;
      let lowestPenaltyAmount = 0;
      let highestBonusStar = null;
      let highestBonusAmount = 0;
      ratings.forEach(function (r) {
        const s = Math.trunc(Number(r.stars) || 0);
        if (s < 1 || s > 5) return;
        const rule = starRules[String(s)] || { type: 'none', amount: 0 };
        if (mode1.enabled) {
          if (rule.type === 'penalty') {
            badRatingCount++;
            if (mode1.penaltyMode === 'once') {
              if (lowestPenaltyStar === null || s < lowestPenaltyStar) {
                lowestPenaltyStar = s;
                lowestPenaltyAmount = rule.amount;
              }
            } else {
              starPenaltyTotal += rule.amount;
            }
          } else if (rule.type === 'bonus') {
            goodRatingCount++;
            if (mode1.bonusMode === 'once') {
              if (highestBonusStar === null || s > highestBonusStar) {
                highestBonusStar = s;
                highestBonusAmount = rule.amount;
              }
            } else {
              starBonusTotal += rule.amount;
            }
          }
        }
        if (mode2.enabled && s >= mode2.excludeMin && s <= mode2.excludeMax) {
          mode2BadRatingCount++;
        }
      });
      if (mode1.enabled) {
        if (mode1.penaltyMode === 'once' && lowestPenaltyStar !== null) {
          starPenaltyTotal = lowestPenaltyAmount;
        }
        if (mode1.bonusMode === 'once' && highestBonusStar !== null) {
          starBonusTotal = highestBonusAmount;
        }
      }
      if (mode2.enabled) {
        reviewBonusEligible = mode2BadRatingCount === 0;
        goodReviewBonusEarned = reviewBonusEligible ? mode2.bonusAmount : 0;
      }
    }

    const reviewBonus = goodReviewBonusEarned + starBonusTotal;
    const reviewPenalty = starPenaltyTotal;
    const reviewNet = reviewBonus - reviewPenalty;

    // Mục 4 formula (exact, unified rounding rule with overtime days)
    baseRev = Math.max(0, Number(baseRev) || 0);
    sundayExtraRev = Math.max(0, Number(sundayExtraRev) || 0);
    holidayExtraRev = Math.max(0, Number(holidayExtraRev) || 0);
    otherExtraRev = Math.max(0, Number(otherExtraRev) || 0);
    const extraRev = Math.max(0, Number(sundayExtraRev + holidayExtraRev + otherExtraRev) || 0);
    const totalAllRev = Math.max(0, Number(baseRev + extraRev) || 0);

    let revenueSalary = 0;
    let formulaMode = 'base'; // 'base' | 'split'
    if (baseRev / 2 > baseSalary) {
      revenueSalary = Math.max(0, Number(applySplitRounding(totalAllRev, roundingMode)) || 0);
      formulaMode = 'split';
    } else {
      revenueSalary = Math.max(
        0,
        Number(baseSalary + applySplitRounding(extraRev, roundingMode)) || 0
      );
      formulaMode = 'base';
    }

    const unpaidTip = Math.max(0, totalTip - paidTip);

    // Tip belongs 100% to employee, never split, never included in owner revenue share.
    // Only unpaidTip is added to netPay; shop salary cost counts Revenue Salary + Custom/Other Bonuses + net Review adjustment.
    // supportAmount is added to employee netPay and counted once in Salon operating expenses (not in shopSalaryCost).
    const netPay =
      revenueSalary +
      unpaidTip +
      totalBonus +
      reviewNet +
      supportAmount -
      totalPenalty -
      totalOffDeduction -
      totalAdvance;
    const shopSalaryCost = revenueSalary + totalBonus + reviewNet;
    const ownerRemaining = totalRevenue - shopSalaryCost;

    // Cashflow distinction (Tạm ứng không trừ 2 lần; tách biệt Tip với doanh thu của chủ)
    const shopPayBeforeTip = netPay - unpaidTip;
    const cashBeforeSettlement = totalRevenue - totalAdvance;
    const cashAfterSettlement = cashBeforeSettlement - (shopSalaryCost - totalAdvance); // == ownerRemaining

    return {
      isSnapshot: false,
      snapshotId: null,
      status: 'open',
      employeeId: employee.id,
      employeeName: employee.name,
      startDate: startDate,
      endDate: endDate,
      baseSalary: baseSalary,
      splitThreshold: splitThreshold,
      roundingMode: roundingMode,
      formulaMode: formulaMode,
      totalRevenue: totalRevenue,
      totalTip: totalTip,
      paidTip: paidTip,
      unpaidTip: unpaidTip,
      revenueSalary: revenueSalary,
      totalBonus: totalBonus,
      reviewEnabled: reviewEnabled,
      reviewBonusConfig: reviewBonusConfig,
      goodReviewBonusEarned: goodReviewBonusEarned,
      starBonusTotal: starBonusTotal,
      starPenaltyTotal: starPenaltyTotal,
      reviewBonus: reviewBonus,
      reviewPenalty: reviewPenalty,
      reviewNet: reviewNet,
      reviewBonusEligible: reviewBonusEligible,
      badRatingCount: badRatingCount,
      goodRatingCount: goodRatingCount,
      mode2BadRatingCount: mode2BadRatingCount,
      reviewMode1: mode1,
      reviewMode2: mode2,
      totalPenalty: totalPenalty,
      totalPenaltyAmount: totalPenaltyAmount,
      totalPenaltyWaived: totalPenaltyWaived,
      totalOffDeduction: totalOffDeduction,
      offDeductDaysCount: offDeductDaysCount,
      holidayOffDays: holidayOffDays,
      nonHolidayOffDays: Math.max(0, offDays - holidayOffDays),
      totalAdvance: totalAdvance,
      supportAmount: supportAmount,
      supportLabel: supportLabel,
      isResigned: Boolean(employee.isHidden),
      netPay: netPay,
      ownerRemaining: ownerRemaining,
      shopSalaryCost: shopSalaryCost,
      shopPayBeforeTip: shopPayBeforeTip,
      cashBeforeSettlement: cashBeforeSettlement,
      cashAfterSettlement: cashAfterSettlement,
      workingDays: workingDays,
      offDays: offDays,
      noDataDays: noDataDays,
      totalPeriodDays: allDates.length,
      allowedSundaysOff: allowedSundaysOff,
      workedSundaysCount: workedSundaysCount,
      extraSundaysCount: extraSundaysCount,
      extraHolidaysCount: extraHolidaysCount,
      overtimeDaysCount: overtimeDaysCount,
      baseRev: baseRev,
      sundayExtraRev: sundayExtraRev,
      holidayExtraRev: holidayExtraRev,
      otherExtraRev: otherExtraRev,
      extraRev: extraRev,
      bonuses: bonuses.map(function (b) { return Object.assign({}, b); }),
      penalties: penalties.map(function (p) { return Object.assign({}, p); }),
      advances: advances.map(function (a) { return Object.assign({}, a); }),
      ratings: reviewEnabled ? ratings.map(function (r) { return Object.assign({}, r); }) : [],
      dailyBreakdown: dailyBreakdown,
      lockedAt: null,
      paidAt: null
    };
  }

  function getLockedPeriodForDate(employeeId, date, closedPeriods) {
    if (!closedPeriods || !date) return null;
    for (let i = 0; i < closedPeriods.length; i++) {
      const p = closedPeriods[i];
      if (
        p.employeeId === employeeId &&
        (p.status === 'locked' || p.status === 'paid') &&
        utils.isDateInRange(date, p.startDate, p.endDate)
      ) {
        return p;
      }
    }
    return null;
  }

  function findClosedPeriodExact(employeeId, startDate, endDate, closedPeriods) {
    if (!closedPeriods) return null;
    for (let i = 0; i < closedPeriods.length; i++) {
      const p = closedPeriods[i];
      if (
        p.employeeId === employeeId &&
        p.startDate === startDate &&
        p.endDate === endDate &&
        (p.status === 'locked' || p.status === 'paid')
      ) {
        return p;
      }
    }
    return null;
  }

  function findOverlappingLockedPeriod(employeeId, startDate, endDate, closedPeriods) {
    if (!closedPeriods) return null;
    for (let i = 0; i < closedPeriods.length; i++) {
      const p = closedPeriods[i];
      if (p.employeeId === employeeId && (p.status === 'locked' || p.status === 'paid')) {
        if (startDate <= p.endDate && endDate >= p.startDate) {
          return p;
        }
      }
    }
    return null;
  }

  function isLockedSnapshot(p) {
    return Boolean(p && (p.status === 'locked' || p.status === 'paid'));
  }

  /**
   * Cash Flow Method 1 (Dòng tiền thực chi):
   * Attribute a locked/paid snapshot to the calendar month of its settlement/endDate
   * (falling back to startDate), without prorating daily entries across months.
   */
  function getSnapshotMonthKey(snap) {
    if (!snap) return '';
    const ref =
      typeof snap.endDate === 'string' && snap.endDate.length >= 7
        ? snap.endDate
        : typeof snap.startDate === 'string' && snap.startDate.length >= 7
        ? snap.startDate
        : '';
    return ref ? ref.slice(0, 7) : '';
  }

  /**
   * Safely hydrate a frozen snapshot with safe defaults for legacy records
   * so missing fields never produce undefined/null/NaN crashes.
   */
  function normalizeLockedSnapshot(snap, state) {
    if (!snap || typeof snap !== 'object') return null;
    const baseSal = Math.max(0, Math.trunc(Number(snap.baseSalary) || 0));
    const totalRev = Math.max(0, Math.trunc(Number(snap.totalRevenue) || 0));
    const revSal = Math.max(0, Math.trunc(Number(snap.revenueSalary) || 0));
    const totalTip = Math.max(0, Math.trunc(Number(snap.totalTip) || 0));
    const paidTip = Math.max(0, Math.trunc(Number(snap.paidTip) || 0));
    const unpaidTip =
      snap.unpaidTip !== undefined && snap.unpaidTip !== null
        ? Math.max(0, Math.trunc(Number(snap.unpaidTip) || 0))
        : Math.max(0, totalTip - paidTip);
    const totalBonus = Math.max(0, Math.trunc(Number(snap.totalBonus) || 0));
    const rbSnap = Math.max(0, Math.trunc(Number(snap.reviewBonus) || 0));
    const rpSnap = Math.max(0, Math.trunc(Number(snap.reviewPenalty) || 0));
    const rNetSnap =
      snap.reviewNet !== undefined && snap.reviewNet !== null
        ? Math.trunc(Number(snap.reviewNet) || 0)
        : rbSnap - rpSnap;
    const totalPenalty = Math.max(0, Math.trunc(Number(snap.totalPenalty) || 0));
    const totalPenaltyAmount =
      snap.totalPenaltyAmount !== undefined && snap.totalPenaltyAmount !== null
        ? Math.max(0, Math.trunc(Number(snap.totalPenaltyAmount) || 0))
        : totalPenalty;
    const totalPenaltyWaived = Math.min(
      Math.max(0, Math.trunc(Number(snap.totalPenaltyWaived) || 0)),
      totalPenaltyAmount
    );
    const totalAdvance = Math.max(0, Math.trunc(Number(snap.totalAdvance) || 0));
    const supportAmount = Math.max(0, Math.trunc(Number(snap.supportAmount) || 0));
    const supportLabel =
      typeof snap.supportLabel === 'string' && snap.supportLabel.trim()
        ? snap.supportLabel.trim()
        : getSupportLabel(state);
    // Backward compatibility for legacy closedPeriods snapshots that stored ZUS
    const totalZus = Math.max(0, Math.trunc(Number(snap.totalZus) || 0));
    const zusSalon = Math.max(0, Math.trunc(Number(snap.zusSalon) || 0));
    const zusEmployee =
      snap.zusEmployee !== undefined && snap.zusEmployee !== null
        ? Math.max(0, Math.trunc(Number(snap.zusEmployee) || 0))
        : totalZus;
    const zusLabel =
      typeof snap.zusLabel === 'string' && snap.zusLabel.trim()
        ? snap.zusLabel.trim()
        : 'ZUS';
    const netPay = Math.trunc(Number(snap.netPay) || 0);
    const shopSalaryCost =
      snap.shopSalaryCost !== undefined && snap.shopSalaryCost !== null
        ? Math.trunc(Number(snap.shopSalaryCost) || 0)
        : revSal + totalBonus + rNetSnap;
    const ownerRemaining =
      snap.ownerRemaining !== undefined && snap.ownerRemaining !== null
        ? Math.trunc(Number(snap.ownerRemaining) || 0)
        : totalRev - shopSalaryCost;

    return Object.assign(
      {
        reviewEnabled: isReviewFeatureEnabled(state),
        reviewBonusConfig: 0,
        reviewBonusEligible: false,
        badRatingCount: 0,
        goodRatingCount: 0,
        mode2BadRatingCount: 0,
        workingDays: 0,
        offDays: 0,
        noDataDays: 0,
        totalPeriodDays: 0,
        bonuses: [],
        penalties: [],
        advances: [],
        zusEntries: [],
        ratings: [],
        dailyBreakdown: []
      },
      snap,
      {
        isSnapshot: true,
        snapshotId: snap.id || snap.snapshotId || null,
        employeeName:
          typeof snap.employeeName === 'string' && snap.employeeName.trim()
            ? snap.employeeName
            : 'Nhân viên',
        baseSalary: baseSal,
        splitThreshold:
          snap.splitThreshold !== undefined && snap.splitThreshold !== null
            ? Math.max(0, Math.trunc(Number(snap.splitThreshold) || 0))
            : baseSal * 2,
        roundingMode: snap.roundingMode || 'floor',
        formulaMode: snap.formulaMode || 'base',
        totalRevenue: totalRev,
        totalTip: totalTip,
        paidTip: paidTip,
        unpaidTip: unpaidTip,
        revenueSalary: revSal,
        totalBonus: totalBonus,
        reviewBonus: rbSnap,
        reviewPenalty: rpSnap,
        reviewNet: rNetSnap,
        totalPenalty: totalPenalty,
        totalPenaltyAmount: totalPenaltyAmount,
        totalPenaltyWaived: totalPenaltyWaived,
        totalOffDeduction: Math.max(0, Math.trunc(Number(snap.totalOffDeduction) || 0)),
        offDeductDaysCount: Math.max(0, Math.trunc(Number(snap.offDeductDaysCount) || 0)),
        totalAdvance: totalAdvance,
        supportAmount: supportAmount,
        supportLabel: supportLabel,
        totalZus: totalZus,
        zusSalon: zusSalon,
        zusEmployee: zusEmployee,
        zusLabel: zusLabel,
        isResigned: Boolean(snap.isResigned),
        requiredSundays: Math.max(0, Math.trunc(Number(snap.requiredSundays) || 0)),
        workedSundaysCount: Math.max(0, Math.trunc(Number(snap.workedSundaysCount) || 0)),
        extraSundaysCount: Math.max(0, Math.trunc(Number(snap.extraSundaysCount) || 0)),
        extraHolidaysCount: Math.max(0, Math.trunc(Number(snap.extraHolidaysCount) || 0)),
        overtimeDaysCount: Math.max(0, Math.trunc(Number(snap.overtimeDaysCount) || 0)),
        baseRev: Math.max(0, Math.trunc(Number(snap.baseRev) || 0)),
        otherExtraRev: Math.max(0, Math.trunc(Number(snap.otherExtraRev) || 0)),
        extraRev: Math.max(0, Math.trunc(Number(snap.extraRev) || 0)),
        netPay: netPay,
        shopSalaryCost: shopSalaryCost,
        ownerRemaining: ownerRemaining,
        shopPayBeforeTip:
          snap.shopPayBeforeTip !== undefined && snap.shopPayBeforeTip !== null
            ? Math.trunc(Number(snap.shopPayBeforeTip) || 0)
            : netPay - unpaidTip
      }
    );
  }

  function getActivePeriodSummary(employee, state) {
    const snap = findClosedPeriodExact(
      employee.id,
      employee.periodStart,
      employee.periodEnd,
      state.closedPeriods
    );
    if (snap) {
      return normalizeLockedSnapshot(snap, state);
    }
    return calculateEmployeePayroll(employee, employee.periodStart, employee.periodEnd, state);
  }

  function hasEmployeeDataInPeriod(empId, startDate, endDate, state) {
    if (!empId || !startDate || !endDate || !state) return false;
    const inRange = function (d) {
      return d && utils.isDateInRange(d, startDate, endDate);
    };
    if (
      (state.dailyEntries || []).some(function (x) {
        if (x.employeeId !== empId || !inRange(x.date)) return false;
        if (x.salonClosedAuto && (x.revenue === null || x.revenue === undefined) && !(x.tip > 0)) {
          return false;
        }
        return true;
      })
    ) {
      return true;
    }
    if ((state.bonuses || []).some(function (x) { return x.employeeId === empId && inRange(x.date); })) return true;
    if ((state.penalties || []).some(function (x) { return x.employeeId === empId && inRange(x.date); })) return true;
    if ((state.advances || []).some(function (x) { return x.employeeId === empId && inRange(x.date); })) return true;
    if (getPeriodSupportAmount(empId, startDate, endDate, state) > 0) return true;
    if ((state.ratings || []).some(function (x) { return x.employeeId === empId && inRange(x.date); })) return true;
    if (
      (state.closedPeriods || []).some(function (p) {
        return p.employeeId === empId && p.startDate && p.endDate && p.startDate <= endDate && p.endDate >= startDate;
      })
    ) {
      return true;
    }
    return false;
  }

  function getEmployeesForPeriod(startDate, endDate, state) {
    const allEmps = (state && Array.isArray(state.employees) ? state.employees : []);
    return allEmps.filter(function (e) {
      return !e.isHidden || hasEmployeeDataInPeriod(e.id, startDate, endDate, state);
    });
  }

  /**
   * Cash Flow Method 1 (Dòng tiền thực chi) monthly summary collector:
   * - Locked/paid snapshots whose settlement month matches `ym` are read directly (immutable).
   * - Open employees without a locked snapshot in `ym` are computed live only if they belong to `ym`
   *   (have data in [startDate, endDate], active period in `ym`, or active in current month).
   */
  function getMonthlySummariesForMonth(year, month, state) {
    state = state && typeof state === 'object' ? state : {};
    const y = Math.trunc(Number(year));
    const m = Math.max(1, Math.min(12, Math.trunc(Number(month))));
    const ym = y + '-' + (m < 10 ? '0' + m : String(m));
    const lastDay = new Date(y, m, 0).getDate();
    const startDate = ym + '-01';
    const endDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));
    const todayMonthKey = utils.todayISO().slice(0, 7);

    const summaries = [];
    const lockedEmpIds = new Set();

    (Array.isArray(state.closedPeriods) ? state.closedPeriods : []).forEach(function (p) {
      if (!isLockedSnapshot(p)) return;
      if (getSnapshotMonthKey(p) !== ym) return;
      const norm = normalizeLockedSnapshot(p, state);
      if (!norm) return;
      summaries.push(norm);
      if (norm.employeeId) lockedEmpIds.add(norm.employeeId);
    });

    const allEmps = Array.isArray(state.employees) ? state.employees : [];
    const isTodayMonth = ym === todayMonthKey;
    allEmps.forEach(function (emp) {
      if (!emp || !emp.id || lockedEmpIds.has(emp.id)) return;
      const isActivePeriodInMonth =
        !emp.isHidden &&
        ((typeof emp.periodEnd === 'string' && emp.periodEnd.slice(0, 7) === ym) ||
          (typeof emp.periodStart === 'string' && emp.periodStart.slice(0, 7) === ym));
      const hasData = hasEmployeeDataInPeriod(emp.id, startDate, endDate, state);
      if (hasData || isActivePeriodInMonth || (isTodayMonth && !emp.isHidden)) {
        summaries.push(calculateEmployeePayroll(emp, startDate, endDate, state));
      }
    });

    return {
      year: y,
      month: m,
      monthKey: ym,
      startDate: startDate,
      endDate: endDate,
      summaries: summaries
    };
  }

  function calculateMonthlyAggregates(state) {
    state = state && typeof state === 'object' ? state : {};
    const allEmps = Array.isArray(state.employees) ? state.employees : [];
    const validEmpIds = new Set(
      allEmps.map(function (emp) {
        return emp.id;
      })
    );
    const monthSet = new Set();
    (state.dailyEntries || []).forEach(function (e) {
      if (e.employeeId && validEmpIds.has(e.employeeId) && e.date && e.date.length >= 7) {
        monthSet.add(e.date.slice(0, 7));
      }
    });
    (state.bonuses || []).forEach(function (b) {
      if (b.employeeId && validEmpIds.has(b.employeeId) && b.date && b.date.length >= 7) {
        monthSet.add(b.date.slice(0, 7));
      }
    });
    (state.penalties || []).forEach(function (p) {
      if (p.employeeId && validEmpIds.has(p.employeeId) && p.date && p.date.length >= 7) {
        monthSet.add(p.date.slice(0, 7));
      }
    });
    (state.advances || []).forEach(function (a) {
      if (a.employeeId && validEmpIds.has(a.employeeId) && a.date && a.date.length >= 7) {
        monthSet.add(a.date.slice(0, 7));
      }
    });
    if (state.periodSupports && typeof state.periodSupports === 'object') {
      Object.keys(state.periodSupports).forEach(function (k) {
        const amt = Math.max(0, Math.trunc(Number(state.periodSupports[k]) || 0));
        if (amt <= 0) return;
        const parts = String(k).split('__');
        if (parts.length === 3 && validEmpIds.has(parts[0]) && parts[2] && parts[2].length >= 7) {
          monthSet.add(parts[2].slice(0, 7));
        }
      });
    }
    (state.closedPeriods || []).forEach(function (c) {
      if (isLockedSnapshot(c)) {
        const snapYm = getSnapshotMonthKey(c);
        if (snapYm) monthSet.add(snapYm);
      } else if (c && c.employeeId && validEmpIds.has(c.employeeId) && c.startDate && c.startDate.length >= 7) {
        monthSet.add(c.startDate.slice(0, 7));
      }
    });
    if (state.salonDailyFinance && typeof state.salonDailyFinance === 'object') {
      Object.keys(state.salonDailyFinance).forEach(function (iso) {
        const rec = state.salonDailyFinance[iso];
        if (iso && iso.length >= 7 && rec && (rec.cash !== null && rec.cash !== undefined || rec.card !== null && rec.card !== undefined)) {
          monthSet.add(iso.slice(0, 7));
        }
      });
    }
    if (state.salonCashCollections && typeof state.salonCashCollections === 'object') {
      Object.keys(state.salonCashCollections).forEach(function (ym) {
        if (/^\d{4}-\d{2}$/.test(ym) && Array.isArray(state.salonCashCollections[ym]) && state.salonCashCollections[ym].length > 0) {
          monthSet.add(ym);
        }
      });
    }
    if (state.salonExpenses && typeof state.salonExpenses === 'object') {
      Object.keys(state.salonExpenses).forEach(function (ym) {
        if (/^\d{4}-\d{2}$/.test(ym) && Array.isArray(state.salonExpenses[ym])) {
          const hasAmount = state.salonExpenses[ym].some(function (it) {
            return Math.max(0, Math.trunc(Number(it && it.amount) || 0)) > 0;
          });
          if (hasAmount) monthSet.add(ym);
        }
      });
    }

    const months = Array.from(monthSet).sort();
    return months.map(function (ym) {
      const parts = ym.split('-');
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const lastDay = new Date(year, month, 0).getDate();
      const startDate = ym + '-01';
      const endDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));

      let totalRevenue = 0;
      let totalTip = 0;
      let totalSalary = 0;
      let totalBonus = 0;
      let totalReviewBonus = 0;
      let totalReviewPenalty = 0;
      let totalReviewNet = 0;
      let totalPenalty = 0;
      let totalPenaltyWaived = 0;
      let totalAdvance = 0;
      let totalEmployeeSupport = 0;
      let legacyZusSalonSupport = 0;
      const legacyZusByEmp = {};
      let totalNetPay = 0;
      let totalOwnerRemaining = 0;

      const monthData = getMonthlySummariesForMonth(year, month, state);
      monthData.summaries.forEach(function (summary) {
        const rb = Math.max(0, Math.trunc(Number(summary.reviewBonus) || 0));
        const rp = Math.max(0, Math.trunc(Number(summary.reviewPenalty) || 0));
        const rNet = summary.reviewNet !== undefined ? Math.trunc(Number(summary.reviewNet) || 0) : rb - rp;
        totalRevenue += Math.max(0, Math.trunc(Number(summary.totalRevenue) || 0));
        totalTip += Math.max(0, Math.trunc(Number(summary.totalTip) || 0));
        totalSalary += Math.max(0, Math.trunc(Number(summary.revenueSalary) || 0));
        totalBonus += Math.max(0, Math.trunc(Number(summary.totalBonus) || 0));
        totalReviewBonus += rb;
        totalReviewPenalty += rp;
        totalReviewNet += rNet;
        totalPenalty += Math.max(0, Math.trunc(Number(summary.totalPenalty) || 0));
        totalPenaltyWaived += Math.max(0, Math.trunc(Number(summary.totalPenaltyWaived) || 0));
        totalAdvance += Math.max(0, Math.trunc(Number(summary.totalAdvance) || 0));
        totalEmployeeSupport += Math.max(0, Math.trunc(Number(summary.supportAmount) || 0));
        if (summary.isSnapshot) {
          const legZus = Math.max(0, Math.trunc(Number(summary.zusSalon) || 0));
          if (legZus > 0) {
            const ek = summary.employeeId || ('_row_' + Math.random());
            legacyZusByEmp[ek] = Math.max(legacyZusByEmp[ek] || 0, legZus);
          }
        }
        totalNetPay += Math.trunc(Number(summary.netPay) || 0);
        totalOwnerRemaining += Math.trunc(Number(summary.ownerRemaining) || 0);
      });
      Object.keys(legacyZusByEmp).forEach(function (k) {
        legacyZusSalonSupport += legacyZusByEmp[k];
      });

      const expenses = getSalonExpensesForMonth(state, ym);
      const manualExpensesTotal = expenses.reduce(function (s, item) {
        return s + Math.max(0, Math.trunc(Number(item.amount) || 0));
      }, 0);
      const dailyExpSummary = getSalonDailyExpensesForMonth(state, ym);
      const totalOperatingExpenses =
        manualExpensesTotal + dailyExpSummary.total + totalEmployeeSupport + legacyZusSalonSupport;
      const fin = calculateSalonMonthlyFinanceStats(year, month, state);
      const totalAllBonus = totalBonus + totalReviewNet;
      const totalEmployeeCost = totalSalary + totalAllBonus;
      const salonNetIncome =
        totalRevenue - totalEmployeeCost - totalOperatingExpenses;

      return {
        year: year,
        month: month,
        monthKey: ym,
        label: parts[1] + '/' + parts[0],
        totalRevenue: totalRevenue,
        totalTip: totalTip,
        totalSalary: totalSalary,
        totalBonus: totalBonus,
        totalReviewBonus: totalReviewBonus,
        totalReviewPenalty: totalReviewPenalty,
        totalReviewNet: totalReviewNet,
        totalAllBonus: totalAllBonus,
        totalEmployeeCost: totalEmployeeCost,
        totalPenalty: totalPenalty,
        totalPenaltyWaived: totalPenaltyWaived,
        totalAdvance: totalAdvance,
        totalEmployeeSupport: totalEmployeeSupport,
        totalNetPay: totalNetPay,
        totalOwnerRemaining: totalOwnerRemaining,
        totalOperatingExpenses: totalOperatingExpenses,
        totalCashCollected: fin.totalCashCollected,
        totalSalonCard: fin.totalSalonCard,
        salonNetIncome: salonNetIncome
      };
    });
  }

  /**
   * Strict JSON backup validator before restore. Supports flexible employee count (>= 1).
   */
  function validateBackupPayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, error: 'Tệp JSON không phải đối tượng dữ liệu hợp lệ.' };
    }
    if (!Array.isArray(payload.employees) || payload.employees.length < 1) {
      return { valid: false, error: 'Danh sách nhân viên phải có ít nhất 1 nhân viên.' };
    }
    for (let i = 0; i < payload.employees.length; i++) {
      const emp = payload.employees[i];
      if (!emp || typeof emp.id !== 'string' || !emp.id.trim()) {
        return { valid: false, error: 'Nhân viên thứ ' + (i + 1) + ' thiếu mã định danh id.' };
      }
      if (typeof emp.name !== 'string' || !emp.name.trim()) {
        return { valid: false, error: 'Nhân viên thứ ' + (i + 1) + ' thiếu tên.' };
      }
      if (!Number.isInteger(emp.baseSalary) || emp.baseSalary < 0) {
        return {
          valid: false,
          error: 'Lương cứng của ' + emp.name + ' phải là số nguyên không âm.'
        };
      }
      if (!utils.parseISODate(emp.periodStart) || !utils.parseISODate(emp.periodEnd)) {
        return {
          valid: false,
          error: 'Kỳ tính lương của ' + emp.name + ' có ngày không hợp lệ.'
        };
      }
    }

    const requiredArrays = [
      'dailyEntries',
      'bonuses',
      'penalties',
      'advances',
      'closedPeriods',
      'auditLogs'
    ];
    for (let i = 0; i < requiredArrays.length; i++) {
      const k = requiredArrays[i];
      if (!Array.isArray(payload[k])) {
        return { valid: false, error: 'Thiếu hoặc sai định dạng mảng dữ liệu: ' + k };
      }
    }
    if (payload.zus !== undefined && !Array.isArray(payload.zus)) {
      return { valid: false, error: 'Sai định dạng mảng dữ liệu: zus' };
    }

    for (let i = 0; i < payload.dailyEntries.length; i++) {
      const e = payload.dailyEntries[i];
      if (!e || typeof e.id !== 'string' || !e.employeeId || !utils.parseISODate(e.date)) {
        return { valid: false, error: 'Bản ghi doanh thu hàng ngày thứ ' + (i + 1) + ' không hợp lệ.' };
      }
      if (e.revenue !== null && e.revenue !== undefined && (!Number.isInteger(e.revenue) || e.revenue < 0)) {
        return { valid: false, error: 'Doanh thu ở bản ghi #' + e.id + ' phải là số nguyên không âm.' };
      }
      if (e.tip !== null && e.tip !== undefined && (!Number.isInteger(e.tip) || e.tip < 0)) {
        return { valid: false, error: 'Tiền tip ở bản ghi #' + e.id + ' phải là số nguyên không âm.' };
      }
      if (e.overtime !== null && e.overtime !== undefined && (!Number.isInteger(e.overtime) || e.overtime < 0)) {
        return { valid: false, error: 'Tiền làm thêm ở bản ghi #' + e.id + ' phải là số nguyên không âm.' };
      }
    }

    const itemCollections = [
      { key: 'bonuses', label: 'Thưởng' },
      { key: 'penalties', label: 'Phạt' },
      { key: 'advances', label: 'Tạm ứng' }
    ];
    for (let c = 0; c < itemCollections.length; c++) {
      const col = payload[itemCollections[c].key];
      for (let i = 0; i < col.length; i++) {
        const item = col[i];
        if (
          !item ||
          typeof item.id !== 'string' ||
          !item.employeeId ||
          !utils.parseISODate(item.date) ||
          !Number.isInteger(item.amount) ||
          item.amount < 0
        ) {
          return {
            valid: false,
            error: 'Khoản ' + itemCollections[c].label + ' thứ ' + (i + 1) + ' không hợp lệ.'
          };
        }
      }
    }

    if (payload.overtimes !== undefined) {
      if (!Array.isArray(payload.overtimes)) {
        return { valid: false, error: 'Sai định dạng mảng dữ liệu: overtimes' };
      }
      for (let i = 0; i < payload.overtimes.length; i++) {
        const item = payload.overtimes[i];
        if (
          !item ||
          typeof item.id !== 'string' ||
          !item.employeeId ||
          !utils.parseISODate(item.date) ||
          !Number.isInteger(item.amount) ||
          item.amount < 0
        ) {
          return {
            valid: false,
            error: 'Khoản Làm thêm thứ ' + (i + 1) + ' không hợp lệ.'
          };
        }
      }
    }

    if (payload.ratings !== undefined) {
      if (!Array.isArray(payload.ratings)) {
        return { valid: false, error: 'Sai định dạng mảng dữ liệu: ratings' };
      }
      for (let i = 0; i < payload.ratings.length; i++) {
        const r = payload.ratings[i];
        if (
          !r ||
          typeof r.id !== 'string' ||
          !r.employeeId ||
          !utils.parseISODate(r.date) ||
          !Number.isInteger(r.stars) ||
          r.stars < 1 ||
          r.stars > 5
        ) {
          return { valid: false, error: 'Bản ghi đánh giá thứ ' + (i + 1) + ' không hợp lệ.' };
        }
      }
    }

    if (payload.salonClosedDays !== undefined) {
      if (!Array.isArray(payload.salonClosedDays)) {
        return { valid: false, error: 'Sai định dạng mảng dữ liệu: salonClosedDays' };
      }
      for (let i = 0; i < payload.salonClosedDays.length; i++) {
        if (!utils.parseISODate(payload.salonClosedDays[i])) {
          return { valid: false, error: 'Ngày salon đóng cửa thứ ' + (i + 1) + ' không hợp lệ.' };
        }
      }
    }

    if (payload.salonExpenses !== undefined) {
      if (
        !payload.salonExpenses ||
        typeof payload.salonExpenses !== 'object' ||
        Array.isArray(payload.salonExpenses)
      ) {
        return { valid: false, error: 'Sai định dạng dữ liệu chi phí salon: salonExpenses' };
      }
      const ymKeys = Object.keys(payload.salonExpenses);
      for (let k = 0; k < ymKeys.length; k++) {
        const ym = ymKeys[k];
        if (!/^\d{4}-\d{2}$/.test(ym) || !Array.isArray(payload.salonExpenses[ym])) {
          return { valid: false, error: 'Dữ liệu chi phí salon tháng ' + ym + ' không hợp lệ.' };
        }
        const list = payload.salonExpenses[ym];
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (
            !item ||
            typeof item.id !== 'string' ||
            typeof item.name !== 'string' ||
            !Number.isInteger(item.amount) ||
            item.amount < 0
          ) {
            return {
              valid: false,
              error: 'Khoản chi phí salon thứ ' + (i + 1) + ' của tháng ' + ym + ' không hợp lệ.'
            };
          }
        }
      }
    }

    if (payload.salonClosedOverrides !== undefined) {
      if (
        !payload.salonClosedOverrides ||
        typeof payload.salonClosedOverrides !== 'object' ||
        Array.isArray(payload.salonClosedOverrides)
      ) {
        return { valid: false, error: 'Sai định dạng dữ liệu: salonClosedOverrides' };
      }
    }

    if (payload.salonDailyFinance !== undefined) {
      if (
        !payload.salonDailyFinance ||
        typeof payload.salonDailyFinance !== 'object' ||
        Array.isArray(payload.salonDailyFinance)
      ) {
        return { valid: false, error: 'Sai định dạng dữ liệu TM/Thẻ salon: salonDailyFinance' };
      }
    }

    if (payload.salonCashCollections !== undefined) {
      if (
        !payload.salonCashCollections ||
        typeof payload.salonCashCollections !== 'object' ||
        Array.isArray(payload.salonCashCollections)
      ) {
        return { valid: false, error: 'Sai định dạng lịch sử thu tiền mặt: salonCashCollections' };
      }
    }

    if (payload.empTipPayments !== undefined) {
      if (
        !payload.empTipPayments ||
        typeof payload.empTipPayments !== 'object' ||
        Array.isArray(payload.empTipPayments)
      ) {
        return { valid: false, error: 'Sai định dạng lịch sử trả tiền bo: empTipPayments' };
      }
    }

    return { valid: true };
  }

  function getDefaultSalonExpenses(monthKey) {
    return [
      { id: 'exp_rent_' + monthKey, name: 'Tiền thuê lokal', amount: 0 },
      { id: 'exp_supply_' + monthKey, name: 'Tiền mua đồ', amount: 0 }
    ];
  }

  function getSalonExpensesForMonth(state, monthKey) {
    const map = state && state.salonExpenses;
    if (map && Array.isArray(map[monthKey])) {
      return map[monthKey].map(function (item) {
        return {
          id: item.id,
          name: typeof item.name === 'string' ? item.name : '',
          amount: Math.max(0, Math.trunc(Number(item.amount) || 0))
        };
      });
    }
    return getDefaultSalonExpenses(monthKey);
  }

  /**
   * Compute monthly Salon revenue, employee payout (excluding tips & advances),
   * operating expenses, and net profit/loss.
   * Formula:
   *   salonNetIncome = totalSalonRevenue - totalEmployeeCost - totalOperatingExpenses
   *   where totalEmployeeCost = totalEmployeeRevenueSalary + totalEmployeeOtherBonus + totalEmployeeReviewNet
   */
  function calculateSalonMonthlySummary(year, month, state) {
    state = state && typeof state === 'object' ? state : {};
    const monthData = getMonthlySummariesForMonth(year, month, state);
    const y = monthData.year;
    const m = monthData.month;
    const ym = monthData.monthKey;
    const startDate = monthData.startDate;
    const endDate = monthData.endDate;

    const allEmps = Array.isArray(state.employees) ? state.employees : [];
    const empById = {};
    allEmps.forEach(function (e) {
      if (e && e.id) empById[e.id] = e;
    });
    const reviewEnabled = isReviewFeatureEnabled(state);

    let totalSalonRevenue = 0;
    let totalEmployeeRevenueSalary = 0;
    let totalEmployeeReviewBonus = 0;
    let totalEmployeeReviewPenalty = 0;
    let totalEmployeeReviewNet = 0;
    let totalEmployeeOtherBonus = 0;
    let totalEmployeeColdPenalty = 0;
    let totalEmployeeColdPenaltyAmount = 0;
    let totalEmployeeColdPenaltyWaived = 0;
    let totalEmployeeSupport = 0;
    let legacyZusSalonSupport = 0;
    const legacyZusByEmp = {};

    const employeeRows = monthData.summaries.map(function (summary) {
      const empObj = summary.employeeId ? empById[summary.employeeId] : null;
      const revenue = Math.max(0, Math.trunc(Number(summary.totalRevenue) || 0));
      const revenueSalary = Math.max(0, Math.trunc(Number(summary.revenueSalary) || 0));
      const reviewBonus = Math.max(0, Math.trunc(Number(summary.reviewBonus) || 0));
      const reviewPenalty = Math.max(0, Math.trunc(Number(summary.reviewPenalty) || 0));
      const reviewNet =
        summary.reviewNet !== undefined
          ? Math.trunc(Number(summary.reviewNet) || 0)
          : reviewBonus - reviewPenalty;
      const otherBonus = Math.max(0, Math.trunc(Number(summary.totalBonus) || 0));
      const totalBonus = otherBonus + reviewNet;
      const coldPenalty = Math.max(0, Math.trunc(Number(summary.totalPenalty) || 0));
      const coldPenaltyAmount =
        summary.totalPenaltyAmount !== undefined && summary.totalPenaltyAmount !== null
          ? Math.max(0, Math.trunc(Number(summary.totalPenaltyAmount) || 0))
          : coldPenalty;
      const coldPenaltyWaived = Math.min(
        Math.max(0, Math.trunc(Number(summary.totalPenaltyWaived) || 0)),
        coldPenaltyAmount
      );
      const totalPayout = revenueSalary + totalBonus - coldPenalty;
      const supportAmount = Math.max(0, Math.trunc(Number(summary.supportAmount) || 0));

      totalSalonRevenue += revenue;
      totalEmployeeRevenueSalary += revenueSalary;
      totalEmployeeReviewBonus += reviewBonus;
      totalEmployeeReviewPenalty += reviewPenalty;
      totalEmployeeReviewNet += reviewNet;
      totalEmployeeOtherBonus += otherBonus;
      totalEmployeeColdPenalty += coldPenalty;
      totalEmployeeColdPenaltyAmount += coldPenaltyAmount;
      totalEmployeeColdPenaltyWaived += coldPenaltyWaived;
      totalEmployeeSupport += supportAmount;
      if (summary.isSnapshot) {
        const legZus = Math.max(0, Math.trunc(Number(summary.zusSalon) || 0));
        if (legZus > 0) {
          const ek = summary.employeeId || ('_row_' + Math.random());
          legacyZusByEmp[ek] = Math.max(legacyZusByEmp[ek] || 0, legZus);
        }
      }

      return {
        employeeId: summary.employeeId || (empObj && empObj.id) || '',
        employeeName: summary.employeeName || (empObj && empObj.name) || 'Nhân viên',
        isResigned: Boolean(summary.isSnapshot ? summary.isResigned : (empObj && empObj.isHidden)),
        isSnapshot: Boolean(summary.isSnapshot),
        workingDays: summary.workingDays || 0,
        offDays: summary.offDays || 0,
        baseSalary: Math.max(0, Math.trunc(Number(summary.baseSalary) || 0)),
        splitThreshold: Math.max(0, Math.trunc(Number(summary.splitThreshold) || 0)),
        formulaMode: summary.formulaMode || 'base',
        revenue: revenue,
        revenueSalary: revenueSalary,
        reviewBonus: reviewBonus,
        reviewPenalty: reviewPenalty,
        reviewNet: reviewNet,
        badRatingCount: summary.badRatingCount || 0,
        goodRatingCount: summary.goodRatingCount || 0,
        otherBonus: otherBonus,
        totalBonus: totalBonus,
        coldPenalty: coldPenalty,
        coldPenaltyAmount: coldPenaltyAmount,
        coldPenaltyWaived: coldPenaltyWaived,
        totalPayout: totalPayout,
        supportAmount: supportAmount
      };
    });
    Object.keys(legacyZusByEmp).forEach(function (k) {
      legacyZusSalonSupport += legacyZusByEmp[k];
    });

    const totalEmployeeBonus = totalEmployeeOtherBonus + totalEmployeeReviewNet;
    const totalEmployeeCost = totalEmployeeRevenueSalary + totalEmployeeBonus - totalEmployeeColdPenalty;

    const expenses = getSalonExpensesForMonth(state, ym);
    const manualExpensesTotal = expenses.reduce(function (s, item) {
      return s + Math.max(0, Math.trunc(Number(item.amount) || 0));
    }, 0);
    const dailyExpSummary = getSalonDailyExpensesForMonth(state, ym);
    const totalOperatingExpenses =
      manualExpensesTotal + dailyExpSummary.total + totalEmployeeSupport + legacyZusSalonSupport;

    const salonNetIncome =
      totalSalonRevenue -
      totalEmployeeCost -
      totalOperatingExpenses;

    return {
      year: y,
      month: m,
      monthKey: ym,
      startDate: startDate,
      endDate: endDate,
      reviewEnabled: reviewEnabled,
      supportLabel: getSupportLabel(state),
      employeeRows: employeeRows,
      totalSalonRevenue: totalSalonRevenue,
      totalEmployeeRevenueSalary: totalEmployeeRevenueSalary,
      totalEmployeeReviewBonus: totalEmployeeReviewBonus,
      totalEmployeeReviewPenalty: totalEmployeeReviewPenalty,
      totalEmployeeReviewNet: totalEmployeeReviewNet,
      totalEmployeeOtherBonus: totalEmployeeOtherBonus,
      totalEmployeeBonus: totalEmployeeBonus,
      totalEmployeeColdPenalty: totalEmployeeColdPenalty,
      totalEmployeeColdPenaltyAmount: totalEmployeeColdPenaltyAmount,
      totalEmployeeColdPenaltyWaived: totalEmployeeColdPenaltyWaived,
      totalEmployeeCost: totalEmployeeCost,
      expenses: expenses,
      totalSalonDailyExpenses: dailyExpSummary.total,
      totalEmployeeSupport: totalEmployeeSupport,
      legacyZusSalonSupport: legacyZusSalonSupport,
      totalOperatingExpenses: totalOperatingExpenses,
      salonNetIncome: salonNetIncome
    };
  }

  /**
   * Compute monthly Salon daily finance totals (Cash recorded, Cash collected + history, Card total)
   * directly from salonDailyFinance and salonCashCollections for a given year/month.
   */
  function calculateSalonMonthlyFinanceStats(year, month, state) {
    const y = Math.trunc(Number(year));
    const m = Math.max(1, Math.min(12, Math.trunc(Number(month))));
    const ym = y + '-' + (m < 10 ? '0' + m : String(m));
    const prefix = ym + '-';

    const financeMap =
      state && state.salonDailyFinance && typeof state.salonDailyFinance === 'object'
        ? state.salonDailyFinance
        : {};

    let totalSalonCash = 0;
    let uncollectedSalonCash = 0;
    let cashDaysCount = 0;
    let totalSalonCard = 0;
    let cardDaysCount = 0;

    Object.keys(financeMap).forEach(function (iso) {
      if (!iso || !iso.startsWith(prefix)) return;
      const rec = financeMap[iso];
      if (!rec || typeof rec !== 'object') return;

      const cashVal =
        rec.cash !== null &&
        rec.cash !== undefined &&
        Number.isFinite(Number(rec.cash))
          ? Math.max(0, Math.trunc(Number(rec.cash)))
          : 0;
      const cardVal =
        rec.card !== null &&
        rec.card !== undefined &&
        Number.isFinite(Number(rec.card))
          ? Math.max(0, Math.trunc(Number(rec.card)))
          : 0;

      if (cashVal > 0) {
        totalSalonCash += cashVal;
        cashDaysCount++;
        if (!rec.cashCollected) {
          uncollectedSalonCash += cashVal;
        }
      }
      if (cardVal > 0) {
        totalSalonCard += cardVal;
        cardDaysCount++;
      }
    });

    const collectionsMap =
      state && state.salonCashCollections && typeof state.salonCashCollections === 'object'
        ? state.salonCashCollections
        : {};
    const cashCollections = Array.isArray(collectionsMap[ym])
      ? collectionsMap[ym].slice()
      : [];
    const totalCashCollected = cashCollections.reduce(function (sum, rec) {
      return sum + Math.max(0, Math.trunc(Number(rec && rec.totalAmount) || 0));
    }, 0);

    return {
      year: y,
      month: m,
      monthKey: ym,
      totalSalonCash: totalSalonCash,
      uncollectedSalonCash: uncollectedSalonCash,
      cashDaysCount: cashDaysCount,
      cashCollections: cashCollections,
      cashCollectionCount: cashCollections.length,
      totalCashCollected: totalCashCollected,
      totalSalonCard: totalSalonCard,
      cardDaysCount: cardDaysCount
    };
  }

  /**
   * Build 12-month Salon revenue & finance series for a given year (for trend chart).
   */
  function calculateSalonYearlyMonthlyStats(year, state) {
    const y = Math.trunc(Number(year));
    const list = [];
    for (let m = 1; m <= 12; m++) {
      const summary = calculateSalonMonthlySummary(y, m, state);
      const fin = calculateSalonMonthlyFinanceStats(y, m, state);
      list.push({
        year: y,
        month: m,
        monthKey: summary.monthKey,
        label: 'T' + m,
        fullLabel: m + '/' + y,
        totalSalonRevenue: summary.totalSalonRevenue,
        totalEmployeeBonus: summary.totalEmployeeBonus,
        totalEmployeeCost: summary.totalEmployeeCost,
        totalOperatingExpenses: summary.totalOperatingExpenses,
        salonNetIncome: summary.salonNetIncome,
        totalSalonCash: fin.totalSalonCash,
        totalCashCollected: fin.totalCashCollected,
        totalSalonCard: fin.totalSalonCard
      });
    }
    return list;
  }

  /**
   * Build 12-month revenue & income series for a single employee in a given year.
   */
  function calculateEmployeeYearlyMonthlyStats(employee, year, state) {
    const y = Math.trunc(Number(year));
    const list = [];
    if (!employee) return list;

    for (let m = 1; m <= 12; m++) {
      const ym = y + '-' + (m < 10 ? '0' + m : String(m));
      const lastDay = new Date(y, m, 0).getDate();
      const startDate = ym + '-01';
      const endDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));

      const monthSnaps = (Array.isArray(state && state.closedPeriods) ? state.closedPeriods : []).filter(function (p) {
        return isLockedSnapshot(p) && p.employeeId === employee.id && getSnapshotMonthKey(p) === ym;
      });
      let summary = null;
      if (monthSnaps.length === 1) {
        summary = normalizeLockedSnapshot(monthSnaps[0], state);
      } else if (monthSnaps.length > 1) {
        summary = monthSnaps.reduce(
          function (acc, p) {
            const norm = normalizeLockedSnapshot(p, state);
            acc.workingDays += norm.workingDays || 0;
            acc.offDays += norm.offDays || 0;
            acc.totalRevenue += norm.totalRevenue || 0;
            acc.totalTip += norm.totalTip || 0;
            acc.revenueSalary += norm.revenueSalary || 0;
            acc.reviewBonus += norm.reviewBonus || 0;
            acc.totalBonus += norm.totalBonus || 0;
            acc.totalPenalty += norm.totalPenalty || 0;
            acc.totalAdvance += norm.totalAdvance || 0;
            acc.netPay += norm.netPay || 0;
            return acc;
          },
          {
            workingDays: 0,
            offDays: 0,
            totalRevenue: 0,
            totalTip: 0,
            revenueSalary: 0,
            reviewBonus: 0,
            totalBonus: 0,
            totalPenalty: 0,
            totalAdvance: 0,
            netPay: 0
          }
        );
      } else {
        summary = calculateEmployeePayroll(employee, startDate, endDate, state);
      }

      const hasData =
        monthSnaps.length > 0 ||
        (summary.workingDays || 0) > 0 ||
        (summary.totalRevenue || 0) > 0 ||
        (summary.totalTip || 0) > 0 ||
        (summary.totalBonus || 0) > 0 ||
        (summary.totalPenalty || 0) > 0 ||
        (summary.totalAdvance || 0) > 0;

      const netIncome = hasData ? Math.max(0, Math.trunc(Number(summary.netPay) || 0)) : 0;
      const revenue = Math.max(0, Math.trunc(Number(summary.totalRevenue) || 0));
      const tip = Math.max(0, Math.trunc(Number(summary.totalTip) || 0));
      const revenueSalary = hasData ? Math.max(0, Math.trunc(Number(summary.revenueSalary) || 0)) : 0;
      const totalBonus = hasData
        ? Math.max(0, Math.trunc(Number(summary.reviewBonus) || 0)) +
          Math.max(0, Math.trunc(Number(summary.totalBonus) || 0))
        : 0;

      list.push({
        year: y,
        month: m,
        monthKey: ym,
        label: 'T' + m,
        fullLabel: m + '/' + y,
        hasData: hasData,
        workingDays: summary.workingDays || 0,
        offDays: summary.offDays || 0,
        revenue: revenue,
        revenueSalary: revenueSalary,
        tip: tip,
        totalBonus: totalBonus,
        netIncome: netIncome
      });
    }
    return list;
  }

  /**
   * Compute cumulative working revenue (excluding tip, advance, and off days) for an employee
   * in the viewed calendar month:
   * - Current month: day 1 through todayISO
   * - Previous / other month: day 1 through the last day of that month
   * Also computes halfRevenue = applySplitRounding(totalRevenue, roundingMode).
   */
  function calculateEmployeeMonthAccumulated(employeeId, viewedDateISO, todayISO, state) {
    const dt = utils.parseISODate(viewedDateISO) || new Date();
    const year = dt.getFullYear();
    const month = dt.getMonth() + 1; // 1..12
    const ymPrefix = year + '-' + (month < 10 ? '0' + month : String(month));
    const daysInMonth = new Date(year, month, 0).getDate();
    const lastDayStr = daysInMonth < 10 ? '0' + daysInMonth : String(daysInMonth);
    const today = utils.parseISODate(todayISO) ? todayISO : utils.todayISO();
    const isCurrentMonth = ymPrefix === today.slice(0, 7);

    const startDate = ymPrefix + '-01';
    const endDate = isCurrentMonth ? today : ymPrefix + '-' + lastDayStr;
    const endDayLabel = endDate.slice(8, 10);
    const monthLabel = ymPrefix.slice(5, 7);

    let totalRevenue = 0;
    let workedDays = 0;
    (state && state.dailyEntries ? state.dailyEntries : []).forEach(function (e) {
      if (
        e.employeeId === employeeId &&
        e.date &&
        e.date >= startDate &&
        e.date <= endDate &&
        !e.isOffDay &&
        e.revenue !== null &&
        e.revenue !== undefined
      ) {
        totalRevenue += Math.max(0, Math.trunc(Number(e.revenue) || 0));
        workedDays++;
      }
    });

    const roundingMode =
      (state && state.settings && state.settings.roundingMode) || 'floor';
    const halfRevenue = applySplitRounding(totalRevenue, roundingMode);

    return {
      year: year,
      month: month,
      monthKey: ymPrefix,
      isCurrentMonth: isCurrentMonth,
      startDate: startDate,
      endDate: endDate,
      rangeShortLabel: '01–' + endDayLabel + '/' + monthLabel,
      totalRevenue: totalRevenue,
      halfRevenue: halfRevenue,
      workedDays: workedDays,
      roundingMode: roundingMode
    };
  }

  function getSalonDailyExpensesForMonth(state, ym) {
    const map = state && state.salonDailyExpenses && typeof state.salonDailyExpenses === 'object'
      ? state.salonDailyExpenses
      : {};
    const prefix = String(ym || '').trim();
    let total = 0;
    const days = [];
    Object.keys(map)
      .filter(function (d) { return prefix && d.indexOf(prefix) === 0; })
      .sort()
      .forEach(function (d) {
        const arr = Array.isArray(map[d]) ? map[d] : [];
        const items = arr.filter(function (x) {
          return x && (Math.trunc(Number(x.amount) || 0) > 0 || String(x.reason || '').trim() !== '');
        });
        if (!items.length) return;
        const dayTotal = items.reduce(function (sum, x) {
          return sum + Math.max(0, Math.trunc(Number(x.amount) || 0));
        }, 0);
        total += dayTotal;
        days.push({ date: d, total: dayTotal, items: items });
      });
    return { total: total, days: days };
  }

  App.calc = {
    applySplitRounding: applySplitRounding,
    roundingModeLabel: roundingModeLabel,
    isReviewFeatureEnabled: isReviewFeatureEnabled,
    getGoodReviewBonusSetting: getGoodReviewBonusSetting,
    getReviewMode1Settings: getReviewMode1Settings,
    getReviewMode2Settings: getReviewMode2Settings,
    getDefaultReviewStarRules: getDefaultReviewStarRules,
    getReviewStarRules: getReviewStarRules,
    getStarRule: getStarRule,
    getBonusSlotLabels: getBonusSlotLabels,
    getSupportLabel: getSupportLabel,
    getPeriodSupportKey: getPeriodSupportKey,
    getPeriodSupportAmount: getPeriodSupportAmount,
    getZusLabel: getSupportLabel,
    getEffectiveHolidayName: getEffectiveHolidayName,
    classifyPayrollDayType: classifyPayrollDayType,
    isDateEligibleForAutoOff: isDateEligibleForAutoOff,
    hasAttendanceWorkOverride: hasAttendanceWorkOverride,
    calculateEmployeePayroll: calculateEmployeePayroll,
    calculateEmployeeMonthAccumulated: calculateEmployeeMonthAccumulated,
    getLockedPeriodForDate: getLockedPeriodForDate,
    findClosedPeriodExact: findClosedPeriodExact,
    findOverlappingLockedPeriod: findOverlappingLockedPeriod,
    getSnapshotMonthKey: getSnapshotMonthKey,
    normalizeLockedSnapshot: normalizeLockedSnapshot,
    getMonthlySummariesForMonth: getMonthlySummariesForMonth,
    getActivePeriodSummary: getActivePeriodSummary,
    hasEmployeeDataInPeriod: hasEmployeeDataInPeriod,
    getEmployeesForPeriod: getEmployeesForPeriod,
    calculateMonthlyAggregates: calculateMonthlyAggregates,
    getDefaultSalonExpenses: getDefaultSalonExpenses,
    getSalonExpensesForMonth: getSalonExpensesForMonth,
    getSalonDailyExpensesForMonth: getSalonDailyExpensesForMonth,
    calculateSalonMonthlySummary: calculateSalonMonthlySummary,
    calculateSalonMonthlyFinanceStats: calculateSalonMonthlyFinanceStats,
    calculateSalonYearlyMonthlyStats: calculateSalonYearlyMonthlyStats,
    calculateEmployeeYearlyMonthlyStats: calculateEmployeeYearlyMonthlyStats,
    normalizePenaltyItem: normalizePenaltyItem,
    validateBackupPayload: validateBackupPayload
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = App.calc;
  }
})(typeof window !== 'undefined' ? window : globalThis);
