(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function statusLabelVN(status) {
    if (status === 'paid') return 'Đã thanh toán';
    if (status === 'locked') return 'Đã chốt';
    return 'Chưa chốt';
  }

  function downloadBlob(blob, filename) {
    try {
      const url = URL.createObjectURL(blob);
      const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e) { /* ignore */ }
        if (!isIOS) {
          try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
        } else {
          setTimeout(function () {
            try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
          }, 15000);
        }
      }, 300);
    } catch (e) { /* ignore */ }
  }

  function formatBackupTimestamp(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return (
      d.getFullYear() + '-' +
      pad(d.getMonth() + 1) + '-' +
      pad(d.getDate()) + '_' +
      pad(d.getHours()) + '-' +
      pad(d.getMinutes())
    );
  }

  function safeSlug(str) {
    return String(str || 'nhan-vien')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
  }

  /**
   * 1. Zalo / Messenger copyable text (PLN)
   */
  function formatPayslipShareText(s, appName) {
    const lines = [];
    lines.push('🧾 ' + (appName || 'Salon của tôi') + ' — PHIẾU LƯƠNG: ' + s.employeeName.toUpperCase());
    lines.push(
      '📅 Kỳ lương: ' + utils.formatDateVN(s.startDate) + ' - ' + utils.formatDateVN(s.endDate)
    );
    lines.push('📌 Trạng thái: ' + statusLabelVN(s.status));
    lines.push('--------------------------------');
    lines.push(
      '• Ngày làm thực tế: ' +
        s.workingDays +
        ' ngày | Ngày nghỉ: ' +
        s.offDays +
        ' ngày | Chưa có DL: ' +
        s.noDataDays +
        ' ngày'
    );
    lines.push('• Tổng doanh thu: ' + utils.formatPLN(s.totalRevenue, true));
    lines.push(
      '• Lương cứng: ' +
        utils.formatPLN(s.baseSalary, true) +
        ' (Mốc chia 50/50: ' +
        utils.formatPLN(s.splitThreshold, true) +
        ')'
    );
    lines.push(
      '• Lương theo doanh thu (' +
        (s.formulaMode === 'split' ? 'Ăn chia 50/50' : 'Nhận lương cứng') +
        '): ' +
        utils.formatPLN(s.revenueSalary, true)
    );
    (function () {
      if (!s) return;
      const extraSunCnt = Math.max(0, Math.trunc(Number(s.extraSundaysCount) || 0));
      const extraHolCnt = Math.max(0, Math.trunc(Number(s.extraHolidaysCount) || 0));
      const overtimeCnt = Math.max(0, Math.trunc(Number(s.overtimeDaysCount) || 0));
      const sunRev = Math.max(0, Math.trunc(Number(s.sundayExtraRev) || 0));
      const holRev = Math.max(0, Math.trunc(Number(s.holidayExtraRev) || 0));
      const otherRev = Math.max(0, Math.trunc(Number(s.otherExtraRev) || 0));
      const extraRevVal = Math.max(0, Math.trunc(Number(s.extraRev) || (sunRev + holRev + otherRev)));
      if (extraRevVal <= 0 && overtimeCnt <= 0 && extraSunCnt <= 0 && extraHolCnt <= 0) return;
      const baseSalVal = Math.max(0, Math.trunc(Number(s.baseSalary) || 0));
      const revSalVal = Math.max(0, Math.trunc(Number(s.revenueSalary) || 0));
      const totalRevVal = Math.max(0, Math.trunc(Number(s.totalRevenue) || 0));
      const baseRevVal =
        s.baseRev !== undefined && s.baseRev !== null
          ? Math.max(0, Math.trunc(Number(s.baseRev) || 0))
          : Math.max(0, totalRevVal - extraRevVal);
      const parts = [];
      if (overtimeCnt > 0) parts.push(overtimeCnt + ' ngày làm thêm');
      else {
        if (extraSunCnt > 0) parts.push(extraSunCnt + ' CN làm thêm');
        if (extraHolCnt > 0) parts.push(extraHolCnt + ' ngày lễ đi làm');
      }
      if (s.formulaMode === 'split') {
        lines.push(
          '  ↳ Vượt mốc (DT thường ' +
            utils.formatPLN(baseRevVal) +
            ')' +
            (parts.length ? ' · ' + parts.join(' + ') : '') +
            ' (DT: ' +
            utils.formatPLN(extraRevVal) +
            ') → (' +
            utils.formatPLN(baseRevVal) +
            ' + ' +
            utils.formatPLN(extraRevVal) +
            ') / 2 = ' +
            utils.formatPLN(revSalVal)
        );
        return;
      }
      const halfExtraVal = Math.max(0, revSalVal - baseSalVal);
      const extraExpr =
        otherRev === 0 && (sunRev > 0 || holRev > 0) && sunRev + holRev === extraRevVal
          ? '(' + utils.formatPLN(sunRev) + ' + ' + utils.formatPLN(holRev) + ') / 2'
          : utils.formatPLN(extraRevVal) + ' / 2';
      lines.push(
        '  ↳ Lương cứng ' +
          utils.formatPLN(baseSalVal) +
          (parts.length ? ' · ' + parts.join(' + ') : '') +
          ' (DT: ' +
          utils.formatPLN(extraRevVal) +
          ') → ' +
          utils.formatPLN(baseSalVal) +
          ' + ' +
          extraExpr +
          ' = ' +
          utils.formatPLN(baseSalVal) +
          ' + ' +
          utils.formatPLN(halfExtraVal)
      );
    })();
    const totalTipShare = Math.max(0, Math.trunc(Number(s.totalTip) || 0));
    const unpaidTipShare =
      s.unpaidTip !== undefined
        ? Math.max(0, Math.trunc(Number(s.unpaidTip) || 0))
        : Math.max(0, totalTipShare - (s.paidTip || 0));
    lines.push('• Tổng tip (tham chiếu): ' + utils.formatPLN(totalTipShare, true));
    lines.push('• Tip chưa trả (cộng vào lương): +' + utils.formatPLN(unpaidTipShare, true));
    (function () {
      const rNet =
        s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
      const showRev = s.reviewEnabled !== false || rNet !== 0 || (s.reviewBonus || 0) > 0 || (s.reviewPenalty || 0) > 0;
      if (!showRev) return;
      lines.push(
        '• Thưởng/Phạt đánh giá sao: ' +
          (rNet !== 0 ? utils.formatSignedPLN(rNet, true) : '0') +
          ((s.badRatingCount || 0) > 0 ? ' (Có ' + s.badRatingCount + ' đánh giá bị phạt)' : '')
      );
    })();
    lines.push('• Tổng tiền thưởng (+): +' + utils.formatPLN(s.totalBonus, true));
    if (s.bonuses && s.bonuses.length) {
      s.bonuses.forEach(function (b) {
        lines.push(
          '   + ' +
            utils.formatDateVN(b.date) +
            ': ' +
            utils.formatPLN(b.amount, true) +
            ' — ' +
            (b.reason || 'Thưởng') +
            (b.note ? ' (' + b.note + ')' : '')
        );
      });
    }
    const penEmpTxt = Math.max(0, Math.trunc(Number(s.totalPenalty) || 0));
    const penFineTxt =
      s.totalPenaltyAmount !== undefined && s.totalPenaltyAmount !== null
        ? Math.max(0, Math.trunc(Number(s.totalPenaltyAmount) || 0))
        : penEmpTxt;
    const penWaivedTxt = Math.min(Math.max(0, Math.trunc(Number(s.totalPenaltyWaived) || 0)), penFineTxt);
    lines.push(
      penFineTxt > 0 && penWaivedTxt >= penFineTxt
        ? '• Phạt nguội: Tha toàn bộ (0)'
        : penFineTxt > 0
          ? '• Phạt nguội: -' + utils.formatPLN(penEmpTxt, true) + ' (Tha: ' + utils.formatPLN(penWaivedTxt, true) + ')'
          : '• Phạt nguội: 0 (Tha: 0)'
    );
    if (Number(s.totalOffDeduction) > 0) {
      lines.push('• Trừ lương ngày nghỉ (-): -' + utils.formatPLN(s.totalOffDeduction, true));
    }
    const specialDaysShare = (Array.isArray(s.dailyBreakdown) ? s.dailyBreakdown : []).filter(function (d) {
      return d && ((d.status === 'off' && d.offDeduct === true && d.offDeductAmount > 0) || d.isOvertimeDay === true);
    });
    if (specialDaysShare.length) {
      specialDaysShare.forEach(function (d) {
        if (d.isOvertimeDay === true) {
          lines.push('   ⚡ ' + utils.formatDateVN(d.date) + ': Ngày làm thêm (DT: ' + utils.formatPLN(d.revenue || 0, true) + ')');
        } else {
          lines.push('   💸 ' + utils.formatDateVN(d.date) + ': Nghỉ trừ lương -' + utils.formatPLN(d.offDeductAmount, true));
        }
      });
    }
    if (s.penalties && s.penalties.length) {
      s.penalties.forEach(function (p) {
        lines.push(
          '   - ' +
            utils.formatDateVN(p.date) +
            ': ' +
            utils.formatPLN(p.amount, true) +
            ' — ' +
            (p.reason || 'Phạt') +
            (p.note ? ' (' + p.note + ')' : '')
        );
      });
    }
    lines.push('• Đã tạm ứng (-): -' + utils.formatPLN(s.totalAdvance, true));
    if (s.advances && s.advances.length) {
      s.advances.forEach(function (a) {
        lines.push(
          '   • ' +
            utils.formatDateVN(a.date) +
            ': ' +
            utils.formatPLN(a.amount, true) +
            (a.reason ? ' — ' + a.reason : '')
        );
      });
    }
    const supportLbl = (s && s.isSnapshot && typeof s.supportLabel === 'string' && s.supportLabel.trim())
      ? s.supportLabel.trim()
      : ((calc && typeof calc.getSupportLabel === 'function') ? calc.getSupportLabel(state) : 'Hỗ trợ ăn nhậu');
    const supportAmtTxt = Math.max(0, Math.trunc(Number(s.supportAmount) || 0));
    lines.push('• ' + supportLbl + ' (+): ' + (supportAmtTxt > 0 ? '+' + utils.formatPLN(supportAmtTxt, true) : '0'));
    if (s && s.isSnapshot && Number(s.totalZus) > 0) {
      const zusLbl = (typeof s.zusLabel === 'string' && s.zusLabel.trim()) ? s.zusLabel.trim() : 'ZUS';
      lines.push('• ' + zusLbl + ' (chi hộ - lịch sử) (-): -' + utils.formatPLN(s.totalZus || 0, true));
    }
    lines.push('--------------------------------');
    lines.push('💰 THỰC LÃNH: ' + utils.formatPLN(s.netPay, true));
    if (s.payslipNote && String(s.payslipNote).trim()) {
      lines.push('📝 Ghi chú: ' + String(s.payslipNote).trim());
    }
    return lines.join('\n');
  }

  /**
   * 2. CSV Export (UTF-8 BOM for Vietnamese Excel, PLN)
   */
  function csvCell(val) {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function exportPayslipCSV(summaries, filenamePrefix) {
    const rows = [];
    rows.push([
      'Nhân viên',
      'Tiền thưởng',
      'Lương cứng',
      'Mốc chia 50/50',
      'Tổng doanh thu',
      'Lương theo doanh thu',
      'Tiền tip 100%',
      'Thưởng/Phạt đánh giá sao',
      'Số lần bị phạt sao',
      'Tổng phạt',
      'Tổng tạm ứng',
      ((calc && typeof calc.getSupportLabel === 'function') ? calc.getSupportLabel(state) : 'Hỗ trợ ăn nhậu') + '',
      'Thực lãnh',
      'Doanh thu còn lại của chủ',
      'Từ ngày',
      'Đến ngày',
      'Trạng thái',
      'Ngày làm thực tế',
      'Ngày nghỉ',
      'Ngày chưa có dữ liệu',
      'Ghi chú phiếu lương'
    ]);

    summaries.forEach(function (s) {
      const rNet =
        s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
      rows.push([
        s.employeeName,
        s.totalBonus || 0,
        s.baseSalary,
        s.splitThreshold,
        s.totalRevenue,
        s.revenueSalary,
        s.totalTip || 0,
        rNet,
        s.badRatingCount || 0,
        s.totalPenalty,
        s.totalAdvance,
        s.supportAmount || 0,
        s.netPay,
        s.ownerRemaining,
        utils.formatDateVN(s.startDate),
        utils.formatDateVN(s.endDate),
        statusLabelVN(s.status),
        s.workingDays,
        s.offDays,
        s.noDataDays,
        s.payslipNote || ''
      ]);
    });

    rows.push([]);
    rows.push(['CHI TIẾT THEO NGÀY & KHOẢN MỤC']);
    rows.push([
      'Nhân viên',
      'Ngày',
      'Loại',
      'Trạng thái ngày',
      'Số tiền',
      'Tip',
      'Đánh giá (sao)',
      'Lý do / Ghi chú'
    ]);

    summaries.forEach(function (s) {
      (s.dailyBreakdown || []).forEach(function (d) {
        if (d.status === 'nodata' && !d.tip && !d.rating && !d.bonusTotal && !d.penaltyTotal && !d.advanceTotal) return;
        const stText =
          d.status === 'worked' ? 'Làm việc' : d.status === 'off' ? 'Ngày nghỉ' : 'Chưa có dữ liệu';
        const noteCombined = [d.note || '', d.ratingNote ? 'Đánh giá: ' + d.ratingNote : ''].filter(Boolean).join(' | ');
        rows.push([
          s.employeeName,
          utils.formatDateVN(d.date),
          'Doanh thu / Chấm công',
          stText,
          d.status === 'worked' ? d.revenue : 0,
          d.tip || 0,
          d.rating ? d.rating + ' sao' : '',
          noteCombined
        ]);
      });
      (s.bonuses || []).forEach(function (b) {
        rows.push([
          s.employeeName,
          utils.formatDateVN(b.date),
          'Thưởng',
          '',
          b.amount,
          0,
          '',
          (b.reason || '') + (b.note ? ' - ' + b.note : '')
        ]);
      });
      (s.penalties || []).forEach(function (p) {
        rows.push([
          s.employeeName,
          utils.formatDateVN(p.date),
          'Phạt',
          '',
          p.amount,
          0,
          '',
          (p.reason || '') + (p.note ? ' - ' + p.note : '')
        ]);
      });
      (s.advances || []).forEach(function (a) {
        rows.push([
          s.employeeName,
          utils.formatDateVN(a.date),
          'Tạm ứng',
          '',
          a.amount,
          0,
          '',
          (a.reason || '') + (a.note ? ' - ' + a.note : '')
        ]);
      });
    });

    const csvText =
      '\uFEFF' +
      rows
        .map(function (r) {
          return r.map(csvCell).join(',');
        })
        .join('\r\n');

    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const fname =
      (filenamePrefix || 'phieu-luong') + '-' + utils.todayISO() + '.csv';
    downloadBlob(blob, fname);
  }

  /**
   * 3. High-DPI Canvas PNG Payslip Generator (PLN)
   */
  function exportPayslipPNG(s, appName) {
    const safeS = s && typeof s === 'object' ? s : {};
    const toInt = function (v) {
      const n = Number(v);
      return Number.isFinite(n) ? Math.trunc(n) : 0;
    };
    const toNonNegInt = function (v) {
      return Math.max(0, toInt(v));
    };
    const allDays = Array.isArray(safeS.dailyBreakdown) ? safeS.dailyBreakdown : [];
    const bonuses = Array.isArray(safeS.bonuses) ? safeS.bonuses : [];
    const penalties = Array.isArray(safeS.penalties) ? safeS.penalties : [];
    const advances = Array.isArray(safeS.advances) ? safeS.advances : [];
    const formatCompactDM = function (iso) {
      if (!iso || typeof iso !== 'string') return '';
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? parseInt(m[3], 10) + '/' + parseInt(m[2], 10) : iso;
    };
    const rowH = 48;
    const padV = 12;
    const dayRows = allDays.length ? Math.ceil(allDays.length / 3) : 0;
    const daysBlockH = dayRows ? 68 + dayRows * rowH + 44 : 0;
    const bonusBlockH = bonuses.length ? 60 + bonuses.length * 44 + 24 : 0;
    const penaltyBlockH = penalties.length ? 60 + penalties.length * 44 + 24 : 0;
    const advanceBlockH = advances.length ? 60 + advances.length * 44 + 24 : 0;

    const isLockedSnap = Boolean(safeS.isSnapshot || safeS.status === 'locked' || safeS.status === 'paid');
    const rawAutoNote =
      isLockedSnap && typeof safeS.autoPayslipNote === 'string'
        ? safeS.autoPayslipNote.trim()
        : '';
    const autoNoteStr = rawAutoNote.replace(/^\s*(?:✨\s*)?Ghi chú tự động\s*[:：\-–—]*\s*/i, '').trim();
    const noteStr =
      safeS.payslipNote !== undefined && safeS.payslipNote !== null && String(safeS.payslipNote).trim()
        ? String(safeS.payslipNote).trim()
        : '';
    const W = 1640;
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    const wrapLines = function (txt, fontSpec, maxW) {
      const out = [];
      if (!txt) return out;
      tempCtx.font = fontSpec;
      txt.split(/\r?\n/).forEach(function (para) {
        const words = para.split(/\s+/);
        let cur = '';
        words.forEach(function (w) {
          const test = cur ? cur + ' ' + w : w;
          if (tempCtx.measureText(test).width > maxW && cur) {
            out.push(cur);
            cur = w;
          } else {
            cur = test;
          }
        });
        if (cur) out.push(cur);
      });
      return out;
    };
    const autoNoteLineH = 44;
    const noteLineH = 36;
    const autoNoteLines = wrapLines(autoNoteStr, '700 31px -apple-system, BlinkMacSystemFont, sans-serif', W - 192);
    const noteLines = wrapLines(noteStr, '500 25px -apple-system, BlinkMacSystemFont, sans-serif', W - 192);
    const autoNoteBlockH = autoNoteLines.length ? 28 + autoNoteLines.length * autoNoteLineH + 28 : 0;
    const noteBlockH = noteLines.length ? 52 + noteLines.length * noteLineH + 36 : 0;

    const extraSunPng = toNonNegInt(safeS.extraSundaysCount);
    const extraHolPng = toNonNegInt(safeS.extraHolidaysCount);
    const overtimePng = toNonNegInt(safeS.overtimeDaysCount);
    const sunRevPng = toNonNegInt(safeS.sundayExtraRev);
    const holRevPng = toNonNegInt(safeS.holidayExtraRev);
    const otherRevPng = toNonNegInt(safeS.otherExtraRev);
    const extraRevPng = toNonNegInt(safeS.extraRev || (sunRevPng + holRevPng + otherRevPng));
    const hasFormulaSubLine =
      extraRevPng > 0 || overtimePng > 0 || extraSunPng > 0 || extraHolPng > 0;
    const formulaSubH = hasFormulaSubLine ? 32 : 0;

    const offDeductPng = toNonNegInt(safeS.totalOffDeduction);
    const offDeductRowH = offDeductPng > 0 ? 48 : 0;

    const H = Math.max(1256, 956 + formulaSubH + offDeductRowH + autoNoteBlockH + noteBlockH + daysBlockH + bonusBlockH + penaltyBlockH + advanceBlockH + 112);
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, W - 64, H - 64);

    ctx.fillStyle = '#0f766e';
    ctx.fillRect(32, 32, W - 64, 192);

    const salonTitle = appName && String(appName).trim() ? String(appName).trim() : 'Salon của tôi';
    const empNameSafe =
      safeS.employeeName && String(safeS.employeeName).trim() ? String(safeS.employeeName).trim() : 'Nhân viên';

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(salonTitle, W / 2, 92, W - 128);

    ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#e2f8f5';
    ctx.fillText('Phiếu lương của ' + empNameSafe, W / 2, 144, W - 128);

    ctx.font = '500 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText(
      'Kỳ lương: ' +
        utils.formatDateVN(safeS.startDate) +
        ' - ' +
        utils.formatDateVN(safeS.endDate) +
        '   |   Trạng thái: ' +
        statusLabelVN(safeS.status),
      W / 2,
      192,
      W - 128
    );
    ctx.textAlign = 'left';

    let y = 264;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(68, y, W - 136, 112);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(68, y, W - 136, 112);

    ctx.fillStyle = '#334155';
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(
      'Ngày làm thực tế: ' +
        toNonNegInt(safeS.workingDays) +
        ' ngày    |    Ngày nghỉ: ' +
        toNonNegInt(safeS.offDays) +
        ' ngày    |    Chưa có dữ liệu: ' +
        toNonNegInt(safeS.noDataDays) +
        ' ngày',
      100,
      y + 44,
      W - 200
    );
    ctx.fillText(
      'Lương cứng: ' +
        utils.formatPLN(toNonNegInt(safeS.baseSalary), true) +
        '    |    Mốc chia 50/50: ' +
        utils.formatPLN(toNonNegInt(safeS.splitThreshold), true) +
        '    |    Chế độ: ' +
        (safeS.formulaMode === 'split' ? 'Ăn chia 50/50' : 'Nhận lương cứng'),
      100,
      y + 86,
      W - 200
    );

    y += 152;

    function drawLineRow(label, value, bold, color) {
      ctx.fillStyle = color || '#0f172a';
      ctx.font = (bold ? '800 ' : '500 ') + '28px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(label, 80, y, W - 420);
      ctx.textAlign = 'right';
      ctx.fillText(value, W - 80, y);
      ctx.textAlign = 'left';
      y += 48;
    }

    drawLineRow('Tổng doanh thu trong kỳ', utils.formatPLN(toNonNegInt(safeS.totalRevenue), true), true, '#0f172a');
    drawLineRow('Lương theo doanh thu', utils.formatPLN(toNonNegInt(safeS.revenueSalary), true), false, '#4338ca');
    if (hasFormulaSubLine) {
      const baseSalPng = toNonNegInt(safeS.baseSalary);
      const revSalPng = toNonNegInt(safeS.revenueSalary);
      const totalRevPng = toNonNegInt(safeS.totalRevenue);
      const baseRevPng =
        safeS.baseRev !== undefined && safeS.baseRev !== null
          ? toNonNegInt(safeS.baseRev)
          : Math.max(0, totalRevPng - extraRevPng);
      const partsPng = [];
      if (overtimePng > 0) partsPng.push(overtimePng + ' ngày làm thêm');
      else {
        if (extraSunPng > 0) partsPng.push(extraSunPng + ' CN làm thêm');
        if (extraHolPng > 0) partsPng.push(extraHolPng + ' ngày lễ đi làm');
      }
      ctx.fillStyle = '#64748b';
      ctx.font = '500 23px -apple-system, BlinkMacSystemFont, sans-serif';
      let subLineTextPng = '';
      if (safeS.formulaMode === 'split') {
        subLineTextPng =
          'Vượt mốc (DT thường ' +
          utils.formatPLN(baseRevPng) +
          ')' +
          (partsPng.length ? ' · ' + partsPng.join(' + ') : '') +
          ' → (' +
          utils.formatPLN(baseRevPng) +
          ' + ' +
          utils.formatPLN(extraRevPng) +
          ') / 2 = ' +
          utils.formatPLN(revSalPng);
      } else {
        const halfExtraPng = Math.max(0, revSalPng - baseSalPng);
        const extraExprPng =
          otherRevPng === 0 && (sunRevPng > 0 || holRevPng > 0) && sunRevPng + holRevPng === extraRevPng
            ? '(' + utils.formatPLN(sunRevPng) + ' + ' + utils.formatPLN(holRevPng) + ') / 2'
            : utils.formatPLN(extraRevPng) + ' / 2';
        subLineTextPng =
          'Lương cứng ' +
          utils.formatPLN(baseSalPng) +
          (partsPng.length ? ' · ' + partsPng.join(' + ') : '') +
          ' → ' +
          utils.formatPLN(baseSalPng) +
          ' + ' +
          extraExprPng +
          ' = ' +
          utils.formatPLN(baseSalPng) +
          ' + ' +
          utils.formatPLN(halfExtraPng);
      }
      ctx.fillText(subLineTextPng, 96, y - 12, W - 192);
      y += 32;
    }
    const totalTipPng = toNonNegInt(safeS.totalTip);
    const unpaidTipPng =
      safeS.unpaidTip !== undefined && safeS.unpaidTip !== null
        ? toNonNegInt(safeS.unpaidTip)
        : Math.max(0, totalTipPng - toNonNegInt(safeS.paidTip));
    drawLineRow('Tổng tip (tham chiếu)', utils.formatPLN(totalTipPng, true), false, '#64748b');
    drawLineRow('Tip chưa trả (cộng vào lương)', '+' + utils.formatPLN(unpaidTipPng, true), false, '#0f766e');
    const bonusPng = toNonNegInt(safeS.totalBonus);
    drawLineRow(
      'Tiền thưởng (+)',
      bonusPng > 0 ? '+' + utils.formatPLN(bonusPng, true) : '0',
      false,
      bonusPng > 0 ? '#15803d' : '#64748b'
    );
    const rNetPng =
      safeS.reviewNet !== undefined && safeS.reviewNet !== null
        ? toInt(safeS.reviewNet)
        : toInt(safeS.reviewBonus) - toInt(safeS.reviewPenalty);
    const badCntPng = toNonNegInt(safeS.badRatingCount);
    if (safeS.reviewEnabled !== false || rNetPng !== 0) {
      drawLineRow(
        'Thưởng/Phạt đánh giá sao' +
          (badCntPng > 0 ? ' (' + badCntPng + ' lần bị phạt)' : ''),
        rNetPng !== 0 ? utils.formatSignedPLN(rNetPng, true) : '0',
        false,
        rNetPng > 0 ? '#15803d' : rNetPng < 0 ? '#b91c1c' : '#64748b'
      );
    }
    if (offDeductPng > 0) {
      drawLineRow('Trừ lương ngày nghỉ (-)', '-' + utils.formatPLN(offDeductPng, true), false, '#b91c1c');
    }
    drawLineRow('Đã tạm ứng (-)', '-' + utils.formatPLN(toNonNegInt(safeS.totalAdvance), true), false, '#b45309');
    const supportLblPdf = (safeS.isSnapshot && typeof safeS.supportLabel === 'string' && safeS.supportLabel.trim())
      ? safeS.supportLabel.trim()
      : ((typeof calc !== 'undefined' && calc && typeof calc.getSupportLabel === 'function') ? calc.getSupportLabel(state) : 'Hỗ trợ ăn nhậu');
    const supportAmtPdf = toNonNegInt(safeS.supportAmount);
    drawLineRow(supportLblPdf + ' (+)', (supportAmtPdf > 0 ? '+' + utils.formatPLN(supportAmtPdf, true) : '0'), false, supportAmtPdf > 0 ? '#15803d' : '#64748b');
    if (safeS.isSnapshot && toNonNegInt(safeS.totalZus) > 0) {
      const zusLblPdf = (typeof safeS.zusLabel === 'string' && safeS.zusLabel.trim()) ? safeS.zusLabel.trim() : 'ZUS';
      drawLineRow(zusLblPdf + ' (chi hộ - lịch sử) (-)', '-' + utils.formatPLN(toNonNegInt(safeS.totalZus), true), false, '#b45309');
    }

    ctx.fillStyle = '#f0fdfa';
    ctx.fillRect(68, y - 8, W - 136, 80);
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 3;
    ctx.strokeRect(68, y - 8, W - 136, 80);
    ctx.fillStyle = '#0f766e';
    ctx.font = '800 34px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('THỰC LÃNH', 96, y + 44);
    ctx.textAlign = 'right';
    ctx.fillText(utils.formatPLN(toInt(safeS.netPay), true), W - 96, y + 44);
    ctx.textAlign = 'left';
    y += 112;

    if (autoNoteLines.length) {
      const aBoxH = 28 + autoNoteLines.length * autoNoteLineH + 12;
      ctx.fillStyle = '#f0fdfa';
      ctx.fillRect(68, y - 16, W - 136, aBoxH);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(68, y - 16, W - 136, aBoxH);
      ctx.fillStyle = '#115e59';
      ctx.font = '700 31px -apple-system, BlinkMacSystemFont, sans-serif';
      autoNoteLines.forEach(function (ln, li) {
        ctx.fillText(ln, 92, y + 26 + li * autoNoteLineH);
      });
      y += aBoxH + 16;
    }

    if (noteLines.length) {
      const nBoxH = 52 + noteLines.length * noteLineH + 16;
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(68, y - 16, W - 136, nBoxH);
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 2;
      ctx.strokeRect(68, y - 16, W - 136, nBoxH);
      ctx.fillStyle = '#92400e';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('Ghi chú của salon:', 92, y + 20);
      ctx.fillStyle = '#78350f';
      ctx.font = '500 25px -apple-system, BlinkMacSystemFont, sans-serif';
      noteLines.forEach(function (ln, li) {
        ctx.fillText(ln, 92, y + 56 + li * noteLineH);
      });
      y += nBoxH + 20;
    }

    function drawSectionHeader(title, rightLegend, rightColor) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(68, y - 28, W - 136, 44);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(title, 84, y + 2);
      if (rightLegend) {
        ctx.textAlign = 'right';
        ctx.fillStyle = rightColor || '#64748b';
        ctx.font = '700 22px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(rightLegend, W - 84, y + 2);
        ctx.textAlign = 'left';
      }
      y += 40;
    }

    function drawRoundRect(x, ry, rw, rh, radius) {
      ctx.beginPath();
      ctx.moveTo(x + radius, ry);
      ctx.lineTo(x + rw - radius, ry);
      ctx.quadraticCurveTo(x + rw, ry, x + rw, ry + radius);
      ctx.lineTo(x + rw, ry + rh - radius);
      ctx.quadraticCurveTo(x + rw, ry + rh, x + rw - radius, ry + rh);
      ctx.lineTo(x + radius, ry + rh);
      ctx.quadraticCurveTo(x, ry + rh, x, ry + rh - radius);
      ctx.lineTo(x, ry + radius);
      ctx.quadraticCurveTo(x, ry, x + radius, ry);
      ctx.closePath();
    }

    if (allDays.length) {
      drawSectionHeader(
        'CHI TIẾT CHẤM CÔNG & DOANH THU THEO NGÀY',
        '● Đỏ: Ngày nghỉ (0)',
        '#dc2626'
      );
      const gridCols = 3;
      const boxX = 68;
      const boxW = W - 136;
      const colW = boxW / gridCols;
      const boxY = y - 12;
      const boxH = dayRows * rowH + padV * 2;

      drawRoundRect(boxX, boxY, boxW, boxH, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle vertical column dividers
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      for (let c = 1; c < gridCols; c++) {
        const divX = boxX + c * colW;
        ctx.beginPath();
        ctx.moveTo(divX, boxY + 8);
        ctx.lineTo(divX, boxY + boxH - 8);
        ctx.stroke();
      }

      for (let c = 0; c < gridCols; c++) {
        const colSlice = allDays.slice(c * dayRows, (c + 1) * dayRows);
        const colX = boxX + c * colW;
        colSlice.forEach(function (rawD, r) {
          const d = rawD && typeof rawD === 'object' ? rawD : {};
          const ry = boxY + padV + r * rowH;
          const isOff = d.status === 'off';
          const isWorked = d.status === 'worked';
          const dm = formatCompactDM(d.date);
          const valText = isOff ? '0' : isWorked ? utils.formatPLN(toInt(d.revenue), false) : '—';

          if (isOff) {
            drawRoundRect(colX + 12, ry + 4, colW - 24, rowH - 8, 8);
            ctx.fillStyle = '#fef2f2';
            ctx.fill();
          }

          if (r < colSlice.length - 1) {
            ctx.strokeStyle = '#f1f5f9';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(colX + 20, ry + rowH);
            ctx.lineTo(colX + colW - 20, ry + rowH);
            ctx.stroke();
          }

          ctx.fillStyle = isOff ? '#dc2626' : isWorked ? '#0f172a' : '#94a3b8';
          ctx.font = (isOff ? '700 ' : isWorked ? '600 ' : '500 ') + '25px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillText(dm + ' - ' + valText, colX + 28, ry + 32, colW - 56);
        });
      }

      y = boxY + boxH + 36;
    }

    if (bonuses.length) {
      drawSectionHeader('CHI TIẾT CÁC KHOẢN THƯỞNG');
      bonuses.forEach(function (rawB) {
        const b = rawB && typeof rawB === 'object' ? rawB : {};
        const txt =
          utils.formatDateVN(b.date) +
          ' — ' +
          (b.reason || 'Thưởng') +
          (b.note ? ' (' + b.note + ')' : '');
        ctx.fillStyle = '#15803d';
        ctx.font = '500 24px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 84, y, W - 380);
        ctx.textAlign = 'right';
        ctx.fillText('+' + utils.formatPLN(toNonNegInt(b.amount), true), W - 84, y);
        ctx.textAlign = 'left';
        y += 44;
      });
      y += 16;
    }

    if (penalties.length) {
      drawSectionHeader('CHI TIẾT CÁC KHOẢN PHẠT');
      penalties.forEach(function (rawP) {
        const p = rawP && typeof rawP === 'object' ? rawP : {};
        const txt =
          utils.formatDateVN(p.date) +
          ' — ' +
          (p.reason || 'Phạt') +
          (p.note ? ' (' + p.note + ')' : '');
        ctx.fillStyle = '#b91c1c';
        ctx.font = '500 24px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 84, y, W - 380);
        ctx.textAlign = 'right';
        ctx.fillText('-' + utils.formatPLN(toNonNegInt(p.amount), true), W - 84, y);
        ctx.textAlign = 'left';
        y += 44;
      });
      y += 16;
    }

    if (advances.length) {
      drawSectionHeader('CHI TIẾT TẠM ỨNG');
      advances.forEach(function (rawA) {
        const a = rawA && typeof rawA === 'object' ? rawA : {};
        const txt =
          utils.formatDateVN(a.date) +
          ' — ' +
          (a.reason || 'Tạm ứng') +
          (a.note ? ' (' + a.note + ')' : '');
        ctx.fillStyle = '#b45309';
        ctx.font = '500 24px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 84, y, W - 380);
        ctx.textAlign = 'right';
        ctx.fillText('-' + utils.formatPLN(toNonNegInt(a.amount), true), W - 84, y);
        ctx.textAlign = 'left';
        y += 44;
      });
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '400 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(
      'Xuất từ ' + salonTitle + ' lúc ' + utils.formatDateTimeVN(new Date().toISOString()),
      72,
      H - 56,
      W - 144
    );

    canvas.toBlob(function (blob) {
      if (!blob) {
        utils.showToast('Không thể tạo ảnh PNG phiếu lương.', 'error');
        return;
      }
      const fname =
        'phieu-luong-' +
        safeSlug(empNameSafe) +
        '-' +
        (safeS.startDate || '') +
        '-den-' +
        (safeS.endDate || '') +
        '.png';
      downloadBlob(blob, fname);
      utils.showToast('Đã xuất ảnh PNG phiếu lương cho ' + empNameSafe, 'success');
    }, 'image/png');
  }

  function printPayslips(htmlContent) {
    const area = document.getElementById('print-area');
    if (!area) return;
    area.innerHTML = htmlContent;
    setTimeout(function () {
      window.print();
    }, 60);
  }

  function maskEmailForBackup(email) {
    const s = String(email || '').trim();
    if (!s || s.indexOf('@') === -1) return '';
    const parts = s.split('@');
    const local = parts[0] || '';
    const domain = parts[1] || '';
    const prefix = local.slice(0, Math.min(2, local.length));
    return prefix + '***@' + domain;
  }

  function exportBackupJSON(state) {
    try {
      const salonName = (state && state.settings && state.settings.appName) || 'Salon của tôi';
      const supaAuth = App.supabaseSync && App.supabaseSync.authState ? App.supabaseSync.authState : null;
      const sessUser = supaAuth && supaAuth.session && supaAuth.session.user ? supaAuth.session.user : null;
      const backupOwnerUserId = String(
        (supaAuth && supaAuth.inspectingOwner && supaAuth.inspectingOwner.ownerId) ||
        (sessUser && sessUser.id) ||
        ''
      ).trim();
      const backupOwnerEmailMasked = maskEmailForBackup(sessUser && sessUser.email ? sessUser.email : '');
      const backupCreatedAt = new Date().toISOString();
      const payload = {
        app: salonName,
        version: (state && state.version) || 2,
        exportedAt: backupCreatedAt,
        backupCreatedAt: backupCreatedAt,
        backupOwnerUserId: backupOwnerUserId,
        backupOwnerEmailMasked: backupOwnerEmailMasked,
        settings: state ? state.settings : {},
        employees: state ? state.employees : [],
        dailyEntries: state ? state.dailyEntries : [],
        bonuses: state ? state.bonuses : [],
        penalties: state ? state.penalties : [],
        advances: state ? state.advances : [],
        periodSupports: (state && state.periodSupports) || {},
        ratings: (state && state.ratings) || [],
        salonClosedDays: (state && state.salonClosedDays) || [],
        salonClosedOverrides: (state && state.salonClosedOverrides) || {},
        salonDailyFinance: (state && state.salonDailyFinance) || {},
        salonCashCollections: (state && state.salonCashCollections) || {},
        empTipPayments: (state && state.empTipPayments) || {},
        salonExpenses: (state && state.salonExpenses) || {},
        closedPeriods: state ? state.closedPeriods : [],
        auditLogs: state ? state.auditLogs : []
      };
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const slug = safeSlug(salonName) || 'salon';
      const fileName = 'so-luong_' + slug + '_' + formatBackupTimestamp(new Date()) + '.json';

      const isMobileOrWebView = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      let shared = false;
      if (isMobileOrWebView && typeof File === 'function' && navigator.share && navigator.canShare) {
        try {
          const f = new File([blob], fileName, { type: 'application/json' });
          if (navigator.canShare({ files: [f] })) {
            navigator.share({ files: [f], title: fileName }).catch(function () {
              downloadBlob(blob, fileName);
            });
            shared = true;
          }
        } catch (shareErr) {
          shared = false;
        }
      }
      if (!shared) {
        downloadBlob(blob, fileName);
      }

      if (App.storage && typeof App.storage.markBackupCompleted === 'function') {
        App.storage.markBackupCompleted(state);
      }
      utils.showToast('Đã xuất tệp sao lưu JSON: ' + fileName, 'success');
    } catch (err) {
      utils.showToast('Không thể xuất tệp sao lưu JSON.', 'error');
    }
  }

  function exportStaffCloseReceiptPNG(opts) {
    try {
      const o = opts || {};
      const salonName = String(o.salonName || 'Salon').trim();
      const empName = String(o.empName || 'Nhân viên').trim();
      const dateISO = String(o.dateISO || '').trim();
      const dateLabel = utils.formatDateVN(dateISO) || dateISO;
      const cur = o.current || {};
      const prev = o.previous || null;
      const hasPrev = Boolean(prev && typeof prev === 'object');

      const w = 540;
      const pad = 24;
      const lineH = 26;
      const rowsCur = [
        { k: 'Thời điểm chốt:', v: cur.closedAt || '--:--' },
        { k: 'Số phiếu dịch vụ:', v: String(Math.trunc(Number(cur.itemCount) || 0)) + ' phiếu' },
        { k: 'Tổng Tiền mặt (TM):', v: utils.formatPLN(cur.totalCash || 0, true), diff: hasPrev ? (cur.totalCash || 0) - (prev.totalCash || 0) : 0 },
        { k: 'Tổng Thẻ:', v: utils.formatPLN(cur.totalCard || 0, true), diff: hasPrev ? (cur.totalCard || 0) - (prev.totalCard || 0) : 0 },
        { k: 'Tổng doanh thu:', v: utils.formatPLN(cur.totalRevenue || 0, true), diff: hasPrev ? (cur.totalRevenue || 0) - (prev.totalRevenue || 0) : 0, bold: true },
        { k: 'Tổng Tip:', v: utils.formatPLN(cur.totalTip || 0, true), diff: hasPrev ? (cur.totalTip || 0) - (prev.totalTip || 0) : 0 },
        { k: 'Tiền ứng:', v: utils.formatPLN(cur.advanceAmount || 0, true) }
      ];
      const rowsPrev = hasPrev
        ? [
            { k: 'Thời điểm chốt trước:', v: prev.closedAt || '--:--' },
            { k: 'Số phiếu trước:', v: String(Math.trunc(Number(prev.itemCount) || 0)) + ' phiếu' },
            { k: 'Tiền mặt (TM) trước:', v: utils.formatPLN(prev.totalCash || 0, true) },
            { k: 'Thẻ trước:', v: utils.formatPLN(prev.totalCard || 0, true) },
            { k: 'Doanh thu trước:', v: utils.formatPLN(prev.totalRevenue || 0, true), bold: true },
            { k: 'Tip trước:', v: utils.formatPLN(prev.totalTip || 0, true) }
          ]
        : [];

      const h = (hasPrev ? 195 + rowsPrev.length * lineH + 36 : 145) + rowsCur.length * lineH + 56;
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 0, w, 82);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(hasPrev ? 'XÁC NHẬN CHỐT SỔ LẠI (ĐỐI CHIẾU)' : 'XÁC NHẬN CHỐT SỔ NGÀY', pad, 34);
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(salonName + '  ·  NV: ' + empName + '  ·  Ngày: ' + dateLabel, pad, 60);

      let y = 108;
      const drawBlock = function (title, rows, accentColor) {
        ctx.fillStyle = accentColor;
        ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(title, pad, y);
        y += 10;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, y);
        ctx.lineTo(w - pad, y);
        ctx.stroke();
        y += 20;

        rows.forEach(function (r) {
          ctx.fillStyle = '#475569';
          ctx.font = (r.bold ? '700' : '500') + ' 13px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(r.k, pad, y);

          let valText = r.v;
          if (hasPrev && typeof r.diff === 'number' && r.diff !== 0) {
            const sign = r.diff > 0 ? '+' : '-';
            valText += '  (' + sign + utils.formatPLN(Math.abs(r.diff), true) + ')';
          }
          ctx.fillStyle = r.bold ? '#0f766e' : '#0f172a';
          ctx.font = (r.bold ? '800' : '700') + ' 13px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(valText, w - pad, y);
          ctx.textAlign = 'left';
          y += lineH;
        });
      };

      if (hasPrev) {
        drawBlock('1. LẦN CHỐT TRƯỚC', rowsPrev, '#b45309');
        y += 14;
        drawBlock('2. LẦN NÀY (SAU HOÀN TÁC)', rowsCur, '#0f766e');
      } else {
        drawBlock('THÔNG TIN CHỐT SỔ', rowsCur, '#0f766e');
      }

      y += 8;
      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('Lưu làm bằng chứng đối chiếu khi nhận lương · ' + new Date().toLocaleString('vi-VN'), pad, y);

      const dataUrl = canvas.toDataURL('image/png');
      const slugEmp = safeSlug(empName) || 'nv';
      const fileName = 'chot-so_' + slugEmp + '_' + (dateISO || 'today') + '.png';

      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            resolve({ ok: false, dataUrl: dataUrl, fileName: fileName });
            return;
          }
          const isMobileOrWebView = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
          if (isMobileOrWebView && typeof File === 'function' && navigator.share && navigator.canShare) {
            try {
              const f = new File([blob], fileName, { type: 'image/png' });
              if (navigator.canShare({ files: [f] })) {
                navigator.share({ files: [f], title: fileName })
                  .then(function () {
                    resolve({ ok: true, shared: true, dataUrl: dataUrl, fileName: fileName });
                  })
                  .catch(function () {
                    downloadBlob(blob, fileName);
                    resolve({ ok: true, shared: false, dataUrl: dataUrl, fileName: fileName });
                  });
                return;
              }
            } catch (e) { /* fallback to downloadBlob */ }
          }
          downloadBlob(blob, fileName);
          resolve({ ok: true, shared: false, dataUrl: dataUrl, fileName: fileName });
        }, 'image/png');
      });
    } catch (err) {
      console.error('exportStaffCloseReceiptPNG error:', err);
      return Promise.resolve({ ok: false, error: (err && err.message) || 'Lỗi tạo ảnh.' });
    }
  }

  function exportSalonDayClosePNG(opts) {
    try {
      const o = opts || {};
      const salonName = String(o.salonName || 'Salon').trim();
      const dateISO = String(o.dateISO || '').trim();
      const dateLabel = utils.formatDateVN(dateISO) || dateISO;
      const totalRev = Math.max(0, Math.trunc(Number(o.totalRevenue) || 0));
      const totalCash = Math.max(0, Math.trunc(Number(o.totalCash) || 0));
      const totalCard = Math.max(0, Math.trunc(Number(o.totalCard) || 0));
      const totalTip = Math.max(0, Math.trunc(Number(o.totalTip) || 0));
      const totalExp = Math.max(0, Math.trunc(Number(o.totalExpenses) || 0));
      const cashDiff = Math.trunc(Number(o.cashRemaining) || (totalCash - totalExp));
      const empRows = Array.isArray(o.employees) ? o.employees : [];

      const w = 560;
      const pad = 24;
      const lineH = 24;
      const h = 235 + Math.max(1, empRows.length) * lineH + 64;
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#0f766e';
      ctx.fillRect(0, 0, w, 78);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('CHỐT SỔ TỔNG NGÀY SALON', pad, 34);
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(salonName + '  ·  Ngày: ' + dateLabel, pad, 58);

      let y = 104;
      const summaryRows = [
        { k: 'Tổng doanh thu ngày:', v: utils.formatPLN(totalRev, true), bold: true },
        { k: 'Tiền mặt (TM):', v: utils.formatPLN(totalCash, true) },
        { k: 'Tiền thẻ (Card):', v: utils.formatPLN(totalCard, true) },
        { k: 'Tổng Tip:', v: utils.formatPLN(totalTip, true) },
        { k: 'Chi tiêu trong ngày:', v: '-' + utils.formatPLN(totalExp, true) },
        { k: 'TM còn lại trong ngày:', v: (cashDiff < 0 ? '-' : '') + utils.formatPLN(Math.abs(cashDiff), true), bold: true }
      ];
      summaryRows.forEach(function (r) {
        ctx.fillStyle = '#475569';
        ctx.font = (r.bold ? '700' : '500') + ' 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(r.k, pad, y);
        ctx.fillStyle = r.bold ? '#0f766e' : '#0f172a';
        ctx.font = (r.bold ? '800' : '700') + ' 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(r.v, w - pad, y);
        ctx.textAlign = 'left';
        y += lineH;
      });

      y += 10;
      ctx.fillStyle = '#0f766e';
      ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('CHI TIẾT THEO NHÂN VIÊN (' + empRows.length + ')', pad, y);
      y += 10;
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
      y += 20;

      if (!empRows.length) {
        ctx.fillStyle = '#64748b';
        ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('Chưa có dữ liệu nhân viên trong ngày.', pad, y);
        y += lineH;
      } else {
        empRows.forEach(function (er) {
          ctx.fillStyle = '#0f172a';
          ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(String(er.name || 'Nhân viên'), pad, y);
          ctx.fillStyle = '#334155';
          ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'right';
          const detail = utils.formatPLN(er.revenue || 0, true) + ' (TM ' + utils.formatPLN(er.cash || 0, false) + ' · Thẻ ' + utils.formatPLN(er.card || 0, false) + ')';
          ctx.fillText(detail, w - pad, y);
          ctx.textAlign = 'left';
          y += lineH;
        });
      }

      y += 8;
      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('Xuất dự phòng sổ sách · ' + new Date().toLocaleString('vi-VN'), pad, y);

      const dataUrl = canvas.toDataURL('image/png');
      const fileName = 'salon-chot-ngay_' + (dateISO || 'today') + '.png';
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            resolve({ ok: false, dataUrl: dataUrl, fileName: fileName });
            return;
          }
          const isMobileOrWebView = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
          if (isMobileOrWebView && typeof File === 'function' && navigator.share && navigator.canShare) {
            try {
              const f = new File([blob], fileName, { type: 'image/png' });
              if (navigator.canShare({ files: [f] })) {
                navigator.share({ files: [f], title: fileName })
                  .then(function () { resolve({ ok: true, shared: true, dataUrl: dataUrl, fileName: fileName }); })
                  .catch(function () {
                    downloadBlob(blob, fileName);
                    resolve({ ok: true, shared: false, dataUrl: dataUrl, fileName: fileName });
                  });
                return;
              }
            } catch (e) { /* ignore */ }
          }
          downloadBlob(blob, fileName);
          resolve({ ok: true, shared: false, dataUrl: dataUrl, fileName: fileName });
        }, 'image/png');
      });
    } catch (err) {
      console.error('exportSalonDayClosePNG error:', err);
      return Promise.resolve({ ok: false, error: (err && err.message) || 'Lỗi tạo ảnh.' });
    }
  }

  function exportSalonPeriodSummaryCSV(stateObj, year, month) {
    try {
      const st = stateObj || {};
      const y = Math.trunc(Number(year) || new Date().getFullYear());
      const m = Math.max(1, Math.min(12, Math.trunc(Number(month) || (new Date().getMonth() + 1))));
      const emps = (Array.isArray(st.employees) ? st.employees : []).filter(function (e) { return e && !e.isHidden; });
      const salonSum = calc.calculateSalonMonthlySummary(y, m, st);
      const fin = calc.calculateSalonMonthlyFinanceStats(y, m, st);

      const rows = [];
      rows.push([
        'Nhân viên',
        'Từ ngày',
        'Đến ngày',
        'Ngày làm',
        'Doanh thu',
        'Lương DT',
        'Tip 100%',
        'Thưởng',
        'Phạt',
        'Ứng',
        'Hỗ trợ',
        'Thực lãnh',
        'Còn lại của chủ'
      ]);
      emps.forEach(function (emp) {
        const s = calc.getActivePeriodSummary(emp, st);
        rows.push([
          emp.name || 'Nhân viên',
          utils.formatDateVN(s.startDate),
          utils.formatDateVN(s.endDate),
          s.workingDays || 0,
          s.totalRevenue || 0,
          s.revenueSalary || 0,
          s.totalTip || 0,
          s.totalBonus || 0,
          s.totalPenalty || 0,
          s.totalAdvance || 0,
          s.supportAmount || 0,
          s.netPay || 0,
          s.ownerRemaining || 0
        ]);
      });

      rows.push([]);
      rows.push(['TỔNG HỢP SALON THÁNG ' + m + '/' + y]);
      rows.push(['Tổng doanh thu salon', salonSum.totalSalonRevenue || 0]);
      rows.push(['Tổng TM trên lịch', fin.totalSalonCash || 0]);
      rows.push(['Tổng TM đã thu', fin.totalCashCollected || 0]);
      rows.push(['TM chưa thu', fin.uncollectedSalonCash || 0]);
      rows.push(['Tổng Thẻ trên lịch', fin.totalSalonCard || 0]);
      rows.push(['Tổng chi phí vận hành', salonSum.totalOperatingExpenses || 0]);
      rows.push(['Lợi nhuận ròng salon', salonSum.salonNetIncome || 0]);

      const csv = '\uFEFF' + rows.map(function (r) { return r.map(csvEscape).join(','); }).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const fileName = 'tong-hop-ky-luong_T' + m + '-' + y + '.csv';
      downloadBlob(blob, fileName);
      utils.showToast('Đã xuất file Excel/CSV kỳ lương: ' + fileName, 'success');
      return { ok: true, fileName: fileName };
    } catch (err) {
      utils.showToast('Không thể xuất file CSV kỳ lương.', 'error');
      return { ok: false };
    }
  }

  App.exporter = {
    statusLabelVN: statusLabelVN,
    formatPayslipShareText: formatPayslipShareText,
    formatPayslipZaloText: formatPayslipShareText,
    exportPayslipCSV: exportPayslipCSV,
    exportPayslipPNG: exportPayslipPNG,
    exportStaffCloseReceiptPNG: exportStaffCloseReceiptPNG,
    exportSalonDayClosePNG: exportSalonDayClosePNG,
    exportSalonPeriodSummaryCSV: exportSalonPeriodSummaryCSV,
    printPayslips: printPayslips,
    exportBackupJSON: exportBackupJSON
  };
})(typeof window !== 'undefined' ? window : globalThis);
