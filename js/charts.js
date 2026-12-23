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

  function drawVerticalInsideBarLabel(ctx, bx, bw, bottomY, bh, val, allowNegative) {
    const rawNum = Number(val);
    const num = Number.isFinite(rawNum) ? Math.trunc(rawNum) : 0;
    if ((!allowNegative && num <= 0) || (allowNegative && num === 0) || bw < 10 || bh < 16) return;
    const availH = bh - 10;
    let fontSize = Math.min(11, Math.max(8, Math.floor(bw * 0.5)));
    const fontFamily = ' -apple-system, BlinkMacSystemFont, sans-serif';
    let label = allowNegative && num < 0 ? '-' + utils.formatPLN(Math.abs(num)) : utils.formatPLN(Math.abs(num));
    ctx.save();
    ctx.font = '700 ' + fontSize + 'px' + fontFamily;
    if (ctx.measureText(label).width > availH) {
      const compact = formatCompactPLN(num);
      if (ctx.measureText(compact).width <= availH) {
        label = compact;
      } else {
        fontSize = 7.5;
        ctx.font = '700 ' + fontSize + 'px' + fontFamily;
        if (ctx.measureText(compact).width <= availH) {
          label = compact;
        } else {
          ctx.restore();
          return;
        }
      }
    }
    ctx.translate(bx + bw / 2, bottomY - 5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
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

    const revenueOnly = Boolean(opts && opts.revenueOnly);
    const items = Array.isArray(summaries) ? summaries : [];
    const maxVal = Math.max(
      100,
      items.reduce(function (m, s) {
        const rev = Math.max(0, Math.trunc(Number(s && s.totalRevenue) || 0));
        if (revenueOnly) return Math.max(m, rev);
        const thresh = Math.max(0, Math.trunc(Number(s && s.splitThreshold) || 0));
        const sal = Math.max(0, Math.trunc(Number(s && s.revenueSalary) || 0));
        return Math.max(m, rev, thresh, sal);
      }, 0)
    );
    const hasAnyRevenue = items.some(function (s) {
      return Math.max(0, Math.trunc(Number(s && s.totalRevenue) || 0)) > 0;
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

    if (!revenueOnly) {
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

    items.forEach(function (rawS, idx) {
      const s = rawS && typeof rawS === 'object' ? rawS : {};
      const totalRev = Math.max(0, Math.trunc(Number(s.totalRevenue) || 0));
      const revSalary = Math.max(0, Math.trunc(Number(s.revenueSalary) || 0));
      const splitThresh = Math.max(0, Math.trunc(Number(s.splitThreshold) || 0));
      const workingDays = Math.max(0, Math.trunc(Number(s.workingDays) || 0));
      const totalTip = Math.max(0, Math.trunc(Number(s.totalTip) || 0));
      const totalBonus = Math.max(0, Math.trunc(Number(s.totalBonus) || 0));
      const netPay = Math.trunc(Number(s.netPay) || 0);
      const empName =
        typeof s.employeeName === 'string' && s.employeeName.trim()
          ? s.employeeName
          : 'Nhân viên';

      const cx = padL + groupW * idx + groupW / 2;
      const revH = (totalRev / maxVal) * plotH;

      if (revenueOnly) {
        const singleBarW = Math.min(40, Math.max(12, groupW * 0.45));
        const x1 = cx - singleBarW / 2;
        const y1 = padT + plotH - revH;
        ctx.fillStyle = '#0f766e';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x1, y1, singleBarW, revH, [4, 4, 0, 0]) : ctx.rect(x1, y1, singleBarW, revH);
        ctx.fill();
        drawVerticalInsideBarLabel(ctx, x1, singleBarW, padT + plotH, revH, totalRev, false);
      } else {
        const salH = (revSalary / maxVal) * plotH;
        const threshY = padT + plotH - (splitThresh / maxVal) * plotH;

        const x1 = cx - barW - 2;
        const y1 = padT + plotH - revH;
        ctx.fillStyle = '#0f766e';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x1, y1, barW, revH, [4, 4, 0, 0]) : ctx.rect(x1, y1, barW, revH);
        ctx.fill();
        drawVerticalInsideBarLabel(ctx, x1, barW, padT + plotH, revH, totalRev, false);

        const x2 = cx + 2;
        const y2 = padT + plotH - salH;
        ctx.fillStyle = '#4338ca';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x2, y2, barW, salH, [4, 4, 0, 0]) : ctx.rect(x2, y2, barW, salH);
        ctx.fill();
        drawVerticalInsideBarLabel(ctx, x2, barW, padT + plotH, salH, revSalary, false);

        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1 - 4, threshY);
        ctx.lineTo(x2 + barW + 4, threshY);
        ctx.stroke();
      }

      ctx.fillStyle = '#334155';
      ctx.font = (isNarrow ? '600 10.5px' : '600 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const maxChars = isNarrow && items.length > 4 ? 7 : items.length > 6 ? 9 : 13;
      const shortName =
        empName.length > maxChars ? empName.slice(0, maxChars - 1) + '…' : empName;
      ctx.fillText(shortName, cx, padT + plotH + 8);
      ctx.fillStyle = '#64748b';
      ctx.font = (isNarrow ? '500 9.5px' : '500 10px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(workingDays + ' ngày', cx, padT + plotH + 23);

      hitTargets.push({
        x: padL + groupW * idx,
        y: padT,
        w: groupW,
        h: plotH,
        html: revenueOnly
          ? '<strong>' +
            utils.escapeHTML(empName) +
            '</strong><br/>' +
            'Doanh thu: <b>' +
            utils.formatPLN(totalRev) +
            '</b><br/>' +
            'Số ngày làm: <b>' +
            workingDays +
            ' ngày</b>'
          : '<strong>' +
          utils.escapeHTML(empName) +
          '</strong><br/>' +
          'Doanh thu: <b>' +
          utils.formatPLN(totalRev) +
          '</b><br/>' +
          'Tip khách: <b>' +
          utils.formatPLN(totalTip) +
          '</b><br/>' +
          'Mốc chia 50/50: ' +
          utils.formatPLN(splitThresh) +
          '<br/>' +
          'Lương theo DT: <b>' +
          utils.formatPLN(revSalary) +
          '</b><br/>' +
          (totalBonus > 0
            ? 'Tiền thưởng: <b>+' + utils.formatPLN(totalBonus) + '</b><br/>'
            : '') +
          (function () {
            const rb = Math.max(0, Math.trunc(Number(s.reviewBonus) || 0));
            const rp = Math.max(0, Math.trunc(Number(s.reviewPenalty) || 0));
            const rNet =
              s.reviewNet !== undefined && s.reviewNet !== null
                ? Math.trunc(Number(s.reviewNet) || 0)
                : rb - rp;
            if (s.reviewEnabled === false && rNet === 0) return '';
            return (
              'Đánh giá sao: <b>' +
              (rNet !== 0 ? utils.formatSignedPLN(rNet) : '0') +
              '</b><br/>'
            );
          })() +
          'Thực lãnh: ' +
          utils.formatPLN(netPay)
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

  function renderMonthlyRevenueChart(canvas, tooltipEl, monthlyData, opts) {
    if (!canvas) return;
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const data = Array.isArray(monthlyData) ? monthlyData : [];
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

    let maxVal = 100;
    let minVal = 0;
    data.forEach(function (rawD) {
      const d = rawD && typeof rawD === 'object' ? rawD : {};
      const rawRev = Number(d.totalRevenue);
      const rawNet = Number(d.salonNetIncome);
      const rev = Math.max(0, Number.isFinite(rawRev) ? Math.trunc(rawRev) : 0);
      const net = Number.isFinite(rawNet) ? Math.trunc(rawNet) : 0;
      maxVal = Math.max(maxVal, rev, net);
      minVal = Math.min(minVal, net);
    });
    const span = Math.max(100, maxVal - minVal);

    const isNarrow = width < 460;
    const padL = isNarrow ? 42 : 56;
    const padR = isNarrow ? 8 : 14;
    const padT = 34;
    const padB = isNarrow ? 34 : 40;
    const plotW = Math.max(120, width - padL - padR);
    const plotH = Math.max(80, height - padT - padB);
    const zeroY = padT + (maxVal / span) * plotH;

    // Compact 2-item legend
    ctx.font = (isNarrow ? '600 10px' : '600 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let lx = padL;
    const legendItems = [
      { color: '#0f766e', label: 'Doanh thu' },
      { color: '#dc2626', label: 'Lãi ròng' }
    ];
    legendItems.forEach(function (item) {
      const textW = ctx.measureText(item.label).width;
      if (lx + 12 + textW <= width - padR + 2) {
        ctx.fillStyle = item.color;
        ctx.fillRect(lx, 9, 9, 9);
        ctx.fillStyle = '#334155';
        ctx.fillText(item.label, lx + 12, 13.5);
        lx += 12 + textW + (isNarrow ? 8 : 14);
      }
    });

    // Horizontal gridlines + Y labels
    const steps = 4;
    ctx.font = (isNarrow ? '500 10px' : '500 11px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= steps; i++) {
      const val = Math.round(minVal + (span * i) / steps);
      const y = padT + plotH - (plotH * i) / steps;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(formatCompactPLN(val), padL - 6, y);
    }

    // Emphasize zero baseline
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, zeroY);
    ctx.lineTo(width - padR, zeroY);
    ctx.stroke();

    const selectedMonthKey = opts && opts.selectedMonthKey ? opts.selectedMonthKey : '';
    const onSelectMonth = opts && typeof opts.onSelectMonth === 'function' ? opts.onSelectMonth : null;

    const groupW = plotW / data.length;
    const barGap = isNarrow ? 2 : 3;
    const barW = Math.min(26, Math.max(8, Math.floor((groupW * 0.62) / 2)));
    const clusterW = barW * 2 + barGap;
    const hitTargets = [];

    function drawBar(bx, val, color, allowNegative) {
      const h = (Math.abs(val) / span) * plotH;
      if (h < 0.5) return zeroY;
      const by = val >= 0 ? zeroY - h : zeroY;
      const radii = val >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, barW, h, radii) : ctx.rect(bx, by, barW, h);
      ctx.fill();
      const labelBottomY = val >= 0 ? zeroY : zeroY + h;
      drawVerticalInsideBarLabel(ctx, bx, barW, labelBottomY, h, val, allowNegative);
      return val >= 0 ? by : zeroY;
    }

    data.forEach(function (rawD, idx) {
      const d = rawD && typeof rawD === 'object' ? rawD : {};
      const labelStr = typeof d.label === 'string' && d.label.trim() ? d.label : '';
      const monthKeyStr = typeof d.monthKey === 'string' ? d.monthKey : '';
      const cx = padL + groupW * idx + groupW / 2;
      const startX = cx - clusterW / 2;
      const isSelected = Boolean(selectedMonthKey && monthKeyStr === selectedMonthKey);

      if (isSelected) {
        const hlW = Math.max(clusterW + 8, Math.min(groupW - 2, clusterW + 14));
        ctx.fillStyle = 'rgba(15, 118, 110, 0.09)';
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(cx - hlW / 2, padT - 4, hlW, plotH + 26, 6);
        } else {
          ctx.rect(cx - hlW / 2, padT - 4, hlW, plotH + 26);
        }
        ctx.fill();
      }

      const rawRev = Number(d.totalRevenue);
      const rawNet = Number(d.salonNetIncome);
      const revVal = Math.max(0, Number.isFinite(rawRev) ? Math.trunc(rawRev) : 0);
      const netVal = Number.isFinite(rawNet) ? Math.trunc(rawNet) : 0;

      drawBar(startX, revVal, '#0f766e', false);
      drawBar(startX + barW + barGap, netVal, '#dc2626', true);

      const shortLbl =
        labelStr.length >= 7 && (data.length > 8 || isNarrow)
          ? labelStr.slice(0, 2) + '/' + labelStr.slice(5, 7)
          : labelStr;
      ctx.fillStyle = isSelected ? '#0f766e' : '#334155';
      ctx.font = (isSelected ? '800 ' : '600 ') + (isNarrow ? '9.5px' : '10.5px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(shortLbl, cx, padT + plotH + 7);

      hitTargets.push({
        monthKey: monthKeyStr,
        x: padL + groupW * idx,
        y: padT - 4,
        w: groupW,
        h: plotH + 28,
        html:
          '<strong>Tháng ' +
          utils.escapeHTML(labelStr) +
          '</strong><br/>' +
          'Doanh thu: <b>' +
          utils.formatPLN(revVal, true) +
          '</b><br/>' +
          'Lãi ròng: <b>' +
          utils.formatSignedPLN(netVal, true) +
          '</b>'
      });
    });

    bindTooltip(canvas, tooltipEl, hitTargets);
    canvas.style.cursor = onSelectMonth ? 'pointer' : 'default';
    canvas.onclick = function (ev) {
      if (!onSelectMonth) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      for (let i = 0; i < hitTargets.length; i++) {
        const t = hitTargets[i];
        if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
          onSelectMonth(t.monthKey);
          break;
        }
      }
    };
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
      if (cfg.verticalBottomLabels) {
        const valText = utils.formatPLN(val);
        const fontStr = (isSelected ? '800 ' : '700 ') + '10.5px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.save();
        ctx.font = fontStr;
        const textW = ctx.measureText(valText).width;
        const bottomPad = 5;
        const barH = (val / maxVal) * plotH;
        const fitsInsideBar = barH >= textW + bottomPad + 5;

        ctx.translate(pt.cx, padT + plotH - bottomPad);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        if (isSelected && fitsInsideBar) {
          ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
          ctx.shadowBlur = 2;
          ctx.fillStyle = '#ffffff';
        } else {
          // Light pill backdrop when bar is short or light-colored for crisp contrast
          if (!fitsInsideBar) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.fillRect(-2, -7, textW + 4, 14);
          }
          ctx.fillStyle = isSelected ? primaryColor : '#0f172a';
        }
        ctx.fillText(valText, 0, 0);
        ctx.restore();
        return;
      }

      ctx.fillStyle = isSelected ? primaryColor : '#0f172a';
      ctx.font = (isSelected ? '800 ' : '700 ') + (isNarrow ? '9.5px' : '10px') + ' -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      let valText = formatCompactPLN(val);
      if (ctx.measureText(valText).width > groupW - 4 && Math.abs(val) >= 1000) {
        valText = (val / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
      }
      ctx.fillText(valText, pt.cx, Math.max(padT + 10, pt.y - 5), Math.max(20, groupW - 4));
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
      verticalBottomLabels: true,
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
      verticalBottomLabels: true,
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
