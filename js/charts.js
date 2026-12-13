(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function formatCompactPLN(val) {
    const abs = Math.abs(val);
    if (abs >= 1000000) {
      return (val / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (abs >= 100000) {
      return Math.round(val / 1000) + 'k';
    }
    return utils.formatPLN(val);
  }

  function setupCanvas(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height || 300));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, width: width, height: height };
  }

  function bindTooltip(canvas, tooltipEl, hitTargets) {
    if (!tooltipEl) return;
    canvas.onmousemove = function (ev) {
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      let hit = null;
      for (let i = 0; i < hitTargets.length; i++) {
        const t = hitTargets[i];
        if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
          hit = t;
          break;
        }
      }
      if (hit) {
        tooltipEl.innerHTML = hit.html;
        tooltipEl.classList.remove('hidden');
        const left = Math.min(rect.width - 210, Math.max(8, x + 12));
        const top = Math.max(8, y - 56);
        tooltipEl.style.left = left + 'px';
        tooltipEl.style.top = top + 'px';
      } else {
        tooltipEl.classList.add('hidden');
      }
    };
    canvas.onmouseleave = function () {
      tooltipEl.classList.add('hidden');
    };
  }

  function renderEmployeeRevenueChart(canvas, tooltipEl, summaries, opts) {
    if (!canvas) return null;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const items = summaries || [];
    const maxVal = Math.max(
      100,
      items.reduce(function (m, s) {
        return Math.max(m, s.totalRevenue || 0, s.splitThreshold || 0, s.revenueSalary || 0);
      }, 0)
    );
    const hasAnyRevenue = items.some(function (s) {
      return (s.totalRevenue || 0) > 0;
    });

    const isNarrow = width < 460;
    const padL = isNarrow ? 42 : 56;
    const padR = isNarrow ? 8 : 16;
    const padT = 32;
    const padB = 46;
    const plotW = Math.max(120, width - padL - padR);
    const plotH = Math.max(80, height - padT - padB);

    ctx.font = (isNarrow ? '600 10px' : '600 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let lx = padL;
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(lx, 8, 9, 9);
    ctx.fillStyle = '#334155';
    const revLbl = 'Doanh thu';
    ctx.fillText(revLbl, lx + 13, 13);
    lx += 13 + ctx.measureText(revLbl).width + (isNarrow ? 10 : 16);

    ctx.fillStyle = '#4338ca';
    ctx.fillRect(lx, 8, 9, 9);
    ctx.fillStyle = '#334155';
    const salLbl = 'Lương DT';
    ctx.fillText(salLbl, lx + 13, 13);
    lx += 13 + ctx.measureText(salLbl).width + (isNarrow ? 10 : 16);

    if (lx + 65 <= width - padR) {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 12.5);
      ctx.lineTo(lx + 12, 12.5);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillText('Mốc 50/50', lx + 16, 13);
    }

    const steps = 4;
    ctx.font = (isNarrow ? '500 10px' : '500 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const y = padT + plotH - (plotH * i) / steps;
      ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(formatCompactPLN(val), padL - 6, y);
    }

    const groupW = plotW / Math.max(1, items.length);
    const barW = Math.min(28, Math.max(8, groupW * 0.28));
    const hitTargets = [];

    items.forEach(function (s, idx) {
      const cx = padL + groupW * idx + groupW / 2;
      const revH = (Math.max(0, s.totalRevenue) / maxVal) * plotH;
      const salH = (Math.max(0, s.revenueSalary) / maxVal) * plotH;
      const threshY = padT + plotH - (Math.max(0, s.splitThreshold) / maxVal) * plotH;

      const x1 = cx - barW - 2;
      const y1 = padT + plotH - revH;
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x1, y1, barW, revH, [4, 4, 0, 0]) : ctx.rect(x1, y1, barW, revH);
      ctx.fill();

      const x2 = cx + 2;
      const y2 = padT + plotH - salH;
      ctx.fillStyle = '#4338ca';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x2, y2, barW, salH, [4, 4, 0, 0]) : ctx.rect(x2, y2, barW, salH);
      ctx.fill();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1 - 4, threshY);
      ctx.lineTo(x2 + barW + 4, threshY);
      ctx.stroke();

      if (s.totalRevenue > 0) {
        ctx.fillStyle = '#0f172a';
        ctx.font = (isNarrow ? '700 9.5px' : '700 10px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatCompactPLN(s.totalRevenue), cx, Math.min(y1, y2) - 4);
      }

      ctx.fillStyle = '#334155';
      ctx.font = (isNarrow ? '600 10.5px' : '600 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const maxChars = isNarrow && items.length > 4 ? 7 : items.length > 6 ? 9 : 13;
      const shortName =
        s.employeeName.length > maxChars ? s.employeeName.slice(0, maxChars - 1) + '…' : s.employeeName;
      ctx.fillText(shortName, cx, padT + plotH + 8);
      ctx.fillStyle = '#64748b';
      ctx.font = (isNarrow ? '500 9.5px' : '500 10px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(s.workingDays + ' ngày', cx, padT + plotH + 23);

      hitTargets.push({
        x: padL + groupW * idx,
        y: padT,
        w: groupW,
        h: plotH,
        html:
          '<strong>' +
          utils.escapeHTML(s.employeeName) +
          '</strong><br/>' +
          'Doanh thu: <b>' +
          utils.formatPLN(s.totalRevenue, true) +
          '</b><br/>' +
          'Tip khách: <b>' +
          utils.formatPLN(s.totalTip || 0, true) +
          '</b><br/>' +
          'Mốc chia 50/50: ' +
          utils.formatPLN(s.splitThreshold, true) +
          '<br/>' +
          'Lương theo DT: <b>' +
          utils.formatPLN(s.revenueSalary, true) +
          '</b><br/>' +
          'Thưởng đánh giá: <b>' +
          ((s.reviewBonus || 0) > 0 ? '+' + utils.formatPLN(s.reviewBonus, true) : '0 PLN') +
          '</b><br/>' +
          'Thực lãnh: ' +
          utils.formatPLN(s.netPay, true)
      });
    });

    if (!hasAnyRevenue) {
      const emptyMsg =
        (opts && opts.emptyText) ||
        'Chưa có doanh thu trong tháng này — hãy nhập ở mục Ghi sổ hàng ngày';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillRect(padL + 8, padT + plotH / 2 - 20, plotW - 16, 40);
      ctx.fillStyle = '#64748b';
      ctx.font = (isNarrow ? '600 11px' : '600 12px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emptyMsg, padL + plotW / 2, padT + plotH / 2, plotW - 24);
    }

    bindTooltip(canvas, tooltipEl, hitTargets);
    return { padL: padL, padR: padR, width: width };
  }

  function renderMonthlyRevenueChart(canvas, tooltipEl, monthlyData) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const data = (monthlyData || []).slice(-12);
    if (!data.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'Chưa có dữ liệu theo tháng để so sánh. Bắt đầu ghi sổ để xem xu hướng!',
        width / 2,
        height / 2
      );
      if (tooltipEl) tooltipEl.classList.add('hidden');
      return;
    }

    const maxVal = Math.max(
      100,
      data.reduce(function (m, d) {
        return Math.max(m, d.totalRevenue, d.totalSalary, Math.max(0, d.totalOwnerRemaining));
      }, 0)
    );

    const padL = 56;
    const padR = 16;
    const padT = 32;
    const padB = 42;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(padL, 8, 10, 10);
    ctx.fillStyle = '#334155';
    ctx.fillText('Tổng doanh thu (PLN)', padL + 14, 17);

    ctx.fillStyle = '#4338ca';
    ctx.fillRect(padL + 136, 8, 10, 10);
    ctx.fillStyle = '#334155';
    ctx.fillText('Còn lại của chủ', padL + 150, 17);

    const steps = 4;
    ctx.font = '500 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const y = padT + plotH - (plotH * i) / steps;
      ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(formatCompactPLN(val), padL - 6, y);
    }

    const groupW = plotW / data.length;
    const barW = Math.min(26, Math.max(10, groupW * 0.28));
    const hitTargets = [];

    data.forEach(function (d, idx) {
      const cx = padL + groupW * idx + groupW / 2;
      const revH = (Math.max(0, d.totalRevenue) / maxVal) * plotH;
      const ownH = (Math.max(0, d.totalOwnerRemaining) / maxVal) * plotH;

      const x1 = cx - barW - 2;
      const y1 = padT + plotH - revH;
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x1, y1, barW, revH, [4, 4, 0, 0]) : ctx.rect(x1, y1, barW, revH);
      ctx.fill();

      const x2 = cx + 2;
      const y2 = padT + plotH - ownH;
      ctx.fillStyle = '#4338ca';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x2, y2, barW, ownH, [4, 4, 0, 0]) : ctx.rect(x2, y2, barW, ownH);
      ctx.fill();

      if (d.totalRevenue > 0) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatCompactPLN(d.totalRevenue), cx, Math.min(y1, y2) - 4);
      }

      ctx.fillStyle = '#334155';
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(d.label, cx, padT + plotH + 8);

      hitTargets.push({
        x: padL + groupW * idx,
        y: padT,
        w: groupW,
        h: plotH,
        html:
          '<strong>Tháng ' +
          utils.escapeHTML(d.label) +
          '</strong><br/>' +
          'Tổng doanh thu: <b>' +
          utils.formatPLN(d.totalRevenue, true) +
          '</b><br/>' +
          'Tổng tip: ' +
          utils.formatPLN(d.totalTip || 0, true) +
          '<br/>' +
          'Lương theo DT: ' +
          utils.formatPLN(d.totalSalary, true) +
          '<br/>' +
          'Thưởng ĐG: ' +
          utils.formatPLN(d.totalReviewBonus || 0, true) +
          ' · Thưởng khác: ' +
          utils.formatPLN(d.totalBonus, true) +
          ' · Phạt: ' +
          utils.formatPLN(d.totalPenalty, true) +
          '<br/>' +
          'Chủ còn lại: <b>' +
          utils.formatPLN(d.totalOwnerRemaining, true) +
          '</b>'
      });
    });

    bindTooltip(canvas, tooltipEl, hitTargets);
  }

  function renderTwelveMonthBarTrendChart(cfg) {
    const canvas = cfg.canvas;
    const tooltipEl = cfg.tooltipEl;
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const data = Array.isArray(cfg.data) ? cfg.data : [];
    if (!data.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.noDataText || 'Chưa có dữ liệu theo tháng.', width / 2, height / 2);
      if (tooltipEl) tooltipEl.classList.add('hidden');
      return;
    }

    const selectedMonth = cfg.selectedMonth;
    const primaryColor = cfg.primaryColor || '#0f766e';
    const secondaryColor = cfg.secondaryColor || '#99f6e4';
    const secondaryBorder = cfg.secondaryBorder || '#14b8a6';
    const highlightBg = cfg.highlightBg || 'rgba(15, 118, 110, 0.09)';

    let maxVal = 100;
    let peakMonth = -1;
    let peakVal = 0;
    let firstActiveIdx = -1;
    let lastActiveIdx = -1;

    data.forEach(function (d, idx) {
      const val = Math.max(0, Number(cfg.getValue(d)) || 0);
      if (val > maxVal) maxVal = val;
      if (val > peakVal) {
        peakVal = val;
        peakMonth = d.month;
      }
      if (val > 0) {
        if (firstActiveIdx === -1) firstActiveIdx = idx;
        lastActiveIdx = idx;
      }
    });

    const hasAnyValue = peakVal > 0;
    const isNarrow = width < 460;
    const padL = isNarrow ? 42 : 56;
    const padR = isNarrow ? 8 : 14;
    const padT = 36;
    const padB = isNarrow ? 34 : 38;
    const plotW = Math.max(120, width - padL - padR);
    const plotH = Math.max(80, height - padT - padB);

    // Compact responsive legend
    ctx.font = (isNarrow ? '600 10px' : '600 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let lx = padL;
    ctx.fillStyle = primaryColor;
    ctx.fillRect(lx, 9, 9, 9);
    ctx.fillStyle = '#0f172a';
    const selLbl = 'Đang chọn (T' + selectedMonth + ')';
    ctx.fillText(selLbl, lx + 13, 14);
    lx += 13 + ctx.measureText(selLbl).width + (isNarrow ? 10 : 16);

    ctx.fillStyle = secondaryColor;
    ctx.fillRect(lx, 9, 9, 9);
    ctx.strokeStyle = secondaryBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(lx, 9, 9, 9);
    ctx.fillStyle = '#334155';
    const otherLbl = 'Tháng khác';
    ctx.fillText(otherLbl, lx + 13, 14);
    lx += 13 + ctx.measureText(otherLbl).width + (isNarrow ? 10 : 16);

    if (lx + 65 <= width - padR) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 13.5);
      ctx.lineTo(lx + 12, 13.5);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillText('Xu hướng', lx + 16, 14);
    }

    // Horizontal gridlines + Y labels
    const steps = 4;
    ctx.font = (isNarrow ? '500 10px' : '500 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal * i) / steps);
      const y = padT + plotH - (plotH * i) / steps;
      ctx.strokeStyle = i === 0 ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(formatCompactPLN(val), padL - 6, y);
    }

    const groupW = plotW / data.length;
    const barW = Math.min(28, Math.max(9, Math.floor(groupW * 0.6)));
    const hitTargets = [];
    const points = [];

    data.forEach(function (d, idx) {
      const cx = padL + groupW * idx + groupW / 2;
      const val = Math.max(0, Number(cfg.getValue(d)) || 0);
      const barH = (val / maxVal) * plotH;
      const x = cx - barW / 2;
      const y = padT + plotH - barH;
      const isSelected = d.month === selectedMonth;

      if (isSelected) {
        ctx.fillStyle = highlightBg;
        const hlW = Math.max(barW + 8, groupW - 2);
        const hlX = cx - hlW / 2;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(hlX, padT - 4, hlW, plotH + 26, 6);
        } else {
          ctx.rect(hlX, padT - 4, hlW, plotH + 26);
        }
        ctx.fill();
      }

      if (val > 0) {
        ctx.fillStyle = isSelected ? primaryColor : secondaryColor;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barW, barH, [4, 4, 0, 0]);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();

        if (!isSelected) {
          ctx.strokeStyle = secondaryBorder;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } else if (isSelected) {
        ctx.fillStyle = primaryColor;
        ctx.fillRect(x, padT + plotH - 3, barW, 3);
      }

      points.push({ cx: cx, y: y, val: val, isSelected: isSelected, idx: idx });

      ctx.fillStyle = isSelected ? primaryColor : '#475569';
      ctx.font = (isSelected ? '800 ' : '600 ') + (isNarrow ? '9.5px' : '11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(d.label, cx, padT + plotH + 7);

      hitTargets.push({
        month: d.month,
        x: padL + groupW * idx,
        y: padT - 4,
        w: groupW,
        h: plotH + 28,
        html: cfg.formatTooltip(d, isSelected)
      });
    });

    if (hasAnyValue && lastActiveIdx > firstActiveIdx) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = firstActiveIdx; i <= lastActiveIdx; i++) {
        const pt = points[i];
        if (i === firstActiveIdx) ctx.moveTo(pt.cx, pt.y);
        else ctx.lineTo(pt.cx, pt.y);
      }
      ctx.stroke();

      for (let i = firstActiveIdx; i <= lastActiveIdx; i++) {
        const pt = points[i];
        ctx.beginPath();
        ctx.arc(pt.cx, pt.y, pt.isSelected ? 4.5 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = pt.isSelected ? primaryColor : '#f59e0b';
        ctx.fill();
        if (pt.isSelected) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    data.forEach(function (d, idx) {
      const val = Math.max(0, Number(cfg.getValue(d)) || 0);
      if (val <= 0) return;
      const isSelected = d.month === selectedMonth;
      const isPeak = d.month === peakMonth;
      if (isNarrow && !isSelected && !isPeak) return;

      const pt = points[idx];
      ctx.fillStyle = isSelected ? primaryColor : '#0f172a';
      ctx.font = (isSelected ? '800 ' : '700 ') + (isNarrow ? '9.5px' : '10px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatCompactPLN(val), pt.cx, Math.max(padT + 10, pt.y - 5));
    });

    if (!hasAnyValue) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillRect(padL + 10, padT + plotH / 2 - 20, plotW - 20, 40);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        cfg.emptyText || 'Chưa có dữ liệu trong năm ' + data[0].year,
        padL + plotW / 2,
        padT + plotH / 2,
        plotW - 24
      );
    }

    bindTooltip(canvas, tooltipEl, hitTargets);
    canvas.style.cursor = typeof cfg.onSelectMonth === 'function' ? 'pointer' : 'default';
    canvas.onclick = function (ev) {
      if (typeof cfg.onSelectMonth !== 'function') return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      for (let i = 0; i < hitTargets.length; i++) {
        const t = hitTargets[i];
        if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
          cfg.onSelectMonth(t.month);
          break;
        }
      }
    };
  }

  function renderSalonMonthlyTrendChart(canvas, tooltipEl, yearMonthsData, selectedMonth, onSelectMonth) {
    renderTwelveMonthBarTrendChart({
      canvas: canvas,
      tooltipEl: tooltipEl,
      data: yearMonthsData,
      selectedMonth: selectedMonth,
      onSelectMonth: onSelectMonth,
      noDataText: 'Chưa có dữ liệu doanh thu theo tháng.',
      emptyText:
        yearMonthsData && yearMonthsData[0]
          ? 'Chưa có doanh thu salon trong năm ' + yearMonthsData[0].year
          : 'Chưa có doanh thu salon.',
      getValue: function (d) {
        return d.totalSalonRevenue || 0;
      },
      formatTooltip: function (d, isSelected) {
        return (
          '<strong>Tháng ' +
          utils.escapeHTML(d.fullLabel) +
          (isSelected ? ' (Đang chọn)' : '') +
          '</strong><br/>' +
          'Doanh thu salon: <b>' +
          utils.formatPLN(d.totalSalonRevenue || 0, true) +
          '</b><br/>' +
          'TM đã thu: <b>' +
          utils.formatPLN(d.totalCashCollected || 0, true) +
          '</b><br/>' +
          'Tiền thẻ: <b>' +
          utils.formatPLN(d.totalSalonCard || 0, true) +
          '</b><br/>' +
          'Lợi nhuận ròng: <b>' +
          utils.formatSignedPLN(d.salonNetIncome || 0, true) +
          '</b>'
        );
      }
    });
  }

  function renderEmployeeYearlyChart(canvas, tooltipEl, empName, yearlyData, metric, selectedMonth, onSelectMonth) {
    const isRevenueMetric = metric === 'revenue';
    renderTwelveMonthBarTrendChart({
      canvas: canvas,
      tooltipEl: tooltipEl,
      data: yearlyData,
      selectedMonth: selectedMonth,
      onSelectMonth: onSelectMonth,
      primaryColor: isRevenueMetric ? '#0f766e' : '#4338ca',
      secondaryColor: isRevenueMetric ? '#99f6e4' : '#c7d2fe',
      secondaryBorder: isRevenueMetric ? '#14b8a6' : '#6366f1',
      highlightBg: isRevenueMetric ? 'rgba(15, 118, 110, 0.09)' : 'rgba(67, 56, 202, 0.09)',
      noDataText: 'Chưa có dữ liệu 12 tháng cho nhân viên.',
      emptyText:
        yearlyData && yearlyData[0]
          ? utils.escapeHTML(empName) + ': chưa có dữ liệu năm ' + yearlyData[0].year
          : 'Chưa có dữ liệu trong năm.',
      getValue: function (d) {
        return isRevenueMetric ? d.revenue || 0 : d.netIncome || 0;
      },
      formatTooltip: function (d, isSelected) {
        return (
          '<strong>' +
          utils.escapeHTML(empName) +
          ' — Tháng ' +
          utils.escapeHTML(d.fullLabel) +
          (isSelected ? ' (Đang chọn)' : '') +
          '</strong><br/>' +
          'Thu nhập (Thực lãnh): <b>' +
          utils.formatPLN(d.netIncome || 0, true) +
          '</b><br/>' +
          'Doanh thu làm được: <b>' +
          utils.formatPLN(d.revenue || 0, true) +
          '</b><br/>' +
          'Lương DT: ' +
          utils.formatPLN(d.revenueSalary || 0, true) +
          ' · Tip: ' +
          utils.formatPLN(d.tip || 0, true) +
          '<br/>' +
          'Ngày làm: ' +
          (d.workingDays || 0) +
          ' · Nghỉ: ' +
          (d.offDays || 0)
        );
      }
    });
  }

  App.charts = {
    renderEmployeeRevenueChart: renderEmployeeRevenueChart,
    renderMonthlyRevenueChart: renderMonthlyRevenueChart,
    renderSalonMonthlyTrendChart: renderSalonMonthlyTrendChart,
    renderEmployeeYearlyChart: renderEmployeeYearlyChart
  };
})(typeof window !== 'undefined' ? window : globalThis);
