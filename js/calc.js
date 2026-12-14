(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function applySplitRounding(totalRevenue, roundingMode) {
    const mode = roundingMode || 'floor';
    if (mode === 'ceil') return Math.ceil(totalRevenue / 2);
    if (mode === 'round') return Math.round(totalRevenue / 2);
    return Math.floor(totalRevenue / 2);
  }

  function roundingModeLabel(roundingMode) {
    const mode = roundingMode || 'floor';
    if (mode === 'ceil') return 'Làm tròn lên (Math.ceil)';
    if (mode === 'round') return 'Làm tròn gần nhất (Math.round)';
    return 'Làm tròn xuống (Math.floor)';
  }

  function getGoodReviewBonusSetting(state) {
    const val = state && state.settings ? state.settings.goodReviewBonus : undefined;
    if (val === undefined || val === null || val === '') return 200;
    const n = Math.trunc(Number(val));
    return Number.isFinite(n) && n >= 0 ? n : 200;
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
   * Review Bonus (Thưởng đánh giá tốt cuối kỳ): default 200 PLN if employee has NO 1-3 star rating in period; 0 PLN otherwise.
   * Custom/manual bonuses (totalBonus) and overtime (totalOvertime) are added to ThucLanh and deducted from Owner remaining / Salon profit.
   */
  function calculateEmployeePayroll(employee, startDate, endDate, state, overrideBaseSalary) {
    const baseSalary = Math.trunc(
      Number(overrideBaseSalary !== undefined ? overrideBaseSalary : employee.baseSalary) || 0
    );
    const splitThreshold = baseSalary * 2;
    const roundingMode =
      (state && state.settings && state.settings.roundingMode) || 'floor';
    const reviewBonusConfig = getGoodReviewBonusSetting(state);

    const closedSet = new Set(Array.isArray(state && state.salonClosedDays) ? state.salonClosedDays : []);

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

    const overtimes = (state.overtimes || [])
      .filter(function (o) {
        return o.employeeId === employee.id && utils.isDateInRange(o.date, startDate, endDate);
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
    let totalDailyEntryOvertime = 0;
    let workingDays = 0;
    let offDays = 0;
    let noDataDays = 0;

    const allDates = utils.enumerateDatesISO(startDate, endDate);
    const dailyBreakdown = allDates.map(function (date) {
      const entry = entryByDate[date] || null;
      const ratingObj = ratingByDate[date] || null;
      const dayBonuses = bonuses.filter(function (b) { return b.date === date; });
      const dayOvertimes = overtimes.filter(function (o) { return o.date === date; });
      const dayPenalties = penalties.filter(function (p) { return p.date === date; });
      const dayAdvances = advances.filter(function (a) { return a.date === date; });

      let status = 'nodata';
      let rev = 0;
      let tip = 0;
      let entryOvertime = 0;
      let note = '';

      if (entry) {
        note = entry.note || '';
        tip = Math.max(0, Math.trunc(Number(entry.tip) || 0));
        entryOvertime = Math.max(0, Math.trunc(Number(entry.overtime) || 0));
        if (entryOvertime > 0) totalDailyEntryOvertime += entryOvertime;
        if (entry.isOffDay === true) {
          status = 'off';
          offDays++;
          if (tip > 0) totalTip += tip;
        } else if (
          (entry.revenue !== null && entry.revenue !== undefined) ||
          tip > 0
        ) {
          status = 'worked';
          rev = Math.max(0, Math.trunc(Number(entry.revenue) || 0));
          totalRevenue += rev;
          totalTip += tip;
          workingDays++;
        } else {
          noDataDays++;
        }
      } else {
        noDataDays++;
      }

      const starsVal = ratingObj ? Math.trunc(Number(ratingObj.stars) || 0) : null;
      const dayOvertimeRecordsTotal = dayOvertimes.reduce(function (s, x) {
        return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
      }, 0);

      return {
        date: date,
        status: status, // 'worked' | 'off' | 'nodata'
        isSalonClosed: closedSet.has(date),
        revenue: rev,
        tip: tip,
        rating: starsVal >= 1 && starsVal <= 5 ? starsVal : null,
        ratingNote: ratingObj ? ratingObj.note || '' : '',
        hasEntry: !!entry,
        entryId: entry ? entry.id : null,
        note: note,
        bonusTotal: dayBonuses.reduce(function (s, x) { return s + Math.max(0, Math.trunc(Number(x.amount) || 0)); }, 0),
        overtimeTotal: dayOvertimeRecordsTotal + entryOvertime,
        penaltyTotal: dayPenalties.reduce(function (s, x) { return s + Math.max(0, Math.trunc(Number(x.amount) || 0)); }, 0),
        advanceTotal: dayAdvances.reduce(function (s, x) { return s + Math.max(0, Math.trunc(Number(x.amount) || 0)); }, 0),
        bonuses: dayBonuses,
        overtimes: dayOvertimes,
        penalties: dayPenalties,
        advances: dayAdvances
      };
    });

    const totalBonus = bonuses.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);
    const totalOvertimeRecords = overtimes.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);
    const totalOvertime = totalOvertimeRecords + totalDailyEntryOvertime;
    const totalPenalty = penalties.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);
    const totalAdvance = advances.reduce(function (s, x) {
      return s + Math.max(0, Math.trunc(Number(x.amount) || 0));
    }, 0);

    // Review bonus rule: any 1-3 star rating in period disqualifies review bonus (0 PLN);
    // otherwise (all 4-5 stars or no bad ratings) receives configured goodReviewBonus (default 200 PLN).
    const badRatings = ratings.filter(function (r) {
      const s = Math.trunc(Number(r.stars) || 0);
      return s >= 1 && s <= 3;
    });
    const badRatingCount = badRatings.length;
    const reviewBonusEligible = badRatingCount === 0;
    const reviewBonus = reviewBonusEligible ? reviewBonusConfig : 0;

    // Mục 4 formula (exact, unified rounding rule)
    let revenueSalary = 0;
    let formulaMode = 'base'; // 'base' | 'split'
    if (totalRevenue <= splitThreshold) {
      revenueSalary = baseSalary;
      formulaMode = 'base';
    } else {
      revenueSalary = applySplitRounding(totalRevenue, roundingMode);
      formulaMode = 'split';
    }

    // Tip belongs 100% to employee, never split, never included in owner revenue share.
    // Shop salary cost counts Revenue Salary + Review Bonus + Custom/Other Bonuses + Overtime.
    const netPay =
      revenueSalary + totalTip + totalBonus + totalOvertime + reviewBonus - totalPenalty - totalAdvance;
    const shopSalaryCost = revenueSalary + reviewBonus + totalBonus + totalOvertime;
    const ownerRemaining = totalRevenue - shopSalaryCost;

    // Cashflow distinction (Tạm ứng không trừ 2 lần; tách biệt Tip với doanh thu của chủ)
    const shopPayBeforeTip = shopSalaryCost - totalAdvance;
    const cashBeforeSettlement = totalRevenue - totalAdvance;
    const cashAfterSettlement = cashBeforeSettlement - shopPayBeforeTip; // == ownerRemaining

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
      revenueSalary: revenueSalary,
      totalBonus: totalBonus,
      totalOvertime: totalOvertime,
      reviewBonusConfig: reviewBonusConfig,
      reviewBonus: reviewBonus,
      reviewBonusEligible: reviewBonusEligible,
      badRatingCount: badRatingCount,
      totalPenalty: totalPenalty,
      totalAdvance: totalAdvance,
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
      bonuses: bonuses.map(function (b) { return Object.assign({}, b); }),
      overtimes: overtimes.map(function (o) { return Object.assign({}, o); }),
      penalties: penalties.map(function (p) { return Object.assign({}, p); }),
      advances: advances.map(function (a) { return Object.assign({}, a); }),
      ratings: ratings.map(function (r) { return Object.assign({}, r); }),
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

  function getActivePeriodSummary(employee, state) {
    const snap = findClosedPeriodExact(
      employee.id,
      employee.periodStart,
      employee.periodEnd,
      state.closedPeriods
    );
    if (snap) {
      // Ensure backward compatibility with any old snapshots missing totalTip, reviewBonus, or totalOvertime
      return Object.assign(
        {
          totalTip: 0,
          totalBonus: 0,
          totalOvertime: 0,
          reviewBonus: 0,
          reviewBonusConfig: 0,
          reviewBonusEligible: false,
          badRatingCount: 0,
          bonuses: [],
          overtimes: [],
          ratings: [],
          shopPayBeforeTip: (snap.netPay || 0) - (snap.totalTip || 0)
        },
        snap,
        { isSnapshot: true, snapshotId: snap.id }
      );
    }
    return calculateEmployeePayroll(employee, employee.periodStart, employee.periodEnd, state);
  }

  function calculateMonthlyAggregates(state) {
    const validEmpIds = new Set(
      (state && Array.isArray(state.employees) ? state.employees : []).map(function (emp) {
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
    (state.overtimes || []).forEach(function (o) {
      if (o.employeeId && validEmpIds.has(o.employeeId) && o.date && o.date.length >= 7) {
        monthSet.add(o.date.slice(0, 7));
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
      let totalOvertime = 0;
      let totalPenalty = 0;
      let totalAdvance = 0;
      let totalNetPay = 0;
      let totalOwnerRemaining = 0;

      (state.employees || []).forEach(function (emp) {
        const snap = findClosedPeriodExact(emp.id, startDate, endDate, state.closedPeriods);
        const summary = snap
          ? Object.assign(
              {
                totalTip: 0,
                totalBonus: 0,
                totalOvertime: 0,
                reviewBonus: 0,
                totalPenalty: 0,
                totalAdvance: 0
              },
              snap
            )
          : calculateEmployeePayroll(emp, startDate, endDate, state);
        totalRevenue += summary.totalRevenue;
        totalTip += summary.totalTip;
        totalSalary += summary.revenueSalary;
        totalBonus += summary.totalBonus || 0;
        totalReviewBonus += summary.reviewBonus || 0;
        totalOvertime += summary.totalOvertime || 0;
        totalPenalty += summary.totalPenalty || 0;
        totalAdvance += summary.totalAdvance || 0;
        totalNetPay += summary.netPay;
        totalOwnerRemaining += summary.ownerRemaining;
      });

      const expenses = getSalonExpensesForMonth(state, ym);
      const totalOperatingExpenses = expenses.reduce(function (s, item) {
        return s + Math.max(0, Math.trunc(Number(item.amount) || 0));
      }, 0);
      const totalAllBonus = totalBonus + totalReviewBonus;
      const salonNetIncome =
        totalRevenue - totalSalary - totalAllBonus - totalOvertime - totalOperatingExpenses;

      return {
        monthKey: ym,
        label: parts[1] + '/' + parts[0],
        totalRevenue: totalRevenue,
        totalTip: totalTip,
        totalSalary: totalSalary,
        totalBonus: totalBonus,
        totalReviewBonus: totalReviewBonus,
        totalAllBonus: totalAllBonus,
        totalOvertime: totalOvertime,
        totalPenalty: totalPenalty,
        totalAdvance: totalAdvance,
        totalNetPay: totalNetPay,
        totalOwnerRemaining: totalOwnerRemaining,
        totalOperatingExpenses: totalOperatingExpenses,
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
          error: 'Lương cứng của ' + emp.name + ' phải là số nguyên PLN không âm.'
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
   *   salonNetIncome = totalSalonRevenue - totalEmployeeRevenueSalary - totalEmployeeBonus - totalEmployeeOvertime - totalOperatingExpenses
   */
  function calculateSalonMonthlySummary(year, month, state) {
    const y = Math.trunc(Number(year));
    const m = Math.max(1, Math.min(12, Math.trunc(Number(month))));
    const ym = y + '-' + (m < 10 ? '0' + m : String(m));
    const lastDay = new Date(y, m, 0).getDate();
    const startDate = ym + '-01';
    const endDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));

    const allEmps = (state && state.employees) || [];
    const activeEmps = allEmps.filter(function (e) { return !e.isHidden; });
    const targetEmps = activeEmps.length ? activeEmps : allEmps.slice(0, 1);

    let totalSalonRevenue = 0;
    let totalEmployeeRevenueSalary = 0;
    let totalEmployeeReviewBonus = 0;
    let totalEmployeeOtherBonus = 0;
    let totalEmployeeOvertime = 0;

    const employeeRows = targetEmps.map(function (emp) {
      const snap = findClosedPeriodExact(emp.id, startDate, endDate, state.closedPeriods);
      const summary = snap
        ? Object.assign(
            {
              totalTip: 0,
              reviewBonus: 0,
              reviewBonusConfig: 0,
              reviewBonusEligible: false,
              badRatingCount: 0,
              totalBonus: 0,
              totalOvertime: 0
            },
            snap
          )
        : calculateEmployeePayroll(emp, startDate, endDate, state);

      const revenue = Math.max(0, Math.trunc(Number(summary.totalRevenue) || 0));
      const revenueSalary = Math.max(0, Math.trunc(Number(summary.revenueSalary) || 0));
      const reviewBonus = Math.max(0, Math.trunc(Number(summary.reviewBonus) || 0));
      const otherBonus = Math.max(0, Math.trunc(Number(summary.totalBonus) || 0));
      const overtime = Math.max(0, Math.trunc(Number(summary.totalOvertime) || 0));
      const totalBonus = reviewBonus + otherBonus;
      const totalPayout = revenueSalary + totalBonus + overtime;

      totalSalonRevenue += revenue;
      totalEmployeeRevenueSalary += revenueSalary;
      totalEmployeeReviewBonus += reviewBonus;
      totalEmployeeOtherBonus += otherBonus;
      totalEmployeeOvertime += overtime;

      return {
        employeeId: emp.id,
        employeeName: emp.name,
        workingDays: summary.workingDays || 0,
        offDays: summary.offDays || 0,
        baseSalary: summary.baseSalary,
        splitThreshold: summary.splitThreshold,
        formulaMode: summary.formulaMode || 'base',
        revenue: revenue,
        revenueSalary: revenueSalary,
        reviewBonus: reviewBonus,
        badRatingCount: summary.badRatingCount || 0,
        otherBonus: otherBonus,
        totalBonus: totalBonus,
        overtime: overtime,
        totalPayout: totalPayout
      };
    });

    const totalEmployeeBonus = totalEmployeeReviewBonus + totalEmployeeOtherBonus;
    const totalEmployeeCost =
      totalEmployeeRevenueSalary + totalEmployeeBonus + totalEmployeeOvertime;

    const expenses = getSalonExpensesForMonth(state, ym);
    const totalOperatingExpenses = expenses.reduce(function (s, item) {
      return s + Math.max(0, Math.trunc(Number(item.amount) || 0));
    }, 0);

    const salonNetIncome =
      totalSalonRevenue -
      totalEmployeeRevenueSalary -
      totalEmployeeBonus -
      totalEmployeeOvertime -
      totalOperatingExpenses;

    return {
      year: y,
      month: m,
      monthKey: ym,
      startDate: startDate,
      endDate: endDate,
      employeeRows: employeeRows,
      totalSalonRevenue: totalSalonRevenue,
      totalEmployeeRevenueSalary: totalEmployeeRevenueSalary,
      totalEmployeeReviewBonus: totalEmployeeReviewBonus,
      totalEmployeeOtherBonus: totalEmployeeOtherBonus,
      totalEmployeeBonus: totalEmployeeBonus,
      totalEmployeeOvertime: totalEmployeeOvertime,
      totalEmployeeCost: totalEmployeeCost,
      expenses: expenses,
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
        totalEmployeeOvertime: summary.totalEmployeeOvertime,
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

      const snap = findClosedPeriodExact(employee.id, startDate, endDate, state.closedPeriods);
      const summary = snap
        ? Object.assign(
            {
              totalTip: 0,
              reviewBonus: 0,
              totalBonus: 0,
              totalOvertime: 0,
              totalPenalty: 0,
              totalAdvance: 0
            },
            snap
          )
        : calculateEmployeePayroll(employee, startDate, endDate, state);

      const hasData =
        Boolean(snap) ||
        (summary.workingDays || 0) > 0 ||
        (summary.totalRevenue || 0) > 0 ||
        (summary.totalTip || 0) > 0 ||
        (summary.totalBonus || 0) > 0 ||
        (summary.totalOvertime || 0) > 0 ||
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
      const totalOvertime = hasData ? Math.max(0, Math.trunc(Number(summary.totalOvertime) || 0)) : 0;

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
        totalOvertime: totalOvertime,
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

  App.calc = {
    applySplitRounding: applySplitRounding,
    roundingModeLabel: roundingModeLabel,
    getGoodReviewBonusSetting: getGoodReviewBonusSetting,
    getBonusSlotLabels: getBonusSlotLabels,
    calculateEmployeePayroll: calculateEmployeePayroll,
    calculateEmployeeMonthAccumulated: calculateEmployeeMonthAccumulated,
    getLockedPeriodForDate: getLockedPeriodForDate,
    findClosedPeriodExact: findClosedPeriodExact,
    findOverlappingLockedPeriod: findOverlappingLockedPeriod,
    getActivePeriodSummary: getActivePeriodSummary,
    calculateMonthlyAggregates: calculateMonthlyAggregates,
    getDefaultSalonExpenses: getDefaultSalonExpenses,
    getSalonExpensesForMonth: getSalonExpensesForMonth,
    calculateSalonMonthlySummary: calculateSalonMonthlySummary,
    calculateSalonMonthlyFinanceStats: calculateSalonMonthlyFinanceStats,
    calculateSalonYearlyMonthlyStats: calculateSalonYearlyMonthlyStats,
    calculateEmployeeYearlyMonthlyStats: calculateEmployeeYearlyMonthlyStats,
    validateBackupPayload: validateBackupPayload
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = App.calc;
  }
})(typeof window !== 'undefined' ? window : globalThis);
