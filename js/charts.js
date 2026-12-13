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

  function renderEmployeeRevenueChart(canvas, tooltipEl, summaries) {
    if (!canvas) return;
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

    const padL = 56;
    const padR = 16;
    const padT = 32;
    const padB = 48;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(padL, 8, 10, 10);
    ctx.fillStyle = '#334155';
    ctx.fillText('Doanh thu (PLN)', padL + 14, 17);

    ctx.fillStyle = '#4338ca';
    ctx.fillRect(padL + 114, 8, 10, 10);
    ctx.fillStyle = '#334155';
    ctx.fillText('Lương theo DT', padL + 128, 17);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL + 220, 13);
    ctx.lineTo(padL + 234, 13);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillText('Mốc chia 50/50', padL + 238, 17);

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

    const groupW = plotW / Math.max(1, items.length);
    const barW = Math.min(28, Math.max(9, groupW * 0.28));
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
        ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatCompactPLN(s.totalRevenue), cx, Math.min(y1, y2) - 4);
      }

      ctx.fillStyle = '#334155';
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const maxChars = items.length > 6 ? 9 : 13;
      const shortName =
        s.employeeName.length > maxChars ? s.employeeName.slice(0, maxChars - 1) + '…' : s.employeeName;
      ctx.fillText(shortName, cx, padT + plotH + 8);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 10px -apple-system, BlinkMacSystemFont, sans-serif';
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
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.fillRect(padL + 10, padT + plotH / 2 - 20, plotW - 20, 40);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'Chưa có doanh thu trong kỳ hiện tại — hãy nhập ở mục Ghi sổ hàng ngày',
        padL + plotW / 2,
        padT + plotH / 2
      );
    }

    bindTooltip(canvas, tooltipEl, hitTargets);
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

  App.charts = {
    renderEmployeeRevenueChart: renderEmployeeRevenueChart,
    renderMonthlyRevenueChart: renderMonthlyRevenueChart
  };
})(typeof window !== 'undefined' ? window : globalThis);
