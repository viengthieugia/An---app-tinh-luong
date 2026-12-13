(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;
  const calc = App.calc;
  const storage = App.storage;
  const charts = App.charts;
  const ai = App.ai;
  const exporter = App.exporter;

  let state = storage.loadState();

  function getActiveEmployees() {
    const list = (state.employees || []).filter(function (e) {
      return !e.isHidden;
    });
    return list.length ? list : state.employees.slice(0, 1);
  }

  const ACTIVE_TAB_STORAGE_KEY = 'so_luong_5nv_active_tab_v1';
  const VALID_TABS = ['overview', 'daily', 'payroll', 'payslips', 'salon', 'settings'];

  function loadSavedActiveTab() {
    try {
      const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
      if (saved && VALID_TABS.indexOf(saved) !== -1) {
        return saved;
      }
    } catch (e) {
      // ignore storage access errors
    }
    return 'overview';
  }

  function saveActiveTab(tabName) {
    if (VALID_TABS.indexOf(tabName) === -1) return;
    try {
      localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, tabName);
    } catch (e) {
      // ignore storage write errors
    }
  }

  const _todayParts = utils.todayISO().split('-');
  const uiState = {
    activeTab: loadSavedActiveTab(),
    dailyDate: utils.todayISO(),
    dailySelectedEmpId: getActiveEmployees()[0].id,
    collapsedCards: {},
    compareEmployeeId: getActiveEmployees()[0].id,
    searchQuery: '',
    searchEmployeeId: 'all',
    searchType: 'all',
    searchDate: '',
    searchMonth: '',
    searchYear: '',
    payslipEmployeeFilter: 'all',
    payslipSnapshotId: 'active',
    payslipCustomPeriod: null,
    payrollViewPeriod: {},
    salonYear: parseInt(_todayParts[0], 10),
    salonMonth: parseInt(_todayParts[1], 10),
    auditLogExpanded: false
  };

  /* =========================================================
     MODAL SYSTEM
     ========================================================= */
  function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  function openModal(opts) {
    const overlay = document.getElementById('modal-overlay');
    const box = document.getElementById('modal-box');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    const footerEl = document.getElementById('modal-footer');
    if (!overlay || !box || !titleEl || !bodyEl || !footerEl) return;

    box.className = 'modal-box' + (opts.xlarge ? ' modal-xl' : opts.large ? ' modal-lg' : '');
    titleEl.textContent = opts.title || 'Thông báo';
    bodyEl.innerHTML = opts.bodyHTML || '';
    footerEl.innerHTML = '';

    (opts.buttons || []).forEach(function (btn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (btn.className || 'btn-outline');
      b.textContent = btn.label;
      if (btn.id) b.id = btn.id;
      b.addEventListener('click', function () {
        if (btn.onClick) {
          btn.onClick(closeModal, bodyEl);
        } else {
          closeModal();
        }
      });
      footerEl.appendChild(b);
    });

    overlay.classList.remove('hidden');
    if (opts.onMount) opts.onMount(bodyEl, closeModal);
  }

  function askConfirm(opts) {
    return new Promise(function (resolve) {
      openModal({
        title: opts.title || 'Xác nhận thao tác',
        bodyHTML:
          '<p style="margin:0">' +
          utils.escapeHTML(opts.message) +
          '</p>' +
          (opts.requireReason
            ? '<div class="form-group mt-2">' +
              '<label class="form-label">' +
              utils.escapeHTML(opts.reasonLabel || 'Lý do (bắt buộc) *') +
              '</label>' +
              '<input id="modal-reason-input" class="input" type="text" placeholder="' +
              utils.escapeHTML(opts.reasonPlaceholder || 'Nhập lý do...') +
              '" />' +
              '<div id="modal-reason-err" class="small text-danger hidden">Vui lòng nhập lý do trước khi xác nhận.</div>' +
              '</div>'
            : ''),
        buttons: [
          {
            label: opts.cancelLabel || 'Hủy',
            className: 'btn-outline',
            onClick: function (close) {
              close();
              resolve({ confirmed: false, reason: '' });
            }
          },
          {
            label: opts.confirmLabel || 'Xác nhận',
            className: opts.confirmClass || 'btn-primary',
            onClick: function (close, bodyEl) {
              let reason = '';
              if (opts.requireReason) {
                const inp = bodyEl.querySelector('#modal-reason-input');
                const err = bodyEl.querySelector('#modal-reason-err');
                reason = inp ? inp.value.trim() : '';
                if (!reason) {
                  if (err) err.classList.remove('hidden');
                  if (inp) inp.focus();
                  return;
                }
              }
              close();
              resolve({ confirmed: true, reason: reason });
            }
          }
        ],
        onMount: function (bodyEl) {
          const inp = bodyEl.querySelector('#modal-reason-input');
          if (inp) setTimeout(function () { inp.focus(); }, 40);
        }
      });
    });
  }

  async function ensureDateUnlocked(employeeId, dateISO) {
    const locked = calc.getLockedPeriodForDate(employeeId, dateISO, state.closedPeriods);
    if (!locked) return true;

    const emp = getEmployee(employeeId);
    const stText = exporter.statusLabelVN(locked.status);
    const res = await askConfirm({
      title: 'Kỳ lương đã chốt — Cần mở khóa',
      message:
        'Ngày ' +
        utils.formatDateVN(dateISO) +
        ' của ' +
        (emp ? emp.name : employeeId) +
        ' nằm trong kỳ lương "' +
        utils.formatDateVN(locked.startDate) +
        ' - ' +
        utils.formatDateVN(locked.endDate) +
        '" đang ở trạng thái [' +
        stText +
        ']. Bạn phải mở khóa kỳ lương này và nhập lý do để tiếp tục chỉnh sửa.',
      requireReason: true,
      reasonLabel: 'Lý do mở khóa & chỉnh sửa (bắt buộc) *',
      reasonPlaceholder: 'Ví dụ: Nhập bổ sung hóa đơn thiếu ngày...',
      confirmLabel: 'Mở khóa & Tiếp tục',
      confirmClass: 'btn-warning'
    });

    if (!res.confirmed) return false;

    const ok = storage.commitMutation(state, {
      action: 'UNLOCK',
      entityType: 'period',
      entityId: locked.id,
      employeeId: employeeId,
      employeeName: emp ? emp.name : '',
      date: locked.startDate + ' -> ' + locked.endDate,
      oldValue: { status: locked.status, snapshotId: locked.id },
      newValue: { status: 'open' },
      reason: res.reason,
      description:
        'Mở khóa kỳ lương ' +
        utils.formatDateVN(locked.startDate) +
        ' - ' +
        utils.formatDateVN(locked.endDate) +
        ' của ' +
        (emp ? emp.name : ''),
      mutate: function (st) {
        st.closedPeriods = st.closedPeriods.filter(function (p) {
          return p.id !== locked.id;
        });
      }
    });

    if (ok) {
      utils.showToast('Đã mở khóa kỳ lương để chỉnh sửa.', 'warning');
    }
    return ok;
  }

  function getEmployee(id) {
    return (state.employees || []).find(function (e) {
      return e.id === id;
    });
  }

  function getAppName() {
    return (state.settings && state.settings.appName) || 'Sổ lương 5N';
  }

  function statusBadgeHTML(status) {
    if (status === 'paid') return '<span class="badge badge-paid">✅ Đã thanh toán</span>';
    if (status === 'locked') return '<span class="badge badge-locked">🔒 Đã chốt</span>';
    return '<span class="badge badge-open">⏳ Chưa chốt</span>';
  }

  /* =========================================================
     SYSTEM CHROME (APP NAME, IME CONTROLS, UNDO, BANNERS)
     ========================================================= */
  function renderSystemChrome() {
    const appName = getAppName();
    const titleEl = document.getElementById('header-app-name');
    if (titleEl) titleEl.textContent = appName;
    document.title = appName + ' — Quản Lý Doanh Thu & Tính Lương (PLN)';

    // Undo button
    const undoBtn = document.getElementById('btn-global-undo');
    const latestUndo = storage.getLatestUndoItem();
    if (undoBtn) {
      undoBtn.disabled = !latestUndo;
      undoBtn.title = latestUndo
        ? 'Hoàn tác: ' + latestUndo.description
        : 'Chưa có thao tác để hoàn tác';
    }

    // API key button badge
    const apiBtn = document.getElementById('btn-header-apikey');
    const aiCfg = storage.loadAIConfig();
    if (apiBtn) {
      apiBtn.innerHTML = aiCfg.apiKey
        ? '🔑 <span class="hide-sm">API Key ✓</span>'
        : '🔑 <span class="hide-sm">Cài API Key</span>';
    }

    // System banners
    const bannerEl = document.getElementById('system-banners');
    if (!bannerEl) return;
    let html = '';
    const usage = storage.getStorageUsageInfo();
    if (usage.level === 'danger' || usage.level === 'warn') {
      html +=
        '<div class="banner ' +
        (usage.level === 'danger' ? 'banner-danger' : 'banner-warning') +
        '">' +
        '<span>⚠️ <strong>Dung lượng LocalStorage đạt ' +
        usage.percent +
        '% (' +
        usage.usedKB +
        ' KB / ' +
        usage.quotaMB +
        ' MB).</strong> Hãy xuất sao lưu JSON để tránh mất dữ liệu.</span>' +
        '<button class="btn btn-xs btn-outline" data-action="quick-backup-json">Xuất JSON ngay</button>' +
        '</div>';
    }

    const reminder = storage.checkBackupReminder(state);
    if (reminder.needed) {
      html +=
        '<div class="banner banner-info">' +
        '<span>💾 <strong>Nhắc sao lưu định kỳ:</strong> ' +
        utils.escapeHTML(reminder.reason) +
        '</span>' +
        '<div class="btn-group">' +
        '<button class="btn btn-xs btn-primary" data-action="quick-backup-json">Sao lưu JSON ngay</button>' +
        '<button class="btn btn-xs btn-ghost" data-action="snooze-backup">Nhắc lại sau</button>' +
        '</div>' +
        '</div>';
    }
    bannerEl.innerHTML = html;
  }

  function openRenameAppModal() {
    openModal({
      title: '✏️ Đổi tên ứng dụng',
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label">Tên ứng dụng (tự động lưu)</label>' +
        '  <input id="modal-app-name-input" class="input" type="text" value="' +
        utils.escapeHTML(getAppName()) +
        '" placeholder="Ví dụ: Sổ lương 5N" />' +
        '</div>' +
        '<p class="small text-muted" style="margin:0">Tên ứng dụng được lưu tự động và hiển thị trên tiêu đề cũng như phiếu lương.</p>',
      buttons: [
        { label: 'Đóng', className: 'btn-outline' },
        {
          label: '💾 Lưu tên',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const val = bodyEl.querySelector('#modal-app-name-input').value.trim();
            if (!val) {
              utils.showToast('Tên ứng dụng không được để trống.', 'warning');
              return;
            }
            state.settings = state.settings || {};
            state.settings.appName = val;
            storage.saveStateRaw(state);
            close();
            renderSystemChrome();
            if (uiState.activeTab === 'settings') renderSettings();
            utils.showToast('Đã đổi tên ứng dụng thành "' + val + '".', 'success');
          }
        }
      ],
      onMount: function (bodyEl) {
        const inp = bodyEl.querySelector('#modal-app-name-input');
        if (inp) {
          inp.addEventListener('input', function () {
            const v = inp.value.trim();
            if (v) {
              state.settings = state.settings || {};
              state.settings.appName = v;
              storage.saveStateRaw(state);
              const t = document.getElementById('header-app-name');
              if (t) t.textContent = v;
              document.title = v + ' — Quản Lý Doanh Thu & Tính Lương (PLN)';
            }
          });
          setTimeout(function () { inp.focus(); }, 40);
        }
      }
    });
  }

  /* =========================================================
     TAB 1: TỔNG QUAN (DASHBOARD, CHARTS, COMPARISON, SEARCH)
     ========================================================= */
  function renderOverview() {
    const rootEl = document.getElementById('view-overview');
    if (!rootEl) return;

    const activeEmps = getActiveEmployees();
    const summaries = activeEmps.map(function (emp) {
      return calc.getActivePeriodSummary(emp, state);
    });

    const totals = summaries.reduce(
      function (acc, s) {
        acc.revenue += s.totalRevenue;
        acc.tip += s.totalTip || 0;
        acc.revenueSalary += s.revenueSalary;
        acc.reviewBonus += s.reviewBonus || 0;
        acc.advance += s.totalAdvance;
        acc.ownerRemaining += s.ownerRemaining;
        acc.workingDays += s.workingDays;
        return acc;
      },
      {
        revenue: 0,
        tip: 0,
        revenueSalary: 0,
        reviewBonus: 0,
        advance: 0,
        ownerRemaining: 0,
        workingDays: 0
      }
    );

    const allRecords = buildUnifiedRecordList();
    const filteredRecords = filterUnifiedRecords(allRecords);

    const compEmp = getEmployee(uiState.compareEmployeeId) || activeEmps[0];
    const compPeriods = buildEmployeeComparisonPeriods(compEmp);
    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Tổng quan hoạt động &amp; Doanh thu</h2>' +
      '    <p class="page-desc">Đang theo dõi ' + activeEmps.length + ' nhân viên · Đơn vị: số nguyên PLN · ' + calc.roundingModeLabel(roundingMode) + '</p>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-primary btn-sm" data-goto-tab="daily">📝 Ghi sổ hôm nay</button>' +
      '    <button class="btn btn-outline btn-sm" data-goto-tab="payroll">💰 Xem bảng lương</button>' +
      '  </div>' +
      '</div>' +

      '<div class="grid kpi-grid mb-3">' +
      kpiCard('Tổng doanh thu (' + activeEmps.length + ' NV)', utils.formatPLN(totals.revenue, true), totals.workingDays + ' ngày làm thực tế', 'highlight') +
      kpiCard('Tổng tiền tip (100% NV)', '+' + utils.formatPLN(totals.tip, true), 'Cộng thẳng, không chia đôi', 'highlight') +
      kpiCard('Tổng lương theo DT', '-' + utils.formatPLN(Math.max(0, totals.revenueSalary), true), 'Chi phí trả NV theo mốc 50/50', 'cost-card') +
      kpiCard('Thưởng đánh giá tốt', '-' + utils.formatPLN(Math.max(0, totals.reviewBonus), true), 'Chi phí chủ · Không có ngày 1–3★', 'cost-card') +
      kpiCard('Tổng tạm ứng', utils.formatPLN(totals.advance, true), 'Đã thanh toán trước', '') +
      kpiCard('Doanh thu còn lại của chủ', utils.formatPLN(totals.ownerRemaining, true), 'DT − Lương DT − Thưởng ĐG (tách Tip)', 'owner-card') +
      '</div>' +

      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Tình hình kỳ lương hiện tại (' + activeEmps.length + ' nhân viên)</h3>' +
      '    <span class="small text-muted">Tip của khách cộng thẳng 100% cho nhân viên, tách biệt với doanh thu của chủ</span>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead>' +
      '        <tr>' +
      '          <th>Nhân viên</th>' +
      '          <th>Kỳ tính lương</th>' +
      '          <th>Trạng thái</th>' +
      '          <th class="text-right">Ngày làm / Nghỉ</th>' +
      '          <th class="text-right">Lương cứng</th>' +
      '          <th class="text-right">Doanh thu</th>' +
      '          <th class="text-right">Tip (100%)</th>' +
      '          <th class="text-right">Lương DT</th>' +
      '          <th class="text-right">Thưởng ĐG</th>' +
      '          <th class="text-right">Thực lãnh</th>' +
      '          <th class="text-right">Còn lại của chủ</th>' +
      '        </tr>' +
      '      </thead>' +
      '      <tbody>' +
      summaries
        .map(function (s) {
          const rbVal = s.reviewBonus || 0;
          const rbHTML =
            rbVal > 0
              ? '<span class="text-success fw-600">+' + utils.formatPLN(rbVal, true) + '</span>'
              : (s.badRatingCount || 0) > 0
              ? '<span class="text-danger">0 PLN</span>'
              : '<span class="text-muted">0 PLN</span>';
          return (
            '<tr>' +
            '  <td class="fw-bold">' + utils.escapeHTML(s.employeeName) + '</td>' +
            '  <td class="small">' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + '</td>' +
            '  <td>' + statusBadgeHTML(s.status) + '</td>' +
            '  <td class="text-right num">' + s.workingDays + ' / ' + s.offDays + '</td>' +
            '  <td class="text-right money">' + utils.formatPLN(s.baseSalary, true) + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(s.totalRevenue, true) + '</td>' +
            '  <td class="text-right money text-success">+' + utils.formatPLN(s.totalTip || 0, true) + '</td>' +
            '  <td class="text-right money text-primary fw-600">' + utils.formatPLN(s.revenueSalary, true) + '</td>' +
            '  <td class="text-right money">' + rbHTML + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(s.netPay, true) + '</td>' +
            '  <td class="text-right money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      '<div class="grid grid-2 mb-3">' +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Biểu đồ so sánh doanh thu giữa các nhân viên</h3></div>' +
      '    <div class="chart-container">' +
      '      <canvas id="chart-emp-rev"></canvas>' +
      '      <div id="tooltip-emp-rev" class="chart-tooltip hidden"></div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Biểu đồ so sánh doanh thu giữa các tháng</h3></div>' +
      '    <div class="chart-container">' +
      '      <canvas id="chart-monthly-rev"></canvas>' +
      '      <div id="tooltip-monthly-rev" class="chart-tooltip hidden"></div>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">So sánh thu nhập &amp; doanh thu giữa các kỳ theo nhân viên</h3>' +
      '    <div class="form-group" style="min-width:200px">' +
      '      <select id="overview-compare-emp" class="select">' +
      state.employees
        .map(function (e) {
          return (
            '<option value="' +
            utils.escapeHTML(e.id) +
            '"' +
            (e.id === compEmp.id ? ' selected' : '') +
            '>' +
            utils.escapeHTML(e.name) +
            (e.isHidden ? ' (Đã ẩn)' : '') +
            '</option>'
          );
        })
        .join('') +
      '      </select>' +
      '    </div>' +
      '  </div>' +
      renderComparisonHTML(compPeriods) +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Tìm kiếm &amp; Lọc lịch sử chi tiết</h3>' +
      '    <span id="overview-search-count" class="small text-muted">Tìm thấy ' + filteredRecords.length + ' bản ghi</span>' +
      '  </div>' +
      '  <div class="form-row mb-2">' +
      '    <div class="form-group">' +
      '      <label class="form-label">Từ khóa / Tên / Lý do</label>' +
      '      <input id="search-query" class="input" type="text" placeholder="Tên nhân viên, lý do, ghi chú..." value="' + utils.escapeHTML(uiState.searchQuery) + '" />' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Nhân viên</label>' +
      '      <select id="search-emp" class="select">' +
      '        <option value="all">Tất cả nhân viên</option>' +
      state.employees
        .map(function (e) {
          return (
            '<option value="' +
            utils.escapeHTML(e.id) +
            '"' +
            (uiState.searchEmployeeId === e.id ? ' selected' : '') +
            '>' +
            utils.escapeHTML(e.name) +
            '</option>'
          );
        })
        .join('') +
      '      </select>' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Loại bản ghi</label>' +
      '      <select id="search-type" class="select">' +
      '        <option value="all"' + (uiState.searchType === 'all' ? ' selected' : '') + '>Tất cả loại</option>' +
      '        <option value="revenue"' + (uiState.searchType === 'revenue' ? ' selected' : '') + '>Doanh thu</option>' +
      '        <option value="tip"' + (uiState.searchType === 'tip' ? ' selected' : '') + '>Tip của khách</option>' +
      '        <option value="offday"' + (uiState.searchType === 'offday' ? ' selected' : '') + '>Ngày nghỉ</option>' +
      '        <option value="bonus"' + (uiState.searchType === 'bonus' ? ' selected' : '') + '>Thưởng</option>' +
      '        <option value="penalty"' + (uiState.searchType === 'penalty' ? ' selected' : '') + '>Phạt</option>' +
      '        <option value="advance"' + (uiState.searchType === 'advance' ? ' selected' : '') + '>Tạm ứng</option>' +
      '      </select>' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Ngày cụ thể</label>' +
      '      <input id="search-date" class="input" type="date" value="' + utils.escapeHTML(uiState.searchDate) + '" />' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Tháng (YYYY-MM)</label>' +
      '      <input id="search-month" class="input" type="month" value="' + utils.escapeHTML(uiState.searchMonth) + '" />' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Năm</label>' +
      '      <input id="search-year" class="input" type="number" min="2020" max="2099" placeholder="VD: 2026" value="' + utils.escapeHTML(uiState.searchYear) + '" />' +
      '    </div>' +
      '    <div class="form-group" style="flex:0 0 auto">' +
      '      <button id="btn-clear-search" class="btn btn-outline">Xóa lọc</button>' +
      '    </div>' +
      '  </div>' +
      '  <div id="overview-search-results">' + renderSearchTableHTML(filteredRecords) + '</div>' +
      '</div>';

    requestAnimationFrame(function () {
      charts.renderEmployeeRevenueChart(
        document.getElementById('chart-emp-rev'),
        document.getElementById('tooltip-emp-rev'),
        summaries
      );
      charts.renderMonthlyRevenueChart(
        document.getElementById('chart-monthly-rev'),
        document.getElementById('tooltip-monthly-rev'),
        calc.calculateMonthlyAggregates(state)
      );
    });
  }

  function kpiCard(label, value, sub, extraClass) {
    return (
      '<div class="kpi-card ' +
      (extraClass || '') +
      '">' +
      '<div class="kpi-label">' +
      utils.escapeHTML(label) +
      '</div>' +
      '<div class="kpi-value">' +
      utils.escapeHTML(value) +
      '</div>' +
      '<div class="kpi-sub">' +
      utils.escapeHTML(sub) +
      '</div>' +
      '</div>'
    );
  }

  function buildEmployeeComparisonPeriods(emp) {
    const active = calc.getActivePeriodSummary(emp, state);
    const closed = (state.closedPeriods || [])
      .filter(function (p) {
        return p.employeeId === emp.id;
      })
      .sort(function (a, b) {
        return b.startDate.localeCompare(a.startDate);
      });

    const list = [active];
    closed.forEach(function (c) {
      if (c.startDate !== active.startDate || c.endDate !== active.endDate) {
        list.push(c);
      }
    });

    const monthSet = new Set();
    (state.dailyEntries || []).forEach(function (e) {
      if (e.employeeId === emp.id && e.date) monthSet.add(e.date.slice(0, 7));
    });
    const sortedMonths = Array.from(monthSet).sort().reverse();
    sortedMonths.forEach(function (ym) {
      const parts = ym.split('-');
      const lastDay = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10), 0).getDate();
      const sDate = ym + '-01';
      const eDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));
      const exists = list.some(function (x) {
        return x.startDate === sDate && x.endDate === eDate;
      });
      if (!exists) {
        const calcMonth = calc.calculateEmployeePayroll(emp, sDate, eDate, state);
        calcMonth._isCalendarMonth = true;
        list.push(calcMonth);
      }
    });

    return list;
  }

  function renderComparisonHTML(periods) {
    if (!periods.length) {
      return '<p class="text-muted">Chưa có dữ liệu kỳ lương để so sánh.</p>';
    }
    return (
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      '<thead><tr>' +
      '<th>Kỳ so sánh</th>' +
      '<th>Trạng thái</th>' +
      '<th class="text-right">Ngày làm</th>' +
      '<th class="text-right">Doanh thu</th>' +
      '<th class="text-right">Chênh lệch DT</th>' +
      '<th class="text-right">Tip (100%)</th>' +
      '<th class="text-right">Lương DT</th>' +
      '<th class="text-right">Thưởng / Phạt</th>' +
      '<th class="text-right">Thực lãnh</th>' +
      '<th class="text-right">Chênh lệch Thực lãnh</th>' +
      '</tr></thead>' +
      '<tbody>' +
      periods
        .map(function (p, idx) {
          const prev = periods[idx + 1];
          const revDiff = prev ? p.totalRevenue - prev.totalRevenue : null;
          const payDiff = prev ? p.netPay - prev.netPay : null;
          return (
            '<tr>' +
            '<td class="fw-600">' +
            utils.formatDateVN(p.startDate) +
            ' – ' +
            utils.formatDateVN(p.endDate) +
            (p._isCalendarMonth ? ' <span class="badge badge-neutral">Theo tháng</span>' : '') +
            '</td>' +
            '<td>' +
            (p._isCalendarMonth ? '<span class="badge badge-neutral">Tham chiếu</span>' : statusBadgeHTML(p.status)) +
            '</td>' +
            '<td class="text-right num">' + p.workingDays + '</td>' +
            '<td class="text-right money fw-bold">' + utils.formatPLN(p.totalRevenue, true) + '</td>' +
            '<td class="text-right money ' +
            (revDiff === null ? 'text-muted' : revDiff >= 0 ? 'text-success' : 'text-danger') +
            '">' +
            (revDiff === null ? '—' : utils.formatSignedPLN(revDiff, true)) +
            '</td>' +
            '<td class="text-right money text-success">+' + utils.formatPLN(p.totalTip || 0, true) + '</td>' +
            '<td class="text-right money">' + utils.formatPLN(p.revenueSalary, true) + '</td>' +
            '<td class="text-right money small">+' +
            utils.formatPLN((p.totalBonus || 0) + (p.reviewBonus || 0)) +
            ' / -' +
            utils.formatPLN(p.totalPenalty) +
            ((p.reviewBonus || 0) > 0 ? '<br><span class="text-success">ĐG +' + utils.formatPLN(p.reviewBonus) + '</span>' : '') +
            '</td>' +
            '<td class="text-right money fw-bold text-primary">' + utils.formatPLN(p.netPay, true) + '</td>' +
            '<td class="text-right money ' +
            (payDiff === null ? 'text-muted' : payDiff >= 0 ? 'text-success' : 'text-danger') +
            '">' +
            (payDiff === null ? '—' : utils.formatSignedPLN(payDiff, true)) +
            '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  }

  function buildUnifiedRecordList() {
    const rows = [];
    (state.dailyEntries || []).forEach(function (e) {
      const emp = getEmployee(e.employeeId);
      if (!emp) return;
      const empName = emp.name;
      if (e.isOffDay) {
        rows.push({
          id: e.id,
          kind: 'offday',
          kindLabel: 'Ngày nghỉ',
          date: e.date,
          employeeId: e.employeeId,
          employeeName: empName,
          amount: 0,
          reason: 'Đánh dấu ngày nghỉ',
          note: e.note || ''
        });
      } else if (e.revenue !== null && e.revenue !== undefined) {
        rows.push({
          id: e.id,
          kind: 'revenue',
          kindLabel: 'Doanh thu',
          date: e.date,
          employeeId: e.employeeId,
          employeeName: empName,
          amount: e.revenue,
          reason: 'Doanh thu ngày',
          note: e.note || ''
        });
      }
      if (e.tip && e.tip > 0) {
        rows.push({
          id: e.id,
          kind: 'tip',
          kindLabel: 'Tip khách',
          date: e.date,
          employeeId: e.employeeId,
          employeeName: empName,
          amount: e.tip,
          reason: 'Tip của khách (100% NV)',
          note: e.note || ''
        });
      }
    });
    (state.bonuses || []).forEach(function (b) {
      const emp = getEmployee(b.employeeId);
      if (!emp) return;
      rows.push({
        id: b.id,
        kind: 'bonus',
        kindLabel: 'Thưởng',
        date: b.date,
        employeeId: b.employeeId,
        employeeName: emp.name,
        amount: b.amount,
        reason: b.reason || '',
        note: b.note || ''
      });
    });
    (state.penalties || []).forEach(function (p) {
      const emp = getEmployee(p.employeeId);
      if (!emp) return;
      rows.push({
        id: p.id,
        kind: 'penalty',
        kindLabel: 'Phạt',
        date: p.date,
        employeeId: p.employeeId,
        employeeName: emp.name,
        amount: p.amount,
        reason: p.reason || '',
        note: p.note || ''
      });
    });
    (state.advances || []).forEach(function (a) {
      const emp = getEmployee(a.employeeId);
      if (!emp) return;
      rows.push({
        id: a.id,
        kind: 'advance',
        kindLabel: 'Tạm ứng',
        date: a.date,
        employeeId: a.employeeId,
        employeeName: emp.name,
        amount: a.amount,
        reason: a.reason || '',
        note: a.note || ''
      });
    });

    rows.sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });
    return rows;
  }

  function filterUnifiedRecords(rows) {
    const q = uiState.searchQuery.trim().toLowerCase();
    return rows.filter(function (r) {
      if (uiState.searchEmployeeId !== 'all' && r.employeeId !== uiState.searchEmployeeId) return false;
      if (uiState.searchType !== 'all' && r.kind !== uiState.searchType) return false;
      if (uiState.searchDate && r.date !== uiState.searchDate) return false;
      if (uiState.searchMonth && !r.date.startsWith(uiState.searchMonth)) return false;
      if (uiState.searchYear && !r.date.startsWith(uiState.searchYear.trim())) return false;
      if (q) {
        const hay = (r.employeeName + ' ' + r.reason + ' ' + r.note + ' ' + r.kindLabel).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderSearchTableHTML(records) {
    if (!records.length) {
      return '<p class="text-muted mb-1">Không có bản ghi nào khớp bộ lọc hiện tại.</p>';
    }
    const sliced = records.slice(0, 150);
    return (
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      '<thead><tr>' +
      '<th>Ngày</th>' +
      '<th>Nhân viên</th>' +
      '<th>Loại</th>' +
      '<th class="text-right">Số tiền (PLN)</th>' +
      '<th>Lý do / Ghi chú</th>' +
      '<th class="text-right">Thao tác</th>' +
      '</tr></thead>' +
      '<tbody>' +
      sliced
        .map(function (r) {
          const badgeCls =
            r.kind === 'revenue'
              ? 'badge-primary'
              : r.kind === 'tip' || r.kind === 'bonus'
              ? 'badge-paid'
              : r.kind === 'penalty'
              ? 'badge-danger'
              : r.kind === 'advance'
              ? 'badge-open'
              : 'badge-neutral';
          return (
            '<tr>' +
            '<td class="num">' + utils.formatDateVN(r.date) + '</td>' +
            '<td class="fw-600">' + utils.escapeHTML(r.employeeName) + '</td>' +
            '<td><span class="badge ' + badgeCls + '">' + r.kindLabel + '</span></td>' +
            '<td class="text-right money fw-bold">' +
            (r.kind === 'offday' ? '—' : utils.formatPLN(r.amount, true)) +
            '</td>' +
            '<td class="small">' +
            utils.escapeHTML(r.reason) +
            (r.note ? '<br><span class="text-light">' + utils.escapeHTML(r.note) + '</span>' : '') +
            '</td>' +
            '<td class="text-right">' +
            '<div class="btn-group" style="justify-content:flex-end">' +
            '<button class="btn btn-xs btn-outline" data-action="edit-record" data-kind="' + r.kind + '" data-id="' + utils.escapeHTML(r.id) + '">Sửa</button>' +
            '<button class="btn btn-xs btn-danger" data-action="delete-record" data-kind="' + r.kind + '" data-id="' + utils.escapeHTML(r.id) + '">Xóa</button>' +
            '</div>' +
            '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table></div>' +
      (records.length > 150
        ? '<p class="small text-muted mt-1">Đang hiển thị 150/' + records.length + ' bản ghi gần nhất.</p>'
        : '')
    );
  }

  /* =========================================================
     TAB 2: THU NHẬP HÀNG NGÀY (SALON CAL, 3-COL EMP GRID, RATINGS, AI SCAN)
     ========================================================= */
  function isSalonClosedDay(dateISO) {
    return Array.isArray(state.salonClosedDays) && state.salonClosedDays.indexOf(dateISO) !== -1;
  }

  function renderSalonStatusBarHTML(selectedDateISO) {
    const isClosed = isSalonClosedDay(selectedDateISO);
    return (
      '<div class="salon-status-bar' +
      (isClosed ? ' is-closed' : '') +
      '">' +
      '  <span class="salon-status-label">Trạng thái salon ngày <strong>' +
      utils.formatDateVN(selectedDateISO) +
      '</strong>:</span>' +
      '  <div class="salon-status-btns">' +
      '    <button type="button" class="btn btn-xs btn-salon-open' +
      (!isClosed ? ' active' : '') +
      '" data-action="set-salon-day-status" data-date="' +
      utils.escapeHTML(selectedDateISO) +
      '" data-closed="0">✅ Salon làm việc</button>' +
      '    <button type="button" class="btn btn-xs btn-salon-closed' +
      (isClosed ? ' active' : '') +
      '" data-action="set-salon-day-status" data-date="' +
      utils.escapeHTML(selectedDateISO) +
      '" data-closed="1">🔴 Đóng cửa (nghỉ làm)</button>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderSalonMonthlyCalendar(selectedDateISO) {
    const dt = utils.parseISODate(selectedDateISO) || new Date();
    const year = dt.getFullYear();
    const month = dt.getMonth(); // 0-based
    const ymPrefix = year + '-' + (month + 1 < 10 ? '0' + (month + 1) : String(month + 1));
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDow = new Date(year, month, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstDow + 6) % 7; // Mon=0 .. Sun=6 (CN rightmost)
    const todayISO = utils.todayISO();

    const closedSet = new Set(Array.isArray(state.salonClosedDays) ? state.salonClosedDays : []);
    const validEmpIds = new Set(
      (state.employees || []).map(function (emp) { return emp.id; })
    );
    const salonRevByDate = {};
    let monthlySalonTotal = 0;

    (state.dailyEntries || []).forEach(function (e) {
      if (
        e.employeeId &&
        validEmpIds.has(e.employeeId) &&
        e.date &&
        e.date.startsWith(ymPrefix) &&
        !e.isOffDay &&
        e.revenue !== null &&
        e.revenue !== undefined
      ) {
        const rev = Math.max(0, Math.trunc(Number(e.revenue) || 0));
        salonRevByDate[e.date] = (salonRevByDate[e.date] || 0) + rev;
        monthlySalonTotal += rev;
      }
    });

    const dows = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    let cellsHTML = dows
      .map(function (label, idx) {
        return '<div class="emp-cal-dow' + (idx === 6 ? ' is-sunday' : '') + '">' + label + '</div>';
      })
      .join('');

    for (let b = 0; b < leadingBlanks; b++) {
      cellsHTML += '<div class="emp-cal-empty"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = ymPrefix + '-' + (day < 10 ? '0' + day : String(day));
      const dow = new Date(year, month, day).getDay();
      const isSunday = dow === 0;
      const isToday = iso === todayISO;
      const isSelected = iso === selectedDateISO;
      const isClosed = closedSet.has(iso);
      const dayTotal = salonRevByDate[iso] || 0;

      let revLabel = '';
      let titleText = utils.formatDateVN(iso) + (isToday ? ' (Hôm nay)' : '');
      if (isClosed) {
        revLabel = dayTotal > 0 ? 'Đóng · ' + utils.formatPLN(dayTotal) : 'Đóng cửa';
        titleText += ' — Salon đóng cửa (nghỉ làm)';
        if (dayTotal > 0) titleText += ' · Tổng thu: ' + utils.formatPLN(dayTotal, true);
      } else if (dayTotal > 0) {
        revLabel = utils.formatPLN(dayTotal, true);
        titleText += ' — Tổng thu salon: ' + revLabel;
      } else {
        titleText += ' — Chưa có doanh thu';
      }

      cellsHTML +=
        '<button type="button" class="emp-cal-cell' +
        (isSunday ? ' is-sunday' : '') +
        (isToday ? ' is-today' : '') +
        (isClosed ? ' is-salon-closed' : '') +
        (isSelected ? ' is-selected' : '') +
        '" data-action="select-salon-calendar-day" data-date="' +
        iso +
        '" title="' +
        utils.escapeHTML(titleText) +
        '">' +
        '<div class="emp-cal-top">' +
        '<span class="emp-cal-day">' +
        day +
        '</span>' +
        '</div>' +
        (isToday ? '<span class="emp-cal-today-tag">Hôm nay</span>' : '') +
        '<span class="emp-cal-rev">' +
        utils.escapeHTML(revLabel) +
        '</span>' +
        '</button>';
    }

    return (
      '<div class="salon-cal-card cal-swipeable" data-cal-type="salon">' +
      '  <div class="emp-cal-head">' +
      '    <div class="cal-head-left">' +
      '      <button type="button" class="cal-nav-btn" data-action="cal-prev-month" title="Tháng trước">◀</button>' +
      '      <span class="fw-bold">📅 Tổng thu salon — Tháng ' + (month + 1) + '/' + year + '</span>' +
      '      <button type="button" class="cal-nav-btn" data-action="cal-next-month" title="Tháng tiếp theo">▶</button>' +
      '      <button type="button" class="btn btn-xs btn-outline" data-action="cal-today">Hôm nay</button>' +
      '    </div>' +
      '    <div class="cal-head-right">' +
      '      <span class="badge badge-primary money">Tổng tháng: ' + utils.formatPLN(monthlySalonTotal, true) + '</span>' +
      '      <span class="small text-light">Vuốt trái/phải đổi tháng</span>' +
      '    </div>' +
      '  </div>' +
      '  <div class="emp-cal-grid">' +
      cellsHTML +
      '  </div>' +
      renderSalonStatusBarHTML(selectedDateISO) +
      '</div>'
    );
  }

  function renderDaily() {
    const rootEl = document.getElementById('view-daily');
    if (!rootEl) return;

    const d = uiState.dailyDate;
    const aiCfg = storage.loadAIConfig();
    const activeEmps = getActiveEmployees();

    if (
      !uiState.dailySelectedEmpId ||
      !activeEmps.some(function (e) { return e.id === uiState.dailySelectedEmpId; })
    ) {
      uiState.dailySelectedEmpId = activeEmps[0].id;
    }

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Thu nhập hàng ngày</h2>' +
      '  </div>' +
      '</div>' +

      // Top 7-Column Salon Monthly Calendar
      renderSalonMonthlyCalendar(d) +

      // 3-Column Grid for ALL Active Employees
      '<div class="quick-emp-bar">' +
      '  <div class="quick-emp-grid">' +
      activeEmps
        .map(function (emp, idx) {
          const entry = state.dailyEntries.find(function (e) {
            return e.employeeId === emp.id && e.date === d;
          });
          const doneMark = entry ? (entry.isOffDay ? '🏖️' : '✓') : '';
          return (
            '<button type="button" class="quick-tab-btn ' +
            (uiState.dailySelectedEmpId === emp.id ? 'active' : '') +
            '" data-action="quick-select-emp" data-emp-id="' +
            utils.escapeHTML(emp.id) +
            '" title="' +
            utils.escapeHTML(emp.name) +
            '">' +
            '<span class="quick-tab-num">' +
            (idx + 1) +
            '</span>' +
            '<span class="quick-tab-name">' +
            utils.escapeHTML(emp.name) +
            '</span>' +
            (doneMark ? '<span class="quick-tab-done">' + doneMark + '</span>' : '') +
            '</button>'
          );
        })
        .join('') +
      '  </div>' +
      '</div>' +

      // AI Scan Banner Box (API Key setting only lives in Settings tab)
      '<div class="ai-scan-box mb-3">' +
      '  <div>' +
      '    <div class="fw-bold">🤖 Quét ảnh sổ hàng ngày bằng Gemini AI (' + utils.escapeHTML(aiCfg.model) + ')</div>' +
      '    <div class="small text-muted">Quy ước sổ tay: <strong>Khoanh tròn</strong> = Số tổng khoanh tròn · <strong>Khách lẻ / TM + Thẻ</strong> = Tự cộng đối chiếu · <strong>Ô vuông</strong> = Tiền Tip (cộng 100%). Chọn nguồn doanh thu trước khi lưu.</div>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <label class="btn btn-primary btn-sm" style="cursor:pointer">' +
      '      📷 Chụp ảnh sổ' +
      '      <input id="ai-camera-input" type="file" accept="image/*" capture="environment" class="hidden" />' +
      '    </label>' +
      '    <label class="btn btn-indigo btn-sm" style="cursor:pointer">' +
      '      🖼️ Tải ảnh sổ' +
      '      <input id="ai-file-input" type="file" accept="image/*" class="hidden" />' +
      '    </label>' +
      '  </div>' +
      '</div>' +

      // Employee Daily Cards (default compact: selected employee expanded, others collapsed)
      '<div class="emp-daily-grid">' +
      activeEmps.map(function (emp) { return renderEmployeeDailyCard(emp, d); }).join('') +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
  }

  function renderEmployeeDailyCard(emp, dateISO) {
    const entry = state.dailyEntries.find(function (e) {
      return e.employeeId === emp.id && e.date === dateISO;
    });
    const dayAdvances = state.advances.filter(function (a) {
      return a.employeeId === emp.id && a.date === dateISO;
    });
    const dayRating = (state.ratings || []).find(function (r) {
      return r.employeeId === emp.id && r.date === dateISO;
    });
    const ratingStars = dayRating ? Math.trunc(Number(dayRating.stars) || 0) : 0;

    const lockedPeriod = calc.getLockedPeriodForDate(emp.id, dateISO, state.closedPeriods);
    const isOff = entry && entry.isOffDay === true;
    const hasRev = entry && !isOff && entry.revenue !== null && entry.revenue !== undefined;
    const hasTip = entry && entry.tip > 0;
    const dayAdvanceTotal = dayAdvances.reduce(function (s, a) {
      return s + Math.trunc(Number(a.amount) || 0);
    }, 0);
    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const dayRevVal = hasRev ? Math.max(0, Math.trunc(Number(entry.revenue) || 0)) : 0;
    const dayTipVal = hasTip ? Math.max(0, Math.trunc(Number(entry.tip) || 0)) : 0;
    const dailyEarned = calc.applySplitRounding(dayRevVal, roundingMode) + dayTipVal;
    const monthAccum = calc.calculateEmployeeMonthAccumulated(
      emp.id,
      dateISO,
      utils.todayISO(),
      state
    );

    const hasExplicitCollapse = Object.prototype.hasOwnProperty.call(uiState.collapsedCards, emp.id);
    const isCollapsed = hasExplicitCollapse
      ? Boolean(uiState.collapsedCards[emp.id])
      : emp.id !== uiState.dailySelectedEmpId;

    let dayStatusBadge = '<span class="badge badge-neutral">Chưa có dữ liệu</span>';
    if (isOff) {
      dayStatusBadge = '<span class="badge badge-open">🏖️ Ngày nghỉ</span>';
    } else if (hasRev || hasTip) {
      dayStatusBadge =
        '<span class="badge badge-paid">✓ ' +
        (hasRev ? utils.formatPLN(entry.revenue, true) : '0 PLN') +
        (hasTip ? ' · Tip +' + utils.formatPLN(entry.tip, true) : '') +
        '</span>' +
        '<span class="badge badge-daily-earned" title="(Doanh thu chia 2) + Tip">' +
        utils.formatPLN(dailyEarned, false) +
        '</span>';
    }

    if (ratingStars >= 1 && ratingStars <= 5) {
      dayStatusBadge +=
        '<span class="badge ' +
        (ratingStars <= 3 ? 'badge-star-bad' : 'badge-star-good') +
        '" title="Đánh giá ngày ' +
        utils.formatDateVN(dateISO) +
        (dayRating && dayRating.note ? ': ' + utils.escapeHTML(dayRating.note) : '') +
        '">⭐ ' +
        ratingStars +
        '★</span>';
    }

    const rateBtnCls =
      ratingStars >= 1 && ratingStars <= 3
        ? 'btn-danger'
        : ratingStars >= 4
        ? 'btn-success'
        : 'btn-outline';
    const rateBtnLabel =
      ratingStars >= 1 && ratingStars <= 5
        ? '⭐ Đánh giá (' + ratingStars + '★)'
        : '⭐ Đánh giá xấu';

    return (
      '<div class="emp-daily-card ' +
      (isOff ? 'is-off ' : '') +
      (lockedPeriod ? 'is-locked-period' : '') +
      '" data-emp-card="' +
      utils.escapeHTML(emp.id) +
      '">' +
      '  <div class="emp-card-head">' +
      '    <div>' +
      '      <h3 class="emp-name">' + utils.escapeHTML(emp.name) + '</h3>' +
      '      <div class="small text-muted">Kỳ: ' + utils.formatDateVN(emp.periodStart) + ' – ' + utils.formatDateVN(emp.periodEnd) + ' · Cứng: ' + utils.formatPLN(emp.baseSalary, true) + '</div>' +
      '    </div>' +
      '    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">' +
      '      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end">' +
      dayStatusBadge +
      '      </div>' +
      (lockedPeriod ? statusBadgeHTML(lockedPeriod.status) : '') +
      '      <button type="button" class="btn btn-xs btn-ghost" data-action="toggle-card-collapse" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '">' +
      (isCollapsed ? '▼ Mở rộng' : '▲ Thu gọn') +
      '</button>' +
      '    </div>' +
      '  </div>' +

      '  <div class="emp-card-body ' + (isCollapsed ? 'collapsed' : '') + '">' +
      '    <div class="daily-three-inputs">' +
      '      <div class="form-group">' +
      '        <label class="form-label">Doanh thu</label>' +
      '        <input class="input input-money" data-rev-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (hasRev ? utils.formatPLN(entry.revenue) : '') +
      '" />' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label">Tip</label>' +
      '        <input class="input input-money" data-tip-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (hasTip ? utils.formatPLN(entry.tip) : '') +
      '" />' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label">Ứng</label>' +
      '        <input class="input input-money" data-adv-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (dayAdvanceTotal > 0 ? utils.formatPLN(dayAdvanceTotal) : '') +
      '" />' +
      '      </div>' +
      '    </div>' +

      '    <div class="form-group mt-1">' +
      '      <label class="form-label">Ghi chú ngày ' + utils.formatDateVN(dateISO) + '</label>' +
      '      <input class="input" data-note-input="' + utils.escapeHTML(emp.id) + '" type="text" placeholder="Ghi chú..." value="' +
      utils.escapeHTML(entry ? entry.note || '' : '') +
      '" />' +
      '    </div>' +

      '    <div class="emp-action-grid">' +
      '      <button type="button" class="btn btn-primary btn-sm" data-action="save-daily-rev" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      (hasRev || hasTip ? '💾 Cập nhật' : '💾 Lưu DT') +
      '</button>' +
      '      <button type="button" class="btn ' +
      (isOff ? 'btn-warning' : 'btn-outline') +
      ' btn-sm" data-action="toggle-offday" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      (isOff ? '↩️ Bỏ nghỉ' : '🏖️ Đánh dấu nghỉ') +
      '</button>' +
      '      <button type="button" class="btn ' +
      rateBtnCls +
      ' btn-sm" data-action="rate-employee-day" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      rateBtnLabel +
      '</button>' +
      '    </div>' +

      '    <div class="emp-month-stats-grid">' +
      '      <div class="emp-stat-box is-total" data-emp-stat="total">' +
      '        <div class="emp-stat-label">Tổng DT (' + utils.escapeHTML(monthAccum.rangeShortLabel) + ')</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(monthAccum.totalRevenue, true) + '</div>' +
      '        <div class="emp-stat-sub">' + (monthAccum.isCurrentMonth ? 'Lũy kế đến nay · Không tip/ứng' : 'Trọn tháng ' + monthAccum.month + '/' + monthAccum.year + ' · Không tip/ứng') + '</div>' +
      '      </div>' +
      '      <div class="emp-stat-box is-half" data-emp-stat="half">' +
      '        <div class="emp-stat-label">Một nửa DT (50%)</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(monthAccum.halfRevenue, true) + '</div>' +
      '        <div class="emp-stat-sub">= Tổng DT ÷ 2</div>' +
      '      </div>' +
      '    </div>' +

      renderEmployeeMonthlyCalendar(emp, dateISO) +
      '  </div>' +
      '</div>'
    );
  }

  function renderEmployeeMonthlyCalendar(emp, selectedDateISO) {
    const dt = utils.parseISODate(selectedDateISO) || new Date();
    const year = dt.getFullYear();
    const month = dt.getMonth(); // 0-based
    const ymPrefix = year + '-' + (month + 1 < 10 ? '0' + (month + 1) : String(month + 1));
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDow = new Date(year, month, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstDow + 6) % 7; // Mon=0 .. Sun=6 (CN rightmost)
    const todayISO = utils.todayISO();

    const entryMap = {};
    (state.dailyEntries || []).forEach(function (e) {
      if (e.employeeId === emp.id && e.date && e.date.startsWith(ymPrefix)) {
        entryMap[e.date] = e;
      }
    });

    const ratingMap = {};
    (state.ratings || []).forEach(function (r) {
      if (r.employeeId === emp.id && r.date && r.date.startsWith(ymPrefix)) {
        ratingMap[r.date] = r;
      }
    });

    const dows = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    let cellsHTML = dows
      .map(function (label, idx) {
        return '<div class="emp-cal-dow' + (idx === 6 ? ' is-sunday' : '') + '">' + label + '</div>';
      })
      .join('');

    for (let b = 0; b < leadingBlanks; b++) {
      cellsHTML += '<div class="emp-cal-empty"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = ymPrefix + '-' + (day < 10 ? '0' + day : String(day));
      const dow = new Date(year, month, day).getDay();
      const isSunday = dow === 0;
      const isToday = iso === todayISO;
      const isSelected = iso === selectedDateISO;
      const entry = entryMap[iso];
      const ratingObj = ratingMap[iso];
      const stars = ratingObj ? Math.trunc(Number(ratingObj.stars) || 0) : 0;
      const isOff = entry && entry.isOffDay === true;
      const hasRev = entry && !isOff && entry.revenue !== null && entry.revenue !== undefined;

      let revLabel = '';
      let titleText = utils.formatDateVN(iso) + (isToday ? ' (Hôm nay)' : '');
      if (isOff) {
        revLabel = 'Nghỉ';
        titleText += ' — Ngày nghỉ của ' + emp.name;
      } else if (hasRev) {
        revLabel = utils.formatPLN(entry.revenue, true);
        titleText += ' — Doanh thu: ' + revLabel;
      } else {
        titleText += ' — Chưa có doanh thu';
      }

      if (stars >= 1 && stars <= 5) {
        titleText += ' · Đánh giá: ' + stars + ' sao';
      }

      const starHTML =
        stars >= 1 && stars <= 5
          ? '<span class="emp-cal-star ' +
            (stars <= 3 ? 'is-bad' : 'is-good') +
            '">' +
            stars +
            '★</span>'
          : '';

      cellsHTML +=
        '<button type="button" class="emp-cal-cell' +
        (isSunday ? ' is-sunday' : '') +
        (isToday ? ' is-today' : '') +
        (isOff ? ' is-off' : '') +
        (isSelected ? ' is-selected' : '') +
        '" data-action="select-emp-calendar-day" data-date="' +
        iso +
        '" data-emp-id="' +
        utils.escapeHTML(emp.id) +
        '" title="' +
        utils.escapeHTML(titleText) +
        '">' +
        '<div class="emp-cal-top">' +
        '<span class="emp-cal-day">' +
        day +
        '</span>' +
        starHTML +
        '</div>' +
        (isToday ? '<span class="emp-cal-today-tag">Hôm nay</span>' : '') +
        '<span class="emp-cal-rev">' +
        utils.escapeHTML(revLabel) +
        '</span>' +
        '</button>';
    }

    const selectedEntry = entryMap[selectedDateISO];
    const selectedIsOff = selectedEntry && selectedEntry.isOffDay === true;

    return (
      '<div class="emp-cal-wrap cal-swipeable" data-cal-type="emp" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '">' +
      '  <div class="emp-cal-head">' +
      '    <div class="cal-head-left">' +
      '      <button type="button" class="cal-nav-btn" data-action="cal-prev-month" title="Tháng trước">◀</button>' +
      '      <span class="small fw-bold">📅 Tháng ' + (month + 1) + '/' + year + ' — ' + utils.escapeHTML(emp.name) + '</span>' +
      '      <button type="button" class="cal-nav-btn" data-action="cal-next-month" title="Tháng tiếp theo">▶</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="emp-cal-grid">' +
      cellsHTML +
      '  </div>' +
      '  <div class="salon-status-bar">' +
      '    <span class="salon-status-label">Ngày <strong>' + utils.formatDateVN(selectedDateISO) + '</strong> (' + utils.escapeHTML(emp.name) + '): ' + (selectedIsOff ? '<strong class="text-warning">Đang đánh dấu nghỉ</strong>' : 'Làm việc') + '</span>' +
      '    <button type="button" class="btn btn-xs ' + (selectedIsOff ? 'btn-warning' : 'btn-outline') + '" data-action="toggle-offday" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      (selectedIsOff ? '↩️ Bỏ ngày nghỉ' : '🏖️ Đánh dấu nghỉ') +
      '</button>' +
      '  </div>' +
      '</div>'
    );
  }

  function renderDailySubItemsList(bonuses, penalties, advances) {
    if (!bonuses.length && !penalties.length && !advances.length) return '';
    let html = '<div class="sub-items-list mt-2">';
    bonuses.forEach(function (b) { html += subItemRow('bonus', 'Thưởng', '+', b); });
    penalties.forEach(function (p) { html += subItemRow('penalty', 'Phạt', '-', p); });
    advances.forEach(function (a) { html += subItemRow('advance', 'Tạm ứng', '-', a); });
    html += '</div>';
    return html;
  }

  function subItemRow(kind, label, sign, item) {
    return (
      '<div class="sub-item-row ' + kind + '">' +
      '  <div class="sub-item-meta">' +
      '    <div class="sub-item-title">' +
      '      <span>' + label + ': ' + sign + utils.formatPLN(item.amount, true) + '</span>' +
      (item.reason ? '<span class="fw-600 text-muted">— ' + utils.escapeHTML(item.reason) + '</span>' : '') +
      '    </div>' +
      (item.note ? '<div class="sub-item-note">Ghi chú: ' + utils.escapeHTML(item.note) + '</div>' : '') +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-xs btn-outline" data-action="edit-record" data-kind="' + kind + '" data-id="' + utils.escapeHTML(item.id) + '">Sửa</button>' +
      '    <button class="btn btn-xs btn-danger" data-action="delete-record" data-kind="' + kind + '" data-id="' + utils.escapeHTML(item.id) + '">Xóa</button>' +
      '  </div>' +
      '</div>'
    );
  }

  /* =========================================================
     TAB 3: BẢNG LƯƠNG (PAYROLL, SNAPSHOTS, ROUNDING, HISTORY)
     ========================================================= */
  function isFullCalendarMonthRange(startDate, endDate) {
    if (!startDate || !endDate || startDate.slice(0, 7) !== endDate.slice(0, 7)) return false;
    if (startDate.slice(8, 10) !== '01') return false;
    const parts = startDate.split('-');
    const lastDay = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10), 0).getDate();
    return parseInt(endDate.slice(8, 10), 10) === lastDay;
  }

  function stepPeriodRange(startDate, endDate, deltaMonths) {
    const step = deltaMonths < 0 ? -1 : 1;
    if (isFullCalendarMonthRange(startDate, endDate)) {
      const targetFirst = utils.addMonthsISO(startDate, step);
      const parts = targetFirst.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const lastDay = new Date(y, m, 0).getDate();
      return {
        startDate: parts[0] + '-' + parts[1] + '-01',
        endDate: parts[0] + '-' + parts[1] + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay))
      };
    }
    if (step < 0) {
      const prevEnd = utils.addDaysISO(startDate, -1);
      let prevStart = utils.addMonthsISO(startDate, -1);
      if (prevStart > prevEnd) prevStart = prevEnd;
      return { startDate: prevStart, endDate: prevEnd };
    }
    const nextStart = utils.addDaysISO(endDate, 1);
    const nextEnd = utils.addDaysISO(utils.addMonthsISO(nextStart, 1), -1);
    return { startDate: nextStart, endDate: nextEnd };
  }

  function getPeriodSummaryForRange(emp, startDate, endDate) {
    const snap = calc.findClosedPeriodExact(emp.id, startDate, endDate, state.closedPeriods);
    if (snap) {
      const rbSnap = snap.reviewBonus || 0;
      return Object.assign(
        {
          totalTip: 0,
          reviewBonus: 0,
          reviewBonusConfig: 0,
          reviewBonusEligible: false,
          badRatingCount: 0,
          ratings: [],
          shopSalaryCost: snap.revenueSalary + rbSnap,
          shopPayBeforeTip: (snap.netPay || 0) - (snap.totalTip || 0)
        },
        snap,
        { isSnapshot: true, snapshotId: snap.id }
      );
    }
    return calc.calculateEmployeePayroll(emp, startDate, endDate, state);
  }

  function employeeHasDataInRange(empId, startDate, endDate) {
    const hasEntry = (state.dailyEntries || []).some(function (e) {
      return e.employeeId === empId && utils.isDateInRange(e.date, startDate, endDate);
    });
    if (hasEntry) return true;
    const hasAdv = (state.advances || []).some(function (a) {
      return a.employeeId === empId && utils.isDateInRange(a.date, startDate, endDate);
    });
    if (hasAdv) return true;
    return (state.ratings || []).some(function (r) {
      return r.employeeId === empId && utils.isDateInRange(r.date, startDate, endDate);
    });
  }

  function buildEmployeePastPeriodOptions(emp) {
    const activeKey = emp.periodStart + '|' + emp.periodEnd;
    const map = {};

    // 1. All closed snapshots for this employee (excluding exact active period)
    (state.closedPeriods || []).forEach(function (snap) {
      if (snap.employeeId !== emp.id) return;
      const key = snap.startDate + '|' + snap.endDate;
      if (key === activeKey) return;
      map[key] = {
        key: key,
        startDate: snap.startDate,
        endDate: snap.endDate,
        snapshot: snap,
        hasData: true
      };
    });

    // 2. Step backward 12 cycles from current period
    let curStart = emp.periodStart;
    let curEnd = emp.periodEnd;
    for (let i = 0; i < 12; i++) {
      const prev = stepPeriodRange(curStart, curEnd, -1);
      curStart = prev.startDate;
      curEnd = prev.endDate;
      const key = curStart + '|' + curEnd;
      if (key === activeKey || map[key]) continue;
      map[key] = {
        key: key,
        startDate: curStart,
        endDate: curEnd,
        snapshot: null,
        hasData: employeeHasDataInRange(emp.id, curStart, curEnd)
      };
    }

    // 3. Any older months where this employee has recorded data
    const monthSet = new Set();
    (state.dailyEntries || []).forEach(function (e) {
      if (e.employeeId === emp.id && e.date && e.date < emp.periodStart) monthSet.add(e.date.slice(0, 7));
    });
    (state.advances || []).forEach(function (a) {
      if (a.employeeId === emp.id && a.date && a.date < emp.periodStart) monthSet.add(a.date.slice(0, 7));
    });
    (state.ratings || []).forEach(function (r) {
      if (r.employeeId === emp.id && r.date && r.date < emp.periodStart) monthSet.add(r.date.slice(0, 7));
    });
    monthSet.forEach(function (ym) {
      const parts = ym.split('-');
      const lastDay = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10), 0).getDate();
      const sDate = ym + '-01';
      const eDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));
      const key = sDate + '|' + eDate;
      if (key === activeKey || map[key]) return;
      map[key] = {
        key: key,
        startDate: sDate,
        endDate: eDate,
        snapshot: null,
        hasData: true
      };
    });

    const list = Object.keys(map).map(function (k) { return map[k]; });
    list.sort(function (a, b) {
      return b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate);
    });
    return list;
  }

  function renderPayroll() {
    const rootEl = document.getElementById('view-payroll');
    if (!rootEl) return;

    const activeEmps = getActiveEmployees();
    const empPastOptionsMap = {};
    let pastViewCount = 0;

    const summaries = activeEmps.map(function (emp) {
      const pastOpts = buildEmployeePastPeriodOptions(emp);
      empPastOptionsMap[emp.id] = pastOpts;

      const override = uiState.payrollViewPeriod && uiState.payrollViewPeriod[emp.id];
      if (
        override &&
        override.startDate &&
        override.endDate &&
        (override.startDate !== emp.periodStart || override.endDate !== emp.periodEnd)
      ) {
        pastViewCount++;
        const s = getPeriodSummaryForRange(emp, override.startDate, override.endDate);
        return Object.assign({}, s, { _isViewingPast: true, _empActiveStart: emp.periodStart, _empActiveEnd: emp.periodEnd });
      }
      const activeSum = calc.getActivePeriodSummary(emp, state);
      return Object.assign({}, activeSum, { _isViewingPast: false, _empActiveStart: emp.periodStart, _empActiveEnd: emp.periodEnd });
    });

    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const configuredReviewBonus = calc.getGoodReviewBonusSetting(state);

    const validEmpIds = new Set(
      (state.employees || []).map(function (emp) { return emp.id; })
    );
    const closedAll = (state.closedPeriods || [])
      .filter(function (p) { return validEmpIds.has(p.employeeId); })
      .sort(function (a, b) {
        return (b.lockedAt || '').localeCompare(a.lockedAt || '');
      });

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Bảng lương &amp; Chốt kỳ lương riêng (PLN)</h2>' +
      '    <p class="page-desc">Quy tắc chia đôi: ' + calc.roundingModeLabel(roundingMode) + ' · Tip của khách cộng thẳng 100% · Thưởng đánh giá tốt: ' + utils.formatPLN(configuredReviewBonus, true) + ' (nếu không có ngày 1–3★)</p>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-outline btn-sm" data-goto-tab="payslips">🧾 Mở Phiếu lương</button>' +
      '  </div>' +
      '</div>' +

      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Bảng lương kỳ hiện tại (' + activeEmps.length + ' nhân viên)</h3>' +
      '    <span class="small text-muted">Khi chốt lương, hệ thống lưu snapshot cố định (không tự đổi khi sửa lương cứng về sau)</span>' +
      '  </div>' +
      (pastViewCount > 0
        ? '<div class="payroll-past-banner">' +
          '  <span>🕰️ Đang xem <strong>Kỳ trước đây</strong> cho <strong>' + pastViewCount + '</strong> nhân viên (không làm thay đổi kỳ hiện tại đang chạy).</span>' +
          '  <button class="btn btn-xs btn-outline" data-action="reset-all-view-periods">↩️ Về tất cả kỳ hiện tại</button>' +
          '</div>'
        : '') +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead>' +
      '        <tr>' +
      '          <th>Nhân viên</th>' +
      '          <th>Kỳ tính lương</th>' +
      '          <th>Trạng thái</th>' +
      '          <th class="text-right">Làm / Nghỉ / Chưa DL</th>' +
      '          <th class="text-right">Lương cứng (Mốc)</th>' +
      '          <th class="text-right">Tổng doanh thu</th>' +
      '          <th class="text-right">Lương theo DT</th>' +
      '          <th class="text-right">Tip (100%)</th>' +
      '          <th class="text-right">Thưởng đánh giá</th>' +
      '          <th class="text-right">Tạm ứng</th>' +
      '          <th class="text-right">Thực lãnh</th>' +
      '          <th class="text-right">Chủ còn lại</th>' +
      '          <th class="text-right">Thao tác</th>' +
      '        </tr>' +
      '      </thead>' +
      '      <tbody>' +
      summaries
        .map(function (s) {
          const modeLabel = s.formulaMode === 'split' ? '50/50' : 'Lương cứng';
          const rbVal = s.reviewBonus || 0;
          const badCnt = s.badRatingCount || 0;
          const reviewBonusCell =
            rbVal > 0
              ? '<span class="text-success fw-600">+' + utils.formatPLN(rbVal, true) + '</span><br><span class="small text-light">Đạt tốt</span>'
              : badCnt > 0
              ? '<span class="text-danger fw-600">0 PLN</span><br><span class="small text-danger">' + badCnt + ' ngày 1–3★</span>'
              : '<span class="text-muted">0 PLN</span>';

          const pastOpts = empPastOptionsMap[s.employeeId] || [];
          const selectedPeriodKey = s._isViewingPast ? s.startDate + '|' + s.endDate : 'active';
          const hasSelectedInOpts = pastOpts.some(function (o) { return o.key === selectedPeriodKey; });

          const periodSelectHTML =
            '<select class="payroll-period-select" data-payroll-period-emp="' + utils.escapeHTML(s.employeeId) + '" aria-label="Chọn kỳ xem cho ' + utils.escapeHTML(s.employeeName) + '">' +
            '  <option value="active"' + (selectedPeriodKey === 'active' ? ' selected' : '') + '>Kỳ hiện tại (' + utils.formatDateVN(s._empActiveStart).slice(0, 5) + '–' + utils.formatDateVN(s._empActiveEnd).slice(0, 5) + ')</option>' +
            (s._isViewingPast && !hasSelectedInOpts
              ? '  <option value="' + utils.escapeHTML(selectedPeriodKey) + '" selected>Kỳ trước: ' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + (s.isSnapshot ? ' [Đã chốt]' : '') + '</option>'
              : '') +
            pastOpts
              .map(function (o) {
                const tag = o.snapshot
                  ? o.snapshot.status === 'paid'
                    ? ' [Đã TT]'
                    : ' [Đã chốt]'
                  : o.hasData
                  ? ' • Có DL'
                  : '';
                return (
                  '<option value="' +
                  utils.escapeHTML(o.key) +
                  '"' +
                  (selectedPeriodKey === o.key ? ' selected' : '') +
                  '>' +
                  utils.formatDateVN(o.startDate) +
                  ' – ' +
                  utils.formatDateVN(o.endDate) +
                  tag +
                  '</option>'
                );
              })
              .join('') +
            '</select>';

          let actionBtns = '';
          if (s._isViewingPast) {
            actionBtns =
              '<button class="btn btn-xs btn-primary" data-action="reset-emp-view-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">↩️ Kỳ hiện tại</button>' +
              '<button class="btn btn-xs btn-outline" data-action="view-past-periods" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">⬅️ Kỳ trước đây</button>' +
              '<button class="btn btn-xs btn-outline" data-action="open-past-payslip" data-emp-id="' + utils.escapeHTML(s.employeeId) + '" data-start="' + utils.escapeHTML(s.startDate) + '" data-end="' + utils.escapeHTML(s.endDate) + '" data-snapshot-id="' + utils.escapeHTML(s.snapshotId || '') + '">🧾 Phiếu lương</button>';
            if (s.status === 'locked' && s.snapshotId) {
              actionBtns +=
                '<button class="btn btn-xs btn-success" data-action="mark-paid" data-snapshot-id="' + utils.escapeHTML(s.snapshotId) + '">✅ Thanh toán</button>';
            }
          } else if (s.status === 'open') {
            actionBtns =
              '<button class="btn btn-xs btn-outline" data-action="view-past-periods" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">⬅️ Kỳ trước đây</button>' +
              '<button class="btn btn-xs btn-outline" data-action="edit-emp-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">📅 Đổi kỳ</button>' +
              '<button class="btn btn-xs btn-outline" data-action="advance-next-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">➡️ Kỳ kế tiếp</button>' +
              '<button class="btn btn-xs btn-indigo" data-action="lock-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">🔒 Chốt lương</button>';
          } else if (s.status === 'locked') {
            actionBtns =
              '<button class="btn btn-xs btn-outline" data-action="view-past-periods" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">⬅️ Kỳ trước đây</button>' +
              '<button class="btn btn-xs btn-success" data-action="mark-paid" data-snapshot-id="' + utils.escapeHTML(s.snapshotId) + '">✅ Thanh toán</button>' +
              '<button class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(s.snapshotId) + '">🔓 Mở khóa</button>' +
              '<button class="btn btn-xs btn-outline" data-action="advance-next-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">➡️ Kỳ kế tiếp</button>';
          } else {
            actionBtns =
              '<button class="btn btn-xs btn-outline" data-action="view-past-periods" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">⬅️ Kỳ trước đây</button>' +
              '<button class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(s.snapshotId) + '">🔓 Mở khóa</button>' +
              '<button class="btn btn-xs btn-outline" data-action="advance-next-period" data-emp-id="' + utils.escapeHTML(s.employeeId) + '">➡️ Kỳ kế tiếp</button>';
          }

          return (
            '<tr' + (s._isViewingPast ? ' class="payroll-row-past"' : '') + '>' +
            '  <td class="fw-bold">' + utils.escapeHTML(s.employeeName) + (s._isViewingPast ? '<br><span class="badge badge-warning">Kỳ trước đây</span>' : '') + '</td>' +
            '  <td class="small">' + utils.formatDateVN(s.startDate) + '<br>→ ' + utils.formatDateVN(s.endDate) + periodSelectHTML + '</td>' +
            '  <td>' + statusBadgeHTML(s.status) + (s.isSnapshot ? '<br><span class="small text-light">Snapshot</span>' : '') + '</td>' +
            '  <td class="text-right num small">' + s.workingDays + ' / ' + s.offDays + ' / ' + s.noDataDays + '</td>' +
            '  <td class="text-right money">' + utils.formatPLN(s.baseSalary, true) + '<br><span class="small text-light">Mốc: ' + utils.formatPLN(s.splitThreshold, true) + '</span></td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(s.totalRevenue, true) + '</td>' +
            '  <td class="text-right money text-primary fw-600">' + utils.formatPLN(s.revenueSalary, true) + '<br><span class="small text-light">' + modeLabel + '</span></td>' +
            '  <td class="text-right money text-success">+' + utils.formatPLN(s.totalTip || 0, true) + '</td>' +
            '  <td class="text-right money">' + reviewBonusCell + '</td>' +
            '  <td class="text-right money text-warning">-' + utils.formatPLN(s.totalAdvance) + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(s.netPay, true) + '</td>' +
            '  <td class="text-right money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</td>' +
            '  <td class="text-right"><div class="payroll-actions-group">' + actionBtns + '</div></td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      (function () {
        const ownerTotals = summaries.reduce(
          function (acc, s) {
            acc.revenue += s.totalRevenue || 0;
            acc.reviewBonus += s.reviewBonus || 0;
            acc.shopSalaryCost += s.shopSalaryCost || 0;
            acc.advance += s.totalAdvance || 0;
            acc.shopPayBeforeTip += s.shopPayBeforeTip || 0;
            acc.tip += s.totalTip || 0;
            acc.ownerRemaining += s.ownerRemaining || 0;
            return acc;
          },
          {
            revenue: 0,
            reviewBonus: 0,
            shopSalaryCost: 0,
            advance: 0,
            shopPayBeforeTip: 0,
            tip: 0,
            ownerRemaining: 0
          }
        );
        const ownerLoss = ownerTotals.ownerRemaining < 0;
        return (
          '<div class="card mb-3">' +
          '  <div class="card-header">' +
          '    <h3 class="card-title">Doanh thu còn lại của chủ</h3>' +
          '    <span class="badge ' + (ownerLoss ? 'badge-danger' : 'badge-locked') + ' money">Tổng chủ còn lại: ' + utils.formatPLN(ownerTotals.ownerRemaining, true) + '</span>' +
          '  </div>' +
          '  <div class="table-wrap">' +
          '    <table class="data-table">' +
          '      <thead><tr>' +
          '        <th>Nhân viên</th>' +
          '        <th class="text-right">Doanh thu (không gồm Tip)</th>' +
          '        <th class="text-right">Thưởng đánh giá (Chi phí chủ)</th>' +
          '        <th class="text-right">Chi phí lương quán trả (Lương DT + Thưởng ĐG)</th>' +
          '        <th class="text-right">Đã tạm ứng trước</th>' +
          '        <th class="text-right">Tiền quán trả thêm khi tất toán (chưa Tip)</th>' +
          '        <th class="text-right">Tip khách trả thẳng (100%)</th>' +
          '        <th class="text-right">Doanh thu còn lại của chủ / Sau tất toán</th>' +
          '      </tr></thead>' +
          '      <tbody>' +
          summaries
            .map(function (s) {
              const rbVal = s.reviewBonus || 0;
              return (
                '<tr>' +
                '<td class="fw-600">' + utils.escapeHTML(s.employeeName) + '</td>' +
                '<td class="text-right money">' + utils.formatPLN(s.totalRevenue, true) + '</td>' +
                '<td class="text-right money ' + (rbVal > 0 ? 'text-danger fw-600' : 'text-muted') + '">' + (rbVal > 0 ? '-' + utils.formatPLN(rbVal, true) : '0 PLN') + '</td>' +
                '<td class="text-right money">' + utils.formatPLN(s.shopSalaryCost, true) + '</td>' +
                '<td class="text-right money text-warning">' + utils.formatPLN(s.totalAdvance, true) + '</td>' +
                '<td class="text-right money fw-600">' + utils.formatPLN(s.shopPayBeforeTip, true) + '</td>' +
                '<td class="text-right money text-success">+' + utils.formatPLN(s.totalTip || 0, true) + '</td>' +
                '<td class="text-right money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</td>' +
                '</tr>'
              );
            })
            .join('') +
          '      </tbody>' +
          '      <tfoot><tr>' +
          '        <td>Tổng cộng (' + summaries.length + ' NV)</td>' +
          '        <td class="text-right money">' + utils.formatPLN(ownerTotals.revenue, true) + '</td>' +
          '        <td class="text-right money ' + (ownerTotals.reviewBonus > 0 ? 'text-danger' : 'text-muted') + '">' + (ownerTotals.reviewBonus > 0 ? '-' + utils.formatPLN(ownerTotals.reviewBonus, true) : '0 PLN') + '</td>' +
          '        <td class="text-right money">' + utils.formatPLN(ownerTotals.shopSalaryCost, true) + '</td>' +
          '        <td class="text-right money text-warning">' + utils.formatPLN(ownerTotals.advance, true) + '</td>' +
          '        <td class="text-right money">' + utils.formatPLN(ownerTotals.shopPayBeforeTip, true) + '</td>' +
          '        <td class="text-right money text-success">+' + utils.formatPLN(ownerTotals.tip, true) + '</td>' +
          '        <td class="text-right money owner-total-cell' + (ownerLoss ? ' is-loss' : '') + '">' + utils.formatPLN(ownerTotals.ownerRemaining, true) + '</td>' +
          '      </tr></tfoot>' +
          '    </table>' +
          '  </div>' +
          '</div>'
        );
      })() +

      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Lịch sử tất cả kỳ lương đã chốt (Snapshot cố định)</h3>' +
      '    <span class="small text-muted">' + closedAll.length + ' kỳ đã lưu</span>' +
      '  </div>' +
      (closedAll.length === 0
        ? '<p class="text-muted">Chưa có kỳ lương nào được chốt. Bấm "Chốt lương" ở bảng trên để lưu snapshot kỳ lương.</p>'
        : '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr>' +
          '<th>Nhân viên</th>' +
          '<th>Kỳ lương</th>' +
          '<th>Trạng thái</th>' +
          '<th>Ngày chốt / Thanh toán</th>' +
          '<th class="text-right">Lương cứng lúc chốt</th>' +
          '<th class="text-right">Doanh thu</th>' +
          '<th class="text-right">Tip</th>' +
          '<th class="text-right">Thưởng ĐG</th>' +
          '<th class="text-right">Thực lãnh</th>' +
          '<th class="text-right">Chủ còn lại</th>' +
          '<th class="text-right">Thao tác</th>' +
          '</tr></thead><tbody>' +
          closedAll
            .map(function (c) {
              const rbSnap = c.reviewBonus || 0;
              return (
                '<tr>' +
                '<td class="fw-bold">' + utils.escapeHTML(c.employeeName) + '</td>' +
                '<td class="small">' + utils.formatDateVN(c.startDate) + ' – ' + utils.formatDateVN(c.endDate) + '</td>' +
                '<td>' + statusBadgeHTML(c.status) + '</td>' +
                '<td class="small">' +
                'Chốt: ' + utils.formatDateTimeVN(c.lockedAt) +
                (c.paidAt ? '<br>Trả: ' + utils.formatDateTimeVN(c.paidAt) : '') +
                '</td>' +
                '<td class="text-right money">' + utils.formatPLN(c.baseSalary, true) + '</td>' +
                '<td class="text-right money fw-600">' + utils.formatPLN(c.totalRevenue, true) + '</td>' +
                '<td class="text-right money text-success">+' + utils.formatPLN(c.totalTip || 0, true) + '</td>' +
                '<td class="text-right money ' + (rbSnap > 0 ? 'text-success' : 'text-muted') + '">' + (rbSnap > 0 ? '+' + utils.formatPLN(rbSnap, true) : '0 PLN') + '</td>' +
                '<td class="text-right money fw-bold text-primary">' + utils.formatPLN(c.netPay, true) + '</td>' +
                '<td class="text-right money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(c.ownerRemaining, true) + '</td>' +
                '<td class="text-right"><div class="btn-group" style="justify-content:flex-end">' +
                '<button class="btn btn-xs btn-outline" data-action="view-snapshot-payslip" data-snapshot-id="' + utils.escapeHTML(c.id) + '">🧾 Phiếu</button>' +
                (c.status === 'locked'
                  ? '<button class="btn btn-xs btn-success" data-action="mark-paid" data-snapshot-id="' + utils.escapeHTML(c.id) + '">✅ Đã trả</button>'
                  : '') +
                '<button class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(c.id) + '">🔓 Mở khóa</button>' +
                '</div></td>' +
                '</tr>'
              );
            })
            .join('') +
          '</tbody></table></div>') +
      '</div>';
  }

  /* =========================================================
     TAB 4: PHIẾU LƯƠNG & XUẤT FILE + ZALO / MESSENGER
     ========================================================= */
  function getPayslipSummariesToDisplay() {
    const empFilter = uiState.payslipEmployeeFilter;
    const snapFilter = uiState.payslipSnapshotId;

    if (snapFilter && snapFilter !== 'active') {
      const snap = (state.closedPeriods || []).find(function (p) {
        return p.id === snapFilter;
      });
      if (snap) {
        const rbSnap = snap.reviewBonus || 0;
        return [
          Object.assign(
            {
              totalTip: 0,
              reviewBonus: 0,
              reviewBonusConfig: 0,
              reviewBonusEligible: false,
              badRatingCount: 0,
              ratings: [],
              shopSalaryCost: snap.revenueSalary + rbSnap,
              shopPayBeforeTip: snap.netPay - (snap.totalTip || 0)
            },
            snap,
            { isSnapshot: true, snapshotId: snap.id }
          )
        ];
      }
    }

    if (uiState.payslipCustomPeriod && uiState.payslipCustomPeriod.employeeId) {
      const cp = uiState.payslipCustomPeriod;
      const cEmp = getEmployee(cp.employeeId);
      if (cEmp && cp.startDate && cp.endDate) {
        return [getPeriodSummaryForRange(cEmp, cp.startDate, cp.endDate)];
      }
    }

    const activeEmps = getActiveEmployees();
    if (empFilter === 'all') {
      return activeEmps.map(function (emp) {
        return calc.getActivePeriodSummary(emp, state);
      });
    }
    const emp = getEmployee(empFilter);
    return emp ? [calc.getActivePeriodSummary(emp, state)] : [];
  }

  function renderPayslips() {
    const rootEl = document.getElementById('view-payslips');
    if (!rootEl) return;

    const activeEmps = getActiveEmployees();
    const summaries = getPayslipSummariesToDisplay();
    const validEmpIds = new Set(
      (state.employees || []).map(function (emp) { return emp.id; })
    );
    const closedList = (state.closedPeriods || [])
      .filter(function (p) { return validEmpIds.has(p.employeeId); })
      .sort(function (a, b) {
        return (b.lockedAt || '').localeCompare(a.lockedAt || '');
      });
    const customPeriod = uiState.payslipCustomPeriod;
    const customEmp = customPeriod ? getEmployee(customPeriod.employeeId) : null;

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Phiếu lương chi tiết (PLN)</h2>' +
      '    <p class="page-desc">Xuất PDF chuẩn tiếng Việt, ảnh PNG, bảng CSV, gửi nhanh Zalo hoặc Messenger</p>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-primary btn-sm" id="btn-print-all-payslips">🖨️ Xuất PDF / In (' + summaries.length + ')</button>' +
      '    <button class="btn btn-outline btn-sm" id="btn-csv-all-payslips">📊 Xuất CSV (' + summaries.length + ')</button>' +
      '  </div>' +
      '</div>' +

      (customPeriod && customEmp && uiState.payslipSnapshotId === 'active'
        ? '<div class="payroll-past-banner">' +
          '  <span>🕰️ Đang xem Phiếu lương <strong>Kỳ trước đây</strong> của <strong>' + utils.escapeHTML(customEmp.name) + '</strong> (' + utils.formatDateVN(customPeriod.startDate) + ' – ' + utils.formatDateVN(customPeriod.endDate) + ').</span>' +
          '  <button class="btn btn-xs btn-outline" data-action="reset-payslip-custom-period">↩️ Về kỳ hiện tại</button>' +
          '</div>'
        : '') +

      '<div class="card mb-3">' +
      '  <div class="form-row">' +
      '    <div class="form-group">' +
      '      <label class="form-label">Chọn nhân viên (Kỳ hiện tại)</label>' +
      '      <select id="payslip-emp-select" class="select">' +
      '        <option value="all"' + (uiState.payslipEmployeeFilter === 'all' ? ' selected' : '') + '>Tất cả nhân viên đang hoạt động (' + activeEmps.length + ')</option>' +
      state.employees
        .map(function (e) {
          return (
            '<option value="' +
            utils.escapeHTML(e.id) +
            '"' +
            (uiState.payslipEmployeeFilter === e.id && uiState.payslipSnapshotId === 'active'
              ? ' selected'
              : '') +
            '>' +
            utils.escapeHTML(e.name) +
            (e.isHidden ? ' (Đã ẩn)' : '') +
            '</option>'
          );
        })
        .join('') +
      '      </select>' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Hoặc xem lại kỳ đã chốt (Snapshot)</label>' +
      '      <select id="payslip-snap-select" class="select">' +
      '        <option value="active"' + (uiState.payslipSnapshotId === 'active' ? ' selected' : '') + '>-- Kỳ hiện tại đang chọn --</option>' +
      closedList
        .map(function (c) {
          return (
            '<option value="' +
            utils.escapeHTML(c.id) +
            '"' +
            (uiState.payslipSnapshotId === c.id ? ' selected' : '') +
            '>' +
            utils.escapeHTML(c.employeeName) +
            ' (' +
            utils.formatDateVN(c.startDate) +
            ' - ' +
            utils.formatDateVN(c.endDate) +
            ') [' +
            exporter.statusLabelVN(c.status) +
            ']</option>'
          );
        })
        .join('') +
      '      </select>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      summaries.map(function (s) { return buildPayslipCardHTML(s, true); }).join('');
  }

  function buildPayslipCardHTML(s, withActions) {
    const activeDays = (s.dailyBreakdown || []).filter(function (d) {
      return d.status !== 'nodata' || d.tip || d.rating || d.bonusTotal || d.penaltyTotal || d.advanceTotal;
    });

    const key = s.snapshotId || s.employeeId;
    const rbVal = s.reviewBonus || 0;
    const badCnt = s.badRatingCount || 0;
    const rbNoteText =
      rbVal > 0
        ? 'Không có ngày bị 1–3★'
        : badCnt > 0
        ? 'Mất thưởng — Có ' + badCnt + ' ngày bị 1–3★'
        : 'Mức thưởng cài đặt 0 PLN';
    const shopCostVal =
      s.shopSalaryCost !== undefined
        ? s.shopSalaryCost
        : s.revenueSalary + rbVal;

    return (
      '<article class="payslip-sheet" data-payslip-key="' + utils.escapeHTML(key) + '">' +
      '  <div class="payslip-top">' +
      '    <div>' +
      '      <div class="small fw-600 text-muted">' + utils.escapeHTML(getAppName()) + '</div>' +
      '      <h3 style="margin:0;font-size:18px;font-weight:800">PHIẾU LƯƠNG: ' + utils.escapeHTML(s.employeeName.toUpperCase()) + '</h3>' +
      '      <div class="small text-muted mt-1">' +
      '        Kỳ tính lương: <strong>' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + '</strong>' +
      '        · Trạng thái: ' + statusBadgeHTML(s.status) +
      (s.isSnapshot ? ' <span class="badge badge-neutral">Bản chốt cố định</span>' : '') +
      '      </div>' +
      '      <div class="small text-muted mt-1">' +
      '        Ngày làm thực tế: <strong>' + s.workingDays + '</strong> · Ngày nghỉ: <strong>' + s.offDays + '</strong> · Ngày chưa có dữ liệu: <strong>' + s.noDataDays + '</strong> (Tổng ' + s.totalPeriodDays + ' ngày trong kỳ)' +
      '      </div>' +
      '    </div>' +
      (withActions
        ? '<div class="btn-group no-print">' +
          '  <button class="btn btn-xs btn-primary" data-action="payslip-pdf" data-key="' + utils.escapeHTML(key) + '">🖨️ PDF</button>' +
          '  <button class="btn btn-xs btn-indigo" data-action="payslip-png" data-key="' + utils.escapeHTML(key) + '">🖼️ PNG</button>' +
          '  <button class="btn btn-xs btn-outline" data-action="payslip-csv" data-key="' + utils.escapeHTML(key) + '">📊 CSV</button>' +
          '  <button class="btn btn-xs btn-success" data-action="payslip-zalo" data-key="' + utils.escapeHTML(key) + '">💬 Gửi Zalo</button>' +
          '  <button class="btn btn-xs btn-indigo" data-action="payslip-messenger" data-key="' + utils.escapeHTML(key) + '">💙 Gửi Messenger</button>' +
          '</div>'
        : '') +
      '  </div>' +

      '  <div class="grid grid-2 mb-2">' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">Chi tiết tính lương nhân viên (PLN)</div>' +
      '      <div class="summary-line"><span>Lương cứng tối thiểu</span><span class="money fw-600">' + utils.formatPLN(s.baseSalary, true) + '</span></div>' +
      '      <div class="summary-line"><span>Mốc chia 50/50 (2 × Lương cứng)</span><span class="money">' + utils.formatPLN(s.splitThreshold, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tổng doanh thu trong kỳ</span><span class="money fw-bold">' + utils.formatPLN(s.totalRevenue, true) + '</span></div>' +
      '      <div class="summary-line"><span>Lương theo doanh thu (' + (s.formulaMode === 'split' ? 'Ăn chia 50/50 · ' + calc.roundingModeLabel(s.roundingMode) : 'Dưới/bằng mốc → Lương cứng') + ')</span><span class="money fw-bold text-primary">' + utils.formatPLN(s.revenueSalary, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tiền tip của khách (Cộng thẳng 100%)</span><span class="money text-success fw-600">+' + utils.formatPLN(s.totalTip || 0, true) + '</span></div>' +
      '      <div class="summary-line"><span>Thưởng đánh giá tốt cuối kỳ (' + rbNoteText + ')</span><span class="money fw-600 ' + (rbVal > 0 ? 'text-success' : badCnt > 0 ? 'text-danger' : 'text-muted') + '">' + (rbVal > 0 ? '+' + utils.formatPLN(rbVal, true) : '0 PLN') + '</span></div>' +
      '      <div class="summary-line"><span>Đã tạm ứng (-)</span><span class="money text-warning">-' + utils.formatPLN(s.totalAdvance, true) + '</span></div>' +
      '      <div class="summary-line total"><span>THỰC LÃNH</span><span class="money text-primary">' + utils.formatPLN(s.netPay, true) + '</span></div>' +
      '    </div>' +

      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">Phần của chủ &amp; Dòng tiền (PLN)</div>' +
      '      <div class="summary-line"><span>Tổng doanh thu của ' + utils.escapeHTML(s.employeeName) + ' (không gồm Tip)</span><span class="money fw-600">' + utils.formatPLN(s.totalRevenue, true) + '</span></div>' +
      '      <div class="summary-line"><span>Thưởng đánh giá tốt cuối kỳ (Chi phí chủ)</span><span class="money ' + (rbVal > 0 ? 'text-danger fw-600' : 'text-muted') + '">' + (rbVal > 0 ? '-' + utils.formatPLN(rbVal, true) : '0 PLN') + '</span></div>' +
      '      <div class="summary-line"><span>Chi phí lương quán trả (Lương DT + Thưởng ĐG)</span><span class="money">' + utils.formatPLN(shopCostVal, true) + '</span></div>' +
      '      <div class="summary-line"><span>Doanh thu còn lại của chủ (DT − Lương DT − Thưởng ĐG)</span><span class="money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tiền mặt thực tế còn lại sau thanh toán lương</span><span class="money fw-bold">' + utils.formatPLN(s.cashAfterSettlement, true) + '</span></div>' +
      '      <p class="small text-muted mt-2 mb-1">Tiền tip của khách được cộng thẳng 100% cho nhân viên, tách biệt khỏi doanh thu của chủ. Thưởng đánh giá tốt được tính vào chi phí lương của chủ. Tạm ứng chỉ trừ ở Thực lãnh, không trừ 2 lần.</p>' +
      '    </div>' +
      '  </div>' +

      renderPayslipAdjustmentsHTML(s) +

      '<div class="mt-2">' +
      '  <div class="fw-bold small mb-1">Bảng kê ngày làm việc, doanh thu, Tip &amp; Đánh giá (' + activeDays.length + ' ngày có ghi nhận / ' + s.totalPeriodDays + ' ngày trong kỳ)</div>' +
      (activeDays.length === 0
        ? '<p class="small text-muted">Chưa có ngày nào được ghi dữ liệu trong kỳ này.</p>'
        : '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr>' +
          '<th>Ngày</th>' +
          '<th>Trạng thái</th>' +
          '<th class="text-center">Đánh giá</th>' +
          '<th class="text-right">Doanh thu (PLN)</th>' +
          '<th class="text-right">Tip (100%)</th>' +
          '<th class="text-right">Thưởng</th>' +
          '<th class="text-right">Phạt</th>' +
          '<th class="text-right">Tạm ứng</th>' +
          '<th>Ghi chú</th>' +
          '</tr></thead><tbody>' +
          activeDays
            .map(function (d) {
              const stLabel =
                d.status === 'worked'
                  ? '<span class="badge badge-paid">Làm việc</span>'
                  : d.status === 'off'
                  ? '<span class="badge badge-open">Ngày nghỉ</span>'
                  : '<span class="badge badge-neutral">Chưa có DT</span>';
              const starBadge = d.rating
                ? '<span class="badge ' + (d.rating <= 3 ? 'badge-star-bad' : 'badge-star-good') + '">⭐ ' + d.rating + '★</span>'
                : '—';
              const combinedNote = [d.note || '', d.ratingNote ? 'Đánh giá: ' + d.ratingNote : ''].filter(Boolean).join(' · ');
              return (
                '<tr>' +
                '<td class="num">' + utils.formatDateVN(d.date) + '</td>' +
                '<td>' + stLabel + '</td>' +
                '<td class="text-center">' + starBadge + '</td>' +
                '<td class="text-right money fw-600">' + (d.status === 'worked' ? utils.formatPLN(d.revenue) : '—') + '</td>' +
                '<td class="text-right money text-success">' + (d.tip ? '+' + utils.formatPLN(d.tip) : '—') + '</td>' +
                '<td class="text-right money text-success">' + (d.bonusTotal ? '+' + utils.formatPLN(d.bonusTotal) : '—') + '</td>' +
                '<td class="text-right money text-danger">' + (d.penaltyTotal ? '-' + utils.formatPLN(d.penaltyTotal) : '—') + '</td>' +
                '<td class="text-right money text-warning">' + (d.advanceTotal ? '-' + utils.formatPLN(d.advanceTotal) : '—') + '</td>' +
                '<td class="small">' + utils.escapeHTML(combinedNote) + '</td>' +
                '</tr>'
              );
            })
            .join('') +
          '</tbody></table></div>') +
      '</div>' +
      '</article>'
    );
  }

  function renderPayslipAdjustmentsHTML(s) {
    const boxes = [];
    if (s.bonuses && s.bonuses.length) {
      boxes.push(adjustmentListBox('Chi tiết Thưởng', s.bonuses, '+', 'text-success'));
    }
    if (s.penalties && s.penalties.length) {
      boxes.push(adjustmentListBox('Chi tiết Phạt', s.penalties, '-', 'text-danger'));
    }
    if (s.advances && s.advances.length) {
      boxes.push(adjustmentListBox('Chi tiết Tạm ứng', s.advances, '-', 'text-warning'));
    }
    if (!boxes.length) return '';

    const gridCls = boxes.length === 1 ? 'grid mt-2' : boxes.length === 2 ? 'grid grid-2 mt-2' : 'grid grid-3 mt-2';
    return '<div class="' + gridCls + '">' + boxes.join('') + '</div>';
  }

  function adjustmentListBox(title, list, sign, cls) {
    return (
      '<div class="payslip-summary-box">' +
      '  <div class="fw-bold small mb-1">' + utils.escapeHTML(title) + ' (' + list.length + ')</div>' +
      (list.length === 0
        ? '<div class="small text-light">Không có</div>'
        : list
            .map(function (it) {
              return (
                '<div class="small" style="padding:4px 0;border-bottom:1px dashed var(--border)">' +
                '  <div style="display:flex;justify-content:space-between;gap:6px">' +
                '    <span class="num">' + utils.formatDateVN(it.date) + '</span>' +
                '    <strong class="money ' + cls + '">' + sign + utils.formatPLN(it.amount, true) + '</strong>' +
                '  </div>' +
                '  <div>' + utils.escapeHTML(it.reason || 'Không ghi lý do') + '</div>' +
                (it.note ? '<div class="text-light">Ghi chú: ' + utils.escapeHTML(it.note) + '</div>' : '') +
                '</div>'
              );
            })
            .join('')) +
      '</div>'
    );
  }

  /* =========================================================
     TAB 4B: SALON (MONTHLY REVENUE, EMPLOYEE PAYOUTS, EXPENSES & NET PROFIT)
     ========================================================= */
  function getSalonMonthKey() {
    const y = Math.trunc(Number(uiState.salonYear) || new Date().getFullYear());
    const m = Math.max(1, Math.min(12, Math.trunc(Number(uiState.salonMonth) || (new Date().getMonth() + 1))));
    return y + '-' + (m < 10 ? '0' + m : String(m));
  }

  function shiftSalonMonth(delta) {
    const dt = new Date(uiState.salonYear, uiState.salonMonth - 1 + delta, 1);
    uiState.salonYear = dt.getFullYear();
    uiState.salonMonth = dt.getMonth() + 1;
    renderSalon();
  }

  function ensureSalonMonthExpenses(monthKey) {
    state.salonExpenses =
      state.salonExpenses && typeof state.salonExpenses === 'object' && !Array.isArray(state.salonExpenses)
        ? state.salonExpenses
        : {};
    if (!Array.isArray(state.salonExpenses[monthKey])) {
      state.salonExpenses[monthKey] = calc.getDefaultSalonExpenses(monthKey);
    }
    return state.salonExpenses[monthKey];
  }

  function handleSalonExpenseInput(expId, field, rawValue) {
    const ym = getSalonMonthKey();
    const list = ensureSalonMonthExpenses(ym);
    const target = list.find(function (it) { return it.id === expId; });
    if (!target) return;

    if (field === 'name') {
      target.name = rawValue;
    } else if (field === 'amount') {
      const cleaned = String(rawValue || '').trim();
      const parsed = cleaned === '' ? 0 : utils.parsePLN(cleaned, false);
      if (isNaN(parsed)) return;
      target.amount = Math.max(0, parsed);
    }
    storage.saveStateRaw(state);
    updateSalonSummaryDOM();
  }

  function handleAddSalonExpense() {
    const ym = getSalonMonthKey();
    const newId = utils.genId('exp');
    storage.commitMutation(state, {
      action: 'ADD',
      entityType: 'salonExpense',
      entityId: newId,
      employeeId: '',
      employeeName: 'Salon',
      date: ym,
      oldValue: null,
      newValue: { id: newId, name: '', amount: 0 },
      reason: 'Thêm khoản chi phí vận hành salon',
      description: 'Thêm khoản chi phí salon tháng ' + ym,
      mutate: function (st) {
        st.salonExpenses =
          st.salonExpenses && typeof st.salonExpenses === 'object' && !Array.isArray(st.salonExpenses)
            ? st.salonExpenses
            : {};
        if (!Array.isArray(st.salonExpenses[ym])) {
          st.salonExpenses[ym] = calc.getDefaultSalonExpenses(ym);
        }
        st.salonExpenses[ym].push({
          id: newId,
          name: '',
          amount: 0
        });
      }
    });
    renderAll();
    const newInp = document.querySelector('[data-salon-exp-name="' + newId + '"]');
    if (newInp) setTimeout(function () { newInp.focus(); }, 20);
  }

  function handleDeleteSalonExpense(expId) {
    const ym = getSalonMonthKey();
    const currentList = calc.getSalonExpensesForMonth(state, ym);
    const target = currentList.find(function (it) { return it.id === expId; });
    if (!target) return;

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: 'salonExpense',
      entityId: expId,
      employeeId: '',
      employeeName: 'Salon',
      date: ym,
      oldValue: target,
      newValue: null,
      reason: 'Xóa khoản chi phí vận hành salon',
      description: 'Xóa khoản chi "' + (target.name || 'Chưa đặt tên') + '" tháng ' + ym,
      mutate: function (st) {
        st.salonExpenses =
          st.salonExpenses && typeof st.salonExpenses === 'object' && !Array.isArray(st.salonExpenses)
            ? st.salonExpenses
            : {};
        if (!Array.isArray(st.salonExpenses[ym])) {
          st.salonExpenses[ym] = calc.getDefaultSalonExpenses(ym);
        }
        st.salonExpenses[ym] = st.salonExpenses[ym].filter(function (it) {
          return it.id !== expId;
        });
      }
    });
    utils.showToast('Đã xóa khoản chi "' + (target.name || 'Chi phí') + '".', 'info');
    renderAll();
  }

  function updateSalonSummaryDOM() {
    const s = calc.calculateSalonMonthlySummary(uiState.salonYear, uiState.salonMonth, state);
    const isProfit = s.salonNetIncome >= 0;

    const kpiExpEl = document.getElementById('salon-kpi-expenses');
    if (kpiExpEl) kpiExpEl.textContent = '-' + utils.formatPLN(s.totalOperatingExpenses, true);

    const kpiNetCard = document.getElementById('salon-kpi-net-card');
    const kpiNetVal = document.getElementById('salon-kpi-net-val');
    const kpiNetSub = document.getElementById('salon-kpi-net-sub');
    if (kpiNetCard) {
      kpiNetCard.classList.toggle('profit-card', isProfit);
      kpiNetCard.classList.toggle('loss-card', !isProfit);
    }
    if (kpiNetVal) kpiNetVal.textContent = utils.formatSignedPLN(s.salonNetIncome, true);
    if (kpiNetSub) kpiNetSub.textContent = isProfit ? 'Lợi nhuận ròng (Lãi)' : 'Lợi nhuận ròng (Lỗ)';

    const expTotalBadge = document.getElementById('salon-exp-total-badge');
    if (expTotalBadge) expTotalBadge.textContent = 'Tổng chi phí: ' + utils.formatPLN(s.totalOperatingExpenses, true);

    const bdExpEl = document.getElementById('salon-bd-expenses');
    if (bdExpEl) bdExpEl.textContent = '-' + utils.formatPLN(s.totalOperatingExpenses, true);

    const heroEl = document.getElementById('salon-net-hero');
    const heroAmtEl = document.getElementById('salon-net-amount');
    const heroStatusEl = document.getElementById('salon-net-status-badge');
    if (heroEl) {
      heroEl.classList.toggle('is-profit', isProfit);
      heroEl.classList.toggle('is-loss', !isProfit);
    }
    if (heroAmtEl) heroAmtEl.textContent = utils.formatSignedPLN(s.salonNetIncome, true);
    if (heroStatusEl) {
      heroStatusEl.className = 'badge ' + (isProfit ? 'badge-paid' : 'badge-danger');
      heroStatusEl.textContent = isProfit ? '📈 Dương / Lãi' : '📉 Âm / Lỗ';
    }
  }

  function renderSalon() {
    const rootEl = document.getElementById('view-salon');
    if (!rootEl) return;

    const s = calc.calculateSalonMonthlySummary(uiState.salonYear, uiState.salonMonth, state);
    const isProfit = s.salonNetIncome >= 0;
    const monthLabel = s.month + '/' + s.year;

    const monthOptionsHTML = Array.from({ length: 12 }, function (_, idx) {
      const m = idx + 1;
      return (
        '<option value="' +
        m +
        '"' +
        (m === s.month ? ' selected' : '') +
        '>Tháng ' +
        m +
        '</option>'
      );
    }).join('');

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">🏪 Tài chính Salon — Tháng ' + monthLabel + '</h2>' +
      '    <p class="page-desc">Tổng doanh thu làm được, chi trả nhân viên (tách biệt tip &amp; ứng), chi phí vận hành và lợi nhuận ròng</p>' +
      '  </div>' +
      '  <div class="salon-filter-bar">' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="salon-prev-month" title="Tháng trước">◀</button>' +
      '    <select id="salon-month-select" class="select" aria-label="Chọn tháng">' +
      monthOptionsHTML +
      '    </select>' +
      '    <input id="salon-year-input" class="input num" type="number" min="2020" max="2099" style="width:92px" value="' + s.year + '" aria-label="Chọn năm" />' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="salon-next-month" title="Tháng tiếp theo">▶</button>' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="salon-this-month">Tháng này</button>' +
      '  </div>' +
      '</div>' +

      // Top KPI summary cards
      '<div class="grid kpi-grid mb-3">' +
      '  <div class="kpi-card highlight">' +
      '    <div class="kpi-label">Tổng thu nhập làm được</div>' +
      '    <div class="kpi-value">' + utils.formatPLN(s.totalSalonRevenue, true) + '</div>' +
      '    <div class="kpi-sub">Doanh thu gốc (không tip, ứng, thưởng)</div>' +
      '  </div>' +
      '  <div class="kpi-card owner-card">' +
      '    <div class="kpi-label">Tổng chi trả nhân viên</div>' +
      '    <div class="kpi-value">-' + utils.formatPLN(s.totalEmployeeCost, true) + '</div>' +
      '    <div class="kpi-sub">Lương DT ' + utils.formatPLN(s.totalEmployeeRevenueSalary) + ' + Thưởng ' + utils.formatPLN(s.totalEmployeeBonus) + '</div>' +
      '  </div>' +
      '  <div class="kpi-card">' +
      '    <div class="kpi-label">Chi phí vận hành salon</div>' +
      '    <div class="kpi-value text-warning" id="salon-kpi-expenses">-' + utils.formatPLN(s.totalOperatingExpenses, true) + '</div>' +
      '    <div class="kpi-sub">' + s.expenses.length + ' khoản chi trong tháng ' + monthLabel + '</div>' +
      '  </div>' +
      '  <div id="salon-kpi-net-card" class="kpi-card ' + (isProfit ? 'profit-card' : 'loss-card') + '">' +
      '    <div class="kpi-label">Thu nhập tháng của salon</div>' +
      '    <div class="kpi-value" id="salon-kpi-net-val">' + utils.formatSignedPLN(s.salonNetIncome, true) + '</div>' +
      '    <div class="kpi-sub" id="salon-kpi-net-sub">' + (isProfit ? 'Lợi nhuận ròng (Lãi)' : 'Lợi nhuận ròng (Lỗ)') + '</div>' +
      '  </div>' +
      '</div>' +

      // Section 1: Raw Revenue by Employee
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">1. Tổng doanh thu làm được của salon (Tháng ' + monthLabel + ')</h3>' +
      '      <div class="small text-muted">Chỉ tính tổng doanh thu gốc làm được của các nhân viên — không cộng tiền tip, không trừ/cộng tạm ứng, không cộng thưởng 4–5 sao</div>' +
      '    </div>' +
      '    <span class="badge badge-primary money">' + utils.formatPLN(s.totalSalonRevenue, true) + '</span>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead><tr>' +
      '        <th>Nhân viên</th>' +
      '        <th class="text-right">Ngày làm trong tháng</th>' +
      '        <th class="text-right">Doanh thu làm được (PLN)</th>' +
      '      </tr></thead>' +
      '      <tbody>' +
      s.employeeRows
        .map(function (r) {
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML(r.employeeName) + '</td>' +
            '  <td class="text-right num">' + r.workingDays + ' ngày</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(r.revenue, true) + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '      <tfoot><tr>' +
      '        <td colspan="2">Tổng thu nhập làm được của salon</td>' +
      '        <td class="text-right money text-primary">' + utils.formatPLN(s.totalSalonRevenue, true) + '</td>' +
      '      </tr></tfoot>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      // Section 2: Employee Payouts (Revenue Salary + Bonuses, excluding Tips & Advances)
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">2. Các khoản chi trả cho nhân viên (Tách biệt tip &amp; tạm ứng)</h3>' +
      '      <div class="small text-muted">Áp dụng quy tắc lương cứng tối thiểu hoặc ăn chia 50/50 nếu vượt mốc, kèm thưởng đánh giá 4–5 sao và thưởng khác</div>' +
      '    </div>' +
      '    <span class="badge badge-locked money">Tổng chi trả: ' + utils.formatPLN(s.totalEmployeeCost, true) + '</span>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead><tr>' +
      '        <th>Nhân viên</th>' +
      '        <th>Chế độ tính</th>' +
      '        <th class="text-right">Lương theo DT</th>' +
      '        <th class="text-right">Thưởng 4–5★</th>' +
      '        <th class="text-right">Thưởng khác</th>' +
      '        <th class="text-right">Tổng thưởng</th>' +
      '        <th class="text-right">Tổng chi trả NV</th>' +
      '      </tr></thead>' +
      '      <tbody>' +
      s.employeeRows
        .map(function (r) {
          const modeBadge =
            r.formulaMode === 'split'
              ? '<span class="badge badge-primary">Ăn chia 50/50</span>'
              : '<span class="badge badge-neutral">Lương cứng (' + utils.formatPLN(r.baseSalary) + ')</span>';
          const reviewBadge =
            r.reviewBonus > 0
              ? '<span class="text-success fw-600">+' + utils.formatPLN(r.reviewBonus, true) + '</span>'
              : r.badRatingCount > 0
              ? '<span class="text-danger">0 PLN</span><br><span class="small text-danger">' + r.badRatingCount + ' ngày 1–3★</span>'
              : '<span class="text-muted">0 PLN</span>';
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML(r.employeeName) + '</td>' +
            '  <td>' + modeBadge + '</td>' +
            '  <td class="text-right money fw-600 text-primary">' + utils.formatPLN(r.revenueSalary, true) + '</td>' +
            '  <td class="text-right money">' + reviewBadge + '</td>' +
            '  <td class="text-right money ' + (r.otherBonus > 0 ? 'text-success' : 'text-muted') + '">' + (r.otherBonus > 0 ? '+' + utils.formatPLN(r.otherBonus, true) : '0 PLN') + '</td>' +
            '  <td class="text-right money fw-600 ' + (r.totalBonus > 0 ? 'text-success' : 'text-muted') + '">' + (r.totalBonus > 0 ? '+' + utils.formatPLN(r.totalBonus, true) : '0 PLN') + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(r.totalPayout, true) + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '      <tfoot><tr>' +
      '        <td colspan="2">Tổng chi trả nhân viên (Lương theo DT + Tiền thưởng)</td>' +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeRevenueSalary, true) + '</td>' +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeReviewBonus, true) + '</td>' +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeOtherBonus, true) + '</td>' +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeBonus, true) + '</td>' +
      '        <td class="text-right money text-primary">' + utils.formatPLN(s.totalEmployeeCost, true) + '</td>' +
      '      </tr></tfoot>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      // Section 3: Operating Expenses (Customizable & Auto-saved per month)
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">3. Chi phí vận hành của salon (Tháng ' + monthLabel + ')</h3>' +
      '      <div class="small text-muted">Đổi tên tùy ý, nhập số nguyên PLN (tự động lưu theo tháng/năm và xuất kèm file JSON)</div>' +
      '    </div>' +
      '    <div class="btn-group">' +
      '      <span id="salon-exp-total-badge" class="badge badge-open money">Tổng chi phí: ' + utils.formatPLN(s.totalOperatingExpenses, true) + '</span>' +
      '      <button type="button" class="btn btn-primary btn-sm" data-action="add-salon-expense">+ Thêm khoản chi</button>' +
      '    </div>' +
      '  </div>' +
      (s.expenses.length === 0
        ? '<p class="small text-muted mb-1">Chưa có khoản chi phí vận hành nào cho tháng ' + monthLabel + '. Bấm <strong>+ Thêm khoản chi</strong> để thêm mới.</p>'
        : '<div class="salon-expense-list">' +
          s.expenses
            .map(function (item) {
              return (
                '<div class="salon-expense-row" data-salon-exp-row="' + utils.escapeHTML(item.id) + '">' +
                '  <input class="input" type="text" data-salon-exp-name="' + utils.escapeHTML(item.id) + '" placeholder="Tên khoản chi (VD: Tiền điện nước, thuế...)" value="' + utils.escapeHTML(item.name) + '" />' +
                '  <div class="salon-expense-amount-wrap">' +
                '    <input class="input input-money" type="text" inputmode="numeric" data-salon-exp-amount="' + utils.escapeHTML(item.id) + '" placeholder="0" value="' + (item.amount > 0 ? utils.formatPLN(item.amount) : '') + '" />' +
                '    <span class="salon-expense-unit">PLN</span>' +
                '  </div>' +
                '  <button type="button" class="btn btn-xs btn-danger" data-action="delete-salon-expense" data-exp-id="' + utils.escapeHTML(item.id) + '" title="Xóa khoản chi này">✕</button>' +
                '</div>'
              );
            })
            .join('') +
          '</div>') +
      '</div>' +

      // Section 4: Prominent Final Monthly Net Profit / Loss Card
      '<div id="salon-net-hero" class="salon-net-hero ' + (isProfit ? 'is-profit' : 'is-loss') + '">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
      '    <h3 class="card-title" style="font-size:16px">4. Tổng kết Thu nhập tháng ' + monthLabel + ' của salon (Lợi nhuận ròng)</h3>' +
      '    <span id="salon-net-status-badge" class="badge ' + (isProfit ? 'badge-paid' : 'badge-danger') + '">' + (isProfit ? '📈 Dương / Lãi' : '📉 Âm / Lỗ') + '</span>' +
      '  </div>' +
      '  <div class="salon-net-breakdown">' +
      '    <div class="summary-line"><span>Tổng thu nhập làm được của salon</span><strong class="money text-primary">+' + utils.formatPLN(s.totalSalonRevenue, true) + '</strong></div>' +
      '    <div class="summary-line"><span>Trừ: Tổng lương theo doanh thu của các nhân viên</span><strong class="money text-danger">-' + utils.formatPLN(s.totalEmployeeRevenueSalary, true) + '</strong></div>' +
      '    <div class="summary-line"><span>Trừ: Tổng tiền thưởng nhân viên (4–5★ &amp; thưởng khác)</span><strong class="money text-danger">-' + utils.formatPLN(s.totalEmployeeBonus, true) + '</strong></div>' +
      '    <div class="summary-line"><span>Trừ: Tổng chi phí vận hành của salon</span><strong id="salon-bd-expenses" class="money text-danger">-' + utils.formatPLN(s.totalOperatingExpenses, true) + '</strong></div>' +
      '  </div>' +
      '  <div class="salon-net-final">' +
      '    <div>' +
      '      <div class="salon-net-title">THU NHẬP THÁNG ' + monthLabel + ' CỦA SALON</div>' +
      '      <div class="small text-muted">Doanh thu làm được − Lương theo DT NV − Thưởng NV − Chi phí vận hành</div>' +
      '    </div>' +
      '    <div id="salon-net-amount" class="salon-net-amount">' + utils.formatSignedPLN(s.salonNetIncome, true) + '</div>' +
      '  </div>' +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
  }

  /* =========================================================
     TAB 5: CÀI ĐẶT (APP NAME, REVIEW BONUS, EMPLOYEES, ROUNDING, API KEY, JSON)
     ========================================================= */
  function renderSettings() {
    const rootEl = document.getElementById('view-settings');
    if (!rootEl) return;

    const aiCfg = storage.loadAIConfig();
    const usage = storage.getStorageUsageInfo();
    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const goodReviewBonus = calc.getGoodReviewBonusSetting(state);

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Cài đặt hệ thống &amp; Dữ liệu</h2>' +
      '    <p class="page-desc">Đổi tên ứng dụng, mức thưởng đánh giá cuối tháng, quản lý nhân viên, quy tắc làm tròn PLN &amp; sao lưu</p>' +
      '  </div>' +
      '</div>' +

      // App Name + Rounding Rule + Good Review Bonus Settings
      '<div class="grid grid-3 mb-3">' +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">🏷️ Tên ứng dụng</h3></div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Tên hiển thị (lưu tự động khi nhập)</label>' +
      '      <input id="settings-app-name" class="input" type="text" value="' + utils.escapeHTML(getAppName()) + '" placeholder="Sổ lương 5N" />' +
      '    </div>' +
      '  </div>' +

      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">📐 Quy tắc làm tròn chia đôi PLN</h3></div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Áp dụng đồng nhất trên toàn app khi chia 50/50</label>' +
      '      <select id="settings-rounding-mode" class="select">' +
      '        <option value="floor"' + (roundingMode === 'floor' ? ' selected' : '') + '>Làm tròn xuống — Math.floor (Mặc định, không lố tiền mặt)</option>' +
      '        <option value="round"' + (roundingMode === 'round' ? ' selected' : '') + '>Làm tròn gần nhất — Math.round</option>' +
      '        <option value="ceil"' + (roundingMode === 'ceil' ? ' selected' : '') + '>Làm tròn lên — Math.ceil</option>' +
      '      </select>' +
      '    </div>' +
      '    <p class="small text-muted mt-1 mb-1">Ví dụ 25 PLN ÷ 2: floor = 12 PLN, round = 13 PLN, ceil = 13 PLN.</p>' +
      '  </div>' +

      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">⭐ Thưởng đánh giá tốt cuối tháng</h3></div>' +
      '    <div class="form-group">' +
      '      <label class="form-label">Mức thưởng đánh giá tốt cuối tháng (PLN)</label>' +
      '      <div style="display:flex;gap:8px;align-items:center">' +
      '        <input id="settings-review-bonus" class="input input-money" type="text" inputmode="numeric" value="' + utils.formatPLN(goodReviewBonus) + '" placeholder="200" />' +
      '        <button type="button" class="btn btn-primary btn-sm" id="btn-save-review-bonus" style="flex-shrink:0">💾 Lưu</button>' +
      '      </div>' +
      '    </div>' +
      '    <p class="small text-muted mt-1 mb-1">Mặc định 200 PLN. Nếu cả kỳ không có ngày nào bị 1–3 sao, nhân viên được cộng mức thưởng này vào thực lãnh (tính vào chi phí chủ). Có từ 1 ngày 1–3 sao → 0 PLN.</p>' +
      '  </div>' +
      '</div>' +

      // Flexible Employees Configuration
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">👥 Quản lý nhân viên, Lương cứng (PLN) &amp; Kỳ tính lương riêng (' + state.employees.length + ' người)</h3>' +
      '      <div class="small text-muted">Mặc định 5 người, có thể thêm người thứ 6, 7..., đổi tên, ẩn hoặc xóa.</div>' +
      '    </div>' +
      '    <div class="btn-group">' +
      '      <button class="btn btn-outline btn-sm" id="btn-add-employee">➕ Thêm nhân viên</button>' +
      '      <button class="btn btn-danger btn-sm" id="btn-delete-employee-modal"' + (state.employees.length <= 1 ? ' disabled' : '') + '>🗑️ Xóa nhân viên</button>' +
      '      <button class="btn btn-primary btn-sm" id="btn-save-employees">💾 Lưu cấu hình nhân viên</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead><tr>' +
      '        <th>#</th>' +
      '        <th>Tên nhân viên</th>' +
      '        <th>Lương cứng (PLN)</th>' +
      '        <th>Từ ngày</th>' +
      '        <th>Đến ngày</th>' +
      '        <th>Ngày chu kỳ</th>' +
      '        <th>Thao tác nhanh</th>' +
      '      </tr></thead>' +
      '      <tbody>' +
      state.employees
        .map(function (emp, idx) {
          return (
            '<tr data-emp-setting-row="' + utils.escapeHTML(emp.id) + '" style="' + (emp.isHidden ? 'opacity:0.6' : '') + '">' +
            '  <td class="fw-bold">' + (idx + 1) + (emp.isHidden ? ' <span class="badge badge-neutral">Ẩn</span>' : '') + '</td>' +
            '  <td><input class="input" data-field="name" type="text" value="' + utils.escapeHTML(emp.name) + '" /></td>' +
            '  <td><input class="input input-money" data-field="baseSalary" type="text" inputmode="numeric" value="' + utils.formatPLN(emp.baseSalary) + '" /></td>' +
            '  <td><input class="input" data-field="periodStart" type="date" value="' + utils.escapeHTML(emp.periodStart) + '" /></td>' +
            '  <td><input class="input" data-field="periodEnd" type="date" value="' + utils.escapeHTML(emp.periodEnd) + '" /></td>' +
            '  <td style="max-width:85px"><input class="input" data-field="cycleDay" type="number" min="1" max="28" value="' + (emp.cycleDay || 1) + '" /></td>' +
            '  <td><div class="btn-group">' +
            '    <button class="btn btn-xs btn-outline" data-action="apply-cycle-day" data-emp-id="' + utils.escapeHTML(emp.id) + '" title="Điền Từ ngày/Đến ngày theo ngày chu kỳ">Theo ngày</button>' +
            '    <button class="btn btn-xs btn-outline" data-action="advance-next-period" data-emp-id="' + utils.escapeHTML(emp.id) + '">➡️ Kỳ kế tiếp</button>' +
            '    <button class="btn btn-xs btn-outline" data-action="toggle-hide-emp" data-emp-id="' + utils.escapeHTML(emp.id) + '">' + (emp.isHidden ? 'Hiện' : 'Ẩn') + '</button>' +
            '    <button class="btn btn-xs btn-danger" data-action="delete-emp" data-emp-id="' + utils.escapeHTML(emp.id) + '">Xóa</button>' +
            '  </div></td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      '<div class="grid grid-2 mb-3">' +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">🤖 Cài đặt Gemini API (Quét ảnh sổ)</h3></div>' +
      '    <div class="form-group mb-2">' +
      '      <label class="form-label">Gemini API Key</label>' +
      '      <input id="settings-api-key" class="input" type="password" placeholder="AIza..." value="' + utils.escapeHTML(aiCfg.apiKey) + '" />' +
      '    </div>' +
      '    <div class="form-group mb-2">' +
      '      <label class="form-label">Model Gemini</label>' +
      '      <select id="settings-ai-model" class="select">' +
      '        <option value="gemini-2.5-flash"' + (aiCfg.model === 'gemini-2.5-flash' ? ' selected' : '') + '>gemini-2.5-flash (Mặc định)</option>' +
      '        <option value="gemini-2.5-flash-lite"' + (aiCfg.model === 'gemini-2.5-flash-lite' ? ' selected' : '') + '>gemini-2.5-flash-lite</option>' +
      '        <option value="gemini-3.5-flash-lite"' + (aiCfg.model === 'gemini-3.5-flash-lite' ? ' selected' : '') + '>gemini-3.5-flash-lite</option>' +
      '      </select>' +
      '    </div>' +
      '    <div class="btn-group">' +
      '      <button class="btn btn-primary btn-sm" id="btn-save-ai-settings">💾 Lưu API Key</button>' +
      '      <button class="btn btn-outline btn-sm" id="btn-test-ai-settings">🔌 Kiểm tra kết nối</button>' +
      '    </div>' +
      '  </div>' +

      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">💾 Sao lưu JSON &amp; Dung lượng LocalStorage</h3></div>' +
      '    <div class="mb-2">' +
      '      <div style="display:flex;justify-content:space-between" class="small mb-1">' +
      '        <span>Dung lượng đang dùng: <strong>' + usage.usedKB + ' KB / ' + usage.quotaMB + ' MB</strong></span>' +
      '        <strong>' + usage.percent + '%</strong>' +
      '      </div>' +
      '      <div class="progress-track"><div class="progress-fill ' + (usage.level === 'ok' ? '' : usage.level) + '" style="width:' + usage.percent + '%"></div></div>' +
      '      <div class="small text-muted mt-1">' +
      '        Lần sao lưu gần nhất: <strong>' +
      (state.meta && state.meta.lastBackupAt ? utils.formatDateTimeVN(state.meta.lastBackupAt) : 'Chưa từng sao lưu') +
      '</strong> · Thay đổi chưa sao lưu: <strong>' +
      ((state.meta && state.meta.changesSinceBackup) || 0) +
      '</strong>' +
      '      </div>' +
      '    </div>' +
      '    <div class="btn-group">' +
      '      <button class="btn btn-primary btn-sm" data-action="quick-backup-json">⬇️ Xuất toàn bộ dữ liệu (JSON)</button>' +
      '      <label class="btn btn-outline btn-sm" style="cursor:pointer">' +
      '        ⬆️ Khôi phục từ JSON' +
      '        <input id="restore-json-input" type="file" accept=".json,application/json" class="hidden" />' +
      '      </label>' +
      '      <button class="btn btn-danger btn-sm" id="btn-reset-all-data">🗑️ Đặt lại dữ liệu gốc</button>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header" style="' + (uiState.auditLogExpanded ? '' : 'margin-bottom:0;padding-bottom:0;border-bottom:none') + '">' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer" data-action="toggle-audit-log">' +
      '      <h3 class="card-title">📜 Lịch sử chỉnh sửa (Audit Log)</h3>' +
      '      <span class="badge badge-neutral">' + (state.auditLogs ? state.auditLogs.length : 0) + ' bản ghi</span>' +
      '    </div>' +
      '    <div class="btn-group">' +
      '      <button type="button" class="btn btn-outline btn-sm" data-action="undo-last"' +
      (storage.getLatestUndoItem() ? '' : ' disabled') +
      '>↩️ Hoàn tác gần nhất</button>' +
      '      <button type="button" class="btn ' + (uiState.auditLogExpanded ? 'btn-primary' : 'btn-outline') + ' btn-sm" id="btn-toggle-audit-log" data-action="toggle-audit-log">' +
      (uiState.auditLogExpanded ? '▲ Thu gọn' : '▼ Xem / Mở rộng') +
      '</button>' +
      '    </div>' +
      '  </div>' +
      (uiState.auditLogExpanded ? renderAuditLogTableHTML(state.auditLogs) : '') +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
  }

  function renderAuditLogTableHTML(logs) {
    if (!logs || !logs.length) {
      return '<p class="text-muted small">Chưa có lịch sử chỉnh sửa nào.</p>';
    }
    return (
      '<div class="table-wrap">' +
      '<table class="data-table">' +
      '<thead><tr>' +
      '<th>Thời gian</th>' +
      '<th>Thao tác</th>' +
      '<th>Nhân viên / Ngày</th>' +
      '<th>Giá trị cũ → Mới</th>' +
      '<th>Lý do</th>' +
      '</tr></thead><tbody>' +
      logs
        .map(function (l) {
          return (
            '<tr>' +
            '<td class="small num">' + utils.formatDateTimeVN(l.timestamp) + '</td>' +
            '<td><span class="badge badge-neutral">' + utils.escapeHTML(l.action) + '</span></td>' +
            '<td class="small"><strong>' + utils.escapeHTML(l.employeeName || l.entityType) + '</strong>' +
            (l.date ? '<br>' + utils.escapeHTML(l.date) : '') +
            '</td>' +
            '<td class="small">' +
            '<div class="diff-box">' +
            'Cũ: ' + utils.escapeHTML(l.oldValue ? JSON.stringify(l.oldValue) : '—') +
            '\nMới: ' + utils.escapeHTML(l.newValue ? JSON.stringify(l.newValue) : '—') +
            '</div></td>' +
            '<td class="small">' + utils.escapeHTML(l.reason || l.description || '—') + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  }

  /* =========================================================
     DAILY LEDGER MUTATIONS (REVENUE + TIP, DUPLICATE, SUBITEMS)
     ========================================================= */
  function setAdvanceForDate(st, empId, dateISO, newAdvAmount, note) {
    st.advances = (st.advances || []).filter(function (a) {
      return !(a.employeeId === empId && a.date === dateISO);
    });
    if (newAdvAmount > 0) {
      st.advances.push({
        id: utils.genId('adv'),
        employeeId: empId,
        date: dateISO,
        amount: newAdvAmount,
        reason: 'Tạm ứng trong ngày',
        note: note || ''
      });
    }
  }

  async function handleSaveDailyRevenue(empId) {
    const card = document.querySelector('[data-emp-card="' + empId + '"]');
    if (!card) return;
    const revInput = card.querySelector('[data-rev-input]');
    const tipInput = card.querySelector('[data-tip-input]');
    const advInput = card.querySelector('[data-adv-input]');
    const noteInput = card.querySelector('[data-note-input]');
    const emp = getEmployee(empId);
    const dateISO = uiState.dailyDate;

    const revRaw = revInput ? revInput.value.trim() : '';
    const tipRaw = tipInput ? tipInput.value.trim() : '';
    const advRaw = advInput ? advInput.value.trim() : '';
    const revAmount = revRaw === '' ? null : utils.parsePLN(revRaw, false);
    const tipAmount = tipRaw === '' ? 0 : utils.parsePLN(tipRaw, false);
    const advAmount = advRaw === '' ? 0 : utils.parsePLN(advRaw, false);

    if (revRaw !== '' && isNaN(revAmount)) {
      utils.showToast('Doanh thu phải là số nguyên PLN không âm.', 'warning');
      revInput.focus();
      return;
    }
    if (tipRaw !== '' && isNaN(tipAmount)) {
      utils.showToast('Tiền tip phải là số nguyên PLN không âm.', 'warning');
      tipInput.focus();
      return;
    }
    if (advRaw !== '' && isNaN(advAmount)) {
      utils.showToast('Tiền tạm ứng phải là số nguyên PLN không âm.', 'warning');
      advInput.focus();
      return;
    }

    const oldAdvTotal = state.advances
      .filter(function (a) { return a.employeeId === empId && a.date === dateISO; })
      .reduce(function (s, a) { return s + Math.trunc(Number(a.amount) || 0); }, 0);
    const advChanged = advAmount !== oldAdvTotal;

    if (revAmount === null && tipAmount === 0 && !advChanged) {
      utils.showToast('Hãy nhập Doanh thu, Tip hoặc Ứng trước khi lưu.', 'warning');
      revInput.focus();
      return;
    }

    const note = noteInput ? noteInput.value.trim() : '';
    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    // Advance-only change when no revenue & no tip entered
    if (revAmount === null && tipAmount === 0 && advChanged) {
      storage.commitMutation(state, {
        action: oldAdvTotal === 0 ? 'ADD' : advAmount === 0 ? 'DELETE' : 'EDIT',
        entityType: 'advance',
        entityId: emp.id + '_' + dateISO,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { advance: oldAdvTotal },
        newValue: { advance: advAmount, note: note },
        reason: 'Cập nhật tạm ứng trong ngày',
        description: 'Cập nhật Ứng ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO) + ': ' + utils.formatPLN(advAmount, true),
        mutate: function (st) {
          setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
        }
      });
      utils.showToast('Đã lưu tạm ứng ' + utils.formatPLN(advAmount, true) + ' cho ' + emp.name, 'success');
      renderAll();
      return;
    }

    const finalRevInput = revAmount === null ? 0 : revAmount;

    const existing = state.dailyEntries.find(function (e) {
      return e.employeeId === empId && e.date === dateISO;
    });

    if (existing && existing.isOffDay) {
      const conf = await askConfirm({
        title: 'Ngày đang đánh dấu Nghỉ',
        message:
          'Ngày ' +
          utils.formatDateVN(dateISO) +
          ' của ' +
          emp.name +
          ' đang được đánh dấu là Ngày nghỉ. Chuyển thành Ngày làm việc với doanh thu ' +
          utils.formatPLN(finalRevInput, true) +
          ' và Tip ' +
          utils.formatPLN(tipAmount, true) +
          '?',
        requireReason: true,
        reasonLabel: 'Lý do thay đổi (bắt buộc) *',
        confirmLabel: 'Chuyển sang Ngày làm việc',
        confirmClass: 'btn-primary'
      });
      if (!conf.confirmed) return;

      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'dailyEntry',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { isOffDay: true, revenue: null, tip: existing.tip || 0, advance: oldAdvTotal, note: existing.note },
        newValue: { isOffDay: false, revenue: finalRevInput, tip: tipAmount, advance: advAmount, note: note },
        reason: conf.reason,
        description: 'Chuyển ngày nghỉ thành làm việc (' + utils.formatPLN(finalRevInput, true) + ', Tip ' + utils.formatPLN(tipAmount, true) + ')',
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.isOffDay = false;
          target.revenue = finalRevInput;
          target.tip = tipAmount;
          target.note = note;
          if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
        }
      });
      utils.showToast('Đã lưu dữ liệu ngày cho ' + emp.name, 'success');
      renderAll();
      return;
    }

    // Duplicate date check (already has revenue or tip)
    if (
      existing &&
      !existing.isOffDay &&
      ((existing.revenue !== null && existing.revenue !== undefined) || (existing.tip || 0) > 0)
    ) {
      const oldRev = existing.revenue || 0;
      const oldTip = existing.tip || 0;
      const dupChoice = await askDuplicateDateResolution(
        emp,
        dateISO,
        oldRev,
        finalRevInput,
        oldTip,
        tipAmount
      );
      if (!dupChoice) return;

      const nextRev = dupChoice.mode === 'add' ? oldRev + finalRevInput : finalRevInput;
      const nextTip = dupChoice.mode === 'add' ? oldTip + tipAmount : tipAmount;

      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'dailyEntry',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { revenue: oldRev, tip: oldTip, advance: oldAdvTotal, note: existing.note },
        newValue: { revenue: nextRev, tip: nextTip, advance: advAmount, note: note || existing.note, mode: dupChoice.mode },
        reason: dupChoice.reason,
        description:
          (dupChoice.mode === 'add' ? 'Cộng dồn' : 'Ghi đè') +
          ' ' +
          emp.name +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          ': DT ' +
          utils.formatPLN(nextRev, true) +
          ', Tip ' +
          utils.formatPLN(nextTip, true),
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.revenue = nextRev;
          target.tip = nextTip;
          if (note) target.note = note;
          if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
        }
      });
      utils.showToast(
        (dupChoice.mode === 'add' ? 'Đã cộng dồn' : 'Đã ghi đè') +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          ': DT ' +
          utils.formatPLN(nextRev, true) +
          ' · Tip ' +
          utils.formatPLN(nextTip, true),
        'success'
      );
      renderAll();
      return;
    }

    const newId = utils.genId('rev');
    storage.commitMutation(state, {
      action: 'ADD',
      entityType: 'dailyEntry',
      entityId: newId,
      employeeId: emp.id,
      employeeName: emp.name,
      date: dateISO,
      oldValue: null,
      newValue: { revenue: finalRevInput, tip: tipAmount, advance: advAmount, isOffDay: false, note: note },
      reason: 'Ghi sổ doanh thu, Tip & Ứng',
      description:
        'Thêm ' +
        emp.name +
        ': DT ' +
        utils.formatPLN(finalRevInput, true) +
        (tipAmount ? ', Tip ' + utils.formatPLN(tipAmount, true) : '') +
        (advAmount ? ', Ứng ' + utils.formatPLN(advAmount, true) : ''),
      mutate: function (st) {
        st.dailyEntries.push({
          id: newId,
          employeeId: emp.id,
          date: dateISO,
          revenue: finalRevInput,
          tip: tipAmount,
          isOffDay: false,
          note: note
        });
        if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
      }
    });
    utils.showToast(
      'Đã lưu ' +
        emp.name +
        ': DT ' +
        utils.formatPLN(finalRevInput, true) +
        (tipAmount ? ' · Tip ' + utils.formatPLN(tipAmount, true) : '') +
        (advAmount ? ' · Ứng ' + utils.formatPLN(advAmount, true) : ''),
      'success'
    );
    renderAll();
  }

  function askDuplicateDateResolution(emp, dateISO, oldRev, newRev, oldTip, newTip) {
    return new Promise(function (resolve) {
      openModal({
        title: 'Trùng ngày đã có dữ liệu',
        bodyHTML:
          '<p style="margin:0">' +
          'Nhân viên <strong>' + utils.escapeHTML(emp.name) + '</strong> đã có dữ liệu ngày <strong>' +
          utils.formatDateVN(dateISO) + '</strong>:' +
          '</p>' +
          '<div class="payslip-summary-box">' +
          '  <div class="summary-line"><span>Hiện có</span><strong class="money">DT: ' + utils.formatPLN(oldRev, true) + ' · Tip: ' + utils.formatPLN(oldTip || 0, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Vừa nhập</span><strong class="money">DT: ' + utils.formatPLN(newRev, true) + ' · Tip: ' + utils.formatPLN(newTip || 0, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Nếu Cộng dồn</span><strong class="money text-success">DT: ' + utils.formatPLN(oldRev + newRev, true) + ' · Tip: ' + utils.formatPLN((oldTip || 0) + (newTip || 0), true) + '</strong></div>' +
          '  <div class="summary-line"><span>Nếu Ghi đè</span><strong class="money text-warning">DT: ' + utils.formatPLN(newRev, true) + ' · Tip: ' + utils.formatPLN(newTip || 0, true) + '</strong></div>' +
          '</div>' +
          '<div class="form-group">' +
          '  <label class="form-label">Lý do chỉnh sửa / ghi đè (bắt buộc khi Ghi đè) *</label>' +
          '  <input id="dup-reason-input" class="input" type="text" placeholder="Ví dụ: Khách bo thêm tip / Nhập nhầm số..." />' +
          '  <div id="dup-reason-err" class="small text-danger hidden">Khi Ghi đè, bạn bắt buộc phải nhập lý do!</div>' +
          '</div>',
        buttons: [
          {
            label: 'Hủy',
            className: 'btn-outline',
            onClick: function (close) {
              close();
              resolve(null);
            }
          },
          {
            label: '➕ Cộng dồn',
            className: 'btn-primary',
            onClick: function (close, bodyEl) {
              const reason = bodyEl.querySelector('#dup-reason-input').value.trim();
              close();
              resolve({ mode: 'add', reason: reason || 'Cộng dồn doanh thu & tip trong ngày' });
            }
          },
          {
            label: '✏️ Ghi đè',
            className: 'btn-warning',
            onClick: function (close, bodyEl) {
              const inp = bodyEl.querySelector('#dup-reason-input');
              const err = bodyEl.querySelector('#dup-reason-err');
              const reason = inp.value.trim();
              if (!reason) {
                err.classList.remove('hidden');
                inp.focus();
                return;
              }
              close();
              resolve({ mode: 'overwrite', reason: reason });
            }
          }
        ]
      });
    });
  }

  async function handleToggleOffDay(empId) {
    const dateISO = uiState.dailyDate;
    const emp = getEmployee(empId);
    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const card = document.querySelector('[data-emp-card="' + empId + '"]');
    const noteInput = card ? card.querySelector('[data-note-input]') : null;
    const note = noteInput ? noteInput.value.trim() : '';

    const existing = state.dailyEntries.find(function (e) {
      return e.employeeId === empId && e.date === dateISO;
    });

    if (existing && existing.isOffDay) {
      const conf = await askConfirm({
        title: 'Bỏ đánh dấu Ngày nghỉ',
        message: 'Xóa trạng thái Ngày nghỉ của ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO) + '?',
        confirmLabel: 'Bỏ ngày nghỉ',
        confirmClass: 'btn-primary'
      });
      if (!conf.confirmed) return;

      storage.commitMutation(state, {
        action: 'DELETE',
        entityType: 'offday',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: existing,
        newValue: null,
        reason: 'Bỏ đánh dấu ngày nghỉ',
        description: 'Bỏ ngày nghỉ ' + emp.name + ' ' + utils.formatDateVN(dateISO),
        mutate: function (st) {
          st.dailyEntries = st.dailyEntries.filter(function (x) { return x.id !== existing.id; });
        }
      });
      utils.showToast('Đã bỏ đánh dấu ngày nghỉ.', 'info');
      renderAll();
      return;
    }

    if (existing && !existing.isOffDay && ((existing.revenue || 0) > 0 || (existing.tip || 0) > 0)) {
      const conf = await askConfirm({
        title: 'Xác nhận chuyển sang Ngày nghỉ',
        message:
          'Ngày ' +
          utils.formatDateVN(dateISO) +
          ' đã có doanh thu ' +
          utils.formatPLN(existing.revenue || 0, true) +
          '. Chuyển sang Ngày nghỉ sẽ xóa doanh thu ngày này!',
        requireReason: true,
        reasonLabel: 'Lý do chuyển sang ngày nghỉ (bắt buộc) *',
        confirmLabel: 'Xác nhận Ngày nghỉ',
        confirmClass: 'btn-warning'
      });
      if (!conf.confirmed) return;

      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'offday',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { revenue: existing.revenue, tip: existing.tip || 0, isOffDay: false },
        newValue: { revenue: null, tip: 0, isOffDay: true, note: note },
        reason: conf.reason,
        description: 'Chuyển sang ngày nghỉ ' + emp.name + ' ' + utils.formatDateVN(dateISO),
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.isOffDay = true;
          target.revenue = null;
          target.tip = 0;
          target.note = note || target.note;
        }
      });
      utils.showToast('Đã đánh dấu Ngày nghỉ cho ' + emp.name, 'warning');
      renderAll();
      return;
    }

    const newId = existing ? existing.id : utils.genId('off');
    storage.commitMutation(state, {
      action: existing ? 'EDIT' : 'ADD',
      entityType: 'offday',
      entityId: newId,
      employeeId: emp.id,
      employeeName: emp.name,
      date: dateISO,
      oldValue: existing || null,
      newValue: { isOffDay: true, revenue: null, tip: 0, note: note },
      reason: note || 'Nghỉ làm',
      description: 'Đánh dấu ngày nghỉ ' + emp.name + ' ' + utils.formatDateVN(dateISO),
      mutate: function (st) {
        if (existing) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.isOffDay = true;
          target.revenue = null;
          target.tip = 0;
          target.note = note;
        } else {
          st.dailyEntries.push({
            id: newId,
            employeeId: emp.id,
            date: dateISO,
            revenue: null,
            tip: 0,
            isOffDay: true,
            note: note
          });
        }
      }
    });
    utils.showToast('Đã đánh dấu Ngày nghỉ cho ' + emp.name, 'success');
    renderAll();
  }

  function handleSetSalonDayStatus(dateISO, makeClosed) {
    if (!utils.parseISODate(dateISO)) return;
    const currentlyClosed = isSalonClosedDay(dateISO);
    if (currentlyClosed === makeClosed) return;

    storage.commitMutation(state, {
      action: makeClosed ? 'ADD' : 'DELETE',
      entityType: 'salonStatus',
      entityId: 'salon_' + dateISO,
      employeeId: '',
      employeeName: 'Salon',
      date: dateISO,
      oldValue: { isClosed: currentlyClosed },
      newValue: { isClosed: makeClosed },
      reason: makeClosed ? 'Salon đóng cửa (nghỉ làm)' : 'Salon làm việc bình thường',
      description:
        (makeClosed ? 'Đánh dấu Salon đóng cửa ngày ' : 'Chuyển Salon làm việc ngày ') +
        utils.formatDateVN(dateISO),
      mutate: function (st) {
        const list = Array.isArray(st.salonClosedDays) ? st.salonClosedDays.slice() : [];
        const idx = list.indexOf(dateISO);
        if (makeClosed) {
          if (idx === -1) list.push(dateISO);
        } else {
          if (idx !== -1) list.splice(idx, 1);
        }
        list.sort();
        st.salonClosedDays = list;
      }
    });

    utils.showToast(
      makeClosed
        ? 'Đã đánh dấu ngày ' + utils.formatDateVN(dateISO) + ' là Đóng cửa (nghỉ làm).'
        : 'Đã chuyển ngày ' + utils.formatDateVN(dateISO) + ' sang Salon làm việc.',
      makeClosed ? 'warning' : 'success'
    );
    renderAll();
  }

  async function handleRateEmployeeDayModal(empId) {
    const dateISO = uiState.dailyDate;
    const emp = getEmployee(empId);
    if (!emp) return;

    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const existing = (state.ratings || []).find(function (r) {
      return r.employeeId === empId && r.date === dateISO;
    });
    let selectedStars = existing ? Math.trunc(Number(existing.stars) || 0) : 0;
    const configuredBonus = calc.getGoodReviewBonusSetting(state);

    const starDefs = [
      { n: 1, tag: 'Mất thưởng', tier: 'is-bad-tier' },
      { n: 2, tag: 'Mất thưởng', tier: 'is-bad-tier' },
      { n: 3, tag: 'Mất thưởng', tier: 'is-bad-tier' },
      { n: 4, tag: 'Giữ thưởng', tier: 'is-good-tier' },
      { n: 5, tag: 'Giữ thưởng', tier: 'is-good-tier' }
    ];

    const buttons = [
      { label: 'Hủy', className: 'btn-outline' }
    ];
    if (existing) {
      buttons.push({
        label: '🗑️ Xóa đánh giá',
        className: 'btn-danger',
        onClick: function (close) {
          storage.commitMutation(state, {
            action: 'DELETE',
            entityType: 'rating',
            entityId: existing.id,
            employeeId: emp.id,
            employeeName: emp.name,
            date: dateISO,
            oldValue: existing,
            newValue: null,
            reason: 'Xóa đánh giá sao trong ngày',
            description: 'Xóa đánh giá ' + existing.stars + '★ của ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO),
            mutate: function (st) {
              st.ratings = (st.ratings || []).filter(function (r) {
                return !(r.employeeId === emp.id && r.date === dateISO);
              });
            }
          });
          close();
          utils.showToast('Đã xóa đánh giá ngày ' + utils.formatDateVN(dateISO) + ' của ' + emp.name, 'info');
          renderAll();
        }
      });
    }
    buttons.push({
      label: '💾 Lưu đánh giá',
      className: 'btn-primary',
      onClick: function (close, bodyEl) {
        const errEl = bodyEl.querySelector('#rating-err');
        const noteInp = bodyEl.querySelector('#rating-note-input');
        const note = noteInp ? noteInp.value.trim() : '';
        if (selectedStars < 1 || selectedStars > 5) {
          if (errEl) {
            errEl.textContent = 'Vui lòng chọn số sao từ 1 đến 5.';
            errEl.classList.remove('hidden');
          }
          return;
        }
        const recId = existing ? existing.id : utils.genId('rat');
        storage.commitMutation(state, {
          action: existing ? 'EDIT' : 'ADD',
          entityType: 'rating',
          entityId: recId,
          employeeId: emp.id,
          employeeName: emp.name,
          date: dateISO,
          oldValue: existing ? Object.assign({}, existing) : null,
          newValue: { stars: selectedStars, note: note },
          reason: note || ('Đánh giá ' + selectedStars + ' sao'),
          description: 'Đánh giá ' + selectedStars + '★ cho ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO),
          mutate: function (st) {
            st.ratings = (st.ratings || []).filter(function (r) {
              return !(r.employeeId === emp.id && r.date === dateISO);
            });
            st.ratings.push({
              id: recId,
              employeeId: emp.id,
              date: dateISO,
              stars: selectedStars,
              note: note
            });
          }
        });
        close();
        utils.showToast(
          'Đã lưu đánh giá ' +
            selectedStars +
            '★ cho ' +
            emp.name +
            ' (' +
            utils.formatDateVN(dateISO) +
            ')' +
            (selectedStars <= 3 ? ' — Không được thưởng đánh giá kỳ này.' : ' — Vẫn đủ điều kiện thưởng đánh giá.'),
          selectedStars <= 3 ? 'warning' : 'success'
        );
        renderAll();
      }
    });

    openModal({
      title: '⭐ Đánh giá ngày ' + utils.formatDateVN(dateISO) + ' — ' + emp.name,
      bodyHTML:
        '<div class="small text-muted">Chọn số sao (1–5 sao) cho <strong>' +
        utils.escapeHTML(emp.name) +
        '</strong> ngày <strong>' +
        utils.formatDateVN(dateISO) +
        '</strong>:</div>' +
        '<div class="rating-picker-grid" id="rating-picker-grid">' +
        starDefs
          .map(function (sd) {
            const starsStr = '★'.repeat(sd.n);
            return (
              '<button type="button" class="rating-star-btn ' +
              sd.tier +
              (selectedStars === sd.n ? ' selected' : '') +
              '" data-pick-stars="' +
              sd.n +
              '">' +
              '<span class="rating-star-num">' +
              sd.n +
              '★</span>' +
              '<span class="rating-star-icons">' +
              starsStr +
              '</span>' +
              '<span class="rating-star-tag">' +
              sd.tag +
              '</span>' +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="banner banner-info" style="border-radius:8px;padding:8px 10px;font-size:12px">' +
        '  <span><strong>Quy tắc thưởng cuối kỳ (' +
        utils.formatPLN(configuredBonus, true) +
        '):</strong> Nếu trong cả kỳ có bất kỳ 1 ngày bị <strong>1–3 sao</strong> → thưởng đánh giá = <strong>0 PLN</strong> (lương DT + tip − ứng giữ nguyên). Nếu không có ngày 1–3 sao (chỉ 4–5 sao hoặc không có đánh giá xấu) → cộng thêm <strong>+' +
        utils.formatPLN(configuredBonus, true) +
        '</strong>.</span>' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Ghi chú đánh giá (không bắt buộc)</label>' +
        '  <input id="rating-note-input" class="input" type="text" placeholder="Ví dụ: Khách phàn nàn làm chậm..." value="' +
        utils.escapeHTML(existing ? existing.note || '' : '') +
        '" />' +
        '</div>' +
        '<div id="rating-err" class="small text-danger hidden"></div>',
      buttons: buttons,
      onMount: function (bodyEl) {
        const grid = bodyEl.querySelector('#rating-picker-grid');
        const errEl = bodyEl.querySelector('#rating-err');
        if (grid) {
          grid.addEventListener('click', function (ev) {
            const btn = ev.target.closest('[data-pick-stars]');
            if (!btn) return;
            selectedStars = parseInt(btn.getAttribute('data-pick-stars'), 10);
            grid.querySelectorAll('[data-pick-stars]').forEach(function (b) {
              b.classList.toggle('selected', parseInt(b.getAttribute('data-pick-stars'), 10) === selectedStars);
            });
            if (errEl) errEl.classList.add('hidden');
          });
        }
      }
    });
  }

  function handleSaveGoodReviewBonus() {
    const inp = document.getElementById('settings-review-bonus');
    if (!inp) return;
    const raw = inp.value.trim();
    const val = raw === '' ? 0 : utils.parsePLN(raw, false);
    if (isNaN(val) || val < 0) {
      utils.showToast('Mức thưởng đánh giá phải là số nguyên PLN không âm.', 'warning');
      inp.focus();
      return;
    }
    const oldVal = calc.getGoodReviewBonusSetting(state);
    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'goodReviewBonus',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: { goodReviewBonus: oldVal },
      newValue: { goodReviewBonus: val },
      reason: 'Cập nhật mức thưởng đánh giá tốt cuối tháng',
      description: 'Đổi mức thưởng đánh giá tốt cuối tháng: ' + utils.formatPLN(val, true),
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.goodReviewBonus = val;
      }
    });
    inp.value = utils.formatPLN(val);
    utils.showToast('Đã lưu mức thưởng đánh giá tốt cuối tháng: ' + utils.formatPLN(val, true), 'success');
    renderSystemChrome();
  }

  async function handleAddSubItemModal(kind, empId) {
    const dateISO = uiState.dailyDate;
    const emp = getEmployee(empId);
    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const labelMap = { bonus: 'Thưởng', penalty: 'Phạt', advance: 'Tạm ứng' };
    const titleLabel = labelMap[kind] || 'Khoản mục';

    openModal({
      title: 'Thêm khoản ' + titleLabel + ' — ' + emp.name + ' (' + utils.formatDateVN(dateISO) + ')',
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label">Số tiền (số nguyên PLN) *</label>' +
        '  <input id="sub-amount" class="input input-money" type="text" inputmode="numeric" placeholder="Ví dụ: 200" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Lý do ' + titleLabel.toLowerCase() + ' *</label>' +
        '  <input id="sub-reason" class="input" type="text" placeholder="Nhập lý do rõ ràng..." />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Ghi chú thêm</label>' +
        '  <input id="sub-note" class="input" type="text" placeholder="Không bắt buộc..." />' +
        '</div>' +
        '<div id="sub-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu khoản ' + titleLabel,
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const amtInp = bodyEl.querySelector('#sub-amount');
            const rsnInp = bodyEl.querySelector('#sub-reason');
            const noteInp = bodyEl.querySelector('#sub-note');
            const errEl = bodyEl.querySelector('#sub-err');

            const amount = utils.parsePLN(amtInp.value, false);
            const reason = rsnInp.value.trim();
            const note = noteInp.value.trim();

            if (isNaN(amount) || amount <= 0) {
              errEl.textContent = 'Số tiền phải là số nguyên PLN lớn hơn 0.';
              errEl.classList.remove('hidden');
              amtInp.focus();
              return;
            }
            if (!reason) {
              errEl.textContent = 'Vui lòng nhập lý do ' + titleLabel.toLowerCase() + '.';
              errEl.classList.remove('hidden');
              rsnInp.focus();
              return;
            }

            const colName = kind === 'bonus' ? 'bonuses' : kind === 'penalty' ? 'penalties' : 'advances';
            const newId = utils.genId(kind.slice(0, 3));
            storage.commitMutation(state, {
              action: 'ADD',
              entityType: kind,
              entityId: newId,
              employeeId: emp.id,
              employeeName: emp.name,
              date: dateISO,
              oldValue: null,
              newValue: { amount: amount, reason: reason, note: note },
              reason: reason,
              description: 'Thêm ' + titleLabel + ' ' + emp.name + ' (' + utils.formatPLN(amount, true) + ')',
              mutate: function (st) {
                st[colName].push({
                  id: newId,
                  employeeId: emp.id,
                  date: dateISO,
                  amount: amount,
                  reason: reason,
                  note: note
                });
              }
            });

            close();
            utils.showToast('Đã thêm khoản ' + titleLabel + ' cho ' + emp.name, 'success');
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        const amt = bodyEl.querySelector('#sub-amount');
        utils.attachMoneyInputBehavior(amt);
        setTimeout(function () { amt.focus(); }, 40);
      }
    });
  }

  /* =========================================================
     EDIT / DELETE ANY RECORD (WITH MANDATORY REASON & UNLOCK)
     ========================================================= */
  async function handleEditRecord(kind, id) {
    let colName = 'dailyEntries';
    if (kind === 'bonus') colName = 'bonuses';
    else if (kind === 'penalty') colName = 'penalties';
    else if (kind === 'advance') colName = 'advances';

    const record = (state[colName] || []).find(function (x) { return x.id === id; });
    if (!record) return;

    const unlocked = await ensureDateUnlocked(record.employeeId, record.date);
    if (!unlocked) return;

    const emp = getEmployee(record.employeeId);
    const isDaily = colName === 'dailyEntries';

    openModal({
      title: 'Sửa bản ghi — ' + (emp ? emp.name : ''),
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label">Ngày</label>' +
        '  <input id="edit-rec-date" class="input" type="date" value="' + utils.escapeHTML(record.date) + '" />' +
        '</div>' +
        (isDaily
          ? '<div class="form-group">' +
            '  <label class="form-label"><input id="edit-rec-off" type="checkbox"' +
            (record.isOffDay ? ' checked' : '') +
            ' /> Đánh dấu là Ngày nghỉ</label>' +
            '</div>' +
            '<div class="form-row">' +
            '  <div class="form-group">' +
            '    <label class="form-label">Doanh thu (PLN)</label>' +
            '    <input id="edit-rec-amt" class="input input-money" type="text" inputmode="numeric" value="' +
            (record.revenue !== null && record.revenue !== undefined ? utils.formatPLN(record.revenue) : '0') +
            '" />' +
            '  </div>' +
            '  <div class="form-group">' +
            '    <label class="form-label">Tip của khách (PLN)</label>' +
            '    <input id="edit-rec-tip" class="input input-money" type="text" inputmode="numeric" value="' +
            utils.formatPLN(record.tip || 0) +
            '" />' +
            '  </div>' +
            '</div>'
          : '<div class="form-group">' +
            '  <label class="form-label">Số tiền (PLN) *</label>' +
            '  <input id="edit-rec-amt" class="input input-money" type="text" inputmode="numeric" value="' +
            utils.formatPLN(record.amount) +
            '" />' +
            '</div>' +
            '<div class="form-group">' +
            '  <label class="form-label">Lý do khoản mục *</label>' +
            '  <input id="edit-rec-item-reason" class="input" type="text" value="' +
            utils.escapeHTML(record.reason || '') +
            '" />' +
            '</div>') +
        '<div class="form-group">' +
        '  <label class="form-label">Ghi chú</label>' +
        '  <input id="edit-rec-note" class="input" type="text" value="' + utils.escapeHTML(record.note || '') + '" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Lý do sửa bản ghi (bắt buộc) *</label>' +
        '  <input id="edit-rec-audit-reason" class="input" type="text" placeholder="Nhập lý do sửa để lưu lịch sử..." />' +
        '</div>' +
        '<div id="edit-rec-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu thay đổi',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const newDate = bodyEl.querySelector('#edit-rec-date').value;
            const amtEl = bodyEl.querySelector('#edit-rec-amt');
            const note = bodyEl.querySelector('#edit-rec-note').value.trim();
            const auditReason = bodyEl.querySelector('#edit-rec-audit-reason').value.trim();
            const errEl = bodyEl.querySelector('#edit-rec-err');

            if (!utils.parseISODate(newDate)) {
              errEl.textContent = 'Ngày không hợp lệ.';
              errEl.classList.remove('hidden');
              return;
            }
            if (!auditReason) {
              errEl.textContent = 'Bắt buộc phải nhập lý do sửa bản ghi.';
              errEl.classList.remove('hidden');
              return;
            }

            if (newDate !== record.date) {
              const targetUnlocked = await ensureDateUnlocked(record.employeeId, newDate);
              if (!targetUnlocked) return;
            }

            const oldSnapshot = Object.assign({}, record);

            if (isDaily) {
              const isOff = bodyEl.querySelector('#edit-rec-off').checked;
              const rev = isOff ? null : utils.parsePLN(amtEl.value, false);
              const tip = utils.parsePLN(bodyEl.querySelector('#edit-rec-tip').value || '0', false);
              if (!isOff && isNaN(rev)) {
                errEl.textContent = 'Doanh thu phải là số nguyên PLN không âm.';
                errEl.classList.remove('hidden');
                return;
              }
              if (isNaN(tip)) {
                errEl.textContent = 'Tiền tip phải là số nguyên PLN không âm.';
                errEl.classList.remove('hidden');
                return;
              }
              const conflict = state.dailyEntries.find(function (x) {
                return x.id !== record.id && x.employeeId === record.employeeId && x.date === newDate;
              });
              if (conflict) {
                errEl.textContent = 'Đã tồn tại bản ghi khác của nhân viên này ở ngày ' + utils.formatDateVN(newDate);
                errEl.classList.remove('hidden');
                return;
              }

              storage.commitMutation(state, {
                action: 'EDIT',
                entityType: isOff ? 'offday' : kind,
                entityId: record.id,
                employeeId: record.employeeId,
                employeeName: emp ? emp.name : '',
                date: newDate,
                oldValue: oldSnapshot,
                newValue: { date: newDate, isOffDay: isOff, revenue: rev, tip: isOff ? 0 : tip, note: note },
                reason: auditReason,
                description: 'Sửa bản ghi ngày ' + utils.formatDateVN(newDate) + ' của ' + (emp ? emp.name : ''),
                mutate: function (st) {
                  const t = st.dailyEntries.find(function (x) { return x.id === record.id; });
                  t.date = newDate;
                  t.isOffDay = isOff;
                  t.revenue = rev;
                  t.tip = isOff ? 0 : tip;
                  t.note = note;
                }
              });
            } else {
              const amount = utils.parsePLN(amtEl.value, false);
              const itemReason = bodyEl.querySelector('#edit-rec-item-reason').value.trim();
              if (isNaN(amount) || amount <= 0) {
                errEl.textContent = 'Số tiền phải lớn hơn 0.';
                errEl.classList.remove('hidden');
                return;
              }
              if (!itemReason) {
                errEl.textContent = 'Vui lòng nhập lý do khoản mục.';
                errEl.classList.remove('hidden');
                return;
              }

              storage.commitMutation(state, {
                action: 'EDIT',
                entityType: kind,
                entityId: record.id,
                employeeId: record.employeeId,
                employeeName: emp ? emp.name : '',
                date: newDate,
                oldValue: oldSnapshot,
                newValue: { date: newDate, amount: amount, reason: itemReason, note: note },
                reason: auditReason,
                description: 'Sửa ' + kind + ' của ' + (emp ? emp.name : '') + ' (' + utils.formatPLN(amount, true) + ')',
                mutate: function (st) {
                  const t = st[colName].find(function (x) { return x.id === record.id; });
                  t.date = newDate;
                  t.amount = amount;
                  t.reason = itemReason;
                  t.note = note;
                }
              });
            }

            close();
            utils.showToast('Đã cập nhật bản ghi và lưu lịch sử chỉnh sửa.', 'success');
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
      }
    });
  }

  async function handleDeleteRecord(kind, id) {
    let colName = 'dailyEntries';
    if (kind === 'bonus') colName = 'bonuses';
    else if (kind === 'penalty') colName = 'penalties';
    else if (kind === 'advance') colName = 'advances';

    const record = (state[colName] || []).find(function (x) { return x.id === id; });
    if (!record) return;

    const unlocked = await ensureDateUnlocked(record.employeeId, record.date);
    if (!unlocked) return;

    const emp = getEmployee(record.employeeId);
    const label =
      kind === 'tip'
        ? 'tiền tip ' + utils.formatPLN(record.tip || 0, true)
        : kind === 'revenue'
        ? 'dữ liệu ngày ' + utils.formatPLN(record.revenue || 0, true)
        : kind === 'offday'
        ? 'đánh dấu ngày nghỉ'
        : (kind === 'bonus' ? 'khoản thưởng ' : kind === 'penalty' ? 'khoản phạt ' : 'khoản tạm ứng ') +
          utils.formatPLN(record.amount, true);

    const conf = await askConfirm({
      title: 'Xác nhận xóa bản ghi',
      message:
        'Bạn có chắc muốn xóa ' +
        label +
        ' của ' +
        (emp ? emp.name : '') +
        ' ngày ' +
        utils.formatDateVN(record.date) +
        '?',
      requireReason: true,
      reasonLabel: 'Lý do xóa (bắt buộc) *',
      confirmLabel: '🗑️ Xóa bản ghi',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: kind,
      entityId: record.id,
      employeeId: record.employeeId,
      employeeName: emp ? emp.name : '',
      date: record.date,
      oldValue: record,
      newValue: null,
      reason: conf.reason,
      description: 'Xóa ' + label + ' của ' + (emp ? emp.name : '') + ' (' + utils.formatDateVN(record.date) + ')',
      mutate: function (st) {
        if (kind === 'tip') {
          const t = st.dailyEntries.find(function (x) { return x.id === id; });
          if (t) t.tip = 0;
        } else {
          st[colName] = st[colName].filter(function (x) { return x.id !== id; });
        }
      }
    });

    utils.showToast('Đã xóa bản ghi.', 'info');
    renderAll();
  }

  /* =========================================================
     PAYROLL LOCK / PAY / UNLOCK / PERIOD ADVANCE
     ========================================================= */
  async function handleLockPeriod(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;

    const overlap = calc.findOverlappingLockedPeriod(
      emp.id,
      emp.periodStart,
      emp.periodEnd,
      state.closedPeriods
    );
    if (overlap) {
      utils.showToast(
        'Khoảng ngày này bị trùng với một kỳ lương đã chốt (' +
          utils.formatDateVN(overlap.startDate) +
          ' - ' +
          utils.formatDateVN(overlap.endDate) +
          ').',
        'error',
        5000
      );
      return;
    }

    const summary = calc.calculateEmployeePayroll(emp, emp.periodStart, emp.periodEnd, state);
    const conf = await askConfirm({
      title: 'Xác nhận chốt lương — ' + emp.name,
      message:
        'Chốt kỳ ' +
        utils.formatDateVN(emp.periodStart) +
        ' – ' +
        utils.formatDateVN(emp.periodEnd) +
        '? Doanh thu: ' +
        utils.formatPLN(summary.totalRevenue, true) +
        ' · Tip: ' +
        utils.formatPLN(summary.totalTip, true) +
        ' · Thưởng đánh giá: ' +
        utils.formatPLN(summary.reviewBonus || 0, true) +
        ' · Thực lãnh: ' +
        utils.formatPLN(summary.netPay, true) +
        '. Hệ thống sẽ lưu snapshot cố định không tự đổi khi sửa lương cứng về sau.',
      confirmLabel: '🔒 Chốt kỳ lương',
      confirmClass: 'btn-indigo'
    });
    if (!conf.confirmed) return;

    const snapId = utils.genId('per');
    const snapshot = Object.assign({}, summary, {
      id: snapId,
      snapshotId: snapId,
      isSnapshot: true,
      status: 'locked',
      lockedAt: new Date().toISOString(),
      paidAt: null
    });

    storage.commitMutation(state, {
      action: 'LOCK',
      entityType: 'period',
      entityId: snapId,
      employeeId: emp.id,
      employeeName: emp.name,
      date: emp.periodStart + ' -> ' + emp.periodEnd,
      oldValue: { status: 'open' },
      newValue: { status: 'locked', netPay: snapshot.netPay, totalRevenue: snapshot.totalRevenue },
      reason: 'Chốt kỳ lương',
      description: 'Chốt lương ' + emp.name + ' (' + utils.formatDateVN(emp.periodStart) + ' - ' + utils.formatDateVN(emp.periodEnd) + ')',
      mutate: function (st) {
        st.closedPeriods.push(snapshot);
      }
    });

    utils.showToast('Đã chốt lương và lưu snapshot cho ' + emp.name, 'success');
    renderAll();
  }

  async function handleMarkPaid(snapshotId) {
    const snap = (state.closedPeriods || []).find(function (p) { return p.id === snapshotId; });
    if (!snap) return;

    const conf = await askConfirm({
      title: 'Xác nhận đã thanh toán lương',
      message:
        'Đánh dấu Đã thanh toán kỳ lương ' +
        utils.formatDateVN(snap.startDate) +
        ' – ' +
        utils.formatDateVN(snap.endDate) +
        ' cho ' +
        snap.employeeName +
        ' (Thực lãnh: ' +
        utils.formatPLN(snap.netPay, true) +
        ')?',
      confirmLabel: '✅ Đã thanh toán',
      confirmClass: 'btn-success'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'PAY',
      entityType: 'period',
      entityId: snap.id,
      employeeId: snap.employeeId,
      employeeName: snap.employeeName,
      date: snap.startDate + ' -> ' + snap.endDate,
      oldValue: { status: 'locked' },
      newValue: { status: 'paid' },
      reason: 'Thanh toán lương',
      description: 'Đã thanh toán lương ' + snap.employeeName,
      mutate: function (st) {
        const target = st.closedPeriods.find(function (p) { return p.id === snapshotId; });
        target.status = 'paid';
        target.paidAt = new Date().toISOString();
      }
    });

    utils.showToast('Đã đánh dấu Đã thanh toán cho ' + snap.employeeName, 'success');
    renderAll();
  }

  async function handleUnlockSnapshot(snapshotId) {
    const snap = (state.closedPeriods || []).find(function (p) { return p.id === snapshotId; });
    if (!snap) return;

    const conf = await askConfirm({
      title: 'Mở khóa kỳ lương đã chốt',
      message:
        'Kỳ lương ' +
        utils.formatDateVN(snap.startDate) +
        ' – ' +
        utils.formatDateVN(snap.endDate) +
        ' của ' +
        snap.employeeName +
        ' đang ở trạng thái [' +
        exporter.statusLabelVN(snap.status) +
        ']. Mở khóa sẽ cho phép chỉnh sửa dữ liệu trong kỳ và tính lại khi chốt mới.',
      requireReason: true,
      reasonLabel: 'Lý do mở khóa (bắt buộc) *',
      confirmLabel: '🔓 Xác nhận mở khóa',
      confirmClass: 'btn-warning'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'UNLOCK',
      entityType: 'period',
      entityId: snap.id,
      employeeId: snap.employeeId,
      employeeName: snap.employeeName,
      date: snap.startDate + ' -> ' + snap.endDate,
      oldValue: { status: snap.status, netPay: snap.netPay },
      newValue: { status: 'open' },
      reason: conf.reason,
      description: 'Mở khóa kỳ lương ' + snap.employeeName,
      mutate: function (st) {
        st.closedPeriods = st.closedPeriods.filter(function (p) { return p.id !== snapshotId; });
      }
    });

    utils.showToast('Đã mở khóa kỳ lương của ' + snap.employeeName, 'warning');
    renderAll();
  }

  function handleEditEmployeePeriodModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    openModal({
      title: 'Đổi kỳ tính lương — ' + emp.name,
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label">Từ ngày</label>' +
        '  <input id="mod-p-start" class="input" type="date" value="' + utils.escapeHTML(emp.periodStart) + '" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Đến ngày</label>' +
        '  <input id="mod-p-end" class="input" type="date" value="' + utils.escapeHTML(emp.periodEnd) + '" />' +
        '</div>' +
        '<div id="mod-p-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu kỳ tính lương',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const s = bodyEl.querySelector('#mod-p-start').value;
            const e = bodyEl.querySelector('#mod-p-end').value;
            const err = bodyEl.querySelector('#mod-p-err');
            if (!utils.parseISODate(s) || !utils.parseISODate(e) || s > e) {
              err.textContent = 'Khoảng ngày không hợp lệ (Từ ngày phải ≤ Đến ngày).';
              err.classList.remove('hidden');
              return;
            }
            storage.commitMutation(state, {
              action: 'CONFIG',
              entityType: 'employeePeriod',
              entityId: emp.id,
              employeeId: emp.id,
              employeeName: emp.name,
              date: s + ' -> ' + e,
              oldValue: { periodStart: emp.periodStart, periodEnd: emp.periodEnd },
              newValue: { periodStart: s, periodEnd: e },
              reason: 'Cập nhật kỳ tính lương',
              description: 'Đổi kỳ tính lương ' + emp.name,
              mutate: function (st) {
                const t = st.employees.find(function (x) { return x.id === emp.id; });
                t.periodStart = s;
                t.periodEnd = e;
              }
            });
            if (uiState.payrollViewPeriod) delete uiState.payrollViewPeriod[emp.id];
            close();
            utils.showToast('Đã cập nhật kỳ tính lương cho ' + emp.name, 'success');
            renderAll();
          }
        }
      ]
    });
  }

  async function handleAdvanceNextPeriod(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const nextStart = utils.addDaysISO(emp.periodEnd, 1);
    const nextEnd = utils.addDaysISO(utils.addMonthsISO(nextStart, 1), -1);

    const conf = await askConfirm({
      title: 'Chuyển sang kỳ kế tiếp',
      message:
        'Chuyển kỳ hiện tại của ' +
        emp.name +
        ' sang kỳ kế tiếp: ' +
        utils.formatDateVN(nextStart) +
        ' – ' +
        utils.formatDateVN(nextEnd) +
        '? (Các kỳ cũ đã chốt vẫn được giữ nguyên trong Lịch sử).',
      confirmLabel: '➡️ Kỳ kế tiếp',
      confirmClass: 'btn-primary'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employeePeriod',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: emp.name,
      date: nextStart + ' -> ' + nextEnd,
      oldValue: { periodStart: emp.periodStart, periodEnd: emp.periodEnd },
      newValue: { periodStart: nextStart, periodEnd: nextEnd },
      reason: 'Chuyển sang kỳ kế tiếp',
      description: 'Mở kỳ kế tiếp cho ' + emp.name,
      mutate: function (st) {
        const t = st.employees.find(function (x) { return x.id === emp.id; });
        t.periodStart = nextStart;
        t.periodEnd = nextEnd;
      }
    });
    if (uiState.payrollViewPeriod) delete uiState.payrollViewPeriod[emp.id];
    utils.showToast('Đã chuyển sang kỳ kế tiếp cho ' + emp.name, 'success');
    renderAll();
  }

  function handleViewPastPeriodsModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;

    const options = buildEmployeePastPeriodOptions(emp);
    const currentOverride = uiState.payrollViewPeriod && uiState.payrollViewPeriod[emp.id];
    const defaultPeriod =
      currentOverride && currentOverride.startDate && currentOverride.endDate
        ? { startDate: currentOverride.startDate, endDate: currentOverride.endDate }
        : options.length > 0
        ? { startDate: options[0].startDate, endDate: options[0].endDate }
        : stepPeriodRange(emp.periodStart, emp.periodEnd, -1);

    let selStart = defaultPeriod.startDate;
    let selEnd = defaultPeriod.endDate;

    function buildSelectOptionsHTML(activeStart, activeEnd) {
      const curKey = activeStart + '|' + activeEnd;
      const inList = options.some(function (o) { return o.key === curKey; });
      const activeIsCurrent = activeStart === emp.periodStart && activeEnd === emp.periodEnd;
      return (
        (!inList && !activeIsCurrent
          ? '<option value="' + utils.escapeHTML(curKey) + '" selected>Kỳ đang chọn: ' + utils.formatDateVN(activeStart) + ' – ' + utils.formatDateVN(activeEnd) + '</option>'
          : '') +
        options
          .map(function (o) {
            const tag = o.snapshot
              ? o.snapshot.status === 'paid'
                ? ' [✅ Đã thanh toán · Snapshot]'
                : ' [🔒 Đã chốt · Snapshot]'
              : o.hasData
              ? ' • Có dữ liệu'
              : ' (Trống)';
            return (
              '<option value="' +
              utils.escapeHTML(o.key) +
              '"' +
              (curKey === o.key ? ' selected' : '') +
              '>' +
              utils.formatDateVN(o.startDate) +
              ' – ' +
              utils.formatDateVN(o.endDate) +
              tag +
              '</option>'
            );
          })
          .join('') +
        '<option value="' +
        utils.escapeHTML(emp.periodStart + '|' + emp.periodEnd) +
        '"' +
        (activeIsCurrent ? ' selected' : '') +
        '>Kỳ hiện tại: ' +
        utils.formatDateVN(emp.periodStart) +
        ' – ' +
        utils.formatDateVN(emp.periodEnd) +
        '</option>'
      );
    }

    function buildDetailHTML(startDate, endDate) {
      const s = getPeriodSummaryForRange(emp, startDate, endDate);
      const rbVal = s.reviewBonus || 0;
      const badCnt = s.badRatingCount || 0;
      const modeLabel = s.formulaMode === 'split' ? 'Ăn chia 50/50' : 'Lương cứng';
      const activeDays = (s.dailyBreakdown || []).filter(function (d) {
        return d.status !== 'nodata' || d.tip || d.rating || d.advanceTotal;
      });

      return (
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px">' +
        '  <div>' +
        '    <strong>' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + '</strong> ' +
        statusBadgeHTML(s.status) +
        (s.isSnapshot ? ' <span class="badge badge-neutral">Bản chốt cố định (Snapshot)</span>' : '') +
        '  </div>' +
        '  <div class="small text-muted">Làm: <strong>' + s.workingDays + '</strong> · Nghỉ: <strong>' + s.offDays + '</strong> · Chưa DL: <strong>' + s.noDataDays + '</strong></div>' +
        '</div>' +

        '<div class="past-period-kpis">' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Lương cứng (Mốc)</div><div class="past-period-kpi-value money">' + utils.formatPLN(s.baseSalary, true) + '</div><div class="small text-muted">Mốc: ' + utils.formatPLN(s.splitThreshold, true) + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tổng doanh thu</div><div class="past-period-kpi-value money">' + utils.formatPLN(s.totalRevenue, true) + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Lương theo DT</div><div class="past-period-kpi-value money text-primary">' + utils.formatPLN(s.revenueSalary, true) + '</div><div class="small text-muted">' + modeLabel + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tip (100%)</div><div class="past-period-kpi-value money text-success">+' + utils.formatPLN(s.totalTip || 0, true) + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Thưởng đánh giá</div><div class="past-period-kpi-value money ' + (rbVal > 0 ? 'text-success' : badCnt > 0 ? 'text-danger' : 'text-muted') + '">' + (rbVal > 0 ? '+' + utils.formatPLN(rbVal, true) : '0 PLN') + '</div>' + (badCnt > 0 ? '<div class="small text-danger">' + badCnt + ' ngày 1–3★</div>' : '') + '</div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tạm ứng</div><div class="past-period-kpi-value money text-warning">-' + utils.formatPLN(s.totalAdvance, true) + '</div></div>' +
        '  <div class="past-period-kpi is-highlight"><div class="past-period-kpi-label">Thực lãnh</div><div class="past-period-kpi-value money text-primary">' + utils.formatPLN(s.netPay, true) + '</div></div>' +
        '  <div class="past-period-kpi is-owner"><div class="past-period-kpi-label">Chủ còn lại</div><div class="past-period-kpi-value money" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</div></div>' +
        '</div>' +

        '<div class="fw-bold small mb-1">Chi tiết ngày có dữ liệu trong kỳ (' + activeDays.length + ' / ' + s.totalPeriodDays + ' ngày)</div>' +
        (activeDays.length === 0
          ? '<p class="small text-muted" style="margin:6px 0">Không có dữ liệu doanh thu, tip, đánh giá hoặc tạm ứng nào được ghi trong khoảng thời gian này.</p>'
          : '<div class="table-wrap" style="max-height:240px;overflow-y:auto"><table class="data-table">' +
            '<thead><tr>' +
            '<th>Ngày</th>' +
            '<th>Trạng thái</th>' +
            '<th class="text-center">Đánh giá</th>' +
            '<th class="text-right">Doanh thu</th>' +
            '<th class="text-right">Tip</th>' +
            '<th class="text-right">Tạm ứng</th>' +
            '<th>Ghi chú</th>' +
            '</tr></thead><tbody>' +
            activeDays
              .map(function (d) {
                const stBadge =
                  d.status === 'worked'
                    ? '<span class="badge badge-paid">Làm việc</span>'
                    : d.status === 'off'
                    ? '<span class="badge badge-open">Nghỉ</span>'
                    : '<span class="badge badge-neutral">Chưa DT</span>';
                const starBadge = d.rating
                  ? '<span class="badge ' + (d.rating <= 3 ? 'badge-star-bad' : 'badge-star-good') + '">⭐ ' + d.rating + '★</span>'
                  : '—';
                const noteTxt = [d.note || '', d.ratingNote ? 'Đánh giá: ' + d.ratingNote : ''].filter(Boolean).join(' · ');
                return (
                  '<tr>' +
                  '<td class="num">' + utils.formatDateVN(d.date) + '</td>' +
                  '<td>' + stBadge + '</td>' +
                  '<td class="text-center">' + starBadge + '</td>' +
                  '<td class="text-right money fw-600">' + (d.status === 'worked' ? utils.formatPLN(d.revenue) : '—') + '</td>' +
                  '<td class="text-right money text-success">' + (d.tip ? '+' + utils.formatPLN(d.tip) : '—') + '</td>' +
                  '<td class="text-right money text-warning">' + (d.advanceTotal ? '-' + utils.formatPLN(d.advanceTotal) : '—') + '</td>' +
                  '<td class="small">' + utils.escapeHTML(noteTxt) + '</td>' +
                  '</tr>'
                );
              })
              .join('') +
            '</tbody></table></div>')
      );
    }

    openModal({
      title: '🕰️ Kỳ trước đây — ' + emp.name,
      large: true,
      bodyHTML:
        '<div class="past-period-toolbar">' +
        '  <div class="form-group" style="flex:1;min-width:220px;margin:0">' +
        '    <label class="form-label">Chọn kỳ / chu kỳ trước đây (gồm Snapshot đã chốt)</label>' +
        '    <select id="past-period-select" class="select">' + buildSelectOptionsHTML(selStart, selEnd) + '</select>' +
        '  </div>' +
        '  <div class="btn-group">' +
        '    <button type="button" class="btn btn-xs btn-outline" id="btn-past-step-prev">◀ Kỳ trước</button>' +
        '    <button type="button" class="btn btn-xs btn-outline" id="btn-past-step-next">Kỳ sau ▶</button>' +
        '  </div>' +
        '  <div class="form-group" style="margin:0">' +
        '    <label class="form-label">Từ ngày</label>' +
        '    <input id="past-period-start" class="input" type="date" value="' + utils.escapeHTML(selStart) + '" style="width:140px" />' +
        '  </div>' +
        '  <div class="form-group" style="margin:0">' +
        '    <label class="form-label">Đến ngày</label>' +
        '    <input id="past-period-end" class="input" type="date" value="' + utils.escapeHTML(selEnd) + '" style="width:140px" />' +
        '  </div>' +
        '  <button type="button" class="btn btn-xs btn-primary" id="btn-past-apply-range">Xem</button>' +
        '</div>' +
        '<div id="past-period-err" class="small text-danger hidden mb-2"></div>' +
        '<div id="past-period-detail">' + buildDetailHTML(selStart, selEnd) + '</div>',
      onMount: function (bodyEl) {
        const selEl = bodyEl.querySelector('#past-period-select');
        const startEl = bodyEl.querySelector('#past-period-start');
        const endEl = bodyEl.querySelector('#past-period-end');
        const errEl = bodyEl.querySelector('#past-period-err');
        const detailEl = bodyEl.querySelector('#past-period-detail');

        function updateView(sDate, eDate) {
          if (!utils.parseISODate(sDate) || !utils.parseISODate(eDate) || sDate > eDate) {
            errEl.textContent = 'Khoảng ngày không hợp lệ (Từ ngày phải ≤ Đến ngày).';
            errEl.classList.remove('hidden');
            return;
          }
          errEl.classList.add('hidden');
          selStart = sDate;
          selEnd = eDate;
          startEl.value = sDate;
          endEl.value = eDate;
          selEl.innerHTML = buildSelectOptionsHTML(sDate, eDate);
          detailEl.innerHTML = buildDetailHTML(sDate, eDate);
        }

        selEl.addEventListener('change', function () {
          const parts = selEl.value.split('|');
          if (parts.length === 2) updateView(parts[0], parts[1]);
        });
        bodyEl.querySelector('#btn-past-step-prev').addEventListener('click', function () {
          const prev = stepPeriodRange(selStart, selEnd, -1);
          updateView(prev.startDate, prev.endDate);
        });
        bodyEl.querySelector('#btn-past-step-next').addEventListener('click', function () {
          const next = stepPeriodRange(selStart, selEnd, 1);
          updateView(next.startDate, next.endDate);
        });
        bodyEl.querySelector('#btn-past-apply-range').addEventListener('click', function () {
          updateView(startEl.value, endEl.value);
        });
      },
      buttons: [
        { label: 'Đóng', className: 'btn-outline' },
        {
          label: '👁️ Hiển thị trên Bảng lương',
          className: 'btn-primary',
          onClick: function (close) {
            uiState.payrollViewPeriod = uiState.payrollViewPeriod || {};
            if (selStart === emp.periodStart && selEnd === emp.periodEnd) {
              delete uiState.payrollViewPeriod[emp.id];
            } else {
              uiState.payrollViewPeriod[emp.id] = { startDate: selStart, endDate: selEnd };
            }
            close();
            renderPayroll();
          }
        },
        {
          label: '🧾 Mở Phiếu lương kỳ này',
          className: 'btn-indigo',
          onClick: function (close) {
            const snap = calc.findClosedPeriodExact(emp.id, selStart, selEnd, state.closedPeriods);
            if (snap) {
              uiState.payslipSnapshotId = snap.id;
              uiState.payslipCustomPeriod = null;
            } else if (selStart === emp.periodStart && selEnd === emp.periodEnd) {
              uiState.payslipSnapshotId = 'active';
              uiState.payslipEmployeeFilter = emp.id;
              uiState.payslipCustomPeriod = null;
            } else {
              uiState.payslipSnapshotId = 'active';
              uiState.payslipEmployeeFilter = emp.id;
              uiState.payslipCustomPeriod = { employeeId: emp.id, startDate: selStart, endDate: selEnd };
            }
            close();
            switchTab('payslips');
          }
        }
      ]
    });
  }

  /* =========================================================
     GEMINI AI SCAN & PREVIEW WORKFLOW (CIRCLED REV vs BOXED TIP)
     ========================================================= */
  function openApiKeyModal() {
    const cfg = storage.loadAIConfig();
    openModal({
      title: '🔑 Cài đặt Gemini API Key (gemini-2.5-flash)',
      bodyHTML:
        '<p class="small text-muted" style="margin:0">API Key được lưu cục bộ trên trình duyệt của bạn (LocalStorage) và chỉ gửi trực tiếp tới Google Gemini API khi bạn quét ảnh sổ.</p>' +
        '<div class="form-group">' +
        '  <label class="form-label">Gemini API Key</label>' +
        '  <input id="modal-api-key" class="input" type="password" placeholder="AIza..." value="' + utils.escapeHTML(cfg.apiKey) + '" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Model</label>' +
        '  <select id="modal-ai-model" class="select">' +
        '    <option value="gemini-2.5-flash"' + (cfg.model === 'gemini-2.5-flash' ? ' selected' : '') + '>gemini-2.5-flash (Mặc định)</option>' +
        '    <option value="gemini-2.5-flash-lite"' + (cfg.model === 'gemini-2.5-flash-lite' ? ' selected' : '') + '>gemini-2.5-flash-lite</option>' +
        '    <option value="gemini-3.5-flash-lite"' + (cfg.model === 'gemini-3.5-flash-lite' ? ' selected' : '') + '>gemini-3.5-flash-lite</option>' +
        '  </select>' +
        '</div>' +
        '<div id="modal-api-status" class="small"></div>',
      buttons: [
        { label: 'Đóng', className: 'btn-outline' },
        {
          label: '🔌 Kiểm tra Key',
          className: 'btn-outline',
          onClick: async function (_close, bodyEl) {
            const key = bodyEl.querySelector('#modal-api-key').value.trim();
            const model = bodyEl.querySelector('#modal-ai-model').value;
            const stEl = bodyEl.querySelector('#modal-api-status');
            stEl.textContent = '⏳ Đang kiểm tra kết nối Gemini...';
            stEl.className = 'small text-muted';
            try {
              await ai.testGeminiApiKey(key, model);
              stEl.textContent = '✅ Kết nối Gemini API thành công!';
              stEl.className = 'small text-success fw-bold';
            } catch (e) {
              stEl.textContent = '❌ ' + e.message;
              stEl.className = 'small text-danger fw-bold';
            }
          }
        },
        {
          label: '💾 Lưu API Key',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const key = bodyEl.querySelector('#modal-api-key').value.trim();
            const model = bodyEl.querySelector('#modal-ai-model').value;
            storage.saveAIConfig({ apiKey: key, model: model });
            close();
            utils.showToast('Đã lưu cài đặt Gemini API Key.', 'success');
            renderSystemChrome();
            if (uiState.activeTab === 'daily') renderDaily();
            if (uiState.activeTab === 'settings') renderSettings();
          }
        }
      ]
    });
  }

  async function handleAIScanFile(file) {
    if (!file) return;
    const cfg = storage.loadAIConfig();
    if (!cfg.apiKey) {
      utils.showToast('Chưa có Gemini API Key. Hãy cài đặt API Key trước.', 'warning');
      openApiKeyModal();
      return;
    }

    openModal({
      title: '🤖 Đang đọc ảnh sổ bằng Gemini...',
      bodyHTML:
        '<p style="margin:0">Đang nén ảnh và gửi tới <strong>' +
        utils.escapeHTML(cfg.model) +
        '</strong> để đọc chi tiết dòng khách, cột tiền mặt (tm), cột thẻ, số khoanh tròn &amp; ô vuông tiền Tip...</p>',
      buttons: []
    });

    try {
      const scanResult = await ai.scanLedgerImage(file, state.employees, uiState.dailyDate, cfg);
      openAIPreviewModal(scanResult);
    } catch (e) {
      closeModal();
      utils.showToast('Lỗi quét ảnh AI: ' + e.message, 'error', 6000);
    }
  }

  function openAIPreviewModal(scanResult) {
    const activeEmps = getActiveEmployees();
    const draftRows = (scanResult.items || []).map(function (it) {
      const circledVal =
        it.circledRevenue !== undefined && it.circledRevenue !== null
          ? Math.max(0, Math.trunc(Number(it.circledRevenue) || 0))
          : null;
      const calcVal =
        it.calculatedRevenue !== undefined && it.calculatedRevenue !== null
          ? Math.max(0, Math.trunc(Number(it.calculatedRevenue) || 0))
          : null;
      const isOff = Boolean(it.isOffDay);
      let source = it.revenueSource || (circledVal !== null ? 'circled' : calcVal !== null ? 'calculated' : 'circled');
      if (isOff) source = 'off';
      let rev = null;
      if (!isOff) {
        if (source === 'calculated' && calcVal !== null) rev = calcVal;
        else if (source === 'circled' && circledVal !== null) rev = circledVal;
        else if (it.revenue !== null && it.revenue !== undefined) rev = Math.max(0, Math.trunc(Number(it.revenue) || 0));
        else rev = 0;
      }
      return {
        checked: it.checked !== false,
        employeeId: it.employeeId || '',
        rawNameInImage: it.rawNameInImage || '',
        isOffDay: isOff,
        circledRevenue: circledVal,
        circledBreakdown: it.circledBreakdown || '',
        calculatedRevenue: calcVal,
        calculatedBreakdown: it.calculatedBreakdown || '',
        revenueSource: source,
        revenue: rev,
        tip: Math.max(0, Math.trunc(Number(it.tip) || 0)),
        tipBreakdown: it.tipBreakdown || '',
        advance: Math.max(0, Math.trunc(Number(it.advance) || 0)),
        note: it.note || ''
      };
    });

    function getSourceLabel(row) {
      if (row.isOffDay) return '🏖️ Ngày nghỉ';
      if (row.revenueSource === 'circled') return 'Đang chọn: ⭕ Ô khoanh tròn';
      if (row.revenueSource === 'calculated') return 'Đang chọn: ➕ Tự cộng (không khoanh)';
      return 'Đang chọn: ✏️ Tự nhập tay';
    }

    function buildComparisonBadgeHTML(row) {
      if (row.isOffDay) {
        return '<span class="ai-cmp-badge is-neutral">🏖️ Ngày nghỉ</span>';
      }
      const cmp = ai.getRevenueComparison(row.circledRevenue, row.calculatedRevenue);
      if (cmp.status === 'match') {
        return (
          '<span class="ai-cmp-badge is-match">✓ Khớp (' +
          utils.formatPLN(row.circledRevenue, true) +
          ')</span>'
        );
      }
      if (cmp.status === 'mismatch') {
        const signText = utils.formatSignedPLN(cmp.diff, true);
        return (
          '<span class="ai-cmp-badge is-mismatch">⚠️ Lệch ' +
          signText +
          ' (Tự cộng ' +
          (cmp.diff > 0 ? '&gt;' : '&lt;') +
          ' Khoanh tròn)</span>'
        );
      }
      if (cmp.status === 'circled_only') {
        return '<span class="ai-cmp-badge is-info">ℹ️ Chỉ có ô khoanh tròn</span>';
      }
      if (cmp.status === 'calculated_only') {
        return '<span class="ai-cmp-badge is-warn">ℹ️ Chưa thấy ô khoanh tròn</span>';
      }
      return '<span class="ai-cmp-badge is-warn">⚠️ Chưa đọc được số doanh thu</span>';
    }

    function buildSummaryPillsHTML() {
      let matchCount = 0;
      let mismatchCount = 0;
      let partialCount = 0;
      let workingCount = 0;
      draftRows.forEach(function (r) {
        if (r.isOffDay) return;
        workingCount++;
        const cmp = ai.getRevenueComparison(r.circledRevenue, r.calculatedRevenue);
        if (cmp.status === 'match') matchCount++;
        else if (cmp.status === 'mismatch') mismatchCount++;
        else partialCount++;
      });
      const pills = [
        '<span class="badge badge-neutral">' + draftRows.length + ' nhân viên</span>'
      ];
      if (matchCount > 0) {
        pills.push('<span class="badge badge-paid">✓ ' + matchCount + ' khớp</span>');
      }
      if (mismatchCount > 0) {
        pills.push('<span class="badge badge-danger">⚠️ ' + mismatchCount + ' lệch cần kiểm tra</span>');
      }
      if (partialCount > 0 && workingCount > 0) {
        pills.push('<span class="badge badge-open">ℹ️ ' + partialCount + ' chỉ có 1 nguồn</span>');
      }
      return pills.join(' ');
    }

    function buildEmpWarningsHTML(empId, targetDate) {
      if (!empId) return '';
      const existingRev = state.dailyEntries.find(function (e) {
        return (
          e.employeeId === empId &&
          e.date === targetDate &&
          !e.isOffDay &&
          ((e.revenue !== null && e.revenue !== undefined) || (e.tip || 0) > 0)
        );
      });
      const locked = calc.getLockedPeriodForDate(empId, targetDate, state.closedPeriods);
      let html = '';
      if (existingRev) {
        html +=
          '<div class="small text-warning fw-bold">⚠️ Trùng ngày (đã có DT: ' +
          utils.formatPLN(existingRev.revenue || 0) +
          ', Tip: ' +
          utils.formatPLN(existingRev.tip || 0) +
          ')</div>';
      }
      if (locked) {
        html += '<div class="small text-danger fw-bold">🔒 Kỳ đang chốt</div>';
      }
      return html;
    }

    function buildRowsHTML(targetDate) {
      if (!draftRows.length) {
        return '<tr><td colspan="8" class="text-center text-muted">AI không nhận diện được dòng nhân viên nào. Bạn có thể tự nhập trực tiếp ngoài màn hình Ghi sổ.</td></tr>';
      }
      return draftRows
        .map(function (it, idx) {
          const hasCircled = it.circledRevenue !== null;
          const hasCalculated = it.calculatedRevenue !== null;
          const isCircledSelected = !it.isOffDay && it.revenueSource === 'circled';
          const isCalcSelected = !it.isOffDay && it.revenueSource === 'calculated';
          const cmp = it.isOffDay
            ? { status: 'off', diff: null }
            : ai.getRevenueComparison(it.circledRevenue, it.calculatedRevenue);
          const rowClass = cmp.status === 'mismatch' ? ' class="ai-row-mismatch"' : '';

          return (
            '<tr data-ai-row="' + idx + '"' + rowClass + '>' +
            '  <td class="text-center"><input type="checkbox" class="ai-chk"' + (it.checked ? ' checked' : '') + ' /></td>' +
            '  <td class="ai-col-emp">' +
            '    <div class="small text-muted">Trong ảnh: <strong>' + utils.escapeHTML(it.rawNameInImage || '—') + '</strong></div>' +
            '    <select class="select ai-emp">' +
            '      <option value="">-- Chọn nhân viên --</option>' +
            activeEmps
              .map(function (e) {
                return (
                  '<option value="' +
                  utils.escapeHTML(e.id) +
                  '"' +
                  (it.employeeId === e.id ? ' selected' : '') +
                  '>' +
                  utils.escapeHTML(e.name) +
                  '</option>'
                );
              })
              .join('') +
            '    </select>' +
            '    <div class="ai-emp-warnings">' + buildEmpWarningsHTML(it.employeeId, targetDate) + '</div>' +
            '  </td>' +
            '  <td class="text-center"><input type="checkbox" class="ai-off"' + (it.isOffDay ? ' checked' : '') + ' /></td>' +
            '  <td class="ai-col-compare">' +
            '    <div class="ai-choice-group' + (it.isOffDay ? ' is-disabled' : '') + '">' +
            '      <label class="ai-choice-option' + (isCircledSelected ? ' is-active' : '') + (!hasCircled ? ' is-empty' : '') + '">' +
            '        <input type="radio" class="ai-src-radio" name="ai-src-' + idx + '" value="circled"' +
            (isCircledSelected ? ' checked' : '') +
            (it.isOffDay || !hasCircled ? ' disabled' : '') +
            ' />' +
            '        <span class="ai-choice-body">' +
            '          <span class="ai-choice-head">' +
            '            <span class="ai-choice-title">⭕ Ô khoanh tròn</span>' +
            '            <strong class="ai-choice-val">' +
            (hasCircled ? utils.formatPLN(it.circledRevenue, true) : 'Không thấy') +
            '</strong>' +
            '          </span>' +
            (it.circledBreakdown
              ? '<span class="ai-choice-sub">' + utils.escapeHTML(it.circledBreakdown) + '</span>'
              : '') +
            '        </span>' +
            '      </label>' +
            '      <label class="ai-choice-option' + (isCalcSelected ? ' is-active' : '') + (!hasCalculated ? ' is-empty' : '') + '">' +
            '        <input type="radio" class="ai-src-radio" name="ai-src-' + idx + '" value="calculated"' +
            (isCalcSelected ? ' checked' : '') +
            (it.isOffDay || !hasCalculated ? ' disabled' : '') +
            ' />' +
            '        <span class="ai-choice-body">' +
            '          <span class="ai-choice-head">' +
            '            <span class="ai-choice-title">➕ Tự cộng (không khoanh)</span>' +
            '            <strong class="ai-choice-val">' +
            (hasCalculated ? utils.formatPLN(it.calculatedRevenue, true) : 'Không có dòng lẻ') +
            '</strong>' +
            '          </span>' +
            (it.calculatedBreakdown
              ? '<span class="ai-choice-sub">' + utils.escapeHTML(it.calculatedBreakdown) + '</span>'
              : '') +
            '        </span>' +
            '      </label>' +
            '      <div class="ai-cmp-wrap">' + buildComparisonBadgeHTML(it) + '</div>' +
            '    </div>' +
            '  </td>' +
            '  <td class="ai-col-rev">' +
            '    <input class="input input-money ai-rev" type="text" value="' +
            (it.isOffDay ? '' : utils.formatPLN(it.revenue || 0)) +
            '"' +
            (it.isOffDay ? ' disabled placeholder="Ngày nghỉ"' : '') +
            ' />' +
            '    <div class="ai-rev-source-tag">' + getSourceLabel(it) + '</div>' +
            '  </td>' +
            '  <td class="ai-col-tip">' +
            '    <input class="input input-money ai-tip" type="text" value="' + utils.formatPLN(it.tip || 0) + '" />' +
            (it.tipBreakdown
              ? '<div class="small text-muted mt-1">' + utils.escapeHTML(it.tipBreakdown) + '</div>'
              : '') +
            '  </td>' +
            '  <td class="ai-col-adv"><input class="input input-money ai-adv" type="text" value="' + utils.formatPLN(it.advance || 0) + '" /></td>' +
            '  <td class="ai-col-note"><input class="input ai-note" type="text" value="' + utils.escapeHTML(it.note || '') + '" placeholder="Ghi chú..." /></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    function updateQuickModeButtons(bodyEl) {
      const btnCircled = bodyEl.querySelector('#ai-apply-all-circled');
      const btnCalc = bodyEl.querySelector('#ai-apply-all-calculated');
      const summaryEl = bodyEl.querySelector('#ai-compare-summary');
      if (summaryEl) summaryEl.innerHTML = buildSummaryPillsHTML();

      const workingRows = draftRows.filter(function (r) { return !r.isOffDay; });
      const circledCapable = workingRows.filter(function (r) { return r.circledRevenue !== null; });
      const calcCapable = workingRows.filter(function (r) { return r.calculatedRevenue !== null; });

      const allCircled =
        circledCapable.length > 0 &&
        circledCapable.every(function (r) { return r.revenueSource === 'circled'; });
      const allCalc =
        calcCapable.length > 0 &&
        calcCapable.every(function (r) { return r.revenueSource === 'calculated'; });

      if (btnCircled) {
        btnCircled.classList.toggle('btn-primary', allCircled);
        btnCircled.classList.toggle('btn-outline', !allCircled);
        btnCircled.disabled = circledCapable.length === 0;
      }
      if (btnCalc) {
        btnCalc.classList.toggle('btn-primary', allCalc);
        btnCalc.classList.toggle('btn-outline', !allCalc);
        btnCalc.disabled = calcCapable.length === 0;
      }
    }

    function refreshRowUI(tr, row, bodyEl) {
      const hasCircled = row.circledRevenue !== null;
      const hasCalculated = row.calculatedRevenue !== null;
      const revInput = tr.querySelector('.ai-rev');
      const tagEl = tr.querySelector('.ai-rev-source-tag');
      const choiceGroup = tr.querySelector('.ai-choice-group');
      const cmpWrap = tr.querySelector('.ai-cmp-wrap');
      const radios = tr.querySelectorAll('.ai-src-radio');

      if (choiceGroup) choiceGroup.classList.toggle('is-disabled', row.isOffDay);
      if (cmpWrap) cmpWrap.innerHTML = buildComparisonBadgeHTML(row);
      const cmp = row.isOffDay
        ? { status: 'off' }
        : ai.getRevenueComparison(row.circledRevenue, row.calculatedRevenue);
      tr.classList.toggle('ai-row-mismatch', cmp.status === 'mismatch');

      radios.forEach(function (radio) {
        const val = radio.value;
        const available = val === 'circled' ? hasCircled : hasCalculated;
        const active = !row.isOffDay && row.revenueSource === val;
        radio.checked = active;
        radio.disabled = row.isOffDay || !available;
        const label = radio.closest('.ai-choice-option');
        if (label) label.classList.toggle('is-active', active);
      });

      if (revInput) {
        revInput.disabled = row.isOffDay;
        revInput.placeholder = row.isOffDay ? 'Ngày nghỉ' : '';
        if (row.isOffDay) {
          revInput.value = '';
        } else if (document.activeElement !== revInput) {
          revInput.value = utils.formatPLN(row.revenue || 0);
        }
      }
      if (tagEl) tagEl.textContent = getSourceLabel(row);
      updateQuickModeButtons(bodyEl);
    }

    function bindTableEvents(bodyEl) {
      const tbody = bodyEl.querySelector('#ai-preview-tbody');
      const dateInp = bodyEl.querySelector('#ai-preview-date');
      if (!tbody) return;
      tbody.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);

      tbody.querySelectorAll('tr[data-ai-row]').forEach(function (tr) {
        const idx = parseInt(tr.getAttribute('data-ai-row'), 10);
        const row = draftRows[idx];
        if (!row) return;

        const chkEl = tr.querySelector('.ai-chk');
        const empEl = tr.querySelector('.ai-emp');
        const offEl = tr.querySelector('.ai-off');
        const revEl = tr.querySelector('.ai-rev');
        const tipEl = tr.querySelector('.ai-tip');
        const advEl = tr.querySelector('.ai-adv');
        const noteEl = tr.querySelector('.ai-note');

        if (chkEl) {
          chkEl.addEventListener('change', function () {
            row.checked = chkEl.checked;
          });
        }

        if (empEl) {
          empEl.addEventListener('change', function () {
            row.employeeId = empEl.value;
            const warnEl = tr.querySelector('.ai-emp-warnings');
            const targetDate = dateInp ? dateInp.value : scanResult.detectedDate;
            if (warnEl) warnEl.innerHTML = buildEmpWarningsHTML(row.employeeId, targetDate);
          });
        }

        if (offEl) {
          offEl.addEventListener('change', function () {
            row.isOffDay = offEl.checked;
            if (row.isOffDay) {
              row.revenueSource = 'off';
              row.revenue = null;
            } else {
              if (row.circledRevenue !== null) {
                row.revenueSource = 'circled';
                row.revenue = row.circledRevenue;
              } else if (row.calculatedRevenue !== null) {
                row.revenueSource = 'calculated';
                row.revenue = row.calculatedRevenue;
              } else {
                row.revenueSource = 'circled';
                row.revenue = 0;
              }
            }
            refreshRowUI(tr, row, bodyEl);
          });
        }

        tr.querySelectorAll('.ai-src-radio').forEach(function (radio) {
          radio.addEventListener('change', function () {
            if (!radio.checked || row.isOffDay) return;
            if (radio.value === 'circled' && row.circledRevenue !== null) {
              row.revenueSource = 'circled';
              row.revenue = row.circledRevenue;
            } else if (radio.value === 'calculated' && row.calculatedRevenue !== null) {
              row.revenueSource = 'calculated';
              row.revenue = row.calculatedRevenue;
            }
            refreshRowUI(tr, row, bodyEl);
          });
        });

        if (revEl) {
          revEl.addEventListener('input', function () {
            if (row.isOffDay) return;
            const parsed = utils.parsePLN(revEl.value, false);
            row.revenue = isNaN(parsed) ? 0 : parsed;
            if (row.revenueSource === 'circled' && row.circledRevenue === row.revenue) {
              // keep circled
            } else if (row.revenueSource === 'calculated' && row.calculatedRevenue === row.revenue) {
              // keep calculated
            } else {
              row.revenueSource = 'custom';
            }
            refreshRowUI(tr, row, bodyEl);
          });
        }

        if (tipEl) {
          tipEl.addEventListener('input', function () {
            const parsed = utils.parsePLN(tipEl.value || '0', false);
            row.tip = isNaN(parsed) ? 0 : parsed;
          });
        }

        if (advEl) {
          advEl.addEventListener('input', function () {
            const parsed = utils.parsePLN(advEl.value || '0', false);
            row.advance = isNaN(parsed) ? 0 : parsed;
          });
        }

        if (noteEl) {
          noteEl.addEventListener('input', function () {
            row.note = noteEl.value;
          });
        }
      });

      updateQuickModeButtons(bodyEl);
    }

    openModal({
      title: '📋 Bảng xem trước kết quả quét ảnh sổ (Đối chiếu & Chọn nguồn trước khi lưu)',
      xlarge: true,
      bodyHTML:
        '<div class="grid grid-2">' +
        '  <div>' +
        '    <img src="' + scanResult.previewUrl + '" alt="Ảnh sổ đã quét" class="ai-thumb ai-thumb-zoomable" title="Bấm để phóng to / thu nhỏ ảnh sổ" />' +
        '    <div class="small text-muted mt-1">' +
        (scanResult.summaryNote
          ? utils.escapeHTML(scanResult.summaryNote)
          : 'Bấm vào ảnh để phóng to đối chiếu trực tiếp.') +
        '</div>' +
        '  </div>' +
        '  <div>' +
        '    <div class="form-group mb-2">' +
        '      <label class="form-label">Ngày áp dụng khi lưu *</label>' +
        '      <input id="ai-preview-date" class="input" type="date" value="' + utils.escapeHTML(scanResult.detectedDate) + '" />' +
        '    </div>' +
        '    <div class="banner banner-info" style="border-radius:8px">' +
        '      <span><strong>2 lựa chọn doanh thu:</strong> Chọn <strong>⭕ Ô khoanh tròn</strong> (tổng nhân viên tự cộng) hoặc <strong>➕ Tự cộng (không khoanh)</strong> (tổng khách lẻ / TM + Thẻ để đối chiếu). <strong>Ô vuông</strong> → Tiền Tip (cộng thẳng 100%, không chia đôi).</span>' +
        '    </div>' +
        '  </div>' +
        '</div>' +
        (draftRows.length
          ? '<div class="ai-mode-bar">' +
            '  <div class="ai-mode-summary" id="ai-compare-summary">' + buildSummaryPillsHTML() + '</div>' +
            '  <div class="ai-mode-actions">' +
            '    <span class="small text-muted fw-bold">Áp dụng nhanh:</span>' +
            '    <button type="button" class="btn btn-sm btn-outline" id="ai-apply-all-circled">⭕ Chỉ lấy ô khoanh tròn</button>' +
            '    <button type="button" class="btn btn-sm btn-outline" id="ai-apply-all-calculated">➕ Tự cộng (không khoanh tròn)</button>' +
            '  </div>' +
            '</div>'
          : '') +
        '<div class="table-wrap">' +
        '  <table class="data-table ai-preview-table">' +
        '    <thead><tr>' +
        '      <th>Lưu</th>' +
        '      <th>Nhân viên đối chiếu</th>' +
        '      <th>Nghỉ</th>' +
        '      <th>Chọn nguồn Doanh thu &amp; Đối chiếu</th>' +
        '      <th>Doanh thu lưu (PLN)</th>' +
        '      <th>Tip (Ô vuông · 100%)</th>' +
        '      <th>Tạm ứng</th>' +
        '      <th>Ghi chú</th>' +
        '    </tr></thead>' +
        '    <tbody id="ai-preview-tbody">' +
        buildRowsHTML(scanResult.detectedDate) +
        '    </tbody>' +
        '  </table>' +
        '</div>',
      buttons: [
        { label: 'Hủy bỏ', className: 'btn-outline' },
        {
          label: '✅ Xác nhận & Lưu',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const targetDate = bodyEl.querySelector('#ai-preview-date').value;
            if (!utils.parseISODate(targetDate)) {
              utils.showToast('Ngày áp dụng không hợp lệ.', 'warning');
              return;
            }
            const rows = Array.from(bodyEl.querySelectorAll('#ai-preview-tbody tr[data-ai-row]'));
            const selected = [];
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              if (!r.querySelector('.ai-chk').checked) continue;
              const empId = r.querySelector('.ai-emp').value;
              if (!empId) {
                utils.showToast('Có dòng đã chọn nhưng chưa khớp nhân viên. Hãy chọn tên nhân viên hoặc bỏ tick.', 'warning');
                return;
              }
              const isOff = r.querySelector('.ai-off').checked;
              const revVal = isOff ? null : utils.parsePLN(r.querySelector('.ai-rev').value, false);
              if (!isOff && isNaN(revVal)) {
                utils.showToast('Doanh thu không hợp lệ ở dòng nhân viên ' + getEmployee(empId).name, 'warning');
                return;
              }
              const tipVal = utils.parsePLN(r.querySelector('.ai-tip').value || '0', false);
              const advVal = utils.parsePLN(r.querySelector('.ai-adv').value || '0', false);
              selected.push({
                employeeId: empId,
                isOffDay: isOff,
                revenue: revVal,
                tip: isNaN(tipVal) ? 0 : tipVal,
                advance: isNaN(advVal) ? 0 : advVal,
                note: r.querySelector('.ai-note').value.trim()
              });
            }

            if (!selected.length) {
              utils.showToast('Chưa chọn dòng nào để lưu.', 'warning');
              return;
            }

            close();
            await commitAIImportedRows(targetDate, selected);
          }
        }
      ],
      onMount: function (bodyEl) {
        bindTableEvents(bodyEl);

        const thumbEl = bodyEl.querySelector('.ai-thumb-zoomable');
        if (thumbEl) {
          thumbEl.addEventListener('click', function () {
            thumbEl.classList.toggle('is-zoomed');
          });
        }

        const dateInp = bodyEl.querySelector('#ai-preview-date');
        const tbody = bodyEl.querySelector('#ai-preview-tbody');
        if (dateInp && tbody) {
          dateInp.addEventListener('change', function () {
            if (utils.parseISODate(dateInp.value)) {
              tbody.innerHTML = buildRowsHTML(dateInp.value);
              bindTableEvents(bodyEl);
            }
          });
        }

        const btnAllCircled = bodyEl.querySelector('#ai-apply-all-circled');
        if (btnAllCircled) {
          btnAllCircled.addEventListener('click', function () {
            let applied = 0;
            let skipped = 0;
            const trs = bodyEl.querySelectorAll('#ai-preview-tbody tr[data-ai-row]');
            trs.forEach(function (tr) {
              const idx = parseInt(tr.getAttribute('data-ai-row'), 10);
              const row = draftRows[idx];
              if (!row || row.isOffDay) return;
              if (row.circledRevenue !== null) {
                row.revenueSource = 'circled';
                row.revenue = row.circledRevenue;
                applied++;
                refreshRowUI(tr, row, bodyEl);
              } else {
                skipped++;
              }
            });
            if (applied > 0) {
              utils.showToast(
                'Đã chọn Ô khoanh tròn cho ' +
                  applied +
                  ' nhân viên' +
                  (skipped > 0 ? ' (' + skipped + ' nhân viên không có ô khoanh tròn được giữ nguyên).' : '.'),
                'info'
              );
            }
          });
        }

        const btnAllCalc = bodyEl.querySelector('#ai-apply-all-calculated');
        if (btnAllCalc) {
          btnAllCalc.addEventListener('click', function () {
            let applied = 0;
            let skipped = 0;
            const trs = bodyEl.querySelectorAll('#ai-preview-tbody tr[data-ai-row]');
            trs.forEach(function (tr) {
              const idx = parseInt(tr.getAttribute('data-ai-row'), 10);
              const row = draftRows[idx];
              if (!row || row.isOffDay) return;
              if (row.calculatedRevenue !== null) {
                row.revenueSource = 'calculated';
                row.revenue = row.calculatedRevenue;
                applied++;
                refreshRowUI(tr, row, bodyEl);
              } else {
                skipped++;
              }
            });
            if (applied > 0) {
              utils.showToast(
                'Đã chọn Tự cộng (không khoanh tròn) cho ' +
                  applied +
                  ' nhân viên' +
                  (skipped > 0 ? ' (' + skipped + ' nhân viên không có dòng thành phần được giữ nguyên).' : '.'),
                'info'
              );
            }
          });
        }
      }
    });
  }

  async function commitAIImportedRows(targetDate, rows) {
    let savedCount = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const emp = getEmployee(row.employeeId);
      const unlocked = await ensureDateUnlocked(row.employeeId, targetDate);
      if (!unlocked) continue;

      const existing = state.dailyEntries.find(function (e) {
        return e.employeeId === row.employeeId && e.date === targetDate;
      });

      let dupMode = null;
      let dupReason = 'Nhập từ quét ảnh sổ AI';

      if (
        existing &&
        !row.isOffDay &&
        !existing.isOffDay &&
        ((existing.revenue !== null && existing.revenue !== undefined) || (existing.tip || 0) > 0)
      ) {
        const res = await askDuplicateDateResolution(
          emp,
          targetDate,
          existing.revenue || 0,
          row.revenue || 0,
          existing.tip || 0,
          row.tip || 0
        );
        if (!res) continue;
        dupMode = res.mode;
        dupReason = res.reason;
      }

      storage.commitMutation(state, {
        action: existing ? 'EDIT' : 'ADD',
        entityType: 'aiScanImport',
        entityId: existing ? existing.id : utils.genId('rev'),
        employeeId: emp.id,
        employeeName: emp.name,
        date: targetDate,
        oldValue: existing || null,
        newValue: row,
        reason: dupReason,
        description: 'Nhập từ quét ảnh AI cho ' + emp.name + ' ngày ' + utils.formatDateVN(targetDate),
        mutate: function (st) {
          if (row.isOffDay) {
            if (existing) {
              const t = st.dailyEntries.find(function (x) { return x.id === existing.id; });
              t.isOffDay = true;
              t.revenue = null;
              t.tip = 0;
              t.note = row.note || t.note;
            } else {
              st.dailyEntries.push({
                id: utils.genId('off'),
                employeeId: emp.id,
                date: targetDate,
                revenue: null,
                tip: 0,
                isOffDay: true,
                note: row.note
              });
            }
          } else {
            if (existing) {
              const t = st.dailyEntries.find(function (x) { return x.id === existing.id; });
              t.isOffDay = false;
              t.revenue = dupMode === 'add' ? (t.revenue || 0) + (row.revenue || 0) : row.revenue;
              t.tip = dupMode === 'add' ? (t.tip || 0) + (row.tip || 0) : row.tip || 0;
              if (row.note) t.note = row.note;
            } else {
              st.dailyEntries.push({
                id: utils.genId('rev'),
                employeeId: emp.id,
                date: targetDate,
                revenue: row.revenue,
                tip: row.tip || 0,
                isOffDay: false,
                note: row.note
              });
            }
          }

          if (row.advance > 0) {
            st.advances.push({
              id: utils.genId('adv'),
              employeeId: emp.id,
              date: targetDate,
              amount: row.advance,
              reason: 'Tạm ứng (từ ảnh sổ)',
              note: 'Quét ảnh sổ AI'
            });
          }
        }
      });
      savedCount++;
    }

    uiState.dailyDate = targetDate;
    if (savedCount > 0) {
      utils.showToast('Đã lưu ' + savedCount + ' dòng từ ảnh sổ vào ngày ' + utils.formatDateVN(targetDate), 'success');
    }
    renderAll();
  }

  /* =========================================================
     SETTINGS: FLEXIBLE EMPLOYEES, JSON RESTORE, RESET, UNDO
     ========================================================= */
  function handleSaveEmployees() {
    const rows = Array.from(document.querySelectorAll('[data-emp-setting-row]'));
    const updated = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const id = r.getAttribute('data-emp-setting-row');
      const prevEmp = getEmployee(id) || {};
      const name = r.querySelector('[data-field="name"]').value.trim();
      const baseSalary = utils.parsePLN(r.querySelector('[data-field="baseSalary"]').value, false);
      const periodStart = r.querySelector('[data-field="periodStart"]').value;
      const periodEnd = r.querySelector('[data-field="periodEnd"]').value;
      const cycleDay = Math.max(1, Math.min(28, parseInt(r.querySelector('[data-field="cycleDay"]').value || 1, 10)));

      if (!name) {
        utils.showToast('Tên nhân viên thứ ' + (i + 1) + ' không được để trống.', 'warning');
        return;
      }
      if (isNaN(baseSalary) || baseSalary < 0) {
        utils.showToast('Lương cứng của ' + name + ' phải là số nguyên PLN không âm.', 'warning');
        return;
      }
      if (!utils.parseISODate(periodStart) || !utils.parseISODate(periodEnd) || periodStart > periodEnd) {
        utils.showToast('Kỳ tính lương của ' + name + ' không hợp lệ.', 'warning');
        return;
      }
      updated.push({
        id: id,
        name: name,
        baseSalary: baseSalary,
        periodStart: periodStart,
        periodEnd: periodEnd,
        cycleDay: cycleDay,
        isHidden: Boolean(prevEmp.isHidden)
      });
    }

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employees',
      entityId: 'all',
      employeeId: '',
      employeeName: updated.length + ' nhân viên',
      date: '',
      oldValue: state.employees,
      newValue: updated,
      reason: 'Cập nhật cấu hình danh sách nhân viên',
      description: 'Cập nhật tên, lương cứng và kỳ tính lương (' + updated.length + ' nhân viên)',
      mutate: function (st) {
        st.employees = updated;
      }
    });

    utils.showToast('Đã lưu cấu hình ' + updated.length + ' nhân viên!', 'success');
    renderAll();
  }

  function handleAddEmployeeModal() {
    const defPeriod = utils.getDefaultMonthPeriod(1);
    const nextNum = state.employees.length + 1;
    openModal({
      title: '➕ Thêm nhân viên mới',
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label">Tên nhân viên *</label>' +
        '  <input id="new-emp-name" class="input" type="text" value="Nhân viên ' + nextNum + '" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Lương cứng tối thiểu (PLN) *</label>' +
        '  <input id="new-emp-salary" class="input input-money" type="text" inputmode="numeric" value="6.000" />' +
        '</div>' +
        '<div class="form-row">' +
        '  <div class="form-group">' +
        '    <label class="form-label">Từ ngày</label>' +
        '    <input id="new-emp-start" class="input" type="date" value="' + defPeriod.startDate + '" />' +
        '  </div>' +
        '  <div class="form-group">' +
        '    <label class="form-label">Đến ngày</label>' +
        '    <input id="new-emp-end" class="input" type="date" value="' + defPeriod.endDate + '" />' +
        '  </div>' +
        '</div>' +
        '<div id="new-emp-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '➕ Thêm nhân viên',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const name = bodyEl.querySelector('#new-emp-name').value.trim();
            const sal = utils.parsePLN(bodyEl.querySelector('#new-emp-salary').value, false);
            const pStart = bodyEl.querySelector('#new-emp-start').value;
            const pEnd = bodyEl.querySelector('#new-emp-end').value;
            const err = bodyEl.querySelector('#new-emp-err');

            if (!name) {
              err.textContent = 'Vui lòng nhập tên nhân viên.';
              err.classList.remove('hidden');
              return;
            }
            if (isNaN(sal) || sal < 0) {
              err.textContent = 'Lương cứng phải là số nguyên PLN không âm.';
              err.classList.remove('hidden');
              return;
            }
            if (!utils.parseISODate(pStart) || !utils.parseISODate(pEnd) || pStart > pEnd) {
              err.textContent = 'Khoảng ngày kỳ tính lương không hợp lệ.';
              err.classList.remove('hidden');
              return;
            }

            const newEmp = {
              id: utils.genId('emp'),
              name: name,
              baseSalary: sal,
              periodStart: pStart,
              periodEnd: pEnd,
              cycleDay: parseInt(pStart.slice(8, 10), 10) || 1,
              isHidden: false
            };

            storage.commitMutation(state, {
              action: 'ADD',
              entityType: 'employee',
              entityId: newEmp.id,
              employeeId: newEmp.id,
              employeeName: newEmp.name,
              date: '',
              oldValue: null,
              newValue: newEmp,
              reason: 'Thêm nhân viên mới',
              description: 'Thêm nhân viên ' + newEmp.name + ' (' + utils.formatPLN(sal, true) + ')',
              mutate: function (st) {
                st.employees.push(newEmp);
              }
            });

            close();
            utils.showToast('Đã thêm ' + newEmp.name + '!', 'success');
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
      }
    });
  }

  function handleToggleHideEmployee(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const activeCount = getActiveEmployees().length;
    if (!emp.isHidden && activeCount <= 1) {
      utils.showToast('Phải giữ ít nhất 1 nhân viên đang hiển thị.', 'warning');
      return;
    }
    const nextHidden = !emp.isHidden;
    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employee',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: emp.name,
      date: '',
      oldValue: { isHidden: emp.isHidden },
      newValue: { isHidden: nextHidden },
      reason: nextHidden ? 'Ẩn nhân viên' : 'Hiện lại nhân viên',
      description: (nextHidden ? 'Ẩn ' : 'Hiện lại ') + emp.name,
      mutate: function (st) {
        const t = st.employees.find(function (x) { return x.id === empId; });
        t.isHidden = nextHidden;
      }
    });
    utils.showToast((nextHidden ? 'Đã ẩn ' : 'Đã hiện lại ') + emp.name, 'info');
    renderAll();
  }

  function handleDeleteEmployeePickerModal() {
    if (state.employees.length <= 1) {
      utils.showToast('Không thể xóa nhân viên cuối cùng.', 'warning');
      return;
    }
    openModal({
      title: '🗑️ Chọn nhân viên cần xóa',
      bodyHTML:
        '<p class="small text-muted" style="margin:0">Chọn nhân viên bạn muốn xóa khỏi danh sách. Toàn bộ dữ liệu doanh thu, tip, tạm ứng, ngày nghỉ, đánh giá và kỳ chốt của nhân viên bị xóa sẽ được gỡ khỏi lịch Thu nhập hàng ngày và tất cả các tab (có thể bấm "Hoàn tác" nếu xóa nhầm). Dữ liệu của các nhân viên còn lại được giữ nguyên an toàn.</p>' +
        '<div class="form-group">' +
        '  <label class="form-label">Nhân viên cần xóa *</label>' +
        '  <select id="delete-emp-select" class="select">' +
        state.employees
          .map(function (e, idx) {
            return (
              '<option value="' +
              utils.escapeHTML(e.id) +
              '">' +
              (idx + 1) +
              '. ' +
              utils.escapeHTML(e.name) +
              ' — Lương cứng: ' +
              utils.formatPLN(e.baseSalary, true) +
              (e.isHidden ? ' (Đang ẩn)' : '') +
              '</option>'
            );
          })
          .join('') +
        '  </select>' +
        '</div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: 'Tiếp tục xóa',
          className: 'btn-danger',
          onClick: function (close, bodyEl) {
            const sel = bodyEl.querySelector('#delete-emp-select');
            const targetId = sel ? sel.value : '';
            close();
            if (targetId) {
              handleDeleteEmployee(targetId);
            }
          }
        }
      ]
    });
  }

  async function handleDeleteEmployee(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    if (state.employees.length <= 1) {
      utils.showToast('Không thể xóa nhân viên cuối cùng.', 'warning');
      return;
    }

    const empDaily = (state.dailyEntries || []).filter(function (x) { return x.employeeId === empId; });
    const empAdvances = (state.advances || []).filter(function (x) { return x.employeeId === empId; });
    const empRatings = (state.ratings || []).filter(function (x) { return x.employeeId === empId; });
    const empBonuses = (state.bonuses || []).filter(function (x) { return x.employeeId === empId; });
    const empPenalties = (state.penalties || []).filter(function (x) { return x.employeeId === empId; });
    const empClosed = (state.closedPeriods || []).filter(function (x) { return x.employeeId === empId; });

    const empTotalRev = empDaily.reduce(function (sum, e) {
      return sum + (!e.isOffDay && e.revenue !== null && e.revenue !== undefined ? Math.max(0, Math.trunc(Number(e.revenue) || 0)) : 0);
    }, 0);
    const totalLinkedRecords =
      empDaily.length +
      empAdvances.length +
      empRatings.length +
      empBonuses.length +
      empPenalties.length +
      empClosed.length;

    const recordSummaryParts = [];
    if (empDaily.length) recordSummaryParts.push(empDaily.length + ' bản ghi ngày/nghỉ (tổng DT ' + utils.formatPLN(empTotalRev, true) + ')');
    if (empAdvances.length) recordSummaryParts.push(empAdvances.length + ' khoản tạm ứng');
    if (empRatings.length) recordSummaryParts.push(empRatings.length + ' đánh giá sao');
    if (empClosed.length) recordSummaryParts.push(empClosed.length + ' kỳ chốt');
    if (empBonuses.length) recordSummaryParts.push(empBonuses.length + ' thưởng khác');
    if (empPenalties.length) recordSummaryParts.push(empPenalties.length + ' khoản phạt');

    const linkedText =
      totalLinkedRecords > 0
        ? ' Thao tác này sẽ đồng thời xóa ' +
          recordSummaryParts.join(', ') +
          ' của nhân viên này khỏi lịch Thu nhập hàng ngày, Tổng quan, Bảng lương, Phiếu lương và tab Salon.'
        : ' Nhân viên này chưa có bản ghi doanh thu nào.';

    const conf = await askConfirm({
      title: 'Xác nhận xóa nhân viên & toàn bộ dữ liệu liên quan',
      message:
        'Bạn có chắc muốn xóa "' +
        emp.name +
        '" khỏi danh sách nhân viên?' +
        linkedText +
        ' (Dữ liệu của các nhân viên còn lại không bị ảnh hưởng; thao tác được lưu vào Lịch sử chỉnh sửa và có thể bấm "Hoàn tác" để khôi phục. Nếu chỉ muốn tạm ngưng theo dõi, hãy dùng nút "Ẩn").',
      requireReason: true,
      reasonLabel: 'Lý do xóa nhân viên (bắt buộc) *',
      confirmLabel: '🗑️ Xóa nhân viên & dữ liệu',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) return;

    const deletedSnapshotIds = new Set(empClosed.map(function (p) { return p.id; }));

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: 'employee',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: emp.name,
      date: '',
      oldValue: {
        employee: emp,
        removedCounts: {
          dailyEntries: empDaily.length,
          advances: empAdvances.length,
          ratings: empRatings.length,
          bonuses: empBonuses.length,
          penalties: empPenalties.length,
          closedPeriods: empClosed.length
        },
        removedRevenue: empTotalRev
      },
      newValue: null,
      reason: conf.reason,
      description:
        'Xóa nhân viên ' +
        emp.name +
        (totalLinkedRecords > 0 ? ' và ' + totalLinkedRecords + ' bản ghi liên quan' : ''),
      mutate: function (st) {
        st.employees = st.employees.filter(function (x) { return x.id !== empId; });
        st.dailyEntries = (st.dailyEntries || []).filter(function (x) { return x.employeeId !== empId; });
        st.bonuses = (st.bonuses || []).filter(function (x) { return x.employeeId !== empId; });
        st.penalties = (st.penalties || []).filter(function (x) { return x.employeeId !== empId; });
        st.advances = (st.advances || []).filter(function (x) { return x.employeeId !== empId; });
        st.ratings = (st.ratings || []).filter(function (x) { return x.employeeId !== empId; });
        st.closedPeriods = (st.closedPeriods || []).filter(function (x) { return x.employeeId !== empId; });
        // Ensure at least one remaining employee stays visible so tabs and payroll remain valid
        const hasVisible = st.employees.some(function (x) { return !x.isHidden; });
        if (!hasVisible && st.employees.length > 0) {
          st.employees[0].isHidden = false;
        }
      }
    });

    const nextActive = getActiveEmployees();
    const fallbackId = nextActive.length ? nextActive[0].id : '';
    if (uiState.dailySelectedEmpId === empId) uiState.dailySelectedEmpId = fallbackId;
    if (uiState.compareEmployeeId === empId) uiState.compareEmployeeId = fallbackId;
    if (uiState.payslipEmployeeFilter === empId) uiState.payslipEmployeeFilter = 'all';
    if (uiState.payslipCustomPeriod && uiState.payslipCustomPeriod.employeeId === empId) {
      uiState.payslipCustomPeriod = null;
    }
    if (uiState.payslipSnapshotId && deletedSnapshotIds.has(uiState.payslipSnapshotId)) {
      uiState.payslipSnapshotId = 'active';
    }
    if (uiState.searchEmployeeId === empId) uiState.searchEmployeeId = 'all';
    delete uiState.collapsedCards[empId];
    if (uiState.payrollViewPeriod) delete uiState.payrollViewPeriod[empId];

    utils.showToast(
      'Đã xóa nhân viên ' +
        emp.name +
        (totalLinkedRecords > 0 ? ' cùng ' + totalLinkedRecords + ' bản ghi liên quan' : '') +
        ' (có thể bấm Hoàn tác).',
      'info'
    );
    renderAll();
  }

  async function handleRestoreJSON(file) {
    if (!file) return;
    try {
      const text = await file.text();
      let payload;
      try {
        payload = JSON.parse(text);
      } catch (e) {
        utils.showToast('Tệp không phải JSON hợp lệ. Dữ liệu hiện tại được giữ nguyên!', 'error', 5000);
        return;
      }

      const check = calc.validateBackupPayload(payload);
      if (!check.valid) {
        utils.showToast('Tệp JSON không đúng cấu trúc: ' + check.error + ' (Không ghi đè dữ liệu)', 'error', 6000);
        return;
      }

      const conf = await askConfirm({
        title: 'Xác nhận khôi phục dữ liệu từ JSON',
        message:
          'Tệp JSON hợp lệ! Gồm ' +
          payload.employees.length +
          ' nhân viên, ' +
          payload.dailyEntries.length +
          ' bản ghi ngày, ' +
          payload.bonuses.length +
          ' khoản thưởng, ' +
          payload.penalties.length +
          ' khoản phạt, ' +
          payload.advances.length +
          ' khoản tạm ứng, và ' +
          payload.closedPeriods.length +
          ' kỳ đã chốt. Khôi phục sẽ thay thế dữ liệu hiện tại. Bạn chắc chắn muốn tiếp tục?',
        confirmLabel: '⬆️ Khôi phục dữ liệu',
        confirmClass: 'btn-warning'
      });
      if (!conf.confirmed) return;

      const restored = {
        version: payload.version || 2,
        settings: Object.assign(
          { appName: 'Sổ lương 5N', roundingMode: 'floor', goodReviewBonus: 200 },
          payload.settings || {}
        ),
        employees: payload.employees.map(function (e) {
          return Object.assign({ isHidden: false, cycleDay: 1 }, e);
        }),
        dailyEntries: payload.dailyEntries,
        bonuses: payload.bonuses,
        penalties: payload.penalties,
        advances: payload.advances,
        ratings: Array.isArray(payload.ratings) ? payload.ratings : [],
        salonClosedDays: Array.isArray(payload.salonClosedDays) ? payload.salonClosedDays : [],
        salonExpenses:
          payload.salonExpenses &&
          typeof payload.salonExpenses === 'object' &&
          !Array.isArray(payload.salonExpenses)
            ? payload.salonExpenses
            : {},
        closedPeriods: payload.closedPeriods,
        auditLogs: payload.auditLogs || [],
        meta: {
          createdAt: state.meta ? state.meta.createdAt : new Date().toISOString(),
          lastBackupAt: new Date().toISOString(),
          changesSinceBackup: 0,
          backupSnoozedUntil: null
        }
      };

      if (typeof storage.pruneOrphanEmployeeRecords === 'function') {
        storage.pruneOrphanEmployeeRecords(restored);
      }

      const saved = storage.saveStateRaw(restored);
      if (saved.ok) {
        state = restored;
        uiState.payrollViewPeriod = {};
        uiState.payslipCustomPeriod = null;
        uiState.payslipSnapshotId = 'active';
        storage.clearUndoStack();
        utils.showToast('Đã khôi phục toàn bộ dữ liệu từ tệp JSON!', 'success');
        renderAll();
      }
    } catch (e) {
      utils.showToast('Lỗi đọc tệp sao lưu: ' + e.message, 'error');
    }
  }

  async function handleUndoLast() {
    const latest = storage.getLatestUndoItem();
    if (!latest) return;

    const conf = await askConfirm({
      title: 'Hoàn tác thao tác gần nhất',
      message: 'Bạn muốn hoàn tác thao tác: "' + latest.description + '" (lúc ' + utils.formatDateTimeVN(latest.timestamp) + ')?',
      confirmLabel: '↩️ Hoàn tác ngay',
      confirmClass: 'btn-warning'
    });
    if (!conf.confirmed) return;

    const res = storage.undoLastAction(state);
    if (res.ok) {
      utils.showToast('Đã hoàn tác: ' + res.description, 'success');
      renderAll();
    } else {
      utils.showToast(res.error || 'Không thể hoàn tác.', 'error');
    }
  }

  /* =========================================================
     NAVIGATION & GLOBAL EVENT DELEGATION
     ========================================================= */
  function switchTab(tabName) {
    const target = VALID_TABS.indexOf(tabName) !== -1 ? tabName : 'overview';
    uiState.activeTab = target;
    saveActiveTab(target);
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === target);
    });
    document.querySelectorAll('.tab-view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + target);
    });
    renderActiveTab();
  }

  function renderActiveTab() {
    if (uiState.activeTab === 'overview') renderOverview();
    else if (uiState.activeTab === 'daily') renderDaily();
    else if (uiState.activeTab === 'payroll') renderPayroll();
    else if (uiState.activeTab === 'payslips') renderPayslips();
    else if (uiState.activeTab === 'salon') renderSalon();
    else if (uiState.activeTab === 'settings') renderSettings();
  }

  function renderAll() {
    renderSystemChrome();
    renderActiveTab();
  }

  function bindGlobalEvents() {
    document.getElementById('modal-close-x').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', function (e) {
      if (e.target.id === 'modal-overlay') closeModal();
    });

    document.getElementById('btn-global-undo').addEventListener('click', handleUndoLast);
    document.getElementById('btn-header-apikey').addEventListener('click', openApiKeyModal);
    document.getElementById('btn-edit-app-name').addEventListener('click', openRenameAppModal);

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    // Horizontal swipe left/right to change months on both Salon & Employee calendars
    let calSwipeStart = null;
    let calLastSwipeTs = 0;

    function startCalSwipe(x, y, target) {
      const calEl = target && target.closest ? target.closest('.cal-swipeable') : null;
      if (!calEl) {
        calSwipeStart = null;
        return;
      }
      calSwipeStart = { x: x, y: y, time: Date.now() };
    }

    function endCalSwipe(x, y) {
      if (!calSwipeStart) return;
      const dx = x - calSwipeStart.x;
      const dy = y - calSwipeStart.y;
      const elapsed = Date.now() - calSwipeStart.time;
      calSwipeStart = null;
      if (elapsed > 1000) return;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        calLastSwipeTs = Date.now();
        // Swipe left (dx < 0) => next month; swipe right (dx > 0) => previous month
        uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, dx < 0 ? 1 : -1);
        renderDaily();
      }
    }

    document.addEventListener(
      'touchstart',
      function (e) {
        if (e.touches && e.touches.length === 1) {
          startCalSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'touchend',
      function (e) {
        if (e.changedTouches && e.changedTouches.length === 1) {
          endCalSwipe(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
      },
      { passive: true }
    );

    document.addEventListener('mousedown', function (e) {
      if (e.button === 0) {
        startCalSwipe(e.clientX, e.clientY, e.target);
      }
    });

    document.addEventListener('mouseup', function (e) {
      if (e.button === 0) {
        endCalSwipe(e.clientX, e.clientY);
      }
    });

    document.addEventListener('click', async function (e) {
      const gotoBtn = e.target.closest('[data-goto-tab]');
      if (gotoBtn) {
        switchTab(gotoBtn.getAttribute('data-goto-tab'));
        return;
      }

      const actEl = e.target.closest('[data-action]');
      if (actEl) {
        const action = actEl.getAttribute('data-action');

        if (action === 'quick-select-emp') {
          const empId = actEl.getAttribute('data-emp-id');
          uiState.dailySelectedEmpId = empId;
          uiState.collapsedCards = {};
          uiState.collapsedCards[empId] = false;
          renderDaily();
          const cardEl = document.querySelector('[data-emp-card="' + empId + '"]');
          if (cardEl && typeof cardEl.scrollIntoView === 'function') {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          return;
        }
        if (action === 'toggle-card-collapse') {
          const empId = actEl.getAttribute('data-emp-id');
          const hasExplicit = Object.prototype.hasOwnProperty.call(uiState.collapsedCards, empId);
          const curCollapsed = hasExplicit
            ? Boolean(uiState.collapsedCards[empId])
            : empId !== uiState.dailySelectedEmpId;
          uiState.collapsedCards[empId] = !curCollapsed;
          renderDaily();
          return;
        }
        if (action === 'cal-prev-month') {
          uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, -1);
          renderDaily();
          return;
        }
        if (action === 'cal-next-month') {
          uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, 1);
          renderDaily();
          return;
        }
        if (action === 'cal-today') {
          uiState.dailyDate = utils.todayISO();
          renderDaily();
          return;
        }
        if (action === 'salon-prev-month') {
          shiftSalonMonth(-1);
          return;
        }
        if (action === 'salon-next-month') {
          shiftSalonMonth(1);
          return;
        }
        if (action === 'salon-this-month') {
          const parts = utils.todayISO().split('-');
          uiState.salonYear = parseInt(parts[0], 10);
          uiState.salonMonth = parseInt(parts[1], 10);
          renderSalon();
          return;
        }
        if (action === 'add-salon-expense') {
          handleAddSalonExpense();
          return;
        }
        if (action === 'delete-salon-expense') {
          handleDeleteSalonExpense(actEl.getAttribute('data-exp-id'));
          return;
        }
        if (action === 'select-salon-calendar-day') {
          if (Date.now() - calLastSwipeTs < 350) return;
          const clickedDate = actEl.getAttribute('data-date');
          uiState.dailyDate = clickedDate;
          renderDaily();
          return;
        }
        if (action === 'select-emp-calendar-day') {
          if (Date.now() - calLastSwipeTs < 350) return;
          const clickedDate = actEl.getAttribute('data-date');
          const empId = actEl.getAttribute('data-emp-id');
          uiState.dailyDate = clickedDate;
          if (empId) {
            uiState.dailySelectedEmpId = empId;
            uiState.collapsedCards = {};
            uiState.collapsedCards[empId] = false;
          }
          renderDaily();
          return;
        }
        if (action === 'set-salon-day-status') {
          const targetDate = actEl.getAttribute('data-date');
          const makeClosed = actEl.getAttribute('data-closed') === '1';
          handleSetSalonDayStatus(targetDate, makeClosed);
          return;
        }
        if (action === 'rate-employee-day') {
          await handleRateEmployeeDayModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'quick-backup-json') {
          exporter.exportBackupJSON(state);
          renderSystemChrome();
          if (uiState.activeTab === 'settings') renderSettings();
          return;
        }
        if (action === 'snooze-backup') {
          storage.snoozeBackupReminder(state);
          renderSystemChrome();
          return;
        }
        if (action === 'undo-last') {
          await handleUndoLast();
          return;
        }
        if (action === 'save-daily-rev') {
          await handleSaveDailyRevenue(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'toggle-offday') {
          await handleToggleOffDay(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'add-subitem') {
          await handleAddSubItemModal(
            actEl.getAttribute('data-kind'),
            actEl.getAttribute('data-emp-id')
          );
          return;
        }
        if (action === 'edit-record') {
          await handleEditRecord(actEl.getAttribute('data-kind'), actEl.getAttribute('data-id'));
          return;
        }
        if (action === 'delete-record') {
          await handleDeleteRecord(actEl.getAttribute('data-kind'), actEl.getAttribute('data-id'));
          return;
        }
        if (action === 'lock-period') {
          await handleLockPeriod(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'mark-paid') {
          await handleMarkPaid(actEl.getAttribute('data-snapshot-id'));
          return;
        }
        if (action === 'unlock-snapshot') {
          await handleUnlockSnapshot(actEl.getAttribute('data-snapshot-id'));
          return;
        }
        if (action === 'edit-emp-period') {
          handleEditEmployeePeriodModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'view-past-periods') {
          handleViewPastPeriodsModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'reset-emp-view-period') {
          const empId = actEl.getAttribute('data-emp-id');
          if (uiState.payrollViewPeriod && empId) {
            delete uiState.payrollViewPeriod[empId];
          }
          renderPayroll();
          return;
        }
        if (action === 'reset-all-view-periods') {
          uiState.payrollViewPeriod = {};
          renderPayroll();
          return;
        }
        if (action === 'open-past-payslip') {
          const empId = actEl.getAttribute('data-emp-id');
          const sDate = actEl.getAttribute('data-start');
          const eDate = actEl.getAttribute('data-end');
          const snapId = actEl.getAttribute('data-snapshot-id');
          if (snapId) {
            uiState.payslipSnapshotId = snapId;
            uiState.payslipCustomPeriod = null;
          } else if (empId && sDate && eDate) {
            uiState.payslipSnapshotId = 'active';
            uiState.payslipEmployeeFilter = empId;
            uiState.payslipCustomPeriod = { employeeId: empId, startDate: sDate, endDate: eDate };
          }
          switchTab('payslips');
          return;
        }
        if (action === 'reset-payslip-custom-period') {
          uiState.payslipCustomPeriod = null;
          uiState.payslipSnapshotId = 'active';
          renderPayslips();
          return;
        }
        if (action === 'advance-next-period') {
          await handleAdvanceNextPeriod(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'toggle-hide-emp') {
          handleToggleHideEmployee(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'delete-emp') {
          await handleDeleteEmployee(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'toggle-audit-log') {
          uiState.auditLogExpanded = !uiState.auditLogExpanded;
          renderSettings();
          return;
        }
        if (action === 'view-snapshot-payslip') {
          uiState.payslipSnapshotId = actEl.getAttribute('data-snapshot-id');
          uiState.payslipCustomPeriod = null;
          switchTab('payslips');
          return;
        }
        if (action === 'apply-cycle-day') {
          const empId = actEl.getAttribute('data-emp-id');
          const row = document.querySelector('[data-emp-setting-row="' + empId + '"]');
          if (row) {
            const cDay = row.querySelector('[data-field="cycleDay"]').value;
            const p = utils.getDefaultMonthPeriod(cDay);
            row.querySelector('[data-field="periodStart"]').value = p.startDate;
            row.querySelector('[data-field="periodEnd"]').value = p.endDate;
          }
          return;
        }
        if (
          action === 'payslip-pdf' ||
          action === 'payslip-png' ||
          action === 'payslip-csv' ||
          action === 'payslip-zalo' ||
          action === 'payslip-messenger'
        ) {
          const key = actEl.getAttribute('data-key');
          const summaries = getPayslipSummariesToDisplay();
          const target = summaries.find(function (s) {
            return (s.snapshotId || s.employeeId) === key;
          });
          if (!target) return;
          if (action === 'payslip-pdf') {
            exporter.printPayslips(buildPayslipCardHTML(target, false));
          } else if (action === 'payslip-png') {
            exporter.exportPayslipPNG(target, getAppName());
          } else if (action === 'payslip-csv') {
            exporter.exportPayslipCSV([target], 'phieu-luong-' + target.employeeId);
            utils.showToast('Đã xuất file CSV cho ' + target.employeeName, 'success');
          } else if (action === 'payslip-zalo') {
            const text = exporter.formatPayslipShareText(target, getAppName());
            const ok = await utils.copyText(text);
            utils.showToast(
              ok ? 'Đã sao chép phiếu lương & mở Zalo cho ' + target.employeeName : 'Không thể sao chép tự động.',
              ok ? 'success' : 'error'
            );
            window.open('https://zalo.me', '_blank', 'noopener');
          } else if (action === 'payslip-messenger') {
            const text = exporter.formatPayslipShareText(target, getAppName());
            const ok = await utils.copyText(text);
            utils.showToast(
              ok ? 'Đã sao chép phiếu lương & mở Messenger cho ' + target.employeeName : 'Không thể sao chép tự động.',
              ok ? 'success' : 'error'
            );
            window.open('https://www.messenger.com', '_blank', 'noopener');
          }
          return;
        }
      }

      const id = e.target.id;
      if (id === 'btn-clear-search') {
        uiState.searchQuery = '';
        uiState.searchEmployeeId = 'all';
        uiState.searchType = 'all';
        uiState.searchDate = '';
        uiState.searchMonth = '';
        uiState.searchYear = '';
        renderOverview();
      } else if (id === 'btn-print-all-payslips') {
        const sums = getPayslipSummariesToDisplay();
        exporter.printPayslips(
          sums.map(function (s) { return buildPayslipCardHTML(s, false); }).join('')
        );
      } else if (id === 'btn-csv-all-payslips') {
        const sums = getPayslipSummariesToDisplay();
        exporter.exportPayslipCSV(sums, 'bang-phieu-luong');
        utils.showToast('Đã xuất tệp CSV phiếu lương!', 'success');
      } else if (id === 'btn-add-employee') {
        handleAddEmployeeModal();
      } else if (id === 'btn-delete-employee-modal') {
        handleDeleteEmployeePickerModal();
      } else if (id === 'btn-save-employees') {
        handleSaveEmployees();
      } else if (id === 'btn-save-review-bonus') {
        handleSaveGoodReviewBonus();
      } else if (id === 'btn-save-ai-settings') {
        const key = document.getElementById('settings-api-key').value.trim();
        const model = document.getElementById('settings-ai-model').value;
        storage.saveAIConfig({ apiKey: key, model: model });
        utils.showToast('Đã lưu Gemini API Key.', 'success');
        renderSystemChrome();
      } else if (id === 'btn-test-ai-settings') {
        const key = document.getElementById('settings-api-key').value.trim();
        const model = document.getElementById('settings-ai-model').value;
        utils.showToast('Đang kiểm tra kết nối Gemini...', 'info');
        try {
          await ai.testGeminiApiKey(key, model);
          utils.showToast('Kết nối Gemini API thành công!', 'success');
        } catch (err) {
          utils.showToast('Lỗi kiểm tra API Key: ' + err.message, 'error', 5000);
        }
      } else if (id === 'btn-reset-all-data') {
        const conf = await askConfirm({
          title: 'Cảnh báo — Đặt lại toàn bộ dữ liệu',
          message:
            'Thao tác này sẽ xóa sạch toàn bộ doanh thu, tip, thưởng/phạt, tạm ứng, kỳ lương đã chốt và khôi phục về 5 nhân viên mặc định. Bạn chắc chắn chứ?',
          requireReason: true,
          reasonLabel: 'Nhập "XAC NHAN" hoặc lý do để tiếp tục *',
          confirmLabel: '🗑️ Xóa & Đặt lại',
          confirmClass: 'btn-danger'
        });
        if (conf.confirmed) {
          state = storage.createDefaultState();
          storage.saveStateRaw(state);
          storage.clearUndoStack();
          uiState.payrollViewPeriod = {};
          uiState.payslipCustomPeriod = null;
          utils.showToast('Đã đặt lại dữ liệu mặc định.', 'info');
          renderAll();
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'settings-review-bonus') {
        e.preventDefault();
        handleSaveGoodReviewBonus();
      }
    });

    document.addEventListener('change', function (e) {
      const t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-payroll-period-emp')) {
        const empId = t.getAttribute('data-payroll-period-emp');
        const val = t.value;
        uiState.payrollViewPeriod = uiState.payrollViewPeriod || {};
        if (!val || val === 'active') {
          delete uiState.payrollViewPeriod[empId];
        } else {
          const parts = val.split('|');
          if (parts.length === 2) {
            uiState.payrollViewPeriod[empId] = { startDate: parts[0], endDate: parts[1] };
          }
        }
        renderPayroll();
      } else if (t.id === 'ai-camera-input' || t.id === 'ai-file-input') {
        const file = t.files && t.files[0];
        t.value = '';
        if (file) handleAIScanFile(file);
      } else if (t.id === 'restore-json-input') {
        const file = t.files && t.files[0];
        t.value = '';
        if (file) handleRestoreJSON(file);
      } else if (t.id === 'overview-compare-emp') {
        uiState.compareEmployeeId = t.value;
        renderOverview();
      } else if (t.id === 'search-emp') {
        uiState.searchEmployeeId = t.value;
        renderOverview();
      } else if (t.id === 'search-type') {
        uiState.searchType = t.value;
        renderOverview();
      } else if (t.id === 'search-date') {
        uiState.searchDate = t.value;
        renderOverview();
      } else if (t.id === 'search-month') {
        uiState.searchMonth = t.value;
        renderOverview();
      } else if (t.id === 'payslip-emp-select') {
        uiState.payslipEmployeeFilter = t.value;
        uiState.payslipSnapshotId = 'active';
        uiState.payslipCustomPeriod = null;
        renderPayslips();
      } else if (t.id === 'payslip-snap-select') {
        uiState.payslipSnapshotId = t.value;
        uiState.payslipCustomPeriod = null;
        renderPayslips();
      } else if (t.id === 'salon-month-select') {
        const m = parseInt(t.value, 10);
        if (m >= 1 && m <= 12) {
          uiState.salonMonth = m;
          renderSalon();
        }
      } else if (t.id === 'salon-year-input') {
        const y = parseInt(t.value, 10);
        if (y >= 2020 && y <= 2099) {
          uiState.salonYear = y;
          renderSalon();
        }
      } else if (t.id === 'settings-rounding-mode') {
        state.settings = state.settings || {};
        state.settings.roundingMode = t.value;
        storage.saveStateRaw(state);
        utils.showToast('Đã đổi quy tắc làm tròn: ' + calc.roundingModeLabel(t.value), 'success');
      }
    });

    document.addEventListener('input', function (e) {
      const t = e.target;
      if (t.id === 'settings-app-name') {
        const v = t.value.trim();
        if (v) {
          state.settings = state.settings || {};
          state.settings.appName = v;
          storage.saveStateRaw(state);
          const hdr = document.getElementById('header-app-name');
          if (hdr) hdr.textContent = v;
          document.title = v + ' — Quản Lý Doanh Thu & Tính Lương (PLN)';
        }
      } else if (t.hasAttribute('data-salon-exp-name')) {
        handleSalonExpenseInput(t.getAttribute('data-salon-exp-name'), 'name', t.value);
      } else if (t.hasAttribute('data-salon-exp-amount')) {
        handleSalonExpenseInput(t.getAttribute('data-salon-exp-amount'), 'amount', t.value);
      } else if (t.id === 'search-query' || t.id === 'search-year') {
        if (t.id === 'search-query') uiState.searchQuery = t.value;
        else uiState.searchYear = t.value;
        const filtered = filterUnifiedRecords(buildUnifiedRecordList());
        const cntEl = document.getElementById('overview-search-count');
        const resEl = document.getElementById('overview-search-results');
        if (cntEl) cntEl.textContent = 'Tìm thấy ' + filtered.length + ' bản ghi';
        if (resEl) resEl.innerHTML = renderSearchTableHTML(filtered);
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      if (uiState.activeTab !== 'overview') return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        const activeEmps = getActiveEmployees();
        const summaries = activeEmps.map(function (emp) {
          return calc.getActivePeriodSummary(emp, state);
        });
        charts.renderEmployeeRevenueChart(
          document.getElementById('chart-emp-rev'),
          document.getElementById('tooltip-emp-rev'),
          summaries
        );
        charts.renderMonthlyRevenueChart(
          document.getElementById('chart-monthly-rev'),
          document.getElementById('tooltip-monthly-rev'),
          calc.calculateMonthlyAggregates(state)
        );
      }, 140);
    });
  }

  /* =========================================================
     INIT
     ========================================================= */
  document.addEventListener('DOMContentLoaded', function () {
    bindGlobalEvents();
    renderSystemChrome();
    switchTab(uiState.activeTab);
  });
})(typeof window !== 'undefined' ? window : globalThis);
