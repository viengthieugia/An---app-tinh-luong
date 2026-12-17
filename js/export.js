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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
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
    lines.push('🧾 ' + (appName || 'Sổ Lương') + ' — PHIẾU LƯƠNG: ' + s.employeeName.toUpperCase());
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
      if (!s || s.formulaMode === 'split') return;
      const extraSunCnt = Math.max(0, Math.trunc(Number(s.extraSundaysCount) || 0));
      const extraHolCnt = Math.max(0, Math.trunc(Number(s.extraHolidaysCount) || 0));
      const sunRev = Math.max(0, Math.trunc(Number(s.sundayExtraRev) || 0));
      const holRev = Math.max(0, Math.trunc(Number(s.holidayExtraRev) || 0));
      const extraRevVal = Math.max(0, Math.trunc(Number(s.extraRev) || (sunRev + holRev)));
      if (extraRevVal <= 0 && extraSunCnt <= 0 && extraHolCnt <= 0) return;
      const baseSalVal = Math.max(0, Math.trunc(Number(s.baseSalary) || 0));
      const revSalVal = Math.max(0, Math.trunc(Number(s.revenueSalary) || 0));
      const halfExtraVal = Math.max(0, revSalVal - baseSalVal);
      const parts = [];
      if (extraSunCnt > 0) parts.push(extraSunCnt + ' CN làm thêm');
      if (extraHolCnt > 0) parts.push(extraHolCnt + ' ngày lễ đi làm');
      lines.push(
        '  ↳ Lương cứng ' +
          utils.formatPLN(baseSalVal) +
          (parts.length ? ' · ' + parts.join(' + ') : '') +
          ' (DT: ' +
          utils.formatPLN(extraRevVal) +
          ') → ' +
          utils.formatPLN(baseSalVal) +
          ' + (' +
          utils.formatPLN(sunRev) +
          ' + ' +
          utils.formatPLN(holRev) +
          ') / 2 = ' +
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
    lines.push('• Tổng phạt (-): -' + utils.formatPLN(s.totalPenalty, true));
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
    const zusLbl = (s && s.isSnapshot && typeof s.zusLabel === 'string' && s.zusLabel.trim())
      ? s.zusLabel.trim()
      : ((calc && typeof calc.getZusLabel === 'function') ? calc.getZusLabel(state) : 'ZUS');
    lines.push('• ' + zusLbl + ' (chi hộ) (-): -' + utils.formatPLN(s.totalZus || 0, true));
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
      ((calc && typeof calc.getZusLabel === 'function') ? calc.getZusLabel(state) : 'ZUS') + '',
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
        s.totalZus || 0,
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
    const allDays = s.dailyBreakdown || [];
    const formatCompactDM = function (iso) {
      if (!iso || typeof iso !== 'string') return '';
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? parseInt(m[3], 10) + '/' + parseInt(m[2], 10) : iso;
    };
    const dayRows = allDays.length ? Math.ceil(allDays.length / 3) : 0;
    const daysBlockH = dayRows ? 34 + dayRows * 24 + 22 : 0;
    const bonusBlockH = s.bonuses && s.bonuses.length ? 30 + s.bonuses.length * 22 + 12 : 0;
    const penaltyBlockH = s.penalties && s.penalties.length ? 30 + s.penalties.length * 22 + 12 : 0;
    const advanceBlockH = s.advances && s.advances.length ? 30 + s.advances.length * 22 + 12 : 0;

    const isLockedSnap = Boolean(s && (s.isSnapshot || s.status === 'locked' || s.status === 'paid'));
    const autoNoteStr =
      isLockedSnap && s && typeof s.autoPayslipNote === 'string' && s.autoPayslipNote.trim()
        ? s.autoPayslipNote.trim()
        : '';
    const noteStr = s && s.payslipNote && String(s.payslipNote).trim() ? String(s.payslipNote).trim() : '';
    const W = 820;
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
    const autoNoteLines = wrapLines(autoNoteStr, '700 15.5px -apple-system, BlinkMacSystemFont, sans-serif', W - 96);
    const noteLines = wrapLines(noteStr, '500 12.5px -apple-system, BlinkMacSystemFont, sans-serif', W - 96);
    const autoNoteBlockH = autoNoteLines.length ? 30 + autoNoteLines.length * 22 + 16 : 0;
    const noteBlockH = noteLines.length ? 30 + noteLines.length * 18 + 14 : 0;

    const H = Math.max(628, 478 + autoNoteBlockH + noteBlockH + daysBlockH + bonusBlockH + penaltyBlockH + advanceBlockH + 56);
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    ctx.fillStyle = '#0f766e';
    ctx.fillRect(16, 16, W - 32, 96);

    const salonTitle = appName && String(appName).trim() ? String(appName).trim() : 'Sổ Lương';
    const empNameSafe =
      s && s.employeeName && String(s.employeeName).trim() ? String(s.employeeName).trim() : 'Nhân viên';

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(salonTitle, W / 2, 46);

    ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#e2f8f5';
    ctx.fillText('Phiếu lương của ' + empNameSafe, W / 2, 72);

    ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText(
      'Kỳ lương: ' +
        utils.formatDateVN(s.startDate) +
        ' - ' +
        utils.formatDateVN(s.endDate) +
        '   |   Trạng thái: ' +
        statusLabelVN(s.status),
      W / 2,
      96
    );
    ctx.textAlign = 'left';

    let y = 132;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(34, y, W - 68, 56);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(34, y, W - 68, 56);

    ctx.fillStyle = '#334155';
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(
      'Ngày làm thực tế: ' +
        s.workingDays +
        ' ngày    |    Ngày nghỉ: ' +
        s.offDays +
        ' ngày    |    Chưa có dữ liệu: ' +
        s.noDataDays +
        ' ngày',
      50,
      y + 22
    );
    ctx.fillText(
      'Lương cứng: ' +
        utils.formatPLN(s.baseSalary, true) +
        '    |    Mốc chia 50/50: ' +
        utils.formatPLN(s.splitThreshold, true) +
        '    |    Chế độ: ' +
        (s.formulaMode === 'split' ? 'Ăn chia 50/50' : 'Nhận lương cứng'),
      50,
      y + 43
    );

    y += 76;

    function drawLineRow(label, value, bold, color) {
      ctx.fillStyle = color || '#0f172a';
      ctx.font = (bold ? '800 ' : '500 ') + '14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(label, 40, y);
      ctx.textAlign = 'right';
      ctx.fillText(value, W - 40, y);
      ctx.textAlign = 'left';
      y += 24;
    }

    drawLineRow('Tổng doanh thu trong kỳ', utils.formatPLN(s.totalRevenue, true), true, '#0f172a');
    drawLineRow('Lương theo doanh thu', utils.formatPLN(s.revenueSalary, true), false, '#4338ca');
    if (s && s.formulaMode !== 'split') {
      const extraSunPng = Math.max(0, Math.trunc(Number(s.extraSundaysCount) || 0));
      const extraHolPng = Math.max(0, Math.trunc(Number(s.extraHolidaysCount) || 0));
      const sunRevPng = Math.max(0, Math.trunc(Number(s.sundayExtraRev) || 0));
      const holRevPng = Math.max(0, Math.trunc(Number(s.holidayExtraRev) || 0));
      const extraRevPng = Math.max(0, Math.trunc(Number(s.extraRev) || (sunRevPng + holRevPng)));
      if (extraRevPng > 0 || extraSunPng > 0 || extraHolPng > 0) {
        const baseSalPng = Math.max(0, Math.trunc(Number(s.baseSalary) || 0));
        const revSalPng = Math.max(0, Math.trunc(Number(s.revenueSalary) || 0));
        const halfExtraPng = Math.max(0, revSalPng - baseSalPng);
        const partsPng = [];
        if (extraSunPng > 0) partsPng.push(extraSunPng + ' CN làm thêm');
        if (extraHolPng > 0) partsPng.push(extraHolPng + ' ngày lễ đi làm');
        ctx.fillStyle = '#64748b';
        ctx.font = '500 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(
          'Lương cứng ' +
            utils.formatPLN(baseSalPng) +
            (partsPng.length ? ' · ' + partsPng.join(' + ') : '') +
            ' → ' +
            utils.formatPLN(baseSalPng) +
            ' + (' +
            utils.formatPLN(sunRevPng) +
            ' + ' +
            utils.formatPLN(holRevPng) +
            ') / 2 = ' +
            utils.formatPLN(baseSalPng) +
            ' + ' +
            utils.formatPLN(halfExtraPng),
          48,
          y - 6
        );
        y += 16;
      }
    }
    const totalTipPng = Math.max(0, Math.trunc(Number(s.totalTip) || 0));
    const unpaidTipPng =
      s.unpaidTip !== undefined
        ? Math.max(0, Math.trunc(Number(s.unpaidTip) || 0))
        : Math.max(0, totalTipPng - (s.paidTip || 0));
    drawLineRow('Tổng tip (tham chiếu)', utils.formatPLN(totalTipPng, true), false, '#64748b');
    drawLineRow('Tip chưa trả (cộng vào lương)', '+' + utils.formatPLN(unpaidTipPng, true), false, '#0f766e');
    drawLineRow(
      'Tiền thưởng (+)',
      (s.totalBonus || 0) > 0 ? '+' + utils.formatPLN(s.totalBonus, true) : '0',
      false,
      (s.totalBonus || 0) > 0 ? '#15803d' : '#64748b'
    );
    const rNetPng =
      s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
    if (s.reviewEnabled !== false || rNetPng !== 0) {
      drawLineRow(
        'Thưởng/Phạt đánh giá sao' +
          ((s.badRatingCount || 0) > 0 ? ' (' + s.badRatingCount + ' lần bị phạt)' : ''),
        rNetPng !== 0 ? utils.formatSignedPLN(rNetPng, true) : '0',
        false,
        rNetPng > 0 ? '#15803d' : rNetPng < 0 ? '#b91c1c' : '#64748b'
      );
    }
    drawLineRow('Đã tạm ứng (-)', '-' + utils.formatPLN(s.totalAdvance, true), false, '#b45309');
    const zusLblPdf = (s && s.isSnapshot && typeof s.zusLabel === 'string' && s.zusLabel.trim())
      ? s.zusLabel.trim()
      : ((calc && typeof calc.getZusLabel === 'function') ? calc.getZusLabel(state) : 'ZUS');
    drawLineRow(zusLblPdf + ' (chi hộ) (-)', '-' + utils.formatPLN(s.totalZus || 0, true), false, '#b45309');

    ctx.fillStyle = '#f0fdfa';
    ctx.fillRect(34, y - 4, W - 68, 40);
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(34, y - 4, W - 68, 40);
    ctx.fillStyle = '#0f766e';
    ctx.font = '800 17px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('THỰC LÃNH', 48, y + 22);
    ctx.textAlign = 'right';
    ctx.fillText(utils.formatPLN(s.netPay, true), W - 48, y + 22);
    ctx.textAlign = 'left';
    y += 56;

    if (autoNoteLines.length) {
      const aBoxH = 30 + autoNoteLines.length * 22 + 8;
      ctx.fillStyle = '#f0fdfa';
      ctx.fillRect(34, y - 8, W - 68, aBoxH);
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(34, y - 8, W - 68, aBoxH);
      ctx.fillStyle = '#0f766e';
      ctx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('✨ Ghi chú tự động:', 46, y + 11);
      ctx.fillStyle = '#115e59';
      ctx.font = '700 15.5px -apple-system, BlinkMacSystemFont, sans-serif';
      autoNoteLines.forEach(function (ln, li) {
        ctx.fillText(ln, 46, y + 32 + li * 22);
      });
      y += aBoxH + 8;
    }

    if (noteLines.length) {
      const nBoxH = 26 + noteLines.length * 18 + 8;
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(34, y - 8, W - 68, nBoxH);
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 1;
      ctx.strokeRect(34, y - 8, W - 68, nBoxH);
      ctx.fillStyle = '#92400e';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('Ghi chú của salon:', 46, y + 10);
      ctx.fillStyle = '#78350f';
      ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
      noteLines.forEach(function (ln, li) {
        ctx.fillText(ln, 46, y + 28 + li * 18);
      });
      y += nBoxH + 10;
    }

    function drawSectionHeader(title, rightLegend, rightColor) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(34, y - 14, W - 68, 22);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(title, 42, y + 1);
      if (rightLegend) {
        ctx.textAlign = 'right';
        ctx.fillStyle = rightColor || '#64748b';
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(rightLegend, W - 42, y + 1);
        ctx.textAlign = 'left';
      }
      y += 20;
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
      const boxX = 34;
      const boxW = W - 68;
      const colW = boxW / gridCols;
      const rowH = 24;
      const padV = 6;
      const boxY = y - 6;
      const boxH = dayRows * rowH + padV * 2;

      drawRoundRect(boxX, boxY, boxW, boxH, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle vertical column dividers
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      for (let c = 1; c < gridCols; c++) {
        const divX = boxX + c * colW;
        ctx.beginPath();
        ctx.moveTo(divX, boxY + 4);
        ctx.lineTo(divX, boxY + boxH - 4);
        ctx.stroke();
      }

      for (let c = 0; c < gridCols; c++) {
        const colSlice = allDays.slice(c * dayRows, (c + 1) * dayRows);
        const colX = boxX + c * colW;
        colSlice.forEach(function (d, r) {
          const ry = boxY + padV + r * rowH;
          const isOff = d.status === 'off';
          const isWorked = d.status === 'worked';
          const dm = formatCompactDM(d.date);
          const valText = isOff ? '0' : isWorked ? utils.formatPLN(d.revenue, false) : '—';

          if (isOff) {
            drawRoundRect(colX + 6, ry + 2, colW - 12, rowH - 4, 4);
            ctx.fillStyle = '#fef2f2';
            ctx.fill();
          }

          if (r < colSlice.length - 1) {
            ctx.strokeStyle = '#f1f5f9';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(colX + 10, ry + rowH);
            ctx.lineTo(colX + colW - 10, ry + rowH);
            ctx.stroke();
          }

          ctx.fillStyle = isOff ? '#dc2626' : isWorked ? '#0f172a' : '#94a3b8';
          ctx.font = (isOff ? '700 ' : isWorked ? '600 ' : '500 ') + '12.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillText(dm + ' - ' + valText, colX + 14, ry + 16);
        });
      }

      y = boxY + boxH + 18;
    }

    if (s.bonuses && s.bonuses.length) {
      drawSectionHeader('CHI TIẾT CÁC KHOẢN THƯỞNG');
      s.bonuses.forEach(function (b) {
        const txt =
          utils.formatDateVN(b.date) +
          ' — ' +
          (b.reason || 'Thưởng') +
          (b.note ? ' (' + b.note + ')' : '');
        ctx.fillStyle = '#15803d';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 42, y);
        ctx.textAlign = 'right';
        ctx.fillText('+' + utils.formatPLN(b.amount, true), W - 42, y);
        ctx.textAlign = 'left';
        y += 22;
      });
      y += 8;
    }

    if (s.penalties && s.penalties.length) {
      drawSectionHeader('CHI TIẾT CÁC KHOẢN PHẠT');
      s.penalties.forEach(function (p) {
        const txt =
          utils.formatDateVN(p.date) +
          ' — ' +
          (p.reason || 'Phạt') +
          (p.note ? ' (' + p.note + ')' : '');
        ctx.fillStyle = '#b91c1c';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 42, y);
        ctx.textAlign = 'right';
        ctx.fillText('-' + utils.formatPLN(p.amount, true), W - 42, y);
        ctx.textAlign = 'left';
        y += 22;
      });
      y += 8;
    }

    if (s.advances && s.advances.length) {
      drawSectionHeader('CHI TIẾT TẠM ỨNG');
      s.advances.forEach(function (a) {
        const txt =
          utils.formatDateVN(a.date) +
          ' — ' +
          (a.reason || 'Tạm ứng') +
          (a.note ? ' (' + a.note + ')' : '');
        ctx.fillStyle = '#b45309';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 42, y);
        ctx.textAlign = 'right';
        ctx.fillText('-' + utils.formatPLN(a.amount, true), W - 42, y);
        ctx.textAlign = 'left';
        y += 22;
      });
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '400 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(
      'Xuất từ ' + (appName || 'Sổ Lương') + ' lúc ' + utils.formatDateTimeVN(new Date().toISOString()),
      36,
      H - 28
    );

    canvas.toBlob(function (blob) {
      if (!blob) {
        utils.showToast('Không thể tạo ảnh PNG phiếu lương.', 'error');
        return;
      }
      const fname =
        'phieu-luong-' +
        safeSlug(s.employeeName) +
        '-' +
        s.startDate +
        '-den-' +
        s.endDate +
        '.png';
      downloadBlob(blob, fname);
      utils.showToast('Đã xuất ảnh PNG phiếu lương cho ' + s.employeeName, 'success');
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

  function exportBackupJSON(state) {
    const payload = {
      app: (state.settings && state.settings.appName) || 'Sổ Lương',
      version: state.version || 2,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      employees: state.employees,
      dailyEntries: state.dailyEntries,
      bonuses: state.bonuses,
      penalties: state.penalties,
      advances: state.advances,
      zus: state.zus || [],
      ratings: state.ratings || [],
      salonClosedDays: state.salonClosedDays || [],
      salonClosedOverrides: state.salonClosedOverrides || {},
      salonDailyFinance: state.salonDailyFinance || {},
      salonCashCollections: state.salonCashCollections || {},
      empTipPayments: state.empTipPayments || {},
      salonExpenses: state.salonExpenses || {},
      closedPeriods: state.closedPeriods,
      auditLogs: state.auditLogs
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, 'sao-luu-so-luong-' + utils.todayISO() + '.json');
    App.storage.markBackupCompleted(state);
    utils.showToast('Đã xuất tệp sao lưu JSON thành công!', 'success');
  }

  App.exporter = {
    statusLabelVN: statusLabelVN,
    formatPayslipShareText: formatPayslipShareText,
    formatPayslipZaloText: formatPayslipShareText,
    exportPayslipCSV: exportPayslipCSV,
    exportPayslipPNG: exportPayslipPNG,
    printPayslips: printPayslips,
    exportBackupJSON: exportBackupJSON
  };
})(typeof window !== 'undefined' ? window : globalThis);
