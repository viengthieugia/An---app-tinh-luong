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
    lines.push('🧾 ' + (appName || 'Số lương') + ' — PHIẾU LƯƠNG: ' + s.employeeName.toUpperCase());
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
    lines.push('• Tiền tip của khách (100%): +' + utils.formatPLN(s.totalTip || 0, true));
    lines.push(
      '• Thưởng đánh giá tốt cuối kỳ: ' +
        ((s.reviewBonus || 0) > 0
          ? '+' + utils.formatPLN(s.reviewBonus, true) + ' (Không có ngày 1–3★)'
          : '0 PLN' +
            ((s.badRatingCount || 0) > 0
              ? ' (Có ' + s.badRatingCount + ' ngày bị 1–3★)'
              : ''))
    );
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
    lines.push('• Tổng tiền làm thêm (+): +' + utils.formatPLN(s.totalOvertime || 0, true));
    if (s.overtimes && s.overtimes.length) {
      s.overtimes.forEach(function (o) {
        lines.push(
          '   + ' +
            utils.formatDateVN(o.date) +
            ': ' +
            utils.formatPLN(o.amount, true) +
            ' — ' +
            (o.reason || 'Làm thêm') +
            (o.note ? ' (' + o.note + ')' : '')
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
    lines.push('--------------------------------');
    lines.push('💰 THỰC LÃNH: ' + utils.formatPLN(s.netPay, true));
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
      'Tiền thưởng (PLN)',
      'Làm thêm (PLN)',
      'Lương cứng (PLN)',
      'Mốc chia 50/50 (PLN)',
      'Tổng doanh thu (PLN)',
      'Lương theo doanh thu (PLN)',
      'Tiền tip 100% (PLN)',
      'Thưởng đánh giá tốt (PLN)',
      'Số ngày bị 1-3 sao',
      'Tổng phạt (PLN)',
      'Tổng tạm ứng (PLN)',
      'Thực lãnh (PLN)',
      'Doanh thu còn lại của chủ (PLN)',
      'Từ ngày',
      'Đến ngày',
      'Trạng thái',
      'Ngày làm thực tế',
      'Ngày nghỉ',
      'Ngày chưa có dữ liệu'
    ]);

    summaries.forEach(function (s) {
      rows.push([
        s.employeeName,
        s.totalBonus || 0,
        s.totalOvertime || 0,
        s.baseSalary,
        s.splitThreshold,
        s.totalRevenue,
        s.revenueSalary,
        s.totalTip || 0,
        s.reviewBonus || 0,
        s.badRatingCount || 0,
        s.totalPenalty,
        s.totalAdvance,
        s.netPay,
        s.ownerRemaining,
        utils.formatDateVN(s.startDate),
        utils.formatDateVN(s.endDate),
        statusLabelVN(s.status),
        s.workingDays,
        s.offDays,
        s.noDataDays
      ]);
    });

    rows.push([]);
    rows.push(['CHI TIẾT THEO NGÀY & KHOẢN MỤC']);
    rows.push([
      'Nhân viên',
      'Ngày',
      'Loại',
      'Trạng thái ngày',
      'Số tiền (PLN)',
      'Tip (PLN)',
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
      (s.overtimes || []).forEach(function (o) {
        rows.push([
          s.employeeName,
          utils.formatDateVN(o.date),
          'Làm thêm',
          '',
          o.amount,
          0,
          '',
          (o.reason || '') + (o.note ? ' - ' + o.note : '')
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
    const overtimeBlockH = s.overtimes && s.overtimes.length ? 30 + s.overtimes.length * 22 + 12 : 0;
    const penaltyBlockH = s.penalties && s.penalties.length ? 30 + s.penalties.length * 22 + 12 : 0;
    const advanceBlockH = s.advances && s.advances.length ? 30 + s.advances.length * 22 + 12 : 0;

    const W = 820;
    const H = Math.max(588, 438 + daysBlockH + bonusBlockH + overtimeBlockH + penaltyBlockH + advanceBlockH + 56);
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
    ctx.fillRect(16, 16, W - 32, 74);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('PHIẾU LƯƠNG NHÂN VIÊN (PLN)', 36, 48);

    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText(
      'Kỳ lương: ' +
        utils.formatDateVN(s.startDate) +
        ' - ' +
        utils.formatDateVN(s.endDate) +
        '   |   Trạng thái: ' +
        statusLabelVN(s.status),
      36,
      72
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(s.employeeName, W - 36, 52);
    ctx.textAlign = 'left';

    let y = 116;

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
    drawLineRow('Tiền tip của khách (100% cho NV)', '+' + utils.formatPLN(s.totalTip || 0, true), false, '#0f766e');
    drawLineRow(
      'Tiền thưởng (+)',
      (s.totalBonus || 0) > 0 ? '+' + utils.formatPLN(s.totalBonus, true) : '0 PLN',
      false,
      (s.totalBonus || 0) > 0 ? '#15803d' : '#64748b'
    );
    drawLineRow(
      'Tiền làm thêm (+)',
      (s.totalOvertime || 0) > 0 ? '+' + utils.formatPLN(s.totalOvertime, true) : '0 PLN',
      false,
      (s.totalOvertime || 0) > 0 ? '#0f766e' : '#64748b'
    );
    drawLineRow(
      'Thưởng đánh giá tốt cuối kỳ' +
        ((s.badRatingCount || 0) > 0 ? ' (Có ' + s.badRatingCount + ' ngày 1–3★)' : ''),
      (s.reviewBonus || 0) > 0 ? '+' + utils.formatPLN(s.reviewBonus, true) : '0 PLN',
      false,
      (s.reviewBonus || 0) > 0 ? '#15803d' : '#b91c1c'
    );
    drawLineRow('Đã tạm ứng (-)', '-' + utils.formatPLN(s.totalAdvance, true), false, '#b45309');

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

    if (s.overtimes && s.overtimes.length) {
      drawSectionHeader('CHI TIẾT LÀM THÊM');
      s.overtimes.forEach(function (o) {
        const txt =
          utils.formatDateVN(o.date) +
          ' — ' +
          (o.reason || 'Làm thêm') +
          (o.note ? ' (' + o.note + ')' : '');
        ctx.fillStyle = '#0f766e';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(txt.slice(0, 62), 42, y);
        ctx.textAlign = 'right';
        ctx.fillText('+' + utils.formatPLN(o.amount, true), W - 42, y);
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
      'Xuất từ ' + (appName || 'Số lương') + ' lúc ' + utils.formatDateTimeVN(new Date().toISOString()),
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
      app: (state.settings && state.settings.appName) || 'Số lương',
      version: state.version || 2,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      employees: state.employees,
      dailyEntries: state.dailyEntries,
      bonuses: state.bonuses,
      overtimes: state.overtimes || [],
      penalties: state.penalties,
      advances: state.advances,
      ratings: state.ratings || [],
      salonClosedDays: state.salonClosedDays || [],
      salonClosedOverrides: state.salonClosedOverrides || {},
      salonDailyFinance: state.salonDailyFinance || {},
      salonCashCollections: state.salonCashCollections || {},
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
