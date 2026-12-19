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
  const VALID_TABS = ['overview', 'daily', 'payroll', 'salon', 'employees', 'attendance', 'settings'];

  function getActiveTabSalonSuffix() {
    try {
      const sid = localStorage.getItem('active_salon_id') || '';
      return sid ? '_' + sid : '';
    } catch (e) {
      return '';
    }
  }

  function loadSavedActiveTab() {
    try {
      const suffix = getActiveTabSalonSuffix();
      const scoped = suffix ? localStorage.getItem(ACTIVE_TAB_STORAGE_KEY + suffix) : '';
      if (scoped && VALID_TABS.indexOf(scoped) !== -1) {
        return scoped;
      }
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
      const suffix = getActiveTabSalonSuffix();
      if (suffix) {
        localStorage.setItem(ACTIVE_TAB_STORAGE_KEY + suffix, tabName);
      }
    } catch (e) {
      // ignore storage write errors
    }
  }

  const _todayParts = utils.todayISO().split('-');
  const uiState = {
    activeTab: loadSavedActiveTab(),
    dailyDate: utils.todayISO(),
    dailySelectedEmpId: (getActiveEmployees()[0] && getActiveEmployees()[0].id) || '',
    collapsedCards: {},
    compareEmployeeId: (getActiveEmployees()[0] && getActiveEmployees()[0].id) || '',
    searchQuery: '',
    searchEmployeeId: 'all',
    searchType: 'all',
    searchDate: '',
    searchMonth: '',
    searchYear: '',
    payslipEmployeeFilter: 'all',
    payslipSnapshotId: 'active',
    payslipCustomPeriod: null,
    expandedPayslips: {},
    payrollViewPeriod: {},
    overviewChartYear: parseInt(_todayParts[0], 10),
    overviewChartMonth: parseInt(_todayParts[1], 10),
    overviewDetailEmpId: '',
    overviewDetailMetric: 'netIncome',
    monthlyChartOffset: 0,
    overviewMonthlyDetailKey: '',
    salonYear: parseInt(_todayParts[0], 10),
    salonMonth: parseInt(_todayParts[1], 10),
    salonMonthlyChartOffset: 0,
    salonMonthlyDetailKey: '',
    salonCashCollectMode: false,
    salonCashCollectSelectedDates: [],
    empTipPayModeEmpId: '',
    empTipPaySelectedDates: [],
    payrollColEditMode: false,
    overviewKpiEditMode: false,
    overviewKpiOrderSnapshot: null,
    salonKpiEditMode: false,
    salonKpiOrderSnapshot: null,
    salonExpenseEditMode: false,
    salonCashHistoryExpanded: false,
    salonMonthPickerOpen: false,
    salonMonthPickerYear: 0,
    salonMonthlyHistoryExpanded: false,
    dailySalonMonthPickerOpen: false,
    dailySalonMonthPickerYear: 0,
    dailyEmpMonthPickerEmpId: '',
    dailyEmpMonthPickerYear: 0,
    pasteJsonOpen: false,
    pasteJsonPromptOpen: false,
    pendingIconPack: '',
    iconPackExpanded: false,
    appNameEditMode: false,
    reviewBonusEditMode: false,
    employeesSelectedInfoId: '',
    employeesConfigSelectedId: '',
    empInfoRevLogsOpen: false,
    empPortalRevLogsOpen: false,
    empReorderMode: false,
    empReorderDraftIds: [],
    empCfgRatingsOpen: false,
    empCfgSalaryHistoryOpen: false,
    resignedEmpsExpanded: false,
    empInfoExpandedPastKey: '',
    auditLogExpanded: false,
    employeePortalMode: false,
    employeePortalEmpId: '',
    employeePortalMonth: '',
    employeePortalMonthPickerOpen: false,
    employeePortalDailyExpanded: false
  };

  const LEDGER_JSON_PROMPT_TEMPLATE = [
    'Hãy đọc ảnh chụp sổ tay doanh thu tiệm salon (đơn vị tiền tệ) và trả về DUY NHẤT một khối mã JSON hợp lệ (không thêm giải thích bên ngoài) theo đúng cấu trúc sau:',
    '',
    '{',
    '  "summaryNote": "",',
    '  "days": [',
    '    {',
    '      "date": "YYYY-MM-DD",',
    '      "rawDateText": "dd/mm",',
    '      "summaryNote": "",',
    '      "salon": {',
    '        "cashCircledAmounts": [0],',
    '        "cash": 0,',
    '        "cardCircledAmounts": [0],',
    '        "card": 0',
    '      },',
    '      "staff": [',
    '        {',
    '          "name": "Tên nhân viên",',
    '          "isOffDay": false,',
    '          "circledAmounts": [0],',
    '          "revenue": 0,',
    '          "tipAmounts": [0],',
    '          "tip": 0,',
    '          "advance": 0,',
    '          "note": ""',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
    '',
    'Quy tắc đọc ảnh bắt buộc:',
    '1. Đọc đúng chiều & đủ ngày: Nếu ảnh bị xoay ngang/ngược, tự xoay đúng chiều chữ rồi đọc đủ tất cả các ngày có trong ảnh vào mảng "days". Mỗi ngày điền "date" dạng YYYY-MM-DD (nếu thiếu năm thì lấy năm hiện tại) và "rawDateText" là chữ ngày đọc được trên sổ (vd "14/12").',
    '2. Khoanh tròn / gần tròn (Doanh thu & Salon): CHỈ lấy các con số có nét khoanh tròn / oval / gần tròn làm Doanh thu — cộng vào "circledAmounts" & "revenue" của từng nhân viên, và lấy số TM (tiền mặt) / Thẻ được khoanh tròn ở cột/vùng Salon vào "salon.cashCircledAmounts"/"cash" và "salon.cardCircledAmounts"/"card" (không đưa Salon vào mảng "staff"). Bỏ qua toàn bộ số viết rời không khoanh, số bị gạch xóa, phép tính nháp, giờ hẹn; tuyệt đối không nhầm nét vẽ vòng tròn thành số 0.',
    '3. Khung vuông / chữ nhật (Tiền Tip): CHỈ lấy các con số nằm trong khung vuông / chữ nhật (hoặc ghi rõ tip/bo) làm Tiền Tip của nhân viên đó ("tipAmounts" & "tip"), không cộng tip vào doanh thu.',
    '4. Nghỉ / Tạm ứng: Nếu nhân viên ghi "nghỉ", "off", "vắng" -> "isOffDay": true, "circledAmounts": [], "revenue": null. Nếu có ghi ứng/tạm ứng -> điền số nguyên vào "advance".',
    '5. Đơn vị & định dạng: Tất cả số tiền là số nguyên (vd 1.500 -> 1500), để mảng rỗng [] và tổng 0 nếu không có số. Luôn đặt toàn bộ kết quả JSON bên trong khối mã ```json ... ``` để có nút Copy tiện sao chép.'
  ].join('\n');

  /* =========================================================
     MODAL SYSTEM
     ========================================================= */
  const APP_ICON_PACK_KEY = 'salon_app_icon_pack_v1';
  const APP_ICON_PACK_DELETED_KEY = 'salon_app_icon_pack_deleted_v1';
  const APP_ICON_PACKS = [
    {
      id: 'default',
      name: 'Nút nổi có chiều sâu (Mặc định)',
      desc: 'Nút tròn nổi khối 3D · Viền sáng tinh tế · Nét đậm tương phản cao',
      isLarge: true
    },
    {
      id: 'swiss-sharp',
      name: 'Swiss Sharp (Vuông sắc nét)',
      desc: 'Nét mảnh 1.6px · Góc vuông sắc cạnh · Đen trắng phẳng tương phản cao',
      isLarge: true,
      isXL: true,
      isExtra: true
    },
    {
      id: 'soft-pastel',
      name: 'Pastel Pill (Viên thuốc dịu mắt)',
      desc: 'Nét bo tròn 2px · Khung viên thuốc bo mạnh · Tím pastel nhẹ nhàng',
      isLarge: true,
      isXL: true,
      isExtra: true
    },
    {
      id: 'cyber-neon',
      name: 'Neon Gradient (Rực rỡ phát sáng)',
      desc: 'Nét chuyển sắc Hồng–Cyan 2.2px · Góc vát đa giác · Nền tối phát sáng',
      isLarge: true,
      isXL: true,
      isExtra: true
    },
    {
      id: 'solid-clay',
      name: 'Solid 3D (Khối đặc nổi khối)',
      desc: 'Khối đặc không viền khoét rỗng · Xanh ngọc · Hiệu ứng nổi 3D',
      isLarge: true,
      isXL: true,
      isExtra: true
    },
    {
      id: 'warm-layered',
      name: 'Layered Sketch (Hai lớp ấm áp)',
      desc: 'Nét kép lệch tầng · Hình khối hữu cơ · Cam đất & vàng hổ phách',
      isLarge: true,
      isXL: true,
      isExtra: true
    }
  ];

  function getDeletedIconPacks() {
    try {
      const raw = localStorage.getItem(APP_ICON_PACK_DELETED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) { /* ignore */ }
    return [];
  }

  function saveDeletedIconPacks(list) {
    try {
      localStorage.setItem(APP_ICON_PACK_DELETED_KEY, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (err) { /* ignore */ }
  }

  function isLargeIconPack(packId) {
    const found = APP_ICON_PACKS.find(function (p) { return p.id === packId; });
    return Boolean(found && found.isLarge);
  }

  function isXLIconPack(packId) {
    const found = APP_ICON_PACKS.find(function (p) { return p.id === packId; });
    return Boolean(found && found.isXL);
  }

  function getSavedIconPack() {
    try {
      const val = localStorage.getItem(APP_ICON_PACK_KEY);
      const deleted = getDeletedIconPacks();
      if (val && deleted.indexOf(val) === -1 && APP_ICON_PACKS.some(function (p) { return p.id === val; })) {
        return val;
      }
    } catch (err) { /* ignore */ }
    return 'default';
  }

  function saveIconPack(packId) {
    try {
      localStorage.setItem(APP_ICON_PACK_KEY, packId);
    } catch (err) { /* ignore */ }
  }

  function renderAppIcon(iconKey, packOverride) {
    const pack = packOverride || getSavedIconPack();
    const defaultEmojis = {
      overview: '📊',
      payroll: '💰',
      salon: '🏪',
      employees: '👥',
      attendance: '⏱️',
      settings: '⚙️',
      undo: '↩️',
      key: '🔑',
      edit: '✏️',
      daily: '📝',
      camera: '📷',
      photo: '🖼️',
      json: '📋',
      save: '💾',
      refresh: '↺',
      back: '←',
      receipt: '🧾',
      sparkles: '🤖',
      calendar: '📅',
      stats: '📈',
      user: '👤',
      logout: '🚪',
      tag: '🏷️',
      idcard: '🪪',
      archive: '📦',
      history: '📜',
      ruler: '📐',
      star: '⭐'
    };

    const sizeCls = (isLargeIconPack(pack) ? ' is-large-icon' : '') + (isXLIconPack(pack) ? ' is-xl-icon' : '');

    if (pack === 'solid-clay') {
      const solidDefs = {
        overview: '<rect x="3" y="12" width="4" height="8" rx="1"/><rect x="10" y="7" width="4" height="13" rx="1"/><rect x="17" y="4" width="4" height="16" rx="1"/>',
        payroll: '<rect x="2" y="5" width="20" height="14" rx="3"/><rect x="2" y="9" width="20" height="2.5" fill="#ecfdf5"/><rect x="14" y="13.5" width="5" height="2.5" rx="1" fill="#ecfdf5"/>',
        salon: '<path d="M4 4h16l2 5H2l2-5Z"/><path d="M4 10h16v10H4V10Z"/><rect x="9.5" y="13.5" width="5" height="6.5" fill="#ecfdf5"/>',
        employees: '<circle cx="9" cy="7.5" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6H2.5Z"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5c2.8.3 5 2.3 5.5 5.5h-4.5"/>',
        attendance: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.5 2" stroke="#ecfdf5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
        settings: '<path d="M12 2.5a2 2 0 0 1 2 1.6l.3 1.2a7 7 0 0 1 1.7 1l1.2-.4a2 2 0 0 1 2.4 1.1l1 1.8a2 2 0 0 1-.5 2.5l-.9.8c.1.6.1 1.2 0 1.8l.9.8a2 2 0 0 1 .5 2.5l-1 1.8a2 2 0 0 1-2.4 1.1l-1.2-.4a7 7 0 0 1-1.7 1l-.3 1.2a2 2 0 0 1-2 1.6h-2a2 2 0 0 1-2-1.6l-.3-1.2a7 7 0 0 1-1.7-1l-1.2.4a2 2 0 0 1-2.4-1.1l-1-1.8a2 2 0 0 1 .5-2.5l.9-.8a7 7 0 0 1 0-1.8l-.9-.8a2 2 0 0 1-.5-2.5l1-1.8a2 2 0 0 1 2.4-1.1l1.2.4a7 7 0 0 1 1.7-1l.3-1.2a2 2 0 0 1 2-1.6h2Z"/><circle cx="11" cy="12" r="3.2" fill="#ecfdf5"/>',
        undo: '<path d="M9 5 3 11l6 6v-4h5.5a3.5 3.5 0 0 1 0 7H12v3h2.5a6.5 6.5 0 0 0 0-13H9V5Z"/>',
        key: '<circle cx="7.5" cy="15.5" r="5"/><circle cx="7.5" cy="15.5" r="1.8" fill="#ecfdf5"/><path d="m11 12 8.5-8.5 2.5 2.5-2 2-1.5-1.5-1.5 1.5 1.5 1.5-2 2-3.5-3.5"/>',
        edit: '<path d="M16.8 3.2a2.2 2.2 0 0 1 3.1 3.1L8.5 17.7 3.5 19l1.3-5L16.8 3.2Z"/><rect x="3" y="20" width="18" height="2" rx="1"/>',
        daily: '<rect x="4" y="3" width="16" height="18" rx="3"/><rect x="8" y="7.5" width="8" height="2" rx="1" fill="#ecfdf5"/><rect x="8" y="11.5" width="8" height="2" rx="1" fill="#ecfdf5"/><rect x="8" y="15.5" width="5" height="2" rx="1" fill="#ecfdf5"/>',
        camera: '<path d="M9 4h6l1.5 2.5H20a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3.5L9 4Z"/><circle cx="12" cy="13.5" r="4" fill="#ecfdf5"/><circle cx="12" cy="13.5" r="2"/>',
        photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.8" fill="#ecfdf5"/><path d="m5 18 4.5-5 3.5 3.5 2.5-2.5L19 18H5Z" fill="#ecfdf5"/>',
        json: '<path d="M8.5 7 3.5 12l5 5 1.8-1.8L7.1 12l3.2-3.2L8.5 7Zm7 0-1.8 1.8L16.9 12l-3.2 3.2 1.8 1.8 5-5-5-5Z"/>',
        save: '<path d="M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><rect x="7" y="4" width="7" height="4" fill="#ecfdf5"/><rect x="6.5" y="13" width="11" height="7" fill="#ecfdf5"/>',
        refresh: '<path d="M12 4a8 8 0 1 1-7.4 5h2.6A5.5 5.5 0 1 0 12 6.5c-1.5 0-2.9.6-3.9 1.6L10.5 10H4V3.5l2.3 2.3A8 8 0 0 1 12 4Z"/>',
        back: '<path d="M15.5 5 8.5 12l7 7 2-2-5-5 5-5-2-2Z"/>',
        receipt: '<path d="M5 3h14v18l-2.5-1.8L14 21l-2-1.8L10 21l-2.5-1.8L5 21V3Z"/><rect x="8.5" y="7" width="7" height="2" fill="#ecfdf5"/><rect x="8.5" y="11" width="7" height="2" fill="#ecfdf5"/><rect x="8.5" y="15" width="4.5" height="2" fill="#ecfdf5"/>',
        sparkles: '<path d="m12 2 2.2 6.2L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.8L12 2Z"/>'
      };
      const solidBody = solidDefs[iconKey];
      if (!solidBody) return defaultEmojis[iconKey] || '';
      return (
        '<svg class="app-svg-icon is-pack-solid-clay' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">' +
        solidBody +
        '</svg>'
      );
    }

    const rxVal = pack === 'swiss-sharp' ? '0' : pack === 'soft-pastel' ? '6' : pack === 'cyber-neon' ? '4' : '3';
    const basePaths = {
      overview: '<path d="M4 20h16"/><path d="M7 17v-5"/><path d="M12 17V8"/><path d="M17 17v-9"/>',
      payroll: '<rect x="2" y="5" width="20" height="14" rx="' + rxVal + '"/><path d="M2 10h20"/><path d="M15 15h3"/>',
      salon: '<path d="M3 10l2-6h14l2 6"/><path d="M4 10v10h16V10"/><path d="M9 20v-6h6v6"/>',
      employees: '<circle cx="9" cy="7" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.5.4 4.5 2.5 4.5 5.5"/>',
      attendance: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
      undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
      key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      daily: '<rect x="4" y="3" width="16" height="18" rx="' + rxVal + '"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/>',
      camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3.5"/>',
      photo: '<rect x="3" y="4" width="18" height="16" rx="' + rxVal + '"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/>',
      json: '<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m14 5-4 14"/>',
      save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>',
      refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
      back: '<path d="m15 18-6-6 6-6"/>',
      receipt: '<path d="M5 3v18l3-2 2 2 2-2 2 2 2-2 3 2V3Z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>',
      sparkles: '<path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7Z"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="' + rxVal + '"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M8 14h2"/><path d="M14 14h2"/>',
      stats: '<path d="M3 19h18"/><path d="m6 15 4-4 3.5 3L19 7"/><path d="M15 7h4v4"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
      tag: '<path d="M12 2H4a2 2 0 0 0-2 2v8l9.5 9.5a2.1 2.1 0 0 0 3 0l6-6a2.1 2.1 0 0 0 0-3L12 2Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
      idcard: '<rect x="2" y="5" width="20" height="14" rx="' + rxVal + '"/><circle cx="8" cy="12" r="2.2"/><path d="M13.5 10h5"/><path d="M13.5 14h4"/>',
      archive: '<rect x="3" y="4" width="18" height="4" rx="' + rxVal + '"/><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 13h4"/>',
      history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
      ruler: '<path d="M21 7 17 3 3 17l4 4L21 7Z"/><path d="m14 6 2 2"/><path d="m11 9 2 2"/><path d="m8 12 2 2"/>',
      star: '<polygon points="12 3 14.9 8.8 21.3 9.7 16.6 14.2 17.7 20.5 12 17.5 6.3 20.5 7.4 14.2 2.7 9.7 9.1 8.8 12 3"/>'
    };

    const pBody = basePaths[iconKey];
    if (!pBody) return defaultEmojis[iconKey] || '';

    if (pack === 'default') {
      return (
        '<span class="tactile-icon-btn" data-icon-key="' +
        iconKey +
        '">' +
        '<svg class="app-svg-icon is-pack-tactile' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        pBody +
        '</svg>' +
        '</span>'
      );
    }

    if (pack === 'swiss-sharp') {
      return (
        '<svg class="app-svg-icon is-pack-swiss-sharp' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">' +
        pBody +
        '</svg>'
      );
    }

    if (pack === 'soft-pastel') {
      return (
        '<svg class="app-svg-icon is-pack-soft-pastel' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        pBody +
        '</svg>'
      );
    }

    if (pack === 'cyber-neon') {
      const gradId = 'cnGrad_' + iconKey;
      return (
        '<svg class="app-svg-icon is-pack-cyber-neon' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="none" stroke="url(#' +
        gradId +
        ')" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="bevel" aria-hidden="true">' +
        '<defs><linearGradient id="' +
        gradId +
        '" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">' +
        '<stop offset="0%" stop-color="#f472b6"/><stop offset="50%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#22d3ee"/>' +
        '</linearGradient></defs>' +
        pBody +
        '</svg>'
      );
    }

    if (pack === 'warm-layered') {
      return (
        '<svg class="app-svg-icon is-pack-warm-layered' +
        sizeCls +
        '" viewBox="0 0 24 24" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<g transform="translate(1.8 1.8)" stroke="#fbbf24" opacity="0.75">' +
        pBody +
        '</g>' +
        '<g stroke="currentColor">' +
        pBody +
        '</g>' +
        '</svg>'
      );
    }

    return (
      '<svg class="app-svg-icon is-pack-' +
      pack +
      sizeCls +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      pBody +
      '</svg>'
    );
  }

  function syncThemeColorMeta() {
    try {
      const rootStyle = getComputedStyle(document.documentElement);
      const isDash = document.body && document.body.classList.contains('is-admin-dashboard');
      const cssVar = isDash ? '--bg' : '--surface';
      const resolved = (rootStyle.getPropertyValue(cssVar) || '').trim() || (isDash ? '#f1f5f9' : '#ffffff');
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      if (meta.getAttribute('content') !== resolved) {
        meta.setAttribute('content', resolved);
      }
    } catch (e) { /* ignore */ }
  }

  function applyAppIconPackToChrome() {
    const pack = getSavedIconPack();
    document.body.classList.toggle('is-large-icon-pack', isLargeIconPack(pack));
    document.querySelectorAll('[data-app-icon]').forEach(function (el) {
      const key = el.getAttribute('data-app-icon');
      if (key) el.innerHTML = renderAppIcon(key, pack);
    });
    syncThemeColorMeta();
  }

  function closeModal() {
    try {
      if (typeof window.__empQrScanCleanup === 'function') {
        window.__empQrScanCleanup();
        window.__empQrScanCleanup = null;
      }
      const vid = document.getElementById('emp-qr-video');
      if (vid && vid.srcObject && typeof vid.srcObject.getTracks === 'function') {
        vid.srcObject.getTracks().forEach(function (tr) {
          try { tr.stop(); } catch (e) { /* ignore */ }
        });
        vid.srcObject = null;
      }
    } catch (e) { /* ignore */ }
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
    try {
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      let activeSid = (supaAuth && supaAuth.activeSalonId) || '';
      if (!activeSid) {
        try { activeSid = localStorage.getItem('active_salon_id') || ''; } catch (e) { activeSid = ''; }
      }
      const cleanName = function (val) {
        const s = val === undefined || val === null ? '' : String(val).trim();
        return s && s !== 'Sổ Lương' ? s : '';
      };

      // 1. salonSettings.name / appName
      const settingsObj = state && state.settings ? state.settings : null;
      const settingsName = settingsObj ? cleanName(settingsObj.name || settingsObj.appName) : '';
      if (settingsName && settingsName !== 'Salon của tôi') {
        return settingsName;
      }

      // 2. salon.name by active salon_id
      let salonName = '';
      if (supaAuth && supaAuth.inspectingOwner) {
        const insp = supaAuth.inspectingOwner;
        if (Array.isArray(insp.salons) && activeSid) {
          const foundInsp = insp.salons.find(function (s) { return s && s.id === activeSid; });
          salonName = cleanName(foundInsp && foundInsp.name);
        }
        if (!salonName && (!activeSid || !insp.salonId || insp.salonId === activeSid)) {
          salonName = cleanName(insp.salonName);
        }
      }
      if (!salonName && supaAuth && !supaAuth.inspectingOwner && Array.isArray(supaAuth.adminSalons) && activeSid) {
        const foundSalon = supaAuth.adminSalons.find(function (s) { return s && s.id === activeSid; });
        salonName = cleanName(foundSalon && foundSalon.name);
      }
      if (!salonName && supaAuth && !supaAuth.inspectingOwner && App.supabaseSync && typeof App.supabaseSync.getCachedSalonName === 'function' && activeSid) {
        salonName = cleanName(App.supabaseSync.getCachedSalonName(activeSid));
      }
      if (salonName && salonName !== 'Salon của tôi') {
        return salonName;
      }

      if (settingsName) return settingsName;
      if (salonName) return salonName;
    } catch (e) { /* ignore */ }
    // 3. Fallback
    return 'Salon của tôi';
  }

  function statusBadgeHTML(status) {
    if (status === 'paid') return '<span class="badge badge-paid">✅ Đã thanh toán</span>';
    if (status === 'locked') return '<span class="badge badge-locked">🔒 Đã chốt</span>';
    return '<span class="badge badge-open">⏳ Chưa chốt</span>';
  }

  /* =========================================================
     SYSTEM CHROME (APP NAME, IME CONTROLS, UNDO, BANNERS)
     ========================================================= */
  let trialCountdownTimer = null;

  function stopTrialCountdownTimer() {
    if (trialCountdownTimer !== null) {
      clearInterval(trialCountdownTimer);
      trialCountdownTimer = null;
    }
  }

  function updateTrialCountdownBadge() {
    try {
      const badgeEl = document.getElementById('trial-countdown-badge');
      if (!badgeEl) {
        stopTrialCountdownTimer();
        return;
      }
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      const isTrialActive = Boolean(
        supaAuth &&
        supaAuth.initialized &&
        supaAuth.mode === 'owner' &&
        supaAuth.isTrial &&
        !supaAuth.isAdmin &&
        !supaAuth.inspectingOwner &&
        !(supaAuth.profile && supaAuth.profile.is_approved === true)
      );
      if (!isTrialActive) {
        badgeEl.classList.add('hidden');
        badgeEl.textContent = '';
        stopTrialCountdownTimer();
        return;
      }
      const parsedEnd = supaAuth.trialEndsAt ? Date.parse(String(supaAuth.trialEndsAt)) : NaN;
      if (!Number.isFinite(parsedEnd)) {
        badgeEl.textContent = '⏳ Thời gian dùng thử còn lại: 0 ngày - 0 giờ - 0 phút';
        badgeEl.classList.remove('hidden');
        badgeEl.classList.add('is-urgent');
        return;
      }
      const diffMs = Math.max(0, parsedEnd - Date.now());
      if (diffMs <= 0) {
        badgeEl.textContent = '⏳ Thời gian dùng thử còn lại: 0 ngày - 0 giờ - 0 phút';
        badgeEl.classList.remove('hidden');
        badgeEl.classList.add('is-urgent');
        stopTrialCountdownTimer();
        if (App.supabaseSync && typeof App.supabaseSync.enforceTrialExpired === 'function') {
          App.supabaseSync.enforceTrialExpired();
        }
        return;
      }
      const totalMinutes = Math.max(0, Math.ceil(diffMs / 60000));
      const days = Math.floor(totalMinutes / 1440);
      const hours = Math.floor((totalMinutes % 1440) / 60);
      const minutes = totalMinutes % 60;
      badgeEl.textContent = '⏳ Thời gian dùng thử còn lại: ' + days + ' ngày - ' + hours + ' giờ - ' + minutes + ' phút';
      badgeEl.classList.remove('hidden');
      badgeEl.classList.toggle('is-urgent', days < 1);
    } catch (e) { /* ignore */ }
  }

  function syncTrialCountdownTimer() {
    updateTrialCountdownBadge();
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const shouldRun = Boolean(
      supaAuth &&
      supaAuth.initialized &&
      supaAuth.mode === 'owner' &&
      supaAuth.isTrial &&
      !supaAuth.isAdmin &&
      !supaAuth.inspectingOwner &&
      !(supaAuth.profile && supaAuth.profile.is_approved === true)
    );
    if (shouldRun && trialCountdownTimer === null) {
      trialCountdownTimer = setInterval(updateTrialCountdownBadge, 5000);
    } else if (!shouldRun) {
      stopTrialCountdownTimer();
    }
  }

  function renderSystemChrome() {
    const appName = getAppName();
    const titleEl = document.getElementById('header-app-name');
    if (titleEl) {
      titleEl.textContent = appName;
    }
    document.title = (appName || 'Salon của tôi') + ' — Quản Lý Doanh Thu & Tính Lương';

    // Undo & Inspect buttons
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const isInspectingSalon = Boolean(
      supaAuth &&
      supaAuth.isAdmin &&
      supaAuth.inspectingOwner &&
      supaAuth.adminView === 'salon'
    );
    const isInspectMulti = Boolean(isInspectingSalon && supaAuth.inspectingOwner.isMultiSalon);
    const isInspectSingle = Boolean(isInspectingSalon && !supaAuth.inspectingOwner.isMultiSalon);
    const isReadOnlyInspect = Boolean(
      App.supabaseSync &&
      typeof App.supabaseSync.isReadOnlyInspect === 'function' &&
      App.supabaseSync.isReadOnlyInspect()
    );
    document.body.classList.toggle('is-inspect-readonly', isReadOnlyInspect);
    document.body.classList.toggle('is-inspect-multi-salon', isInspectMulti);

    const brandLogoEl = document.getElementById('header-brand-logo');
    const inspectExitLogoBtn = document.getElementById('btn-inspect-exit-logo');
    const inspectEditBtn = document.getElementById('btn-inspect-edit');
    const inspectExitActionBtn = document.getElementById('btn-inspect-exit-action');
    if (brandLogoEl) {
      brandLogoEl.classList.toggle('hidden', isInspectMulti);
    }
    if (inspectExitLogoBtn) {
      inspectExitLogoBtn.classList.toggle('hidden', !isInspectMulti);
    }
    if (inspectEditBtn) {
      inspectEditBtn.classList.toggle('hidden', !isReadOnlyInspect);
    }
    if (inspectExitActionBtn) {
      inspectExitActionBtn.classList.toggle('hidden', !isInspectSingle);
    }

    const undoBtn = document.getElementById('btn-global-undo');
    const latestUndo = storage.getLatestUndoItem();
    if (undoBtn) {
      undoBtn.classList.toggle('hidden', isReadOnlyInspect);
      undoBtn.disabled = isReadOnlyInspect || !latestUndo;
      undoBtn.title = isReadOnlyInspect
        ? 'Đang ở chế độ Chỉ xem'
        : latestUndo
          ? 'Hoàn tác: ' + latestUndo.description
          : 'Chưa có thao tác để hoàn tác';
    }

    const adminHomeBtn = document.getElementById('btn-admin-home');
    const logoutBtn = document.getElementById('btn-header-logout');
    const isAdminSalon = Boolean(
      supaAuth &&
      supaAuth.mode === 'owner' &&
      (supaAuth.isAdmin || supaAuth.isMultiSalonOwner) &&
      supaAuth.adminView === 'salon' &&
      !isInspectSingle
    );
    const showHeaderLogout = Boolean(
      supaAuth &&
      !isInspectingSalon &&
      !supaAuth.isAdmin &&
      !supaAuth.isMultiSalonOwner &&
      (supaAuth.mode === 'owner' || supaAuth.mode === 'staff' || supaAuth.mode === 'pending' || supaAuth.mode === 'locked')
    );
    if (adminHomeBtn) {
      adminHomeBtn.classList.toggle('hidden', !isAdminSalon);
    }
    if (logoutBtn) {
      logoutBtn.classList.toggle('hidden', !showHeaderLogout);
    }

    // System banners (wait until Supabase auth/sync finishes initializing to avoid transient flash on reload)
    syncTrialCountdownTimer();
    const bannerEl = document.getElementById('system-banners');
    if (!bannerEl) return;
    if (supaAuth && !supaAuth.initialized) {
      bannerEl.innerHTML = '';
      return;
    }
    let html = '';
    const isTrial = Boolean(supaAuth && supaAuth.isTrial);
    if (isInspectingSalon && supaAuth && supaAuth.inspectDiagnostic) {
      html +=
        '<div class="banner banner-warning">' +
        '<span>⚠️ <strong>Chẩn đoán Xem salon:</strong> ' +
        utils.escapeHTML(supaAuth.inspectDiagnostic) +
        '</span>' +
        '</div>';
    }

    const usage = storage.getStorageUsageInfo();
    if (!isTrial && (usage.level === 'danger' || usage.level === 'warn')) {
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
    if (!isTrial && reminder.needed) {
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
        '  <label class="form-label">Tên salon (tối đa 15 ký tự)</label>' +
        '  <input id="modal-app-name-input" class="input" type="text" maxlength="15" value="' +
        utils.escapeHTML(getAppName()) +
        '" placeholder="Ví dụ: Salon của tôi" />' +
        '</div>' +
        '<p class="small text-muted" style="margin:0">Tên ứng dụng được lưu tự động và hiển thị trên tiêu đề cũng như phiếu lương.</p>',
      buttons: [
        { label: 'Đóng', className: 'btn-outline' },
        {
          label: '💾 Lưu tên',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const val = bodyEl.querySelector('#modal-app-name-input').value.trim().slice(0, 15);
            if (!val) {
              utils.showToast('Tên ứng dụng không được để trống.', 'warning');
              return;
            }
            state.settings = state.settings || {};
            state.settings.appName = val;
            storage.saveStateRaw(state);
            if (App.supabaseSync) {
              const sid = (App.supabaseSync.authState && App.supabaseSync.authState.activeSalonId) || 'default';
              if (typeof App.supabaseSync.syncRenamedSalonName === 'function') {
                App.supabaseSync.syncRenamedSalonName(sid, val, state);
              } else if (typeof App.supabaseSync.setCachedSalonName === 'function') {
                App.supabaseSync.setCachedSalonName(sid, val);
              }
            }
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
              if (App.supabaseSync && typeof App.supabaseSync.setCachedSalonName === 'function') {
                const sid = (App.supabaseSync.authState && App.supabaseSync.authState.activeSalonId) || 'default';
                App.supabaseSync.setCachedSalonName(sid, v);
              }
              storage.saveStateRaw(state);
              const t = document.getElementById('header-app-name');
              if (t) t.textContent = v;
              document.title = v + ' — Quản Lý Doanh Thu & Tính Lương';
            }
          });
          setTimeout(function () { inp.focus(); }, 40);
        }
      }
    });
  }

  function getOverviewChartMonthlySummaries(year, month) {
    const y = Math.trunc(Number(year) || new Date().getFullYear());
    const m = Math.max(1, Math.min(12, Math.trunc(Number(month) || 1)));
    if (typeof calc.getMonthlySummariesForMonth === 'function') {
      const data = calc.getMonthlySummariesForMonth(y, m, state);
      if (data && Array.isArray(data.summaries) && data.summaries.length) {
        return data.summaries;
      }
    }
    const ym = y + '-' + (m < 10 ? '0' + m : String(m));
    const lastDay = new Date(y, m, 0).getDate();
    const startDate = ym + '-01';
    const endDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));
    return getActiveEmployees().map(function (emp) {
      return getPeriodSummaryForRange(emp, startDate, endDate);
    });
  }

  function getOverviewChartEmployees(year, month) {
    const sums = getOverviewChartMonthlySummaries(year, month);
    const seen = new Set();
    const out = [];
    sums.forEach(function (sum) {
      if (!sum || !sum.employeeId || seen.has(sum.employeeId)) return;
      seen.add(sum.employeeId);
      const emp = getEmployee(sum.employeeId);
      out.push(
        emp || {
          id: sum.employeeId,
          name: sum.employeeName || 'Nhân viên',
          isHidden: Boolean(sum.isResigned)
        }
      );
    });
    return out.length ? out : getActiveEmployees();
  }

  function getOverviewChartEmployeeSummaries(chartEmps, year, month) {
    const sums = getOverviewChartMonthlySummaries(year, month);
    return sums.map(function (sum) {
      const safeSum = sum && typeof sum === 'object' ? sum : {};
      const emp = safeSum.employeeId ? getEmployee(safeSum.employeeId) : null;
      const isResigned = Boolean(safeSum.isSnapshot ? safeSum.isResigned : (emp && emp.isHidden));
      const baseName =
        typeof safeSum.employeeName === 'string' && safeSum.employeeName.trim()
          ? safeSum.employeeName
          : (emp && emp.name) || 'Nhân viên';
      const displayName =
        isResigned && baseName.indexOf('Nghỉ việc') === -1
          ? baseName + ' (Nghỉ việc)'
          : baseName;
      return Object.assign({}, safeSum, {
        employeeName: displayName,
        totalRevenue: Math.max(0, Math.trunc(Number(safeSum.totalRevenue) || 0)),
        revenueSalary: Math.max(0, Math.trunc(Number(safeSum.revenueSalary) || 0)),
        splitThreshold: Math.max(0, Math.trunc(Number(safeSum.splitThreshold) || 0)),
        workingDays: Math.max(0, Math.trunc(Number(safeSum.workingDays) || 0)),
        totalTip: Math.max(0, Math.trunc(Number(safeSum.totalTip) || 0)),
        totalBonus: Math.max(0, Math.trunc(Number(safeSum.totalBonus) || 0)),
        netPay: Math.trunc(Number(safeSum.netPay) || 0)
      });
    });
  }

  function buildOverviewEmployeeChartInnerHTML() {
    const y = Math.trunc(Number(uiState.overviewChartYear) || new Date().getFullYear());
    const m = Math.max(1, Math.min(12, Math.trunc(Number(uiState.overviewChartMonth) || 1)));
    const monthLabel = m + '/' + y;
    const chartEmps = getOverviewChartEmployees(y, m);

    if (
      uiState.overviewDetailEmpId &&
      !chartEmps.some(function (e) { return e.id === uiState.overviewDetailEmpId; })
    ) {
      uiState.overviewDetailEmpId = '';
    }
    const detailEmp = uiState.overviewDetailEmpId
      ? chartEmps.find(function (e) { return e.id === uiState.overviewDetailEmpId; })
      : null;

    let detailBoxHTML = '';
    if (detailEmp) {
      const yearlyRows = calc.calculateEmployeeYearlyMonthlyStats(detailEmp, y, state);
      const yearTotals = yearlyRows.reduce(
        function (acc, r) {
          acc.netIncome += r.netIncome || 0;
          acc.revenue += r.revenue || 0;
          acc.tip += r.tip || 0;
          return acc;
        },
        { netIncome: 0, revenue: 0, tip: 0 }
      );
      const isRevMetric = uiState.overviewDetailMetric === 'revenue';

      detailBoxHTML =
        '<div id="emp-yearly-detail-box" class="emp-yearly-detail-box">' +
        '  <div class="emp-yearly-detail-head">' +
        '    <div>' +
        '      <h4 class="emp-yearly-detail-title">📈 Thu nhập 12 tháng năm ' + y + ' — ' + utils.escapeHTML(detailEmp.name) + '</h4>' +
        '      <div class="small text-muted">' +
        '        Tổng thực lãnh: <strong class="money text-primary">' + utils.formatPLN(yearTotals.netIncome, true) + '</strong>' +
        '        · Doanh thu: <strong class="money">' + utils.formatPLN(yearTotals.revenue, true) + '</strong>' +
        '        · Tip: <strong class="money text-success">+' + utils.formatPLN(yearTotals.tip, true) + '</strong>' +
        '      </div>' +
        '    </div>' +
        '    <div class="emp-yearly-metric-toggle">' +
        '      <button type="button" class="btn btn-xs ' + (!isRevMetric ? 'btn-primary' : 'btn-outline') + '" data-action="set-overview-detail-metric" data-metric="netIncome">Thực lãnh</button>' +
        '      <button type="button" class="btn btn-xs ' + (isRevMetric ? 'btn-primary' : 'btn-outline') + '" data-action="set-overview-detail-metric" data-metric="revenue">Doanh thu</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="emp-yearly-scroll-hint small text-muted">↔ Vuốt / cuộn ngang để xem đủ 12 tháng (hiển thị 6 tháng/khung)</div>' +
        '  <div class="emp-yearly-scroll-wrap" id="emp-yearly-scroll-wrap">' +
        '    <div class="chart-container overview-detail-chart-container emp-yearly-chart-inner">' +
        '      <canvas id="chart-emp-yearly-detail"></canvas>' +
        '      <div id="tooltip-emp-yearly-detail" class="chart-tooltip hidden"></div>' +
        '    </div>' +
        '  </div>' +
        '</div>';
    }

    return (
      '<div class="card-header">' +
      '  <h3 class="card-title">Biểu đồ so sánh doanh thu giữa các nhân viên</h3>' +
      '  <span class="badge badge-primary">Tháng ' + monthLabel + '</span>' +
      '</div>' +
      '<div class="emp-cal-head overview-chart-nav">' +
      '  <div class="cal-head-left">' +
      '    <button type="button" class="cal-nav-btn" data-action="overview-emp-chart-prev" title="Tháng trước">◀</button>' +
      '    <span class="fw-bold">' + renderAppIcon('calendar') + ' Tháng ' + monthLabel + '</span>' +
      '    <button type="button" class="cal-nav-btn" data-action="overview-emp-chart-next" title="Tháng tiếp theo">▶</button>' +
      '    <button type="button" class="btn btn-xs btn-outline" data-action="overview-emp-chart-today">Tháng này</button>' +
      '  </div>' +
      '  <span class="small text-light">↔ Vuốt trái/phải đổi tháng</span>' +
      '</div>' +
      '<div class="chart-container">' +
      '  <canvas id="chart-emp-rev"></canvas>' +
      '  <div id="tooltip-emp-rev" class="chart-tooltip hidden"></div>' +
      '</div>' +
      '<div id="emp-chart-detail-row" class="emp-chart-detail-row" style="grid-template-columns:repeat(' + Math.max(1, chartEmps.length) + ', minmax(0, 1fr))">' +
      chartEmps
        .map(function (emp) {
          const isOpen = uiState.overviewDetailEmpId === emp.id;
          return (
            '<div class="emp-chart-detail-cell">' +
            '  <button type="button" class="btn btn-xs ' +
            (isOpen ? 'btn-primary' : 'btn-outline') +
            ' emp-chart-detail-btn" data-action="toggle-overview-emp-detail" data-emp-id="' +
            utils.escapeHTML(emp.id) +
            '">' +
            (isOpen ? 'Thu lại' : 'Chi tiết') +
            '</button>' +
            '</div>'
          );
        })
        .join('') +
      '</div>' +
      detailBoxHTML
    );
  }

  function drawOverviewEmployeeCharts() {
    const chartEmps = getOverviewChartEmployees(uiState.overviewChartYear, uiState.overviewChartMonth);
    const chartSummaries = getOverviewChartEmployeeSummaries(
      chartEmps,
      uiState.overviewChartYear,
      uiState.overviewChartMonth
    );
    const metrics = charts.renderEmployeeRevenueChart(
      document.getElementById('chart-emp-rev'),
      document.getElementById('tooltip-emp-rev'),
      chartSummaries,
      {
        emptyText:
          'Chưa có doanh thu trong tháng ' +
          uiState.overviewChartMonth +
          '/' +
          uiState.overviewChartYear
      }
    );
    const detailRow = document.getElementById('emp-chart-detail-row');
    if (detailRow && metrics) {
      detailRow.style.paddingLeft = metrics.padL + 'px';
      detailRow.style.paddingRight = metrics.padR + 'px';
    }

    const detailCanvas = document.getElementById('chart-emp-yearly-detail');
    if (detailCanvas && uiState.overviewDetailEmpId) {
      const detailEmp = chartEmps.find(function (e) { return e.id === uiState.overviewDetailEmpId; });
      if (detailEmp) {
        const scrollWrap = document.getElementById('emp-yearly-scroll-wrap');
        const chartInner = detailCanvas.parentElement;
        if (scrollWrap && chartInner) {
          const vpW = Math.max(280, scrollWrap.clientWidth || 320);
          chartInner.style.width = Math.round(vpW * 2) + 'px';
        }
        const yearlyRows = calc.calculateEmployeeYearlyMonthlyStats(
          detailEmp,
          uiState.overviewChartYear,
          state
        );
        charts.renderEmployeeYearlyChart(
          detailCanvas,
          document.getElementById('tooltip-emp-yearly-detail'),
          detailEmp.name,
          yearlyRows,
          uiState.overviewDetailMetric,
          uiState.overviewChartMonth,
          function (clickedMonth) {
            if (clickedMonth >= 1 && clickedMonth <= 12 && clickedMonth !== uiState.overviewChartMonth) {
              uiState.overviewChartMonth = clickedMonth;
              refreshOverviewEmployeeChartSection();
            }
          }
        );
        if (scrollWrap) {
          const vpW = scrollWrap.clientWidth || 320;
          if (uiState.overviewChartMonth > 6) {
            scrollWrap.scrollLeft = Math.max(0, scrollWrap.scrollWidth - vpW);
          } else {
            scrollWrap.scrollLeft = 0;
          }
        }
      }
    }
  }

  function refreshOverviewEmployeeChartSection() {
    const sec = document.getElementById('overview-emp-chart-section');
    if (!sec) {
      renderOverview();
      return;
    }
    const activeEmps = getActiveEmployees();
    sec.innerHTML = buildOverviewEmployeeChartInnerHTML(activeEmps);
    requestAnimationFrame(drawOverviewEmployeeCharts);
  }

  function shiftOverviewChartMonth(delta) {
    const dt = new Date(uiState.overviewChartYear, uiState.overviewChartMonth - 1 + delta, 1);
    uiState.overviewChartYear = dt.getFullYear();
    uiState.overviewChartMonth = dt.getMonth() + 1;
    refreshOverviewEmployeeChartSection();
  }

  function getMonthlyChartPageInfo(allMonths) {
    const sec = document.getElementById('overview-monthly-chart-section');
    const measuredW = sec ? sec.getBoundingClientRect().width : 0;
    const width = measuredW > 0 ? measuredW : window.innerWidth;
    const pageSize = width < 480 ? 6 : 12;
    const total = allMonths.length;
    const maxOffset = Math.max(0, total - pageSize);
    const offsetFromEnd = Math.max(0, Math.min(maxOffset, Math.trunc(Number(uiState.monthlyChartOffset) || 0)));
    uiState.monthlyChartOffset = offsetFromEnd;

    let endIdx = total - offsetFromEnd;
    let startIdx = Math.max(0, endIdx - pageSize);
    if (total >= pageSize && endIdx - startIdx < pageSize) {
      endIdx = Math.min(total, startIdx + pageSize);
    }
    return {
      pageSize: pageSize,
      total: total,
      startIdx: startIdx,
      endIdx: endIdx,
      hasPrev: startIdx > 0,
      hasNext: endIdx < total,
      visible: allMonths.slice(startIdx, endIdx)
    };
  }

  function buildOverviewMonthlyChartInnerHTML(allMonths) {
    const pageInfo = getMonthlyChartPageInfo(allMonths);
    const visible = pageInfo.visible;
    const rangeLabel = visible.length
      ? visible[0].label + (visible.length > 1 ? ' – ' + visible[visible.length - 1].label : '')
      : 'Chưa có dữ liệu';

    if (
      uiState.overviewMonthlyDetailKey &&
      !allMonths.some(function (m) { return m.monthKey === uiState.overviewMonthlyDetailKey; })
    ) {
      uiState.overviewMonthlyDetailKey = '';
    }
    const detailMonth = uiState.overviewMonthlyDetailKey
      ? allMonths.find(function (m) { return m.monthKey === uiState.overviewMonthlyDetailKey; })
      : null;

    let detailBoxHTML = '';
    if (detailMonth) {
      const netVal = Number(detailMonth.salonNetIncome) || 0;
      const netCls = netVal >= 0 ? 'text-success' : 'text-danger';
      detailBoxHTML =
        '<div id="overview-monthly-detail-box" class="emp-yearly-detail-box">' +
        '  <div class="emp-yearly-detail-head">' +
        '    <div>' +
        '      <h4 class="emp-yearly-detail-title">📋 Chi tiết tháng ' + utils.escapeHTML(detailMonth.label) + '</h4>' +
        '      <div class="small text-muted">Số liệu tổng hợp &amp; lợi nhuận ròng của tháng</div>' +
        '    </div>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="close-overview-monthly-detail">✕ Đóng</button>' +
        '  </div>' +
        '  <div class="table-wrap">' +
        '    <table class="data-table overview-monthly-mini-table">' +
        '      <tbody>' +
        '        <tr><td>Tổng doanh thu</td><td class="text-right money fw-bold text-primary">' + utils.formatPLN(detailMonth.totalRevenue, true) + '</td></tr>' +
        '        <tr><td>Tổng tip (100% NV)</td><td class="text-right money text-success">+' + utils.formatPLN(detailMonth.totalTip || 0, true) + '</td></tr>' +
        '        <tr><td>Lương theo doanh thu</td><td class="text-right money text-danger">-' + utils.formatPLN(detailMonth.totalSalary || 0, true) + '</td></tr>' +
        '        <tr><td>Tiền thưởng &amp; đánh giá sao</td><td class="text-right money ' + ((detailMonth.totalAllBonus || 0) > 0 ? 'text-danger' : (detailMonth.totalAllBonus || 0) < 0 ? 'text-success' : 'text-muted') + '">' + ((detailMonth.totalAllBonus || 0) !== 0 ? utils.formatSignedPLN(-(detailMonth.totalAllBonus || 0), true) : '0') + '</td></tr>' +
        '        <tr><td>Còn lại của chủ</td><td class="text-right money fw-600" style="color:var(--indigo)">' + utils.formatPLN(detailMonth.totalOwnerRemaining || 0, true) + '</td></tr>' +
        '        <tr><td>Chi phí vận hành salon</td><td class="text-right money text-danger">-' + utils.formatPLN(detailMonth.totalOperatingExpenses || 0, true) + '</td></tr>' +
        '        <tr class="overview-mini-total-row"><td class="fw-800">Lợi nhuận ròng tháng</td><td class="text-right money fw-800 ' + netCls + '">' + utils.formatSignedPLN(netVal, true) + '</td></tr>' +
        '      </tbody>' +
        '    </table>' +
        '  </div>' +
        '</div>';
    }

    const navHTML =
      allMonths.length > pageInfo.pageSize
        ? '<div class="emp-cal-head overview-chart-nav">' +
          '  <div class="cal-head-left">' +
          '    <button type="button" class="cal-nav-btn" data-action="overview-monthly-chart-prev" title="Các tháng trước"' + (!pageInfo.hasPrev ? ' disabled' : '') + '>◀</button>' +
          '    <span class="fw-bold small">' + renderAppIcon('calendar') + ' ' + utils.escapeHTML(rangeLabel) + '</span>' +
          '    <button type="button" class="cal-nav-btn" data-action="overview-monthly-chart-next" title="Các tháng sau"' + (!pageInfo.hasNext ? ' disabled' : '') + '>▶</button>' +
          '  </div>' +
          '  <span class="small text-light">↔ Vuốt trái/phải</span>' +
          '</div>'
        : '';

    return (
      '<div class="card-header">' +
      '  <h3 class="card-title">Biểu đồ so sánh doanh thu giữa các tháng</h3>' +
      (visible.length ? '<span class="badge badge-neutral">' + utils.escapeHTML(rangeLabel) + '</span>' : '') +
      '</div>' +
      navHTML +
      '<div class="chart-container">' +
      '  <canvas id="chart-monthly-rev"></canvas>' +
      '  <div id="tooltip-monthly-rev" class="chart-tooltip hidden"></div>' +
      '</div>' +
      (visible.length
        ? '<div class="small text-muted mt-1">Bấm vào cụm 2 cột của một tháng để xem bảng chi tiết tháng đó</div>'
        : '') +
      detailBoxHTML
    );
  }

  function drawOverviewMonthlyChart() {
    const canvas = document.getElementById('chart-monthly-rev');
    if (!canvas) return;
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getMonthlyChartPageInfo(allMonths);

    // Keep nav header synchronized if real rendered width changed pageSize (e.g. 6 vs 12)
    const sec = document.getElementById('overview-monthly-chart-section');
    if (sec) {
      const renderedPageSize = parseInt(sec.getAttribute('data-page-size') || '0', 10);
      if (renderedPageSize !== pageInfo.pageSize) {
        sec.setAttribute('data-page-size', String(pageInfo.pageSize));
        sec.innerHTML = buildOverviewMonthlyChartInnerHTML(allMonths);
      }
    }

    const liveCanvas = document.getElementById('chart-monthly-rev');
    charts.renderMonthlyRevenueChart(
      liveCanvas,
      document.getElementById('tooltip-monthly-rev'),
      pageInfo.visible,
      {
        selectedMonthKey: uiState.overviewMonthlyDetailKey,
        onSelectMonth: function (monthKey) {
          uiState.overviewMonthlyDetailKey = monthKey;
          refreshOverviewMonthlyChartSection();
        }
      }
    );
  }

  function refreshOverviewMonthlyChartSection() {
    const sec = document.getElementById('overview-monthly-chart-section');
    if (!sec) {
      renderOverview();
      return;
    }
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getMonthlyChartPageInfo(allMonths);
    sec.setAttribute('data-page-size', String(pageInfo.pageSize));
    sec.innerHTML = buildOverviewMonthlyChartInnerHTML(allMonths);
    requestAnimationFrame(drawOverviewMonthlyChart);
  }

  function shiftOverviewMonthlyChartWindow(deltaPages) {
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getMonthlyChartPageInfo(allMonths);
    const maxOffset = Math.max(0, allMonths.length - pageInfo.pageSize);
    if (deltaPages < 0) {
      uiState.monthlyChartOffset = Math.min(maxOffset, uiState.monthlyChartOffset + pageInfo.pageSize);
    } else if (deltaPages > 0) {
      uiState.monthlyChartOffset = Math.max(0, uiState.monthlyChartOffset - pageInfo.pageSize);
    }
    refreshOverviewMonthlyChartSection();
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
    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const showReview =
      reviewEnabled ||
      summaries.some(function (s) {
        const rn = s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
        return rn !== 0;
      });

    const totals = summaries.reduce(
      function (acc, s) {
        const rn = s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
        acc.revenue += s.totalRevenue;
        acc.tip += s.totalTip || 0;
        acc.revenueSalary += s.revenueSalary;
        acc.bonus += s.totalBonus || 0;
        acc.reviewNet += rn;
        acc.advance += s.totalAdvance;
        acc.ownerRemaining += s.ownerRemaining;
        acc.workingDays += s.workingDays;
        return acc;
      },
      {
        revenue: 0,
        tip: 0,
        revenueSalary: 0,
        bonus: 0,
        reviewNet: 0,
        advance: 0,
        ownerRemaining: 0,
        workingDays: 0
      }
    );

    const allMonthlyData = calc.calculateMonthlyAggregates(state);

    const todayParts = utils.todayISO().split('-');
    const ovYear = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
    const ovMonth = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
    let salonMonthSum = {
      totalOperatingExpenses: 0,
      salonNetIncome: 0,
      totalSalonRevenue: 0,
      totalEmployeeRevenueSalary: 0,
      totalEmployeeOtherBonus: 0,
      totalEmployeeReviewNet: 0,
      totalEmployeeBonus: 0,
      totalEmployeeCost: 0,
      employeeRows: [],
      expenses: []
    };
    try {
      if (typeof calc.calculateSalonMonthlySummary === 'function') {
        salonMonthSum = calc.calculateSalonMonthlySummary(ovYear, ovMonth, state) || salonMonthSum;
      }
    } catch (err) { /* safe fallback */ }
    const opExpVal = Math.max(0, Math.trunc(Number(salonMonthSum && salonMonthSum.totalOperatingExpenses) || 0));
    const salonNetVal = Math.trunc(Number(salonMonthSum && salonMonthSum.salonNetIncome) || 0);

    const mode1 = calc.getReviewMode1Settings(state);
    const mode2 = calc.getReviewMode2Settings(state);
    const reviewModeSub =
      reviewEnabled && mode1.enabled
        ? 'Tính theo chế độ 1'
        : reviewEnabled && mode2.enabled
        ? 'Tính theo chế độ 2'
        : 'Chưa bật chế độ';

    const revSalExpense = Math.max(0, Math.trunc(Number(salonMonthSum && salonMonthSum.totalEmployeeRevenueSalary) || 0));
    const bonusExpense = Math.max(0, Math.trunc(Number(salonMonthSum && salonMonthSum.totalEmployeeOtherBonus) || 0));
    const reviewExpense = Math.trunc(Number(salonMonthSum && salonMonthSum.totalEmployeeReviewNet) || 0);
    const totalExpenseVal = revSalExpense + bonusExpense + opExpVal + reviewExpense;

    const kpiCardsMap = {
      revenue: kpiCard(
        'Tổng doanh thu',
        utils.formatPLN(totals.revenue),
        'Tháng hiện tại',
        'highlight kpi-value-black',
        'revenue'
      ),
      tip: kpiCard(
        'Tổng tiền tip',
        '+' + utils.formatPLN(totals.tip),
        'Không chia đôi',
        'highlight kpi-value-black',
        'tip'
      ),
      revenueSalary: kpiCard(
        'Tổng tiền lương',
        '-' + utils.formatPLN(revSalExpense),
        'Tháng hiện tại',
        'cost-card',
        'revenueSalary'
      ),
      bonus: kpiCard(
        'Tiền thưởng',
        '-' + utils.formatPLN(Math.max(0, totals.bonus)),
        'Tiền thưởng, làm thêm...',
        'cost-card',
        'bonus'
      ),
      review: showReview
        ? kpiCard(
            'Thưởng đánh giá',
            totals.reviewNet !== 0 ? utils.formatSignedPLN(-totals.reviewNet) : '0',
            reviewModeSub,
            totals.reviewNet < 0 ? 'highlight' : 'cost-card',
            'review'
          )
        : '',
      advance: kpiCard(
        'Tổng tạm ứng',
        utils.formatPLN(totals.advance),
        'Đã thanh toán trước',
        '',
        'advance'
      ),
      ownerRemaining: kpiCard(
        'Tổng chi',
        utils.formatPLN(totalExpenseVal),
        'Lương + Thưởng + VH + ĐG',
        'owner-card kpi-value-green',
        'ownerRemaining'
      ),
      salonExpenses: kpiCard(
        'Chi phí vận hành',
        '-' + utils.formatPLN(opExpVal),
        'Tháng ' + ovMonth + '/' + ovYear,
        'cost-card',
        'salonExpenses'
      ),
      salonNetIncome: kpiCard(
        'Thu nhập tháng',
        utils.formatSignedPLN(salonNetVal),
        salonNetVal >= 0 ? 'Lợi nhuận ròng (Lãi)' : 'Lợi nhuận ròng (Lỗ)',
        (salonNetVal >= 0 ? 'profit-card' : 'loss-card') + ' kpi-value-indigo',
        'salonNetIncome'
      )
    };
    const kpiOrder = getOverviewKPIOrder();
    const hasCustomKPIOrder = isOverviewKPIOrderCustomized(kpiOrder);
    const isOverviewKpiEdit = Boolean(uiState.overviewKpiEditMode);
    const orderedKPICardsHTML = kpiOrder
      .map(function (key) { return kpiCardsMap[key] || ''; })
      .join('');

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Tổng quan hoạt động tháng hiện tại</h2>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-primary btn-sm" data-goto-tab="daily">' + renderAppIcon('daily') + ' Ghi sổ</button>' +
      '    <button class="btn btn-outline btn-sm" data-goto-tab="payroll">' + renderAppIcon('payroll') + ' Xem bảng lương</button>' +
      '  </div>' +
      '</div>' +

      '<div class="overview-kpi-toolbar">' +
      '  <span class="small ' + (isOverviewKpiEdit ? 'text-primary fw-600' : 'text-light') + '">' +
      (isOverviewKpiEdit
        ? 'Đang bật sửa vị trí · Giữ 1 giây trên ô rồi kéo-thả'
        : 'Chạm xem chi tiết') +
      '</span>' +
      '  <div class="btn-group">' +
      '    <button type="button" id="overview-kpi-reset-btn" class="btn btn-xs btn-outline' +
      (hasCustomKPIOrder ? '' : ' hidden') +
      '" data-action="reset-overview-kpi-order">↺ Đặt lại</button>' +
      (isOverviewKpiEdit
        ? '<button type="button" class="btn btn-xs btn-outline" data-action="cancel-overview-kpi-edit">Hủy</button>' +
          '<button type="button" class="btn btn-xs btn-primary is-kpi-edit-btn-active" data-action="toggle-overview-kpi-edit">✓ Lưu vị trí</button>'
        : '<button type="button" class="btn btn-xs btn-outline" data-action="toggle-overview-kpi-edit">↕️ Sửa vị trí</button>') +
      '  </div>' +
      '</div>' +
      '<div id="overview-kpi-grid" class="grid kpi-grid mb-3' + (isOverviewKpiEdit ? ' is-kpi-edit-mode' : '') + '">' +
      orderedKPICardsHTML +
      '</div>' +

      '<div id="overview-monthly-chart-section" class="card mb-3 cal-swipeable" data-cal-type="overview-monthly-chart" data-page-size="' + (window.innerWidth < 480 ? 6 : 12) + '">' +
      buildOverviewMonthlyChartInnerHTML(allMonthlyData) +
      '</div>';

    requestAnimationFrame(function () {
      drawOverviewMonthlyChart();
    });
  }

  function getFilteredEmployeeRevenueLogs(empId, opts) {
    if (!empId) return [];
    const o = opts || {};
    const logsMap =
      state && state.settings && state.settings.empRevenueUpdateLogs && typeof state.settings.empRevenueUpdateLogs === 'object'
        ? state.settings.empRevenueUpdateLogs
        : {};
    const rawLogs = Array.isArray(logsMap[empId]) ? logsMap[empId] : [];
    const nowMs = Date.now();
    const minAgeMs = Number(o.minAgeMs) > 0 ? Number(o.minAgeMs) : 0;
    const sDate = typeof o.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.startDate) ? o.startDate : '';
    const eDate = typeof o.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.endDate) ? o.endDate : '';

    return rawLogs.filter(function (log) {
      if (!log) return false;
      if (sDate && eDate && log.date && (log.date < sDate || log.date > eDate)) return false;
      if (minAgeMs > 0) {
        const createdMs = log.createdAt ? new Date(log.createdAt).getTime() : NaN;
        if (!Number.isFinite(createdMs) || nowMs - createdMs < minAgeMs) return false;
      }
      return true;
    });
  }

  function buildEmployeeRevenueUpdateHistoryHTML(empId, opts) {
    const o = opts || {};
    const validLogs = getFilteredEmployeeRevenueLogs(empId, o);
    if (!validLogs.length) {
      const emptyMsg =
        Number(o.minAgeMs) > 0
          ? 'Chưa có lịch sử cập nhật doanh thu hợp lệ (chỉ hiển thị sau 5 ngày kể từ lúc sửa).'
          : 'Chưa có lịch sử cập nhật doanh thu (các lần sửa trong vòng 10 phút đầu không ghi vào mục này).';
      return '<div class="small text-muted">' + emptyMsg + '</div>';
    }
    const visibleLogs = o.expanded ? validLogs : validLogs.slice(0, 1);
    return (
      '<div class="emp-rev-logs-list">' +
      visibleLogs
        .map(function (log) {
          if (!log) return '';
          const dt = log.createdAt ? new Date(log.createdAt) : null;
          const timeStr =
            dt && !isNaN(dt.getTime())
              ? (dt.getHours() < 10 ? '0' + dt.getHours() : String(dt.getHours())) +
                ':' +
                (dt.getMinutes() < 10 ? '0' + dt.getMinutes() : String(dt.getMinutes())) +
                ' ' +
                (dt.getDate() < 10 ? '0' + dt.getDate() : String(dt.getDate())) +
                '/' +
                (dt.getMonth() + 1 < 10 ? '0' + (dt.getMonth() + 1) : String(dt.getMonth() + 1)) +
                '/' +
                dt.getFullYear()
              : '';
          const workDateLabel = log.date ? utils.formatDateVN(log.date) : '—';
          const changesArr = Array.isArray(log.changes) ? log.changes : [];
          return (
            '<div class="emp-rev-log-row">' +
            '  <div class="emp-rev-log-meta">' +
            '    <span class="fw-600">Ngày ' + utils.escapeHTML(workDateLabel) + '</span>' +
            (timeStr ? '<span class="small text-muted">Sửa lúc ' + utils.escapeHTML(timeStr) + '</span>' : '') +
            '  </div>' +
            '  <div class="emp-rev-log-changes">' + utils.escapeHTML(changesArr.join(' · ') || 'Cập nhật số liệu') + '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function buildEmployeeInfoCardHTML(workingEmps) {
    const allEmps = Array.isArray(workingEmps) ? workingEmps : [];
    if (!allEmps.length) {
      return (
        '<div class="card mb-3">' +
        '  <div class="card-header"><h3 class="card-title">' + renderAppIcon('idcard') + ' Thông tin nhân viên</h3></div>' +
        '  <p class="small text-muted mb-0">Chưa có nhân viên đang làm việc.</p>' +
        '</div>'
      );
    }

    const selectedId = uiState.employeesSelectedInfoId || '';
    const emp = selectedId
      ? allEmps.find(function (e) { return e.id === selectedId; }) || null
      : null;

    const pickerHTML = allEmps
      .map(function (e) {
        const isSel = Boolean(emp && e.id === emp.id);
        return (
          '<button type="button" class="emp-info-pill' +
          (isSel ? ' is-selected' : '') +
          '" data-action="select-emp-info-profile" data-emp-id="' +
          utils.escapeHTML(e.id) +
          '">' +
          '<span>' + utils.escapeHTML(e.name) + '</span>' +
          (e.isHidden ? ' <span class="badge-resigned">Đã nghỉ việc</span>' : '') +
          '</button>'
        );
      })
      .join('');

    if (!emp) {
      return (
        '<div class="card mb-3">' +
        '  <div class="card-header">' +
        '    <div>' +
        '      <h3 class="card-title">' + renderAppIcon('idcard') + ' Thông tin nhân viên (' + allEmps.length + ')</h3>' +
        '      <div class="small text-muted">Bấm vào tên nhân viên để xem chi tiết hồ sơ, các kỳ lương trước, số sao xấu và tổng tip từng kỳ</div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="emp-info-picker">' +
        pickerHTML +
        '  </div>' +
        '</div>'
      );
    }

    const buildPeriodDetailLinesHTML = function (s, opts) {
      const safeSum = s || {};
      const excludeZus = Boolean(opts && opts.excludeZus);
      const totTip = Math.max(0, Math.trunc(Number(safeSum.totalTip) || 0));
      const paidTip = Math.max(0, Math.trunc(Number(safeSum.paidTip) || 0));
      const unpaidTip =
        safeSum.unpaidTip !== undefined
          ? Math.max(0, Math.trunc(Number(safeSum.unpaidTip) || 0))
          : Math.max(0, totTip - paidTip);
      const bVal = Math.max(0, Math.trunc(Number(safeSum.totalBonus) || 0));
      const rNet =
        safeSum.reviewNet !== undefined
          ? Math.trunc(Number(safeSum.reviewNet) || 0)
          : Math.trunc(Number(safeSum.reviewBonus) || 0) - Math.trunc(Number(safeSum.reviewPenalty) || 0);
      const showRevRow = calc.isReviewFeatureEnabled(state) || rNet !== 0;
      const revSal = Math.trunc(Number(safeSum.revenueSalary) || 0);
      const penVal = Math.max(0, Math.trunc(Number(safeSum.totalPenalty) || 0));
      const advVal = Math.max(0, Math.trunc(Number(safeSum.totalAdvance) || 0));
      const zusVal = Math.max(0, Math.trunc(Number(safeSum.totalZus) || 0));
      const displayNetPay = excludeZus
        ? revSal + unpaidTip + bVal + rNet - penVal - advVal
        : Math.trunc(Number(safeSum.netPay) || 0);

      const zusLabel =
        safeSum && safeSum.isSnapshot && typeof safeSum.zusLabel === 'string' && safeSum.zusLabel.trim()
          ? safeSum.zusLabel.trim()
          : calc.getZusLabel(state);
      return (
        '<div class="summary-line"><span>Kỳ lương</span><strong>' + utils.formatDateVN(safeSum.startDate) + ' – ' + utils.formatDateVN(safeSum.endDate) + ' ' + statusBadgeHTML(safeSum.status || 'open') + '</strong></div>' +
        '<div class="summary-line"><span>Doanh thu</span><strong class="money">' + utils.formatPLN(safeSum.totalRevenue || 0, true) + '</strong></div>' +
        '<div class="summary-line"><span>Lương theo doanh thu</span><strong class="money text-primary">' + utils.formatPLN(revSal, true) + '</strong></div>' +
        '<div class="summary-line"><span>Tiền thưởng</span><strong class="money ' + (bVal > 0 ? 'text-success' : 'text-muted') + '">' + (bVal > 0 ? '+' + utils.formatPLN(bVal, true) : '0') + '</strong></div>' +
        (showRevRow
          ? '<div class="summary-line"><span>Thưởng/Phạt ĐG sao</span><strong class="money ' + (rNet > 0 ? 'text-success' : rNet < 0 ? 'text-danger' : 'text-muted') + '">' + (rNet !== 0 ? utils.formatSignedPLN(rNet, true) : '0') + '</strong></div>'
          : '') +
        '<div class="summary-line"><span>Tip chưa trả / Tổng tip</span><strong class="money text-success">' + utils.formatPLN(unpaidTip, false) + ' / ' + utils.formatPLN(totTip, false) + '</strong></div>' +
        '<div class="summary-line"><span>Tạm ứng</span><strong class="money text-warning">-' + utils.formatPLN(advVal, true) + '</strong></div>' +
        (!excludeZus
          ? '<div class="summary-line"><span>' + utils.escapeHTML(zusLabel) + ' (chi hộ)</span><strong class="money text-warning">-' + utils.formatPLN(zusVal, true) + '</strong></div>'
          : '') +
        (function () {
          if (safeSum && safeSum.isSnapshot) return '';
          const attStat = summarizeEmployeeAttendancePeriod(emp.id, safeSum.startDate, safeSum.endDate);
          return (
            '<div class="summary-line"><span>Chấm công</span><strong>' +
            '<span style="color:#2563eb;">👍 ' + attStat.likeDays + '</span> · ' +
            '<span style="color:#dc2626;">👎 ' + attStat.dislikeDays + '</span>' +
            '</strong></div>'
          );
        })() +
        '<div class="summary-line total"><span>Thực lãnh</span><strong class="money text-danger">' + utils.formatPLN(displayNetPay, true) + '</strong></div>'
      );
    };

    const formatMonthTitle = function (startISO, endISO) {
      const ref = endISO || startISO || '';
      const m = ref.match(/^(\d{4})-(\d{2})-\d{2}$/);
      if (m) return 'Tháng ' + parseInt(m[2], 10) + '/' + m[1];
      return utils.formatDateVN(startISO) + ' – ' + utils.formatDateVN(endISO);
    };

    const activeSum = calc.getActivePeriodSummary(emp, state);
    const pastOpts = buildEmployeePastPeriodOptions(emp).filter(function (o) {
      return o.hasData || o.snapshot;
    });
    const pastSummaries = pastOpts.map(function (o) {
      const sum = o.snapshot
        ? getPeriodSummaryForRange(emp, o.startDate, o.endDate)
        : calc.calculateEmployeePayroll(emp, o.startDate, o.endDate, state);
      return { opt: o, sum: sum };
    });

    const pastPeriodsHTML = pastSummaries.length
      ? pastSummaries
          .map(function (item) {
            const s = item.sum;
            const isPastOpen = uiState.empInfoExpandedPastKey === item.opt.key;
            const monthTitle = formatMonthTitle(item.opt.startDate, item.opt.endDate);
            return (
              '<div class="emp-info-past-item">' +
              '  <button type="button" class="emp-info-past-row' +
              (isPastOpen ? ' is-open' : '') +
              '" data-action="toggle-emp-info-past-period" data-period-key="' +
              utils.escapeHTML(item.opt.key) +
              '">' +
              '    <span class="fw-600">' + utils.escapeHTML(monthTitle) + '</span>' +
              '    <span class="emp-info-past-right">' +
              '      <strong class="money text-danger">' + utils.formatPLN(s.netPay || 0, true) + '</strong>' +
              '      <span class="small text-muted">' + (isPastOpen ? '▲' : '▼') + '</span>' +
              '    </span>' +
              '  </button>' +
              (isPastOpen
                ? '<div class="emp-info-past-detail">' + buildPeriodDetailLinesHTML(s) + '</div>'
                : '') +
              '</div>'
            );
          })
          .join('')
      : '<div class="small text-muted">Chưa có dữ liệu kỳ lương trước.</div>';

    const allPeriodRanges = [
      {
        label: 'Kỳ hiện tại (' + utils.formatDateVN(emp.periodStart).slice(0, 5) + '–' + utils.formatDateVN(emp.periodEnd).slice(0, 5) + ')',
        startDate: emp.periodStart,
        endDate: emp.periodEnd,
        sum: activeSum
      }
    ].concat(
      pastSummaries.map(function (item) {
        return {
          label: formatMonthTitle(item.opt.startDate, item.opt.endDate),
          startDate: item.opt.startDate,
          endDate: item.opt.endDate,
          sum: item.sum
        };
      })
    );

    const badStarsHTML = allPeriodRanges
      .map(function (p) {
        const ratingsInPeriod = (state.ratings || []).filter(function (r) {
          return r && r.employeeId === emp.id && r.date && utils.isDateInRange(r.date, p.startDate, p.endDate);
        });
        let c1 = 0;
        let c2 = 0;
        let c3 = 0;
        ratingsInPeriod.forEach(function (r) {
          const st = Math.trunc(Number(r.stars) || 0);
          if (st === 1) c1++;
          else if (st === 2) c2++;
          else if (st === 3) c3++;
        });
        const badTotal = c1 + c2 + c3;
        const parts = [];
        if (c1 > 0) parts.push('1★×' + c1);
        if (c2 > 0) parts.push('2★×' + c2);
        if (c3 > 0) parts.push('3★×' + c3);
        return (
          '<div class="summary-line">' +
          '  <span>' + utils.escapeHTML(p.label) + '</span>' +
          '  <span class="' + (badTotal > 0 ? 'text-danger fw-600' : 'text-muted') + '">' +
          badTotal +
          ' lần' +
          (parts.length ? ' (' + parts.join(', ') + ')' : '') +
          '</span>' +
          '</div>'
        );
      })
      .join('');

    const tipsPerPeriodHTML = allPeriodRanges
      .map(function (p) {
        const s = p.sum;
        const tot = Math.max(0, Math.trunc(Number(s.totalTip) || 0));
        const paid = Math.max(0, Math.trunc(Number(s.paidTip) || 0));
        const unpaid =
          s.unpaidTip !== undefined
            ? Math.max(0, Math.trunc(Number(s.unpaidTip) || 0))
            : Math.max(0, tot - paid);
        return (
          '<div class="summary-line">' +
          '  <span>' +
          utils.escapeHTML(p.label) +
          (tot > 0
            ? ' <span class="small text-light">(Đã trả: ' +
              utils.formatPLN(paid, false) +
              ' · Chưa trả: ' +
              utils.formatPLN(unpaid, false) +
              ')</span>'
            : '') +
          '</span>' +
          '  <strong class="money ' + (tot > 0 ? 'text-success' : 'text-muted') + '">' +
          utils.formatPLN(tot, true) +
          '</strong>' +
          '</div>'
        );
      })
      .join('');

    const autoCode = emp.accessCode && /^\d{6}$/.test(String(emp.accessCode))
      ? String(emp.accessCode)
      : (App.supabaseSync ? App.supabaseSync.generate6DigitCode() : String(Math.floor(100000 + Math.random() * 900000)));
    if (!emp.accessCode) {
      emp.accessCode = autoCode;
    }
    const supaStaffMap =
      App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.ownerStaffByEmpId
        ? App.supabaseSync.authState.ownerStaffByEmpId
        : {};
    const empAccessEmail = String(emp.email || supaStaffMap[emp.id] || '').trim();
    const hasAccessEmail = Boolean(empAccessEmail && empAccessEmail.indexOf('@') !== -1);

    return (
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">' + renderAppIcon('idcard') + ' Thông tin nhân viên (' + allEmps.length + ')</h3>' +
      '      <div class="small text-muted">Bấm vào tên nhân viên để mở hoặc thu gọn chi tiết hồ sơ</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="emp-info-picker mb-2">' +
      pickerHTML +
      '  </div>' +
      '  <div class="grid grid-2">' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">1. Kỳ lương hiện tại — ' + utils.escapeHTML(emp.name) + (emp.isHidden ? ' <span class="badge-resigned">Đã nghỉ việc</span>' : '') + '</div>' +
      buildPeriodDetailLinesHTML(activeSum) +
      '    </div>' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">2. Các kỳ lương trước (' + pastSummaries.length + ')</div>' +
      '      <div class="emp-info-past-list">' +
      pastPeriodsHTML +
      '      </div>' +
      '    </div>' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">3. Số sao xấu từng kỳ (1–3★)</div>' +
      badStarsHTML +
      '    </div>' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">4. Tổng số tip từng kỳ</div>' +
      tipsPerPeriodHTML +
      '    </div>' +
      '  </div>' +
      '  <div class="payslip-summary-box mt-2">' +
      '    <button type="button" class="emp-cfg-accordion-btn" data-action="toggle-emp-info-rev-logs">' +
      '      <span class="fw-bold">5. Lịch sử cập nhật doanh thu</span>' +
      (function () {
        const cnt = getFilteredEmployeeRevenueLogs(emp.id, { startDate: emp.periodStart, endDate: emp.periodEnd }).length;
        if (cnt <= 1) return '';
        return '<span class="small text-muted">' + (uiState.empInfoRevLogsOpen ? '▲ Thu gọn' : '▼ Mở rộng (' + cnt + ')') + '</span>';
      })() +
      '    </button>' +
      '    <div class="mt-2">' +
      buildEmployeeRevenueUpdateHistoryHTML(emp.id, {
        startDate: emp.periodStart,
        endDate: emp.periodEnd,
        expanded: Boolean(uiState.empInfoRevLogsOpen)
      }) +
      '    </div>' +
      '  </div>' +
      '  <div class="payslip-summary-box mt-2">' +
      '    <div class="fw-bold mb-1">6. Tài khoản xem lương của nhân viên (' + utils.escapeHTML(emp.name) + ')</div>' +
      '    <div class="small text-muted mb-2">Nhân viên dùng Email + Mã kích hoạt 6 chữ số để đăng nhập xem bảng lương cá nhân (Chỉ xem).</div>' +
      '    <div class="emp-access-grid">' +
      '      <div class="form-group mb-0">' +
      '        <label class="form-label" for="emp-access-email-input">Email nhân viên</label>' +
      '        <input id="emp-access-email-input" type="email" class="input" placeholder="nhanvien@example.com" value="' + utils.escapeHTML(empAccessEmail) + '" />' +
      '      </div>' +
      '      <div class="form-group mb-0">' +
      '        <label class="form-label" for="emp-access-code-input">Mã kích hoạt (6 chữ số)</label>' +
      '        <div class="emp-code-inline-row">' +
      '          <input id="emp-access-code-input" type="text" inputmode="numeric" maxlength="6" class="input emp-access-code-half" readonly value="' + utils.escapeHTML(autoCode) + '" />' +
      '          <button type="button" class="btn btn-outline btn-sm emp-access-btn-compact" data-action="rotate-emp-access" data-emp-id="' + utils.escapeHTML(emp.id) + '">Đổi mã mới</button>' +
      '        </div>' +
      '      </div>' +
      '      <div class="btn-group emp-access-actions emp-access-actions-3row">' +
      '        <button type="button" class="btn btn-outline btn-sm emp-access-btn-compact" data-action="copy-emp-access" data-emp-id="' + utils.escapeHTML(emp.id) + '">Copy</button>' +
      '        <button type="button" class="btn btn-primary btn-sm emp-access-btn-wide" data-action="save-emp-access" data-emp-id="' + utils.escapeHTML(emp.id) + '">Lưu và cấp mã</button>' +
      '        <button type="button" id="btn-delete-emp-access" class="btn btn-sm emp-access-btn-wide ' + (hasAccessEmail ? 'btn-danger' : 'btn-outline emp-btn-disabled-grey') + '" data-action="delete-emp-access" data-emp-id="' + utils.escapeHTML(emp.id) + '"' + (hasAccessEmail ? '' : ' disabled') + '>Xóa tài khoản</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="emp-settings-detail-footer">' +
      '      <button type="button" class="btn btn-outline btn-sm" data-action="collapse-emp-info-profile">▲ Thu gọn</button>' +
      '      <button type="button" class="btn btn-primary btn-sm" data-action="save-emp-access" data-emp-id="' + utils.escapeHTML(emp.id) + '">💾 Lưu</button>' +
      '    </div>' +
      '  </div>' +
      '</div>'
    );
  }

  function getEmployeeStarCounts(employeeId, startDate, endDate) {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 };
    if (!employeeId || !startDate || !endDate) return counts;
    const empRatings = (state && Array.isArray(state.ratings) ? state.ratings : []).filter(function (r) {
      return r && r.employeeId === employeeId && r.date && utils.isDateInRange(r.date, startDate, endDate);
    });
    empRatings.forEach(function (r) {
      const st = Math.trunc(Number(r.stars) || 0);
      if (st >= 1 && st <= 5) {
        counts[st]++;
        counts.total++;
      }
    });
    return counts;
  }

  function buildEmployeeMonthlyBadStarsHTML(empId) {
    if (!empId) return '<div class="small text-muted">Chưa có sao xấu nào.</div>';
    const ratings = Array.isArray(state && state.ratings) ? state.ratings : [];
    const byMonth = {};
    ratings.forEach(function (r) {
      if (!r || r.employeeId !== empId || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return;
      const st = Math.trunc(Number(r.stars) || 0);
      if (st < 1 || st > 3) return;
      const ym = r.date.slice(0, 7);
      if (!byMonth[ym]) byMonth[ym] = { c1: 0, c2: 0, c3: 0, total: 0 };
      if (st === 1) byMonth[ym].c1++;
      else if (st === 2) byMonth[ym].c2++;
      else if (st === 3) byMonth[ym].c3++;
      byMonth[ym].total++;
    });
    const months = Object.keys(byMonth).sort(function (a, b) {
      return b.localeCompare(a);
    });
    if (!months.length) {
      return '<div class="small text-muted">Chưa có sao xấu nào.</div>';
    }
    return months
      .map(function (ym) {
        const m = byMonth[ym];
        const parts = [];
        if (m.c1 > 0) parts.push('1★×' + m.c1);
        if (m.c2 > 0) parts.push('2★×' + m.c2);
        if (m.c3 > 0) parts.push('3★×' + m.c3);
        const ymParts = ym.split('-');
        const label = 'Tháng ' + parseInt(ymParts[1], 10) + '/' + ymParts[0];
        return (
          '<div class="summary-line">' +
          '  <span>' + utils.escapeHTML(label) + '</span>' +
          '  <span class="text-danger fw-600">' + m.total + ' lần' + (parts.length ? ' (' + parts.join(', ') + ')' : '') + '</span>' +
          '</div>'
        );
      })
      .join('');
  }

  function buildEmployeeMonthlyRatingsGridHTML(empId) {
    if (!empId) return '<div class="small text-muted">Chưa có đánh giá nào.</div>';
    const ratings = Array.isArray(state && state.ratings) ? state.ratings : [];
    const byMonth = {};
    ratings.forEach(function (r) {
      if (!r || r.employeeId !== empId || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return;
      const st = Math.trunc(Number(r.stars) || 0);
      if (st < 1 || st > 5) return;
      const ym = r.date.slice(0, 7);
      if (!byMonth[ym]) byMonth[ym] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 };
      byMonth[ym][st]++;
      byMonth[ym].total++;
    });
    const months = Object.keys(byMonth)
      .sort(function (a, b) { return b.localeCompare(a); })
      .slice(0, 12);
    if (!months.length) {
      return '<div class="small text-muted">Chưa có đánh giá nào.</div>';
    }
    return (
      '<div class="emp-rating-months-grid">' +
      months
        .map(function (ym) {
          const m = byMonth[ym];
          const ymParts = ym.split('-');
          const monthLabel = 'Tháng ' + parseInt(ymParts[1], 10) + '/' + ymParts[0];
          const starsListHTML = [5, 4, 3, 2, 1]
            .filter(function (st) { return m[st] > 0; })
            .map(function (st) {
              const cls = st >= 4 ? 'text-success' : st === 3 ? 'text-warning' : 'text-danger';
              return '<span class="emp-rating-month-chip ' + cls + '">' + st + '★×' + m[st] + '</span>';
            })
            .join('');
          return (
            '<div class="emp-rating-month-card">' +
            '  <div class="emp-rating-month-title">' + utils.escapeHTML(monthLabel) + '</div>' +
            '  <div class="emp-rating-month-chips">' + (starsListHTML || '<span class="text-muted small">0</span>') + '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function buildEmployeeSalaryHistoryHTML(emp) {
    if (!emp || !emp.id) return '<div class="small text-muted">Chưa có dữ liệu kỳ lương.</div>';
    const items = [];
    const seenKeys = new Set();
    const activeSum = calc.getActivePeriodSummary(emp, state);
    if (activeSum && activeSum.startDate && activeSum.endDate) {
      seenKeys.add(activeSum.startDate + '_' + activeSum.endDate);
      items.push(activeSum);
    }
    const pastOpts = buildEmployeePastPeriodOptions(emp).filter(function (o) {
      return o && (o.hasData || o.snapshot);
    });
    pastOpts.forEach(function (o) {
      const k = o.startDate + '_' + o.endDate;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      const sum = o.snapshot
        ? getPeriodSummaryForRange(emp, o.startDate, o.endDate)
        : calc.calculateEmployeePayroll(emp, o.startDate, o.endDate, state);
      if (sum) items.push(sum);
    });

    if (!items.length) {
      return '<div class="small text-muted">Chưa có dữ liệu kỳ lương.</div>';
    }
    return items
      .map(function (s) {
        const netPay = Math.trunc(Number(s && s.netPay) || 0);
        const zus = Math.max(0, Math.trunc(Number(s && s.totalZus) || 0));
        const salaryNoZus = netPay + zus;
        const rangeText =
          (s.startDate ? utils.formatDateVN(s.startDate) : '—') +
          ' – ' +
          (s.endDate ? utils.formatDateVN(s.endDate) : '—');
        return (
          '<div class="summary-line">' +
          '  <span>' + utils.escapeHTML(rangeText) + '</span>' +
          '  <strong class="money text-primary">' + utils.formatPLN(salaryNoZus, true) + '</strong>' +
          '</div>'
        );
      })
      .join('');
  }

  function buildEmployeeSettingsCardHTML(workingEmps) {
    const rawEmps = Array.isArray(workingEmps) ? workingEmps : [];
    const isReorderMode = Boolean(uiState.empReorderMode);
    let emps = rawEmps;
    if (isReorderMode && Array.isArray(uiState.empReorderDraftIds) && uiState.empReorderDraftIds.length) {
      const byId = {};
      rawEmps.forEach(function (e) { if (e && e.id) byId[e.id] = e; });
      const ordered = [];
      uiState.empReorderDraftIds.forEach(function (id) {
        if (byId[id]) {
          ordered.push(byId[id]);
          delete byId[id];
        }
      });
      rawEmps.forEach(function (e) {
        if (e && e.id && byId[e.id]) ordered.push(e);
      });
      emps = ordered;
    }

    const selectedCfgId = isReorderMode ? '' : (uiState.employeesConfigSelectedId || '');
    const selEmp = selectedCfgId
      ? emps.find(function (e) { return e && e.id === selectedCfgId; }) || null
      : null;

    const gridHTML = emps.length
      ? '<div id="emp-settings-grid" class="emp-settings-grid-3' + (isReorderMode ? ' is-reorder-mode' : '') + '">' +
        emps
          .map(function (emp, idx) {
            const isSel = Boolean(selEmp && emp.id === selEmp.id);
            const baseSal = Math.max(0, Math.trunc(Number(emp.baseSalary) || 0));
            return (
              '<div class="emp-settings-card-item' +
              (isSel ? ' is-selected' : '') +
              (isReorderMode ? ' is-draggable' : '') +
              '" data-emp-reorder-id="' + utils.escapeHTML(emp.id) + '">' +
              '  <button type="button" class="emp-settings-card-main"' +
              (isReorderMode ? '' : ' data-action="select-emp-settings-profile"') +
              ' data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
              '    <div class="emp-settings-card-top">' +
              '      <span class="emp-order-num">' + (idx + 1) + '</span>' +
              '      <span class="emp-settings-card-name">' + utils.escapeHTML(emp.name || 'Nhân viên') + '</span>' +
              (isReorderMode ? '<span class="emp-drag-handle" title="Nhấn giữ 1s để kéo đổi vị trí">⋮⋮</span>' : '') +
              '    </div>' +
              '    <div class="emp-settings-card-sub money">' + utils.formatPLN(baseSal, true) + '</div>' +
              '  </button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<p class="small text-muted mb-0">Chưa có nhân viên nào đang làm việc.</p>';

    let detailHTML = '';
    if (selEmp) {
      const supaStaffMap =
        App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.ownerStaffByEmpId
          ? App.supabaseSync.authState.ownerStaffByEmpId
          : {};
      const empAccessEmail = String(selEmp.email || supaStaffMap[selEmp.id] || '').trim();
      const hasCfgAccessEmail = Boolean(empAccessEmail && empAccessEmail.indexOf('@') !== -1);
      const autoCode =
        selEmp.accessCode && /^\d{6}$/.test(String(selEmp.accessCode))
          ? String(selEmp.accessCode)
          : (App.supabaseSync ? App.supabaseSync.generate6DigitCode() : String(Math.floor(100000 + Math.random() * 900000)));
      if (!selEmp.accessCode) selEmp.accessCode = autoCode;
      const baseSal = Math.max(0, Math.trunc(Number(selEmp.baseSalary) || 0));
      const zusLabel =
        calc && typeof calc.getZusLabel === 'function'
          ? calc.getZusLabel(state)
          : 'ZUS';
      const zusSalonVal = Math.max(0, Math.trunc(Number(selEmp.zusSalon) || 0));
      let zusEmpFromPeriod = 0;
      try {
        const activePeriodSum = calc.getActivePeriodSummary(selEmp, state);
        zusEmpFromPeriod = Math.max(0, Math.trunc(Number(activePeriodSum && activePeriodSum.totalZus) || 0));
      } catch (err) {
        zusEmpFromPeriod = Math.max(0, Math.trunc(Number(selEmp.zusEmployee) || 0));
      }
      const zusEmpVal = zusEmpFromPeriod;
      const zusTotalVal = zusSalonVal + zusEmpVal;
      const noteText = typeof selEmp.note === 'string' ? selEmp.note.trim() : '';
      const allowedSundaysOffVal =
        selEmp &&
        selEmp.allowedSundaysOff !== undefined &&
        selEmp.allowedSundaysOff !== null &&
        selEmp.allowedSundaysOff !== '' &&
        Number.isFinite(Number(selEmp.allowedSundaysOff))
          ? Math.max(0, Math.trunc(Number(selEmp.allowedSundaysOff)))
          : 2;
      const ratingsOpen = Boolean(uiState.empCfgRatingsOpen);
      const salaryHistOpen = Boolean(uiState.empCfgSalaryHistoryOpen);

      detailHTML =
        '<div class="emp-settings-detail-panel mt-3" data-emp-settings-detail="' + utils.escapeHTML(selEmp.id) + '">' +
        '  <div class="emp-settings-detail-head">' +
        '    <div class="fw-bold">Chi tiết nhân viên: ' + utils.escapeHTML(selEmp.name || '') + '</div>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="collapse-emp-settings-detail">▲ Thu gọn</button>' +
        '  </div>' +
        '  <div class="emp-settings-detail-grid">' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-name">Tên nhân viên *</label>' +
        '      <input id="emp-cfg-name" class="input" type="text" value="' + utils.escapeHTML(selEmp.name || '') + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-phone">Điện thoại (Đt)</label>' +
        '      <input id="emp-cfg-phone" class="input" type="tel" placeholder="Số điện thoại..." value="' + utils.escapeHTML(selEmp.phone || '') + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-base-salary">Lương cứng</label>' +
        '      <input id="emp-cfg-base-salary" class="input input-money" type="text" inputmode="numeric" placeholder="0" value="' + utils.formatPLN(baseSal) + '" />' +
        '    </div>' +
        '    <div class="emp-cfg-zus-row">' +
        '      <div class="form-group mb-0">' +
        '        <label class="form-label" for="emp-cfg-zus-salon">Salon</label>' +
        '        <input id="emp-cfg-zus-salon" class="input input-money" type="text" inputmode="numeric" placeholder="0" value="' + (zusSalonVal > 0 ? utils.formatPLN(zusSalonVal) : '') + '" />' +
        '      </div>' +
        '      <div class="form-group mb-0">' +
        '        <label class="form-label" for="emp-cfg-zus-employee">Nhân viên</label>' +
        '        <input id="emp-cfg-zus-employee" class="input input-money" type="text" inputmode="numeric" placeholder="0" value="' + (zusEmpVal > 0 ? utils.formatPLN(zusEmpVal) : '') + '" />' +
        '      </div>' +
        '      <div class="form-group mb-0">' +
        '        <div class="emp-cfg-zus-label-head">' +
        '          <label class="form-label mb-0">' + utils.escapeHTML(zusLabel) + '</label>' +
        '          <button type="button" class="btn btn-xs btn-outline emp-cfg-zus-edit-btn" data-action="edit-zus-label" title="Đổi tên mục ' + utils.escapeHTML(zusLabel) + '">✏️</button>' +
        '        </div>' +
        '        <input id="emp-cfg-zus-total" class="input input-money emp-cfg-zus-total-input" type="text" readonly tabindex="-1" value="' + utils.formatPLN(zusTotalVal) + '" />' +
        '      </div>' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-period-start">Từ ngày (kỳ tính lương)</label>' +
        '      <input id="emp-cfg-period-start" class="input" type="date" value="' + utils.escapeHTML(selEmp.periodStart || '') + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-period-end">Đến ngày (kỳ tính lương)</label>' +
        '      <input id="emp-cfg-period-end" class="input" type="date" value="' + utils.escapeHTML(selEmp.periodEnd || '') + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-start-work-date">Ngày bắt đầu làm việc</label>' +
        '      <input id="emp-cfg-start-work-date" class="input" type="date" value="' + utils.escapeHTML(selEmp.startWorkDate || '') + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-sundays-off">Số Chủ nhật được nghỉ / kỳ</label>' +
        '      <input id="emp-cfg-sundays-off" class="input" type="number" min="0" max="6" step="1" value="' + allowedSundaysOffVal + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-work-start">Giờ mở cửa riêng (24h, trống = theo salon)</label>' +
        '      <input id="emp-cfg-work-start" class="input" type="text" inputmode="numeric" maxlength="5" placeholder="09:00" value="' + utils.escapeHTML(normalizeTimeHHMM(selEmp.workStartTime)) + '" />' +
        '    </div>' +
        '    <div class="form-group mb-0">' +
        '      <label class="form-label" for="emp-cfg-work-end">Giờ tan ca riêng (24h, trống = theo salon)</label>' +
        '      <input id="emp-cfg-work-end" class="input" type="text" inputmode="numeric" maxlength="5" placeholder="19:00" value="' + utils.escapeHTML(normalizeTimeHHMM(selEmp.workEndTime)) + '" />' +
        '    </div>' +
        '  </div>' +
        '  <div class="emp-settings-sub-grid mt-2">' +
        '    <div class="payslip-summary-box">' +
        '      <button type="button" class="emp-cfg-accordion-btn" data-action="toggle-emp-cfg-ratings">' +
        '        <span class="fw-bold">⭐ Lịch sử đánh giá</span>' +
        '        <span class="small text-muted">' + (ratingsOpen ? '▲ Thu gọn' : '▼ Xem theo tháng') + '</span>' +
        '      </button>' +
        (ratingsOpen
          ? '<div class="mt-2">' + buildEmployeeMonthlyRatingsGridHTML(selEmp.id) + '</div>'
          : '') +
        '    </div>' +
        '    <div class="payslip-summary-box">' +
        '      <button type="button" class="emp-cfg-accordion-btn" data-action="toggle-emp-cfg-salary-history">' +
        '        <span class="fw-bold">💰 Lịch sử lương</span>' +
        '        <span class="small text-muted">' + (salaryHistOpen ? '▲ Thu gọn' : '▼ Xem các kỳ lương') + '</span>' +
        '      </button>' +
        (salaryHistOpen
          ? '<div class="mt-2">' + buildEmployeeSalaryHistoryHTML(selEmp) + '</div>'
          : '') +
        '    </div>' +
        '  </div>' +
        '  <div class="payslip-summary-box mt-2">' +
        '    <div class="fw-bold mb-1">Ghi chú</div>' +
        '    <button type="button" class="emp-cfg-note-btn" data-action="open-emp-cfg-note-modal" data-emp-id="' + utils.escapeHTML(selEmp.id) + '">' +
        (noteText
          ? '<span class="emp-cfg-note-preview">' + utils.escapeHTML(noteText) + '</span>'
          : '<span class="text-muted">Chưa có ghi chú — bấm để nhập/chỉnh sửa</span>') +
        '    </button>' +
        '  </div>' +
        '  <div class="payslip-summary-box mt-2">' +
        '    <div class="fw-bold mb-1">Email &amp; Mã kích hoạt</div>' +
        '    <div class="emp-access-grid">' +
        '      <div class="form-group mb-0">' +
        '        <label class="form-label" for="emp-cfg-email">Email</label>' +
        '        <input id="emp-cfg-email" type="email" class="input" placeholder="nhanvien@example.com" value="' + utils.escapeHTML(empAccessEmail) + '" />' +
        '      </div>' +
        '      <div class="form-group mb-0">' +
        '        <label class="form-label" for="emp-cfg-access-code">Mã kích hoạt (6 chữ số)</label>' +
        '        <div class="emp-code-inline-row">' +
        '          <input id="emp-cfg-access-code" type="text" inputmode="numeric" maxlength="6" class="input emp-access-code-half" readonly value="' + utils.escapeHTML(autoCode) + '" />' +
        '          <button type="button" class="btn btn-outline btn-sm emp-access-btn-compact" data-action="rotate-emp-cfg-access" data-emp-id="' + utils.escapeHTML(selEmp.id) + '">Đổi mã mới</button>' +
        '        </div>' +
        '      </div>' +
        '      <div class="btn-group emp-access-actions emp-access-actions-3row">' +
        '        <button type="button" class="btn btn-outline btn-sm emp-access-btn-compact" data-action="copy-emp-cfg-access" data-emp-id="' + utils.escapeHTML(selEmp.id) + '">Copy</button>' +
        '        <button type="button" class="btn btn-primary btn-sm emp-access-btn-wide" data-action="save-emp-cfg-access" data-emp-id="' + utils.escapeHTML(selEmp.id) + '">Lưu và cấp mã</button>' +
        '        <button type="button" id="btn-delete-emp-cfg-access" class="btn btn-sm emp-access-btn-wide ' + (hasCfgAccessEmail ? 'btn-danger' : 'btn-outline emp-btn-disabled-grey') + '" data-action="delete-emp-cfg-access" data-emp-id="' + utils.escapeHTML(selEmp.id) + '"' + (hasCfgAccessEmail ? '' : ' disabled') + '>Xóa tài khoản</button>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="emp-settings-detail-footer">' +
        '    <button type="button" class="btn btn-outline btn-sm" data-action="collapse-emp-settings-detail">▲ Thu gọn</button>' +
        '    <button type="button" class="btn btn-primary btn-sm" data-action="save-emp-settings-detail" data-emp-id="' + utils.escapeHTML(selEmp.id) + '">💾 Lưu</button>' +
        '  </div>' +
        '</div>';
    }

    const headerButtonsHTML = isReorderMode
      ? '<button type="button" class="btn btn-primary btn-sm" data-action="save-emp-reorder">💾 Lưu vị trí</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="cancel-emp-reorder">Hủy</button>'
      : '<button class="btn btn-outline btn-sm" id="btn-add-employee">➕ Thêm nhân viên</button>' +
        '<button class="btn btn-danger btn-sm" id="btn-delete-employee-modal"' + (emps.length <= 1 ? ' disabled' : '') + '>🗑️ Xóa nhân viên</button>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="toggle-emp-reorder-mode"' + (emps.length <= 1 ? ' disabled' : '') + '>↕️ Sửa vị trí</button>';

    return (
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">' + renderAppIcon('employees') + ' Cài đặt nhân viên (' + emps.length + ' người)</h3>' +
      '      <div class="small text-muted">' +
      (isReorderMode
        ? 'Nhấn giữ 1 giây vào ô nhân viên rồi kéo để đổi vị trí, sau đó bấm <strong>Lưu vị trí</strong>.'
        : 'Bấm vào từng nhân viên để xem và chỉnh sửa chi tiết hồ sơ, lương cứng, kỳ tính lương và mã kích hoạt.') +
      '</div>' +
      '    </div>' +
      '    <div class="btn-group">' +
      headerButtonsHTML +
      '    </div>' +
      '  </div>' +
      gridHTML +
      detailHTML +
      '</div>'
    );
  }

  function renderEmployees() {
    const rootEl = document.getElementById('view-employees');
    if (!rootEl) return;

    const workingEmps = getActiveEmployees();
    const resignedEmps = (state.employees || []).filter(function (e) { return Boolean(e.isHidden); });
    const summaries = workingEmps.map(function (emp) {
      return calc.getActivePeriodSummary(emp, state);
    });

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">' + renderAppIcon('employees') + ' Nhân viên</h2>' +
      '    <p class="page-desc">So sánh doanh thu, tình hình kỳ lương hiện tại và quản lý nhân sự (' + workingEmps.length + ' đang làm' + (resignedEmps.length ? ' · ' + resignedEmps.length + ' nghỉ việc' : '') + ')</p>' +
      '  </div>' +
      '</div>' +

      // Khối 1 (trên cùng): Tình hình kỳ lương hiện tại
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">Bảng lương kỳ hiện tại (' + workingEmps.length + ' nhân viên)</h3>' +
      '      <div class="small text-muted">Tổng hợp lương nhận, doanh thu, lương cứng và tổng hợp đánh giá (1–5 sao) trong kỳ</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead>' +
      '        <tr>' +
      '          <th>Tên nhân viên</th>' +
      '          <th class="text-right">Lương nhận</th>' +
      '          <th class="text-right">Doanh thu</th>' +
      '          <th class="text-right">Lương cứng</th>' +
      '          <th class="text-right">Đánh giá</th>' +
      '        </tr>' +
      '      </thead>' +
      '      <tbody>' +
      summaries
        .map(function (s) {
          const sc = getEmployeeStarCounts(s.employeeId, s.startDate, s.endDate);
          const ratingHTML =
            '<div class="emp-rating-summary">' +
            [5, 4, 3, 2, 1]
              .map(function (star) {
                const cnt = sc[star] || 0;
                let cls = 'text-muted';
                if (cnt > 0) {
                  if (star >= 4) cls = 'text-success fw-600';
                  else if (star === 3) cls = 'text-warning fw-600';
                  else cls = 'text-danger fw-600';
                }
                return '<span class="emp-rating-item ' + cls + '">' + star + '★: ' + cnt + '</span>';
              })
              .join('') +
            '</div>';
          return (
            '<tr>' +
            '  <td class="fw-bold">' + utils.escapeHTML(s.employeeName) + '</td>' +
            '  <td class="text-right money text-primary fw-600">' + utils.formatPLN(s.revenueSalary, true) + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(s.totalRevenue, true) + '</td>' +
            '  <td class="text-right money">' + utils.formatPLN(s.baseSalary, true) + '</td>' +
            '  <td class="text-right num">' + ratingHTML + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      buildEmployeeInfoCardHTML(workingEmps) +

      // Khối 2 (ở giữa): Biểu đồ so sánh doanh thu giữa các nhân viên trong tháng
      '<div id="overview-emp-chart-section" class="card mb-3 cal-swipeable" data-cal-type="overview-emp-chart">' +
      buildOverviewEmployeeChartInnerHTML(workingEmps) +
      '</div>' +

      // Khối 3: Cài đặt nhân viên & Nhân viên nghỉ việc
      buildEmployeeSettingsCardHTML(workingEmps) +

      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">' + renderAppIcon('logout') + ' Nhân viên nghỉ việc (' + resignedEmps.length + ' người)</h3>' +
      '      <div class="small text-muted">Toàn bộ dữ liệu thu chi, doanh thu salon và lịch sử làm việc được giữ nguyên. Mức lương cài đặt bị khóa khi đang nghỉ việc để tránh sai lệch số liệu cũ; bấm <strong>Khôi phục</strong> để mở lại quyền chỉnh sửa.</div>' +
      '    </div>' +
      '  </div>' +
      (resignedEmps.length === 0
        ? '<p class="text-muted small mb-0">Chưa có nhân viên nào trong danh sách nghỉ việc.</p>'
        : (function () {
            const resignedExpanded = Boolean(uiState.resignedEmpsExpanded);
            const visibleResigned = resignedExpanded ? resignedEmps : resignedEmps.slice(0, 3);
            const hasMoreResigned = resignedEmps.length > 3;
            return (
              '<div class="table-wrap">' +
              '  <table class="data-table settings-emp-table">' +
              '    <thead><tr>' +
              '      <th>#</th>' +
              '      <th>Tên nhân viên</th>' +
              '      <th>Lương cứng (Đã khóa)</th>' +
              '      <th>Kỳ lương gần nhất</th>' +
              '      <th class="text-right">Thao tác</th>' +
              '    </tr></thead>' +
              '    <tbody>' +
              visibleResigned
                .map(function (emp, idx) {
                  return (
                    '<tr data-resigned-emp-row="' + utils.escapeHTML(emp.id) + '">' +
                    '  <td class="num text-muted">' + (idx + 1) + '</td>' +
                    '  <td><strong>' + utils.escapeHTML(emp.name) + '</strong> <span class="badge badge-neutral">Nghỉ việc</span></td>' +
                    '  <td><input class="input input-money" type="text" value="' + utils.formatPLN(emp.baseSalary) + '" disabled title="Mức lương bị khóa khi nhân viên đang nghỉ việc" /> <span class="small text-muted">🔒 Đã khóa</span></td>' +
                    '  <td class="small text-muted">' + utils.formatDateVN(emp.periodStart) + ' – ' + utils.formatDateVN(emp.periodEnd) + '</td>' +
                    '  <td class="text-right">' +
                    '    <div class="emp-resigned-actions-row">' +
                    '      <button type="button" class="btn btn-xs btn-outline" data-action="view-resigned-emp-info" data-emp-id="' + utils.escapeHTML(emp.id) + '">👁️ Xem thông tin</button>' +
                    '      <button type="button" class="btn btn-xs btn-outline" data-action="restore-resigned-emp" data-emp-id="' + utils.escapeHTML(emp.id) + '">↩️ Khôi phục</button>' +
                    '      <button type="button" class="btn btn-xs btn-danger" data-action="permanent-delete-emp" data-emp-id="' + utils.escapeHTML(emp.id) + '">🗑️ Xóa vĩnh viễn</button>' +
                    '    </div>' +
                    '  </td>' +
                    '</tr>'
                  );
                })
                .join('') +
              '    </tbody>' +
              '  </table>' +
              '</div>' +
              (hasMoreResigned
                ? '<div class="emp-resigned-toggle-wrap">' +
                  '  <button type="button" class="btn btn-xs btn-outline" data-action="toggle-resigned-expand">' +
                  (resignedExpanded
                    ? '▲ Thu gọn'
                    : '▼ Mở rộng (Xem thêm ' + (resignedEmps.length - 3) + ' người)') +
                  '  </button>' +
                  '</div>'
                : '')
            );
          })()) +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header" style="margin-bottom:0">' +
      '    <div>' +
      '      <h3 class="card-title">👤 Xem thử giao diện nhân viên</h3>' +
      '      <div class="small text-muted">Xem trước màn hình lương cá nhân khi nhân viên đăng nhập vào ứng dụng.</div>' +
      '    </div>' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="enter-employee-portal">👤 Xem thử giao diện nhân viên</button>' +
      '  </div>' +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
    const zusSalonInp = document.getElementById('emp-cfg-zus-salon');
    const zusEmpInp = document.getElementById('emp-cfg-zus-employee');
    const zusTotalInp = document.getElementById('emp-cfg-zus-total');
    if (zusSalonInp && zusEmpInp && zusTotalInp) {
      const updateZusTotalPreview = function () {
        const sRaw = String(zusSalonInp.value || '').trim();
        const eRaw = String(zusEmpInp.value || '').trim();
        const sNum = sRaw === '' ? 0 : utils.parsePLN(sRaw, false);
        const eNum = eRaw === '' ? 0 : utils.parsePLN(eRaw, false);
        const safeSum =
          (Number.isFinite(sNum) && sNum > 0 ? Math.trunc(sNum) : 0) +
          (Number.isFinite(eNum) && eNum > 0 ? Math.trunc(eNum) : 0);
        zusTotalInp.value = utils.formatPLN(safeSum);
      };
      zusSalonInp.addEventListener('input', updateZusTotalPreview);
      zusEmpInp.addEventListener('input', updateZusTotalPreview);
    }
    const bindAccessDeleteToggle = function (inputId, btnId) {
      const inp = document.getElementById(inputId);
      const btn = document.getElementById(btnId);
      if (!inp || !btn) return;
      const syncBtn = function () {
        const val = String(inp.value || '').trim();
        const ok = Boolean(val && val.indexOf('@') !== -1);
        btn.disabled = !ok;
        btn.classList.toggle('btn-danger', ok);
        btn.classList.toggle('btn-outline', !ok);
        btn.classList.toggle('emp-btn-disabled-grey', !ok);
      };
      inp.addEventListener('input', syncBtn);
      syncBtn();
    };
    bindAccessDeleteToggle('emp-access-email-input', 'btn-delete-emp-access');
    bindAccessDeleteToggle('emp-cfg-email', 'btn-delete-emp-cfg-access');
    requestAnimationFrame(drawOverviewEmployeeCharts);
    applyInspectLockToDom();
  }

  const OVERVIEW_KPI_ORDER_KEY = 'salon_overview_kpi_order_v1';
  const DEFAULT_OVERVIEW_KPI_ORDER = [
    'revenue',
    'bonus',
    'tip',
    'revenueSalary',
    'review',
    'advance',
    'ownerRemaining',
    'salonExpenses',
    'salonNetIncome'
  ];
  const SALON_KPI_ORDER_KEY = 'salon_finance_kpi_order_v1';
  const DEFAULT_SALON_KPI_ORDER = [
    'totalRevenue',
    'cashCollected',
    'employeeCost',
    'cardRevenue',
    'operatingExpenses',
    'netIncome'
  ];
  const kpiOrderCaches = {};

  function getSavedKPIOrder(storageKey, defaultOrder) {
    const fallback = Array.isArray(defaultOrder) ? defaultOrder : [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = [];
          parsed.forEach(function (k) {
            if (fallback.indexOf(k) !== -1 && valid.indexOf(k) === -1) {
              valid.push(k);
            }
          });
          fallback.forEach(function (k) {
            if (valid.indexOf(k) === -1) valid.push(k);
          });
          kpiOrderCaches[storageKey] = valid.slice();
          return valid;
        }
      }
    } catch (err) { /* ignore */ }
    if (Array.isArray(kpiOrderCaches[storageKey])) {
      return kpiOrderCaches[storageKey].slice();
    }
    return fallback.slice();
  }

  function saveKPIOrder(storageKey, order) {
    kpiOrderCaches[storageKey] = Array.isArray(order) ? order.slice() : null;
    try {
      localStorage.setItem(storageKey, JSON.stringify(order));
    } catch (err) { /* ignore */ }
  }

  function isKPIOrderCustomized(order, defaultOrder) {
    if (!Array.isArray(order) || !Array.isArray(defaultOrder) || order.length !== defaultOrder.length) return false;
    for (let i = 0; i < defaultOrder.length; i++) {
      if (order[i] !== defaultOrder[i]) return true;
    }
    return false;
  }

  function getOverviewKPIOrder() {
    return getSavedKPIOrder(OVERVIEW_KPI_ORDER_KEY, DEFAULT_OVERVIEW_KPI_ORDER);
  }

  function saveOverviewKPIOrder(order) {
    saveKPIOrder(OVERVIEW_KPI_ORDER_KEY, order);
  }

  function isOverviewKPIOrderCustomized(order) {
    return isKPIOrderCustomized(order, DEFAULT_OVERVIEW_KPI_ORDER);
  }

  function getSalonKPIOrder() {
    return getSavedKPIOrder(SALON_KPI_ORDER_KEY, DEFAULT_SALON_KPI_ORDER);
  }

  function saveSalonKPIOrder(order) {
    saveKPIOrder(SALON_KPI_ORDER_KEY, order);
  }

  function isSalonKPIOrderCustomized(order) {
    return isKPIOrderCustomized(order, DEFAULT_SALON_KPI_ORDER);
  }

  function kpiCard(label, value, sub, extraClass, kpiKey) {
    return (
      '<div class="kpi-card ' +
      (extraClass || '') +
      '"' +
      (kpiKey ? ' data-kpi-key="' + utils.escapeHTML(kpiKey) + '"' : '') +
      '>' +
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

  function buildSalonExpensesDetailModalHTML(sMonth, zusLabel) {
    const safeSum = sMonth || {};
    const expList = Array.isArray(safeSum.expenses) ? safeSum.expenses : [];
    const autoZusSupport = Math.max(0, Math.trunc(Number(safeSum.totalZusSalonSupport) || 0));
    const totalOpExp = Math.max(0, Math.trunc(Number(safeSum.totalOperatingExpenses) || 0));
    const safeZusLabel = typeof zusLabel === 'string' && zusLabel.trim() ? zusLabel.trim() : 'ZUS';

    const items = [];
    const rentIdx = expList.findIndex(function (it) {
      const n = it && typeof it.name === 'string' ? it.name.toLowerCase() : '';
      const id = it && typeof it.id === 'string' ? it.id : '';
      return n.indexOf('lokal') !== -1 || n.indexOf('tiền thuê') !== -1 || id.indexOf('exp_rent_') === 0;
    });

    expList.forEach(function (it, idx) {
      if (idx === rentIdx) {
        items.push({ name: 'Hỗ trợ ' + safeZusLabel + ' (Tự động)', amount: autoZusSupport, isAuto: true });
      }
      items.push({
        name: (it && it.name) || 'Khoản chi',
        amount: Math.max(0, Math.trunc(Number(it && it.amount) || 0)),
        isAuto: false
      });
    });
    if (rentIdx === -1) {
      items.unshift({ name: 'Hỗ trợ ' + safeZusLabel + ' (Tự động)', amount: autoZusSupport, isAuto: true });
    }

    const rowsHTML = items
      .map(function (it, idx) {
        return (
          '<div class="cash-history-item">' +
          '  <div class="cash-history-main">' +
          '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
          '    <span class="fw-600">' + utils.escapeHTML(it.name) + '</span>' +
          '  </div>' +
          '  <strong class="money ' + (it.amount > 0 ? 'text-danger' : 'text-muted') + '">' +
          (it.amount > 0 ? '-' + utils.formatPLN(it.amount, true) : '0') +
          '</strong>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="cash-history-list">' +
      (rowsHTML || '<div class="empty-state">Chưa có khoản chi phí vận hành nào.</div>') +
      '</div>' +
      '<div class="payslip-summary-box" style="margin-top:8px">' +
      '  <div class="summary-line"><span>Tổng chi phí vận hành</span><strong class="money text-danger" style="font-size:15px">-' +
      utils.formatPLN(totalOpExp, true) +
      '</strong></div>' +
      '</div>'
    );
  }

  function openSalonKPIDetailModal(kpiKey) {
    const todayParts = utils.todayISO().split('-');
    const year = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
    const month = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
    const monthLabel = month + '/' + year;
    let s = {
      year: year,
      month: month,
      monthKey: year + '-' + (month < 10 ? '0' + month : String(month)),
      employeeRows: [],
      totalSalonRevenue: 0,
      totalEmployeeRevenueSalary: 0,
      totalEmployeeBonus: 0,
      totalEmployeeReviewNet: 0,
      totalEmployeeCost: 0,
      expenses: [],
      totalZusSalonSupport: 0,
      totalOperatingExpenses: 0,
      salonNetIncome: 0
    };
    let fin = {
      cashCollections: [],
      cashCollectionCount: 0,
      totalCashCollected: 0,
      uncollectedSalonCash: 0,
      totalSalonCard: 0,
      cardDaysCount: 0
    };
    try {
      s = calc.calculateSalonMonthlySummary(year, month, state) || s;
      fin = calc.calculateSalonMonthlyFinanceStats(year, month, state) || fin;
    } catch (err) { /* safe fallback */ }

    const empRows = Array.isArray(s.employeeRows) ? s.employeeRows : [];
    const zusLabel = calc.getZusLabel(state);

    if (kpiKey === 'totalRevenue') {
      const rowsHTML = empRows
        .map(function (r, idx) {
          const rev = Math.max(0, Math.trunc(Number(r && r.revenue) || 0));
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <span class="fw-600">' + utils.escapeHTML((r && r.employeeName) || 'Nhân viên') +
            (r && r.isResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') + '</span>' +
            '    <span class="small text-muted">(' + Math.max(0, Math.trunc(Number(r && r.workingDays) || 0)) + ' ngày)</span>' +
            '  </div>' +
            '  <strong class="money ' + (rev > 0 ? 'text-primary' : 'text-muted') + '">' + utils.formatPLN(rev, true) + '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '💰 Tổng thu nhập làm được — Tháng ' + monthLabel,
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có dữ liệu doanh thu nhân viên trong tháng ' + monthLabel + '.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line total"><span>Tổng thu nhập làm được</span><strong class="money text-primary">' +
          utils.formatPLN(Math.max(0, Math.trunc(Number(s.totalSalonRevenue) || 0)), true) +
          '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'employeeCost') {
      const rowsHTML = empRows
        .map(function (r) {
          const revSal = Math.max(0, Math.trunc(Number(r && r.revenueSalary) || 0));
          const bonusTot = Math.trunc(Number(r && r.totalBonus) || 0);
          const payout = Math.max(0, Math.trunc(Number(r && r.totalPayout) || 0));
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML((r && r.employeeName) || 'Nhân viên') +
            (r && r.isResigned ? ' <span class="badge badge-neutral">Nghỉ</span>' : '') + '</td>' +
            '  <td class="text-right money">' + utils.formatPLN(revSal, true) + '</td>' +
            '  <td class="text-right money ' + (bonusTot > 0 ? 'text-success' : bonusTot < 0 ? 'text-danger' : 'text-muted') + '">' +
            (bonusTot !== 0 ? utils.formatSignedPLN(bonusTot, true) : '0') + '</td>' +
            '  <td class="text-right money fw-bold text-danger">-' + utils.formatPLN(payout, true) + '</td>' +
            '</tr>'
          );
        })
        .join('');

      openModal({
        title: '👥 Tổng chi trả nhân viên — Tháng ' + monthLabel,
        bodyHTML:
          (empRows.length
            ? '<div class="table-wrap"><table class="data-table">' +
              '  <thead><tr><th>Nhân viên</th><th class="text-right">Lương DT</th><th class="text-right">Thưởng/ĐG</th><th class="text-right">Tổng chi trả</th></tr></thead>' +
              '  <tbody>' + rowsHTML + '</tbody>' +
              '</table></div>'
            : '<div class="empty-state">Chưa có dữ liệu chi trả nhân viên trong tháng ' + monthLabel + '.</div>') +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Tổng lương theo DT</span><strong class="money">' + utils.formatPLN(Math.max(0, Math.trunc(Number(s.totalEmployeeRevenueSalary) || 0)), true) + '</strong></div>' +
          '  <div class="summary-line"><span>Tổng thưởng &amp; ĐG sao</span><strong class="money">' + (s.totalEmployeeBonus ? utils.formatSignedPLN(s.totalEmployeeBonus, true) : '0') + '</strong></div>' +
          '  <div class="summary-line total"><span>Tổng chi trả nhân viên</span><strong class="money text-danger">-' + utils.formatPLN(Math.max(0, Math.trunc(Number(s.totalEmployeeCost) || 0)), true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'operatingExpenses') {
      openModal({
        title: '🧾 Chi phí vận hành salon — Tháng ' + monthLabel,
        bodyHTML: buildSalonExpensesDetailModalHTML(s, zusLabel),
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'cashCollected') {
      const collections = Array.isArray(fin.cashCollections) ? fin.cashCollections : [];
      const rowsHTML = collections
        .map(function (rec, idx) {
          const entryText = formatCashCollectionEntryText(rec, s.monthKey);
          const amt = Math.max(0, Math.trunc(Number(rec && rec.totalAmount) || 0));
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <span class="fw-600">' + utils.escapeHTML(entryText) + '</span>' +
            '  </div>' +
            '  <strong class="money text-success">+' + utils.formatPLN(amt, true) + '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '💵 Lịch sử thu tiền mặt — Tháng ' + monthLabel,
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có lần thu tiền mặt nào trong tháng ' + monthLabel + '.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Số lần thu trong tháng</span><strong>' + Math.max(0, Math.trunc(Number(fin.cashCollectionCount) || 0)) + ' lần</strong></div>' +
          ((fin.uncollectedSalonCash || 0) > 0
            ? '  <div class="summary-line"><span>Tiền mặt trên lịch chưa thu</span><strong class="money text-warning">' + utils.formatPLN(fin.uncollectedSalonCash, true) + '</strong></div>'
            : '') +
          '  <div class="summary-line total"><span>Tổng tiền mặt đã thu</span><strong class="money text-success">' + utils.formatPLN(Math.max(0, Math.trunc(Number(fin.totalCashCollected) || 0)), true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'cardRevenue') {
      const ymPrefix = s.monthKey + '-';
      const financeMap =
        state && state.salonDailyFinance && typeof state.salonDailyFinance === 'object'
          ? state.salonDailyFinance
          : {};
      const cardDays = Object.keys(financeMap)
        .filter(function (iso) {
          if (!iso || !iso.startsWith(ymPrefix)) return false;
          const rec = financeMap[iso];
          return rec && Math.trunc(Number(rec.card) || 0) > 0;
        })
        .sort()
        .map(function (iso) {
          return {
            date: iso,
            card: Math.max(0, Math.trunc(Number(financeMap[iso].card) || 0))
          };
        });

      const tableRowsHTML = cardDays
        .map(function (row) {
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML(utils.formatDateVN(row.date)) + '</td>' +
            '  <td class="text-right money fw-bold text-success">+' + utils.formatPLN(row.card, true) + '</td>' +
            '</tr>'
          );
        })
        .join('');

      openModal({
        title: '💳 Lịch sử tiền thẻ theo ngày — Tháng ' + monthLabel,
        bodyHTML:
          (cardDays.length
            ? '<div class="table-wrap"><table class="data-table">' +
              '  <thead><tr><th>Ngày</th><th class="text-right">Tiền thẻ</th></tr></thead>' +
              '  <tbody>' + tableRowsHTML + '</tbody>' +
              '</table></div>'
            : '<div class="empty-state">Chưa có dữ liệu thanh toán thẻ nào trong tháng ' + monthLabel + '.</div>') +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Số ngày có tiền thẻ</span><strong>' + cardDays.length + ' ngày</strong></div>' +
          '  <div class="summary-line total"><span>Tổng tiền thẻ</span><strong class="money text-success">' + utils.formatPLN(Math.max(0, Math.trunc(Number(fin.totalSalonCard) || 0)), true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'netIncome') {
      const totalRev = Math.max(0, Math.trunc(Number(s.totalSalonRevenue) || 0));
      const totalEmp = Math.max(0, Math.trunc(Number(s.totalEmployeeCost) || 0));
      const totalOp = Math.max(0, Math.trunc(Number(s.totalOperatingExpenses) || 0));
      const netVal = Math.trunc(Number(s.salonNetIncome) || 0);
      const isProfit = netVal >= 0;

      openModal({
        title: '📊 Thu nhập tháng của salon — Tháng ' + monthLabel,
        bodyHTML:
          '<div class="payslip-summary-box">' +
          '  <div class="summary-line"><span>Tổng thu (Tổng thu nhập làm được)</span><strong class="money text-primary">+' + utils.formatPLN(totalRev, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Tổng chi (Chi trả nhân viên)</span><strong class="money text-danger">-' + utils.formatPLN(totalEmp, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Chi phí vận hành</span><strong class="money text-danger">-' + utils.formatPLN(totalOp, true) + '</strong></div>' +
          '  <div class="summary-line total"><span>Tổng thu - Tổng chi - Chi phí vận hành</span><strong class="money ' + (isProfit ? 'text-success' : 'text-danger') + '">' + utils.formatSignedPLN(netVal, true) + ' (' + (isProfit ? 'Lãi' : 'Lỗ') + ')</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
    }
  }

  function openOverviewKPIDetailModal(kpiKey) {
    const activeEmps = getActiveEmployees();
    const summaries = activeEmps.map(function (emp) {
      return calc.getActivePeriodSummary(emp, state);
    });

    const formatShortRange = function (startISO, endISO) {
      return utils.formatDateVN(startISO).slice(0, 5) + '–' + utils.formatDateVN(endISO).slice(0, 5);
    };

    if (kpiKey === 'revenue') {
      let totalRev = 0;
      let totalDays = 0;
      const rowsHTML = summaries
        .map(function (s, idx) {
          totalRev += s.totalRevenue || 0;
          totalDays += s.workingDays || 0;
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <div>' +
            '      <div class="fw-600">' + utils.escapeHTML(s.employeeName) + '</div>' +
            '      <div class="small text-light">' + (s.workingDays || 0) + ' ngày làm · Kỳ ' + utils.escapeHTML(formatShortRange(s.startDate, s.endDate)) + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <strong class="money text-primary">' + utils.formatPLN(s.totalRevenue || 0, true) + '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '📊 Chi tiết Tổng doanh thu',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Tổng ngày làm thực tế</span><strong>' + totalDays + ' ngày</strong></div>' +
          '  <div class="summary-line"><span>Tổng doanh thu</span><strong class="money text-primary" style="font-size:15px">' + utils.formatPLN(totalRev, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'tip') {
      let sumTotal = 0;
      let sumPaid = 0;
      let sumUnpaid = 0;
      const rowsHTML = summaries
        .map(function (s, idx) {
          const totalTip = s.totalTip || 0;
          const paidTip = s.paidTip || 0;
          const unpaidTip = s.unpaidTip !== undefined ? s.unpaidTip : Math.max(0, totalTip - paidTip);
          sumTotal += totalTip;
          sumPaid += paidTip;
          sumUnpaid += unpaidTip;
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <div>' +
            '      <div class="fw-600">' + utils.escapeHTML(s.employeeName) + '</div>' +
            '      <div class="small text-light">Đã trả: <span class="emp-tip-paid-amt">' + utils.formatPLN(paidTip, false) + '</span> · Chưa trả: <strong>' + utils.formatPLN(unpaidTip, false) + '</strong></div>' +
            '    </div>' +
            '  </div>' +
            '  <strong class="money text-success">+' + utils.formatPLN(totalTip, true) + '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '🪙 Chi tiết Tổng tiền tip (100% NV)',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Đã trả</span><strong class="money emp-tip-paid-amt">' + utils.formatPLN(sumPaid, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Còn chưa trả</span><strong class="money">' + utils.formatPLN(sumUnpaid, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Tổng tiền tip</span><strong class="money text-success" style="font-size:15px">+' + utils.formatPLN(sumTotal, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'bonus') {
      let sumBonus = 0;
      const rowsHTML = summaries
        .map(function (s, idx) {
          const bVal = Math.max(0, Math.trunc(Number(s.totalBonus) || 0));
          sumBonus += bVal;
          const bList = Array.isArray(s.bonuses) ? s.bonuses : [];
          const subText = bList.length
            ? bList
                .map(function (b) {
                  return (b.reason || b.note || 'Thưởng') + ': ' + utils.formatPLN(b.amount || 0, false);
                })
                .join(' · ')
            : 'Chưa có khoản thưởng';
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <div>' +
            '      <div class="fw-600">' + utils.escapeHTML(s.employeeName) + '</div>' +
            '      <div class="small text-light">' + utils.escapeHTML(subText) + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <strong class="money ' + (bVal > 0 ? 'text-danger' : 'text-muted') + '">' +
            (bVal > 0 ? '-' + utils.formatPLN(bVal, true) : '0') +
            '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '🎁 Chi tiết Tiền thưởng NV',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Tổng tiền thưởng NV</span><strong class="money text-danger" style="font-size:15px">-' + utils.formatPLN(sumBonus, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'revenueSalary') {
      const todayParts = utils.todayISO().split('-');
      const ovYear = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
      const ovMonth = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
      let sMonth = { employeeRows: [], totalEmployeeRevenueSalary: 0 };
      try {
        if (typeof calc.calculateSalonMonthlySummary === 'function') {
          sMonth = calc.calculateSalonMonthlySummary(ovYear, ovMonth, state) || sMonth;
        }
      } catch (err) { /* safe fallback */ }
      const empRows = Array.isArray(sMonth && sMonth.employeeRows) ? sMonth.employeeRows : [];
      let sumSal = 0;
      const rowsHTML = empRows
        .map(function (r, idx) {
          const sal = Math.max(0, Math.trunc(Number(r && r.revenueSalary) || 0));
          sumSal += sal;
          const modeText =
            r && r.formulaMode === 'split'
              ? 'Vượt ăn chia 50/50 (DT ' + utils.formatPLN((r && r.totalRevenue !== undefined ? r.totalRevenue : r && r.revenue) || 0, false) + ')'
              : 'Mốc lương cứng (' + utils.formatPLN((r && r.baseSalary) || 0, false) + ')';
          return (
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <div>' +
            '      <div class="fw-600">' + utils.escapeHTML((r && r.employeeName) || 'Nhân viên') + (r && r.isResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') + '</div>' +
            '      <div class="small text-light">' + utils.escapeHTML(modeText) + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <strong class="money text-danger">-' + utils.formatPLN(sal, true) + '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '💰 Chi tiết Tổng lương theo DT (Tháng ' + ovMonth + '/' + ovYear + ')',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Tổng trả lương</span><strong class="money text-danger" style="font-size:15px">-' + utils.formatPLN(sumSal, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'advance') {
      let sumAdv = 0;
      const rowsHTML = summaries
        .map(function (s, idx) {
          const advTotal = Math.max(0, Math.trunc(Number(s.totalAdvance) || 0));
          sumAdv += advTotal;
          const advList = Array.isArray(s.advances) ? s.advances : [];
          const subLines = advList.length
            ? advList
                .map(function (a) {
                  return (
                    '<div class="small text-light">' +
                    utils.escapeHTML(utils.formatDateVN(a.date)) +
                    (a.note ? ' · ' + utils.escapeHTML(a.note) : '') +
                    ': <strong class="text-warning">' +
                    utils.formatPLN(a.amount || 0, true) +
                    '</strong></div>'
                  );
                })
                .join('')
            : '<div class="small text-light">Chưa có khoản tạm ứng</div>';
          return (
            '<div class="cash-history-item" style="align-items:flex-start">' +
            '  <div class="cash-history-main" style="align-items:flex-start">' +
            '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
            '    <div>' +
            '      <div class="fw-600">' + utils.escapeHTML(s.employeeName) + '</div>' +
            subLines +
            '    </div>' +
            '  </div>' +
            '  <strong class="money ' + (advTotal > 0 ? 'text-warning' : 'text-muted') + '">' +
            utils.formatPLN(advTotal, true) +
            '</strong>' +
            '</div>'
          );
        })
        .join('');

      openModal({
        title: '💸 Chi tiết Tổng tạm ứng',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Tổng tạm ứng</span><strong class="money text-warning" style="font-size:15px">' + utils.formatPLN(sumAdv, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'review') {
      let sumReviewBonus = 0;
      let sumReviewPenalty = 0;
      let sumReviewNet = 0;
      let rewardedCount = 0;

      const formatStarSummary = function (ratingsArr) {
        if (!Array.isArray(ratingsArr) || !ratingsArr.length) return '';
        const counts = {};
        ratingsArr.forEach(function (r) {
          const st = Math.trunc(Number(r && r.stars) || 0);
          if (st >= 1 && st <= 5) counts[st] = (counts[st] || 0) + 1;
        });
        return [5, 4, 3, 2, 1]
          .filter(function (st) { return counts[st] > 0; })
          .map(function (st) { return st + '★×' + counts[st]; })
          .join(', ');
      };

      const itemRows = summaries.map(function (s) {
        const rBonus = Math.max(0, Math.trunc(Number(s.reviewBonus) || 0));
        const rPenalty = Math.max(0, Math.trunc(Number(s.reviewPenalty) || 0));
        const rNet = s.reviewNet !== undefined ? Math.trunc(Number(s.reviewNet) || 0) : rBonus - rPenalty;
        const starSummary = formatStarSummary(s.ratings);
        const ratingCount = Array.isArray(s.ratings) ? s.ratings.length : 0;

        sumReviewBonus += rBonus;
        sumReviewPenalty += rPenalty;
        sumReviewNet += rNet;
        if (rBonus > 0 && rNet > 0) rewardedCount++;

        let badgeHTML = '';
        let reasonText = '';
        let rightHTML = '';
        let sortGroup = 1;

        if (rBonus > 0 && rPenalty === 0) {
          sortGroup = 0;
          badgeHTML = '<span class="badge badge-paid" style="font-size:10px;padding:1px 6px">Được thưởng</span>';
          reasonText = starSummary ? 'Đánh giá: ' + starSummary : 'Không dính sao xấu trong kỳ';
          rightHTML = '<strong class="money text-success">+' + utils.formatPLN(rBonus, true) + '</strong>';
        } else if (rPenalty > 0 && rBonus === 0) {
          sortGroup = 2;
          badgeHTML = '<span class="badge badge-danger" style="font-size:10px;padding:1px 6px">Bị phạt</span>';
          reasonText =
            (s.badRatingCount ? s.badRatingCount + ' lần sao phạt' : 'Bị phạt đánh giá sao') +
            (starSummary ? ' · ' + starSummary : '');
          rightHTML = '<strong class="money text-danger">-' + utils.formatPLN(rPenalty, true) + '</strong>';
        } else if (rBonus > 0 && rPenalty > 0) {
          sortGroup = rNet > 0 ? 0 : 2;
          badgeHTML =
            rNet > 0
              ? '<span class="badge badge-paid" style="font-size:10px;padding:1px 6px">Được thưởng</span>'
              : '<span class="badge badge-danger" style="font-size:10px;padding:1px 6px">Không được thưởng</span>';
          reasonText =
            'Thưởng +' +
            utils.formatPLN(rBonus, false) +
            ' / Phạt -' +
            utils.formatPLN(rPenalty, false) +
            (starSummary ? ' · ' + starSummary : '');
          rightHTML =
            '<strong class="money ' +
            (rNet >= 0 ? 'text-success' : 'text-danger') +
            '">' +
            utils.formatSignedPLN(rNet, true) +
            '</strong>';
        } else {
          sortGroup = 1;
          badgeHTML = '<span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">Không được thưởng</span>';
          if (s.mode2BadRatingCount > 0) {
            reasonText = 'Dính ' + s.mode2BadRatingCount + ' lần sao xấu' + (starSummary ? ' (' + starSummary + ')' : '');
          } else if (ratingCount === 0) {
            reasonText = 'Chưa có đánh giá sao trong kỳ';
          } else {
            reasonText = 'Ghi nhận: ' + starSummary + ' (chưa đạt mức thưởng)';
          }
          rightHTML = '<strong class="money text-muted">0</strong>';
        }

        return {
          sortGroup: sortGroup,
          html:
            '<div class="cash-history-item">' +
            '  <div class="cash-history-main">' +
            '    <div>' +
            '      <div class="fw-600" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
            utils.escapeHTML(s.employeeName) +
            ' ' +
            badgeHTML +
            '      </div>' +
            '      <div class="small text-light">' + utils.escapeHTML(reasonText) + '</div>' +
            '    </div>' +
            '  </div>' +
            '  ' +
            rightHTML +
            '</div>'
        };
      });

      itemRows.sort(function (a, b) {
        return a.sortGroup - b.sortGroup;
      });

      const rowsHTML = itemRows.map(function (r) { return r.html; }).join('');

      openModal({
        title: '⭐ Chi tiết Thưởng/Phạt đánh giá sao',
        bodyHTML:
          '<div class="cash-history-list">' +
          (rowsHTML || '<div class="empty-state">Chưa có nhân viên.</div>') +
          '</div>' +
          '<div class="payslip-summary-box" style="margin-top:8px">' +
          '  <div class="summary-line"><span>Nhân viên được thưởng</span><strong>' + rewardedCount + ' / ' + summaries.length + ' NV</strong></div>' +
          '  <div class="summary-line"><span>Tổng thưởng đánh giá sao</span><strong class="money text-success">+' + utils.formatPLN(sumReviewBonus, true) + '</strong></div>' +
          (sumReviewPenalty > 0
            ? '  <div class="summary-line"><span>Tổng phạt đánh giá sao</span><strong class="money text-danger">-' + utils.formatPLN(sumReviewPenalty, true) + '</strong></div>'
            : '') +
          '  <div class="summary-line"><span>Ảnh hưởng chi phí chủ</span><strong class="money ' + (sumReviewNet > 0 ? 'text-danger' : 'text-success') + '" style="font-size:15px">' + (sumReviewNet !== 0 ? utils.formatSignedPLN(-sumReviewNet, true) : '0') + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'salonExpenses') {
      const todayParts = utils.todayISO().split('-');
      const ovYear = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
      const ovMonth = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
      let sMonth = { totalOperatingExpenses: 0, totalZusSalonSupport: 0, expenses: [] };
      try {
        sMonth = calc.calculateSalonMonthlySummary(ovYear, ovMonth, state) || sMonth;
      } catch (err) { /* safe fallback */ }
      const zusLabel =
        sMonth && sMonth.isSnapshot && typeof sMonth.zusLabel === 'string' && sMonth.zusLabel.trim()
          ? sMonth.zusLabel.trim()
          : (calc && typeof calc.getZusLabel === 'function' ? calc.getZusLabel(state) : 'ZUS');

      openModal({
        title: '🧾 Chi phí vận hành salon (Tháng ' + ovMonth + '/' + ovYear + ')',
        bodyHTML: buildSalonExpensesDetailModalHTML(sMonth, zusLabel),
        buttons: [
          {
            label: '🏪 Mở tab Salon',
            className: 'btn-outline',
            onClick: function (close) {
              close();
              switchTab('salon');
            }
          },
          { label: 'Đóng', className: 'btn-primary' }
        ]
      });
      return;
    }

    if (kpiKey === 'ownerRemaining') {
      const todayParts = utils.todayISO().split('-');
      const ovYear = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
      const ovMonth = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
      let sMonth = {
        totalOperatingExpenses: 0,
        totalEmployeeRevenueSalary: 0,
        totalEmployeeOtherBonus: 0,
        totalEmployeeReviewNet: 0
      };
      try {
        if (typeof calc.calculateSalonMonthlySummary === 'function') {
          sMonth = calc.calculateSalonMonthlySummary(ovYear, ovMonth, state) || sMonth;
        }
      } catch (err) { /* safe fallback */ }
      const opExpVal = Math.max(0, Math.trunc(Number(sMonth && sMonth.totalOperatingExpenses) || 0));
      const revSalExp = Math.max(0, Math.trunc(Number(sMonth && sMonth.totalEmployeeRevenueSalary) || 0));
      const bonusExp = Math.max(0, Math.trunc(Number(sMonth && sMonth.totalEmployeeOtherBonus) || 0));
      const reviewExp = Math.trunc(Number(sMonth && sMonth.totalEmployeeReviewNet) || 0);
      const totalExpVal = revSalExp + bonusExp + opExpVal + reviewExp;

      openModal({
        title: '💸 Chi tiết Tổng chi',
        bodyHTML:
          '<div class="payslip-summary-box">' +
          '  <div class="summary-line"><span>Tổng tiền lương</span><strong class="money text-danger">' + utils.formatPLN(revSalExp, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Tiền thưởng</span><strong class="money text-danger">' + utils.formatPLN(bonusExp, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Chi phí vận hành (Tháng ' + ovMonth + '/' + ovYear + ')</span><strong class="money text-danger">' + utils.formatPLN(opExpVal, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Thưởng đánh giá</span><strong class="money ' + (reviewExp > 0 ? 'text-danger' : reviewExp < 0 ? 'text-success' : 'text-muted') + '">' + (reviewExp !== 0 ? utils.formatSignedPLN(reviewExp, true) : '0') + '</strong></div>' +
          '  <div class="summary-line total"><span>Tổng chi</span><strong class="money text-success">' + utils.formatPLN(totalExpVal, true) + '</strong></div>' +
          '</div>',
        buttons: [{ label: 'Đóng', className: 'btn-primary' }]
      });
      return;
    }

    if (kpiKey === 'salonNetIncome') {
      const todayParts = utils.todayISO().split('-');
      const ovYear = Number(uiState.salonYear) || parseInt(todayParts[0], 10);
      const ovMonth = Number(uiState.salonMonth) || parseInt(todayParts[1], 10);
      let sMonth = {
        totalSalonRevenue: 0,
        totalEmployeeRevenueSalary: 0,
        totalEmployeeOtherBonus: 0,
        totalEmployeeBonus: 0,
        totalEmployeeReviewNet: 0,
        totalOperatingExpenses: 0,
        salonNetIncome: 0
      };
      try {
        sMonth = calc.calculateSalonMonthlySummary(ovYear, ovMonth, state) || sMonth;
      } catch (err) { /* safe fallback */ }
      const netVal = Math.trunc(Number(sMonth.salonNetIncome) || 0);
      const bonusAndReview =
        Math.trunc(Number(sMonth.totalEmployeeOtherBonus) || 0) +
        Math.trunc(Number(sMonth.totalEmployeeReviewNet) || 0);

      openModal({
        title: '🏪 Thu nhập tháng của salon (Tháng ' + ovMonth + '/' + ovYear + ')',
        bodyHTML:
          '<div class="payslip-summary-box">' +
          '  <div class="summary-line"><span>Tổng doanh thu</span><strong class="money text-primary">+' + utils.formatPLN(sMonth.totalSalonRevenue || 0, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Lương nhân viên</span><strong class="money text-danger">-' + utils.formatPLN(sMonth.totalEmployeeRevenueSalary || 0, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Thưởng và Đánh giá</span><strong class="money ' + (bonusAndReview > 0 ? 'text-danger' : bonusAndReview < 0 ? 'text-success' : 'text-muted') + '">' + (bonusAndReview !== 0 ? utils.formatSignedPLN(-bonusAndReview, true) : '0') + '</strong></div>' +
          '  <div class="summary-line"><span>Chi phí vận hành</span><strong class="money text-danger">-' + utils.formatPLN(sMonth.totalOperatingExpenses || 0, true) + '</strong></div>' +
          '  <div class="summary-line total salon-net-total-line"><span class="salon-net-total-label">THU NHẬP THÁNG</span><strong class="money salon-net-total-value" style="color:var(--indigo)">' + utils.formatSignedPLN(netVal, true) + '</strong></div>' +
          '</div>',
        buttons: [
          {
            label: '🏪 Mở tab Salon',
            className: 'btn-outline',
            onClick: function (close) {
              close();
              switchTab('salon');
            }
          },
          { label: 'Đóng', className: 'btn-primary' }
        ]
      });
    }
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
      '<th class="text-right">Số tiền</th>' +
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
    const safeDate =
      selectedDateISO && utils.parseISODate(selectedDateISO) ? selectedDateISO : utils.todayISO();
    const isClosed = isSalonClosedDay(safeDate);
    return (
      '<div class="salon-status-bar">' +
      '  <div class="salon-status-btns">' +
      '    <button type="button" class="btn btn-xs btn-outline btn-salon-status-toggle" data-action="set-salon-day-status" data-date="' +
      utils.escapeHTML(safeDate) +
      '" data-closed="' +
      (isClosed ? '0' : '1') +
      '">Đóng/Mở salon</button>' +
      '    <button type="button" class="btn btn-xs btn-outline btn-salon-manual-entry" data-action="open-manual-daily-entry-selected" data-date="' +
      utils.escapeHTML(safeDate) +
      '">✏️ Nhập thủ công</button>' +
      '  </div>' +
      '</div>'
    );
  }

  function getSalonDayFinance(dateISO) {
    const map = state && state.salonDailyFinance;
    const rec = map && typeof map === 'object' ? map[dateISO] : null;
    if (!rec || typeof rec !== 'object') {
      return { cash: null, card: null, cashCollected: false };
    }
    const cash =
      rec.cash !== null &&
      rec.cash !== undefined &&
      Number.isFinite(Number(rec.cash)) &&
      Math.trunc(Number(rec.cash)) > 0
        ? Math.trunc(Number(rec.cash))
        : null;
    const card =
      rec.card !== null &&
      rec.card !== undefined &&
      Number.isFinite(Number(rec.card)) &&
      Math.trunc(Number(rec.card)) > 0
        ? Math.trunc(Number(rec.card))
        : null;
    return {
      cash: cash,
      card: card,
      cashCollected: Boolean(rec.cashCollected && cash !== null)
    };
  }

  function formatCashCollectRangeLabel(dates) {
    const dayNums = [];
    (dates || []).forEach(function (iso) {
      if (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const d = parseInt(iso.slice(8, 10), 10);
        if (dayNums.indexOf(d) === -1) dayNums.push(d);
      }
    });
    dayNums.sort(function (a, b) { return a - b; });
    if (!dayNums.length) return '';
    if (dayNums.length === 1) return 'ngày ' + dayNums[0];

    const runs = [];
    let start = dayNums[0];
    let prev = dayNums[0];
    for (let i = 1; i < dayNums.length; i++) {
      if (dayNums[i] === prev + 1) {
        prev = dayNums[i];
      } else {
        runs.push({ start: start, end: prev });
        start = dayNums[i];
        prev = dayNums[i];
      }
    }
    runs.push({ start: start, end: prev });

    return (
      'ngày ' +
      runs
        .map(function (r) {
          return r.start === r.end ? String(r.start) : r.start + ' đến ' + r.end;
        })
        .join(', ')
    );
  }

  function formatCashCollectionEntryText(rec, monthKey) {
    const collectedDate = rec && rec.collectedDate ? rec.collectedDate : '';
    let dayPart = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(collectedDate)) {
      const d = parseInt(collectedDate.slice(8, 10), 10);
      const m = parseInt(collectedDate.slice(5, 7), 10);
      dayPart = collectedDate.slice(0, 7) === monthKey ? String(d) : d + '/' + m;
    } else {
      dayPart = '—';
    }
    const rangeLabel = formatCashCollectRangeLabel(rec && rec.dates ? rec.dates : []);
    const amountStr = utils.formatPLN(rec ? rec.totalAmount || 0 : 0, false);
    return 'Ngày ' + dayPart + ' thu ' + amountStr + (rangeLabel ? ' (' + rangeLabel + ')' : '');
  }

  function formatTipPaymentEntryText(rec, monthKey) {
    const paidDate = rec && rec.paidDate ? rec.paidDate : '';
    let dayPart = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(paidDate)) {
      const d = parseInt(paidDate.slice(8, 10), 10);
      const m = parseInt(paidDate.slice(5, 7), 10);
      dayPart = paidDate.slice(0, 7) === monthKey ? String(d) : d + '/' + m;
    } else {
      dayPart = '—';
    }
    const rangeLabel = formatCashCollectRangeLabel(rec && rec.dates ? rec.dates : []);
    const amountStr = utils.formatPLN(rec ? rec.totalAmount || 0 : 0, false);
    return 'Ngày ' + dayPart + ' trả tiền Tip ' + amountStr + (rangeLabel ? ' (' + rangeLabel + ')' : '');
  }

  function getPaidTipDatesSet(empId, ymPrefix) {
    const set = new Set();
    const records =
      state.empTipPayments && Array.isArray(state.empTipPayments[ymPrefix])
        ? state.empTipPayments[ymPrefix]
        : [];
    records.forEach(function (rec) {
      if (rec && rec.employeeId === empId && Array.isArray(rec.dates)) {
        rec.dates.forEach(function (d) { set.add(d); });
      }
    });
    return set;
  }

  function getEmployeePeriodTipStats(emp) {
    const periodSummary = calc.getActivePeriodSummary(emp, state);
    const periodTipTotal = Math.max(0, Math.trunc(Number(periodSummary && periodSummary.totalTip) || 0));
    const periodStart = emp.periodStart || '';
    const periodEnd = emp.periodEnd || '';
    const paidDateSet = new Set();
    if (state.empTipPayments && typeof state.empTipPayments === 'object') {
      Object.keys(state.empTipPayments).forEach(function (ymKey) {
        const arr = state.empTipPayments[ymKey];
        if (!Array.isArray(arr)) return;
        arr.forEach(function (rec) {
          if (rec && rec.employeeId === emp.id && Array.isArray(rec.dates)) {
            rec.dates.forEach(function (d) {
              if ((!periodStart || d >= periodStart) && (!periodEnd || d <= periodEnd)) {
                paidDateSet.add(d);
              }
            });
          }
        });
      });
    }
    const dayRows = (state.dailyEntries || [])
      .filter(function (e) {
        return (
          e.employeeId === emp.id &&
          e.date &&
          (!periodStart || e.date >= periodStart) &&
          (!periodEnd || e.date <= periodEnd) &&
          e.tip > 0
        );
      })
      .map(function (e) {
        const amount = Math.trunc(Number(e.tip) || 0);
        const isPaid = paidDateSet.has(e.date);
        return { date: e.date, amount: amount, isPaid: isPaid };
      })
      .sort(function (a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      });
    let paid = 0;
    dayRows.forEach(function (row) {
      if (row.isPaid) paid += row.amount;
    });
    const unpaid = Math.max(0, periodTipTotal - paid);
    return {
      total: periodTipTotal,
      paid: paid,
      unpaid: unpaid,
      dayRows: dayRows
    };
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
    let monthlySalonCash = 0;
    let monthlySalonCashCollected = 0;
    let monthlySalonCard = 0;
    const salonCashByDate = {};
    const salonCardByDate = {};
    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const starRules = reviewEnabled ? calc.getReviewStarRules(state) : null;
    const mode2 = reviewEnabled ? calc.getReviewMode2Settings(state) : null;
    const minStarByDate = {};

    (state.dailyEntries || []).forEach(function (e) {
      if (
        e &&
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
        if (e.cash !== undefined && e.cash !== null) {
          salonCashByDate[e.date] = (salonCashByDate[e.date] || 0) + Math.max(0, Math.trunc(Number(e.cash) || 0));
        }
        if (e.card !== undefined && e.card !== null) {
          salonCardByDate[e.date] = (salonCardByDate[e.date] || 0) + Math.max(0, Math.trunc(Number(e.card) || 0));
        }
      }
    });

    for (let d = 1; d <= daysInMonth; d++) {
      const dayIso = ymPrefix + '-' + (d < 10 ? '0' + d : String(d));
      const finDay = getSalonDayFinance(dayIso);
      const dayCashVal =
        finDay.cash !== null
          ? Math.max(0, Math.trunc(Number(finDay.cash) || 0))
          : salonCashByDate[dayIso] !== undefined
          ? salonCashByDate[dayIso]
          : 0;
      monthlySalonCash += dayCashVal;
      if (finDay.cashCollected && dayCashVal > 0) {
        monthlySalonCashCollected += dayCashVal;
      }
      if (finDay.card !== null) {
        monthlySalonCard += Math.max(0, Math.trunc(Number(finDay.card) || 0));
      } else if (salonCardByDate[dayIso] !== undefined) {
        monthlySalonCard += salonCardByDate[dayIso];
      }
    }

    if (reviewEnabled) {
      (state.ratings || []).forEach(function (r) {
        if (!r || !r.employeeId || !validEmpIds.has(r.employeeId)) return;
        if (!r.date || !r.date.startsWith(ymPrefix)) return;
        const s = Math.trunc(Number(r.stars) || 0);
        if (s < 1 || s > 5) return;
        if (minStarByDate[r.date] === undefined || s < minStarByDate[r.date]) {
          minStarByDate[r.date] = s;
        }
      });
    }

    const isCollectMode = Boolean(uiState.salonCashCollectMode);
    if (isCollectMode) {
      uiState.salonCashCollectSelectedDates = (uiState.salonCashCollectSelectedDates || []).filter(
        function (iso) {
          if (!iso || !iso.startsWith(ymPrefix)) return false;
          const fin = getSalonDayFinance(iso);
          return fin.cash !== null && !fin.cashCollected;
        }
      );
    }
    const collectSelectedSet = new Set(
      isCollectMode ? uiState.salonCashCollectSelectedDates || [] : []
    );
    let collectSelectedTotal = 0;
    collectSelectedSet.forEach(function (iso) {
      const fin = getSalonDayFinance(iso);
      if (fin.cash !== null) collectSelectedTotal += Math.max(0, Math.trunc(Number(fin.cash) || 0));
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
      const isSelected = !isCollectMode && iso === selectedDateISO;
      const isClosed = closedSet.has(iso);
      const plHoliday =
        typeof calc.getEffectiveHolidayName === 'function'
          ? calc.getEffectiveHolidayName(iso, state)
          : (typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(iso) : '');
      const dayTotal = salonRevByDate[iso] || 0;
      const fin = getSalonDayFinance(iso);
      const hasCash = fin.cash !== null;
      const hasCard = fin.card !== null;
      const isCashCollected = fin.cashCollected;
      const isCollectSelected = collectSelectedSet.has(iso);
      const isCollectUnavailable = isCollectMode && (!hasCash || isCashCollected);
      const dayMinStar = reviewEnabled && minStarByDate[iso] !== undefined ? minStarByDate[iso] : null;
      let salonStarHTML = '';
      if (dayMinStar !== null) {
        const starRule = (starRules && starRules[String(dayMinStar)]) || { type: 'none' };
        const inMode2Bad =
          mode2 && mode2.enabled && dayMinStar >= mode2.excludeMin && dayMinStar <= mode2.excludeMax;
        const starCls =
          starRule.type === 'penalty' || inMode2Bad || (!mode2.enabled && starRule.type === 'none' && dayMinStar <= 3)
            ? 'is-bad'
            : starRule.type === 'bonus'
            ? 'is-good'
            : 'is-neutral';
        salonStarHTML =
          '<span class="emp-cal-star ' +
          starCls +
          '" title="Đánh giá thấp nhất trong ngày: ' +
          dayMinStar +
          ' sao">' +
          dayMinStar +
          '★</span>';
      }

      let titleText = utils.formatDateVN(iso) + (isToday ? ' (Hôm nay)' : '');
      if (isClosed) {
        titleText += ' — Salon đóng cửa (nghỉ làm)';
      }
      if (hasCash) {
        titleText +=
          ' · TM: ' +
          utils.formatPLN(fin.cash, true) +
          (isCashCollected ? ' (Đã thu)' : '');
      }
      if (hasCard) {
        titleText += ' · Thẻ: ' + utils.formatPLN(fin.card, true);
      }
      if (dayTotal > 0) {
        titleText += ' · Tổng NV: ' + utils.formatPLN(dayTotal, true);
      } else if (!isClosed && !hasCash && !hasCard) {
        titleText += ' — Chưa có dữ liệu';
      }
      if (dayMinStar !== null) {
        titleText += ' · ĐG thấp nhất: ' + dayMinStar + '★';
      }
      if (plHoliday) {
        titleText += ' · 🇵🇱 Lễ Ba Lan: ' + plHoliday;
      }
      const holidayBadgeHTML = plHoliday
        ? '<span class="pl-holiday-tag" title="' + utils.escapeHTML(plHoliday) + '">Lễ</span>'
        : '';

      let linesHTML = '';
      if (isClosed && !hasCash && !hasCard && dayTotal === 0) {
        linesHTML = '<span class="salon-cal-closed-lbl">Đóng cửa</span>';
      } else {
        const line1 =
          '<span class="salon-cal-line is-cash' +
          (hasCash && isCashCollected ? ' is-collected' : '') +
          '">' +
          (hasCash ? utils.formatPLN(fin.cash, false) : '0') +
          '</span>';
        const line2 =
          '<span class="salon-cal-line is-card">' +
          (hasCard ? utils.formatPLN(fin.card, false) : '0') +
          '</span>';
        const line3 =
          '<span class="salon-cal-line is-rev">' +
          (dayTotal > 0 ? utils.formatPLN(dayTotal, false) : '0') +
          '</span>';
        linesHTML = '<div class="salon-cal-lines">' + line1 + line2 + line3 + '</div>';
      }

      const salonTopHTML =
        holidayBadgeHTML || salonStarHTML || isCollectSelected
          ? '<div class="emp-cal-top">' +
            holidayBadgeHTML +
            salonStarHTML +
            (isCollectSelected ? '<span class="salon-collect-check">✓</span>' : '') +
            '</div>'
          : '';

      cellsHTML +=
        '<button type="button" class="emp-cal-cell salon-cal-cell' +
        (isSunday ? ' is-sunday' : '') +
        (plHoliday ? ' is-holiday' : '') +
        (isToday ? ' is-today' : '') +
        (isClosed ? ' is-salon-closed' : '') +
        (isSelected ? ' is-selected' : '') +
        (isCollectSelected ? ' is-collect-selected' : '') +
        (isCollectUnavailable ? ' is-collect-unavailable' : '') +
        '" data-action="select-salon-calendar-day" data-date="' +
        iso +
        '" title="' +
        utils.escapeHTML(titleText) +
        '">' +
        '<span class="salon-cal-day-bg" aria-hidden="true">' +
        day +
        '</span>' +
        salonTopHTML +
        linesHTML +
        '</button>';
    }

    const collectBarHTML = isCollectMode
      ? '<div class="salon-cash-collect-bar">' +
        '  <div class="salon-cash-collect-info">' +
        '    <span class="fw-bold">💵 Chọn ngày thu tiền mặt:</span> ' +
        '    <span>Đã chọn <strong>' +
        collectSelectedSet.size +
        '</strong> ngày · Tổng TM: <strong class="money">' +
        utils.formatPLN(collectSelectedTotal, false) +
        '</strong></span>' +
        '  </div>' +
        '  <div class="salon-cash-collect-actions">' +
        '    <button type="button" class="btn btn-xs btn-primary" data-action="confirm-cash-collect"' +
        (collectSelectedSet.size === 0 ? ' disabled' : '') +
        '>✅ Xác nhận</button>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="cancel-cash-collect">Hủy</button>' +
        '  </div>' +
        '</div>'
      : '';

    const salonPickerOpen = Boolean(uiState.dailySalonMonthPickerOpen);
    const salonPickerYear =
      Number.isFinite(Number(uiState.dailySalonMonthPickerYear)) && Number(uiState.dailySalonMonthPickerYear) >= 2020
        ? Math.trunc(Number(uiState.dailySalonMonthPickerYear))
        : year;
    const salonPickerHTML = salonPickerOpen
      ? '<div class="daily-month-picker-box">' +
        '  <div class="emp-portal-month-picker-year-row">' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="daily-salon-picker-prev-year" aria-label="Năm trước">◀</button>' +
        '    <span class="fw-bold">Năm ' + salonPickerYear + '</span>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="daily-salon-picker-next-year" aria-label="Năm sau">▶</button>' +
        '  </div>' +
        '  <div class="salon-month-grid-4">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
          .map(function (mNum) {
            const isSel = salonPickerYear === year && mNum === month + 1;
            return (
              '<button type="button" class="btn btn-xs ' +
              (isSel ? 'btn-primary' : 'btn-outline') +
              ' salon-month-cell" data-action="select-daily-cal-month" data-year="' + salonPickerYear + '" data-month="' + mNum + '">Tháng ' + mNum + '</button>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>'
      : '';

    return (
      '<div class="salon-cal-card cal-swipeable" data-cal-type="salon">' +
      '  <div class="emp-cal-head">' +
      '    <div class="cal-head-left">' +
      '      <button type="button" class="daily-cal-month-trigger fw-bold" data-action="toggle-daily-salon-month-picker">' +
      renderAppIcon('calendar') + ' Tổng thu salon — Tháng ' + (month + 1) + '/' + year +
      ' <span class="small text-muted">' + (salonPickerOpen ? '▲' : '▼') + '</span>' +
      '</button>' +
      '      <button type="button" class="btn btn-xs btn-outline" data-action="cal-today">Hôm nay</button>' +
      '    </div>' +
      '    <div class="cal-head-right salon-month-summary-badges">' +
      '      <span class="badge salon-badge-total money">Tổng: ' + utils.formatPLN(monthlySalonTotal, false) + '</span>' +
      '      <span class="badge salon-badge-cash money">TM: <span>' +
      utils.formatPLN(monthlySalonCash, false) +
      '</span> / <span class="salon-cash-collected">' +
      utils.formatPLN(monthlySalonCashCollected, false) +
      '</span></span>' +
      '      <span class="badge salon-badge-card money">Thẻ: ' + utils.formatPLN(monthlySalonCard, false) + '</span>' +
      '    </div>' +
      '  </div>' +
      salonPickerHTML +
      '  <div class="salon-cal-top-bar">' +
      '    <span class="small text-light salon-swipe-hint">↔ Vuốt trái/phải đổi tháng</span>' +
      '    <div class="salon-cal-top-actions">' +
      '      <button type="button" class="btn btn-xs btn-outline btn-cash-collect' +
      (isCollectMode ? ' active' : '') +
      '" data-action="toggle-cash-collect-mode" data-month="' +
      ymPrefix +
      '">💵 Thu tiền mặt</button>' +
      '      <button type="button" class="btn btn-xs btn-outline btn-cash-history" data-action="open-cash-collection-history" data-month="' +
      ymPrefix +
      '">📜 Lịch sử thu</button>' +
      '    </div>' +
      '  </div>' +
      collectBarHTML +
      '  <div class="emp-cal-grid' +
      (isCollectMode ? ' is-collect-mode' : '') +
      '">' +
      cellsHTML +
      '  </div>' +
      '  <div class="salon-cal-legend">' +
      '    <span class="salon-legend-cash"><strong>D1:</strong> tiền mặt</span>' +
      '    <span>·</span>' +
      '    <span class="salon-legend-card"><strong>D2:</strong> thẻ</span>' +
      '    <span>·</span>' +
      '    <span class="salon-legend-rev"><strong>D3:</strong> Tổng thu nhập trong ngày</span>' +
      '  </div>' +
      renderSalonStatusBarHTML(selectedDateISO) +
      '</div>'
    );
  }

  function renderDaily() {
    const rootEl = document.getElementById('view-daily');
    if (!rootEl) return;

    try {
    const safeDailyEntries = Array.isArray(state && state.dailyEntries) ? state.dailyEntries : [];
    const d = uiState.dailyDate || utils.todayISO();
    const dailyDt = utils.parseISODate(d) || new Date();
    const dailyYm =
      dailyDt.getFullYear() +
      '-' +
      (dailyDt.getMonth() + 1 < 10 ? '0' + (dailyDt.getMonth() + 1) : String(dailyDt.getMonth() + 1));
    const dailyLastDay = new Date(dailyDt.getFullYear(), dailyDt.getMonth() + 1, 0).getDate();
    const dailyStart = dailyYm + '-01';
    const dailyEnd = dailyYm + '-' + (dailyLastDay < 10 ? '0' + dailyLastDay : String(dailyLastDay));
    const dailyEmps = calc.getEmployeesForPeriod(dailyStart, dailyEnd, state);
    const activeEmps = dailyEmps.length ? dailyEmps : getActiveEmployees();

    if (
      !uiState.dailySelectedEmpId ||
      !activeEmps.some(function (e) { return e.id === uiState.dailySelectedEmpId; })
    ) {
      uiState.dailySelectedEmpId = activeEmps.length ? activeEmps[0].id : '';
    }

    const currentSalonName = typeof getAppName === 'function' ? String(getAppName() || '').trim() : '';
    const dailyPageTitle = currentSalonName ? 'Nhập dữ liệu ' + currentSalonName : 'Nhập dữ liệu';

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">' + utils.escapeHTML(dailyPageTitle) + '</h2>' +
      '  </div>' +
      '</div>' +

      // AI Scan Banner Box (API Key setting only lives in Settings tab)
      '<div class="ai-scan-box mb-3">' +
      '  <div class="btn-group ai-scan-actions">' +
      '    <label class="btn btn-primary btn-sm" style="cursor:pointer">' +
      '      ' + renderAppIcon('camera') + ' Chụp ảnh sổ' +
      '      <input id="ai-camera-input" type="file" accept="image/*" capture="environment" class="hidden" />' +
      '    </label>' +
      '    <label class="btn btn-indigo btn-sm" style="cursor:pointer">' +
      '      ' + renderAppIcon('photo') + ' Tải ảnh sổ' +
      '      <input id="ai-file-input" type="file" accept="image/*" class="hidden" />' +
      '    </label>' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="open-manual-daily-entry">✏️ Nhập thủ công</button>' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="toggle-paste-json-box">' + renderAppIcon('json') + ' Nhập / Dán JSON</button>' +
      '  </div>' +
      '</div>' +
      (uiState.pasteJsonOpen
        ? '<div id="daily-paste-json-panel" class="card mb-3 paste-json-panel">' +
          '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">' +
          '    <div class="fw-bold small">📋 Nhập / Dán JSON dự phòng (tự động bỏ <code>```json</code> và <code>```</code>)</div>' +
          '    <div class="btn-group">' +
          '      <button type="button" class="btn btn-xs btn-outline" data-action="paste-clipboard-json" title="Dán nhanh JSON từ clipboard">📋 Dán</button>' +
          '      <label class="btn btn-xs btn-outline" style="cursor:pointer">' +
          '        📁 Chọn file .json' +
          '        <input id="daily-json-file-input" type="file" accept=".json,application/json" class="hidden" />' +
          '      </label>' +
          '    </div>' +
          '  </div>' +
          '  <div class="paste-json-prompt-compact">' +
          '    <input type="text" class="paste-json-prompt-summary" value="📝 Prompt mẫu JSON — đã khóa, không sửa" readonly disabled contenteditable="false" aria-label="Prompt mẫu JSON — đã khóa, không sửa" />' +
          '    <div class="paste-json-prompt-actions">' +
          '      <button type="button" class="btn btn-xs btn-primary" data-action="copy-json-prompt">📋 Copy prompt</button>' +
          '      <button type="button" class="btn btn-xs btn-outline" data-action="toggle-json-prompt" id="btn-toggle-json-prompt">' + (uiState.pasteJsonPromptOpen ? 'Ẩn' : 'Prompt lấy JSON') + '</button>' +
          '    </div>' +
          '  </div>' +
          '  <div id="daily-json-prompt-box" class="paste-json-prompt-box' + (uiState.pasteJsonPromptOpen ? '' : ' hidden') + '">' +
          '    <textarea id="daily-json-prompt-textarea" class="paste-json-textarea paste-json-prompt-textarea" rows="6" readonly disabled contenteditable="false">' + utils.escapeHTML(LEDGER_JSON_PROMPT_TEMPLATE) + '</textarea>' +
          '  </div>' +
          '  <textarea id="daily-paste-json-textarea" class="paste-json-textarea" rows="5" placeholder=\'Dán đoạn JSON từ Gemini vào đây...\'></textarea>' +
          '  <div id="daily-paste-json-error" class="paste-json-error hidden"></div>' +
          '  <div class="btn-group mt-2">' +
          '    <button type="button" class="btn btn-primary btn-sm" data-action="apply-paste-json">✅ Áp dụng JSON</button>' +
          '    <button type="button" class="btn btn-outline btn-sm" data-action="paste-clipboard-json">📋 Dán</button>' +
          '    <button type="button" class="btn btn-outline btn-sm" data-action="clear-paste-json">🗑️ Xóa ô nhập</button>' +
          '    <button type="button" class="btn btn-outline btn-sm" data-action="toggle-paste-json-box">Đóng</button>' +
          '  </div>' +
          '</div>'
        : '') +

      // 7-Column Salon Monthly Calendar
      renderSalonMonthlyCalendar(d) +

      // 3-Column Grid for ALL Active Employees
      '<div class="quick-emp-bar">' +
      '  <div class="quick-emp-grid">' +
      activeEmps
        .map(function (emp, idx) {
          const entry = safeDailyEntries.find(function (e) {
            return e && e.employeeId === emp.id && e.date === d;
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
            (emp.isHidden ? ' <span class="badge badge-neutral" style="font-size:9px;padding:0 4px">Nghỉ việc</span>' : '') +
            '</span>' +
            (doneMark ? '<span class="quick-tab-done">' + doneMark + '</span>' : '') +
            '</button>'
          );
        })
        .join('') +
      '  </div>' +
      '</div>' +

      // Employee Daily Cards (default compact: selected employee expanded, others collapsed)
      '<div class="emp-daily-grid">' +
      activeEmps.map(function (emp) { return renderEmployeeDailyCard(emp, d); }).join('') +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
    const zusSalonInp = document.getElementById('emp-cfg-zus-salon');
    const zusEmpInp = document.getElementById('emp-cfg-zus-employee');
    const zusTotalInp = document.getElementById('emp-cfg-zus-total');
    if (zusSalonInp && zusEmpInp && zusTotalInp) {
      const updateZusTotalPreview = function () {
        const sRaw = String(zusSalonInp.value || '').trim();
        const eRaw = String(zusEmpInp.value || '').trim();
        const sNum = sRaw === '' ? 0 : utils.parsePLN(sRaw, false);
        const eNum = eRaw === '' ? 0 : utils.parsePLN(eRaw, false);
        const safeSum =
          (Number.isFinite(sNum) && sNum > 0 ? Math.trunc(sNum) : 0) +
          (Number.isFinite(eNum) && eNum > 0 ? Math.trunc(eNum) : 0);
        zusTotalInp.value = utils.formatPLN(safeSum);
      };
      zusSalonInp.addEventListener('input', updateZusTotalPreview);
      zusEmpInp.addEventListener('input', updateZusTotalPreview);
    }
    bindDailySplitRevenueInputs(rootEl);
    requestAnimationFrame(drawSalonMonthlyChart);
    } catch (err) {
      console.error('renderDaily error:', err);
      rootEl.innerHTML =
        '<div class="card"><div class="empty-state">Không thể hiển thị tab Ghi sổ. Vui lòng tải lại trang.</div></div>';
    }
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
    const offDayRev =
      isOff && entry.revenue !== null && entry.revenue !== undefined && Math.trunc(Number(entry.revenue) || 0) > 0
        ? Math.trunc(Number(entry.revenue) || 0)
        : 0;
    const hasRev = Boolean(entry && !isOff && entry.revenue !== null && entry.revenue !== undefined);
    const hasSplitRev = Boolean(entry && !isOff && (entry.cash !== undefined || entry.card !== undefined));
    const cashVal = hasSplitRev && Number(entry.cash) > 0 ? Math.trunc(Number(entry.cash) || 0) : 0;
    const cardVal = hasSplitRev && Number(entry.card) > 0 ? Math.trunc(Number(entry.card) || 0) : 0;
    const displayRevVal = hasSplitRev
      ? cashVal + cardVal
      : hasRev
      ? Math.max(0, Math.trunc(Number(entry.revenue) || 0))
      : offDayRev;
    const hasLegacyRevOnly = !hasSplitRev && displayRevVal > 0;
    const hasTip = Boolean(entry && Number(entry.tip) > 0);
    const dayAdvanceTotal = dayAdvances.reduce(function (s, a) {
      return s + Math.trunc(Number(a.amount) || 0);
    }, 0);
    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const dayRevVal = hasRev ? Math.max(0, Math.trunc(Number(entry.revenue) || 0)) : 0;
    const dayTipVal = hasTip ? Math.max(0, Math.trunc(Number(entry.tip) || 0)) : 0;
    const dailyEarned = calc.applySplitRounding(dayRevVal, roundingMode) + dayTipVal;
    const periodSummary = calc.getActivePeriodSummary(emp, state);
    const periodTotalRevenue = Math.max(0, Math.trunc(Number(periodSummary && periodSummary.totalRevenue) || 0));
    const periodHalfRevenue = calc.applySplitRounding(periodTotalRevenue, roundingMode);
    const periodTip = Math.max(0, Math.trunc(Number(periodSummary && periodSummary.totalTip) || 0));
    const periodUnpaidTip =
      periodSummary && periodSummary.unpaidTip !== undefined
        ? Math.max(0, Math.trunc(Number(periodSummary.unpaidTip) || 0))
        : periodTip;
    const periodAdvance = Math.max(0, Math.trunc(Number(periodSummary && periodSummary.totalAdvance) || 0));
    const empBaseSalary = Math.max(0, Math.trunc(Number(emp.baseSalary) || 0));
    const splitOrBaseSalary = Math.max(periodHalfRevenue, empBaseSalary);
    const isUsingSplitSalary = periodHalfRevenue >= empBaseSalary;
    const estimatedSalary = splitOrBaseSalary + periodUnpaidTip - periodAdvance;
    const formatShortPeriod = function (startISO, endISO) {
      const ms = typeof startISO === 'string' && startISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const me = typeof endISO === 'string' && endISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (ms && me) {
        if (ms[1] === me[1] && ms[2] === me[2]) {
          return ms[3] + '–' + me[3] + '/' + ms[2];
        }
        return ms[3] + '/' + ms[2] + '–' + me[3] + '/' + me[2];
      }
      return (startISO || '') + '–' + (endISO || '');
    };
    const periodShortRange = formatShortPeriod(emp.periodStart, emp.periodEnd);
    const periodFullRange = utils.formatDateVN(emp.periodStart) + ' – ' + utils.formatDateVN(emp.periodEnd);

    const hasExplicitCollapse =
      uiState.collapsedCards &&
      Object.prototype.hasOwnProperty.call(uiState.collapsedCards, emp.id);
    const isCollapsed = hasExplicitCollapse
      ? Boolean(uiState.collapsedCards[emp.id])
      : true;

    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const hasStarRating = Boolean(reviewEnabled && ratingStars >= 1 && ratingStars <= 5);
    const empDayNoteText =
      entry && typeof entry.note === 'string' ? entry.note.trim() : '';
    const hasDayNote = Boolean(empDayNoteText);
    const dayNetVal = dayRevVal - dayTipVal - dayAdvanceTotal;

    let starMiniBadgeHTML = '';
    if (hasStarRating) {
      const starRule = calc.getStarRule(state, ratingStars);
      const starBadgeCls =
        starRule.type === 'penalty'
          ? 'badge-star-bad'
          : starRule.type === 'bonus'
          ? 'badge-star-good'
          : 'badge-neutral';
      starMiniBadgeHTML =
        '<span class="badge ' +
        starBadgeCls +
        ' emp-mini-flag-badge" title="Đánh giá ngày ' +
        utils.formatDateVN(dateISO) +
        (dayRating && dayRating.note ? ': ' + utils.escapeHTML(dayRating.note) : '') +
        '">⭐ ' +
        ratingStars +
        '★</span>';
    }

    const noteMiniBadgeHTML = hasDayNote
      ? '<button type="button" class="badge emp-mini-note-badge" data-action="open-emp-note-modal" data-emp-id="' +
        utils.escapeHTML(emp.id) +
        '" data-date="' +
        utils.escapeHTML(dateISO) +
        '" title="Ghi chú: ' +
        utils.escapeHTML(empDayNoteText) +
        '">📝</button>'
      : '';

    const offMiniBadgeHTML = isOff
      ? '<button type="button" class="badge badge-open emp-mini-off-badge" data-action="toggle-offday" data-emp-id="' +
        utils.escapeHTML(emp.id) +
        '" title="' +
        utils.escapeHTML(
          offDayRev > 0
            ? 'Ngày nghỉ — doanh thu ' + utils.formatPLN(offDayRev, true) + ' chỉ lưu đối chiếu'
            : 'Ngày nghỉ (bấm để bỏ đánh dấu nghỉ)'
        ) +
        '">🏖️ Nghỉ</button>'
      : '';

    const collapseBtnHTML =
      '<button type="button" class="btn btn-xs btn-outline emp-collapse-btn" data-action="toggle-card-collapse" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '">' +
      (isCollapsed ? '▼ Mở rộng' : '▲ Thu gọn') +
      '</button>';

    const headRightHTML = isCollapsed
      ? collapseBtnHTML + (lockedPeriod ? statusBadgeHTML(lockedPeriod.status) : '')
      : '<div class="emp-head-right-stack">' +
        '  <span class="badge badge-day-net-green money" title="' +
        utils.escapeHTML(
          'Tổng ' +
            utils.formatPLN(dayRevVal, false) +
            ' / Tip ' +
            utils.formatPLN(dayTipVal, false) +
            ' / Ứng ' +
            utils.formatPLN(dayAdvanceTotal, false)
        ) +
        '">Tổng ' +
        utils.formatPLN(dayRevVal, false) +
        '/Tip ' +
        utils.formatPLN(dayTipVal, false) +
        '/Ứng ' +
        utils.formatPLN(dayAdvanceTotal, false) +
        '</span>' +
        (offMiniBadgeHTML || starMiniBadgeHTML || noteMiniBadgeHTML
          ? '  <div class="emp-head-mini-flags">' +
            offMiniBadgeHTML +
            starMiniBadgeHTML +
            noteMiniBadgeHTML +
            '  </div>'
          : '') +
        '</div>' +
        (lockedPeriod ? statusBadgeHTML(lockedPeriod.status) : '');

    return (
      '<div class="emp-daily-card ' +
      (isOff ? 'is-off ' : '') +
      (lockedPeriod ? 'is-locked-period' : '') +
      '" data-emp-card="' +
      utils.escapeHTML(emp.id) +
      '">' +
      '  <div class="emp-card-head">' +
      '    <div class="emp-card-head-left">' +
      '      <h3 class="emp-name">' +
      utils.escapeHTML(emp.name) +
      ' <span class="emp-name-base-salary">/ ' +
      utils.formatPLN(empBaseSalary, false) +
      '</span>' +
      (emp.isHidden ? ' <span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">Nghỉ việc</span>' : '') +
      '</h3>' +
      '      <div class="small text-muted emp-meta-line">' +
      '        <span class="emp-meta-period">Kỳ: ' + periodFullRange + '</span>' +
      '      </div>' +
      (!isCollapsed ? collapseBtnHTML : '') +
      '    </div>' +
      '    <div class="emp-card-head-right">' +
      headRightHTML +
      '    </div>' +
      '  </div>' +

      '    <div class="emp-month-stats-grid">' +
      '      <div class="emp-stat-box is-total" data-emp-stat="total" title="' +
      utils.escapeHTML(
        'Tổng doanh thu trong kỳ lương ' + periodFullRange + ', không chia đôi, không tip, không ứng'
      ) +
      '">' +
      '        <div class="emp-stat-label">Tổng DT</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(periodTotalRevenue, false) + '</div>' +
      '        <div class="emp-stat-sub">' + utils.escapeHTML(periodShortRange) + '</div>' +
      '      </div>' +
      '      <div class="emp-stat-box is-half" data-emp-stat="half" title="' +
      utils.escapeHTML('Ăn chia = Tổng doanh thu ÷ 2 (' + calc.roundingModeLabel(roundingMode) + ')') +
      '">' +
      '        <div class="emp-stat-label">Ăn chia</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(periodHalfRevenue, false) + '</div>' +
      '        <div class="emp-stat-sub">= DT ÷ 2</div>' +
      '      </div>' +
      '      <div class="emp-stat-box is-salary" data-emp-stat="salary" title="' +
      utils.escapeHTML(
        'Lương = max(Ăn chia ' +
          utils.formatPLN(periodHalfRevenue, false) +
          ', Lương cứng ' +
          utils.formatPLN(empBaseSalary, false) +
          ') + Tip chưa trả ' +
          utils.formatPLN(periodUnpaidTip, false) +
          ' - Ứng ' +
          utils.formatPLN(periodAdvance, false) +
          ''
      ) +
      '">' +
      '        <div class="emp-stat-label">Lương</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(estimatedSalary, false) + '</div>' +
      '        <div class="emp-stat-sub">' + (isUsingSplitSalary ? 'Theo 50%' : 'Mốc cứng') + '</div>' +
      '      </div>' +
      '<button type="button" class="emp-stat-box is-tip is-clickable" data-emp-stat="tip" data-action="open-emp-tip-detail" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '" title="' +
      utils.escapeHTML('Bấm để xem chi tiết lịch sử tiền tip trong kỳ lương ' + periodFullRange) +
      '">' +
      '        <div class="emp-stat-label">Tổng tip</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(periodTip, false) + '</div>' +
      '        <div class="emp-stat-sub">' + utils.escapeHTML(periodShortRange) + '</div>' +
      '      </button>' +
      '<button type="button" class="emp-stat-box is-advance is-clickable" data-emp-stat="advance" data-action="open-emp-advance-history" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '" title="' +
      utils.escapeHTML('Bấm để xem lịch sử tạm ứng trong kỳ lương ' + periodFullRange) +
      '">' +
      '        <div class="emp-stat-label">Tổng ứng</div>' +
      '        <div class="emp-stat-value money">' + utils.formatPLN(periodAdvance, false) + '</div>' +
      '        <div class="emp-stat-sub">' + utils.escapeHTML(periodShortRange) + '</div>' +
      '      </button>' +
      '    </div>' +

      '  <div class="emp-card-body ' + (isCollapsed ? 'collapsed' : '') + '">' +
      renderEmployeeMonthlyCalendar(emp, dateISO) +

      '    <div class="emp-entry-section">' +
      '      <div class="daily-five-inputs">' +
      '        <div class="form-group">' +
      '          <label class="form-label">Tiền mặt</label>' +
      '          <input class="input input-money" data-cash-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (cashVal > 0 ? utils.formatPLN(cashVal) : '') +
      '" />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label">Tiền thẻ</label>' +
      '          <input class="input input-money" data-card-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (cardVal > 0 ? utils.formatPLN(cardVal) : '') +
      '" />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label">Doanh thu</label>' +
      '          <input class="input input-money daily-rev-total-input" data-rev-input="' + utils.escapeHTML(emp.id) + '"' +
      (hasLegacyRevOnly ? ' data-legacy-rev="' + displayRevVal + '"' : '') +
      ' type="text" readonly disabled tabindex="-1" placeholder="0" value="' +
      (displayRevVal > 0 ? utils.formatPLN(displayRevVal) : '') +
      '" />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label">Tip</label>' +
      '          <input class="input input-money" data-tip-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (hasTip ? utils.formatPLN(entry.tip) : '') +
      '" />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label">Ứng</label>' +
      '          <input class="input input-money" data-adv-input="' + utils.escapeHTML(emp.id) + '" type="text" inputmode="numeric" placeholder="0" value="' +
      (dayAdvanceTotal > 0 ? utils.formatPLN(dayAdvanceTotal) : '') +
      '" />' +
      '        </div>' +
      '      </div>' +

      '      <div class="emp-action-grid">' +
      '        <button type="button" class="btn btn-primary btn-sm emp-save-rev-btn" data-action="save-daily-rev" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      '💾 Lưu doanh thu' +
      '</button>' +
      '        <button type="button" class="btn btn-outline btn-sm" data-action="collapse-emp-card" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      '▲ Thu gọn' +
      '</button>' +
      '        <button type="button" class="btn btn-outline btn-sm emp-reset-day-btn" data-action="reset-daily-emp" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      '↺ Nhập lại' +
      '</button>' +
      '      </div>' +
      '    </div>' +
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

    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const ratingMap = {};
    if (reviewEnabled) {
      (state.ratings || []).forEach(function (r) {
        if (r.employeeId === emp.id && r.date && r.date.startsWith(ymPrefix)) {
          ratingMap[r.date] = r;
        }
      });
    }

    const advanceMap = {};
    (state && Array.isArray(state.advances) ? state.advances : []).forEach(function (a) {
      if (a && a.employeeId === emp.id && a.date && a.date.startsWith(ymPrefix)) {
        const amt = Math.trunc(Number(a.amount) || 0);
        if (amt > 0) {
          advanceMap[a.date] = (advanceMap[a.date] || 0) + amt;
        }
      }
    });

    const paidTipDatesSet = getPaidTipDatesSet(emp.id, ymPrefix);
    const isTipPayMode = uiState.empTipPayModeEmpId === emp.id;
    if (isTipPayMode) {
      uiState.empTipPaySelectedDates = (uiState.empTipPaySelectedDates || []).filter(function (iso) {
        if (!iso || !iso.startsWith(ymPrefix)) return false;
        const en = entryMap[iso];
        const tipVal = en && en.tip > 0 ? Math.trunc(Number(en.tip) || 0) : 0;
        return tipVal > 0 && !paidTipDatesSet.has(iso);
      });
    }
    const tipSelectedSet = new Set(isTipPayMode ? uiState.empTipPaySelectedDates || [] : []);
    let tipSelectedTotal = 0;
    tipSelectedSet.forEach(function (iso) {
      const en = entryMap[iso];
      if (en && en.tip > 0) tipSelectedTotal += Math.trunc(Number(en.tip) || 0);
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
      const plHoliday =
        typeof calc.getEffectiveHolidayName === 'function'
          ? calc.getEffectiveHolidayName(iso, state)
          : (typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(iso) : '');
      const entry = entryMap[iso];
      const ratingObj = reviewEnabled ? ratingMap[iso] : null;
      const stars = ratingObj ? Math.trunc(Number(ratingObj.stars) || 0) : 0;
      const holidayOverrides =
        state && state.holidayOffOverrides && Array.isArray(state.holidayOffOverrides[iso])
          ? state.holidayOffOverrides[iso]
          : [];
      const isDefaultHolidayOff = Boolean(
        plHoliday && !entry && holidayOverrides.indexOf(emp.id) === -1
      );
      const isOff = Boolean((entry && entry.isOffDay === true) || isDefaultHolidayOff);
      const offDayRev =
        isOff &&
        entry &&
        entry.revenue !== null &&
        entry.revenue !== undefined &&
        Math.trunc(Number(entry.revenue) || 0) > 0
          ? Math.trunc(Number(entry.revenue) || 0)
          : 0;
      const hasRev = entry && !isOff && entry.revenue !== null && entry.revenue !== undefined;
      const dayTipVal = entry && entry.tip > 0 ? Math.trunc(Number(entry.tip) || 0) : 0;
      const hasTip = dayTipVal > 0;
      const isTipPaid = hasTip && paidTipDatesSet.has(iso);
      const isTipSelected = isTipPayMode && tipSelectedSet.has(iso);
      const isTipUnavailable = isTipPayMode && (!hasTip || isTipPaid);

      const dayAdvanceVal = Math.max(0, Math.trunc(Number(advanceMap[iso]) || 0));
      const hasAdvance = dayAdvanceVal > 0;
      const advLine =
        '<span class="salon-cal-line emp-cal-line is-adv' +
        (hasAdvance ? '' : ' is-empty') +
        '">' +
        (hasAdvance ? utils.formatPLN(dayAdvanceVal, false) + ' ★' : '.') +
        '</span>';

      let linesHTML = '';
      let titleText = utils.formatDateVN(iso) + (isToday ? ' (Hôm nay)' : '');
      if (isOff) {
        const line2Off = hasTip
          ? '<span class="salon-cal-line emp-cal-line is-tip' +
            (isTipPaid ? ' is-paid' : '') +
            '">' +
            utils.formatPLN(dayTipVal, false) +
            '</span>'
          : '<span class="salon-cal-line emp-cal-line is-tip is-placeholder">0</span>';
        if (offDayRev > 0) {
          linesHTML =
            '<div class="salon-cal-lines">' +
            advLine +
            line2Off +
            '<span class="salon-cal-line emp-cal-line is-off-rev">' +
            utils.formatPLN(offDayRev, false) +
            '</span>' +
            '</div>';
          titleText +=
            ' — Ngày nghỉ của ' +
            emp.name +
            ' (Doanh thu đối chiếu: ' +
            utils.formatPLN(offDayRev, true) +
            ' — không cộng vào lương)';
        } else {
          linesHTML =
            '<div class="salon-cal-lines">' +
            advLine +
            line2Off +
            '<span class="salon-cal-line emp-cal-line is-rev">Nghỉ</span>' +
            '</div>';
          titleText += ' — Ngày nghỉ của ' + emp.name;
        }
        if (hasTip) {
          titleText += ' · Tiền bo: ' + utils.formatPLN(dayTipVal, true) + (isTipPaid ? ' (Đã trả)' : '');
        }
      } else {
        const tipLine =
          '<span class="salon-cal-line emp-cal-line is-tip' +
          (isTipPaid ? ' is-paid' : '') +
          '">' +
          (hasTip ? utils.formatPLN(dayTipVal, false) : '0') +
          '</span>';
        const revLine =
          '<span class="salon-cal-line emp-cal-line is-rev">' +
          (hasRev ? utils.formatPLN(entry.revenue, false) : '0') +
          '</span>';
        linesHTML = '<div class="salon-cal-lines">' + advLine + tipLine + revLine + '</div>';
        if (hasRev) {
          titleText += ' — Doanh thu: ' + utils.formatPLN(entry.revenue, true);
        } else {
          titleText += ' — Chưa có doanh thu';
        }
        if (hasTip) {
          titleText += ' · Tiền bo: ' + utils.formatPLN(dayTipVal, true) + (isTipPaid ? ' (Đã trả)' : '');
        }
      }

      let starHTML = '';
      if (reviewEnabled && stars >= 1 && stars <= 5) {
        titleText += ' · Đánh giá: ' + stars + ' sao';
        const sRule = calc.getStarRule(state, stars);
        const sCls = sRule.type === 'penalty' ? 'is-bad' : sRule.type === 'bonus' ? 'is-good' : 'is-neutral';
        starHTML = '<span class="emp-cal-star ' + sCls + '">' + stars + '★</span>';
      }

      const noteText = entry && typeof entry.note === 'string' ? entry.note.trim() : '';
      const hasNote = Boolean(noteText);
      if (hasNote) {
        titleText += ' · Ghi chú: ' + noteText;
      }
      const noteDotHTML = hasNote ? '<span class="emp-cal-note-dot" title="Có ghi chú"></span>' : '';

      if (hasAdvance) {
        titleText += ' · Ứng: ' + utils.formatPLN(dayAdvanceVal, true);
      }
      if (plHoliday) {
        titleText += ' · 🇵🇱 Lễ Ba Lan: ' + plHoliday;
      }
      const empHolidayBadgeHTML = plHoliday
        ? '<span class="pl-holiday-tag" title="' + utils.escapeHTML(plHoliday) + '">Lễ</span>'
        : '';

      const empTopHTML =
        empHolidayBadgeHTML || noteDotHTML || starHTML || isTipSelected
          ? '<div class="emp-cal-top">' +
            empHolidayBadgeHTML +
            noteDotHTML +
            starHTML +
            (isTipSelected ? '<span class="salon-collect-check">✓</span>' : '') +
            '</div>'
          : '';

      cellsHTML +=
        '<button type="button" class="emp-cal-cell salon-cal-cell emp-cal-day-cell' +
        (isSunday ? ' is-sunday' : '') +
        (plHoliday ? ' is-holiday' : '') +
        (isToday ? ' is-today' : '') +
        (isOff ? ' is-off' : '') +
        (isSelected ? ' is-selected' : '') +
        (isTipSelected ? ' is-collect-selected' : '') +
        (isTipUnavailable ? ' is-collect-unavailable' : '') +
        '" data-action="select-emp-calendar-day" data-date="' +
        iso +
        '" data-emp-id="' +
        utils.escapeHTML(emp.id) +
        '" title="' +
        utils.escapeHTML(titleText) +
        '">' +
        '<span class="salon-cal-day-bg" aria-hidden="true">' +
        day +
        '</span>' +
        empTopHTML +
        linesHTML +
        '</button>';
    }

    const selectedEntry = entryMap[selectedDateISO];
    const selectedIsOff = Boolean(selectedEntry && selectedEntry.isOffDay === true);
    const selectedNoteText =
      selectedEntry && typeof selectedEntry.note === 'string' ? selectedEntry.note.trim() : '';
    const selectedRatingObj = reviewEnabled ? ratingMap[selectedDateISO] : null;
    const selectedStars = selectedRatingObj ? Math.trunc(Number(selectedRatingObj.stars) || 0) : 0;
    const selectedStarRule =
      selectedStars >= 1 && selectedStars <= 5 ? calc.getStarRule(state, selectedStars) : null;
    const rateBtnCls = selectedStarRule
      ? selectedStarRule.type === 'penalty'
        ? 'btn-danger'
        : selectedStarRule.type === 'bonus'
        ? 'btn-success'
        : 'btn-outline'
      : 'btn-outline';
    const rateBtnLabel =
      selectedStars >= 1 && selectedStars <= 5 ? '⭐ ' + selectedStars + '★' : '⭐ Đánh giá sao';

    const tipStats = getEmployeePeriodTipStats(emp) || {};
    const periodTipTotal = Math.max(0, Math.trunc(Number(tipStats.total) || 0));
    const periodTipPaid = Math.max(0, Math.trunc(Number(tipStats.paid) || 0));

    const tipPayBarHTML = isTipPayMode
      ? '<div class="salon-cash-collect-bar">' +
        '  <div class="salon-cash-collect-info">' +
        '    <span class="fw-bold">🪙 Chọn ngày trả tiền tip:</span> ' +
        '    <span>Đã chọn <strong>' +
        tipSelectedSet.size +
        '</strong> ngày · Tổng tip: <strong class="money">' +
        utils.formatPLN(tipSelectedTotal, false) +
        '</strong></span>' +
        '  </div>' +
        '  <div class="salon-cash-collect-actions">' +
        '    <button type="button" class="btn btn-xs btn-primary" data-action="confirm-tip-pay" data-emp-id="' +
        utils.escapeHTML(emp.id) +
        '"' +
        (tipSelectedSet.size === 0 ? ' disabled' : '') +
        '>✅ Xác nhận</button>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="cancel-tip-pay">Hủy</button>' +
        '  </div>' +
        '</div>'
      : '';

    const empPickerOpen = uiState.dailyEmpMonthPickerEmpId === emp.id;
    const empPickerYear =
      Number.isFinite(Number(uiState.dailyEmpMonthPickerYear)) && Number(uiState.dailyEmpMonthPickerYear) >= 2020
        ? Math.trunc(Number(uiState.dailyEmpMonthPickerYear))
        : year;
    const empPickerHTML = empPickerOpen
      ? '<div class="daily-month-picker-box">' +
        '  <div class="emp-portal-month-picker-year-row">' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="daily-emp-picker-prev-year" aria-label="Năm trước">◀</button>' +
        '    <span class="fw-bold">Năm ' + empPickerYear + '</span>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="daily-emp-picker-next-year" aria-label="Năm sau">▶</button>' +
        '  </div>' +
        '  <div class="salon-month-grid-4">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
          .map(function (mNum) {
            const isSel = empPickerYear === year && mNum === month + 1;
            return (
              '<button type="button" class="btn btn-xs ' +
              (isSel ? 'btn-primary' : 'btn-outline') +
              ' salon-month-cell" data-action="select-daily-cal-month" data-year="' + empPickerYear + '" data-month="' + mNum + '">Tháng ' + mNum + '</button>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>'
      : '';

    return (
      '<div class="emp-cal-wrap cal-swipeable" data-cal-type="emp" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '">' +
      '  <div class="emp-cal-head">' +
      '    <div class="cal-head-left">' +
      '      <button type="button" class="daily-cal-month-trigger small fw-bold" data-action="toggle-daily-emp-month-picker" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      renderAppIcon('calendar') + ' Tháng ' + (month + 1) + '/' + year + ' — ' + utils.escapeHTML(emp.name || '') +
      ' <span class="text-muted">' + (empPickerOpen ? '▲' : '▼') + '</span>' +
      '</button>' +
      '    </div>' +
      '  </div>' +
      empPickerHTML +
      '  <div class="salon-cal-top-bar">' +
      '    <span class="small text-light salon-swipe-hint">↔ Vuốt trái/phải đổi tháng</span>' +
      '    <div class="emp-tip-bar-right">' +
      '      <span class="emp-tip-summary-pill" title="Tiền Tip kỳ lương: Tổng / Đã trả">' +
      '<span class="emp-tip-total-amt">' +
      utils.formatPLN(periodTipTotal, false) +
      '</span>' +
      ' / ' +
      '<span class="emp-tip-paid-amt">' +
      utils.formatPLN(periodTipPaid, false) +
      '</span>' +
      '</span>' +
      '      <button type="button" class="btn btn-xs btn-cash-collect btn-tip-pay' +
      (isTipPayMode ? ' active' : '') +
      '" data-action="toggle-tip-pay-mode" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '" data-month="' +
      ymPrefix +
      '" title="Bấm để chọn các ngày trả tiền tip">🪙 Trả tip</button>' +
      '      <button type="button" class="btn btn-xs btn-outline btn-tip-history" data-action="open-tip-payment-history" data-emp-id="' +
      utils.escapeHTML(emp.id) +
      '" data-month="' +
      ymPrefix +
      '" title="Xem lịch sử trả tip tháng ' +
      (month + 1) +
      '/' +
      year +
      '">📜 Lịch sử</button>' +
      '    </div>' +
      '  </div>' +
      tipPayBarHTML +
      '  <div class="emp-cal-grid' +
      (isTipPayMode ? ' is-collect-mode' : '') +
      '">' +
      cellsHTML +
      '  </div>' +
      '  <div class="salon-cal-legend">' +
      '    <span class="emp-legend-adv"><strong>D1:</strong> tiền ứng</span>' +
      '    <span>·</span>' +
      '    <span class="emp-legend-tip"><strong>D2:</strong> tiền tip</span>' +
      '    <span>·</span>' +
      '    <span class="emp-legend-rev"><strong>D3:</strong> doanh thu</span>' +
      '  </div>' +
      '  <div class="emp-cal-action-row">' +
      '    <button type="button" class="btn btn-xs ' + (selectedIsOff ? 'btn-warning' : 'btn-outline') + ' emp-cal-action-btn" data-action="toggle-offday" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
      (selectedIsOff ? '↩️ Bỏ nghỉ' : '🏖️ Đánh dấu nghỉ') +
      '</button>' +
      (reviewEnabled
        ? '    <button type="button" class="btn btn-xs ' + rateBtnCls + ' emp-cal-action-btn" data-action="rate-employee-day" data-emp-id="' + utils.escapeHTML(emp.id) + '">' +
          rateBtnLabel +
          '</button>'
        : '') +
      '    <button type="button" class="btn btn-xs ' + (selectedNoteText ? 'btn-note-has-content' : 'btn-outline') + ' emp-cal-action-btn" data-action="open-emp-note-modal" data-emp-id="' + utils.escapeHTML(emp.id) + '" data-date="' + utils.escapeHTML(selectedDateISO) + '">' +
      (selectedNoteText ? '📝 Ghi chú •' : '📝 Ghi chú') +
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
      return calc.normalizeLockedSnapshot(snap, state);
    }
    return calc.calculateEmployeePayroll(emp, startDate, endDate, state);
  }

  function employeeHasDataInRange(empId, startDate, endDate) {
    const hasEntry = (state.dailyEntries || []).some(function (e) {
      return e.employeeId === empId && utils.isDateInRange(e.date, startDate, endDate);
    });
    if (hasEntry) return true;
    const hasBonus = (state.bonuses || []).some(function (b) {
      return b.employeeId === empId && utils.isDateInRange(b.date, startDate, endDate);
    });
    if (hasBonus) return true;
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
    (state.bonuses || []).forEach(function (b) {
      if (b.employeeId === emp.id && b.date && b.date < emp.periodStart) monthSet.add(b.date.slice(0, 7));
    });
    (state.penalties || []).forEach(function (p) {
      if (p.employeeId === emp.id && p.date && p.date < emp.periodStart) monthSet.add(p.date.slice(0, 7));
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

  function formatBonusSubTags(bonuses) {
    const list = Array.isArray(bonuses) ? bonuses.filter(function (b) { return (b.amount || 0) > 0; }) : [];
    if (!list.length) return '';
    const labels = list
      .map(function (b) { return (b.reason || 'Thưởng').trim(); })
      .filter(Boolean);
    if (!labels.length) return list.length + ' khoản';
    const preview = labels.slice(0, 3).join(', ');
    return labels.length > 3 ? preview + ' +' + (labels.length - 3) : preview;
  }

  const PAYROLL_COL_ORDER_KEY = 'salon_payroll_current_col_order_v1';
  const DEFAULT_PAYROLL_COL_ORDER = [
    'employee',
    'netPay',
    'revenueSalary',
    'totalRevenue',
    'baseSalary',
    'unpaidTip',
    'review',
    'advance',
    'zus',
    'bonus',
    'ownerRemaining',
    'actions',
    'period',
    'status',
    'offDays'
  ];
  let payrollColOrderCache = null;

  function getPayrollColOrder() {
    try {
      const raw = localStorage.getItem(PAYROLL_COL_ORDER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = [];
          parsed.forEach(function (k) {
            if (DEFAULT_PAYROLL_COL_ORDER.indexOf(k) !== -1 && valid.indexOf(k) === -1) {
              valid.push(k);
            }
          });
          DEFAULT_PAYROLL_COL_ORDER.forEach(function (k) {
            if (valid.indexOf(k) === -1) valid.push(k);
          });
          payrollColOrderCache = valid.slice();
          return valid;
        }
      }
    } catch (err) { /* ignore */ }
    if (Array.isArray(payrollColOrderCache)) {
      return payrollColOrderCache.slice();
    }
    return DEFAULT_PAYROLL_COL_ORDER.slice();
  }

  function savePayrollColOrder(order) {
    payrollColOrderCache = Array.isArray(order) ? order.slice() : null;
    try {
      localStorage.setItem(PAYROLL_COL_ORDER_KEY, JSON.stringify(order));
    } catch (err) { /* ignore */ }
  }

  function isPayrollColOrderCustomized(order) {
    if (!Array.isArray(order) || order.length !== DEFAULT_PAYROLL_COL_ORDER.length) return false;
    for (let i = 0; i < DEFAULT_PAYROLL_COL_ORDER.length; i++) {
      if (order[i] !== DEFAULT_PAYROLL_COL_ORDER[i]) return true;
    }
    return false;
  }

  function renderPayroll() {
    const rootEl = document.getElementById('view-payroll');
    if (!rootEl) return;

    const activeEmps = getActiveEmployees();
    const empPastOptionsMap = {};
    let pastViewCount = 0;
    let firstPastRange = null;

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
        if (!firstPastRange) firstPastRange = { startDate: override.startDate, endDate: override.endDate };
        const s = getPeriodSummaryForRange(emp, override.startDate, override.endDate);
        return Object.assign({}, s, { _isViewingPast: true, _isResigned: false, _empActiveStart: emp.periodStart, _empActiveEnd: emp.periodEnd });
      }
      const activeSum = calc.getActivePeriodSummary(emp, state);
      return Object.assign({}, activeSum, { _isViewingPast: false, _isResigned: false, _empActiveStart: emp.periodStart, _empActiveEnd: emp.periodEnd });
    });

    if (firstPastRange) {
      (state.employees || []).forEach(function (emp) {
        if (!emp.isHidden) return;
        const override = uiState.payrollViewPeriod && uiState.payrollViewPeriod[emp.id];
        const targetRange =
          override && override.startDate && override.endDate ? override : firstPastRange;
        if (!calc.hasEmployeeDataInPeriod(emp.id, targetRange.startDate, targetRange.endDate, state)) {
          return;
        }
        empPastOptionsMap[emp.id] = buildEmployeePastPeriodOptions(emp);
        const s = getPeriodSummaryForRange(emp, targetRange.startDate, targetRange.endDate);
        summaries.push(
          Object.assign({}, s, {
            _isViewingPast: true,
            _isResigned: true,
            _empActiveStart: emp.periodStart,
            _empActiveEnd: emp.periodEnd
          })
        );
      });
    }

    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const mode2 = calc.getReviewMode2Settings(state);
    const configuredReviewBonus = mode2.enabled ? mode2.bonusAmount : 0;

    const validEmpIds = new Set(
      (state.employees || []).map(function (emp) { return emp.id; })
    );
    const closedAll = (state.closedPeriods || [])
      .filter(function (p) { return validEmpIds.has(p.employeeId); })
      .sort(function (a, b) {
        return (b.lockedAt || '').localeCompare(a.lockedAt || '');
      });
    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const showReviewCol =
      reviewEnabled ||
      summaries.some(function (s) {
        const rn = s.reviewNet !== undefined ? s.reviewNet : (s.reviewBonus || 0) - (s.reviewPenalty || 0);
        return rn !== 0;
      });
    const showClosedReviewCol =
      reviewEnabled ||
      closedAll.some(function (c) {
        const rn = c.reviewNet !== undefined ? c.reviewNet : (c.reviewBonus || 0) - (c.reviewPenalty || 0);
        return rn !== 0;
      });

    const colOrder = getPayrollColOrder();
    const hasCustomColOrder = isPayrollColOrderCustomized(colOrder);
    const visibleColKeys = colOrder.filter(function (key) {
      return key !== 'review' || showReviewCol;
    });

    const zusLabel = calc.getZusLabel(state);
    const payrollHeaderMap = {
      employee: { cls: '', label: 'Nhân viên' },
      netPay: { cls: 'text-right', label: 'Thực lãnh' },
      revenueSalary: { cls: 'text-right', label: 'Lương theo DT' },
      totalRevenue: { cls: 'text-right', label: 'Tổng doanh thu' },
      baseSalary: { cls: 'text-right', label: 'Lương cứng (Mốc)' },
      unpaidTip: { cls: 'text-right', label: 'Tip chưa trả' },
      review: { cls: 'text-right', label: 'Thưởng/Phạt ĐG' },
      advance: { cls: 'text-right', label: 'Tạm ứng' },
      zus: { cls: 'text-right', label: utils.escapeHTML(zusLabel) },
      bonus: { cls: 'text-right', label: 'Tiền thưởng' },
      ownerRemaining: { cls: 'text-right', label: 'Chủ còn lại' },
      actions: { cls: 'text-right', label: 'Thao tác' },
      period: { cls: '', label: 'Kỳ tính lương' },
      status: { cls: '', label: 'Trạng thái' },
      offDays: { cls: 'text-right', label: 'Ngày nghỉ' }
    };

    const payrollHeadHTML = visibleColKeys
      .map(function (key, idx) {
        const def = payrollHeaderMap[key];
        const stickyCls = key === 'employee' && idx === 0 ? ' sticky-col' : '';
        return (
          '<th class="' +
          def.cls +
          stickyCls +
          '" data-payroll-col="' +
          key +
          '">' +
          def.label +
          '</th>'
        );
      })
      .join('');

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Bảng lương &amp; Chốt kỳ lương riêng</h2>' +
      '    <p class="page-desc">Quy tắc chia đôi: ' + calc.roundingModeLabel(roundingMode) + ' · Tip cộng thẳng 100%' + (reviewEnabled && mode2.enabled ? ' · Thưởng không dính ' + mode2.excludeMin + '–' + mode2.excludeMax + '★: ' + utils.formatPLN(configuredReviewBonus, true) : '') + ' · Bấm vào ô Tiền thưởng để nhập nhanh</p>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="scroll-to-payslips">' + renderAppIcon('receipt') + ' Xuống Phiếu lương</button>' +
      '  </div>' +
      '</div>' +

      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <h3 class="card-title">Bảng lương kỳ hiện tại có ' + utils.escapeHTML(zusLabel) + ' (' + activeEmps.length + ' nhân viên)</h3>' +
      '    <span class="small text-muted">Bấm vào ô Tiền thưởng (gồm CN 1, CN 2, CN 3) để chỉnh · Chốt lương sẽ lưu snapshot cố định</span>' +
      '  </div>' +
      '  <div class="overview-kpi-toolbar">' +
      '    <span class="small text-light">' +
      (uiState.payrollColEditMode
        ? 'Đang bật sửa cột: giữ lì cột để kéo đổi vị trí, xong bấm Lưu'
        : 'Bấm "Sửa chữa cột" để sắp xếp lại thứ tự cột') +
      '</span>' +
      '    <div class="btn-group">' +
      (uiState.payrollColEditMode
        ? (hasCustomColOrder
            ? '<button type="button" class="btn btn-xs btn-outline" data-action="reset-payroll-col-order">↺ Mặc định</button>'
            : '') +
          '<button type="button" class="btn btn-xs btn-primary" data-action="save-payroll-col-order">💾 Lưu</button>'
        : '<button type="button" class="btn btn-xs btn-outline" data-action="toggle-payroll-col-edit">🛠️ Sửa chữa cột</button>') +
      '    </div>' +
      '  </div>' +
      (pastViewCount > 0
        ? '<div class="payroll-past-banner">' +
          '  <span>🕰️ Đang xem <strong>Kỳ trước đây</strong> cho <strong>' + pastViewCount + '</strong> nhân viên (không làm thay đổi kỳ hiện tại đang chạy).</span>' +
          '  <button class="btn btn-xs btn-outline" data-action="reset-all-view-periods">↩️ Về tất cả kỳ hiện tại</button>' +
          '</div>'
        : '') +
      '  <div id="payroll-current-table-wrap" class="table-wrap payroll-table-wrap' +
      (uiState.payrollColEditMode ? ' is-col-edit-mode' : '') +
      '">' +
      '    <table class="data-table payroll-current-table">' +
      '      <thead>' +
      '        <tr>' +
      payrollHeadHTML +
      '        </tr>' +
      '      </thead>' +
      '      <tbody>' +
      summaries
        .map(function (s) {
          const modeLabel = s.formulaMode === 'split' ? '50/50' : 'Lương cứng';
          const rbVal = s.reviewBonus || 0;
          const rpVal = s.reviewPenalty || 0;
          const rNet = s.reviewNet !== undefined ? s.reviewNet : rbVal - rpVal;
          const badCnt = s.badRatingCount || 0;
          const m2BadCnt = s.mode2BadRatingCount || 0;
          const bonusVal = Math.max(0, Math.trunc(Number(s.totalBonus) || 0));
          const bonusSub = formatBonusSubTags(s.bonuses);
          const zusVal = Math.max(0, Math.trunc(Number(s.totalZus) || 0));

          const zusCellHTML = s.isSnapshot
            ? '<div class="' + (zusVal > 0 ? 'text-warning fw-600' : 'text-muted') + '">' +
              (zusVal > 0 ? '-' + utils.formatPLN(zusVal, true) : '0') +
              '</div>'
            : '<button type="button" class="payroll-edit-cell-btn' + (zusVal > 0 ? ' has-val is-zus' : '') + '" data-action="edit-emp-zus" data-emp-id="' + utils.escapeHTML(s.employeeId) + '" data-start="' + utils.escapeHTML(s.startDate) + '" data-end="' + utils.escapeHTML(s.endDate) + '" title="Nhập / sửa tiền ZUS chi hộ trong kỳ">' +
              '  <span class="payroll-edit-val money">' + (zusVal > 0 ? '-' + utils.formatPLN(zusVal, false) : '0') + '</span>' +
              '  <span class="payroll-edit-icon" aria-hidden="true">✏️</span>' +
              '</button>';

          const bonusCellHTML = s.isSnapshot
            ? '<div class="' + (bonusVal > 0 ? 'text-success fw-600' : 'text-muted') + '">' +
              (bonusVal > 0 ? '+' + utils.formatPLN(bonusVal, true) : '0') +
              '</div>' +
              (bonusSub ? '<div class="payroll-cell-sub">' + utils.escapeHTML(bonusSub) + '</div>' : '')
            : '<button type="button" class="payroll-edit-cell-btn' + (bonusVal > 0 ? ' has-val is-bonus' : '') + '" data-action="edit-emp-bonus" data-emp-id="' + utils.escapeHTML(s.employeeId) + '" data-start="' + utils.escapeHTML(s.startDate) + '" data-end="' + utils.escapeHTML(s.endDate) + '" title="Nhập / sửa Tiền thưởng (gồm CN 1, CN 2, CN 3)">' +
              '  <span class="payroll-edit-val money">' + (bonusVal > 0 ? '+' + utils.formatPLN(bonusVal, false) : '0') + '</span>' +
              '  <span class="payroll-edit-icon" aria-hidden="true">✏️</span>' +
              '</button>' +
              (bonusSub ? '<div class="payroll-cell-sub">' + utils.escapeHTML(bonusSub) + '</div>' : '');

          const reviewBonusCell =
            rNet > 0
              ? '<span class="text-success fw-600">+' + utils.formatPLN(rNet, true) + '</span><br><span class="small text-light">' + (rpVal > 0 ? '+' + utils.formatPLN(rbVal) + '/-' + utils.formatPLN(rpVal) : 'Đạt tốt') + '</span>'
              : rNet < 0
              ? '<span class="text-danger fw-600">-' + utils.formatPLN(Math.abs(rNet), true) + '</span><br><span class="small text-danger">' + badCnt + ' lần phạt sao</span>'
              : badCnt > 0 || m2BadCnt > 0
              ? '<span class="text-danger fw-600">0</span><br><span class="small text-danger">' + (badCnt || m2BadCnt) + ' lần sao xấu</span>'
              : '<span class="text-muted">0</span>';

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

          const cellMap = {
            employee: {
              cls: 'fw-bold',
              html:
                utils.escapeHTML(s.employeeName) +
                (s._isResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') +
                (s._isViewingPast ? '<br><span class="badge badge-warning">Kỳ trước</span>' : '')
            },
            netPay: {
              cls: 'text-right money payroll-netpay-cell',
              html: utils.formatPLN(s.netPay, true)
            },
            revenueSalary: {
              cls: 'text-right money text-primary fw-600',
              html: utils.formatPLN(s.revenueSalary, true) + '<br><span class="small text-light">' + modeLabel + '</span>'
            },
            totalRevenue: {
              cls: 'text-right money fw-bold',
              html: utils.formatPLN(s.totalRevenue, true)
            },
            baseSalary: {
              cls: 'text-right money',
              html: utils.formatPLN(s.baseSalary, true) + '<br><span class="small text-light">Mốc: ' + utils.formatPLN(s.splitThreshold, true) + '</span>'
            },
            unpaidTip: {
              cls: 'text-right money text-success',
              html: '+' + utils.formatPLN(s.unpaidTip !== undefined ? s.unpaidTip : (s.totalTip || 0), true)
            },
            review: {
              cls: 'text-right money',
              html: reviewBonusCell
            },
            advance: {
              cls: 'text-right money text-warning',
              html: '-' + utils.formatPLN(s.totalAdvance)
            },
            zus: {
              cls: 'text-right money payroll-edit-cell',
              html: zusCellHTML
            },
            bonus: {
              cls: 'text-right money payroll-edit-cell',
              html: bonusCellHTML
            },
            ownerRemaining: {
              cls: 'text-right money fw-bold',
              style: 'color:var(--indigo)',
              html: utils.formatPLN(s.ownerRemaining, true)
            },
            actions: {
              cls: 'text-right',
              html: '<div class="payroll-actions-group">' + actionBtns + '</div>'
            },
            period: {
              cls: 'small payroll-period-cell',
              html:
                '<div class="payroll-period-dates">' +
                utils.formatDateVN(s.startDate) +
                ' → ' +
                utils.formatDateVN(s.endDate) +
                '</div>' +
                periodSelectHTML
            },
            status: {
              cls: '',
              html: statusBadgeHTML(s.status) + (s.isSnapshot ? '<br><span class="small text-light">Snapshot</span>' : '')
            },
            offDays: {
              cls: 'text-right num fw-600',
              html: String(s.offDays || 0)
            }
          };

          const rowCellsHTML = visibleColKeys
            .map(function (key, idx) {
              const c = cellMap[key];
              const stickyCls = key === 'employee' && idx === 0 ? ' sticky-col' : '';
              return (
                '<td class="' +
                c.cls +
                stickyCls +
                '" data-payroll-col="' +
                key +
                '"' +
                (c.style ? ' style="' + c.style + '"' : '') +
                '>' +
                c.html +
                '</td>'
              );
            })
            .join('');

          return (
            '<tr' + (s._isViewingPast ? ' class="payroll-row-past"' : '') + '>' +
            rowCellsHTML +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      (function () {
        const safeSummaries = Array.isArray(summaries) ? summaries : [];
        const hasPayrollRev = safeSummaries.some(function (s) {
          return (Number(s && s.totalRevenue) || 0) > 0;
        });
        return (
          '<div class="card mb-3">' +
          '  <div class="card-header">' +
          '    <div>' +
          '      <h3 class="card-title">' + renderAppIcon('stats') + ' Biểu đồ so sánh doanh thu giữa các nhân viên</h3>' +
          '      <div class="small text-muted">Doanh thu kỳ hiện tại của từng nhân viên</div>' +
          '    </div>' +
          '  </div>' +
          (safeSummaries.length > 0 && hasPayrollRev
            ? '  <div class="chart-container">' +
              '    <canvas id="chart-payroll-emp-rev"></canvas>' +
              '    <div id="tooltip-payroll-emp-rev" class="chart-tooltip hidden"></div>' +
              '  </div>'
            : '  <div class="empty-state" style="padding:18px 12px">Chưa có doanh thu nhân viên trong kỳ hiện tại.</div>') +
          '</div>'
        );
      })() +

      '<div id="payroll-payslips-section" class="mb-3"></div>' +

      '<details class="card payroll-accordion">' +
      '  <summary class="payroll-accordion-summary">' +
      '    <h3 class="card-title">Lịch sử tất cả kỳ lương đã chốt (Snapshot cố định)</h3>' +
      '    <span class="payroll-accordion-meta">' +
      '      <span class="small text-muted">' + closedAll.length + ' kỳ đã lưu</span>' +
      '      <span class="payroll-accordion-arrow" aria-hidden="true">▼</span>' +
      '    </span>' +
      '  </summary>' +
      '  <div class="payroll-accordion-body">' +
      (closedAll.length === 0
        ? '<p class="text-muted mt-2 mb-0">Chưa có kỳ lương nào được chốt. Bấm "Chốt lương" ở bảng trên để lưu snapshot kỳ lương.</p>'
        : '<div class="table-wrap mt-2"><table class="data-table">' +
          '<thead><tr>' +
          '<th>Nhân viên</th>' +
          '<th class="text-right">Tiền thưởng</th>' +
          '<th class="text-right">Lương cứng lúc chốt</th>' +
          '<th class="text-right">Doanh thu</th>' +
          '<th class="text-right">Tip</th>' +
          (showClosedReviewCol ? '<th class="text-right">ĐG sao</th>' : '') +
          '<th class="text-right">Thực lãnh</th>' +
          '<th class="text-right">Chủ còn lại</th>' +
          '<th class="text-right">Thao tác</th>' +
          '<th>Kỳ lương</th>' +
          '<th>Trạng thái</th>' +
          '<th>Ngày chốt / Thanh toán</th>' +
          '</tr></thead><tbody>' +
          closedAll
            .map(function (c) {
              const rNetSnap = c.reviewNet !== undefined ? c.reviewNet : (c.reviewBonus || 0) - (c.reviewPenalty || 0);
              const bSnap = c.totalBonus || 0;
              const snapEmp = getEmployee(c.employeeId);
              const isSnapResigned = Boolean(snapEmp && snapEmp.isHidden);
              return (
                '<tr>' +
                '<td class="fw-bold">' + utils.escapeHTML(c.employeeName) + (isSnapResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') + '</td>' +
                '<td class="text-right money ' + (bSnap > 0 ? 'text-success' : 'text-muted') + '">' + (bSnap > 0 ? '+' + utils.formatPLN(bSnap, true) : '0') + '</td>' +
                '<td class="text-right money">' + utils.formatPLN(c.baseSalary, true) + '</td>' +
                '<td class="text-right money fw-600">' + utils.formatPLN(c.totalRevenue, true) + '</td>' +
                '<td class="text-right money text-success">+' + utils.formatPLN(c.totalTip || 0, true) + '</td>' +
                (showClosedReviewCol
                  ? '<td class="text-right money ' + (rNetSnap > 0 ? 'text-success' : rNetSnap < 0 ? 'text-danger' : 'text-muted') + '">' + (rNetSnap !== 0 ? utils.formatSignedPLN(rNetSnap, true) : '0') + '</td>'
                  : '') +
                '<td class="text-right money fw-bold text-primary">' + utils.formatPLN(c.netPay, true) + '</td>' +
                '<td class="text-right money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(c.ownerRemaining, true) + '</td>' +
                '<td class="text-right"><div class="payroll-actions-group">' +
                '<button class="btn btn-xs btn-outline" data-action="view-snapshot-payslip" data-snapshot-id="' + utils.escapeHTML(c.id) + '">🧾 Phiếu</button>' +
                (c.status === 'locked'
                  ? '<button class="btn btn-xs btn-success" data-action="mark-paid" data-snapshot-id="' + utils.escapeHTML(c.id) + '">✅ Đã trả</button>'
                  : '') +
                '<button class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(c.id) + '">🔓 Mở khóa</button>' +
                '</div></td>' +
                '<td class="small">' + utils.formatDateVN(c.startDate) + ' – ' + utils.formatDateVN(c.endDate) + '</td>' +
                '<td>' + statusBadgeHTML(c.status) + '</td>' +
                '<td class="small">' +
                'Chốt: ' + utils.formatDateTimeVN(c.lockedAt) +
                (c.paidAt ? '<br>Trả: ' + utils.formatDateTimeVN(c.paidAt) : '') +
                '</td>' +
                '</tr>'
              );
            })
            .join('') +
          '</tbody></table></div>') +
      '  </div>' +
      '</details>';

    renderPayslips();
    requestAnimationFrame(function () {
      const c = document.getElementById('chart-payroll-emp-rev');
      const tt = document.getElementById('tooltip-payroll-emp-rev');
      if (c && Array.isArray(summaries) && summaries.length > 0) {
        try {
          charts.renderEmployeeRevenueChart(c, tt, summaries, {
            emptyText: 'Chưa có doanh thu trong kỳ hiện tại'
          });
        } catch (err) { /* ignore */ }
      }
    });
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
        const rbSnap = Math.max(0, Math.trunc(Number(snap.reviewBonus) || 0));
        const rpSnap = Math.max(0, Math.trunc(Number(snap.reviewPenalty) || 0));
        const rNetSnap =
          snap.reviewNet !== undefined ? Math.trunc(Number(snap.reviewNet) || 0) : rbSnap - rpSnap;
        const bSnap = snap.totalBonus || 0;
        return [
          Object.assign(
            {
              totalTip: 0,
              totalBonus: 0,
              totalZus: 0,
              zusEntries: [],
              reviewEnabled: calc.isReviewFeatureEnabled(state),
              reviewBonus: rbSnap,
              reviewPenalty: rpSnap,
              reviewNet: rNetSnap,
              reviewBonusConfig: 0,
              reviewBonusEligible: false,
              badRatingCount: 0,
              bonuses: [],
              ratings: [],
              shopSalaryCost: snap.revenueSalary + rNetSnap + bSnap,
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
    if (!emp) return [];
    if (
      emp.isHidden &&
      !calc.hasEmployeeDataInPeriod(emp.id, emp.periodStart, emp.periodEnd, state)
    ) {
      const pastOpts = buildEmployeePastPeriodOptions(emp);
      const firstWithData = pastOpts.find(function (o) { return o.hasData || o.snapshot; });
      if (firstWithData) {
        return [getPeriodSummaryForRange(emp, firstWithData.startDate, firstWithData.endDate)];
      }
    }
    return [calc.getActivePeriodSummary(emp, state)];
  }

  function renderPayslips() {
    const rootEl = document.getElementById('payroll-payslips-section') || document.getElementById('view-payslips');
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
      '    <h2 class="page-title">Phiếu lương chi tiết</h2>' +
      '    <p class="page-desc">Xem rút gọn / toàn bộ, chốt phiếu vào Lưu trữ và xuất PDF / ảnh PNG</p>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="btn btn-primary btn-sm" id="btn-print-all-payslips">🖨️ Xuất PDF / In (' + summaries.length + ')</button>' +
      '  </div>' +
      '</div>' +

      (customPeriod && customEmp && uiState.payslipSnapshotId === 'active'
        ? '<div class="payroll-past-banner">' +
          '  <span>🕰️ Đang xem Phiếu lương <strong>Kỳ trước đây</strong> của <strong>' + utils.escapeHTML(customEmp.name) + '</strong> (' + utils.formatDateVN(customPeriod.startDate) + ' – ' + utils.formatDateVN(customPeriod.endDate) + ').</span>' +
          '  <button class="btn btn-xs btn-outline" data-action="reset-payslip-custom-period">↩️ Về kỳ hiện tại</button>' +
          '</div>'
        : '') +

      summaries.map(function (s) { return buildPayslipCardHTML(s, true); }).join('') +

      renderPayslipArchiveSectionHTML(closedList);
  }

  function renderPayslipArchiveSectionHTML(closedList) {
    const list = Array.isArray(closedList) ? closedList : [];
    const monthGroupsMap = {};
    list.forEach(function (c) {
      const ym = c && c.startDate && c.startDate.length >= 7 ? c.startDate.slice(0, 7) : '0000-00';
      if (!monthGroupsMap[ym]) monthGroupsMap[ym] = [];
      monthGroupsMap[ym].push(c);
    });
    const monthKeys = Object.keys(monthGroupsMap).sort(function (a, b) {
      return b.localeCompare(a);
    });

    const groupsHTML = monthKeys
      .map(function (ym) {
        const parts = ym.split('-');
        const monthLabel =
          parts.length === 2 && ym !== '0000-00'
            ? 'Tháng ' + parseInt(parts[1], 10) + '/' + parts[0]
            : 'Khác';
        const items = monthGroupsMap[ym].slice().sort(function (a, b) {
          return (b.lockedAt || '').localeCompare(a.lockedAt || '');
        });
        return (
          '<div class="archive-month-group">' +
          '  <div class="archive-month-title">' +
          '    <span>📅 ' + utils.escapeHTML(monthLabel) + '</span>' +
          '    <span class="small text-muted">' + items.length + ' phiếu</span>' +
          '  </div>' +
          '  <div class="archive-list">' +
          items
            .map(function (c) {
              const snapEmp = getEmployee(c.employeeId);
              const isResigned = Boolean(snapEmp && snapEmp.isHidden);
              const isSelected = uiState.payslipSnapshotId === c.id;
              return (
                '<div class="archive-item' + (isSelected ? ' is-active' : '') + '" data-archive-id="' + utils.escapeHTML(c.id) + '">' +
                '  <div class="archive-item-main" data-action="view-archive-payslip" data-snapshot-id="' + utils.escapeHTML(c.id) + '" title="Bấm để xem lại chi tiết phiếu lương">' +
                '    <div class="archive-item-top">' +
                '      <span class="archive-item-name">' + utils.escapeHTML(c.employeeName) + '</span>' +
                (isResigned ? '<span class="badge badge-neutral">Nghỉ việc</span>' : '') +
                statusBadgeHTML(c.status) +
                '    </div>' +
                '    <div class="archive-item-meta">' +
                '      <span>' + utils.escapeHTML(monthLabel) + '</span>' +
                '      <span>·</span>' +
                '      <span>' + utils.formatDateVN(c.startDate) + ' – ' + utils.formatDateVN(c.endDate) + '</span>' +
                '    </div>' +
                '  </div>' +
                '  <div class="archive-item-right">' +
                '    <span class="archive-item-amount money">' + utils.formatPLN(c.netPay, true) + '</span>' +
                '    <button type="button" class="btn btn-xs btn-danger" data-action="delete-archive-payslip" data-snapshot-id="' + utils.escapeHTML(c.id) + '" title="Xóa phiếu khỏi Lưu trữ">🗑️ Xóa</button>' +
                '  </div>' +
                '</div>'
              );
            })
            .join('') +
          '  </div>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<details class="card payslip-archive-card mb-3 no-print payroll-accordion" id="payslip-archive-section">' +
      '  <summary class="payroll-accordion-summary">' +
      '    <h3 class="card-title">' + renderAppIcon('archive') + ' Lưu trữ (' + list.length + ' phiếu)</h3>' +
      '    <span class="payroll-accordion-meta">' +
      '      <span class="payroll-accordion-arrow" aria-hidden="true">▼</span>' +
      '    </span>' +
      '  </summary>' +
      '  <div class="payroll-accordion-body">' +
      '    <div class="small text-muted mt-2 mb-2">Tự động lưu cố định khi chốt / hoàn thành phiếu lương · Bấm vào phiếu để xem lại chi tiết</div>' +
      (list.length === 0
        ? '<p class="text-muted small mb-0">Chưa có phiếu lương nào trong Lưu trữ. Khi bấm chốt lương hoặc "Lưu / Chốt phiếu", bản ghi sẽ tự động lưu tại đây.</p>'
        : groupsHTML) +
      '  </div>' +
      '</details>'
    );
  }

  const PAYSLIP_AUTO_NOTES_ABOVE_BASE = [
    "Ting ting! Chúc mừng bạn đã chính thức 'đè bẹp' lương cứng. Tháng này nhớ bao cả team trà sữa nhé!",
    "Đỉnh của chóp! Lương tháng này nhìn muốn 'rơi nước mắt' vì... quá dày. Cứ đà này mấy chốc mà mua nhà mua xe!",
    "Lương cứng tuổi gì với bạn tháng này! Cảm ơn 'đôi bàn tay vàng' đã giúp khách đẹp lung linh và giúp ví tiền mình rủng rỉnh.",
    "Nghe đồn tháng này bạn làm việc quên ăn quên ngủ, giờ thì đến lúc 'đếm tiền mỏi tay' rồi nhé. Quá khét luôn!",
    "Tháng này bạn đúng là 'cá mập' của salon. Tự thưởng cho mình một bữa thật ngon đi, bạn xứng đáng 10 điểm không có nhưng!",
    'Chúc mừng bạn đã bứt phá xuất sắc tháng này! Thu nhập vượt lương cứng là kết quả hoàn toàn xứng đáng cho sự nỗ lực và tay nghề của bạn.',
    'Một tháng thật rực rỡ! Cảm ơn bạn đã chăm sóc khách hàng tận tâm để mang về doanh thu và mức lương vượt mong đợi.',
    'Năng lượng và sự chuyên nghiệp của bạn tháng này quá tuyệt vời! Cứ giữ vững phong độ đỉnh cao này nhé.',
    'Thành quả ngọt ngào cho những giờ làm việc hết mình! Chúc mừng bạn đã chính thức vượt mốc lương cứng tháng này.',
    "Tháng này bạn đúng là 'ngôi sao' của salon! Cảm ơn vì những đóng góp tuyệt vời của bạn.",
    'Công sức của bạn luôn được nhìn thấy và trân trọng. Chúc mừng một tháng làm việc đại thành công!',
    'Chưa bao giờ bạn làm cả nhà thất vọng! Hy vọng con số vượt trội tháng này sẽ là động lực để bạn chinh phục những mốc cao hơn nữa.'
  ];

  const PAYSLIP_AUTO_NOTES_BELOW_BASE = [
    "Đừng buồn nha, tháng này 'nằm im chờ thời', tháng sau vùng lên thành 'thế lực' của salon. Sếp luôn tin bạn làm được!",
    "Tháng này hơi 'hẻo' xíu nhưng đừng tụt mood. Chăm chỉ cày cuốc thêm chút nữa, tháng sau ting ting kêu giòn tan luôn!",
    'Cảm ơn bạn đã luôn cố gắng và gắn bó cùng salon tháng qua. Đừng quá áp lực nhé, tháng tới chúng ta cùng nhau tăng tốc!',
    'Mỗi tháng đều là một bước đệm. Cảm ơn sự chăm chỉ của bạn, chúc bạn tháng mới thật nhiều khách và sớm bứt phá doanh thu!',
    'Đừng nản lòng nhé! Ai cũng có những tháng chậm lại một chút để lấy đà. Cả team luôn ở đây hỗ trợ bạn trong tháng tới.',
    'Tay nghề và thái độ của bạn là điều salon luôn trân trọng. Cố gắng thêm một chút nữa, tháng sau chắc chắn bạn sẽ vượt mốc lương cứng!',
    'Hành trình nào cũng có lúc lên lúc xuống. Giữ vững tinh thần lạc quan, tháng mới khách đông, doanh thu rực rỡ sẽ đến với bạn!',
    'Tháng này chưa đạt mục tiêu nhưng sự kiên trì của bạn rất đáng khen. Nghỉ ngơi nạp lại năng lượng để tháng tới bùng nổ hơn nhé!',
    'Mục tiêu vượt lương cứng chỉ cách bạn một bước nữa thôi. Cố gắng lên, cả salon luôn tin tưởng vào năng lực của bạn!',
    'Cảm ơn bạn đã đồng hành cùng salon suốt tháng qua. Chúc bạn tháng tới luôn vui vẻ, gặp nhiều khách hàng dễ thương và doanh thu thật tốt.',
    'Con số tháng này chưa nói lên hết năng lực của bạn đâu. Cứ kiên trì trau dồi và tận tâm với khách, thành quả lớn sẽ sớm gõ cửa!',
    "Chưa vượt lương cứng thì tháng sau vượt! Quan trọng là tinh thần vẫn phải 'chất' và đi làm vẫn vui như đi hội nhé!"
  ];

  function pickAndRecordAutoPayslipNote(st, empId, isAboveBase) {
    const pool = isAboveBase ? PAYSLIP_AUTO_NOTES_ABOVE_BASE : PAYSLIP_AUTO_NOTES_BELOW_BASE;
    if (!pool.length) return '';
    const groupKey = isAboveBase ? 'above' : 'below';
    if (!st || !empId) {
      return pool[Math.floor(Math.random() * pool.length)] || '';
    }
    st.settings = st.settings && typeof st.settings === 'object' ? st.settings : {};
    st.settings.autoPayslipNoteHistory =
      st.settings.autoPayslipNoteHistory && typeof st.settings.autoPayslipNoteHistory === 'object'
        ? st.settings.autoPayslipNoteHistory
        : {};
    const empHist =
      st.settings.autoPayslipNoteHistory[empId] && typeof st.settings.autoPayslipNoteHistory[empId] === 'object'
        ? st.settings.autoPayslipNoteHistory[empId]
        : { above: [], below: [] };
    let used = Array.isArray(empHist[groupKey])
      ? empHist[groupKey].filter(function (idx) {
          return Number.isInteger(idx) && idx >= 0 && idx < pool.length;
        })
      : [];
    let available = [];
    for (let i = 0; i < pool.length; i++) {
      if (used.indexOf(i) === -1) available.push(i);
    }
    if (!available.length) {
      used = [];
      available = pool.map(function (_, idx) { return idx; });
    }
    const pickedIdx = available[Math.floor(Math.random() * available.length)];
    try {
      if (!getSuperAdminInspectFlags().isLockedReadOnly) {
        used.push(pickedIdx);
        empHist[groupKey] = used.slice(-pool.length);
        st.settings.autoPayslipNoteHistory[empId] = empHist;
      }
    } catch (e) { /* ignore */ }
    return pool[pickedIdx] || '';
  }

  function getPayslipNoteKey(employeeId, startDate, endDate) {
    return String(employeeId || '') + '|' + String(startDate || '') + '|' + String(endDate || '');
  }

  function getPayslipNote(s) {
    if (!s) return '';
    const map = state.settings && state.settings.payslipNotes;
    const key = getPayslipNoteKey(s.employeeId, s.startDate, s.endDate);
    if (map && typeof map[key] === 'string' && map[key].trim()) {
      return map[key].trim();
    }
    if (typeof s.payslipNote === 'string' && s.payslipNote.trim()) {
      return s.payslipNote.trim();
    }
    return '';
  }

  function getPortalPayslipNote(empId, startDate, endDate, summary) {
    const exact = getPayslipNote(summary);
    if (exact) return exact;
    const map = state.settings && state.settings.payslipNotes;
    if (map && typeof map === 'object') {
      const prefix = String(empId || '') + '|';
      const keys = Object.keys(map);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (!k.startsWith(prefix)) continue;
        const val = typeof map[k] === 'string' ? map[k].trim() : '';
        if (!val) continue;
        const parts = k.split('|');
        const kStart = parts[1] || '';
        const kEnd = parts[2] || '';
        if (kStart && kEnd && kStart <= endDate && kEnd >= startDate) {
          return val;
        }
      }
    }
    return '';
  }

  function buildPayslipCardHTML(s, withActions) {
    const allDays = s.dailyBreakdown || [];
    const formatCompactDM = function (iso) {
      if (!iso || typeof iso !== 'string') return '';
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? parseInt(m[3], 10) + '/' + parseInt(m[2], 10) : iso;
    };
    const rowsPerCol = allDays.length ? Math.ceil(allDays.length / 3) : 0;
    const dayColumns = rowsPerCol
      ? [
          allDays.slice(0, rowsPerCol),
          allDays.slice(rowsPerCol, rowsPerCol * 2),
          allDays.slice(rowsPerCol * 2)
        ]
      : [];

    const key = s.snapshotId || s.employeeId;
    const rbVal = s.reviewBonus || 0;
    const rpVal = s.reviewPenalty || 0;
    const rNet = s.reviewNet !== undefined ? s.reviewNet : rbVal - rpVal;
    const showReview = s.reviewEnabled !== false || rNet !== 0 || rbVal > 0 || rpVal > 0;
    const bonusVal = s.totalBonus || 0;
    const badCnt = s.badRatingCount || 0;
    const m2BadCnt = s.mode2BadRatingCount || 0;
    const rbNoteText =
      rbVal > 0 && rpVal > 0
        ? 'Thưởng +' + utils.formatPLN(rbVal) + ' / Phạt -' + utils.formatPLN(rpVal)
        : rpVal > 0
        ? 'Có ' + badCnt + ' đánh giá bị phạt'
        : rbVal > 0
        ? 'Đạt thưởng đánh giá'
        : badCnt > 0 || m2BadCnt > 0
        ? 'Mất thưởng — Có ' + (badCnt || m2BadCnt) + ' đánh giá rơi vào sao xấu'
        : '0';
    const shopCostVal =
      s.shopSalaryCost !== undefined
        ? s.shopSalaryCost
        : s.revenueSalary + rNet + bonusVal;

    const cardEmp = getEmployee(s.employeeId);
    const isCardResigned = Boolean(cardEmp && cardEmp.isHidden);
    const isExpanded = !withActions || Boolean(uiState.expandedPayslips && uiState.expandedPayslips[key]);
    const isLockedPayslip = Boolean(s && (s.isSnapshot || s.status === 'locked' || s.status === 'paid'));
    const rawAutoPayslipNote =
      isLockedPayslip && typeof s.autoPayslipNote === 'string' ? s.autoPayslipNote.trim() : '';
    const autoPayslipNoteText = rawAutoPayslipNote
      .replace(/^\s*(?:✨\s*)?Ghi chú tự động\s*[:：\-–—]*\s*/i, '')
      .trim();
    const payslipNoteText = getPayslipNote(s);

    const safeEmpNameUpper = String((s && s.employeeName) || 'NHÂN VIÊN').toUpperCase();
    const safeSalonName = String((typeof getAppName === 'function' ? getAppName() : '') || '').trim() || 'Salon của tôi';

    return (
      '<article class="payslip-sheet' + (isExpanded ? '' : ' is-collapsed') + '" data-payslip-key="' + utils.escapeHTML(key) + '">' +
      '  <div class="payslip-top"' + (isExpanded ? '' : ' style="margin-bottom:0;padding-bottom:0;border-bottom:none"') + '>' +
      (!withActions
        ? '    <div style="width:100%;text-align:center">' +
          '      <div class="payslip-export-salon" style="font-size:18px;font-weight:800;line-height:1.3;text-align:center">' + utils.escapeHTML(safeSalonName) + '</div>' +
          '      <h3 style="margin:2.2em 0 0;font-size:18px;font-weight:800;text-align:center">PHIẾU LƯƠNG: ' + utils.escapeHTML(safeEmpNameUpper) + (isCardResigned ? ' <span class="badge badge-neutral" style="font-size:11px;vertical-align:middle">Nghỉ việc</span>' : '') + '</h3>' +
          '      <div class="small text-muted mt-1" style="text-align:center">' +
          '        Kỳ tính lương: <strong>' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + '</strong>' +
          '        · Trạng thái: ' + statusBadgeHTML(s.status) +
          (s.isSnapshot && withActions
            ? ' <button type="button" class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(s.snapshotId || key) + '" title="Khôi phục về trạng thái chưa chốt để chỉnh sửa">↩️ Khôi phục</button>'
            : s.isSnapshot
            ? ' <span class="badge badge-neutral">Bản chốt cố định</span>'
            : '') +
          '      </div>' +
          '      <div class="small text-muted mt-1" style="text-align:center">' +
          '        Ngày làm thực tế: <strong>' + s.workingDays + '</strong> · Ngày nghỉ: <strong>' + s.offDays + '</strong> · Ngày chưa có dữ liệu: <strong>' + s.noDataDays + '</strong> (Tổng ' + s.totalPeriodDays + ' ngày trong kỳ)' +
          '      </div>' +
          '    </div>'
        : '    <div>' +
          '      <div class="small fw-600 text-muted">' + utils.escapeHTML(getAppName()) + '</div>' +
          '      <h3 style="margin:0;font-size:18px;font-weight:800">PHIẾU LƯƠNG: ' + utils.escapeHTML(safeEmpNameUpper) + (isCardResigned ? ' <span class="badge badge-neutral" style="font-size:11px;vertical-align:middle">Nghỉ việc</span>' : '') + '</h3>' +
          '      <div class="small text-muted mt-1">' +
          '        Kỳ tính lương: <strong>' + utils.formatDateVN(s.startDate) + ' – ' + utils.formatDateVN(s.endDate) + '</strong>' +
          '        · Trạng thái: ' + statusBadgeHTML(s.status) +
          (s.isSnapshot && withActions
            ? ' <button type="button" class="btn btn-xs btn-warning" data-action="unlock-snapshot" data-snapshot-id="' + utils.escapeHTML(s.snapshotId || key) + '" title="Khôi phục về trạng thái chưa chốt để chỉnh sửa">↩️ Khôi phục</button>'
            : s.isSnapshot
            ? ' <span class="badge badge-neutral">Bản chốt cố định</span>'
            : '') +
          (!isExpanded ? ' · Thực lãnh: <strong class="money text-primary">' + utils.formatPLN(s.netPay, true) + '</strong>' : '') +
          '      </div>' +
          (isExpanded
            ? '      <div class="small text-muted mt-1">' +
              '        Ngày làm thực tế: <strong>' + s.workingDays + '</strong> · Ngày nghỉ: <strong>' + s.offDays + '</strong> · Ngày chưa có dữ liệu: <strong>' + s.noDataDays + '</strong> (Tổng ' + s.totalPeriodDays + ' ngày trong kỳ)' +
              '      </div>'
            : '') +
          '    </div>') +
      (withActions
        ? '<div class="payslip-actions-row no-print">' +
          '  <button class="btn btn-xs ' + (isExpanded ? 'btn-outline' : 'btn-primary') + '" data-action="toggle-payslip-expand" data-key="' + utils.escapeHTML(key) + '">' + (isExpanded ? '▲ Rút gọn' : '▼ Xem toàn bộ') + '</button>' +
          (!s.isSnapshot
            ? '  <button class="btn btn-xs btn-warning" data-action="payslip-save-snapshot" data-key="' + utils.escapeHTML(key) + '">💾 Chốt phiếu</button>'
            : '') +
          '  <button class="btn btn-xs btn-primary" data-action="payslip-pdf" data-key="' + utils.escapeHTML(key) + '">🖨️ In PDF</button>' +
          '  <button class="btn btn-xs btn-indigo" data-action="payslip-png" data-key="' + utils.escapeHTML(key) + '">🖼️ PNG</button>' +
          '</div>'
        : '') +
      '  </div>' +

      (isExpanded
        ? '  <div class="grid grid-2 mb-2">' +
      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">Chi tiết tính lương nhân viên</div>' +
      '      <div class="summary-line"><span>Lương cứng tối thiểu</span><span class="money fw-600">' + utils.formatPLN(s.baseSalary, true) + '</span></div>' +
      '      <div class="summary-line"><span>Mốc chia 50/50 (2 × Lương cứng)</span><span class="money">' + utils.formatPLN(s.splitThreshold, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tổng doanh thu trong kỳ</span><span class="money fw-bold">' + utils.formatPLN(s.totalRevenue, true) + '</span></div>' +
      '      <div class="summary-line"><span>Lương theo doanh thu (' + (s.formulaMode === 'split' ? 'Ăn chia 50/50 · ' + calc.roundingModeLabel(s.roundingMode) : 'Dưới/bằng mốc → Lương cứng') + ')</span><span class="money fw-bold text-primary">' + utils.formatPLN(s.revenueSalary, true) + '</span></div>' +
      (function () {
        if (!s || s.formulaMode === 'split') return '';
        const extraSunCnt = Math.max(0, Math.trunc(Number(s.extraSundaysCount) || 0));
        const extraHolCnt = Math.max(0, Math.trunc(Number(s.extraHolidaysCount) || 0));
        const sunRev = Math.max(0, Math.trunc(Number(s.sundayExtraRev) || 0));
        const holRev = Math.max(0, Math.trunc(Number(s.holidayExtraRev) || 0));
        const extraRevVal = Math.max(0, Math.trunc(Number(s.extraRev) || (sunRev + holRev)));
        if (extraRevVal <= 0 && extraSunCnt <= 0 && extraHolCnt <= 0) return '';
        const baseSalVal = Math.max(0, Math.trunc(Number(s.baseSalary) || 0));
        const revSalVal = Math.max(0, Math.trunc(Number(s.revenueSalary) || 0));
        const halfExtraVal = Math.max(0, revSalVal - baseSalVal);
        const parts = [];
        if (extraSunCnt > 0) parts.push(extraSunCnt + ' CN làm thêm');
        if (extraHolCnt > 0) parts.push(extraHolCnt + ' ngày lễ đi làm');
        return (
          '      <div class="small text-muted" style="margin:-2px 0 6px 0;line-height:1.4">' +
          '        Chi tiết: Lương cứng <strong>' + utils.formatPLN(baseSalVal) + '</strong>' +
          (parts.length ? ' · ' + utils.escapeHTML(parts.join(' + ')) : '') +
          ' (DT: ' + utils.formatPLN(extraRevVal) + ') → ' +
          utils.formatPLN(baseSalVal) + ' + (' + utils.formatPLN(sunRev) + ' + ' + utils.formatPLN(holRev) + ') / 2 = ' +
          utils.formatPLN(baseSalVal) + ' + ' + utils.formatPLN(halfExtraVal) +
          '      </div>'
        );
      })() +
      (function () {
        const totalTipVal = Math.max(0, Math.trunc(Number(s.totalTip) || 0));
        const paidTipVal = Math.max(0, Math.trunc(Number(s.paidTip) || 0));
        const unpaidTipVal =
          s.unpaidTip !== undefined
            ? Math.max(0, Math.trunc(Number(s.unpaidTip) || 0))
            : Math.max(0, totalTipVal - paidTipVal);
        return (
          '      <div class="summary-line"><span>Tổng tip <span class="small text-light">(tham chiếu)</span></span><span class="money text-muted">' +
          utils.formatPLN(totalTipVal, true) +
          '</span></div>' +
          '      <div class="summary-line"><span>Tip chưa trả <span class="small text-light">(cộng vào lương)</span></span><span class="money text-success fw-600">+' +
          utils.formatPLN(unpaidTipVal, true) +
          '</span></div>'
        );
      })() +
      '      <div class="summary-line"><span>Tiền thưởng (+)</span><span class="money fw-600 ' + (bonusVal > 0 ? 'text-success' : 'text-muted') + '">' + (bonusVal > 0 ? '+' + utils.formatPLN(bonusVal, true) : '0') + '</span></div>' +
      (showReview
        ? '      <div class="summary-line"><span>Thưởng/Phạt đánh giá sao (' + utils.escapeHTML(rbNoteText) + ')</span><span class="money fw-600 ' + (rNet > 0 ? 'text-success' : rNet < 0 || badCnt > 0 ? 'text-danger' : 'text-muted') + '">' + (rNet !== 0 ? utils.formatSignedPLN(rNet, true) : '0') + '</span></div>'
        : '') +
      '      <div class="summary-line"><span>Đã tạm ứng (-)</span><span class="money text-warning">-' + utils.formatPLN(s.totalAdvance || 0, true) + '</span></div>' +
      '      <div class="summary-line"><span>' + utils.escapeHTML((s && s.isSnapshot && s.zusLabel) ? s.zusLabel : calc.getZusLabel(state)) + ' (chi hộ) (-)</span><span class="money text-warning">-' + utils.formatPLN(s.totalZus || 0, true) + '</span></div>' +
      (function () {
        if (s && s.isSnapshot) return '';
        const attStat = summarizeEmployeeAttendancePeriod(s.employeeId, s.startDate, s.endDate);
        return (
          '      <div class="summary-line"><span>Chấm công trong kỳ</span><span class="fw-600">' +
          '<span style="color:#2563eb;">👍 ' + attStat.likeDays + ' ngày</span> · ' +
          '<span style="color:#dc2626;">👎 ' + attStat.dislikeDays + ' ngày</span>' +
          '</span></div>'
        );
      })() +
      '      <div class="summary-line total"><span>THỰC LÃNH</span><span class="money text-primary">' + utils.formatPLN(s.netPay || 0, true) + '</span></div>' +
      (autoPayslipNoteText
        ? '      <div class="payslip-auto-note-box' + (!withActions ? ' is-export-prominent' : '') + '">' + utils.escapeHTML(autoPayslipNoteText) + '</div>'
        : '') +
      (withActions
        ? '      <div class="payslip-note-editor no-print">' +
          '        <div class="payslip-note-editor-head">' +
          '          <label class="small fw-600 text-muted" for="payslip-note-input-' + utils.escapeHTML(key) + '">📝 Ghi chú của salon</label>' +
          '          <button type="button" class="btn btn-xs btn-primary" data-action="save-payslip-note" data-key="' + utils.escapeHTML(key) + '">💾 Lưu ghi chú</button>' +
          '        </div>' +
          '        <textarea id="payslip-note-input-' + utils.escapeHTML(key) + '" class="input payslip-note-input" data-payslip-note-input="' + utils.escapeHTML(key) + '" rows="2" placeholder="Nhập ghi chú gửi nhân viên...">' + utils.escapeHTML(payslipNoteText) + '</textarea>' +
          '      </div>' +
          (payslipNoteText
            ? '      <div class="payslip-note-readonly print-only"><strong>📝 Ghi chú của salon:</strong> ' + utils.escapeHTML(payslipNoteText) + '</div>'
            : '')
        : payslipNoteText
        ? '      <div class="payslip-note-readonly"><strong>📝 Ghi chú của salon:</strong> ' + utils.escapeHTML(payslipNoteText) + '</div>'
        : '') +
      '    </div>' +

      '    <div class="payslip-summary-box">' +
      '      <div class="fw-bold mb-1">Phần của chủ &amp; Dòng tiền</div>' +
      '      <div class="summary-line"><span>Tổng doanh thu của ' + utils.escapeHTML(s.employeeName) + ' (không gồm Tip)</span><span class="money fw-600">' + utils.formatPLN(s.totalRevenue, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tiền thưởng NV (Chi phí chủ)</span><span class="money ' + (bonusVal > 0 ? 'text-danger fw-600' : 'text-muted') + '">' + (bonusVal > 0 ? '-' + utils.formatPLN(bonusVal, true) : '0') + '</span></div>' +
      (showReview
        ? '      <div class="summary-line"><span>Thưởng/Phạt đánh giá sao (Ảnh hưởng chủ)</span><span class="money ' + (rNet > 0 ? 'text-danger fw-600' : rNet < 0 ? 'text-success fw-600' : 'text-muted') + '">' + (rNet !== 0 ? utils.formatSignedPLN(-rNet, true) : '0') + '</span></div>'
        : '') +
      '      <div class="summary-line"><span>Tổng chi lương quán trả (Lương DT + Thưởng' + (showReview ? ' + ĐG' : '') + ')</span><span class="money">' + utils.formatPLN(shopCostVal, true) + '</span></div>' +
      '      <div class="summary-line"><span>Doanh thu còn lại của chủ</span><span class="money fw-bold" style="color:var(--indigo)">' + utils.formatPLN(s.ownerRemaining, true) + '</span></div>' +
      '      <div class="summary-line"><span>Tiền mặt thực tế còn lại sau thanh toán lương</span><span class="money fw-bold">' + utils.formatPLN(s.cashAfterSettlement, true) + '</span></div>' +
      '      <p class="small text-muted mt-2 mb-1">Tiền tip của khách được cộng thẳng 100% cho nhân viên, tách biệt khỏi doanh thu của chủ. Tiền thưởng' + (showReview ? ' và thưởng/phạt đánh giá sao' : '') + ' được đồng bộ vào chi phí chủ. Tạm ứng &amp; ZUS chỉ trừ ở Thực lãnh, không trừ 2 lần.</p>' +
      '    </div>' +
      '  </div>' +

      renderPayslipAdjustmentsHTML(s) +

      '<div class="mt-2">' +
      '  <div class="payslip-days-head">' +
      '    <span class="fw-bold small">CHI TIẾT CHẤM CÔNG &amp; DOANH THU THEO NGÀY (' + s.workingDays + ' làm · ' + s.offDays + ' nghỉ / ' + s.totalPeriodDays + ' ngày)</span>' +
      '    <span class="payslip-off-legend"><span class="payslip-off-dot" aria-hidden="true"></span>Đỏ: Ngày nghỉ (0)</span>' +
      '  </div>' +
      (allDays.length === 0
        ? '<p class="small text-muted">Chưa có dữ liệu ngày trong kỳ này.</p>'
        : '<div class="payslip-days-columns">' +
          dayColumns
            .map(function (colDays) {
              return (
                '<div class="payslip-day-col">' +
                colDays
                  .map(function (d) {
                    const dm = formatCompactDM(d.date);
                    const isOff = d.status === 'off';
                    const isWorked = d.status === 'worked';
                    const plHoliday =
                      typeof calc.getEffectiveHolidayName === 'function'
                        ? calc.getEffectiveHolidayName(d.date, state)
                        : (typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(d.date) : '');
                    const cls = (isOff ? 'is-off' : isWorked ? 'is-worked' : 'is-nodata') + (plHoliday ? ' is-holiday' : '');
                    const valText = isOff
                      ? '0'
                      : isWorked
                      ? utils.formatPLN(d.revenue, false)
                      : '—';
                    const titleText =
                      utils.formatDateVN(d.date) +
                      (plHoliday ? ' · 🇵🇱 Lễ: ' + plHoliday : '') +
                      (isOff
                        ? ' — Ngày nghỉ (0)'
                        : isWorked
                        ? ' — Doanh thu: ' + utils.formatPLN(d.revenue, true)
                        : ' — Chưa có dữ liệu');
                    return (
                      '<div class="payslip-day-row num ' +
                      cls +
                      '" data-day-status="' +
                      utils.escapeHTML(d.status) +
                      '" title="' +
                      utils.escapeHTML(titleText) +
                      '">' +
                      utils.escapeHTML(dm + ' - ' + valText) +
                      (plHoliday ? ' <span class="pl-holiday-tag">Lễ</span>' : '') +
                      '</div>'
                    );
                  })
                  .join('') +
                '</div>'
              );
            })
            .join('') +
          '</div>') +
      '</div>'
        : '') +
      '</article>'
    );
  }

  function renderPayslipAdjustmentsHTML(s) {
    const boxes = [];
    if (s.bonuses && s.bonuses.length) {
      boxes.push(adjustmentListBox('Chi tiết Tiền thưởng', s.bonuses, '+', 'text-success'));
    }
    if (s.penalties && s.penalties.length) {
      boxes.push(adjustmentListBox('Chi tiết Phạt', s.penalties, '-', 'text-danger'));
    }
    if (s.advances && s.advances.length) {
      boxes.push(adjustmentListBox('Chi tiết Tạm ứng', s.advances, '-', 'text-warning'));
    }
    if (s.zusEntries && s.zusEntries.length) {
      boxes.push(adjustmentListBox('Chi tiết ZUS (chi hộ)', s.zusEntries, '-', 'text-warning'));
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
    if (!uiState.salonExpenseEditMode) {
      uiState.salonExpenseEditMode = true;
    }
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
    if (!uiState.salonExpenseEditMode) return;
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

  function getSalonMonthlyChartPageInfo(allMonths) {
    const sec = document.getElementById('salon-monthly-chart-section');
    const measuredW = sec ? sec.getBoundingClientRect().width : 0;
    const width = measuredW > 0 ? measuredW : window.innerWidth;
    const pageSize = width < 480 ? 6 : 12;
    const total = allMonths.length;
    const maxOffset = Math.max(0, total - pageSize);
    const offsetFromEnd = Math.max(0, Math.min(maxOffset, Math.trunc(Number(uiState.salonMonthlyChartOffset) || 0)));
    uiState.salonMonthlyChartOffset = offsetFromEnd;

    let endIdx = total - offsetFromEnd;
    let startIdx = Math.max(0, endIdx - pageSize);
    if (total >= pageSize && endIdx - startIdx < pageSize) {
      endIdx = Math.min(total, startIdx + pageSize);
    }
    return {
      pageSize: pageSize,
      total: total,
      startIdx: startIdx,
      endIdx: endIdx,
      hasPrev: startIdx > 0,
      hasNext: endIdx < total,
      visible: allMonths.slice(startIdx, endIdx)
    };
  }

  function buildSalonMonthlyChartInnerHTML(allMonths) {
    const pageInfo = getSalonMonthlyChartPageInfo(allMonths);
    const visible = pageInfo.visible;
    const rangeLabel = visible.length
      ? visible[0].label + (visible.length > 1 ? ' – ' + visible[visible.length - 1].label : '')
      : 'Chưa có dữ liệu';

    if (
      uiState.salonMonthlyDetailKey &&
      !allMonths.some(function (m) { return m.monthKey === uiState.salonMonthlyDetailKey; })
    ) {
      uiState.salonMonthlyDetailKey = '';
    }
    const detailMonth = uiState.salonMonthlyDetailKey
      ? allMonths.find(function (m) { return m.monthKey === uiState.salonMonthlyDetailKey; })
      : null;

    let detailBoxHTML = '';
    if (detailMonth) {
      const netVal = Number(detailMonth.salonNetIncome) || 0;
      const netCls = netVal >= 0 ? 'text-success' : 'text-danger';
      const isSameSalonMonth =
        detailMonth.year === uiState.salonYear && detailMonth.month === uiState.salonMonth;
      detailBoxHTML =
        '<div id="salon-monthly-detail-box" class="emp-yearly-detail-box">' +
        '  <div class="emp-yearly-detail-head">' +
        '    <div>' +
        '      <h4 class="emp-yearly-detail-title">📋 Chi tiết Salon tháng ' + utils.escapeHTML(detailMonth.label) + '</h4>' +
        '      <div class="small text-muted">Doanh thu, chi phí và lợi nhuận ròng của tháng</div>' +
        '    </div>' +
        '    <div class="btn-group">' +
        (!isSameSalonMonth
          ? '<button type="button" class="btn btn-xs btn-primary" data-action="salon-jump-month" data-year="' + detailMonth.year + '" data-month="' + detailMonth.month + '">📅 Xem tháng này</button>'
          : '') +
        '      <button type="button" class="btn btn-xs btn-outline" data-action="close-salon-monthly-detail">✕ Đóng</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="table-wrap">' +
        '    <table class="data-table overview-monthly-mini-table">' +
        '      <tbody>' +
        '        <tr><td>Tổng doanh thu salon</td><td class="text-right money fw-bold text-primary">' + utils.formatPLN(detailMonth.totalRevenue, true) + '</td></tr>' +
        '        <tr><td>Tổng tip (100% NV)</td><td class="text-right money text-success">+' + utils.formatPLN(detailMonth.totalTip || 0, true) + '</td></tr>' +
        '        <tr><td>Lương theo doanh thu</td><td class="text-right money text-danger">-' + utils.formatPLN(detailMonth.totalSalary || 0, true) + '</td></tr>' +
        '        <tr><td>Tiền thưởng &amp; đánh giá sao</td><td class="text-right money ' + ((detailMonth.totalAllBonus || 0) > 0 ? 'text-danger' : (detailMonth.totalAllBonus || 0) < 0 ? 'text-success' : 'text-muted') + '">' + ((detailMonth.totalAllBonus || 0) !== 0 ? utils.formatSignedPLN(-(detailMonth.totalAllBonus || 0), true) : '0') + '</td></tr>' +
        '        <tr><td>Còn lại của chủ</td><td class="text-right money fw-600" style="color:var(--indigo)">' + utils.formatPLN(detailMonth.totalOwnerRemaining || 0, true) + '</td></tr>' +
        '        <tr><td>Chi phí vận hành salon</td><td class="text-right money text-danger">-' + utils.formatPLN(detailMonth.totalOperatingExpenses || 0, true) + '</td></tr>' +
        '        <tr><td>TM đã thu / Tiền thẻ</td><td class="text-right money">' + utils.formatPLN(detailMonth.totalCashCollected || 0, true) + ' · ' + utils.formatPLN(detailMonth.totalSalonCard || 0, true) + '</td></tr>' +
        '        <tr class="overview-mini-total-row"><td class="fw-800">Lợi nhuận ròng tháng</td><td class="text-right money fw-800 ' + netCls + '">' + utils.formatSignedPLN(netVal, true) + '</td></tr>' +
        '      </tbody>' +
        '    </table>' +
        '  </div>' +
        '</div>';
    }

    const navHTML =
      allMonths.length > pageInfo.pageSize
        ? '<div class="emp-cal-head overview-chart-nav">' +
          '  <div class="cal-head-left">' +
          '    <button type="button" class="cal-nav-btn" data-action="salon-monthly-chart-prev" title="Các tháng trước"' + (!pageInfo.hasPrev ? ' disabled' : '') + '>◀</button>' +
          '    <span class="fw-bold small">' + renderAppIcon('calendar') + ' ' + utils.escapeHTML(rangeLabel) + '</span>' +
          '    <button type="button" class="cal-nav-btn" data-action="salon-monthly-chart-next" title="Các tháng sau"' + (!pageInfo.hasNext ? ' disabled' : '') + '>▶</button>' +
          '  </div>' +
          '  <span class="small text-light">↔ Vuốt trái/phải</span>' +
          '</div>'
        : '';

    return (
      '<div class="card-header">' +
      '  <div>' +
      '    <h3 class="card-title">' + renderAppIcon('stats') + ' Biểu đồ so sánh doanh thu giữa các tháng</h3>' +
      '    <div class="small text-muted">Đồng bộ cùng kiểu biểu đồ Tổng quan (Doanh thu · Lãi ròng)</div>' +
      '  </div>' +
      (visible.length ? '<span class="badge badge-neutral">' + utils.escapeHTML(rangeLabel) + '</span>' : '') +
      '</div>' +
      navHTML +
      '<div class="chart-container">' +
      '  <canvas id="chart-salon-monthly"></canvas>' +
      '  <div id="tooltip-salon-monthly" class="chart-tooltip hidden"></div>' +
      '</div>' +
      (visible.length
        ? '<div class="small text-muted mt-1">Bấm vào cụm 2 cột của một tháng để xem chi tiết hoặc chuyển sang tháng đó</div>'
        : '') +
      detailBoxHTML
    );
  }

  function buildSalonMonthlyHistoryInnerHTML(allMonths, activeMonthKey) {
    const descMonths = (Array.isArray(allMonths) ? allMonths : []).slice().sort(function (a, b) {
      return String((b && b.monthKey) || '').localeCompare(String((a && a.monthKey) || ''));
    });
    const isExpanded = Boolean(uiState.salonMonthlyHistoryExpanded);
    const totalNetAll = descMonths.reduce(function (sum, m) {
      return sum + (Number(m.salonNetIncome) || 0);
    }, 0);
    const totalNetCls = totalNetAll >= 0 ? 'badge-paid' : 'badge-danger';

    let visibleMonths = descMonths;
    if (!isExpanded && descMonths.length > 0) {
      const matched = descMonths.find(function (m) { return m && m.monthKey === activeMonthKey; });
      visibleMonths = [matched || descMonths[0]];
    }

    const listHTML =
      descMonths.length === 0
        ? '<div class="empty-state" style="padding:16px 12px">Chưa có dữ liệu thu nhập tháng nào được ghi nhận.</div>'
        : '<div class="salon-hist-list">' +
          visibleMonths
            .map(function (m) {
              const isActive = m.monthKey === activeMonthKey;
              const netVal = Number(m.salonNetIncome) || 0;
              const isPos = netVal >= 0;
              const empCost = m.totalEmployeeCost !== undefined
                ? m.totalEmployeeCost
                : (m.totalSalary || 0) + (m.totalAllBonus || 0);
              return (
                '<button type="button" class="salon-hist-row' + (isActive ? ' is-active' : '') + '" data-action="salon-jump-month" data-year="' + m.year + '" data-month="' + m.month + '" title="Chạm để xem chi tiết tháng ' + utils.escapeHTML(m.label) + '">' +
                '  <div class="salon-hist-top">' +
                '    <span class="salon-hist-month">' +
                '      <span>Tháng ' + utils.escapeHTML(m.label) + '</span>' +
                (isActive ? '<span class="badge badge-primary">Đang xem</span>' : '') +
                '    </span>' +
                '    <span class="salon-hist-net money ' + (isPos ? 'text-success' : 'text-danger') + '">' +
                utils.formatSignedPLN(netVal, true) +
                '</span>' +
                '  </div>' +
                '  <div class="salon-hist-metrics">' +
                '    <span class="salon-hist-chip">DT: <strong class="money text-primary">' + utils.formatPLN(m.totalRevenue || 0, true) + '</strong></span>' +
                '    <span class="salon-hist-chip">Trả NV: <strong class="money">-' + utils.formatPLN(empCost, true) + '</strong></span>' +
                '    <span class="salon-hist-chip">C.Phí: <strong class="money">-' + utils.formatPLN(m.totalOperatingExpenses || 0, true) + '</strong></span>' +
                ((m.totalCashCollected || 0) > 0
                  ? '    <span class="salon-hist-chip">TM thu: <strong class="money">' + utils.formatPLN(m.totalCashCollected, true) + '</strong></span>'
                  : '') +
                ((m.totalSalonCard || 0) > 0
                  ? '    <span class="salon-hist-chip">Thẻ: <strong class="money">' + utils.formatPLN(m.totalSalonCard, true) + '</strong></span>'
                  : '') +
                '  </div>' +
                '</button>'
              );
            })
            .join('') +
          '</div>';

    return (
      '<div class="card-header">' +
      '  <div>' +
      '    <h3 class="card-title">' + renderAppIcon('history') + ' Lịch sử thu nhập các tháng</h3>' +
      '    <div class="small text-muted">' +
      (isExpanded
        ? 'Hiển thị tất cả các tháng từ mới nhất · Chạm để xem chi tiết'
        : 'Đang thu gọn (hiển thị tháng hiện tại/mới nhất) · Chạm Mở rộng để xem tất cả') +
      '</div>' +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <span class="badge badge-neutral">' + descMonths.length + ' tháng</span>' +
      (descMonths.length > 0
        ? '<span class="badge ' + totalNetCls + ' money">Tổng LN: ' + utils.formatSignedPLN(totalNetAll, true) + '</span>'
        : '') +
      (descMonths.length > 1
        ? '<button type="button" class="btn btn-xs btn-outline" data-action="toggle-salon-monthly-history">' + (isExpanded ? '▲ Thu gọn' : '▼ Mở rộng') + '</button>'
        : '') +
      '  </div>' +
      '</div>' +
      listHTML
    );
  }

  function updateSalonSummaryDOM() {
    const s = calc.calculateSalonMonthlySummary(uiState.salonYear, uiState.salonMonth, state);
    const isProfit = s.salonNetIncome >= 0;

    const kpiExpEl = document.getElementById('salon-kpi-expenses');
    if (kpiExpEl) kpiExpEl.textContent = '-' + utils.formatPLN(s.totalOperatingExpenses);

    const kpiNetCard = document.getElementById('salon-kpi-net-card');
    const kpiNetVal = document.getElementById('salon-kpi-net-val');
    const kpiNetSub = document.getElementById('salon-kpi-net-sub');
    if (kpiNetCard) {
      kpiNetCard.classList.toggle('profit-card', isProfit);
      kpiNetCard.classList.toggle('loss-card', !isProfit);
    }
    if (kpiNetVal) kpiNetVal.textContent = utils.formatSignedPLN(s.salonNetIncome);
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

    const allMonths = calc.calculateMonthlyAggregates(state);
    const histSec = document.getElementById('salon-monthly-history-section');
    if (histSec) {
      histSec.innerHTML = buildSalonMonthlyHistoryInnerHTML(allMonths, s.monthKey);
    }
    refreshSalonMonthlyChartSection();
  }

  function drawSalonMonthlyChart() {
    const canvas = document.getElementById('chart-salon-monthly');
    if (!canvas) return;
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getSalonMonthlyChartPageInfo(allMonths);

    const sec = document.getElementById('salon-monthly-chart-section');
    if (sec) {
      const renderedPageSize = parseInt(sec.getAttribute('data-page-size') || '0', 10);
      if (renderedPageSize !== pageInfo.pageSize) {
        sec.setAttribute('data-page-size', String(pageInfo.pageSize));
        sec.innerHTML = buildSalonMonthlyChartInnerHTML(allMonths);
      }
    }

    const liveCanvas = document.getElementById('chart-salon-monthly');
    const currentKey = getSalonMonthKey();
    charts.renderMonthlyRevenueChart(
      liveCanvas,
      document.getElementById('tooltip-salon-monthly'),
      pageInfo.visible,
      {
        selectedMonthKey: uiState.salonMonthlyDetailKey || currentKey,
        onSelectMonth: function (monthKey) {
          uiState.salonMonthlyDetailKey = monthKey;
          refreshSalonMonthlyChartSection();
        }
      }
    );
  }

  function refreshSalonMonthlyChartSection() {
    const sec = document.getElementById('salon-monthly-chart-section');
    if (!sec) return;
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getSalonMonthlyChartPageInfo(allMonths);
    sec.setAttribute('data-page-size', String(pageInfo.pageSize));
    sec.innerHTML = buildSalonMonthlyChartInnerHTML(allMonths);
    requestAnimationFrame(drawSalonMonthlyChart);
  }

  function shiftSalonMonthlyChartWindow(deltaPages) {
    const allMonths = calc.calculateMonthlyAggregates(state);
    const pageInfo = getSalonMonthlyChartPageInfo(allMonths);
    const maxOffset = Math.max(0, allMonths.length - pageInfo.pageSize);
    if (deltaPages < 0) {
      uiState.salonMonthlyChartOffset = Math.min(maxOffset, uiState.salonMonthlyChartOffset + pageInfo.pageSize);
    } else if (deltaPages > 0) {
      uiState.salonMonthlyChartOffset = Math.max(0, uiState.salonMonthlyChartOffset - pageInfo.pageSize);
    }
    refreshSalonMonthlyChartSection();
  }

  function renderSalon() {
    const rootEl = document.getElementById('view-salon');
    if (!rootEl) return;

    const s = calc.calculateSalonMonthlySummary(uiState.salonYear, uiState.salonMonth, state);
    const fin = calc.calculateSalonMonthlyFinanceStats(s.year, s.month, state);
    const allMonthlyData = calc.calculateMonthlyAggregates(state);
    const isProfit = s.salonNetIncome >= 0;
    const monthLabel = s.month + '/' + s.year;
    const showReviewCol =
      s.reviewEnabled !== false ||
      s.employeeRows.some(function (r) {
        return (r.reviewNet || 0) !== 0;
      });

    const ymPrefix = s.monthKey || (s.year + '-' + (s.month < 10 ? '0' + s.month : String(s.month)));
    const hasMonthEntries = (Array.isArray(state && state.dailyEntries) ? state.dailyEntries : []).some(function (e) {
      if (!e || typeof e.date !== 'string' || !e.date.startsWith(ymPrefix)) return false;
      const rev = Math.max(0, Math.trunc(Number(e.revenue) || 0));
      const cash = Math.max(0, Math.trunc(Number(e.cash) || 0));
      const card = Math.max(0, Math.trunc(Number(e.card) || 0));
      const tip = Math.max(0, Math.trunc(Number(e.tip) || 0));
      return rev > 0 || cash > 0 || card > 0 || tip > 0;
    });
    const hasMonthAdvances = (Array.isArray(state && state.advances) ? state.advances : []).some(function (a) {
      return a && typeof a.date === 'string' && a.date.startsWith(ymPrefix) && Math.trunc(Number(a.amount) || 0) > 0;
    });
    const hasMonthBonusesOrPenalties =
      (Array.isArray(state && state.bonuses) ? state.bonuses : []).some(function (b) {
        return b && typeof b.date === 'string' && b.date.startsWith(ymPrefix) && Math.trunc(Number(b.amount) || 0) > 0;
      }) ||
      (Array.isArray(state && state.penalties) ? state.penalties : []).some(function (p) {
        return p && typeof p.date === 'string' && p.date.startsWith(ymPrefix) && Math.trunc(Number(p.amount) || 0) > 0;
      });
    const hasMonthFinance =
      Math.trunc(Number(fin && fin.totalSalonCash) || 0) > 0 ||
      Math.trunc(Number(fin && fin.totalSalonCard) || 0) > 0 ||
      (Array.isArray(fin && fin.cashCollections) && fin.cashCollections.length > 0);
    const hasMonthData = Boolean(
      hasMonthEntries ||
      hasMonthAdvances ||
      hasMonthBonusesOrPenalties ||
      hasMonthFinance ||
      Math.trunc(Number(s && s.totalSalonRevenue) || 0) > 0
    );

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

    const cashSubText =
      fin.cashCollectionCount > 0
        ? fin.cashCollectionCount +
          ' lần thu' +
          (fin.uncollectedSalonCash > 0
            ? ' · Chưa thu: ' + utils.formatPLN(fin.uncollectedSalonCash, true)
            : '')
        : fin.totalSalonCash > 0
        ? 'TM trên lịch: ' + utils.formatPLN(fin.totalSalonCash, true) + ' (chưa bấm thu)'
        : 'Chưa có lần thu tiền mặt nào';

    const cardSubText =
      fin.cardDaysCount > 0
        ? 'Tổng doanh thu thẻ từ ' + fin.cardDaysCount + ' ngày trên lịch salon'
        : 'Chưa có dữ liệu Thẻ trong tháng ' + monthLabel;

    const cashHistoryHTML = fin.cashCollections.length
      ? '<div class="cash-history-list salon-cash-history-list">' +
        fin.cashCollections
          .map(function (rec, idx) {
            const entryText = formatCashCollectionEntryText(rec, s.monthKey);
            const amt = Math.max(0, Math.trunc(Number(rec && rec.totalAmount) || 0));
            return (
              '<div class="cash-history-item">' +
              '  <div class="cash-history-main">' +
              '    <span class="cash-history-idx">' +
              (idx + 1) +
              '.</span>' +
              '    <span class="cash-history-text">' +
              utils.escapeHTML(entryText) +
              '</span>' +
              '  </div>' +
              '  <div class="salon-cash-item-right">' +
              '    <span class="badge badge-paid money">' +
              utils.formatPLN(amt, true) +
              '</span>' +
              '    <button type="button" class="btn btn-xs btn-outline cash-history-del-btn" data-action="delete-salon-cash-collection" data-month-key="' +
              utils.escapeHTML(s.monthKey) +
              '" data-cc-id="' +
              utils.escapeHTML(rec.id) +
              '" title="Xóa lần thu này &amp; bỏ gạch ngang TM">✕</button>' +
              '  </div>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty-state" style="padding:16px 12px">Chưa có lần thu tiền mặt nào trong tháng ' +
        utils.escapeHTML(monthLabel) +
        '.</div>';

    const bonusCostLineLabel = showReviewCol
      ? 'Tiền thưởng &amp; đánh giá sao nhân viên'
      : 'Tổng tiền thưởng nhân viên';
    const bonusImpactVal = -(s.totalEmployeeBonus || 0);
    const bonusImpactCls = bonusImpactVal < 0 ? 'text-danger' : bonusImpactVal > 0 ? 'text-success' : 'text-muted';
    const bonusImpactText = bonusImpactVal !== 0 ? utils.formatSignedPLN(bonusImpactVal, true) : '0';

    const pickerOpen = Boolean(uiState.salonMonthPickerOpen);
    const pickerYear =
      Number.isFinite(Number(uiState.salonMonthPickerYear)) && Number(uiState.salonMonthPickerYear) >= 2020
        ? Math.trunc(Number(uiState.salonMonthPickerYear))
        : s.year;
    const salonMonthPickerHTML = pickerOpen
      ? '<div class="card mb-3">' +
        '  <div class="emp-portal-month-picker-year-row">' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="salon-picker-prev-year" aria-label="Năm trước">◀</button>' +
        '    <span class="fw-bold">Năm ' + pickerYear + '</span>' +
        '    <button type="button" class="btn btn-xs btn-outline" data-action="salon-picker-next-year" aria-label="Năm sau">▶</button>' +
        '  </div>' +
        '  <div class="salon-month-grid-4">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
          .map(function (mNum) {
            const isSel = pickerYear === s.year && mNum === s.month;
            return (
              '<button type="button" class="btn btn-xs ' +
              (isSel ? 'btn-primary' : 'btn-outline') +
              ' salon-month-cell" data-action="select-salon-month" data-year="' + pickerYear + '" data-month="' + mNum + '">Tháng ' + mNum + '</button>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>'
      : '';

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">' + renderAppIcon('salon') + ' Tài chính Salon — Tháng ' + monthLabel + '</h2>' +
      '    <p class="page-desc">Tổng doanh thu làm được, tiền mặt đã thu, tiền thẻ, chi trả nhân viên, chi phí vận hành và lợi nhuận ròng</p>' +
      '  </div>' +
      '  <div class="salon-filter-bar">' +
      '    <button type="button" class="salon-month-picker-btn" data-action="toggle-salon-month-picker">' +
      '      <span>📅 Tháng ' + monthLabel + '</span>' +
      '      <span class="small text-muted">' + (pickerOpen ? '▲' : '▼') + '</span>' +
      '    </button>' +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="salon-this-month">Tháng này</button>' +
      '  </div>' +
      '</div>' +

      salonMonthPickerHTML +

      (!hasMonthData
        ? '<div class="card mb-3"><div class="empty-state" style="padding:28px 16px">Tháng này đang trống trơn! Có vẻ salon chưa hoạt động hoặc số liệu lương và doanh thu chưa được nhập lên.</div></div>'
        : // Unified 2x3 Salon Finance KPI summary cards (reorderable in Sửa vị trí mode)
          (function () {
            const salonKpiCardsMap = {
              totalRevenue:
                '<div class="kpi-card highlight kpi-value-black" data-salon-kpi-key="totalRevenue">' +
                '  <div class="kpi-label">Tổng thu nhập làm được</div>' +
                '  <div class="kpi-value">' + utils.formatPLN(s.totalSalonRevenue) + '</div>' +
                '  <div class="kpi-sub">Doanh thu gốc (không tip, ứng, thưởng)</div>' +
                '</div>',
              cashCollected:
                '<div class="kpi-card salon-cash-card kpi-value-green" data-salon-kpi-key="cashCollected">' +
                '  <div class="kpi-label">💵 Tổng tiền mặt đã thu (T' + monthLabel + ')</div>' +
                '  <div class="kpi-value">' + utils.formatPLN(fin.totalCashCollected) + '</div>' +
                '  <div class="kpi-sub">' + utils.escapeHTML(cashSubText) + '</div>' +
                '</div>',
              employeeCost:
                '<div class="kpi-card cost-card kpi-value-red" data-salon-kpi-key="employeeCost">' +
                '  <div class="kpi-label">Tổng chi trả nhân viên</div>' +
                '  <div class="kpi-value">-' + utils.formatPLN(s.totalEmployeeCost) + '</div>' +
                '  <div class="kpi-sub">Lương DT ' + utils.formatPLN(s.totalEmployeeRevenueSalary) + ' ' + (s.totalEmployeeBonus >= 0 ? '+ Thưởng ' + utils.formatPLN(s.totalEmployeeBonus) : '- Phạt ĐG ' + utils.formatPLN(Math.abs(s.totalEmployeeBonus))) + '</div>' +
                '</div>',
              cardRevenue:
                '<div class="kpi-card salon-card-card kpi-value-green" data-salon-kpi-key="cardRevenue">' +
                '  <div class="kpi-label">💳 Tổng tiền thẻ (T' + monthLabel + ')</div>' +
                '  <div class="kpi-value">' + utils.formatPLN(fin.totalSalonCard) + '</div>' +
                '  <div class="kpi-sub">' + utils.escapeHTML(cardSubText) + '</div>' +
                '</div>',
              operatingExpenses:
                '<div class="kpi-card cost-card kpi-value-red" data-salon-kpi-key="operatingExpenses">' +
                '  <div class="kpi-label">Chi phí vận hành salon</div>' +
                '  <div class="kpi-value" id="salon-kpi-expenses">-' + utils.formatPLN(s.totalOperatingExpenses) + '</div>' +
                '  <div class="kpi-sub">' + s.expenses.length + ' khoản chi trong tháng ' + monthLabel + '</div>' +
                '</div>',
              netIncome:
                '<div id="salon-kpi-net-card" class="kpi-card ' + (isProfit ? 'profit-card' : 'loss-card') + ' kpi-value-indigo" data-salon-kpi-key="netIncome">' +
                '  <div class="kpi-label">Thu nhập tháng của salon</div>' +
                '  <div class="kpi-value" id="salon-kpi-net-val">' + utils.formatSignedPLN(s.salonNetIncome) + '</div>' +
                '  <div class="kpi-sub" id="salon-kpi-net-sub">' + (isProfit ? 'Lợi nhuận ròng (Lãi)' : 'Lợi nhuận ròng (Lỗ)') + '</div>' +
                '</div>'
            };
            const salonOrder = getSalonKPIOrder();
            const hasCustomSalonOrder = isSalonKPIOrderCustomized(salonOrder);
            const isSalonKpiEdit = Boolean(uiState.salonKpiEditMode);
            const orderedSalonKPIHTML = salonOrder
              .map(function (key) { return salonKpiCardsMap[key] || ''; })
              .join('');

            return (
              '<div class="overview-kpi-toolbar">' +
              '  <span class="small ' + (isSalonKpiEdit ? 'text-primary fw-600' : 'text-light') + '">' +
              (isSalonKpiEdit
                ? 'Đang bật sửa vị trí · Giữ 1 giây trên ô rồi kéo-thả'
                : 'Tổng hợp tài chính tháng ' + monthLabel) +
              '</span>' +
              '  <div class="btn-group">' +
              '    <button type="button" id="salon-kpi-reset-btn" class="btn btn-xs btn-outline' +
              (hasCustomSalonOrder ? '' : ' hidden') +
              '" data-action="reset-salon-kpi-order">↺ Đặt lại</button>' +
              (isSalonKpiEdit
                ? '<button type="button" class="btn btn-xs btn-outline" data-action="cancel-salon-kpi-edit">Hủy</button>' +
                  '<button type="button" class="btn btn-xs btn-primary is-kpi-edit-btn-active" data-action="toggle-salon-kpi-edit">✓ Lưu vị trí</button>'
                : '<button type="button" class="btn btn-xs btn-outline" data-action="toggle-salon-kpi-edit">↕️ Sửa vị trí</button>') +
              '  </div>' +
              '</div>' +
              '<div id="salon-kpi-grid" class="salon-finance-kpis mb-3' + (isSalonKpiEdit ? ' is-kpi-edit-mode' : '') + '">' +
              orderedSalonKPIHTML +
              '</div>'
            );
          })() +

      // Cash Collection History for the selected month (collapsible)
      (function () {
        const isHistOpen = Boolean(uiState.salonCashHistoryExpanded);
        const histCount = Math.max(0, Math.trunc(Number(fin && fin.cashCollectionCount) || 0));
        const histTotal = Math.max(0, Math.trunc(Number(fin && fin.totalCashCollected) || 0));
        return (
          '<div class="card mb-3">' +
          '  <button type="button" class="icon-pack-accordion-btn" data-action="toggle-salon-cash-history" aria-expanded="' + (isHistOpen ? 'true' : 'false') + '">' +
          '    <span class="icon-pack-acc-left">' +
          '      <span class="fw-bold">💵 Lịch sử thu tiền mặt — Tháng ' + monthLabel + '</span>' +
          '      <span class="badge badge-paid money">Đã thu: ' + utils.formatPLN(histTotal, true) + '</span>' +
          '    </span>' +
          '    <span class="small text-muted">' + (isHistOpen ? '▲ Thu gọn' : '▼ Xem (' + histCount + ' lần)') + '</span>' +
          '  </button>' +
          (isHistOpen
            ? '<div class="icon-pack-body">' +
              (cashHistoryHTML || '<div class="empty-state" style="padding:14px 10px">Chưa có lần thu tiền mặt nào trong tháng ' + monthLabel + '.</div>') +
              '  <div class="payslip-summary-box" style="margin-top:10px">' +
              '    <div class="summary-line"><span>Số lần thu trong tháng ' + monthLabel + '</span><strong>' + histCount + ' lần</strong></div>' +
              '    <div class="summary-line"><span>Tổng tiền mặt đã thu tháng ' + monthLabel + '</span><strong class="money text-primary" style="font-size:15px">' + utils.formatPLN(histTotal, true) + '</strong></div>' +
              '  </div>' +
              '</div>'
            : '') +
          '</div>'
        );
      })() +

      // Section 1: Raw Revenue by Employee
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">1. Tổng doanh thu (Tháng ' + monthLabel + ')</h3>' +
      '      <div class="small text-muted">Chỉ tính tổng doanh thu gốc làm được của các nhân viên — không cộng tiền tip, không trừ/cộng tạm ứng, không cộng thưởng</div>' +
      '    </div>' +
      '    <span class="badge badge-primary money">' + utils.formatPLN(s.totalSalonRevenue, true) + '</span>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead><tr>' +
      '        <th>Nhân viên</th>' +
      '        <th class="text-right">Doanh thu làm được</th>' +
      '        <th class="text-right">Ngày nghỉ</th>' +
      '      </tr></thead>' +
      '      <tbody>' +
      s.employeeRows
        .map(function (r) {
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML(r.employeeName) + (r.isResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(r.revenue, true) + '</td>' +
            '  <td class="text-right num">' + (r.offDays || 0) + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '      <tfoot><tr>' +
      '        <td>Tổng</td>' +
      '        <td class="text-right money text-primary">' + utils.formatPLN(s.totalSalonRevenue, true) + '</td>' +
      '        <td></td>' +
      '      </tr></tfoot>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      // Section 2: Employee Payouts (Revenue Salary + Bonuses & Review Rules, excluding Tips & Advances)
      '<div class="card mb-3">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title">2. Các khoản chi trả cho nhân viên (Tách biệt tip &amp; tạm ứng)</h3>' +
      '      <div class="small text-muted">Áp dụng quy tắc lương cứng tối thiểu hoặc ăn chia 50/50 nếu vượt mốc, kèm tiền thưởng' + (showReviewCol ? ' và thưởng/phạt đánh giá sao' : '') + '</div>' +
      '    </div>' +
      '    <span class="badge badge-locked money">Tổng chi trả: ' + utils.formatPLN(s.totalEmployeeCost, true) + '</span>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="data-table">' +
      '      <thead><tr>' +
      '        <th>Nhân viên</th>' +
      '        <th>Chế độ tính</th>' +
      '        <th class="text-right">Lương theo DT</th>' +
      (showReviewCol ? '        <th class="text-right">ĐG sao</th>' : '') +
      '        <th class="text-right">Tiền thưởng</th>' +
      '        <th class="text-right">Tổng thưởng/ĐG</th>' +
      '        <th class="text-right">Tổng chi trả NV</th>' +
      '      </tr></thead>' +
      '      <tbody>' +
      s.employeeRows
        .map(function (r) {
          const modeBadge =
            r.formulaMode === 'split'
              ? '<span class="badge badge-primary">Ăn chia 50/50</span>'
              : '<span class="badge badge-neutral">Lương cứng (' + utils.formatPLN(r.baseSalary) + ')</span>';
          const rNet = r.reviewNet !== undefined ? r.reviewNet : (r.reviewBonus || 0) - (r.reviewPenalty || 0);
          const reviewBadge =
            rNet > 0
              ? '<span class="text-success fw-600">+' + utils.formatPLN(rNet, true) + '</span>'
              : rNet < 0
              ? '<span class="text-danger fw-600">-' + utils.formatPLN(Math.abs(rNet), true) + '</span>' + (r.badRatingCount > 0 ? '<br><span class="small text-danger">' + r.badRatingCount + ' lần phạt</span>' : '')
              : r.badRatingCount > 0
              ? '<span class="text-danger">0</span><br><span class="small text-danger">' + r.badRatingCount + ' lần sao xấu</span>'
              : '<span class="text-muted">0</span>';
          const totBonusCls = r.totalBonus > 0 ? 'text-success' : r.totalBonus < 0 ? 'text-danger' : 'text-muted';
          const totBonusTxt = r.totalBonus !== 0 ? utils.formatSignedPLN(r.totalBonus, true) : '0';
          return (
            '<tr>' +
            '  <td class="fw-600">' + utils.escapeHTML(r.employeeName) + (r.isResigned ? ' <span class="badge badge-neutral">Nghỉ việc</span>' : '') + '</td>' +
            '  <td>' + modeBadge + '</td>' +
            '  <td class="text-right money fw-600 text-primary">' + utils.formatPLN(r.revenueSalary, true) + '</td>' +
            (showReviewCol ? '  <td class="text-right money">' + reviewBadge + '</td>' : '') +
            '  <td class="text-right money ' + (r.otherBonus > 0 ? 'text-success' : 'text-muted') + '">' + (r.otherBonus > 0 ? '+' + utils.formatPLN(r.otherBonus, true) : '0') + '</td>' +
            '  <td class="text-right money fw-600 ' + totBonusCls + '">' + totBonusTxt + '</td>' +
            '  <td class="text-right money fw-bold">' + utils.formatPLN(r.totalPayout, true) + '</td>' +
            '</tr>'
          );
        })
        .join('') +
      '      </tbody>' +
      '      <tfoot><tr>' +
      '        <td colspan="2">Tổng chi trả nhân viên (Lương DT + Thưởng' + (showReviewCol ? '/ĐG' : '') + ')</td>' +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeRevenueSalary, true) + '</td>' +
      (showReviewCol
        ? '        <td class="text-right money">' + ((s.totalEmployeeReviewNet || 0) !== 0 ? utils.formatSignedPLN(s.totalEmployeeReviewNet || 0, true) : '0') + '</td>'
        : '') +
      '        <td class="text-right money">' + utils.formatPLN(s.totalEmployeeOtherBonus, true) + '</td>' +
      '        <td class="text-right money">' + (s.totalEmployeeBonus !== 0 ? utils.formatSignedPLN(s.totalEmployeeBonus, true) : '0') + '</td>' +
      '        <td class="text-right money text-primary">' + utils.formatPLN(s.totalEmployeeCost, true) + '</td>' +
      '      </tr></tfoot>' +
      '    </table>' +
      '  </div>' +
      '</div>' +

      // Section 3: Operating Expenses (Customizable & Locked unless Editing)
      (function () {
        const isExpEdit = Boolean(uiState.salonExpenseEditMode);
        const lockAttrs = isExpEdit ? '' : ' disabled readonly tabindex="-1"';
        const zusLabel =
          s && s.isSnapshot && typeof s.zusLabel === 'string' && s.zusLabel.trim()
            ? s.zusLabel.trim()
            : (calc && typeof calc.getZusLabel === 'function' ? calc.getZusLabel(state) : 'ZUS');
        const autoZusSupport = Math.max(0, Math.trunc(Number(s.totalZusSalonSupport) || 0));
        const autoZusRowHTML =
          '<div class="salon-expense-row is-auto-zus-row">' +
          '  <div class="salon-expense-auto-label">' +
          '    <span class="fw-600">Hỗ trợ ' + utils.escapeHTML(zusLabel) + '</span>' +
          '    <span class="small text-muted">Tự động cộng từ Salon hỗ trợ ' + utils.escapeHTML(zusLabel) + ' của nhân viên</span>' +
          '  </div>' +
          '  <div class="salon-expense-amount-wrap">' +
          '    <input class="input input-money" type="text" value="' + utils.formatPLN(autoZusSupport) + '" disabled readonly tabindex="-1" />' +
          '    ' +
          '  </div>' +
          '</div>';
        const expenseRowHTMLs = s.expenses.map(function (item) {
          return (
            '<div class="salon-expense-row" data-salon-exp-row="' + utils.escapeHTML(item.id) + '">' +
            '  <input class="input" type="text" data-salon-exp-name="' + utils.escapeHTML(item.id) + '" placeholder="Tên khoản chi (VD: Tiền điện nước, thuế...)" value="' + utils.escapeHTML(item.name) + '"' + lockAttrs + ' />' +
            '  <div class="salon-expense-amount-wrap">' +
            '    <input class="input input-money" type="text" inputmode="numeric" data-salon-exp-amount="' + utils.escapeHTML(item.id) + '" placeholder="0" value="' + (item.amount > 0 ? utils.formatPLN(item.amount) : '') + '"' + lockAttrs + ' />' +
            '    ' +
            '  </div>' +
            (isExpEdit
              ? '  <button type="button" class="btn btn-xs btn-danger" data-action="delete-salon-expense" data-exp-id="' + utils.escapeHTML(item.id) + '" title="Xóa khoản chi này">✕</button>'
              : '') +
            '</div>'
          );
        });
        const rentIdx = s.expenses.findIndex(function (it) {
          const n = it && typeof it.name === 'string' ? it.name.toLowerCase() : '';
          const id = it && typeof it.id === 'string' ? it.id : '';
          return n.indexOf('lokal') !== -1 || n.indexOf('tiền thuê') !== -1 || id.indexOf('exp_rent_') === 0;
        });
        if (rentIdx !== -1) {
          expenseRowHTMLs.splice(rentIdx, 0, autoZusRowHTML);
        } else {
          expenseRowHTMLs.unshift(autoZusRowHTML);
        }
        return (
          '<div class="card mb-3">' +
          '  <div class="card-header">' +
          '    <div>' +
          '      <h3 class="card-title">3. Chi phí vận hành của salon (Tháng ' + monthLabel + ')</h3>' +
          '      <div class="small text-muted">' +
          (isExpEdit
            ? 'Đang mở khóa chỉnh sửa · Nhập xong bấm Lưu để khóa lại'
            : 'Đã khóa bảo vệ số liệu · Bấm "Chỉnh sửa" để thay đổi') +
          '</div>' +
          '    </div>' +
          '    <div class="btn-group">' +
          '      <span id="salon-exp-total-badge" class="badge badge-open money">Tổng chi phí: ' + utils.formatPLN(s.totalOperatingExpenses, true) + '</span>' +
          (isExpEdit
            ? '<button type="button" class="btn btn-outline btn-sm" data-action="add-salon-expense">+ Thêm khoản chi</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="save-salon-expenses">' + renderAppIcon('save') + ' Lưu</button>'
            : '<button type="button" class="btn btn-outline btn-sm" data-action="add-salon-expense">+ Thêm khoản chi</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="edit-salon-expenses">' + renderAppIcon('edit') + ' Chỉnh sửa</button>') +
          '    </div>' +
          '  </div>' +
          '<div class="salon-expense-list' +
          (isExpEdit ? '' : ' is-locked') +
          '">' +
          expenseRowHTMLs.join('') +
          '</div>' +
          (s.expenses.length === 0
            ? '<p class="small text-muted mt-1 mb-0">Chưa có khoản chi phí nhập tay nào cho tháng ' +
              monthLabel +
              '.' +
              (isExpEdit ? ' Bấm <strong>+ Thêm khoản chi</strong> để thêm mới.' : ' Bấm <strong>Chỉnh sửa</strong> để thêm khoản chi.') +
              '</p>'
            : '') +
          '</div>'
        );
      })() +

      // Section 4: Prominent Final Monthly Net Profit / Loss Card
      '<div id="salon-net-hero" class="salon-net-hero mb-3 ' + (isProfit ? 'is-profit' : 'is-loss') + '">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
      '    <h3 class="card-title" style="font-size:16px">4. Tổng kết (Tháng ' + monthLabel + ')</h3>' +
      '    <span id="salon-net-status-badge" class="badge ' + (isProfit ? 'badge-paid' : 'badge-danger') + '">' + (isProfit ? '📈 Dương / Lãi' : '📉 Âm / Lỗ') + '</span>' +
      '  </div>' +
      '  <div class="salon-net-breakdown">' +
      '    <div class="summary-line"><span>Tổng thu nhập làm được</span><strong class="money text-primary">+' + utils.formatPLN(s.totalSalonRevenue, true) + '</strong></div>' +
      '    <div class="summary-line"><span>Tổng lương</span><strong class="money text-danger">-' + utils.formatPLN(s.totalEmployeeRevenueSalary, true) + '</strong></div>' +
      '    <div class="summary-line"><span>Thưởng &amp; đánh giá</span><strong class="money ' + bonusImpactCls + '">' + bonusImpactText + '</strong></div>' +
      '    <div class="summary-line"><span>Tổng chi phí vận hành</span><strong id="salon-bd-expenses" class="money text-danger">-' + utils.formatPLN(s.totalOperatingExpenses, true) + '</strong></div>' +
      '  </div>' +
      '  <div class="salon-net-final">' +
      '    <div>' +
      '      <div class="salon-net-title">THU NHẬP THÁNG ' + monthLabel + '</div>' +
      '      <div class="small text-muted">Doanh thu - Lương - Thưởng - Chi phí</div>' +
      '    </div>' +
      '    <div id="salon-net-amount" class="salon-net-amount">' + utils.formatSignedPLN(s.salonNetIncome, true) + '</div>' +
      '  </div>' +
      '</div>' +

      // Bottom Section 5: Synced Monthly Comparison Chart (same structure as Overview tab)
      '<div id="salon-monthly-chart-section" class="card mb-3 cal-swipeable salon-monthly-chart-card" data-cal-type="salon-monthly-chart" data-page-size="' + (window.innerWidth < 480 ? 6 : 12) + '">' +
      buildSalonMonthlyChartInnerHTML(allMonthlyData) +
      '</div>' +

      // Bottom Section 6: Unlimited Monthly Income History Box (collapsed by default)
      '<div id="salon-monthly-history-section" class="card">' +
      buildSalonMonthlyHistoryInnerHTML(allMonthlyData, s.monthKey) +
      '</div>');

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
    const zusSalonInp = document.getElementById('emp-cfg-zus-salon');
    const zusEmpInp = document.getElementById('emp-cfg-zus-employee');
    const zusTotalInp = document.getElementById('emp-cfg-zus-total');
    if (zusSalonInp && zusEmpInp && zusTotalInp) {
      const updateZusTotalPreview = function () {
        const sRaw = String(zusSalonInp.value || '').trim();
        const eRaw = String(zusEmpInp.value || '').trim();
        const sNum = sRaw === '' ? 0 : utils.parsePLN(sRaw, false);
        const eNum = eRaw === '' ? 0 : utils.parsePLN(eRaw, false);
        const safeSum =
          (Number.isFinite(sNum) && sNum > 0 ? Math.trunc(sNum) : 0) +
          (Number.isFinite(eNum) && eNum > 0 ? Math.trunc(eNum) : 0);
        zusTotalInp.value = utils.formatPLN(safeSum);
      };
      zusSalonInp.addEventListener('input', updateZusTotalPreview);
      zusEmpInp.addEventListener('input', updateZusTotalPreview);
    }
    bindDailySplitRevenueInputs(rootEl);
    requestAnimationFrame(drawSalonMonthlyChart);
  }

  /* =========================================================
     TAB 5: CÀI ĐẶT (APP NAME, REVIEW BONUS, EMPLOYEES, ROUNDING, API KEY, JSON)
     ========================================================= */
  function renderSettings() {
    const rootEl = document.getElementById('view-settings');
    if (!rootEl) return;

    const aiCfg = getActiveGeminiConfig();
    const usage = storage.getStorageUsageInfo();
    const roundingMode = (state.settings && state.settings.roundingMode) || 'floor';
    const reviewEnabled = calc.isReviewFeatureEnabled(state);
    const mode1 = calc.getReviewMode1Settings(state);
    const mode2 = calc.getReviewMode2Settings(state);
    const goodReviewBonus = mode2.bonusAmount;
    const starRules = calc.getReviewStarRules(state);

    const mode1Options = [
      {
        key: 'penalty-once',
        num: 1,
        title: 'Lựa chọn 1 — Chỉ tính 1 lần đánh giá tiêu cực trong tháng',
        note: 'Nếu nhân viên bị đánh giá tiêu cực nhiều lần trong tháng thì chỉ bị tính phạt 1 lần (lấy mức sao thấp nhất trong tháng).',
        active: mode1.penaltyMode === 'once',
        group: 'Tiêu cực'
      },
      {
        key: 'bonus-once',
        num: 2,
        title: 'Lựa chọn 2 — Chỉ tính 1 lần đánh giá tích cực trong tháng',
        note: 'Nếu nhân viên có nhiều đánh giá tích cực trong tháng thì chỉ tính thưởng 1 lần duy nhất (lấy mức sao cao nhất trong tháng).',
        active: mode1.bonusMode === 'once',
        group: 'Tích cực'
      },
      {
        key: 'penalty-all',
        num: 3,
        title: 'Lựa chọn 3 — Tính đánh giá tiêu cực đầy đủ các lần',
        note: 'Tính phạt đầy đủ tất cả các lần nhân viên bị đánh giá tiêu cực trong tháng theo bảng mức phạt sao.',
        active: mode1.penaltyMode === 'all',
        group: 'Tiêu cực'
      },
      {
        key: 'bonus-all',
        num: 4,
        title: 'Lựa chọn 4 — Tính đánh giá tích cực đầy đủ các lần',
        note: 'Tính thưởng đầy đủ tất cả các lần nhân viên có đánh giá tích cực trong tháng theo bảng mức thưởng sao.',
        active: mode1.bonusMode === 'all',
        group: 'Tích cực'
      }
    ];

    const mode1OptionsHTML = mode1Options
      .map(function (opt) {
        return (
          '<button type="button" class="review-mode1-option' + (opt.active ? ' is-selected' : '') + '" data-review-mode1-opt="' + opt.key + '" aria-pressed="' + (opt.active ? 'true' : 'false') + '">' +
          '  <span class="review-mode1-check" aria-hidden="true">' + (opt.active ? '✓' : '') + '</span>' +
          '  <span class="review-mode1-content">' +
          '    <span class="review-mode1-title">' + utils.escapeHTML(opt.title) + '</span>' +
          '    <span class="review-mode1-note">' + utils.escapeHTML(opt.note) + '</span>' +
          '  </span>' +
          '  <span class="review-mode1-tag">' + utils.escapeHTML(opt.group) + '</span>' +
          '</button>'
        );
      })
      .join('');

    const starSelectOptions = function (selectedVal) {
      return [1, 2, 3, 4, 5]
        .map(function (n) {
          return '<option value="' + n + '"' + (n === selectedVal ? ' selected' : '') + '>' + n + ' sao (' + n + '★)</option>';
        })
        .join('');
    };

    const workingEmps = (state.employees || []).filter(function (e) { return !e.isHidden; });
    const resignedEmps = (state.employees || []).filter(function (e) { return Boolean(e.isHidden); });

    const starRuleRowsHTML = ['1', '2', '3', '4', '5']
      .map(function (k) {
        const rule = starRules[k] || { type: 'none', amount: 0 };
        const n = parseInt(k, 10);
        const starsIcons = '★'.repeat(n);
        const stateCls =
          rule.type === 'penalty'
            ? 'is-penalty'
            : rule.type === 'bonus'
            ? 'is-bonus'
            : 'is-none';
        return (
          '<div class="star-rule-row ' + stateCls + '" data-star-rule-row="' + k + '">' +
          '  <div class="star-rule-label">' +
          '    <span class="star-rule-num">' + k + '★</span>' +
          '    <span class="star-rule-icons" aria-hidden="true">' + starsIcons + '</span>' +
          '  </div>' +
          '  <select class="select star-rule-select" data-star-rule-type="' + k + '" aria-label="Loại áp dụng cho ' + k + ' sao">' +
          '    <option value="penalty"' + (rule.type === 'penalty' ? ' selected' : '') + '>Phạt (-)</option>' +
          '    <option value="none"' + (rule.type === 'none' ? ' selected' : '') + '>Không áp dụng (0)</option>' +
          '    <option value="bonus"' + (rule.type === 'bonus' ? ' selected' : '') + '>Thưởng (+)</option>' +
          '  </select>' +
          '  <div class="salon-expense-amount-wrap star-rule-amt-wrap">' +
          '    <input class="input input-money" type="text" inputmode="numeric" data-star-rule-amount="' + k + '" placeholder="0" value="' +
          (rule.type !== 'none' && rule.amount > 0 ? utils.formatPLN(rule.amount) : '') +
          '"' + (rule.type === 'none' ? ' disabled' : '') + ' aria-label="Số tiền cho ' + k + ' sao" />' +
          '    ' +
          '  </div>' +
          '</div>'
        );
      })
      .join('');

    rootEl.innerHTML =
      '<div class="page-header">' +
      '  <div>' +
      '    <h2 class="page-title">Cài đặt hệ thống &amp; Dữ liệu</h2>' +
      '    <p class="page-desc">Đổi tên ứng dụng, thưởng/phạt đánh giá sao cuối tháng, quản lý nhân viên, quy tắc làm tròn &amp; sao lưu</p>' +
      '  </div>' +
      '</div>' +

      // Guide: Hướng dẫn ghi sổ
      '<div class="card mb-3">' +
      '  <div class="icon-pack-accordion-btn" style="cursor:default">' +
      '    <span class="icon-pack-acc-left">' +
      '      <span class="fw-bold">📖 Hướng dẫn ghi sổ</span>' +
      '    </span>' +
      '    <button type="button" class="btn btn-primary btn-xs" data-action="open-ledger-guide">Phải xem</button>' +
      '  </div>' +
      '</div>' +

      // Cài đặt salon (mở modal xem / chỉnh sửa thông tin salon)
      (function () {
        const curName = getAppName();
        const isLockedInspectView = Boolean(getSuperAdminInspectFlags().isLockedReadOnly);
        return (
          '<div class="card mb-3">' +
          '  <div class="icon-pack-accordion-btn" style="cursor:default">' +
          '    <span class="icon-pack-acc-left">' +
          '      <span class="fw-bold">' + renderAppIcon('tag') + ' Cài đặt salon</span>' +
          '      <span class="badge badge-neutral">' + utils.escapeHTML(curName) + '</span>' +
          '    </span>' +
          '    <button type="button" class="btn btn-outline btn-xs" data-action="open-salon-settings-modal">' +
          (isLockedInspectView ? '👁️ Xem' : renderAppIcon('edit') + ' Chỉnh sửa') +
          '</button>' +
          '  </div>' +
          '</div>'
        );
      })() +

      // Appearance: Collapsible Icon Pack Selector
      (function () {
        const deletedPacks = getDeletedIconPacks();
        const visiblePacks = APP_ICON_PACKS.filter(function (p) {
          return !p.isExtra || deletedPacks.indexOf(p.id) === -1;
        });
        const hasDeletedExtra = deletedPacks.length > 0;
        const savedPack = getSavedIconPack();
        const selectedPack = visiblePacks.some(function (p) { return p.id === uiState.pendingIconPack; })
          ? uiState.pendingIconPack
          : savedPack;
        const activePackObj = visiblePacks.find(function (p) { return p.id === savedPack; }) || visiblePacks[0];
        const isExpanded = Boolean(uiState.iconPackExpanded);
        const previewKeys = ['overview', 'payroll', 'salon', 'employees', 'settings'];
        const optionsHTML = isExpanded
          ? visiblePacks.map(function (p) {
              const isSel = selectedPack === p.id;
              const isLarge = Boolean(p.isLarge);
              const previewHTML = previewKeys
                .map(function (k) {
                  return '<span>' + renderAppIcon(k, p.id) + '</span>';
                })
                .join('');
              return (
                '<div class="icon-pack-option' +
                (isSel ? ' is-selected' : '') +
                (isLarge ? ' is-large-icons' : '') +
                '" role="button" tabindex="0" data-action="select-icon-pack" data-pack-id="' +
                p.id +
                '">' +
                '  <div class="icon-pack-head">' +
                '    <span class="icon-pack-title">' + utils.escapeHTML(p.name) + '</span>' +
                '    <span class="icon-pack-option-actions">' +
                (p.isExtra
                  ? '<button type="button" class="icon-pack-del-btn" data-action="delete-icon-pack" data-pack-id="' + utils.escapeHTML(p.id) + '" title="Xóa bộ icon này">🗑️ Xóa</button>'
                  : '') +
                '      <span class="icon-pack-check" aria-hidden="true">' + (isSel ? '✓' : '') + '</span>' +
                '    </span>' +
                '  </div>' +
                '  <div class="small text-muted">' + utils.escapeHTML(p.desc) + '</div>' +
                '  <div class="icon-pack-preview' + (isLarge ? ' is-large-preview' : '') + '">' + previewHTML + '</div>' +
                '</div>'
              );
            }).join('')
          : '';

        return (
          '<div class="card mb-3">' +
          '  <button type="button" class="icon-pack-accordion-btn" data-action="toggle-icon-pack-expand" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' +
          '    <span class="icon-pack-acc-left">' +
          '      <span class="fw-bold">🎨 Giao diện</span>' +
          '      <span class="badge badge-neutral">' + utils.escapeHTML(activePackObj.name) + '</span>' +
          '    </span>' +
          '    <span class="small text-muted">' + (isExpanded ? '▲ Thu gọn' : '▼ Đổi bộ icon') + '</span>' +
          '  </button>' +
          (isExpanded
            ? '<div class="icon-pack-body">' +
              '  <div class="icon-pack-grid">' +
              optionsHTML +
              '  </div>' +
              '  <div class="icon-pack-footer">' +
              '    <span class="small text-muted">Đang áp dụng: <strong>' + utils.escapeHTML(activePackObj.name) + '</strong></span>' +
              '    <div class="btn-group">' +
              (hasDeletedExtra
                ? '<button type="button" class="btn btn-outline btn-xs" data-action="restore-deleted-icon-packs">↺ Khôi phục bộ icon đã xóa</button>'
                : '') +
              '      <button type="button" class="btn btn-primary btn-sm" data-action="save-icon-pack">' + renderAppIcon('save') + ' Lưu</button>' +
              '    </div>' +
              '  </div>' +
              '</div>'
            : '') +
          '</div>'
        );
      })() +

      // Review Bonus Toggle & Per-Star Bonus/Penalty Rules (collapsed when off or saved; expands when turned on or editing)
      (function () {
        const isEditingReview = Boolean(uiState.reviewBonusEditMode);
        const showExpandedBody = reviewEnabled && isEditingReview;
        const summaryText = reviewEnabled
          ? 'Đang Bật' + (mode2.enabled ? ' · CĐ2: +' + utils.formatPLN(goodReviewBonus, true) + ' (không dính ' + mode2.excludeMin + '–' + mode2.excludeMax + '★)' : '')
          : 'Đang Tắt (gạt sang Bật để thiết lập mức thưởng/phạt)';
        return (
          '<div class="card mb-3">' +
          '  <div class="card-header">' +
          '    <div>' +
          '      <h3 class="card-title">' + renderAppIcon('star') + ' Thưởng đánh giá tốt cuối tháng</h3>' +
          '      <div class="small text-muted">' +
          (showExpandedBody
            ? 'Thiết lập chế độ và mức thưởng/phạt cho từng mức 1★ – 5★ rồi bấm Lưu'
            : utils.escapeHTML(summaryText)) +
          '</div>' +
          '    </div>' +
          '    <div class="btn-group">' +
          '      <label class="toggle-switch-wrap" for="settings-review-enabled">' +
          '        <input id="settings-review-enabled" class="toggle-switch-input" type="checkbox"' + (reviewEnabled ? ' checked' : '') + ' />' +
          '        <span class="toggle-switch-track" aria-hidden="true"><span class="toggle-switch-thumb"></span></span>' +
          '        <span class="toggle-switch-label ' + (reviewEnabled ? 'is-on' : 'is-off') + '">' + (reviewEnabled ? 'Đang Bật' : 'Đang Tắt') + '</span>' +
          '      </label>' +
          (reviewEnabled && !isEditingReview
            ? '<button type="button" class="btn btn-outline btn-xs" data-action="edit-review-bonus-mode">' + renderAppIcon('edit') + ' Chỉnh sửa</button>'
            : '') +
          '    </div>' +
          '  </div>' +
          (!showExpandedBody
            ? ''
            : '<div class="review-settings-body">' +
          '  <div class="banner banner-info mb-3" style="border-radius:8px">' +
          '    <span>Chỉ sử dụng <strong>1 trong 2 chế độ</strong> tại một thời điểm: bật Chế độ 1 sẽ tự động tắt Chế độ 2, và ngược lại.</span>' +
          '  </div>' +
          '  <div class="review-mode-box mb-3">' +
          '    <div class="review-mode-head">' +
          '      <div>' +
          '        <div class="review-mode-title">Chế độ 1 — Cách tính đánh giá tiêu cực / tích cực trong tháng</div>' +
          '        <div class="small text-muted">Chọn cách áp dụng cho nhóm tiêu cực (Lựa chọn 1 hoặc 3) và nhóm tích cực (Lựa chọn 2 hoặc 4). Bấm để lưu ngay.</div>' +
          '      </div>' +
          '      <label class="toggle-switch-wrap" for="settings-review-mode1-enabled">' +
          '        <input id="settings-review-mode1-enabled" class="toggle-switch-input" type="checkbox"' + (mode1.enabled ? ' checked' : '') + ' />' +
          '        <span class="toggle-switch-track" aria-hidden="true"><span class="toggle-switch-thumb"></span></span>' +
          '        <span class="toggle-switch-label ' + (mode1.enabled ? 'is-on' : 'is-off') + '">' + (mode1.enabled ? 'Đang Bật' : 'Đang Tắt') + '</span>' +
          '      </label>' +
          '    </div>' +
          '    <div class="review-mode1-list' + (!mode1.enabled ? ' is-disabled' : '') + '">' +
          mode1OptionsHTML +
          '    </div>' +
          '  </div>' +

          '  <div class="review-mode-box mb-3">' +
          '    <div class="review-mode-head">' +
          '      <div>' +
          '        <div class="review-mode-title">Chế độ 2 — Thưởng cuối tháng khi không rơi vào dải sao xấu</div>' +
          '        <div class="small text-muted">Nếu trong tháng nhân viên không có đánh giá nào thuộc dải sao xấu đã chọn thì được thưởng thêm số tiền cố định.</div>' +
          '      </div>' +
          '      <label class="toggle-switch-wrap" for="settings-review-mode2-enabled">' +
          '        <input id="settings-review-mode2-enabled" class="toggle-switch-input" type="checkbox"' + (mode2.enabled ? ' checked' : '') + ' />' +
          '        <span class="toggle-switch-track" aria-hidden="true"><span class="toggle-switch-thumb"></span></span>' +
          '        <span class="toggle-switch-label ' + (mode2.enabled ? 'is-on' : 'is-off') + '">' + (mode2.enabled ? 'Đang Bật' : 'Đang Tắt') + '</span>' +
          '      </label>' +
          '    </div>' +
          '    <div class="review-mode2-grid' + (!mode2.enabled ? ' is-disabled' : '') + '">' +
          '      <div class="form-group" style="margin:0">' +
          '        <label class="form-label" for="settings-review-bonus">Số tiền thưởng cố định cuối tháng</label>' +
          '        <div class="salon-expense-amount-wrap">' +
          '          <input id="settings-review-bonus" class="input input-money" type="text" inputmode="numeric" value="' + (goodReviewBonus > 0 ? utils.formatPLN(goodReviewBonus) : '0') + '" placeholder="200"' + (!mode2.enabled ? ' disabled' : '') + ' />' +
          '          ' +
          '        </div>' +
          '      </div>' +
          '      <div class="form-group" style="margin:0">' +
          '        <label class="form-label">Dải mức sao xấu bị loại trừ (không được nhận thưởng Chế độ 2)</label>' +
          '        <div class="review-mode2-range-row">' +
          '          <span class="small text-muted">Từ</span>' +
          '          <select id="settings-review-mode2-min" class="select"' + (!mode2.enabled ? ' disabled' : '') + ' aria-label="Mức sao xấu nhỏ nhất">' +
          starSelectOptions(mode2.excludeMin) +
          '          </select>' +
          '          <span class="small text-muted">đến</span>' +
          '          <select id="settings-review-mode2-max" class="select"' + (!mode2.enabled ? ' disabled' : '') + ' aria-label="Mức sao xấu lớn nhất">' +
          starSelectOptions(mode2.excludeMax) +
          '          </select>' +
          '        </div>' +
          '      </div>' +
          '    </div>' +
          '    <p class="small text-muted mt-2 mb-0">' +
          (mode2.enabled
            ? 'Đang áp dụng: nếu cả tháng <strong>không bị</strong> đánh giá từ <strong>' + mode2.excludeMin + '★ – ' + mode2.excludeMax + '★</strong> thì thưởng thêm <strong>+' + utils.formatPLN(goodReviewBonus, true) + '</strong>; nếu có ít nhất 1 lần rơi vào dải này thì không nhận thưởng Chế độ 2.'
            : 'Chế độ 2 đang Tắt — không cộng khoản thưởng cuối tháng theo dải sao xấu.') +
          '</p>' +
          '  </div>' +

          '  <div class="review-star-rules-head">' +
          '    <span class="form-label" style="margin:0">Cấu hình mức thưởng / phạt theo từng mức sao (áp dụng cho Chế độ 1)</span>' +
          '    <span class="small text-muted">VD: 1★ phạt 200, 2★ phạt 100, 5★ thưởng 100</span>' +
          '  </div>' +
          '  <div class="star-rule-list' + (!mode1.enabled ? ' is-disabled' : '') + '">' +
          starRuleRowsHTML +
          '  </div>' +
          '  <div class="review-settings-footer">' +
          '    <p class="small text-muted" style="margin:0">Các mức sao chọn <strong>Phạt (-)</strong> hoặc <strong>Thưởng (+)</strong> sẽ được tính theo Chế độ 1 đã chọn (1 lần hay đầy đủ các lần). Chế độ 2 tính độc lập theo dải sao xấu đã cấu hình.</p>' +
          '    <div class="btn-group" style="flex-shrink:0">' +
          '      <button type="button" class="btn btn-outline btn-sm" data-action="cancel-review-bonus-mode">Hủy</button>' +
          '      <button type="button" class="btn btn-primary btn-sm" id="btn-save-review-bonus">' + renderAppIcon('save') + ' Lưu</button>' +
          '    </div>' +
          '  </div>' +
          '</div>') +
      '</div>'
        );
      })() +

      '<div class="card mb-3">' +
      '  <div class="card-header"><h3 class="card-title">' + renderAppIcon('sparkles') + ' Cài đặt Gemini API (Quét ảnh sổ)</h3></div>' +
      renderApiKeySectionHTML({
        inputId: 'settings-api-key',
        pasteBtnId: 'btn-paste-settings-api-key',
        modelSelectId: 'settings-ai-model',
        statusId: 'settings-api-status',
        apiKey: aiCfg.apiKey,
        model: aiCfg.model,
        showFormButtons: true
      }) +
      '</div>' +

      buildSettingsSalonStaffHTML() +

      '<div class="card mb-3">' +
      '  <div class="card-header"><h3 class="card-title">' + renderAppIcon('save') + ' Sao lưu JSON &amp; Dung lượng LocalStorage</h3></div>' +
      '  <div class="mb-2">' +
      '    <div style="display:flex;justify-content:space-between" class="small mb-1">' +
      '      <span>Dung lượng đang dùng: <strong>' + usage.usedKB + ' KB / ' + usage.quotaMB + ' MB</strong></span>' +
      '      <strong>' + usage.percent + '%</strong>' +
      '    </div>' +
      '    <div class="progress-track"><div class="progress-fill ' + (usage.level === 'ok' ? '' : usage.level) + '" style="width:' + usage.percent + '%"></div></div>' +
      '    <div class="small text-muted mt-1">' +
      '      Lần sao lưu gần nhất: <strong>' +
      (state.meta && state.meta.lastBackupAt ? utils.formatDateTimeVN(state.meta.lastBackupAt) : 'Chưa từng sao lưu') +
      '</strong> · Thay đổi chưa sao lưu: <strong>' +
      ((state.meta && state.meta.changesSinceBackup) || 0) +
      '</strong>' +
      '    </div>' +
      '  </div>' +
      '  <div class="btn-group">' +
      (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.isTrial
        ? '    <span class="small text-muted">🔒 Chức năng sao lưu / khôi phục JSON bị khóa trong thời gian dùng thử 3 phút.</span>'
        : '    <button class="btn btn-primary btn-sm" data-action="quick-backup-json">⬇️ Xuất toàn bộ dữ liệu (JSON)</button>' +
          '    <label class="btn btn-outline btn-sm" style="cursor:pointer">' +
          '      ⬆️ Khôi phục từ JSON' +
          '      <input id="restore-json-input" type="file" accept=".json,application/json" class="hidden" />' +
          '    </label>') +
      '  </div>' +
      '</div>' +

      '<div class="card mb-3 reset-danger-card">' +
      '  <div class="card-header">' +
      '    <div>' +
      '      <h3 class="card-title text-danger">⚠️ Vùng nguy hiểm — Đặt lại dữ liệu gốc</h3>' +
      '      <div class="small text-muted">Xóa toàn bộ doanh thu, tip, thưởng/phạt, tạm ứng, kỳ lương đã chốt và khôi phục về mặc định.</div>' +
      '    </div>' +
      '  </div>' +
      '  <button class="btn btn-danger btn-sm" id="btn-reset-all-data">🗑️ Đặt lại dữ liệu gốc</button>' +
      '</div>' +

      '<div class="card mb-3">' +
      '  <div class="card-header" style="' + (uiState.auditLogExpanded ? '' : 'margin-bottom:0;padding-bottom:0;border-bottom:none') + '">' +
      '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer" data-action="toggle-audit-log">' +
      '      <h3 class="card-title">' + renderAppIcon('history') + ' Lịch sử chỉnh sửa (Audit Log)</h3>' +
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
      '</div>' +
      buildSettingsSupabaseAccordionHTML() +

      '<div class="card mt-3">' +
      '  <div class="card-header"><h3 class="card-title">' + renderAppIcon('ruler') + ' Quy tắc làm tròn chia đôi</h3></div>' +
      '  <div class="form-group" style="max-width:520px">' +
      '    <label class="form-label">Áp dụng đồng nhất trên toàn app khi chia 50/50</label>' +
      '    <select id="settings-rounding-mode" class="select">' +
      '      <option value="floor"' + (roundingMode === 'floor' ? ' selected' : '') + '>Làm tròn xuống — Math.floor (Mặc định, không lố tiền mặt)</option>' +
      '      <option value="round"' + (roundingMode === 'round' ? ' selected' : '') + '>Làm tròn gần nhất — Math.round</option>' +
      '      <option value="ceil"' + (roundingMode === 'ceil' ? ' selected' : '') + '>Làm tròn lên — Math.ceil</option>' +
      '    </select>' +
      '  </div>' +
      '  <p class="small text-muted mt-1 mb-0">Ví dụ 25 ÷ 2: floor = 12, round = 13, ceil = 13.</p>' +
      '</div>';

    rootEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
    const zusSalonInp = document.getElementById('emp-cfg-zus-salon');
    const zusEmpInp = document.getElementById('emp-cfg-zus-employee');
    const zusTotalInp = document.getElementById('emp-cfg-zus-total');
    if (zusSalonInp && zusEmpInp && zusTotalInp) {
      const updateZusTotalPreview = function () {
        const sRaw = String(zusSalonInp.value || '').trim();
        const eRaw = String(zusEmpInp.value || '').trim();
        const sNum = sRaw === '' ? 0 : utils.parsePLN(sRaw, false);
        const eNum = eRaw === '' ? 0 : utils.parsePLN(eRaw, false);
        const safeSum =
          (Number.isFinite(sNum) && sNum > 0 ? Math.trunc(sNum) : 0) +
          (Number.isFinite(eNum) && eNum > 0 ? Math.trunc(eNum) : 0);
        zusTotalInp.value = utils.formatPLN(safeSum);
      };
      zusSalonInp.addEventListener('input', updateZusTotalPreview);
      zusEmpInp.addEventListener('input', updateZusTotalPreview);
    }
    bindDailySplitRevenueInputs(rootEl);
    requestAnimationFrame(drawSalonMonthlyChart);
  }

  function buildSettingsSalonStaffHTML() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    if (!supaAuth || supaAuth.mode !== 'owner') return '';

    const emps = Array.isArray(state && state.employees) ? state.employees : [];
    const staffList = Array.isArray(supaAuth.ownerStaffList) ? supaAuth.ownerStaffList : [];

    const rows = [];
    const seenEmails = new Set();

    staffList.forEach(function (item) {
      if (!item || !item.email) return;
      const em = String(item.email).trim().toLowerCase();
      if (!em || seenEmails.has(em)) return;
      seenEmails.add(em);
      const matchedEmp = emps.find(function (e) {
        return e && (e.id === item.employee_id || String(e.email || '').trim().toLowerCase() === em);
      });
      rows.push({
        rowId: item.id || '',
        salonId: item.salon_id || '',
        salonOwnerId: item.salon_owner_id || '',
        empId: (matchedEmp && matchedEmp.id) || item.employee_id || '',
        empName: (matchedEmp && matchedEmp.name) || item.employee_id || '—',
        email: em
      });
    });

    emps.forEach(function (e) {
      if (!e || !e.email) return;
      const em = String(e.email).trim().toLowerCase();
      if (!em || seenEmails.has(em)) return;
      seenEmails.add(em);
      rows.push({
        rowId: '',
        salonId: '',
        salonOwnerId: '',
        empId: e.id || '',
        empName: e.name || e.id || '—',
        email: em
      });
    });

    return (
      '<div class="card mt-3" id="settings-salon-staff">' +
      '  <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
      '    <div>' +
      '      <h3 class="card-title">' + renderAppIcon('employees') + ' Quản lý tài khoản đăng nhập của nhân viên</h3>' +
      '      <div class="small text-muted">Danh sách nhân viên đã được cấp Email &amp; Mã 6 số trong salon này</div>' +
      '    </div>' +
      '    <button type="button" class="btn btn-outline btn-xs" data-action="salon-refresh-staff">🔄 Tải lại</button>' +
      '  </div>' +
      (rows.length
        ? '<div class="table-wrap">' +
          '  <table class="data-table">' +
          '    <thead><tr><th>Tên nhân viên</th><th>Email đăng nhập</th><th>Trạng thái</th><th class="text-right">Thao tác</th></tr></thead>' +
          '    <tbody>' +
          rows
            .map(function (r) {
              return (
                '<tr>' +
                '  <td class="fw-600">' + utils.escapeHTML(r.empName) + '</td>' +
                '  <td>' + utils.escapeHTML(r.email) + '</td>' +
                '  <td><span class="badge badge-success">Đã cấp mã</span></td>' +
                '  <td class="text-right">' +
                '    <button type="button" class="btn btn-xs btn-danger" data-action="salon-delete-staff" data-staff-row-id="' + utils.escapeHTML(r.rowId || '') + '" data-salon-id="' + utils.escapeHTML(r.salonId || '') + '" data-salon-owner-id="' + utils.escapeHTML(r.salonOwnerId || '') + '" data-staff-email="' + utils.escapeHTML(r.email) + '" data-emp-id="' + utils.escapeHTML(r.empId) + '" data-emp-name="' + utils.escapeHTML(r.empName) + '">🗑️ Xóa</button>' +
                '  </td>' +
                '</tr>'
              );
            })
            .join('') +
          '    </tbody>' +
          '  </table>' +
          '</div>'
        : '<div class="small text-muted">Chưa có nhân viên nào được cấp tài khoản đăng nhập trong salon này.</div>') +
      '</div>'
    );
  }

  function buildSupabaseCloudAndAdminBodyHTML(opts) {
    const o = opts || {};
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    if (!supaAuth || supaAuth.mode !== 'owner') return '';

    const userId = supaAuth.session && supaAuth.session.user ? supaAuth.session.user.id : '';
    const cloudEmail =
      supaAuth.session && supaAuth.session.user ? supaAuth.session.user.email || '' : '';
    const hasUnsyncedLocal = Boolean(
      o.showLocalMigrate !== false &&
      userId &&
      App.supabaseSync.hasLocalBusinessData(state) &&
      !App.supabaseSync.isCloudMigratedForUser(userId)
    );
    const adminProfiles = Array.isArray(supaAuth.adminProfiles) ? supaAuth.adminProfiles : [];
    const adminStaffAccounts = Array.isArray(supaAuth.adminStaffAccounts) ? supaAuth.adminStaffAccounts : [];

    const localMigrateHTML = hasUnsyncedLocal
      ? '<div class="banner banner-info mb-3">' +
        '  <span>☁️ <strong>Phát hiện dữ liệu localStorage cũ trên máy này.</strong> Bạn có muốn đẩy lên đám mây Supabase để đồng bộ nhiều thiết bị?</span>' +
        '  <button type="button" class="btn btn-xs btn-primary" data-action="supabase-push-local">☁️ Đẩy lên đám mây ngay</button>' +
        '</div>'
      : '';

    const cloudSyncHTML =
      '<div class="mb-3" id="settings-cloud-sync">' +
      '  <div class="small text-muted mb-2">Đang đăng nhập: <strong>' + utils.escapeHTML(cloudEmail) + '</strong> · Đồng bộ Realtime theo từng ngày</div>' +
      '  <div class="btn-group">' +
      (o.showPushButton !== false
        ? '    <button type="button" class="btn btn-primary btn-sm" data-action="supabase-push-local">☁️ Đẩy dữ liệu localStorage lên đám mây</button>'
        : '') +
      '    <button type="button" class="btn btn-outline btn-sm" data-action="supabase-logout">🚪 Đăng xuất</button>' +
      '  </div>' +
      '</div>';

    const adminSectionHTML =
      o.showAdminBlock && supaAuth.isAdmin
        ? '<div class="supa-admin-block" id="settings-admin-approval">' +
          '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
          '    <div>' +
          '      <div class="fw-bold">🛡️ Quản lý tài khoản Chủ salon</div>' +
          '      <div class="small text-muted">Kích hoạt, khóa, phân quyền hoặc xóa tài khoản Chủ tiệm (đã lọc bỏ email nhân viên)</div>' +
          '    </div>' +
          '    <button type="button" class="btn btn-outline btn-xs" data-action="admin-refresh-profiles">🔄 Tải lại</button>' +
          '  </div>' +
          (adminProfiles.length
            ? '<div class="table-wrap">' +
              '  <table class="data-table">' +
              '    <thead><tr><th>Email</th><th>Họ tên</th><th>Vai trò</th><th>Trạng thái</th><th class="text-right">Thao tác</th></tr></thead>' +
              '    <tbody>' +
              adminProfiles
                .filter(function (p) {
                  return p && String(p.role || '').trim().toLowerCase() !== 'staff';
                })
                .map(function (p) {
                  const approved = p.is_approved === true;
                  const roleLower = String(p.role || 'user').trim().toLowerCase();
                  const isRowAdmin = roleLower === 'super_admin' || roleLower === 'admin';
                  const isMainAdmin = String(p.email || '').trim().toLowerCase() === 'viengthieugia@gmail.com';
                  return (
                    '<tr>' +
                    '  <td class="fw-600">' + utils.escapeHTML(p.email || '—') + '</td>' +
                    '  <td>' + utils.escapeHTML(p.full_name || '—') + '</td>' +
                    '  <td><span class="badge ' + (isRowAdmin ? 'badge-info' : 'badge-neutral') + '">' + utils.escapeHTML(roleLower) + '</span></td>' +
                    '  <td>' + (approved ? '<span class="badge badge-success">Đã kích hoạt</span>' : '<span class="badge badge-warning">Chờ duyệt</span>') + '</td>' +
                    '  <td class="text-right">' +
                    '    <div class="btn-group" style="justify-content:flex-end">' +
                    (!isMainAdmin || !approved
                      ? '      <button type="button" class="btn btn-xs ' + (approved ? 'btn-outline' : 'btn-primary') + '" data-action="admin-toggle-approve" data-profile-id="' + utils.escapeHTML(p.id) + '" data-next-approved="' + (approved ? '0' : '1') + '">' +
                        (approved ? '🔒 Khóa lại' : '✅ Kích hoạt') +
                        '      </button>'
                      : '') +
                    (!isMainAdmin
                      ? '      <button type="button" class="btn btn-xs btn-outline" data-action="admin-toggle-role" data-profile-id="' + utils.escapeHTML(p.id) + '" data-next-role="' + (isRowAdmin ? 'user' : 'super_admin') + '" title="' + (isRowAdmin ? 'Hạ xuống user' : 'Nâng lên Super Admin') + '">' +
                        (isRowAdmin ? '⬇️ User' : '⬆️ Admin') +
                        '</button>' +
                        '      <button type="button" class="btn btn-xs btn-danger" data-action="admin-delete-user" data-profile-id="' + utils.escapeHTML(p.id) + '" data-profile-email="' + utils.escapeHTML(p.email || '') + '">🗑️ Xóa</button>'
                      : '<span class="badge badge-info">Admin chính</span>') +
                    '    </div>' +
                    '  </td>' +
                    '</tr>'
                  );
                })
                .join('') +
              '    </tbody>' +
              '  </table>' +
              '</div>'
            : '<div class="small text-muted">Chưa có tài khoản Chủ salon nào hoặc bấm "Tải lại" để xem danh sách.</div>') +
          '</div>' +
          '<div class="supa-admin-block mt-3" id="settings-admin-staff">' +
          '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
          '    <div>' +
          '      <div class="fw-bold">👥 Quản lý tài khoản Nhân viên các salon</div>' +
          '      <div class="small text-muted">Danh sách tài khoản nhân viên xem lương từ bảng staff_access</div>' +
          '    </div>' +
          '    <button type="button" class="btn btn-outline btn-xs" data-action="admin-refresh-profiles">🔄 Tải lại</button>' +
          '  </div>' +
          (adminStaffAccounts.length
            ? '<div class="table-wrap">' +
              '  <table class="data-table">' +
              '    <thead><tr><th>Email nhân viên</th><th>Tên / ID nhân viên</th><th>Thuộc Chủ salon / Salon ID</th><th class="text-right">Thao tác</th></tr></thead>' +
              '    <tbody>' +
              adminStaffAccounts
                .map(function (stRow) {
                  const ownerText = stRow.ownerEmail || stRow.salon_owner_id || '—';
                  const salonText = stRow.salonLabel || stRow.salon_id || 'default';
                  return (
                    '<tr>' +
                    '  <td class="fw-600">' + utils.escapeHTML(stRow.email || '—') + '</td>' +
                    '  <td><code>' + utils.escapeHTML(stRow.employee_id || '—') + '</code></td>' +
                    '  <td>' + utils.escapeHTML(ownerText) + ' · <span class="badge badge-neutral">' + utils.escapeHTML(salonText) + '</span></td>' +
                    '  <td class="text-right">' +
                    '    <button type="button" class="btn btn-xs btn-danger" data-action="admin-delete-staff" data-staff-row-id="' + utils.escapeHTML(stRow.id || '') + '" data-salon-id="' + utils.escapeHTML(stRow.salon_id || '') + '" data-salon-owner-id="' + utils.escapeHTML(stRow.salon_owner_id || '') + '" data-staff-email="' + utils.escapeHTML(stRow.email || '') + '">🗑️ Xóa</button>' +
                    '  </td>' +
                    '</tr>'
                  );
                })
                .join('') +
              '    </tbody>' +
              '  </table>' +
              '</div>'
            : '<div class="small text-muted">Chưa có tài khoản nhân viên nào hoặc bấm "Tải lại" để xem danh sách.</div>') +
          '</div>'
        : '';

    return localMigrateHTML + cloudSyncHTML + adminSectionHTML;
  }

  function buildSettingsSupabaseAccordionHTML() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    if (!supaAuth || supaAuth.mode !== 'owner') return '';
    // Hide completely inside Admin's opened salon (moved to Admin Home Dashboard)
    if (supaAuth.isAdmin) return '';

    const userId = supaAuth.session && supaAuth.session.user ? supaAuth.session.user.id : '';
    const hasUnsyncedLocal = Boolean(
      userId &&
      App.supabaseSync.hasLocalBusinessData(state) &&
      !App.supabaseSync.isCloudMigratedForUser(userId)
    );

    return (
      '<details class="card mt-3 supabase-accordion" id="settings-supabase-accordion">' +
      '  <summary class="supabase-accordion-summary">' +
      '    <span class="supabase-accordion-title">' +
      '      <span>☁️ Đồng bộ đám mây &amp; Quản trị tài khoản (Supabase)</span>' +
      (hasUnsyncedLocal ? '      <span class="supa-dot" title="Có dữ liệu chưa đồng bộ"></span>' : '') +
      '    </span>' +
      '    <span class="supabase-accordion-arrow" aria-hidden="true">▼</span>' +
      '  </summary>' +
      '  <div class="supabase-accordion-body">' +
      buildSupabaseCloudAndAdminBodyHTML({
        showLocalMigrate: true,
        showPushButton: true,
        showAdminBlock: false
      }) +
      '  </div>' +
      '</details>'
    );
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

  function bindDailySplitRevenueInputs(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-emp-card]').forEach(function (card) {
      const cashInput = card.querySelector('[data-cash-input]');
      const cardInput = card.querySelector('[data-card-input]');
      const revInput = card.querySelector('[data-rev-input]');
      if (!cashInput || !cardInput || !revInput) return;

      const updateTotal = function () {
        const cashRaw = cashInput.value.trim();
        const cardRaw = cardInput.value.trim();
        const cashNum = cashRaw === '' ? 0 : utils.parsePLN(cashRaw, false);
        const cardNum = cardRaw === '' ? 0 : utils.parsePLN(cardRaw, false);
        const total = (isNaN(cashNum) ? 0 : cashNum) + (isNaN(cardNum) ? 0 : cardNum);
        revInput.value =
          total > 0 ? utils.formatPLN(total) : cashRaw !== '' || cardRaw !== '' ? '0' : '';
      };

      [cashInput, cardInput].forEach(function (inp) {
        if (inp.dataset.splitBound) return;
        inp.dataset.splitBound = '1';
        inp.addEventListener('input', function () {
          const digitsOnly = inp.value.replace(/\D/g, '');
          if (inp.value !== digitsOnly) inp.value = digitsOnly;
          card.dataset.splitTouched = '1';
          updateTotal();
        });
      });
    });
  }

  function reconcileCashCollectionOnCashChange(st, dateISO, prevRec, nextCashVal) {
    if (!st || !dateISO) return false;
    const prevCash =
      prevRec && prevRec.cash !== null && prevRec.cash !== undefined
        ? Math.max(0, Math.trunc(Number(prevRec.cash) || 0))
        : 0;
    const nextCash =
      nextCashVal !== null && nextCashVal !== undefined
        ? Math.max(0, Math.trunc(Number(nextCashVal) || 0))
        : 0;
    const wasCollected = Boolean(prevRec && prevRec.cashCollected);
    if (!wasCollected) return false;
    if (nextCash === prevCash && nextCash > 0) return true;

    const ym = dateISO.slice(0, 7);
    if (st.salonCashCollections && Array.isArray(st.salonCashCollections[ym])) {
      const finMap = st.salonDailyFinance && typeof st.salonDailyFinance === 'object' ? st.salonDailyFinance : {};
      st.salonCashCollections[ym] = st.salonCashCollections[ym]
        .map(function (rec) {
          if (!rec || !Array.isArray(rec.dates) || rec.dates.indexOf(dateISO) === -1) return rec;
          const nextDates = rec.dates.filter(function (d) { return d !== dateISO; });
          if (!nextDates.length) return null;
          const nextTotal = nextDates.reduce(function (sum, d) {
            const fd = finMap[d];
            const c = fd && fd.cash !== null && fd.cash !== undefined ? Math.max(0, Math.trunc(Number(fd.cash) || 0)) : 0;
            return sum + c;
          }, 0);
          return Object.assign({}, rec, { dates: nextDates, totalAmount: nextTotal });
        })
        .filter(Boolean);
      if (!st.salonCashCollections[ym].length) {
        delete st.salonCashCollections[ym];
      }
    }
    return false;
  }

  function syncSalonFinanceFromDailyEntries(st, dateISO) {
    if (!st || !dateISO) return;
    let totalCash = 0;
    let totalCard = 0;
    let hasAnySplit = false;
    (st.dailyEntries || []).forEach(function (e) {
      if (!e || e.date !== dateISO || e.isOffDay) return;
      if (e.cash !== undefined && e.cash !== null) {
        hasAnySplit = true;
        totalCash += Math.max(0, Math.trunc(Number(e.cash) || 0));
      }
      if (e.card !== undefined && e.card !== null) {
        hasAnySplit = true;
        totalCard += Math.max(0, Math.trunc(Number(e.card) || 0));
      }
    });
    st.salonDailyFinance =
      st.salonDailyFinance && typeof st.salonDailyFinance === 'object' ? st.salonDailyFinance : {};
    const prevRec = st.salonDailyFinance[dateISO] || {};
    const keepCollected = reconcileCashCollectionOnCashChange(st, dateISO, prevRec, totalCash > 0 ? totalCash : null);
    if (!hasAnySplit && totalCash === 0 && totalCard === 0) {
      if (prevRec.cash === null && prevRec.card === null && !prevRec.cashCollected) return;
      delete st.salonDailyFinance[dateISO];
      return;
    }
    st.salonDailyFinance[dateISO] = {
      cash: totalCash > 0 ? totalCash : null,
      card: totalCard > 0 ? totalCard : null,
      cashCollected: keepCollected,
      cashCollectionId: keepCollected ? prevRec.cashCollectionId || null : null
    };
  }

  async function handleResetDailyEmployee(empId) {
    if (!empId) return;
    const emp = getEmployee(empId);
    if (!emp) return;
    const dateISO = uiState.dailyDate || utils.todayISO();
    const card = document.querySelector('[data-emp-card="' + empId + '"]');
    const cashInput = card ? card.querySelector('[data-cash-input]') : null;
    const cardInput = card ? card.querySelector('[data-card-input]') : null;
    const revInput = card ? card.querySelector('[data-rev-input]') : null;
    const tipInput = card ? card.querySelector('[data-tip-input]') : null;
    const advInput = card ? card.querySelector('[data-adv-input]') : null;
    const noteInput = card ? card.querySelector('[data-note-input]') : null;

    const hasInputValues = Boolean(
      (cashInput && cashInput.value.trim() !== '') ||
      (cardInput && cardInput.value.trim() !== '') ||
      (revInput && revInput.value.trim() !== '') ||
      (tipInput && tipInput.value.trim() !== '') ||
      (advInput && advInput.value.trim() !== '') ||
      (noteInput && noteInput.value.trim() !== '')
    );

    const dailyEntries = Array.isArray(state && state.dailyEntries) ? state.dailyEntries : [];
    const advances = Array.isArray(state && state.advances) ? state.advances : [];
    const existing = dailyEntries.find(function (e) {
      return e && e.employeeId === empId && e.date === dateISO;
    });
    const oldAdvTotal = advances
      .filter(function (a) { return a && a.employeeId === empId && a.date === dateISO; })
      .reduce(function (s, a) { return s + Math.trunc(Number(a.amount) || 0); }, 0);

    if (!existing && oldAdvTotal === 0) {
      if (!hasInputValues) {
        utils.showToast('Chưa có dữ liệu ngày ' + utils.formatDateVN(dateISO) + ' để nhập lại.', 'info');
        return;
      }
      if (cashInput) cashInput.value = '';
      if (cardInput) cardInput.value = '';
      if (revInput) {
        revInput.value = '';
        revInput.removeAttribute('data-legacy-rev');
      }
      if (tipInput) tipInput.value = '';
      if (advInput) advInput.value = '';
      if (noteInput) noteInput.value = '';
      if (card && card.dataset) delete card.dataset.splitTouched;
      if (cashInput) cashInput.focus();
      utils.showToast('Đã xóa dữ liệu đang nhập.', 'info');
      return;
    }

    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const empName = emp.name || 'nhân viên';
    const conf = await askConfirm({
      title: 'Nhập lại dữ liệu ngày ' + utils.formatDateVN(dateISO),
      message: 'Xóa toàn bộ dữ liệu ngày ' + utils.formatDateVN(dateISO) + ' của ' + empName + ' để nhập lại từ đầu?',
      confirmLabel: 'Xóa & Nhập lại',
      confirmClass: 'btn-danger'
    });
    if (!conf || !conf.confirmed) return;

    const oldHasRev = Boolean(
      existing && !existing.isOffDay && existing.revenue !== null && existing.revenue !== undefined
    );
    const oldRev = oldHasRev ? Math.max(0, Math.trunc(Number(existing.revenue) || 0)) : 0;
    const oldCash = existing ? Math.max(0, Math.trunc(Number(existing.cash) || 0)) : 0;
    const oldCard = existing ? Math.max(0, Math.trunc(Number(existing.card) || 0)) : 0;
    const oldTip = existing ? Math.max(0, Math.trunc(Number(existing.tip) || 0)) : 0;
    const oldNote = existing ? (existing.note || '') : '';

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: existing ? (existing.isOffDay ? 'offday' : 'dailyEntry') : 'advance',
      entityId: existing ? existing.id : (emp.id + '_' + dateISO),
      employeeId: emp.id,
      employeeName: empName,
      date: dateISO,
      oldValue: {
        isOffDay: Boolean(existing && existing.isOffDay),
        cash: oldCash,
        card: oldCard,
        revenue: oldRev,
        tip: oldTip,
        advance: oldAdvTotal,
        note: oldNote
      },
      newValue: { isOffDay: false, cash: 0, card: 0, revenue: 0, tip: 0, advance: 0, note: '' },
      reason: 'Nhập lại dữ liệu ngày',
      description: 'Xóa dữ liệu ngày ' + utils.formatDateVN(dateISO) + ' của ' + empName + ' để nhập lại',
      mutate: function (st) {
        if (existing) {
          st.dailyEntries = (st.dailyEntries || []).filter(function (x) { return x && x.id !== existing.id; });
          syncSalonFinanceFromDailyEntries(st, dateISO);
        }
        if (oldAdvTotal > 0) {
          setAdvanceForDate(st, emp.id, dateISO, 0, '');
        }
      }
    });

    renderAll();
    const updatedCard = document.querySelector('[data-emp-card="' + empId + '"]');
    const updatedCashInput = updatedCard ? updatedCard.querySelector('[data-cash-input]') : null;
    if (updatedCashInput) updatedCashInput.focus();
    utils.showToast('Đã xóa dữ liệu ngày ' + utils.formatDateVN(dateISO) + ' của ' + empName + '.', 'success');
  }

  async function handleSaveDailyRevenue(empId) {
    const card = document.querySelector('[data-emp-card="' + empId + '"]');
    if (!card) return;
    const cashInput = card.querySelector('[data-cash-input]');
    const cardInput = card.querySelector('[data-card-input]');
    const revInput = card.querySelector('[data-rev-input]');
    const tipInput = card.querySelector('[data-tip-input]');
    const advInput = card.querySelector('[data-adv-input]');
    const noteInput = card.querySelector('[data-note-input]');
    const emp = getEmployee(empId);
    const dateISO = uiState.dailyDate;

    const existing = state.dailyEntries.find(function (e) {
      return e.employeeId === empId && e.date === dateISO;
    });
    const cashRaw = cashInput ? cashInput.value.trim() : '';
    const cardRaw = cardInput ? cardInput.value.trim() : '';
    const tipRaw = tipInput ? tipInput.value.trim() : '';
    const advRaw = advInput ? advInput.value.trim() : '';
    const note = noteInput
      ? noteInput.value.trim()
      : existing && typeof existing.note === 'string'
      ? existing.note
      : '';

    const cashAmount = cashRaw === '' ? 0 : utils.parsePLN(cashRaw, false);
    const cardAmount = cardRaw === '' ? 0 : utils.parsePLN(cardRaw, false);
    const tipAmount = tipRaw === '' ? 0 : utils.parsePLN(tipRaw, false);
    const advAmount = advRaw === '' ? 0 : utils.parsePLN(advRaw, false);

    if (cashRaw !== '' && isNaN(cashAmount)) {
      utils.showToast('Tiền mặt (Tm) phải là số nguyên không âm.', 'warning');
      cashInput.focus();
      return;
    }
    if (cardRaw !== '' && isNaN(cardAmount)) {
      utils.showToast('Tiền thẻ phải là số nguyên không âm.', 'warning');
      cardInput.focus();
      return;
    }
    if (tipRaw !== '' && isNaN(tipAmount)) {
      utils.showToast('Tiền tip phải là số nguyên không âm.', 'warning');
      tipInput.focus();
      return;
    }
    if (advRaw !== '' && isNaN(advAmount)) {
      utils.showToast('Tiền tạm ứng phải là số nguyên không âm.', 'warning');
      advInput.focus();
      return;
    }

    const splitTouched = card.dataset.splitTouched === '1' || cashRaw !== '' || cardRaw !== '';
    const legacyRev = revInput ? Math.max(0, Math.trunc(Number(revInput.getAttribute('data-legacy-rev') || 0) || 0)) : 0;
    const revRaw = splitTouched
      ? (cashRaw !== '' || cardRaw !== '' ? String(cashAmount + cardAmount) : '')
      : (revInput ? revInput.value.trim() : '');
    const revAmount = splitTouched ? cashAmount + cardAmount : (revRaw === '' ? 0 : legacyRev);
    if (revInput) {
      revInput.value = revAmount > 0 ? utils.formatPLN(revAmount) : revRaw !== '' ? '0' : '';
    }

    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const oldAdvTotal = state.advances
      .filter(function (a) { return a.employeeId === empId && a.date === dateISO; })
      .reduce(function (s, a) { return s + Math.trunc(Number(a.amount) || 0); }, 0);
    const advChanged = advAmount !== oldAdvTotal;
    const oldHasRev = Boolean(
      existing && !existing.isOffDay && existing.revenue !== null && existing.revenue !== undefined
    );
    const oldRev = oldHasRev ? Math.max(0, Math.trunc(Number(existing.revenue) || 0)) : 0;
    const oldTip = existing ? Math.max(0, Math.trunc(Number(existing.tip) || 0)) : 0;
    const oldNote = existing ? existing.note || '' : '';
    const oldHasSplit = Boolean(
      existing && !existing.isOffDay && (existing.cash !== undefined || existing.card !== undefined)
    );
    const oldCash = oldHasSplit ? Math.max(0, Math.trunc(Number(existing.cash) || 0)) : 0;
    const oldCard = oldHasSplit ? Math.max(0, Math.trunc(Number(existing.card) || 0)) : 0;
    const useSplit = splitTouched || oldHasSplit;
    const revChanged = revAmount !== oldRev || (useSplit && (cashAmount !== oldCash || cardAmount !== oldCard));
    const tipChanged = tipAmount !== oldTip;
    const noteChanged = note !== oldNote;

    // 1. Existing off-day entry
    if (existing && existing.isOffDay) {
      const preservedOffRev =
        existing.revenue !== null && existing.revenue !== undefined
          ? Math.max(0, Math.trunc(Number(existing.revenue) || 0))
          : 0;
      const revMatchesPreserved = revAmount === preservedOffRev;
      const tipMatchesPreserved = tipAmount === oldTip;
      if ((revRaw === '' && tipRaw === '') || (revMatchesPreserved && tipMatchesPreserved)) {
        if (advChanged || noteChanged) {
          storage.commitMutation(state, {
            action: 'EDIT',
            entityType: 'offday',
            entityId: existing.id,
            employeeId: emp.id,
            employeeName: emp.name,
            date: dateISO,
            oldValue: { isOffDay: true, revenue: existing.revenue, advance: oldAdvTotal, note: oldNote },
            newValue: { isOffDay: true, revenue: existing.revenue, advance: advAmount, note: note },
            reason: 'Cập nhật ghi chú / tạm ứng ngày nghỉ',
            description: 'Cập nhật ngày nghỉ ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO),
            mutate: function (st) {
              const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
              if (target) target.note = note;
              if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
            }
          });
          renderAll();
        }
        utils.showToast('Đã cập nhật dữ liệu cho ' + emp.name, 'success');
        return;
      }

      const conf = await askConfirm({
        title: 'Ngày đang đánh dấu Nghỉ',
        message:
          'Ngày ' +
          utils.formatDateVN(dateISO) +
          ' của ' +
          emp.name +
          ' đang được đánh dấu là Ngày nghỉ. Chuyển thành Ngày làm việc với doanh thu ' +
          utils.formatPLN(revAmount, true) +
          ' và Tip ' +
          utils.formatPLN(tipAmount, true) +
          '?',
        confirmLabel: 'Chuyển sang Ngày làm việc',
        confirmClass: 'btn-primary'
      });
      if (!conf.confirmed) return;

      const nextEntryRev = revRaw === '' ? null : revAmount;
      const wasSalonClosed = isSalonClosedDay(dateISO);
      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'dailyEntry',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { isOffDay: true, revenue: existing.revenue, tip: existing.tip || 0, advance: oldAdvTotal, note: existing.note, salonClosed: wasSalonClosed },
        newValue: { isOffDay: false, revenue: revAmount, tip: tipAmount, advance: advAmount, note: note, salonClosed: false },
        reason: conf.reason,
        description: 'Chuyển ngày nghỉ thành làm việc (' + utils.formatPLN(revAmount, true) + ', Tip ' + utils.formatPLN(tipAmount, true) + ')',
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.isOffDay = false;
          delete target.salonClosedAuto;
          delete target.holidayAuto;
          target.revenue = nextEntryRev;
          if (useSplit) {
            target.cash = cashAmount;
            target.card = cardAmount;
          }
          target.tip = tipAmount;
          target.note = note;
          if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
          if (useSplit) syncSalonFinanceFromDailyEntries(st, dateISO);
          addSalonClosedOverride(st, dateISO, emp.id);
          addHolidayOffOverride(st, dateISO, emp.id);
          if (wasSalonClosed) {
            autoOpenSalonIfClosed(st, dateISO);
          }
        }
      });
      utils.showToast(
        wasSalonClosed
          ? 'Đã lưu dữ liệu ngày cho ' + emp.name + ' và tự mở cửa salon ngày ' + utils.formatDateVN(dateISO) + ' (các nhân viên khác vẫn giữ trạng thái nghỉ).'
          : 'Đã lưu dữ liệu ngày cho ' + emp.name,
        'success'
      );
      renderAll();
      return;
    }

    // 2. All daily-entry inputs cleared (empty Doanh thu, Tip, Ghi chú)
    if (revRaw === '' && tipRaw === '' && note === '') {
      if (existing) {
        storage.commitMutation(state, {
          action: advAmount === 0 ? 'DELETE' : 'EDIT',
          entityType: 'dailyEntry',
          entityId: existing.id,
          employeeId: emp.id,
          employeeName: emp.name,
          date: dateISO,
          oldValue: { revenue: oldRev, tip: oldTip, advance: oldAdvTotal, note: oldNote },
          newValue: { revenue: 0, tip: 0, advance: advAmount, note: '' },
          reason: 'Xóa trắng / đặt về 0 dữ liệu trong ngày',
          description:
            'Cập nhật ' +
            emp.name +
            ' ngày ' +
            utils.formatDateVN(dateISO) +
            ': DT 0, Tip 0' +
            (advAmount ? ', Ứng ' + utils.formatPLN(advAmount, true) : ', Ứng 0'),
          mutate: function (st) {
            st.dailyEntries = st.dailyEntries.filter(function (x) { return x.id !== existing.id; });
            if (oldHasSplit) syncSalonFinanceFromDailyEntries(st, dateISO);
            if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, '');
          }
        });
        utils.showToast(
          'Đã cập nhật ' +
            emp.name +
            ': DT 0 · Tip 0' +
            (advAmount ? ' · Ứng ' + utils.formatPLN(advAmount, true) : ' · Ứng 0'),
          'success'
        );
        renderAll();
        return;
      }

      if (advChanged) {
        storage.commitMutation(state, {
          action: oldAdvTotal === 0 ? 'ADD' : advAmount === 0 ? 'DELETE' : 'EDIT',
          entityType: 'advance',
          entityId: emp.id + '_' + dateISO,
          employeeId: emp.id,
          employeeName: emp.name,
          date: dateISO,
          oldValue: { advance: oldAdvTotal },
          newValue: { advance: advAmount, note: '' },
          reason: 'Cập nhật tạm ứng trong ngày',
          description: 'Cập nhật Ứng ' + emp.name + ' ngày ' + utils.formatDateVN(dateISO) + ': ' + utils.formatPLN(advAmount, true),
          mutate: function (st) {
            setAdvanceForDate(st, emp.id, dateISO, advAmount, '');
          }
        });
        utils.showToast(
          advAmount === 0
            ? 'Đã cập nhật tạm ứng về 0 cho ' + emp.name
            : 'Đã lưu tạm ứng ' + utils.formatPLN(advAmount, true) + ' cho ' + emp.name,
          'success'
        );
        renderAll();
        return;
      }

      utils.showToast('Đã lưu ' + emp.name + ': DT 0 · Tip 0 · Ứng 0', 'success');
      return;
    }

    const nextEntryRev = revRaw === '' ? null : revAmount;

    // 3. Existing non-off entry
    if (existing && !existing.isOffDay) {
      const hasExistingWorkData = oldHasRev || oldTip > 0;
      const isClearingRevOrTip =
        (revRaw === '' && oldHasRev) ||
        (tipRaw === '' && oldTip > 0) ||
        (revAmount === 0 && tipAmount === 0);

      // Direct update when only note/advance changed, when clearing fields, or when existing had no work numbers
      if (!hasExistingWorkData || (!revChanged && !tipChanged) || isClearingRevOrTip) {
        storage.commitMutation(state, {
          action: 'EDIT',
          entityType: 'dailyEntry',
          entityId: existing.id,
          employeeId: emp.id,
          employeeName: emp.name,
          date: dateISO,
          oldValue: { revenue: oldRev, tip: oldTip, advance: oldAdvTotal, note: oldNote },
          newValue: { revenue: revAmount, tip: tipAmount, advance: advAmount, note: note },
          reason: 'Cập nhật dữ liệu trong ngày',
          description:
            'Cập nhật ' +
            emp.name +
            ' ngày ' +
            utils.formatDateVN(dateISO) +
            ': DT ' +
            utils.formatPLN(revAmount, true) +
            ', Tip ' +
            utils.formatPLN(tipAmount, true) +
            (advChanged ? ', Ứng ' + utils.formatPLN(advAmount, true) : ''),
          mutate: function (st) {
            const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
            target.revenue = nextEntryRev;
            if (useSplit) {
              target.cash = cashAmount;
              target.card = cardAmount;
            }
            target.tip = tipAmount;
            target.note = note;
            if (useSplit) syncSalonFinanceFromDailyEntries(st, dateISO);
            if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
          }
        });
        utils.showToast(
          'Đã cập nhật ' +
            emp.name +
            ': DT ' +
            utils.formatPLN(revAmount, true) +
            ' · Tip ' +
            utils.formatPLN(tipAmount, true) +
            (advAmount ? ' · Ứng ' + utils.formatPLN(advAmount, true) : ''),
          'success'
        );
        renderAll();
        return;
      }

      // Duplicate date check when replacing/adding positive revenue or tip
      const dupChoice = await askDuplicateDateResolution(
        emp,
        dateISO,
        oldRev,
        revAmount,
        oldTip,
        tipAmount
      );
      if (!dupChoice) return;

      const nextRev = dupChoice.mode === 'add' ? oldRev + revAmount : nextEntryRev;
      const nextRevDisplay = nextRev === null ? 0 : nextRev;
      const nextTip = dupChoice.mode === 'add' ? oldTip + tipAmount : tipAmount;

      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'dailyEntry',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { revenue: oldRev, tip: oldTip, advance: oldAdvTotal, note: oldNote },
        newValue: { revenue: nextRevDisplay, tip: nextTip, advance: advAmount, note: note, mode: dupChoice.mode },
        reason: dupChoice.reason,
        description:
          (dupChoice.mode === 'add' ? 'Cộng dồn' : 'Ghi đè') +
          ' ' +
          emp.name +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          ': DT ' +
          utils.formatPLN(nextRevDisplay, true) +
          ', Tip ' +
          utils.formatPLN(nextTip, true),
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.revenue = nextRev;
          if (useSplit) {
            target.cash = dupChoice.mode === 'add' ? oldCash + cashAmount : cashAmount;
            target.card = dupChoice.mode === 'add' ? oldCard + cardAmount : cardAmount;
          }
          target.tip = nextTip;
          target.note = note;
          if (useSplit) syncSalonFinanceFromDailyEntries(st, dateISO);
          if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
        }
      });
      utils.showToast(
        (dupChoice.mode === 'add' ? 'Đã cộng dồn' : 'Đã ghi đè') +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          ': DT ' +
          utils.formatPLN(nextRevDisplay, true) +
          ' · Tip ' +
          utils.formatPLN(nextTip, true),
        'success'
      );
      renderAll();
      return;
    }

    // 4. New daily entry
    const newId = utils.genId('rev');
    storage.commitMutation(state, {
      action: 'ADD',
      entityType: 'dailyEntry',
      entityId: newId,
      employeeId: emp.id,
      employeeName: emp.name,
      date: dateISO,
      oldValue: null,
      newValue: { revenue: revAmount, tip: tipAmount, advance: advAmount, isOffDay: false, note: note },
      reason: 'Ghi sổ doanh thu, Tip & Ứng',
      description:
        'Thêm ' +
        emp.name +
        ': DT ' +
        utils.formatPLN(revAmount, true) +
        (tipAmount ? ', Tip ' + utils.formatPLN(tipAmount, true) : '') +
        (advAmount ? ', Ứng ' + utils.formatPLN(advAmount, true) : ''),
      mutate: function (st) {
        const newEntry = {
          id: newId,
          employeeId: emp.id,
          date: dateISO,
          revenue: nextEntryRev,
          tip: tipAmount,
          isOffDay: false,
          note: note
        };
        if (useSplit) {
          newEntry.cash = cashAmount;
          newEntry.card = cardAmount;
        }
        st.dailyEntries.push(newEntry);
        if (useSplit) syncSalonFinanceFromDailyEntries(st, dateISO);
        if (advChanged) setAdvanceForDate(st, emp.id, dateISO, advAmount, note);
      }
    });
    utils.showToast(
      'Đã lưu ' +
        emp.name +
        ': DT ' +
        utils.formatPLN(revAmount, true) +
        (tipAmount ? ' · Tip ' + utils.formatPLN(tipAmount, true) : '') +
        (advAmount ? ' · Ứng ' + utils.formatPLN(advAmount, true) : ''),
      'success'
    );
    renderAll();
  }

  function askDuplicateDateResolution(emp, dateISO, oldRev, newRev, oldTip, newTip) {
    return new Promise(function (resolve) {
      openModal({
        title: '⚠️ Đã có dữ liệu cũ',
        bodyHTML:
          '<p style="margin:0">' +
          'Nhân viên <strong>' + utils.escapeHTML(emp.name) + '</strong> đã có dữ liệu cũ ngày <strong>' +
          utils.formatDateVN(dateISO) + '</strong>. Bạn có muốn ghi đè và lưu mới không?' +
          '</p>' +
          '<div class="payslip-summary-box">' +
          '  <div class="summary-line"><span>Dữ liệu cũ</span><strong class="money">DT: ' + utils.formatPLN(oldRev, true) + ' · Tip: ' + utils.formatPLN(oldTip || 0, true) + '</strong></div>' +
          '  <div class="summary-line"><span>Dữ liệu mới</span><strong class="money text-warning">DT: ' + utils.formatPLN(newRev, true) + ' · Tip: ' + utils.formatPLN(newTip || 0, true) + '</strong></div>' +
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
            label: '✏️ Ghi đè & Lưu',
            className: 'btn-warning',
            onClick: function (close) {
              close();
              resolve({ mode: 'overwrite', reason: 'Ghi đè dữ liệu ngày đã có' });
            }
          }
        ]
      });
    });
  }

  function addSalonClosedOverride(st, dateISO, empId) {
    if (!dateISO || !empId) return;
    st.salonClosedOverrides =
      st.salonClosedOverrides && typeof st.salonClosedOverrides === 'object'
        ? st.salonClosedOverrides
        : {};
    const list = Array.isArray(st.salonClosedOverrides[dateISO])
      ? st.salonClosedOverrides[dateISO].slice()
      : [];
    if (list.indexOf(empId) === -1) {
      list.push(empId);
      st.salonClosedOverrides[dateISO] = list;
    }
  }

  function removeSalonClosedOverride(st, dateISO, empId) {
    if (!st || !st.salonClosedOverrides || !Array.isArray(st.salonClosedOverrides[dateISO])) return;
    const filtered = st.salonClosedOverrides[dateISO].filter(function (id) {
      return id !== empId;
    });
    if (filtered.length) st.salonClosedOverrides[dateISO] = filtered;
    else delete st.salonClosedOverrides[dateISO];
  }

  function addHolidayOffOverride(st, dateISO, empId) {
    if (!st || !dateISO || !empId) return;
    st.holidayOffOverrides =
      st.holidayOffOverrides && typeof st.holidayOffOverrides === 'object'
        ? st.holidayOffOverrides
        : {};
    const list = Array.isArray(st.holidayOffOverrides[dateISO])
      ? st.holidayOffOverrides[dateISO].slice()
      : [];
    if (list.indexOf(empId) === -1) {
      list.push(empId);
      st.holidayOffOverrides[dateISO] = list;
    }
  }

  function removeHolidayOffOverride(st, dateISO, empId) {
    if (!st || !st.holidayOffOverrides || !Array.isArray(st.holidayOffOverrides[dateISO])) return;
    const filtered = st.holidayOffOverrides[dateISO].filter(function (id) {
      return id !== empId;
    });
    if (filtered.length) st.holidayOffOverrides[dateISO] = filtered;
    else delete st.holidayOffOverrides[dateISO];
  }

  function autoOpenSalonIfClosed(st, dateISO) {
    if (!st || !Array.isArray(st.salonClosedDays)) return false;
    const idx = st.salonClosedDays.indexOf(dateISO);
    if (idx === -1) return false;
    const next = st.salonClosedDays.slice();
    next.splice(idx, 1);
    st.salonClosedDays = next;
    // Keep other employees' off-day entries intact as explicit off days
    (st.dailyEntries || []).forEach(function (e) {
      if (e && e.date === dateISO && e.isOffDay && e.salonClosedAuto) {
        delete e.salonClosedAuto;
      }
    });
    return true;
  }

  async function openEmpDailyNoteModal(empId, dateISO) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const safeDate =
      dateISO && utils.parseISODate(dateISO) ? dateISO : uiState.dailyDate || utils.todayISO();
    const existing = (state.dailyEntries || []).find(function (e) {
      return e && e.employeeId === emp.id && e.date === safeDate;
    });
    const currentNote = existing && typeof existing.note === 'string' ? existing.note : '';

    const saveNote = async function (nextRaw, closeFn) {
      const unlocked = await ensureDateUnlocked(emp.id, safeDate);
      if (!unlocked) return;
      const nextNote = String(nextRaw || '').trim();
      const curEntry = (state.dailyEntries || []).find(function (e) {
        return e && e.employeeId === emp.id && e.date === safeDate;
      });
      const oldNote = curEntry && typeof curEntry.note === 'string' ? curEntry.note : '';
      if (nextNote === oldNote) {
        if (typeof closeFn === 'function') closeFn();
        return;
      }
      storage.commitMutation(state, {
        action: curEntry ? 'EDIT' : 'ADD',
        entityType: 'dailyEntry',
        entityId: curEntry ? curEntry.id : utils.genId('rev'),
        employeeId: emp.id,
        employeeName: emp.name,
        date: safeDate,
        oldValue: { note: oldNote },
        newValue: { note: nextNote },
        reason: 'Cập nhật ghi chú ngày ' + utils.formatDateVN(safeDate),
        description: 'Ghi chú ' + emp.name + ' ngày ' + utils.formatDateVN(safeDate),
        mutate: function (st) {
          const target = (st.dailyEntries || []).find(function (x) {
            return x && x.employeeId === emp.id && x.date === safeDate;
          });
          if (target) {
            const hasWork =
              target.isOffDay ||
              (target.revenue !== null && target.revenue !== undefined) ||
              Number(target.tip || 0) > 0;
            if (!hasWork && !nextNote) {
              st.dailyEntries = st.dailyEntries.filter(function (x) {
                return x.id !== target.id;
              });
            } else {
              target.note = nextNote;
            }
          } else if (nextNote) {
            st.dailyEntries.push({
              id: utils.genId('rev'),
              employeeId: emp.id,
              date: safeDate,
              revenue: null,
              tip: 0,
              isOffDay: false,
              note: nextNote
            });
          }
        }
      });
      if (typeof closeFn === 'function') closeFn();
      renderAll();
      utils.showToast(
        nextNote
          ? 'Đã lưu ghi chú cho ' + emp.name + ' ngày ' + utils.formatDateVN(safeDate)
          : 'Đã xóa ghi chú ngày ' + utils.formatDateVN(safeDate),
        'success'
      );
    };

    const modalButtons = [{ label: 'Hủy', className: 'btn-outline btn-sm' }];
    if (currentNote) {
      modalButtons.push({
        label: '🗑️ Xóa ghi chú',
        className: 'btn-outline btn-sm',
        onClick: function (close) {
          saveNote('', close);
        }
      });
    }
    modalButtons.push({
      label: '💾 Lưu',
      className: 'btn-primary btn-sm',
      onClick: function (close, bodyEl) {
        const textarea = bodyEl ? bodyEl.querySelector('#emp-daily-note-textarea') : null;
        saveNote(textarea ? textarea.value : '', close);
      }
    });

    openModal({
      title: '📝 Ghi chú — ' + emp.name + ' (' + utils.formatDateVN(safeDate) + ')',
      bodyHTML:
        '<div class="form-group">' +
        '  <label class="form-label" for="emp-daily-note-textarea">Nội dung ghi chú ngày ' +
        utils.formatDateVN(safeDate) +
        '</label>' +
        '  <textarea id="emp-daily-note-textarea" class="input emp-note-modal-textarea" rows="5" placeholder="Nhập ghi chú cho nhân viên trong ngày...">' +
        utils.escapeHTML(currentNote) +
        '</textarea>' +
        '</div>',
      buttons: modalButtons,
      onMount: function (bodyEl) {
        const textarea = bodyEl ? bodyEl.querySelector('#emp-daily-note-textarea') : null;
        if (textarea) {
          setTimeout(function () {
            textarea.focus();
            textarea.setSelectionRange(textarea.value.length, textarea.value.length);
          }, 30);
        }
      }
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
    const effHolidayNow =
      typeof calc.getEffectiveHolidayName === 'function'
        ? calc.getEffectiveHolidayName(dateISO, state)
        : '';
    const hOverridesNow =
      state && state.holidayOffOverrides && Array.isArray(state.holidayOffOverrides[dateISO])
        ? state.holidayOffOverrides[dateISO]
        : [];
    const isDefaultHolidayOff = Boolean(
      effHolidayNow && !existing && hOverridesNow.indexOf(empId) === -1
    );

    if (isDefaultHolidayOff) {
      const conf = await askConfirm({
        title: 'Bỏ đánh dấu Ngày nghỉ ngày lễ',
        message:
          'Xóa trạng thái nghỉ mặc định ngày lễ của ' +
          emp.name +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          ' để nhập doanh thu đi làm?',
        confirmLabel: 'Bỏ ngày nghỉ',
        confirmClass: 'btn-primary'
      });
      if (!conf.confirmed) return;

      storage.commitMutation(state, {
        action: 'EDIT',
        entityType: 'offday',
        entityId: 'holiday_' + emp.id + '_' + dateISO,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: { isDefaultHolidayOff: true },
        newValue: { isDefaultHolidayOff: false },
        reason: 'Bỏ nghỉ mặc định ngày lễ',
        description: 'Bỏ nghỉ ngày lễ ' + emp.name + ' ' + utils.formatDateVN(dateISO),
        mutate: function (st) {
          addHolidayOffOverride(st, dateISO, emp.id);
        }
      });
      utils.showToast('Đã bỏ nghỉ ngày lễ cho ' + emp.name + '.', 'info');
      renderAll();
      return;
    }

    if (existing && existing.isOffDay) {
      const wasSalonClosed = isSalonClosedDay(dateISO);
      const preservedRev =
        existing.revenue !== null && existing.revenue !== undefined
          ? Math.max(0, Math.trunc(Number(existing.revenue) || 0))
          : 0;
      const preservedTip = Math.max(0, Math.trunc(Number(existing.tip) || 0));
      const hasPreservedWork = preservedRev > 0 || preservedTip > 0;
      const conf = await askConfirm({
        title: 'Bỏ đánh dấu Ngày nghỉ',
        message:
          'Xóa trạng thái Ngày nghỉ của ' +
          emp.name +
          ' ngày ' +
          utils.formatDateVN(dateISO) +
          '?' +
          (hasPreservedWork
            ? ' Khoản doanh thu ' +
              utils.formatPLN(preservedRev, true) +
              ' sẽ được tính lại vào tổng doanh thu & lương.'
            : '') +
          (wasSalonClosed
            ? ' Lịch tổng salon ngày này sẽ tự chuyển sang "Salon làm việc" (mở cửa), các nhân viên khác vẫn giữ nguyên trạng thái Nghỉ.'
            : ''),
        confirmLabel: 'Bỏ ngày nghỉ',
        confirmClass: 'btn-primary'
      });
      if (!conf.confirmed) return;

      storage.commitMutation(state, {
        action: hasPreservedWork ? 'EDIT' : 'DELETE',
        entityType: 'offday',
        entityId: existing.id,
        employeeId: emp.id,
        employeeName: emp.name,
        date: dateISO,
        oldValue: Object.assign({}, existing, { salonClosed: wasSalonClosed }),
        newValue: { isOffDay: false, revenue: hasPreservedWork ? preservedRev : null, salonClosed: false },
        reason: wasSalonClosed
          ? 'Bỏ ngày nghỉ nhân viên & tự mở cửa salon'
          : 'Bỏ đánh dấu ngày nghỉ',
        description:
          'Bỏ ngày nghỉ ' +
          emp.name +
          ' ' +
          utils.formatDateVN(dateISO) +
          (hasPreservedWork ? ' (khôi phục DT ' + utils.formatPLN(preservedRev, true) + ')' : '') +
          (wasSalonClosed ? ' (Salon tự mở cửa)' : ''),
        mutate: function (st) {
          if (hasPreservedWork) {
            const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
            if (target) {
              target.isOffDay = false;
              delete target.salonClosedAuto;
              delete target.holidayAuto;
            }
          } else {
            st.dailyEntries = st.dailyEntries.filter(function (x) { return x.id !== existing.id; });
          }
          addSalonClosedOverride(st, dateISO, emp.id);
          addHolidayOffOverride(st, dateISO, emp.id);
          if (wasSalonClosed) {
            autoOpenSalonIfClosed(st, dateISO);
          }
        }
      });
      utils.showToast(
        wasSalonClosed
          ? 'Đã bỏ nghỉ cho ' +
              emp.name +
              ' và tự đổi lịch salon ngày ' +
              utils.formatDateVN(dateISO) +
              ' sang "Salon làm việc" (các nhân viên khác vẫn báo nghỉ).'
          : hasPreservedWork
          ? 'Đã bỏ ngày nghỉ cho ' + emp.name + ' và tính lại doanh thu ' + utils.formatPLN(preservedRev, true) + '.'
          : 'Đã bỏ đánh dấu ngày nghỉ cho ' + emp.name + '.',
        wasSalonClosed || hasPreservedWork ? 'success' : 'info'
      );
      renderAll();
      return;
    }

    if (existing && !existing.isOffDay && ((existing.revenue || 0) > 0 || (existing.tip || 0) > 0)) {
      const preservedRev = Math.max(0, Math.trunc(Number(existing.revenue) || 0));
      const conf = await askConfirm({
        title: 'Xác nhận đánh dấu Ngày nghỉ',
        message:
          'Ngày ' +
          utils.formatDateVN(dateISO) +
          ' hiện có doanh thu ' +
          utils.formatPLN(preservedRev, true) +
          '. Khi đánh dấu Nghỉ, khoản doanh thu này sẽ KHÔNG cộng vào tổng tính lương (vẫn giữ hiển thị trên lịch để đối chiếu và sẽ tự tính lại khi bỏ nghỉ).',
        confirmLabel: '🏖️ Xác nhận Ngày nghỉ',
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
        newValue: { revenue: existing.revenue, tip: existing.tip || 0, isOffDay: true, note: note || existing.note || '' },
        reason: 'Đánh dấu ngày nghỉ (loại trừ doanh thu khỏi tổng tính lương)',
        description:
          'Đánh dấu ngày nghỉ ' +
          emp.name +
          ' ' +
          utils.formatDateVN(dateISO) +
          ' (giữ hiển thị DT ' +
          utils.formatPLN(preservedRev, true) +
          ', không tính lương)',
        mutate: function (st) {
          const target = st.dailyEntries.find(function (x) { return x.id === existing.id; });
          target.isOffDay = true;
          delete target.salonClosedAuto;
          target.note = note || target.note;
          removeSalonClosedOverride(st, dateISO, emp.id);
        }
      });
      utils.showToast(
        'Đã đánh dấu Ngày nghỉ cho ' +
          emp.name +
          ' (không cộng ' +
          utils.formatPLN(preservedRev, true) +
          ' vào tổng tính lương).',
        'warning'
      );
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
          delete target.salonClosedAuto;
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
        removeSalonClosedOverride(st, dateISO, emp.id);
        removeHolidayOffOverride(st, dateISO, emp.id);
      }
    });
    utils.showToast('Đã đánh dấu Ngày nghỉ cho ' + emp.name, 'success');
    renderAll();
  }

  async function handleConfirmSalonHolidayLongPress(dateISO, makeHoliday) {
    if (!dateISO || !utils.parseISODate(dateISO)) return;
    try {
      const conf = await askConfirm({
        title: makeHoliday ? 'Tạo ngày lễ' : 'Bỏ ngày lễ',
        message: makeHoliday
          ? 'Xác nhận tạo ngày lễ thủ công cho ngày ' +
            utils.formatDateVN(dateISO) +
            '? Nhân viên sẽ mặc định được nghỉ ngày này và đồng bộ theo thời gian thực.'
          : 'Xác nhận bỏ ngày lễ cho ngày ' +
            utils.formatDateVN(dateISO) +
            '? Ngày này sẽ được lưu vào danh sách bỏ qua (không tự bật lại) và đồng bộ lại lịch nhân viên.',
        confirmLabel: makeHoliday ? 'Tạo ngày lễ' : 'Bỏ ngày lễ',
        confirmClass: makeHoliday ? 'btn-primary' : 'btn-warning'
      });
      if (!conf || !conf.confirmed) return;
      handleToggleSalonHoliday(dateISO);
    } catch (err) {
      console.error('handleConfirmSalonHolidayLongPress error:', err);
    }
  }

  function handleToggleSalonHoliday(dateISO) {
    if (!dateISO || !utils.parseISODate(dateISO)) {
      utils.showToast('Vui lòng chọn một ngày trên lịch trước.', 'warning');
      return;
    }
    const currentHoliday =
      typeof calc.getEffectiveHolidayName === 'function'
        ? calc.getEffectiveHolidayName(dateISO, state)
        : '';
    const makeHoliday = !currentHoliday;
    const isAutoHoliday = Boolean(
      typeof utils.getPolandHoliday === 'function' && utils.getPolandHoliday(dateISO)
    );

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'holiday',
      entityId: dateISO,
      employeeId: '',
      employeeName: '',
      date: dateISO,
      oldValue: { isHoliday: !makeHoliday },
      newValue: { isHoliday: makeHoliday },
      reason: makeHoliday ? 'Tạo ngày lễ thủ công trên lịch salon' : 'Bỏ ngày lễ trên lịch salon',
      description:
        (makeHoliday ? 'Tạo ngày lễ ngày ' : 'Bỏ ngày lễ ngày ') + utils.formatDateVN(dateISO),
      mutate: function (st) {
        const manual = Array.isArray(st.manualHolidays) ? st.manualHolidays.slice() : [];
        const ignored = Array.isArray(st.ignoredHolidays) ? st.ignoredHolidays.slice() : [];
        st.holidayOffOverrides =
          st.holidayOffOverrides && typeof st.holidayOffOverrides === 'object'
            ? st.holidayOffOverrides
            : {};

        if (makeHoliday) {
          const ignIdx = ignored.indexOf(dateISO);
          if (ignIdx !== -1) ignored.splice(ignIdx, 1);
          if (!isAutoHoliday && manual.indexOf(dateISO) === -1) {
            manual.push(dateISO);
          }
          delete st.holidayOffOverrides[dateISO];
          (st.employees || []).forEach(function (emp) {
            if (!emp || !emp.id) return;
            if (calc.getLockedPeriodForDate(emp.id, dateISO, st.closedPeriods)) return;
            const existing = (st.dailyEntries || []).find(function (e) {
              return e && e.employeeId === emp.id && e.date === dateISO;
            });
            if (existing) {
              const hasWorkData =
                (existing.revenue !== null && existing.revenue !== undefined) ||
                (existing.tip || 0) > 0;
              if (existing.isOffDay || hasWorkData) return;
              existing.isOffDay = true;
              existing.revenue = null;
              existing.tip = 0;
              existing.holidayAuto = true;
            } else {
              st.dailyEntries.push({
                id: utils.genId('off'),
                employeeId: emp.id,
                date: dateISO,
                revenue: null,
                tip: 0,
                isOffDay: true,
                note: '',
                holidayAuto: true
              });
            }
          });
        } else {
          const manIdx = manual.indexOf(dateISO);
          if (manIdx !== -1) manual.splice(manIdx, 1);
          if (isAutoHoliday && ignored.indexOf(dateISO) === -1) {
            ignored.push(dateISO);
          }
          st.dailyEntries = (st.dailyEntries || []).filter(function (e) {
            if (e && e.date === dateISO && e.isOffDay && e.holidayAuto) {
              if (calc.getLockedPeriodForDate(e.employeeId, dateISO, st.closedPeriods)) return true;
              return false;
            }
            return true;
          });
          delete st.holidayOffOverrides[dateISO];
        }
        manual.sort();
        ignored.sort();
        st.manualHolidays = manual;
        st.ignoredHolidays = ignored;
      }
    });

    utils.showToast(
      makeHoliday
        ? 'Đã tạo ngày lễ ' + utils.formatDateVN(dateISO) + ' và đồng bộ nghỉ mặc định cho nhân viên.'
        : 'Đã bỏ ngày lễ ' + utils.formatDateVN(dateISO) + ' và đồng bộ lại lịch nhân viên.',
      makeHoliday ? 'success' : 'info'
    );
    renderAll();
  }

  function handleSetSalonDayStatus(dateISO, makeClosed) {
    if (!utils.parseISODate(dateISO)) return;
    const currentlyClosed = isSalonClosedDay(dateISO);
    if (currentlyClosed === makeClosed) return;

    let affectedCount = 0;
    let skippedCount = 0;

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
        st.salonClosedOverrides =
          st.salonClosedOverrides && typeof st.salonClosedOverrides === 'object'
            ? st.salonClosedOverrides
            : {};

        if (makeClosed) {
          if (idx === -1) list.push(dateISO);
          const dateOverrides = Array.isArray(st.salonClosedOverrides[dateISO])
            ? st.salonClosedOverrides[dateISO]
            : [];
          (st.employees || []).forEach(function (emp) {
            if (!emp || !emp.id) return;
            if (dateOverrides.indexOf(emp.id) !== -1) {
              skippedCount++;
              return;
            }
            if (calc.getLockedPeriodForDate(emp.id, dateISO, st.closedPeriods)) {
              skippedCount++;
              return;
            }
            const existing = st.dailyEntries.find(function (e) {
              return e.employeeId === emp.id && e.date === dateISO;
            });
            if (existing) {
              if (existing.isOffDay) return;
              const hasWorkData =
                (existing.revenue !== null && existing.revenue !== undefined) ||
                (existing.tip || 0) > 0;
              if (hasWorkData) {
                skippedCount++;
                return;
              }
              existing.isOffDay = true;
              existing.revenue = null;
              existing.tip = 0;
              existing.salonClosedAuto = true;
              affectedCount++;
            } else {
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
              affectedCount++;
            }
          });
        } else {
          if (idx !== -1) list.splice(idx, 1);
          st.dailyEntries = (st.dailyEntries || []).filter(function (e) {
            if (e && e.date === dateISO && e.isOffDay && e.salonClosedAuto) {
              if (calc.getLockedPeriodForDate(e.employeeId, dateISO, st.closedPeriods)) {
                return true;
              }
              affectedCount++;
              return false;
            }
            return true;
          });
          delete st.salonClosedOverrides[dateISO];
        }
        list.sort();
        st.salonClosedDays = list;
      }
    });

    if (makeClosed) {
      utils.showToast(
        'Đã đánh dấu ngày ' +
          utils.formatDateVN(dateISO) +
          ' là Đóng cửa (nghỉ làm) và tự động đánh dấu nghỉ cho ' +
          (affectedCount > 0 ? affectedCount + ' nhân viên' : 'tất cả nhân viên') +
          (skippedCount > 0 ? ' (' + skippedCount + ' người giữ nguyên làm việc/đã chốt).' : '.'),
        'warning'
      );
    } else {
      utils.showToast(
        'Đã chuyển ngày ' + utils.formatDateVN(dateISO) + ' sang Salon làm việc.',
        'success'
      );
    }
    renderAll();
  }

  function openManualDailyEntryModal(targetDateISO) {
    const initialDate =
      targetDateISO && utils.parseISODate(targetDateISO) ? targetDateISO : utils.todayISO();

    function getEmployeesForDate(dateISO) {
      const dt = utils.parseISODate(dateISO) || new Date();
      const ym =
        dt.getFullYear() +
        '-' +
        (dt.getMonth() + 1 < 10 ? '0' + (dt.getMonth() + 1) : String(dt.getMonth() + 1));
      const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      const periodEmps = calc.getEmployeesForPeriod(
        ym + '-01',
        ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay)),
        state
      );
      return periodEmps.length ? periodEmps : getActiveEmployees();
    }

    function buildRowsHTML(dateISO) {
      const emps = getEmployeesForDate(dateISO);
      return emps
        .map(function (emp) {
          const entry = (state.dailyEntries || []).find(function (e) {
            return e.employeeId === emp.id && e.date === dateISO;
          });
          const dayAdvTotal = (state.advances || [])
            .filter(function (a) {
              return a.employeeId === emp.id && a.date === dateISO;
            })
            .reduce(function (s, a) {
              return s + Math.trunc(Number(a.amount) || 0);
            }, 0);
          const isOff = entry && entry.isOffDay === true;
          const hasSplit =
            entry && !isOff && (entry.cash !== undefined || entry.card !== undefined);
          const cashVal = hasSplit && entry.cash > 0 ? Math.trunc(Number(entry.cash) || 0) : 0;
          const cardVal = hasSplit && entry.card > 0 ? Math.trunc(Number(entry.card) || 0) : 0;
          const hasLegacyRev =
            entry &&
            !isOff &&
            !hasSplit &&
            entry.revenue !== null &&
            entry.revenue !== undefined &&
            Math.trunc(Number(entry.revenue) || 0) > 0;
          const totalVal = hasSplit
            ? cashVal + cardVal
            : hasLegacyRev
            ? Math.trunc(Number(entry.revenue) || 0)
            : 0;
          const tipVal = entry && entry.tip > 0 ? Math.trunc(Number(entry.tip) || 0) : 0;

          return (
            '<tr data-manual-row="1" data-emp-id="' +
            utils.escapeHTML(emp.id) +
            '"' +
            (hasLegacyRev ? ' data-legacy-rev="' + totalVal + '"' : '') +
            '>' +
            '  <td class="manual-emp-name">' + utils.escapeHTML(emp.name) + '</td>' +
            '  <td><input type="text" inputmode="numeric" class="input input-money manual-inp manual-inp-cash" placeholder="0" value="' +
            (cashVal > 0 ? utils.formatPLN(cashVal) : '') +
            '" /></td>' +
            '  <td><input type="text" inputmode="numeric" class="input input-money manual-inp manual-inp-card" placeholder="0" value="' +
            (cardVal > 0 ? utils.formatPLN(cardVal) : '') +
            '" /></td>' +
            '  <td><input type="text" class="input manual-inp manual-inp-total" readonly tabindex="-1" value="' +
            utils.formatPLN(totalVal, false) +
            '" /></td>' +
            '  <td><input type="text" inputmode="numeric" class="input input-money manual-inp manual-inp-tip" placeholder="0" value="' +
            (tipVal > 0 ? utils.formatPLN(tipVal) : '') +
            '" /></td>' +
            '  <td><input type="text" inputmode="numeric" class="input input-money manual-inp manual-inp-adv" placeholder="0" value="' +
            (dayAdvTotal > 0 ? utils.formatPLN(dayAdvTotal) : '') +
            '" /></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    function parseCellVal(inp) {
      if (!inp) return 0;
      const raw = inp.value.trim();
      if (!raw) return 0;
      const num = utils.parsePLN(raw, false);
      return isNaN(num) ? NaN : num;
    }

    function recalcTable(bodyEl) {
      let sumCash = 0;
      let sumCard = 0;
      let sumTotal = 0;
      let sumTip = 0;
      let sumAdv = 0;
      bodyEl.querySelectorAll('tr[data-manual-row]').forEach(function (tr) {
        const cashInp = tr.querySelector('.manual-inp-cash');
        const cardInp = tr.querySelector('.manual-inp-card');
        const totalInp = tr.querySelector('.manual-inp-total');
        const tipInp = tr.querySelector('.manual-inp-tip');
        const advInp = tr.querySelector('.manual-inp-adv');

        const cashRaw = cashInp ? cashInp.value.trim() : '';
        const cardRaw = cardInp ? cardInp.value.trim() : '';
        const touched = tr.dataset.splitTouched === '1';
        const legacyRev = Math.max(0, Math.trunc(Number(tr.dataset.legacyRev || 0) || 0));

        const c = parseCellVal(cashInp);
        const k = parseCellVal(cardInp);
        const cashNum = isNaN(c) ? 0 : c;
        const cardNum = isNaN(k) ? 0 : k;
        const rowTotal =
          !touched && cashRaw === '' && cardRaw === '' && legacyRev > 0
            ? legacyRev
            : cashNum + cardNum;
        if (totalInp) totalInp.value = utils.formatPLN(rowTotal, false);

        const tp = parseCellVal(tipInp);
        const ad = parseCellVal(advInp);
        sumCash += cashNum;
        sumCard += cardNum;
        sumTotal += rowTotal;
        sumTip += isNaN(tp) ? 0 : tp;
        sumAdv += isNaN(ad) ? 0 : ad;
      });

      const elCash = bodyEl.querySelector('#manual-sum-cash');
      const elCard = bodyEl.querySelector('#manual-sum-card');
      const elTotal = bodyEl.querySelector('#manual-sum-total');
      const elTip = bodyEl.querySelector('#manual-sum-tip');
      const elAdv = bodyEl.querySelector('#manual-sum-adv');
      if (elCash) elCash.textContent = utils.formatPLN(sumCash, false);
      if (elCard) elCard.textContent = utils.formatPLN(sumCard, false);
      if (elTotal) elTotal.textContent = utils.formatPLN(sumTotal, false);
      if (elTip) elTip.textContent = utils.formatPLN(sumTip, false);
      if (elAdv) elAdv.textContent = utils.formatPLN(sumAdv, false);
    }

    function bindRowInputs(bodyEl) {
      bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
      bodyEl.querySelectorAll('tr[data-manual-row]').forEach(function (tr) {
        const cashInp = tr.querySelector('.manual-inp-cash');
        const cardInp = tr.querySelector('.manual-inp-card');
        const tipInp = tr.querySelector('.manual-inp-tip');
        const advInp = tr.querySelector('.manual-inp-adv');
        [cashInp, cardInp].forEach(function (inp) {
          if (!inp) return;
          inp.addEventListener('input', function () {
            tr.dataset.splitTouched = '1';
            recalcTable(bodyEl);
          });
        });
        [tipInp, advInp].forEach(function (inp) {
          if (!inp) return;
          inp.addEventListener('input', function () {
            recalcTable(bodyEl);
          });
        });
      });
      recalcTable(bodyEl);
    }

    openModal({
      title: '✏️ Nhập thủ công',
      large: true,
      bodyHTML:
        '<div class="manual-date-row" id="manual-date-row">' +
        '  <label class="manual-date-label" for="manual-entry-date">📅 Chọn ngày</label>' +
        '  <input id="manual-entry-date" type="date" class="input manual-date-input" value="' +
        utils.escapeHTML(initialDate) +
        '" />' +
        '</div>' +
        '<div id="manual-overwrite-warn" class="manual-overwrite-warn hidden"></div>' +
        '<div class="manual-entry-table-wrap">' +
        '  <table class="manual-entry-table">' +
        '    <thead>' +
        '      <tr>' +
        '        <th>Tên nhân viên</th>' +
        '        <th>TM</th>' +
        '        <th>Thẻ</th>' +
        '        <th>Tổng</th>' +
        '        <th>Tip</th>' +
        '        <th>Ứng</th>' +
        '      </tr>' +
        '    </thead>' +
        '    <tbody id="manual-entry-tbody">' +
        buildRowsHTML(initialDate) +
        '    </tbody>' +
        '    <tfoot>' +
        '      <tr class="manual-total-row">' +
        '        <td>Salon</td>' +
        '        <td id="manual-sum-cash" class="money">0</td>' +
        '        <td id="manual-sum-card" class="money">0</td>' +
        '        <td id="manual-sum-total" class="money">0</td>' +
        '        <td id="manual-sum-tip" class="money">0</td>' +
        '        <td id="manual-sum-adv" class="money">0</td>' +
        '      </tr>' +
        '    </tfoot>' +
        '  </table>' +
        '</div>',
      onMount: function (bodyEl) {
        const dateRow = bodyEl.querySelector('#manual-date-row');
        const dateInp = bodyEl.querySelector('#manual-entry-date');
        const tbody = bodyEl.querySelector('#manual-entry-tbody');
        if (dateRow && dateInp) {
          dateRow.addEventListener('click', function (e) {
            if (e.target !== dateInp) {
              if (typeof dateInp.showPicker === 'function') {
                try { dateInp.showPicker(); } catch (err) { dateInp.focus(); }
              } else {
                dateInp.focus();
                dateInp.click();
              }
            }
          });
          dateInp.addEventListener('change', function () {
            const nextDate = dateInp.value || initialDate;
            delete bodyEl.dataset.overwriteConfirmed;
            const warnEl = bodyEl.querySelector('#manual-overwrite-warn');
            if (warnEl) {
              warnEl.classList.add('hidden');
              warnEl.innerHTML = '';
            }
            const saveBtn = document.querySelector('#modal-footer #manual-save-btn');
            if (saveBtn) saveBtn.textContent = '💾 Lưu';
            if (tbody) {
              tbody.innerHTML = buildRowsHTML(nextDate);
              bindRowInputs(bodyEl);
            }
          });
        }
        bindRowInputs(bodyEl);
      },
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          id: 'manual-save-btn',
          label: '💾 Lưu',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const dateInp = bodyEl.querySelector('#manual-entry-date');
            const targetDate = dateInp && dateInp.value ? dateInp.value : initialDate;
            if (!utils.parseISODate(targetDate)) {
              utils.showToast('Ngày không hợp lệ.', 'warning');
              return;
            }

            const rows = Array.from(bodyEl.querySelectorAll('tr[data-manual-row]'));
            const parsedRows = [];
            let totalSalonCash = 0;
            let totalSalonCard = 0;

            for (let i = 0; i < rows.length; i++) {
              const tr = rows[i];
              const empId = tr.getAttribute('data-emp-id');
              const cashInp = tr.querySelector('.manual-inp-cash');
              const cardInp = tr.querySelector('.manual-inp-card');
              const tipInp = tr.querySelector('.manual-inp-tip');
              const advInp = tr.querySelector('.manual-inp-adv');

              const cashVal = parseCellVal(cashInp);
              const cardVal = parseCellVal(cardInp);
              const tipVal = parseCellVal(tipInp);
              const advVal = parseCellVal(advInp);

              if (isNaN(cashVal) || isNaN(cardVal) || isNaN(tipVal) || isNaN(advVal)) {
                utils.showToast('Giá trị nhập phải là số nguyên không âm.', 'warning');
                return;
              }

              const cashRaw = cashInp ? cashInp.value.trim() : '';
              const cardRaw = cardInp ? cardInp.value.trim() : '';
              const tipRaw = tipInp ? tipInp.value.trim() : '';
              const advRaw = advInp ? advInp.value.trim() : '';
              const splitTouched = tr.dataset.splitTouched === '1';
              const legacyRev = Math.max(0, Math.trunc(Number(tr.dataset.legacyRev || 0) || 0));

              totalSalonCash += cashVal;
              totalSalonCard += cardVal;

              parsedRows.push({
                empId: empId,
                cashVal: cashVal,
                cardVal: cardVal,
                tipVal: tipVal,
                advVal: advVal,
                hasAnyInput: cashRaw !== '' || cardRaw !== '' || tipRaw !== '' || advRaw !== '' || splitTouched,
                splitTouched: splitTouched,
                legacyRev: legacyRev
              });
            }

            const overwriteNames = [];
            for (let i = 0; i < parsedRows.length; i++) {
              const r = parsedRows[i];
              const emp = getEmployee(r.empId);
              if (!emp) continue;
              const existing = (state.dailyEntries || []).find(function (e) {
                return e.employeeId === emp.id && e.date === targetDate;
              });
              const oldAdvTotal = (state.advances || [])
                .filter(function (a) {
                  return a.employeeId === emp.id && a.date === targetDate;
                })
                .reduce(function (s, a) {
                  return s + Math.trunc(Number(a.amount) || 0);
                }, 0);
              const useSplit = r.splitTouched || r.cashVal > 0 || r.cardVal > 0;
              const nextRev = useSplit ? r.cashVal + r.cardVal : r.legacyRev;
              const oldRev =
                existing && !existing.isOffDay && existing.revenue !== null && existing.revenue !== undefined
                  ? Math.max(0, Math.trunc(Number(existing.revenue) || 0))
                  : 0;
              const oldTip = existing ? Math.max(0, Math.trunc(Number(existing.tip) || 0)) : 0;
              const oldCash = existing && existing.cash !== undefined ? Math.trunc(Number(existing.cash) || 0) : null;
              const oldCard = existing && existing.card !== undefined ? Math.trunc(Number(existing.card) || 0) : null;
              const changed =
                nextRev !== oldRev ||
                r.tipVal !== oldTip ||
                r.advVal !== oldAdvTotal ||
                (useSplit && (r.cashVal !== oldCash || r.cardVal !== oldCard));
              if (changed && (oldRev > 0 || oldTip > 0 || oldAdvTotal > 0)) {
                overwriteNames.push(emp.name);
              }
            }

            if (overwriteNames.length > 0 && bodyEl.dataset.overwriteConfirmed !== targetDate) {
              bodyEl.dataset.overwriteConfirmed = targetDate;
              const warnEl = bodyEl.querySelector('#manual-overwrite-warn');
              if (warnEl) {
                warnEl.innerHTML =
                  '⚠️ <strong>Đã có dữ liệu cũ</strong> ngày <strong>' +
                  utils.formatDateVN(targetDate) +
                  '</strong> (' +
                  utils.escapeHTML(overwriteNames.join(', ')) +
                  '). Bấm <strong>"💾 Xác nhận ghi đè"</strong> để ghi đè và lưu mới.';
                warnEl.classList.remove('hidden');
              }
              const saveBtn = document.querySelector('#modal-footer #manual-save-btn');
              if (saveBtn) saveBtn.textContent = '💾 Xác nhận ghi đè';
              return;
            }

            let savedCount = 0;
            for (let i = 0; i < parsedRows.length; i++) {
              const r = parsedRows[i];
              const emp = getEmployee(r.empId);
              if (!emp) continue;

              const existing = (state.dailyEntries || []).find(function (e) {
                return e.employeeId === emp.id && e.date === targetDate;
              });
              const oldAdvTotal = (state.advances || [])
                .filter(function (a) {
                  return a.employeeId === emp.id && a.date === targetDate;
                })
                .reduce(function (s, a) {
                  return s + Math.trunc(Number(a.amount) || 0);
                }, 0);

              if (!existing && !r.hasAnyInput && oldAdvTotal === 0) continue;

              const useSplit = r.splitTouched || r.cashVal > 0 || r.cardVal > 0;
              const nextRev = useSplit ? r.cashVal + r.cardVal : r.legacyRev;
              const oldRev =
                existing && !existing.isOffDay && existing.revenue !== null && existing.revenue !== undefined
                  ? Math.max(0, Math.trunc(Number(existing.revenue) || 0))
                  : 0;
              const oldTip = existing ? Math.max(0, Math.trunc(Number(existing.tip) || 0)) : 0;
              const oldCash = existing && existing.cash !== undefined ? Math.trunc(Number(existing.cash) || 0) : null;
              const oldCard = existing && existing.card !== undefined ? Math.trunc(Number(existing.card) || 0) : null;

              const changed =
                nextRev !== oldRev ||
                r.tipVal !== oldTip ||
                r.advVal !== oldAdvTotal ||
                (useSplit && (r.cashVal !== oldCash || r.cardVal !== oldCard));

              if (!changed) continue;

              const unlocked = await ensureDateUnlocked(emp.id, targetDate);
              if (!unlocked) return;

              storage.commitMutation(state, {
                action: existing ? 'EDIT' : 'ADD',
                entityType: 'revenue',
                entityId: existing ? existing.id : utils.genId('rev'),
                employeeId: emp.id,
                employeeName: emp.name,
                date: targetDate,
                oldValue: existing || null,
                newValue: {
                  revenue: nextRev,
                  cash: useSplit ? r.cashVal : undefined,
                  card: useSplit ? r.cardVal : undefined,
                  tip: r.tipVal,
                  advance: r.advVal
                },
                reason: 'Nhập thủ công ngày ' + utils.formatDateVN(targetDate),
                description: 'Nhập thủ công cho ' + emp.name + ' ngày ' + utils.formatDateVN(targetDate),
                mutate: function (st) {
                  if (existing) {
                    const target = st.dailyEntries.find(function (x) {
                      return x.id === existing.id;
                    });
                    if (target) {
                      target.isOffDay = false;
                      delete target.salonClosedAuto;
                      target.revenue = nextRev;
                      if (useSplit) {
                        target.cash = r.cashVal;
                        target.card = r.cardVal;
                      }
                      target.tip = r.tipVal;
                    }
                  } else {
                    const newEntry = {
                      id: utils.genId('rev'),
                      employeeId: emp.id,
                      date: targetDate,
                      revenue: nextRev,
                      tip: r.tipVal,
                      isOffDay: false,
                      note: ''
                    };
                    if (useSplit) {
                      newEntry.cash = r.cashVal;
                      newEntry.card = r.cardVal;
                    }
                    st.dailyEntries.push(newEntry);
                  }
                  if (r.advVal !== oldAdvTotal) {
                    setAdvanceForDate(st, emp.id, targetDate, r.advVal, '');
                  }
                  if (Array.isArray(st.salonClosedDays) && st.salonClosedDays.indexOf(targetDate) !== -1) {
                    addSalonClosedOverride(st, targetDate, emp.id);
                    autoOpenSalonIfClosed(st, targetDate);
                  }
                }
              });
              savedCount++;
            }

            const prevFin = getSalonDayFinance(targetDate);
            const prevCashVal = prevFin.cash !== null ? Math.max(0, Math.trunc(Number(prevFin.cash) || 0)) : 0;
            const prevCardVal = prevFin.card !== null ? Math.max(0, Math.trunc(Number(prevFin.card) || 0)) : 0;
            if (totalSalonCash !== prevCashVal || totalSalonCard !== prevCardVal) {
              const isClearingAll = totalSalonCash === 0 && totalSalonCard === 0;
              storage.commitMutation(state, {
                action: isClearingAll ? 'DELETE' : (prevFin.cash !== null || prevFin.card !== null ? 'EDIT' : 'ADD'),
                entityType: 'salonFinance',
                entityId: 'sal_fin_' + targetDate,
                employeeId: '',
                employeeName: 'Salon',
                date: targetDate,
                oldValue: prevFin,
                newValue: {
                  cash: totalSalonCash > 0 ? totalSalonCash : null,
                  card: totalSalonCard > 0 ? totalSalonCard : null,
                  cashCollected: Boolean(prevFin.cashCollected && totalSalonCash > 0 && totalSalonCash === prevCashVal)
                },
                reason: isClearingAll ? 'Xóa TM & Thẻ từ nhập thủ công' : 'Cập nhật TM & Thẻ từ nhập thủ công',
                description: 'Cập nhật TM & Thẻ ngày ' + utils.formatDateVN(targetDate),
                mutate: function (st) {
                  syncSalonFinanceFromDailyEntries(st, targetDate);
                }
              });
            }

            uiState.dailyDate = targetDate;
            close();
            renderAll();
            utils.showToast(
              savedCount > 0
                ? 'Đã lưu dữ liệu thủ công ngày ' + utils.formatDateVN(targetDate) + '.'
                : 'Không có thay đổi mới.',
              savedCount > 0 ? 'success' : 'info'
            );
          }
        }
      ]
    });
  }

  function openEditSalonDayFinanceModal(dateISO) {
    if (!utils.parseISODate(dateISO)) return;
    const fin = getSalonDayFinance(dateISO);
    const validEmpIds = new Set(
      (state.employees || []).map(function (emp) { return emp.id; })
    );
    let empDayTotal = 0;
    (state.dailyEntries || []).forEach(function (e) {
      if (
        e.employeeId &&
        validEmpIds.has(e.employeeId) &&
        e.date === dateISO &&
        !e.isOffDay &&
        e.revenue !== null &&
        e.revenue !== undefined
      ) {
        empDayTotal += Math.max(0, Math.trunc(Number(e.revenue) || 0));
      }
    });

    openModal({
      title: '✏️ Sửa TM & Thẻ — Ngày ' + utils.formatDateVN(dateISO),
      bodyHTML:
        '<div class="small text-muted" style="margin-bottom:6px">Nhập trực tiếp số tiền nguyên cho Dòng 1 (Tiền mặt) và Dòng 2 (Tiền thẻ) của ngày <strong>' +
        utils.formatDateVN(dateISO) +
        '</strong>. Để trống nếu không có.</div>' +
        '<div class="form-group">' +
        '  <label class="form-label" for="salon-fin-cash">Dòng 1 — Tiền mặt (TM)</label>' +
        '  <input id="salon-fin-cash" class="input input-money" type="text" inputmode="numeric" placeholder="Để trống nếu không có" value="' +
        (fin.cash !== null ? utils.formatPLN(fin.cash) : '') +
        '" />' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label" for="salon-fin-card">Dòng 2 — Tiền thẻ (Thẻ)</label>' +
        '  <input id="salon-fin-card" class="input input-money" type="text" inputmode="numeric" placeholder="Để trống nếu không có" value="' +
        (fin.card !== null ? utils.formatPLN(fin.card) : '') +
        '" />' +
        '</div>' +
        (fin.cashCollected
          ? '<label class="small" style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-top:2px">' +
            '  <input id="salon-fin-collected" type="checkbox" checked />' +
            '  <span>Giữ đánh dấu gạch ngang <strong>Đã thu tiền mặt</strong> cho ngày này</span>' +
            '</label>'
          : '') +
        '<div class="payslip-summary-box" style="margin-top:4px">' +
        '  <div class="summary-line"><span>Dòng 3 — Tổng doanh thu nhân viên làm ngày này</span><strong class="money text-danger">' +
        (empDayTotal > 0 ? utils.formatPLN(empDayTotal, false) : 'Chưa có') +
        '</strong></div>' +
        '</div>' +
        '<div id="salon-fin-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu TM & Thẻ',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const cashEl = bodyEl.querySelector('#salon-fin-cash');
            const cardEl = bodyEl.querySelector('#salon-fin-card');
            const collEl = bodyEl.querySelector('#salon-fin-collected');
            const errEl = bodyEl.querySelector('#salon-fin-err');

            const cashRaw = cashEl ? cashEl.value.trim() : '';
            const cardRaw = cardEl ? cardEl.value.trim() : '';

            let nextCash = null;
            if (cashRaw !== '') {
              const parsed = utils.parsePLN(cashRaw, false);
              if (isNaN(parsed)) {
                if (errEl) {
                  errEl.textContent = 'Tiền mặt (TM) phải là số nguyên không âm.';
                  errEl.classList.remove('hidden');
                }
                if (cashEl) cashEl.focus();
                return;
              }
              nextCash = parsed > 0 ? parsed : null;
            }

            let nextCard = null;
            if (cardRaw !== '') {
              const parsed = utils.parsePLN(cardRaw, false);
              if (isNaN(parsed)) {
                if (errEl) {
                  errEl.textContent = 'Tiền thẻ (Thẻ) phải là số nguyên không âm.';
                  errEl.classList.remove('hidden');
                }
                if (cardEl) cardEl.focus();
                return;
              }
              nextCard = parsed > 0 ? parsed : null;
            }

            const keepCollected =
              nextCash !== null && (collEl ? Boolean(collEl.checked) : fin.cashCollected);

            storage.commitMutation(state, {
              action: fin.cash !== null || fin.card !== null ? 'EDIT' : 'ADD',
              entityType: 'salonFinance',
              entityId: 'sal_fin_' + dateISO,
              employeeId: '',
              employeeName: 'Salon',
              date: dateISO,
              oldValue: { cash: fin.cash, card: fin.card, cashCollected: fin.cashCollected },
              newValue: { cash: nextCash, card: nextCard, cashCollected: keepCollected },
              reason: 'Cập nhật TM & Thẻ ngày salon',
              description:
                'Cập nhật TM/Thẻ ngày ' +
                utils.formatDateVN(dateISO) +
                ' (TM: ' +
                (nextCash !== null ? utils.formatPLN(nextCash) : 'trống') +
                ', Thẻ: ' +
                (nextCard !== null ? utils.formatPLN(nextCard) : 'trống') +
                ')',
              mutate: function (st) {
                st.salonDailyFinance =
                  st.salonDailyFinance && typeof st.salonDailyFinance === 'object'
                    ? st.salonDailyFinance
                    : {};
                const prevRec = st.salonDailyFinance[dateISO] || {};
                const reconciledKeepCollected = reconcileCashCollectionOnCashChange(st, dateISO, prevRec, nextCash);
                if (nextCash === null && nextCard === null) {
                  delete st.salonDailyFinance[dateISO];
                } else {
                  const finalKeep = Boolean(keepCollected && reconciledKeepCollected);
                  st.salonDailyFinance[dateISO] = {
                    cash: nextCash,
                    card: nextCard,
                    cashCollected: finalKeep,
                    cashCollectionId: finalKeep ? prevRec.cashCollectionId || null : null
                  };
                }
              }
            });

            close();
            utils.showToast('Đã lưu TM & Thẻ cho ngày ' + utils.formatDateVN(dateISO) + '.', 'success');
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
        const cashEl = bodyEl.querySelector('#salon-fin-cash');
        if (cashEl) {
          setTimeout(function () { cashEl.focus(); }, 40);
        }
      }
    });
  }

  function handleToggleCashCollectMode() {
    if (uiState.salonCashCollectMode) {
      uiState.salonCashCollectMode = false;
      uiState.salonCashCollectSelectedDates = [];
    } else {
      uiState.salonCashCollectMode = true;
      uiState.salonCashCollectSelectedDates = [];
    }
    renderDaily();
  }

  function handleCancelCashCollection() {
    uiState.salonCashCollectMode = false;
    uiState.salonCashCollectSelectedDates = [];
    renderDaily();
  }

  function handleToggleCashCollectDate(dateISO) {
    if (!utils.parseISODate(dateISO)) return;
    const fin = getSalonDayFinance(dateISO);
    if (fin.cash === null) {
      utils.showToast('Ngày ' + utils.formatDateVN(dateISO) + ' chưa có tiền mặt (TM) để thu.', 'warning');
      return;
    }
    if (fin.cashCollected) {
      utils.showToast('Ngày ' + utils.formatDateVN(dateISO) + ' đã thu tiền mặt rồi.', 'info');
      return;
    }
    const list = Array.isArray(uiState.salonCashCollectSelectedDates)
      ? uiState.salonCashCollectSelectedDates.slice()
      : [];
    const idx = list.indexOf(dateISO);
    if (idx === -1) list.push(dateISO);
    else list.splice(idx, 1);
    list.sort();
    uiState.salonCashCollectSelectedDates = list;
    renderDaily();
  }

  function handleConfirmCashCollection() {
    const dt = utils.parseISODate(uiState.dailyDate) || new Date();
    const ymPrefix =
      dt.getFullYear() + '-' + (dt.getMonth() + 1 < 10 ? '0' + (dt.getMonth() + 1) : String(dt.getMonth() + 1));

    const validDates = (uiState.salonCashCollectSelectedDates || [])
      .filter(function (iso) {
        if (!iso || !iso.startsWith(ymPrefix)) return false;
        const fin = getSalonDayFinance(iso);
        return fin.cash !== null && !fin.cashCollected;
      })
      .sort();

    if (!validDates.length) {
      utils.showToast('Vui lòng chọn ít nhất 1 ngày có tiền mặt (TM) chưa thu.', 'warning');
      return;
    }

    let totalAmount = 0;
    validDates.forEach(function (iso) {
      const fin = getSalonDayFinance(iso);
      if (fin.cash !== null) totalAmount += Math.max(0, Math.trunc(Number(fin.cash) || 0));
    });

    const recId = utils.genId('cc');
    const collectedDate = utils.todayISO();
    const record = {
      id: recId,
      monthKey: ymPrefix,
      collectedDate: collectedDate,
      collectedAt: new Date().toISOString(),
      dates: validDates,
      totalAmount: totalAmount
    };
    const labelText = formatCashCollectionEntryText(record, ymPrefix);

    storage.commitMutation(state, {
      action: 'ADD',
      entityType: 'salonCashCollection',
      entityId: recId,
      employeeId: '',
      employeeName: 'Salon',
      date: collectedDate,
      oldValue: null,
      newValue: record,
      reason: 'Thu tiền mặt salon',
      description: 'Thu tiền mặt: ' + labelText,
      mutate: function (st) {
        st.salonDailyFinance =
          st.salonDailyFinance && typeof st.salonDailyFinance === 'object'
            ? st.salonDailyFinance
            : {};
        validDates.forEach(function (iso) {
          const prev = st.salonDailyFinance[iso] || {};
          st.salonDailyFinance[iso] = Object.assign({}, prev, {
            cashCollected: true,
            cashCollectionId: recId
          });
        });
        st.salonCashCollections =
          st.salonCashCollections && typeof st.salonCashCollections === 'object'
            ? st.salonCashCollections
            : {};
        if (!Array.isArray(st.salonCashCollections[ymPrefix])) {
          st.salonCashCollections[ymPrefix] = [];
        }
        st.salonCashCollections[ymPrefix].push(record);
      }
    });

    uiState.salonCashCollectMode = false;
    uiState.salonCashCollectSelectedDates = [];
    utils.showToast('Đã thu tiền mặt: ' + labelText, 'success', 4500);
    renderAll();
  }

  async function deleteCashCollectionRecord(ym, recId, reopenModalAfter) {
    const records =
      state.salonCashCollections && Array.isArray(state.salonCashCollections[ym])
        ? state.salonCashCollections[ym]
        : [];
    const targetRec = records.find(function (r) { return r.id === recId; });
    if (!targetRec) return;

    const conf = await askConfirm({
      title: 'Xóa lần thu tiền mặt',
      message:
        'Xóa lịch sử "' +
        formatCashCollectionEntryText(targetRec, ym) +
        '" và bỏ gạch ngang dòng TM của các ngày tương ứng?',
      confirmLabel: '🗑️ Xóa lần thu',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) {
      if (reopenModalAfter) openCashCollectionHistoryModal(ym);
      return;
    }

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: 'salonCashCollection',
      entityId: targetRec.id,
      employeeId: '',
      employeeName: 'Salon',
      date: targetRec.collectedDate || '',
      oldValue: targetRec,
      newValue: null,
      reason: 'Xóa lịch sử thu tiền mặt',
      description: 'Xóa lần thu tiền mặt: ' + formatCashCollectionEntryText(targetRec, ym),
      mutate: function (st) {
        if (st.salonCashCollections && Array.isArray(st.salonCashCollections[ym])) {
          st.salonCashCollections[ym] = st.salonCashCollections[ym].filter(function (r) {
            return r.id !== targetRec.id;
          });
          if (!st.salonCashCollections[ym].length) {
            delete st.salonCashCollections[ym];
          }
        }
        if (st.salonDailyFinance && typeof st.salonDailyFinance === 'object') {
          (targetRec.dates || []).forEach(function (iso) {
            if (st.salonDailyFinance[iso]) {
              st.salonDailyFinance[iso].cashCollected = false;
              st.salonDailyFinance[iso].cashCollectionId = null;
            }
          });
        }
      }
    });
    utils.showToast('Đã xóa lần thu tiền mặt và bỏ gạch ngang TM.', 'info');
    renderAll();
    if (reopenModalAfter) openCashCollectionHistoryModal(ym);
  }

  function openCashCollectionHistoryModal(monthKey) {
    const ym =
      typeof monthKey === 'string' && /^\d{4}-\d{2}$/.test(monthKey)
        ? monthKey
        : (uiState.dailyDate || utils.todayISO()).slice(0, 7);
    const parts = ym.split('-');
    const monthLabel = parseInt(parts[1], 10) + '/' + parts[0];

    const records =
      state.salonCashCollections && Array.isArray(state.salonCashCollections[ym])
        ? state.salonCashCollections[ym]
        : [];
    const monthTotal = records.reduce(function (sum, rec) {
      return sum + Math.max(0, Math.trunc(Number(rec && rec.totalAmount) || 0));
    }, 0);

    const listHTML = records.length
      ? '<div class="cash-history-list">' +
        records
          .map(function (rec, idx) {
            const entryText = formatCashCollectionEntryText(rec, ym);
            return (
              '<div class="cash-history-item">' +
              '  <div class="cash-history-main">' +
              '    <span class="cash-history-idx">' +
              (idx + 1) +
              '.</span>' +
              '    <span class="cash-history-text">' +
              utils.escapeHTML(entryText) +
              '</span>' +
              '  </div>' +
              '  <button type="button" class="btn btn-xs btn-outline cash-history-del-btn" data-del-cc-id="' +
              utils.escapeHTML(rec.id) +
              '" title="Xóa lần thu này & bỏ gạch ngang TM">✕</button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty-state" style="padding:18px 12px">Chưa có lần thu tiền mặt nào trong tháng ' +
        utils.escapeHTML(monthLabel) +
        '.</div>';

    openModal({
      title: '💵 Lịch sử thu tiền mặt — Tháng ' + monthLabel,
      bodyHTML:
        '<div class="small text-muted" style="margin-bottom:6px">Chỉ hiển thị các lần thu tiền mặt trong <strong>tháng ' +
        utils.escapeHTML(monthLabel) +
        '</strong>.</div>' +
        listHTML +
        '<div class="payslip-summary-box" style="margin-top:8px">' +
        '  <div class="summary-line"><span>Số lần thu trong tháng ' +
        utils.escapeHTML(monthLabel) +
        '</span><strong>' +
        records.length +
        ' lần</strong></div>' +
        '  <div class="summary-line"><span>Tổng tiền mặt đã thu tháng ' +
        utils.escapeHTML(monthLabel) +
        '</span><strong class="money text-primary" style="font-size:15px">' +
        utils.formatPLN(monthTotal, true) +
        '</strong></div>' +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-primary' }],
      onMount: function (bodyEl, close) {
        bodyEl.addEventListener('click', async function (ev) {
          const delBtn = ev.target.closest('[data-del-cc-id]');
          if (!delBtn) return;
          const recId = delBtn.getAttribute('data-del-cc-id');
          close();
          await deleteCashCollectionRecord(ym, recId, true);
        });
      }
    });
  }

  function handleToggleTipPayMode(empId) {
    if (!empId) return;
    if (uiState.empTipPayModeEmpId === empId) {
      uiState.empTipPayModeEmpId = '';
      uiState.empTipPaySelectedDates = [];
    } else {
      uiState.empTipPayModeEmpId = empId;
      uiState.empTipPaySelectedDates = [];
    }
    renderDaily();
  }

  function handleCancelTipPay() {
    uiState.empTipPayModeEmpId = '';
    uiState.empTipPaySelectedDates = [];
    renderDaily();
  }

  function handleToggleTipPayDate(empId, dateISO) {
    if (!empId || !utils.parseISODate(dateISO)) return;
    const ymPrefix = dateISO.slice(0, 7);
    const entry = (state.dailyEntries || []).find(function (e) {
      return e.employeeId === empId && e.date === dateISO;
    });
    const tipVal = entry && entry.tip > 0 ? Math.trunc(Number(entry.tip) || 0) : 0;
    if (tipVal <= 0) {
      utils.showToast('Ngày ' + utils.formatDateVN(dateISO) + ' chưa có tiền Tip để trả.', 'warning');
      return;
    }
    const paidSet = getPaidTipDatesSet(empId, ymPrefix);
    if (paidSet.has(dateISO)) {
      utils.showToast('Ngày ' + utils.formatDateVN(dateISO) + ' đã trả tiền Tip rồi.', 'info');
      return;
    }
    const list = Array.isArray(uiState.empTipPaySelectedDates)
      ? uiState.empTipPaySelectedDates.slice()
      : [];
    const idx = list.indexOf(dateISO);
    if (idx === -1) list.push(dateISO);
    else list.splice(idx, 1);
    list.sort();
    uiState.empTipPaySelectedDates = list;
    renderDaily();
  }

  function handleConfirmTipPay(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const dt = utils.parseISODate(uiState.dailyDate) || new Date();
    const ymPrefix =
      dt.getFullYear() + '-' + (dt.getMonth() + 1 < 10 ? '0' + (dt.getMonth() + 1) : String(dt.getMonth() + 1));
    const paidSet = getPaidTipDatesSet(empId, ymPrefix);

    const entryByDate = {};
    (state.dailyEntries || []).forEach(function (e) {
      if (e.employeeId === empId && e.date && e.date.startsWith(ymPrefix)) {
        entryByDate[e.date] = e;
      }
    });

    const validDates = (uiState.empTipPaySelectedDates || [])
      .filter(function (iso) {
        if (!iso || !iso.startsWith(ymPrefix)) return false;
        const en = entryByDate[iso];
        const tipVal = en && en.tip > 0 ? Math.trunc(Number(en.tip) || 0) : 0;
        return tipVal > 0 && !paidSet.has(iso);
      })
      .sort();

    if (!validDates.length) {
      utils.showToast('Vui lòng chọn ít nhất 1 ngày có tiền Tip chưa trả.', 'warning');
      return;
    }

    let totalAmount = 0;
    validDates.forEach(function (iso) {
      const en = entryByDate[iso];
      if (en && en.tip > 0) totalAmount += Math.trunc(Number(en.tip) || 0);
    });

    const recId = utils.genId('tp');
    const paidDate = utils.todayISO();
    const record = {
      id: recId,
      employeeId: empId,
      employeeName: emp.name,
      monthKey: ymPrefix,
      paidDate: paidDate,
      paidAt: new Date().toISOString(),
      dates: validDates,
      totalAmount: totalAmount
    };
    const labelText = formatTipPaymentEntryText(record, ymPrefix);

    storage.commitMutation(state, {
      action: 'ADD',
      entityType: 'empTipPayment',
      entityId: recId,
      employeeId: empId,
      employeeName: emp.name,
      date: paidDate,
      oldValue: null,
      newValue: record,
      reason: 'Trả tiền Tip nhân viên',
      description: 'Trả tiền Tip (' + emp.name + '): ' + labelText,
      mutate: function (st) {
        st.empTipPayments =
          st.empTipPayments && typeof st.empTipPayments === 'object'
            ? st.empTipPayments
            : {};
        if (!Array.isArray(st.empTipPayments[ymPrefix])) {
          st.empTipPayments[ymPrefix] = [];
        }
        st.empTipPayments[ymPrefix].push(record);
      }
    });

    uiState.empTipPayModeEmpId = '';
    uiState.empTipPaySelectedDates = [];
    utils.showToast('Đã trả tiền Tip (' + emp.name + '): ' + labelText, 'success', 4500);
    renderAll();
  }

  async function deleteTipPaymentRecord(ym, recId, empId, reopenModalAfter) {
    const records =
      state.empTipPayments && Array.isArray(state.empTipPayments[ym])
        ? state.empTipPayments[ym]
        : [];
    const targetRec = records.find(function (r) { return r.id === recId; });
    if (!targetRec) return;

    const emp = getEmployee(empId || targetRec.employeeId);
    const empName = emp ? emp.name : targetRec.employeeName || 'Nhân viên';

    const conf = await askConfirm({
      title: 'Xóa lần trả tiền Tip',
      message:
        'Xóa lịch sử "' +
        formatTipPaymentEntryText(targetRec, ym) +
        '" (' +
        utils.escapeHTML(empName) +
        ') và bỏ gạch ngang dòng tiền Tip của các ngày tương ứng?',
      confirmLabel: '🗑️ Xóa lần trả',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) {
      if (reopenModalAfter) openTipPaymentHistoryModal(empId || targetRec.employeeId, ym);
      return;
    }

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: 'empTipPayment',
      entityId: targetRec.id,
      employeeId: targetRec.employeeId || '',
      employeeName: empName,
      date: targetRec.paidDate || '',
      oldValue: targetRec,
      newValue: null,
      reason: 'Xóa lịch sử trả tiền Tip',
      description: 'Xóa lần trả tiền Tip (' + empName + '): ' + formatTipPaymentEntryText(targetRec, ym),
      mutate: function (st) {
        if (st.empTipPayments && Array.isArray(st.empTipPayments[ym])) {
          st.empTipPayments[ym] = st.empTipPayments[ym].filter(function (r) {
            return r.id !== targetRec.id;
          });
          if (!st.empTipPayments[ym].length) {
            delete st.empTipPayments[ym];
          }
        }
      }
    });
    utils.showToast('Đã xóa lần trả tiền Tip và bỏ gạch ngang dòng tiền Tip.', 'info');
    renderAll();
    if (reopenModalAfter) openTipPaymentHistoryModal(empId || targetRec.employeeId, ym);
  }

  function openTipPaymentHistoryModal(empId, monthKey) {
    const emp = getEmployee(empId);
    const empName = emp ? emp.name : 'Nhân viên';
    const ym =
      typeof monthKey === 'string' && /^\d{4}-\d{2}$/.test(monthKey)
        ? monthKey
        : (uiState.dailyDate || utils.todayISO()).slice(0, 7);
    const parts = ym.split('-');
    const monthLabel = parseInt(parts[1], 10) + '/' + parts[0];

    const records = (
      state.empTipPayments && Array.isArray(state.empTipPayments[ym])
        ? state.empTipPayments[ym]
        : []
    ).filter(function (r) {
      return r && r.employeeId === empId;
    });

    const monthTotal = records.reduce(function (sum, rec) {
      return sum + Math.max(0, Math.trunc(Number(rec && rec.totalAmount) || 0));
    }, 0);

    const listHTML = records.length
      ? '<div class="cash-history-list">' +
        records
          .map(function (rec, idx) {
            const entryText = formatTipPaymentEntryText(rec, ym);
            return (
              '<div class="cash-history-item">' +
              '  <div class="cash-history-main">' +
              '    <span class="cash-history-idx">' +
              (idx + 1) +
              '.</span>' +
              '    <span class="cash-history-text">' +
              utils.escapeHTML(entryText) +
              '</span>' +
              '  </div>' +
              '  <button type="button" class="btn btn-xs btn-outline cash-history-del-btn" data-del-tp-id="' +
              utils.escapeHTML(rec.id) +
              '" title="Xóa lần trả này & bỏ gạch ngang tiền Tip">✕</button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty-state" style="padding:18px 12px">Chưa có lần trả tiền Tip nào cho ' +
        utils.escapeHTML(empName) +
        ' trong tháng ' +
        utils.escapeHTML(monthLabel) +
        '.</div>';

    openModal({
      title: '🪙 Lịch sử trả tiền Tip — ' + utils.escapeHTML(empName) + ' (T' + monthLabel + ')',
      bodyHTML:
        '<div class="small text-muted" style="margin-bottom:6px">Chỉ hiển thị các lần trả tiền Tip của <strong>' +
        utils.escapeHTML(empName) +
        '</strong> trong <strong>tháng ' +
        utils.escapeHTML(monthLabel) +
        '</strong>.</div>' +
        listHTML +
        '<div class="payslip-summary-box" style="margin-top:8px">' +
        '  <div class="summary-line"><span>Số lần trả tiền Tip trong tháng ' +
        utils.escapeHTML(monthLabel) +
        '</span><strong>' +
        records.length +
        ' lần</strong></div>' +
        '  <div class="summary-line"><span>Tổng tiền Tip đã trả tháng ' +
        utils.escapeHTML(monthLabel) +
        '</span><strong class="money text-primary" style="font-size:15px">' +
        utils.formatPLN(monthTotal, true) +
        '</strong></div>' +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-primary' }],
      onMount: function (bodyEl, close) {
        bodyEl.addEventListener('click', async function (ev) {
          const delBtn = ev.target.closest('[data-del-tp-id]');
          if (!delBtn) return;
          const recId = delBtn.getAttribute('data-del-tp-id');
          close();
          await deleteTipPaymentRecord(ym, recId, empId, true);
        });
      }
    });
  }

  function openEmpAdvanceHistoryModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const periodStart = emp.periodStart || '';
    const periodEnd = emp.periodEnd || '';
    const periodRange = utils.formatDateVN(periodStart) + ' – ' + utils.formatDateVN(periodEnd);

    const byDate = {};
    (state.advances || []).forEach(function (a) {
      if (
        a.employeeId === emp.id &&
        a.date &&
        (!periodStart || a.date >= periodStart) &&
        (!periodEnd || a.date <= periodEnd)
      ) {
        const amt = Math.trunc(Number(a.amount) || 0);
        if (!byDate[a.date]) byDate[a.date] = { date: a.date, amount: 0, notes: [] };
        byDate[a.date].amount += amt;
        if (a.note) byDate[a.date].notes.push(a.note);
      }
    });

    const rows = Object.keys(byDate)
      .sort()
      .map(function (d) { return byDate[d]; });

    const totalAdvance = rows.reduce(function (s, r) { return s + r.amount; }, 0);

    const listHTML = rows.length
      ? '<div class="cash-history-list">' +
        rows
          .map(function (r, idx) {
            const noteStr = r.notes.length ? ' · ' + r.notes.join(', ') : '';
            return (
              '<div class="cash-history-item">' +
              '  <div class="cash-history-main">' +
              '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
              '    <span class="cash-history-text">' +
              utils.escapeHTML(utils.formatDateVN(r.date) + noteStr) +
              '</span>' +
              '  </div>' +
              '  <strong class="money text-warning">' + utils.formatPLN(r.amount, true) + '</strong>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty-state" style="padding:18px 12px">Chưa có khoản tạm ứng nào trong kỳ lương này.</div>';

    openModal({
      title: '💸 Lịch sử ứng tiền — ' + utils.escapeHTML(emp.name),
      bodyHTML:
        '<div class="small text-muted" style="margin-bottom:6px">Kỳ lương: <strong>' +
        utils.escapeHTML(periodRange) +
        '</strong></div>' +
        listHTML +
        '<div class="payslip-summary-box" style="margin-top:8px">' +
        '  <div class="summary-line"><span>Số ngày đã ứng</span><strong>' +
        rows.length +
        ' ngày</strong></div>' +
        '  <div class="summary-line"><span>Tổng cộng tạm ứng</span><strong class="money text-warning" style="font-size:15px">' +
        utils.formatPLN(totalAdvance, true) +
        '</strong></div>' +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-primary' }]
    });
  }

  function openEmpTipDetailModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const periodRange = utils.formatDateVN(emp.periodStart) + ' – ' + utils.formatDateVN(emp.periodEnd);
    const stats = getEmployeePeriodTipStats(emp);

    const listHTML = stats.dayRows.length
      ? '<div class="cash-history-list">' +
        stats.dayRows
          .map(function (r, idx) {
            return (
              '<div class="cash-history-item">' +
              '  <div class="cash-history-main">' +
              '    <span class="cash-history-idx">' + (idx + 1) + '.</span>' +
              '    <span class="cash-history-text">' +
              utils.escapeHTML(utils.formatDateVN(r.date)) +
              '</span>' +
              (r.isPaid
                ? '<span class="badge badge-paid" style="font-size:10px;padding:1px 5px">Đã trả</span>'
                : '<span class="badge badge-neutral" style="font-size:10px;padding:1px 5px">Chưa trả</span>') +
              '  </div>' +
              '  <strong class="money' +
              (r.isPaid ? ' emp-tip-paid-amt' : ' text-success') +
              '">' +
              utils.formatPLN(r.amount, true) +
              '</strong>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="empty-state" style="padding:18px 12px">Chưa có tiền tip nào trong kỳ lương này.</div>';

    openModal({
      title: '🪙 Lịch sử tiền tip — ' + utils.escapeHTML(emp.name),
      bodyHTML:
        '<div class="small text-muted" style="margin-bottom:6px">Kỳ lương: <strong>' +
        utils.escapeHTML(periodRange) +
        '</strong></div>' +
        listHTML +
        '<div class="payslip-summary-box" style="margin-top:8px">' +
        '  <div class="summary-line"><span>Tổng tiền tip</span><strong class="money">' +
        utils.formatPLN(stats.total, true) +
        '</strong></div>' +
        '  <div class="summary-line"><span>Đã trả</span><strong class="money emp-tip-paid-amt">' +
        utils.formatPLN(stats.paid, true) +
        '</strong></div>' +
        '  <div class="summary-line"><span>Còn chưa trả</span><strong class="money text-success" style="font-size:15px">' +
        utils.formatPLN(stats.unpaid, true) +
        '</strong></div>' +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-primary' }]
    });
  }

  async function handleRateEmployeeDayModal(empId) {
    if (!calc.isReviewFeatureEnabled(state)) {
      utils.showToast('Chức năng đánh giá sao đang tắt trong tab Cài đặt.', 'info');
      return;
    }
    const dateISO = uiState.dailyDate;
    const emp = getEmployee(empId);
    if (!emp) return;

    const unlocked = await ensureDateUnlocked(empId, dateISO);
    if (!unlocked) return;

    const existing = (state.ratings || []).find(function (r) {
      return r.employeeId === empId && r.date === dateISO;
    });
    let selectedStars = existing ? Math.trunc(Number(existing.stars) || 0) : 0;
    const mode1 = calc.getReviewMode1Settings(state);
    const mode2 = calc.getReviewMode2Settings(state);
    const configuredBonus = mode2.enabled ? mode2.bonusAmount : 0;
    const starRules = calc.getReviewStarRules(state);

    const starDefs = [1, 2, 3, 4, 5].map(function (n) {
      const rule = starRules[String(n)] || { type: 'none', amount: 0 };
      const inMode2BadRange = mode2.enabled && n >= mode2.excludeMin && n <= mode2.excludeMax;
      let tag = '0';
      let tier = '';
      if (rule.type === 'penalty') {
        tier = 'is-bad-tier';
        tag = rule.amount > 0 ? 'Phạt -' + utils.formatPLN(rule.amount) : configuredBonus > 0 && inMode2BadRange ? 'Mất thưởng CĐ2' : '0';
      } else if (rule.type === 'bonus') {
        if (rule.amount > 0) {
          tier = 'is-good-tier';
          tag = 'Thưởng +' + utils.formatPLN(rule.amount);
        } else if (configuredBonus > 0 && inMode2BadRange) {
          tier = 'is-bad-tier';
          tag = 'Mất thưởng CĐ2';
        } else if (configuredBonus > 0 && !inMode2BadRange) {
          tier = 'is-good-tier';
          tag = 'Giữ thưởng CĐ2';
        }
      } else if (configuredBonus > 0 && inMode2BadRange) {
        tier = 'is-bad-tier';
        tag = 'Mất thưởng CĐ2';
      }
      return { n: n, tag: tag, tier: tier, rule: rule };
    });

    const ruleSummaryParts = [];
    if (mode2.enabled && configuredBonus > 0) {
      ruleSummaryParts.push('CĐ2 (không dính ' + mode2.excludeMin + '–' + mode2.excludeMax + '★): +' + utils.formatPLN(configuredBonus, true));
    }
    if (mode1.penaltyMode === 'once') ruleSummaryParts.push('Tiêu cực: tính 1 lần/tháng');
    if (mode1.bonusMode === 'once') ruleSummaryParts.push('Tích cực: tính 1 lần/tháng');
    starDefs.forEach(function (sd) {
      if (sd.rule.type === 'penalty' && sd.rule.amount > 0) {
        ruleSummaryParts.push(sd.n + '★: phạt -' + utils.formatPLN(sd.rule.amount, true));
      } else if (sd.rule.type === 'bonus' && sd.rule.amount > 0) {
        ruleSummaryParts.push(sd.n + '★: thưởng +' + utils.formatPLN(sd.rule.amount, true));
      }
    });
    const ruleSummaryText = ruleSummaryParts.length
      ? ruleSummaryParts.join(' · ')
      : 'Chưa đặt mức thưởng/phạt theo sao (chỉnh trong tab Cài đặt).';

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
        const pickedRule = starRules[String(selectedStars)] || { type: 'none', amount: 0 };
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
        const effectText =
          pickedRule.type === 'penalty'
            ? pickedRule.amount > 0
              ? ' — Phạt -' + utils.formatPLN(pickedRule.amount, true) + (configuredBonus > 0 ? ' & mất thưởng cuối kỳ.' : '.')
              : configuredBonus > 0
              ? ' — Không được thưởng đánh giá cuối kỳ.'
              : '.'
            : pickedRule.type === 'bonus' && pickedRule.amount > 0
            ? ' — Thưởng +' + utils.formatPLN(pickedRule.amount, true) + '.'
            : ' — Đã ghi nhận.';
        utils.showToast(
          'Đã lưu đánh giá ' +
            selectedStars +
            '★ cho ' +
            emp.name +
            ' (' +
            utils.formatDateVN(dateISO) +
            ')' +
            effectText,
          pickedRule.type === 'penalty' ? 'warning' : 'success'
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
              utils.escapeHTML(sd.tag) +
              '</span>' +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="banner banner-info" style="border-radius:8px;padding:8px 10px;font-size:12px">' +
        '  <span><strong>Quy tắc đang áp dụng:</strong> ' + utils.escapeHTML(ruleSummaryText) + '</span>' +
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

  function handleToggleReviewFeature(enabled) {
    const nextEnabled = Boolean(enabled);
    const oldEnabled = calc.isReviewFeatureEnabled(state);
    if (nextEnabled === oldEnabled) return;
    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'reviewBonusEnabled',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: { reviewBonusEnabled: oldEnabled },
      newValue: { reviewBonusEnabled: nextEnabled },
      reason: nextEnabled
        ? 'Bật chức năng Thưởng đánh giá tốt cuối tháng'
        : 'Tắt chức năng Thưởng đánh giá tốt cuối tháng',
      description: nextEnabled
        ? 'Bật Thưởng đánh giá tốt cuối tháng'
        : 'Tắt Thưởng đánh giá tốt cuối tháng (không tính thưởng/phạt đánh giá sao)',
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewBonusEnabled = nextEnabled;
      }
    });
    uiState.reviewBonusEditMode = nextEnabled;
    utils.showToast(
      nextEnabled
        ? 'Đã BẬT chức năng Thưởng đánh giá tốt cuối tháng.'
        : 'Đã TẮT chức năng Thưởng đánh giá tốt cuối tháng (ẩn ở Ghi sổ và không cộng/trừ thưởng phạt sao).',
      nextEnabled ? 'success' : 'info',
      3800
    );
    renderAll();
  }

  function handleToggleReviewMode1(enabled) {
    const nextEnabled = Boolean(enabled);
    const oldMode1 = calc.getReviewMode1Settings(state);
    const oldMode2 = calc.getReviewMode2Settings(state);
    if (nextEnabled === oldMode1.enabled && (!nextEnabled || !oldMode2.enabled)) return;

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'reviewMode1Enabled',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: { reviewMode1Enabled: oldMode1.enabled, reviewMode2Enabled: oldMode2.enabled },
      newValue: {
        reviewMode1Enabled: nextEnabled,
        reviewMode2Enabled: nextEnabled ? false : oldMode2.enabled
      },
      reason: nextEnabled
        ? 'Bật Chế độ 1 (tự động tắt Chế độ 2)'
        : 'Tắt Chế độ 1 đánh giá sao',
      description: nextEnabled ? 'Bật Chế độ 1 đánh giá sao' : 'Tắt Chế độ 1 đánh giá sao',
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewMode1Enabled = nextEnabled;
        if (nextEnabled) st.settings.reviewMode2Enabled = false;
      }
    });
    utils.showToast(
      nextEnabled
        ? 'Đã BẬT Chế độ 1 (Chế độ 2 đã tự động tắt).'
        : 'Đã TẮT Chế độ 1.',
      nextEnabled ? 'success' : 'info',
      3000
    );
    renderAll();
  }

  function handleSelectReviewMode1Option(optKey) {
    const oldMode1 = calc.getReviewMode1Settings(state);
    const oldMode2 = calc.getReviewMode2Settings(state);
    let nextPenaltyMode = oldMode1.penaltyMode;
    let nextBonusMode = oldMode1.bonusMode;
    let label = '';
    if (optKey === 'penalty-once') {
      nextPenaltyMode = 'once';
      label = 'Chỉ tính 1 lần đánh giá tiêu cực trong tháng';
    } else if (optKey === 'penalty-all') {
      nextPenaltyMode = 'all';
      label = 'Tính đánh giá tiêu cực đầy đủ các lần';
    } else if (optKey === 'bonus-once') {
      nextBonusMode = 'once';
      label = 'Chỉ tính 1 lần đánh giá tích cực trong tháng';
    } else if (optKey === 'bonus-all') {
      nextBonusMode = 'all';
      label = 'Tính đánh giá tích cực đầy đủ các lần';
    } else {
      return;
    }

    if (
      oldMode1.enabled &&
      !oldMode2.enabled &&
      nextPenaltyMode === oldMode1.penaltyMode &&
      nextBonusMode === oldMode1.bonusMode
    ) {
      return;
    }

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'reviewMode1',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: oldMode1,
      newValue: { enabled: true, penaltyMode: nextPenaltyMode, bonusMode: nextBonusMode },
      reason: 'Cập nhật Chế độ 1 đánh giá sao: ' + label,
      description: 'Chế độ 1 đánh giá sao: ' + label,
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewMode1Enabled = true;
        st.settings.reviewMode2Enabled = false;
        st.settings.reviewPenaltyCountMode = nextPenaltyMode;
        st.settings.reviewBonusCountMode = nextBonusMode;
      }
    });
    utils.showToast('Đã áp dụng & lưu: ' + label, 'success', 2600);
    renderAll();
  }

  function handleToggleReviewMode2(enabled) {
    const nextEnabled = Boolean(enabled);
    const oldMode1 = calc.getReviewMode1Settings(state);
    const oldMode2 = calc.getReviewMode2Settings(state);
    if (nextEnabled === oldMode2.enabled && (!nextEnabled || !oldMode1.enabled)) return;

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'reviewMode2Enabled',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: { reviewMode2Enabled: oldMode2.enabled, reviewMode1Enabled: oldMode1.enabled },
      newValue: {
        reviewMode2Enabled: nextEnabled,
        reviewMode1Enabled: nextEnabled ? false : oldMode1.enabled
      },
      reason: nextEnabled
        ? 'Bật Chế độ 2 (tự động tắt Chế độ 1)'
        : 'Tắt Chế độ 2 (Thưởng cuối tháng khi không rơi vào dải sao xấu)',
      description: nextEnabled ? 'Bật Chế độ 2 đánh giá sao' : 'Tắt Chế độ 2 đánh giá sao',
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewMode2Enabled = nextEnabled;
        if (nextEnabled) st.settings.reviewMode1Enabled = false;
      }
    });
    utils.showToast(
      nextEnabled
        ? 'Đã BẬT Chế độ 2 (Chế độ 1 đã tự động tắt).'
        : 'Đã TẮT Chế độ 2 — Không cộng thưởng cuối tháng theo dải sao xấu.',
      nextEnabled ? 'success' : 'info',
      3000
    );
    renderAll();
  }

  function handleChangeReviewMode2Range() {
    const minEl = document.getElementById('settings-review-mode2-min');
    const maxEl = document.getElementById('settings-review-mode2-max');
    if (!minEl || !maxEl) return;

    let minVal = Math.trunc(Number(minEl.value));
    let maxVal = Math.trunc(Number(maxEl.value));
    if (!Number.isFinite(minVal) || minVal < 1 || minVal > 5) minVal = 1;
    if (!Number.isFinite(maxVal) || maxVal < 1 || maxVal > 5) maxVal = 3;
    if (minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
    }

    const oldMode2 = calc.getReviewMode2Settings(state);
    if (minVal === oldMode2.excludeMin && maxVal === oldMode2.excludeMax) return;

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'reviewMode2Range',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: { excludeMin: oldMode2.excludeMin, excludeMax: oldMode2.excludeMax },
      newValue: { excludeMin: minVal, excludeMax: maxVal },
      reason: 'Cập nhật dải sao xấu Chế độ 2: ' + minVal + '★ – ' + maxVal + '★',
      description: 'Dải sao xấu Chế độ 2: ' + minVal + '★ – ' + maxVal + '★',
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewMode2ExcludeMin = minVal;
        st.settings.reviewMode2ExcludeMax = maxVal;
      }
    });
    utils.showToast('Đã lưu dải sao xấu Chế độ 2: ' + minVal + '★ – ' + maxVal + '★', 'success', 2600);
    renderAll();
  }

  function handleSaveGoodReviewBonus() {
    const inp = document.getElementById('settings-review-bonus');
    if (!inp) return;
    const raw = inp.value.trim();
    const val = raw === '' ? 0 : utils.parsePLN(raw, false);
    if (isNaN(val) || val < 0) {
      utils.showToast('Mức thưởng đánh giá phải là số nguyên không âm.', 'warning');
      inp.focus();
      return;
    }

    const nextStarRules = {};
    const starKeys = ['1', '2', '3', '4', '5'];
    for (let i = 0; i < starKeys.length; i++) {
      const k = starKeys[i];
      const typeEl = document.querySelector('[data-star-rule-type="' + k + '"]');
      const amtEl = document.querySelector('[data-star-rule-amount="' + k + '"]');
      const mode =
        typeEl && (typeEl.value === 'penalty' || typeEl.value === 'bonus' || typeEl.value === 'none')
          ? typeEl.value
          : 'none';
      const rawAmt = amtEl ? amtEl.value.trim() : '';
      const amtVal = mode === 'none' || rawAmt === '' ? 0 : utils.parsePLN(rawAmt, false);
      if (mode !== 'none' && (isNaN(amtVal) || amtVal < 0)) {
        utils.showToast('Mức tiền cho ' + k + ' sao phải là số nguyên không âm.', 'warning');
        if (amtEl) amtEl.focus();
        return;
      }
      nextStarRules[k] = { type: mode, amount: mode === 'none' ? 0 : amtVal };
    }

    const toggleEl = document.getElementById('settings-review-enabled');
    const nextEnabled = toggleEl ? Boolean(toggleEl.checked) : calc.isReviewFeatureEnabled(state);
    const mode2ToggleEl = document.getElementById('settings-review-mode2-enabled');
    const mode2MinEl = document.getElementById('settings-review-mode2-min');
    const mode2MaxEl = document.getElementById('settings-review-mode2-max');
    const oldMode2 = calc.getReviewMode2Settings(state);
    const nextMode2Enabled = mode2ToggleEl ? Boolean(mode2ToggleEl.checked) : oldMode2.enabled;
    let nextMin = mode2MinEl ? Math.trunc(Number(mode2MinEl.value)) : oldMode2.excludeMin;
    let nextMax = mode2MaxEl ? Math.trunc(Number(mode2MaxEl.value)) : oldMode2.excludeMax;
    if (!Number.isFinite(nextMin) || nextMin < 1 || nextMin > 5) nextMin = 1;
    if (!Number.isFinite(nextMax) || nextMax < 1 || nextMax > 5) nextMax = 3;
    if (nextMin > nextMax) {
      const tmp = nextMin;
      nextMin = nextMax;
      nextMax = tmp;
    }

    const oldVal = calc.getGoodReviewBonusSetting(state);
    const oldRules = calc.getReviewStarRules(state);
    const oldEnabled = calc.isReviewFeatureEnabled(state);

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'settings',
      entityId: 'goodReviewBonus',
      employeeId: '',
      employeeName: 'Cài đặt hệ thống',
      date: '',
      oldValue: {
        reviewBonusEnabled: oldEnabled,
        reviewMode2Enabled: oldMode2.enabled,
        goodReviewBonus: oldVal,
        reviewMode2ExcludeMin: oldMode2.excludeMin,
        reviewMode2ExcludeMax: oldMode2.excludeMax,
        reviewStarRules: oldRules
      },
      newValue: {
        reviewBonusEnabled: nextEnabled,
        reviewMode2Enabled: nextMode2Enabled,
        goodReviewBonus: val,
        reviewMode2ExcludeMin: nextMin,
        reviewMode2ExcludeMax: nextMax,
        reviewStarRules: nextStarRules
      },
      reason: 'Cập nhật cấu hình Thưởng đánh giá tốt cuối tháng & mức thưởng/phạt theo sao',
      description:
        'Lưu cấu hình đánh giá sao (' +
        (nextEnabled ? 'Bật' : 'Tắt') +
        ', CĐ2 ' +
        (nextMode2Enabled ? 'Bật ' + utils.formatPLN(val, true) + ' [' + nextMin + '–' + nextMax + '★]' : 'Tắt') +
        ')',
      mutate: function (st) {
        st.settings = st.settings || {};
        st.settings.reviewBonusEnabled = nextEnabled;
        st.settings.reviewMode2Enabled = nextMode2Enabled;
        st.settings.goodReviewBonus = val;
        st.settings.reviewMode2ExcludeMin = nextMin;
        st.settings.reviewMode2ExcludeMax = nextMax;
        st.settings.reviewStarRules = nextStarRules;
      }
    });
    uiState.reviewBonusEditMode = false;
    utils.showToast('Đã lưu cấu hình Thưởng đánh giá tốt cuối tháng & mức sao!', 'success');
    renderAll();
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
        '  <label class="form-label">Số tiền (số nguyên) *</label>' +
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
              errEl.textContent = 'Số tiền phải là số nguyên lớn hơn 0.';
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
            '    <label class="form-label">Doanh thu</label>' +
            '    <input id="edit-rec-amt" class="input input-money" type="text" inputmode="numeric" value="' +
            (record.revenue !== null && record.revenue !== undefined ? utils.formatPLN(record.revenue) : '0') +
            '" />' +
            '  </div>' +
            '  <div class="form-group">' +
            '    <label class="form-label">Tip của khách</label>' +
            '    <input id="edit-rec-tip" class="input input-money" type="text" inputmode="numeric" value="' +
            utils.formatPLN(record.tip || 0) +
            '" />' +
            '  </div>' +
            '</div>'
          : '<div class="form-group">' +
            '  <label class="form-label">Số tiền *</label>' +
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
              const revRaw = amtEl.value.trim();
              const tipRaw = bodyEl.querySelector('#edit-rec-tip').value.trim();
              const parsedRev = revRaw === '' ? null : utils.parsePLN(revRaw, false);
              const rev = isOff
                ? parsedRev && parsedRev > 0
                  ? parsedRev
                  : null
                : parsedRev === null
                ? 0
                : parsedRev;
              const tip = tipRaw === '' ? 0 : utils.parsePLN(tipRaw, false);
              if (revRaw !== '' && isNaN(parsedRev)) {
                errEl.textContent = 'Doanh thu phải là số nguyên không âm.';
                errEl.classList.remove('hidden');
                return;
              }
              if (tipRaw !== '' && isNaN(tip)) {
                errEl.textContent = 'Tiền tip phải là số nguyên không âm.';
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
                newValue: { date: newDate, isOffDay: isOff, revenue: rev, tip: tip, note: note },
                reason: auditReason,
                description: 'Sửa bản ghi ngày ' + utils.formatDateVN(newDate) + ' của ' + (emp ? emp.name : ''),
                mutate: function (st) {
                  const t = st.dailyEntries.find(function (x) { return x.id === record.id; });
                  t.date = newDate;
                  t.isOffDay = isOff;
                  t.revenue = rev;
                  t.tip = tip;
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
     PAYROLL BONUS MODAL (3 CUSTOM SLOTS CN 1..3)
     ========================================================= */
  async function handleEditEmployeeBonusModal(empId, startDate, endDate) {
    const emp = getEmployee(empId);
    if (!emp || !startDate || !endDate) return;

    const lockedSnap = calc.findClosedPeriodExact(emp.id, startDate, endDate, state.closedPeriods);
    if (lockedSnap) {
      utils.showToast('Kỳ lương này đã chốt. Hãy mở khóa kỳ lương trước khi chỉnh sửa tiền thưởng.', 'warning');
      return;
    }

    const periodKey = startDate + '|' + endDate;
    const defaultLabels = calc.getBonusSlotLabels(state);
    const periodBonuses = (state.bonuses || []).filter(function (b) {
      return b.employeeId === emp.id && utils.isDateInRange(b.date, startDate, endDate);
    });

    const slotRecords = [null, null, null];
    const otherBonuses = [];
    periodBonuses.forEach(function (b) {
      const slotNum = Math.trunc(Number(b.customSlot) || 0);
      if (slotNum >= 1 && slotNum <= 3 && !slotRecords[slotNum - 1]) {
        slotRecords[slotNum - 1] = b;
      } else {
        otherBonuses.push(b);
      }
    });

    const removedOtherIds = new Set();

    function renderOtherListHTML() {
      const visibleOthers = otherBonuses.filter(function (b) { return !removedOtherIds.has(b.id); });
      if (!visibleOthers.length) return '';
      return (
        '<div class="payroll-modal-subsec mt-2">' +
        '  <div class="small fw-bold text-muted mb-1">Các khoản thưởng khác trong kỳ (' + visibleOthers.length + ')</div>' +
        '  <div class="payroll-subitem-list">' +
        visibleOthers
          .map(function (b) {
            return (
              '<div class="payroll-subitem-row">' +
              '  <div class="small">' +
              '    <span class="num fw-600">' + utils.formatDateVN(b.date) + '</span>' +
              '    · ' + utils.escapeHTML(b.reason || 'Thưởng') +
              (b.note ? ' <span class="text-light">(' + utils.escapeHTML(b.note) + ')</span>' : '') +
              '  </div>' +
              '  <div class="payroll-subitem-right">' +
              '    <strong class="money text-success">+' + utils.formatPLN(b.amount, true) + '</strong>' +
              '    <button type="button" class="btn btn-xs btn-outline cash-history-del-btn" data-remove-other-bonus="' + utils.escapeHTML(b.id) + '" title="Xóa khoản thưởng này">✕</button>' +
              '  </div>' +
              '</div>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>'
      );
    }

    openModal({
      title: '🎁 Tiền thưởng — ' + emp.name,
      bodyHTML:
        '<div class="small text-muted">Kỳ lương: <strong>' +
        utils.formatDateVN(startDate) +
        ' – ' +
        utils.formatDateVN(endDate) +
        '</strong> · Tổng tiền thưởng sẽ cộng vào Thực lãnh và trừ vào lợi nhuận Salon.</div>' +
        '<div class="payroll-modal-total-bar">' +
        '  <span>Tổng tiền thưởng kỳ này</span>' +
        '  <strong id="bonus-modal-total" class="money text-success">0</strong>' +
        '</div>' +
        '<div class="payroll-slot-list">' +
        [1, 2, 3]
          .map(function (slotNum, idx) {
            const rec = slotRecords[idx];
            const lbl = rec && rec.reason ? rec.reason : defaultLabels[idx];
            const amt = rec && rec.amount > 0 ? rec.amount : 0;
            return (
              '<div class="payroll-slot-row">' +
              '  <input class="input payroll-slot-label" type="text" data-bonus-slot-label="' + slotNum + '" value="' + utils.escapeHTML(lbl) + '" placeholder="CN ' + slotNum + '" aria-label="Tên ô thưởng ' + slotNum + '" />' +
              '  <div class="salon-expense-amount-wrap">' +
              '    <input class="input input-money" type="text" inputmode="numeric" data-bonus-slot-amount="' + slotNum + '" value="' + (amt > 0 ? utils.formatPLN(amt) : '') + '" placeholder="0" aria-label="Số tiền thưởng ' + slotNum + '" />' +
              '    ' +
              '  </div>' +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '<div id="bonus-other-wrap">' + renderOtherListHTML() + '</div>' +
        '<div id="bonus-modal-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu tiền thưởng',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const errEl = bodyEl.querySelector('#bonus-modal-err');
            const parsedSlots = [];
            const nextDefaultLabels = [];

            for (let i = 1; i <= 3; i++) {
              const lblInp = bodyEl.querySelector('[data-bonus-slot-label="' + i + '"]');
              const amtInp = bodyEl.querySelector('[data-bonus-slot-amount="' + i + '"]');
              const lbl = (lblInp ? lblInp.value.trim() : '') || 'CN ' + i;
              const rawAmt = amtInp ? amtInp.value.trim() : '';
              const amt = rawAmt === '' ? 0 : utils.parsePLN(rawAmt, false);
              if (rawAmt !== '' && (isNaN(amt) || amt < 0)) {
                errEl.textContent = 'Số tiền ở ô "' + lbl + '" phải là số nguyên không âm.';
                errEl.classList.remove('hidden');
                if (amtInp) amtInp.focus();
                return;
              }
              nextDefaultLabels.push(lbl);
              parsedSlots.push({ slot: i, label: lbl, amount: amt });
            }

            const unlocked = await ensureDateUnlocked(emp.id, endDate);
            if (!unlocked) return;

            const oldSlotIds = new Set(
              slotRecords.filter(Boolean).map(function (r) { return r.id; })
            );
            const oldTotal = periodBonuses.reduce(function (s, b) {
              return s + Math.max(0, Math.trunc(Number(b.amount) || 0));
            }, 0);
            const remainingOtherTotal = otherBonuses
              .filter(function (b) { return !removedOtherIds.has(b.id); })
              .reduce(function (s, b) { return s + Math.max(0, Math.trunc(Number(b.amount) || 0)); }, 0);
            const newTotal =
              remainingOtherTotal +
              parsedSlots.reduce(function (s, sl) { return s + sl.amount; }, 0);

            storage.commitMutation(state, {
              action: 'EDIT',
              entityType: 'bonus',
              entityId: emp.id + '_' + periodKey,
              employeeId: emp.id,
              employeeName: emp.name,
              date: endDate,
              oldValue: { totalBonus: oldTotal },
              newValue: { totalBonus: newTotal, slots: parsedSlots },
              reason: 'Cập nhật tiền thưởng kỳ ' + utils.formatDateVN(startDate) + ' - ' + utils.formatDateVN(endDate),
              description: 'Cập nhật Tiền thưởng ' + emp.name + ': ' + utils.formatPLN(newTotal, true),
              mutate: function (st) {
                st.settings = st.settings || {};
                st.settings.bonusSlotLabels = nextDefaultLabels;
                st.bonuses = (st.bonuses || []).filter(function (b) {
                  if (oldSlotIds.has(b.id) || removedOtherIds.has(b.id)) return false;
                  if (
                    b.employeeId === emp.id &&
                    b.customSlot >= 1 &&
                    b.customSlot <= 3 &&
                    utils.isDateInRange(b.date, startDate, endDate)
                  ) {
                    return false;
                  }
                  return true;
                });
                parsedSlots.forEach(function (sl) {
                  if (sl.amount > 0) {
                    st.bonuses.push({
                      id: utils.genId('bon'),
                      employeeId: emp.id,
                      date: endDate,
                      amount: sl.amount,
                      reason: sl.label,
                      note: '',
                      customSlot: sl.slot,
                      periodKey: periodKey
                    });
                  }
                });
              }
            });

            close();
            utils.showToast(
              'Đã cập nhật Tiền thưởng cho ' + emp.name + ': ' + utils.formatPLN(newTotal, true),
              'success'
            );
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);

        function refreshTotal() {
          let sum = otherBonuses
            .filter(function (b) { return !removedOtherIds.has(b.id); })
            .reduce(function (acc, b) { return acc + Math.max(0, Math.trunc(Number(b.amount) || 0)); }, 0);
          bodyEl.querySelectorAll('[data-bonus-slot-amount]').forEach(function (inp) {
            const raw = inp.value.trim();
            if (!raw) return;
            const n = utils.parsePLN(raw, false);
            if (!isNaN(n) && n > 0) sum += n;
          });
          const totalEl = bodyEl.querySelector('#bonus-modal-total');
          if (totalEl) {
            totalEl.textContent = (sum > 0 ? '+' : '') + utils.formatPLN(sum, true);
          }
        }

        bodyEl.addEventListener('input', function (e) {
          if (e.target && e.target.hasAttribute('data-bonus-slot-amount')) {
            refreshTotal();
          }
        });
        bodyEl.addEventListener('click', function (e) {
          const delBtn = e.target.closest('[data-remove-other-bonus]');
          if (!delBtn) return;
          removedOtherIds.add(delBtn.getAttribute('data-remove-other-bonus'));
          const wrap = bodyEl.querySelector('#bonus-other-wrap');
          if (wrap) wrap.innerHTML = renderOtherListHTML();
          refreshTotal();
        });

        refreshTotal();
        const firstAmt = bodyEl.querySelector('[data-bonus-slot-amount="1"]');
        if (firstAmt) setTimeout(function () { firstAmt.focus(); }, 40);
      }
    });
  }

  async function handleEditEmployeeZusModal(empId, startDate, endDate) {
    const emp = getEmployee(empId);
    if (!emp || !startDate || !endDate) return;

    const lockedSnap = calc.findClosedPeriodExact(emp.id, startDate, endDate, state.closedPeriods);
    if (lockedSnap) {
      utils.showToast('Kỳ lương này đã chốt. Hãy mở khóa kỳ lương trước khi chỉnh sửa ZUS.', 'warning');
      return;
    }

    const zusLabel = calc.getZusLabel(state);
    const periodKey = startDate + '|' + endDate;
    const periodZus = (state.zus || []).filter(function (z) {
      return z.employeeId === emp.id && utils.isDateInRange(z.date, startDate, endDate);
    });
    const oldTotal = periodZus.reduce(function (s, z) {
      return s + Math.max(0, Math.trunc(Number(z.amount) || 0));
    }, 0);
    const firstNote = periodZus.find(function (z) { return z.note; });

    openModal({
      title: '🏥 ' + zusLabel + ' (Chi hộ) — ' + emp.name,
      bodyHTML:
        '<div class="small text-muted">Kỳ lương: <strong>' +
        utils.formatDateVN(startDate) +
        ' – ' +
        utils.formatDateVN(endDate) +
        '</strong> · Khoản ' + utils.escapeHTML(zusLabel) + ' công ty chi hộ sẽ được trừ vào Thực lãnh của nhân viên và đồng bộ 2 chiều với Cài đặt nhân viên.</div>' +
        '<div class="form-group mt-2">' +
        '  <label class="form-label">Số tiền ' + utils.escapeHTML(zusLabel) + '</label>' +
        '  <div class="salon-expense-amount-wrap">' +
        '    <input id="zus-modal-amount" class="input input-money" type="text" inputmode="numeric" value="' + (oldTotal > 0 ? utils.formatPLN(oldTotal) : '') + '" placeholder="0" />' +
        '    ' +
        '  </div>' +
        '</div>' +
        '<div class="form-group">' +
        '  <label class="form-label">Ghi chú (tùy chọn)</label>' +
        '  <input id="zus-modal-note" class="input" type="text" value="' + utils.escapeHTML(firstNote ? firstNote.note : '') + '" placeholder="Ví dụ: Đóng ' + utils.escapeHTML(zusLabel) + ' tháng..." />' +
        '</div>' +
        '<div id="zus-modal-err" class="small text-danger hidden"></div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu ' + zusLabel,
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const errEl = bodyEl.querySelector('#zus-modal-err');
            const amtInp = bodyEl.querySelector('#zus-modal-amount');
            const noteInp = bodyEl.querySelector('#zus-modal-note');
            const rawAmt = amtInp ? amtInp.value.trim() : '';
            const amt = rawAmt === '' ? 0 : utils.parsePLN(rawAmt, false);
            if (rawAmt !== '' && (isNaN(amt) || amt < 0)) {
              errEl.textContent = 'Số tiền ' + zusLabel + ' phải là số nguyên không âm.';
              errEl.classList.remove('hidden');
              if (amtInp) amtInp.focus();
              return;
            }
            const note = noteInp ? noteInp.value.trim() : '';

            const unlocked = await ensureDateUnlocked(emp.id, endDate);
            if (!unlocked) return;

            const oldIds = new Set(periodZus.map(function (z) { return z.id; }));

            storage.commitMutation(state, {
              action: 'EDIT',
              entityType: 'zus',
              entityId: emp.id + '_' + periodKey,
              employeeId: emp.id,
              employeeName: emp.name,
              date: endDate,
              oldValue: { totalZus: oldTotal },
              newValue: { totalZus: amt, note: note },
              reason: 'Cập nhật ' + zusLabel + ' kỳ ' + utils.formatDateVN(startDate) + ' - ' + utils.formatDateVN(endDate),
              description: 'Cập nhật ' + zusLabel + ' ' + emp.name + ': ' + utils.formatPLN(amt, true),
              mutate: function (st) {
                st.zus = (st.zus || []).filter(function (z) {
                  if (oldIds.has(z.id)) return false;
                  if (z.employeeId === emp.id && utils.isDateInRange(z.date, startDate, endDate)) {
                    return false;
                  }
                  return true;
                });
                if (amt > 0) {
                  st.zus.push({
                    id: utils.genId('zus'),
                    employeeId: emp.id,
                    date: endDate,
                    amount: amt,
                    reason: zusLabel,
                    note: note,
                    periodKey: periodKey
                  });
                }
                const empTarget = (st.employees || []).find(function (x) { return x && x.id === emp.id; });
                if (empTarget) {
                  empTarget.zusEmployee = amt;
                }
              }
            });

            close();
            utils.showToast(
              amt > 0
                ? 'Đã lưu ' + zusLabel + ' cho ' + emp.name + ': ' + utils.formatPLN(amt, true)
                : 'Đã cập nhật ' + zusLabel + ' về 0 cho ' + emp.name,
              'success'
            );
            renderAll();
          }
        }
      ],
      onMount: function (bodyEl) {
        bodyEl.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);
        const amtInp = bodyEl.querySelector('#zus-modal-amount');
        if (amtInp) setTimeout(function () { amtInp.focus(); }, 40);
      }
    });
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
    const reviewLine =
      summary.reviewEnabled !== false || (summary.reviewNet || 0) !== 0
        ? ' · Đánh giá sao: ' +
          ((summary.reviewNet || 0) !== 0
            ? utils.formatSignedPLN(summary.reviewNet || 0, true)
            : '0')
        : '';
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
        ' · Tiền thưởng: ' +
        utils.formatPLN(summary.totalBonus || 0, true) +
        reviewLine +
        ' · Thực lãnh: ' +
        utils.formatPLN(summary.netPay, true) +
        '. Hệ thống sẽ lưu snapshot cố định không tự đổi khi sửa lương cứng về sau.',
      confirmLabel: '🔒 Chốt kỳ lương',
      confirmClass: 'btn-indigo'
    });
    if (!conf.confirmed) return;

    const snapId = utils.genId('per');
    const existingNote = getPayslipNote(summary);
    const isAboveBase = Boolean(
      summary && (summary.formulaMode === 'split' || Number(summary.totalRevenue || 0) > Number(summary.splitThreshold || 0))
    );
    const autoNote = pickAndRecordAutoPayslipNote(state, emp.id, isAboveBase);
    const snapshot = Object.assign({}, summary, {
      id: snapId,
      snapshotId: snapId,
      isSnapshot: true,
      status: 'locked',
      lockedAt: new Date().toISOString(),
      paidAt: null,
      autoPayslipNote: autoNote,
      payslipNote: existingNote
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
        const idx = (st.closedPeriods || []).findIndex(function (p) {
          return p.employeeId === emp.id && p.startDate === emp.periodStart && p.endDate === emp.periodEnd;
        });
        if (idx !== -1) {
          st.closedPeriods[idx] = snapshot;
        } else {
          st.closedPeriods.push(snapshot);
        }
      }
    });

    utils.showToast('Đã chốt lương và lưu snapshot cho ' + emp.name, 'success');
    renderAll();
  }

  async function handleSavePayslipSnapshot(target) {
    if (!target || !target.employeeId || !target.startDate || !target.endDate) return;
    const emp = getEmployee(target.employeeId);
    if (!emp) return;

    const exact = calc.findClosedPeriodExact(
      emp.id,
      target.startDate,
      target.endDate,
      state.closedPeriods
    );
    if (exact) {
      utils.showToast('Phiếu lương kỳ này đã được lưu chốt cố định trước đó.', 'info');
      return;
    }

    const overlap = calc.findOverlappingLockedPeriod(
      emp.id,
      target.startDate,
      target.endDate,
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

    const summary = calc.calculateEmployeePayroll(emp, target.startDate, target.endDate, state);
    const reviewLine =
      summary.reviewEnabled !== false || (summary.reviewNet || 0) !== 0
        ? ' · Đánh giá sao: ' +
          ((summary.reviewNet || 0) !== 0
            ? utils.formatSignedPLN(summary.reviewNet || 0, true)
            : '0')
        : '';
    const conf = await askConfirm({
      title: 'Lưu / Chốt phiếu lương — ' + emp.name,
      message:
        'Lưu cố định phiếu lương kỳ ' +
        utils.formatDateVN(target.startDate) +
        ' – ' +
        utils.formatDateVN(target.endDate) +
        '? Doanh thu: ' +
        utils.formatPLN(summary.totalRevenue, true) +
        ' · Tip: ' +
        utils.formatPLN(summary.totalTip, true) +
        ' · Tiền thưởng: ' +
        utils.formatPLN(summary.totalBonus || 0, true) +
        reviewLine +
        ' · Thực lãnh: ' +
        utils.formatPLN(summary.netPay, true) +
        '. Bản ghi được lưu trữ lâu dài không giới hạn số kỳ.',
      confirmLabel: '💾 Lưu / Chốt phiếu lương',
      confirmClass: 'btn-warning'
    });
    if (!conf.confirmed) return;

    const snapId = utils.genId('per');
    const existingNote = getPayslipNote(summary);
    const isAboveBase = Boolean(
      summary && (summary.formulaMode === 'split' || Number(summary.totalRevenue || 0) > Number(summary.splitThreshold || 0))
    );
    const autoNote = pickAndRecordAutoPayslipNote(state, emp.id, isAboveBase);
    const snapshot = Object.assign({}, summary, {
      id: snapId,
      snapshotId: snapId,
      isSnapshot: true,
      status: 'locked',
      lockedAt: new Date().toISOString(),
      paidAt: null,
      autoPayslipNote: autoNote,
      payslipNote: existingNote
    });

    storage.commitMutation(state, {
      action: 'LOCK',
      entityType: 'period',
      entityId: snapId,
      employeeId: emp.id,
      employeeName: emp.name,
      date: target.startDate + ' -> ' + target.endDate,
      oldValue: { status: 'open' },
      newValue: { status: 'locked', netPay: snapshot.netPay, totalRevenue: snapshot.totalRevenue },
      reason: 'Lưu / Chốt phiếu lương lịch sử',
      description: 'Lưu phiếu lương ' + emp.name + ' (' + utils.formatDateVN(target.startDate) + ' - ' + utils.formatDateVN(target.endDate) + ')',
      mutate: function (st) {
        const idx = (st.closedPeriods || []).findIndex(function (p) {
          return p.employeeId === emp.id && p.startDate === target.startDate && p.endDate === target.endDate;
        });
        if (idx !== -1) {
          st.closedPeriods[idx] = snapshot;
        } else {
          st.closedPeriods.push(snapshot);
        }
      }
    });

    utils.showToast('Đã lưu cố định phiếu lương cho ' + emp.name, 'success');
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

  async function handleDeleteArchivePayslip(snapshotId) {
    const snap = (state.closedPeriods || []).find(function (p) { return p.id === snapshotId; });
    if (!snap) return;

    const conf = await askConfirm({
      title: 'Xóa phiếu lương khỏi Lưu trữ',
      message:
        'Xóa phiếu lương của "' +
        snap.employeeName +
        '" (' +
        utils.formatDateVN(snap.startDate) +
        ' – ' +
        utils.formatDateVN(snap.endDate) +
        ' · ' +
        utils.formatPLN(snap.netPay, true) +
        ') khỏi mục Lưu trữ?',
      requireReason: false,
      confirmLabel: '🗑️ Xóa phiếu',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'DELETE',
      entityType: 'period',
      entityId: snap.id,
      employeeId: snap.employeeId,
      employeeName: snap.employeeName,
      date: snap.startDate + ' -> ' + snap.endDate,
      oldValue: snap,
      newValue: null,
      reason: 'Xóa phiếu lương khỏi Lưu trữ',
      description: 'Xóa phiếu lưu trữ ' + snap.employeeName + ' (' + utils.formatDateVN(snap.startDate) + ' - ' + utils.formatDateVN(snap.endDate) + ')',
      mutate: function (st) {
        st.closedPeriods = (st.closedPeriods || []).filter(function (p) { return p.id !== snapshotId; });
      }
    });

    if (uiState.payslipSnapshotId === snapshotId) {
      uiState.payslipSnapshotId = 'active';
    }
    utils.showToast('Đã xóa phiếu lương của ' + snap.employeeName + ' khỏi Lưu trữ.', 'info');
    renderAll();
  }

  async function handleUnlockSnapshot(snapshotId) {
    const snap = (state.closedPeriods || []).find(function (p) { return p.id === snapshotId; });
    if (!snap) return;

    const conf = await askConfirm({
      title: 'Khôi phục phiếu lương',
      message: 'Bạn có muốn khôi phục phiếu lương không?',
      requireReason: false,
      confirmLabel: 'Xác nhận',
      confirmClass: 'btn-warning'
    });
    if (!conf || !conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'UNLOCK',
      entityType: 'period',
      entityId: snap.id,
      employeeId: snap.employeeId,
      employeeName: snap.employeeName,
      date: snap.startDate + ' -> ' + snap.endDate,
      oldValue: { status: snap.status, netPay: snap.netPay },
      newValue: { status: 'open' },
      reason: 'Khôi phục phiếu lương đã chốt',
      description: 'Khôi phục phiếu lương ' + (snap.employeeName || ''),
      mutate: function (st) {
        st.closedPeriods = (st.closedPeriods || []).filter(function (p) { return p && p.id !== snapshotId; });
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
      const rpVal = s.reviewPenalty || 0;
      const rNet = s.reviewNet !== undefined ? s.reviewNet : rbVal - rpVal;
      const showReview = s.reviewEnabled !== false || rNet !== 0;
      const bVal = s.totalBonus || 0;
      const badCnt = s.badRatingCount || 0;
      const modeLabel = s.formulaMode === 'split' ? 'Ăn chia 50/50' : 'Lương cứng';
      const activeDays = (s.dailyBreakdown || []).filter(function (d) {
        return d.status !== 'nodata' || d.tip || d.rating || d.advanceTotal || d.bonusTotal;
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
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tiền thưởng</div><div class="past-period-kpi-value money ' + (bVal > 0 ? 'text-success' : 'text-muted') + '">' + (bVal > 0 ? '+' + utils.formatPLN(bVal, true) : '0') + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Lương cứng (Mốc)</div><div class="past-period-kpi-value money">' + utils.formatPLN(s.baseSalary, true) + '</div><div class="small text-muted">Mốc: ' + utils.formatPLN(s.splitThreshold, true) + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tổng doanh thu</div><div class="past-period-kpi-value money">' + utils.formatPLN(s.totalRevenue, true) + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Lương theo DT</div><div class="past-period-kpi-value money text-primary">' + utils.formatPLN(s.revenueSalary, true) + '</div><div class="small text-muted">' + modeLabel + '</div></div>' +
        '  <div class="past-period-kpi"><div class="past-period-kpi-label">Tip (100%)</div><div class="past-period-kpi-value money text-success">+' + utils.formatPLN(s.totalTip || 0, true) + '</div></div>' +
        (showReview
          ? '  <div class="past-period-kpi"><div class="past-period-kpi-label">Đánh giá sao</div><div class="past-period-kpi-value money ' + (rNet > 0 ? 'text-success' : rNet < 0 || badCnt > 0 ? 'text-danger' : 'text-muted') + '">' + (rNet !== 0 ? utils.formatSignedPLN(rNet, true) : '0') + '</div>' + (badCnt > 0 ? '<div class="small text-danger">' + badCnt + ' lần phạt sao</div>' : '') + '</div>'
          : '') +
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
  function getActiveGeminiConfig() {
    try {
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      if (supaAuth && supaAuth.mode === 'staff') {
        return { apiKey: '', model: 'gemini-2.5-flash' };
      }
      const stKey = state && state.settings && typeof state.settings.geminiApiKey === 'string'
        ? state.settings.geminiApiKey.trim()
        : '';
      const stModel = state && state.settings && typeof state.settings.geminiModel === 'string' && state.settings.geminiModel
        ? state.settings.geminiModel
        : '';
      if (stKey) {
        return { apiKey: stKey, model: stModel || 'gemini-2.5-flash' };
      }
      const localCfg = storage.loadAIConfig();
      return {
        apiKey: localCfg && typeof localCfg.apiKey === 'string' ? localCfg.apiKey.trim() : '',
        model: (localCfg && localCfg.model) || stModel || 'gemini-2.5-flash'
      };
    } catch (e) {
      return { apiKey: '', model: 'gemini-2.5-flash' };
    }
  }

  function maskGeminiKeyLast4(key) {
    try {
      const k = String(key || '').trim();
      if (!k) return '';
      if (k.length <= 4) return '••••';
      return '••••••••••••' + k.slice(-4);
    } catch (e) {
      return '••••';
    }
  }

  async function saveUserGeminiKey(key, model) {
    try {
      if (getSuperAdminInspectFlags().isLockedReadOnly) {
        utils.showToast('Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để thao tác.', 'warning');
        return false;
      }
      const cleanKey = String(key || '').trim();
      const cleanModel = String(model || 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';
      state.settings = state.settings || {};
      state.settings.geminiApiKey = cleanKey;
      state.settings.geminiModel = cleanModel;
      storage.saveStateRaw(state);
      if (App.supabaseSync && typeof App.supabaseSync.saveUserGeminiConfig === 'function') {
        await App.supabaseSync.saveUserGeminiConfig(cleanKey, cleanModel, state);
      } else if (cleanKey) {
        storage.saveAIConfig({ apiKey: cleanKey, model: cleanModel });
      } else if (typeof storage.clearAIConfig === 'function') {
        storage.clearAIConfig();
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function renderApiKeySectionHTML(opts) {
    const inputId = opts.inputId;
    const pasteBtnId = opts.pasteBtnId;
    const modelSelectId = opts.modelSelectId;
    const statusId = opts.statusId;
    const apiKey = String(opts.apiKey || '').trim();
    const model = opts.model || 'gemini-2.5-flash';
    const isInspectView = Boolean(getSuperAdminInspectFlags().isSuperAdminViewingSalon);
    const isLockedInspect = Boolean(getSuperAdminInspectFlags().isLockedReadOnly);
    const hasKey = Boolean(apiKey);
    const hasErr = Boolean(hasKey && uiState.geminiKeyError);
    const isEditing = !isLockedInspect && (!hasKey || Boolean(uiState.geminiKeyEditing));

    const dotClass = !hasKey ? 'is-none' : hasErr ? 'is-err' : 'is-ok';
    const statusLabel = !hasKey
      ? 'Chưa cấu hình'
      : hasErr
        ? 'Key lỗi / cần kiểm tra lại'
        : 'Đã kết nối';
    const maskedHTML = hasKey
      ? '<span class="ai-key-mask">' + utils.escapeHTML(maskGeminiKeyLast4(apiKey)) + '</span>'
      : '';

    const statusBarHTML =
      '<div class="ai-key-status-bar">' +
      '  <div class="ai-key-status-left">' +
      '    <span class="ai-key-dot ' + dotClass + '" aria-hidden="true"></span>' +
      '    <span class="fw-600 small">' + utils.escapeHTML(statusLabel) + '</span>' +
      maskedHTML +
      '  </div>' +
      (hasKey && !isInspectView
        ? '<div class="btn-group">' +
          (!isEditing
            ? '<button type="button" class="btn btn-outline btn-xs" data-action="edit-gemini-key">🔄 Cập nhật</button>'
            : '<button type="button" class="btn btn-outline btn-xs" data-action="cancel-edit-gemini-key">Hủy</button>') +
          '<button type="button" class="btn btn-danger btn-xs" data-action="delete-gemini-key">🗑️ Xóa</button>' +
          '</div>'
        : '') +
      '</div>' +
      (hasErr
        ? '<p class="small text-danger mb-2">Key hiện tại gặp lỗi xác thực hoặc hết quota. Hãy bấm <strong>Cập nhật</strong> để nhập key mới.</p>'
        : '');

    const inputBlockHTML = isEditing && !isInspectView
      ? '<div class="form-group mb-2">' +
        '  <label class="form-label" for="' + inputId + '">' + (hasKey ? 'Nhập Gemini API Key mới' : 'Gemini API Key') + '</label>' +
        '  <div class="api-key-input-row">' +
        '    <input id="' + inputId + '" class="input" type="password" autocomplete="off" spellcheck="false" placeholder="AIza..." value="" />' +
        '    <button type="button" class="btn btn-outline btn-sm api-key-paste-btn" id="' + pasteBtnId + '" title="Dán API Key từ clipboard">📋 Dán</button>' +
        '  </div>' +
        '  <div class="api-key-quick-actions">' +
        '    <a class="btn btn-outline btn-sm api-key-get-btn" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">🔑 Lấy API key (30 giây)</a>' +
        '  </div>' +
        '  <details class="api-key-guide">' +
        '    <summary class="api-key-guide-toggle">❓ Hướng dẫn lấy key trong 30 giây</summary>' +
        '    <ol class="api-key-guide-steps">' +
        '      <li>Bấm nút <strong>Lấy API key (30 giây)</strong> và đăng nhập bằng tài khoản Gmail của bạn.</li>' +
        '      <li>Bấm <strong>Create API key</strong> (Tạo khóa API) rồi sao chép đoạn mã bắt đầu bằng <code>AIza...</code>.</li>' +
        '      <li>Quay lại app Sổ Lương, dán vào ô API Key và bấm <strong>Lưu</strong>.</li>' +
        '    </ol>' +
        '  </details>' +
        '</div>' +
        '<div class="form-group mb-2">' +
        '  <label class="form-label" for="' + modelSelectId + '">Model Gemini</label>' +
        '  <select id="' + modelSelectId + '" class="select">' +
        '    <option value="gemini-2.5-flash"' + (model === 'gemini-2.5-flash' ? ' selected' : '') + '>gemini-2.5-flash (Mặc định)</option>' +
        '    <option value="gemini-2.5-flash-lite"' + (model === 'gemini-2.5-flash-lite' ? ' selected' : '') + '>gemini-2.5-flash-lite</option>' +
        '    <option value="gemini-3.5-flash-lite"' + (model === 'gemini-3.5-flash-lite' ? ' selected' : '') + '>gemini-3.5-flash-lite</option>' +
        '  </select>' +
        '</div>' +
        (opts.showFormButtons
          ? '<div class="btn-group mt-2">' +
            '  <button type="button" class="btn btn-primary btn-sm" id="btn-test-save-ai-settings">✅ Kiểm tra &amp; Lưu</button>' +
            '  <button type="button" class="btn btn-outline btn-sm" id="btn-save-ai-settings">💾 Lưu</button>' +
            '</div>'
          : '')
      : '';

    return (
      statusBarHTML +
      inputBlockHTML +
      '<div id="' + statusId + '" class="small api-key-status"></div>'
    );
  }

  async function pasteApiKeyToInput(inputEl, statusEl) {
    if (!inputEl) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('Trình duyệt không hỗ trợ đọc clipboard tự động.');
      }
      const text = await navigator.clipboard.readText();
      const cleaned = (text || '').trim();
      if (!cleaned) {
        utils.showToast('Clipboard đang trống. Hãy sao chép API Key trước.', 'warning');
        return;
      }
      inputEl.value = cleaned;
      inputEl.focus();
      if (statusEl) {
        statusEl.textContent = '📋 Đã dán key từ clipboard. Bấm Kiểm tra & Lưu để xác nhận.';
        statusEl.className = 'small text-muted api-key-status';
      }
      utils.showToast('Đã dán API Key vào ô nhập.', 'success');
    } catch (_err) {
      if (statusEl) {
        statusEl.textContent = '⚠️ Trình duyệt chặn quyền đọc clipboard. Hãy chạm giữ vào ô nhập và chọn Dán.';
        statusEl.className = 'small text-warning api-key-status';
      }
      utils.showToast('Không thể đọc clipboard tự động. Hãy chạm giữ vào ô nhập để dán thủ công.', 'warning', 4500);
      inputEl.focus();
    }
  }

  async function testAndSaveGeminiApiKey(opts) {
    const key = (opts.key || '').trim();
    const model = opts.model || 'gemini-2.5-flash';
    const statusEl = opts.statusEl || null;
    if (!key) {
      const msg = 'Vui lòng nhập hoặc dán Gemini API Key trước khi kiểm tra.';
      if (statusEl) {
        statusEl.textContent = '❌ ' + msg;
        statusEl.className = 'small text-danger fw-bold api-key-status';
      }
      utils.showToast(msg, 'warning');
      return false;
    }
    if (statusEl) {
      statusEl.textContent = '⏳ Đang kiểm tra kết nối Gemini...';
      statusEl.className = 'small text-muted api-key-status';
    } else {
      utils.showToast('Đang kiểm tra kết nối Gemini...', 'info');
    }
    try {
      await ai.testGeminiApiKey(key, model);
      await saveUserGeminiKey(key, model);
      uiState.geminiKeyError = false;
      uiState.geminiKeyEditing = false;
      if (statusEl) {
        statusEl.textContent = '✅ Kết nối thành công và đã lưu API Key!';
        statusEl.className = 'small text-success fw-bold api-key-status';
      }
      utils.showToast('Kết nối thành công và đã lưu Gemini API Key!', 'success');
      renderSystemChrome();
      if (uiState.activeTab === 'settings') renderSettings();
      if (typeof opts.onSaved === 'function') opts.onSaved();
      return true;
    } catch (err) {
      const isOff = Boolean(err && err.isOffline) || (typeof navigator !== 'undefined' && navigator.onLine === false);
      const errMsg = isOff
        ? 'Cần có mạng để quét AI'
        : (err && err.message ? err.message : 'Không thể kết nối Gemini API.');
      if (!isOff && key && key === getActiveGeminiConfig().apiKey) {
        uiState.geminiKeyError = true;
        if (uiState.activeTab === 'settings') renderSettings();
      }
      if (statusEl) {
        statusEl.textContent = (isOff ? '📡 ' : '❌ ') + errMsg;
        statusEl.className = 'small ' + (isOff ? 'text-warning' : 'text-danger') + ' fw-bold api-key-status';
      }
      utils.showToast(isOff ? 'Cần có mạng để quét AI' : ('Lỗi kiểm tra API Key: ' + errMsg), isOff ? 'warning' : 'error', 5000);
      return false;
    }
  }

  function openApiKeyModal() {
    const cfg = getActiveGeminiConfig();
    openModal({
      title: '🔑 Cài đặt Gemini API Key',
      bodyHTML:
        '<p class="small text-muted" style="margin:0 0 10px">API Key được lưu riêng theo tài khoản của bạn trên đám mây và chỉ gửi trực tiếp tới Google Gemini API khi bạn quét ảnh sổ.</p>' +
        renderApiKeySectionHTML({
          inputId: 'modal-api-key',
          pasteBtnId: 'btn-paste-modal-api-key',
          modelSelectId: 'modal-ai-model',
          statusId: 'modal-api-status',
          apiKey: cfg.apiKey,
          model: cfg.model
        }),
      onMount: function (bodyEl) {
        const pasteBtn = bodyEl.querySelector('#btn-paste-modal-api-key');
        const inputEl = bodyEl.querySelector('#modal-api-key');
        const statusEl = bodyEl.querySelector('#modal-api-status');
        if (pasteBtn && inputEl) {
          pasteBtn.addEventListener('click', function () {
            pasteApiKeyToInput(inputEl, statusEl);
          });
        }
      },
      buttons: [
        { label: 'Đóng', className: 'btn-outline' },
        {
          label: '💾 Lưu',
          className: 'btn-outline',
          onClick: async function (close, bodyEl) {
            const keyInp = bodyEl.querySelector('#modal-api-key');
            const modelSel = bodyEl.querySelector('#modal-ai-model');
            const key = keyInp ? keyInp.value.trim() : '';
            const model = modelSel ? modelSel.value : 'gemini-2.5-flash';
            if (!key) {
              utils.showToast('Vui lòng nhập Gemini API Key.', 'warning');
              return;
            }
            await saveUserGeminiKey(key, model);
            uiState.geminiKeyError = false;
            uiState.geminiKeyEditing = false;
            close();
            utils.showToast('Đã lưu cài đặt Gemini API Key.', 'success');
            renderSystemChrome();
            if (uiState.activeTab === 'daily') renderDaily();
            if (uiState.activeTab === 'settings') renderSettings();
          }
        },
        {
          label: '✅ Kiểm tra & Lưu',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const keyInp = bodyEl.querySelector('#modal-api-key');
            const modelSel = bodyEl.querySelector('#modal-ai-model');
            const key = keyInp ? keyInp.value.trim() : '';
            const model = modelSel ? modelSel.value : 'gemini-2.5-flash';
            const stEl = bodyEl.querySelector('#modal-api-status');
            const ok = await testAndSaveGeminiApiKey({
              key: key,
              model: model,
              statusEl: stEl,
              onSaved: function () {
                if (uiState.activeTab === 'daily') renderDaily();
                if (uiState.activeTab === 'settings') renderSettings();
              }
            });
            if (ok) close();
          }
        }
      ]
    });
  }

  async function handleAIScanFile(file) {
    if (!file) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      utils.showToast('Cần có mạng để quét AI', 'warning');
      return;
    }
    const cfg = getActiveGeminiConfig();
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
        '</strong> để bóc tách số khoanh tròn (Doanh thu NV &amp; TM/Thẻ cột Salon) và khung vuông (Tiền Tip)...</p>',
      buttons: []
    });

    try {
      const scanResult = await ai.scanLedgerImage(file, state.employees, uiState.dailyDate, cfg);
      uiState.geminiKeyError = false;
      openAIPreviewModal(scanResult);
    } catch (e) {
      closeModal();
      const isOff = Boolean(e && e.isOffline) || (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (isOff) {
        utils.showToast('Cần có mạng để quét AI', 'warning', 4500);
        return;
      }
      if (e && e.isKeyError) {
        uiState.geminiKeyError = true;
        if (uiState.activeTab === 'settings') renderSettings();
      }
      utils.showToast('Lỗi quét ảnh AI: ' + (e && e.message ? e.message : 'Không xác định'), 'error', 6000);
    }
  }

  function openAIPreviewModal(scanResult) {
    const activeEmps = getActiveEmployees();
    const activeEmpIdSet = new Set(activeEmps.map(function (e) { return e.id; }));

    function mapItemsToDraftRows(items) {
      return (items || [])
        .map(function (it) {
          if (!it) return null;
          const hasValidEmp = Boolean(it.employeeId && activeEmpIdSet.has(it.employeeId));
          const circledVal =
            it.circledRevenue !== undefined && it.circledRevenue !== null
              ? Math.max(0, Math.trunc(Number(it.circledRevenue) || 0))
              : null;
          const isOff = Boolean(it.isOffDay);
          let rev = null;
          if (!isOff) {
            if (circledVal !== null) rev = circledVal;
            else if (it.revenue !== null && it.revenue !== undefined) {
              rev = Math.max(0, Math.trunc(Number(it.revenue) || 0));
            } else {
              rev = 0;
            }
          }
          const tipVal = Math.max(0, Math.trunc(Number(it.tip) || 0));
          const advVal = Math.max(0, Math.trunc(Number(it.advance) || 0));
          return {
            checked: hasValidEmp ? it.checked !== false : false,
            employeeId: hasValidEmp ? it.employeeId : '',
            rawNameInImage: it.rawNameInImage || '',
            isOffDay: isOff,
            circledRevenue: circledVal,
            circledBreakdown: it.circledBreakdown || '',
            revenue: rev,
            revRaw: isOff ? '' : utils.formatPLN(rev || 0),
            tip: tipVal,
            tipRaw: utils.formatPLN(tipVal),
            tipBreakdown: it.tipBreakdown || '',
            advance: advVal,
            advRaw: utils.formatPLN(advVal),
            note: it.note || ''
          };
        })
        .filter(Boolean);
    }

    const rawDays =
      Array.isArray(scanResult.days) && scanResult.days.length > 0
        ? scanResult.days
        : [scanResult];

    const dayDrafts = rawDays.map(function (d) {
      const initCash = Math.max(0, Math.trunc(Number(d.salonCash) || 0));
      const initCard = Math.max(0, Math.trunc(Number(d.salonCard) || 0));
      return {
        date: d.detectedDate || uiState.dailyDate,
        rawDateText: d.rawDateText || '',
        salonCash: initCash,
        salonCard: initCard,
        salonCashRaw: utils.formatPLN(initCash),
        salonCardRaw: utils.formatPLN(initCard),
        salonCashBreakdown: d.salonCashBreakdown || '',
        salonCardBreakdown: d.salonCardBreakdown || '',
        cashUserEdited: false,
        cardUserEdited: false,
        summaryNote: d.summaryNote || '',
        rows: mapItemsToDraftRows(d.items)
      };
    });

    let activeDayIdx = 0;
    function activeDay() {
      return dayDrafts[activeDayIdx] || dayDrafts[0];
    }

    function buildEmpWarningsHTML(empId, targetDate, rawName) {
      if (!empId) {
        return rawName
          ? '<div class="small text-warning fw-bold">⚠️ Chưa khớp tên NV — chọn tên để lưu</div>'
          : '';
      }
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

    function buildRowsHTML(day) {
      const targetDate = day.date;
      const draftRows = Array.isArray(day.rows) ? day.rows : [];
      if (!draftRows.length) {
        return '<div class="small text-muted text-center" style="padding:12px">AI không nhận diện được dòng nhân viên nào cho ngày này. Bạn có thể tự nhập trực tiếp ngoài màn hình Ghi sổ.</div>';
      }
      return draftRows
        .map(function (it, idx) {
          const revSub = it.isOffDay
            ? ''
            : it.circledBreakdown
            ? '<div class="ai-preview-sub" title="' + utils.escapeHTML(it.circledBreakdown) + '">' + utils.escapeHTML(it.circledBreakdown) + '</div>'
            : it.circledRevenue === null
            ? '<div class="ai-preview-sub">Không khoanh</div>'
            : '';

          const tipSub = it.tipBreakdown
            ? '<div class="ai-preview-sub" title="' + utils.escapeHTML(it.tipBreakdown) + '">' + utils.escapeHTML(it.tipBreakdown) + '</div>'
            : '';

          return (
            '<div class="ai-preview-card" data-ai-row="' + idx + '">' +
            '  <div class="ai-preview-card-top">' +
            '    <label class="ai-preview-chk-wrap" title="Chọn lưu nhân viên này"><input type="checkbox" class="ai-chk"' + (it.checked ? ' checked' : '') + ' /><span>Lưu</span></label>' +
            '    <div class="ai-preview-emp-wrap">' +
            '      <div class="ai-preview-emp-row">' +
            '        <select class="select ai-emp">' +
            '          <option value="">-- Chọn NV --</option>' +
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
            '        </select>' +
            '        <span class="ai-preview-img-name" title="Tên trong ảnh: ' + utils.escapeHTML(it.rawNameInImage || '—') + '">(' + utils.escapeHTML(it.rawNameInImage || '—') + ')</span>' +
            '      </div>' +
            '      <div class="ai-emp-warnings">' + buildEmpWarningsHTML(it.employeeId, targetDate, it.rawNameInImage) + '</div>' +
            '    </div>' +
            '    <label class="ai-preview-off-wrap" title="Đánh dấu ngày nghỉ"><input type="checkbox" class="ai-off"' + (it.isOffDay ? ' checked' : '') + ' /><span>Nghỉ</span></label>' +
            '  </div>' +
            '  <div class="ai-preview-card-fields">' +
            '    <div class="ai-preview-field">' +
            '      <label class="ai-preview-field-label">Doanh thu</label>' +
            '      <input class="input input-money ai-rev" type="text" inputmode="numeric" value="' +
            (it.isOffDay ? '' : utils.escapeHTML(it.revRaw)) +
            '"' +
            (it.isOffDay ? ' disabled placeholder="Nghỉ"' : ' placeholder="0"') +
            ' />' +
            revSub +
            '    </div>' +
            '    <div class="ai-preview-field">' +
            '      <label class="ai-preview-field-label">Tip (100%)</label>' +
            '      <input class="input input-money ai-tip" type="text" inputmode="numeric" placeholder="0" value="' + utils.escapeHTML(it.tipRaw) + '" />' +
            tipSub +
            '    </div>' +
            '    <div class="ai-preview-field">' +
            '      <label class="ai-preview-field-label">Tạm ứng</label>' +
            '      <input class="input input-money ai-adv" type="text" inputmode="numeric" placeholder="0" value="' + utils.escapeHTML(it.advRaw) + '" />' +
            '    </div>' +
            '  </div>' +
            '  <div class="ai-preview-note-wrap">' +
            '    <input class="input ai-note" type="text" value="' + utils.escapeHTML(it.note || '') + '" placeholder="Ghi chú..." />' +
            '  </div>' +
            '</div>'
          );
        })
        .join('');
    }

    function buildDayTabsHTML() {
      if (dayDrafts.length <= 1) return '';
      return (
        '<div id="ai-day-tabs" class="ai-day-tabs mb-2">' +
        dayDrafts
          .map(function (d, idx) {
            const checkedCount = d.rows.filter(function (r) { return r.checked && r.employeeId; }).length;
            const dateLabel = utils.parseISODate(d.date) ? utils.formatDateVN(d.date) : d.rawDateText || 'Ngày ' + (idx + 1);
            return (
              '<button type="button" class="ai-day-tab' +
              (idx === activeDayIdx ? ' active' : '') +
              '" data-ai-day-idx="' +
              idx +
              '">' +
              '<span class="ai-day-tab-date">📅 ' +
              utils.escapeHTML(dateLabel) +
              '</span>' +
              '<span class="badge badge-neutral">' +
              checkedCount +
              ' NV</span>' +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    function getFinanceSubNoteHTML(breakdown, val) {
      if (breakdown) {
        return utils.escapeHTML(breakdown);
      }
      return val === 0 ? 'Không có số khoanh tròn → 0' : '';
    }

    function refreshRowUI(tr, row) {
      const revInput = tr.querySelector('.ai-rev');
      if (revInput) {
        revInput.disabled = row.isOffDay;
        revInput.placeholder = row.isOffDay ? 'Ngày nghỉ' : '0';
        if (row.isOffDay) {
          revInput.value = '';
          row.revRaw = '';
        } else if (document.activeElement !== revInput) {
          row.revRaw = utils.formatPLN(row.revenue || 0);
          revInput.value = row.revRaw;
        }
      }
    }

    function refreshDayTabsUI(bodyEl) {
      const tabsWrap = bodyEl.querySelector('#ai-day-tabs');
      if (!tabsWrap) return;
      tabsWrap.outerHTML = buildDayTabsHTML();
      bindDayTabEvents(bodyEl);
    }

    function bindTableEvents(bodyEl) {
      const day = activeDay();
      const draftRows = day.rows;
      const tbody = bodyEl.querySelector('#ai-preview-tbody');
      const dateInp = bodyEl.querySelector('#ai-preview-date');
      if (!tbody) return;
      tbody.querySelectorAll('.input-money').forEach(utils.attachMoneyInputBehavior);

      tbody.querySelectorAll('[data-ai-row]').forEach(function (tr) {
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
            refreshDayTabsUI(bodyEl);
          });
        }

        if (empEl) {
          empEl.addEventListener('change', function () {
            row.employeeId = empEl.value;
            if (row.employeeId && !row.checked) {
              row.checked = true;
              if (chkEl) chkEl.checked = true;
            }
            const warnEl = tr.querySelector('.ai-emp-warnings');
            const targetDate = dateInp ? dateInp.value : day.date;
            if (warnEl) warnEl.innerHTML = buildEmpWarningsHTML(row.employeeId, targetDate, row.rawNameInImage);
            refreshDayTabsUI(bodyEl);
          });
        }

        if (offEl) {
          offEl.addEventListener('change', function () {
            row.isOffDay = offEl.checked;
            if (row.isOffDay) {
              row.revenue = null;
            } else {
              row.revenue = row.circledRevenue !== null ? row.circledRevenue : 0;
            }
            refreshRowUI(tr, row);
          });
        }

        if (revEl) {
          revEl.addEventListener('input', function () {
            if (row.isOffDay) return;
            row.revRaw = revEl.value;
            const raw = revEl.value.trim();
            const parsed = raw === '' ? 0 : utils.parsePLN(raw, false);
            row.revenue = isNaN(parsed) ? 0 : parsed;
          });
        }

        if (tipEl) {
          tipEl.addEventListener('input', function () {
            row.tipRaw = tipEl.value;
            const raw = tipEl.value.trim();
            const parsed = raw === '' ? 0 : utils.parsePLN(raw, false);
            row.tip = isNaN(parsed) ? 0 : parsed;
          });
        }

        if (advEl) {
          advEl.addEventListener('input', function () {
            row.advRaw = advEl.value;
            const raw = advEl.value.trim();
            const parsed = raw === '' ? 0 : utils.parsePLN(raw, false);
            row.advance = isNaN(parsed) ? 0 : parsed;
          });
        }

        if (noteEl) {
          noteEl.addEventListener('input', function () {
            row.note = noteEl.value;
          });
        }
      });
    }

    function switchDayTab(idx, bodyEl) {
      if (idx < 0 || idx >= dayDrafts.length) return;
      activeDayIdx = idx;
      const day = activeDay();

      const dateInp = bodyEl.querySelector('#ai-preview-date');
      const cashInp = bodyEl.querySelector('#ai-preview-cash');
      const cardInp = bodyEl.querySelector('#ai-preview-card');
      const cashNoteEl = bodyEl.querySelector('#ai-preview-cash-note');
      const cardNoteEl = bodyEl.querySelector('#ai-preview-card-note');
      const tbody = bodyEl.querySelector('#ai-preview-tbody');

      if (dateInp) dateInp.value = day.date;
      if (cashInp) cashInp.value = day.salonCashRaw;
      if (cardInp) cardInp.value = day.salonCardRaw;
      if (cashNoteEl) cashNoteEl.innerHTML = getFinanceSubNoteHTML(day.salonCashBreakdown, day.salonCash);
      if (cardNoteEl) cardNoteEl.innerHTML = getFinanceSubNoteHTML(day.salonCardBreakdown, day.salonCard);
      if (tbody) {
        tbody.innerHTML = buildRowsHTML(day);
        bindTableEvents(bodyEl);
      }
      refreshDayTabsUI(bodyEl);
    }

    function bindDayTabEvents(bodyEl) {
      bodyEl.querySelectorAll('[data-ai-day-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = parseInt(btn.getAttribute('data-ai-day-idx'), 10);
          if (!isNaN(idx) && idx !== activeDayIdx) {
            switchDayTab(idx, bodyEl);
          }
        });
      });
    }

    const firstDay = activeDay();
    const multiDayBannerHTML =
      dayDrafts.length > 1
        ? '<div class="banner banner-info mb-2" style="border-radius:8px">' +
          '  <span>📅 Phát hiện <strong>' +
          dayDrafts.length +
          ' ngày</strong> trên cùng ảnh sổ. Bấm từng tab ngày bên dưới để kiểm tra/sửa; khi bấm <strong>Xác nhận &amp; Lưu</strong>, toàn bộ các ngày sẽ được lưu đúng vào từng ngày tương ứng.</span>' +
          '</div>'
        : '';

    const hasPreviewImg = Boolean(scanResult && scanResult.previewUrl);
    const previewImgBlockHTML = hasPreviewImg
      ? '  <div>' +
        '    <img src="' + scanResult.previewUrl + '" alt="Ảnh sổ đã quét" class="ai-thumb ai-thumb-zoomable" title="Bấm để phóng to / thu nhỏ ảnh sổ" />' +
        '    <div class="small text-muted mt-1">' +
        (scanResult.summaryNote
          ? utils.escapeHTML(scanResult.summaryNote)
          : 'Bấm vào ảnh để phóng to đối chiếu trực tiếp.') +
        '</div>' +
        '  </div>'
      : '';

    openModal({
      title: '📋 Bảng xem trước kết quả quét ảnh sổ (Kiểm tra trước khi lưu)',
      xlarge: true,
      bodyHTML:
        multiDayBannerHTML +
        buildDayTabsHTML() +
        '<div class="' + (hasPreviewImg ? 'grid grid-2' : '') + '" style="flex-shrink:0">' +
        previewImgBlockHTML +
        '  <div>' +
        '    <div class="form-group mb-2">' +
        '      <label class="form-label">Ngày áp dụng khi lưu *</label>' +
        '      <input id="ai-preview-date" class="input" type="date" value="' + utils.escapeHTML(firstDay.date) + '" />' +
        '    </div>' +
        '    <div class="ai-preview-finance-grid mb-2">' +
        '      <div class="form-group">' +
        '        <label class="form-label" for="ai-preview-cash">💵 Tiền mặt (TM)</label>' +
        '        <input id="ai-preview-cash" class="input input-money" type="text" inputmode="numeric" placeholder="0" value="' +
        utils.escapeHTML(firstDay.salonCashRaw) +
        '" />' +
        '        <div id="ai-preview-cash-note" class="ai-preview-sub mt-1">' +
        getFinanceSubNoteHTML(firstDay.salonCashBreakdown, firstDay.salonCash) +
        '</div>' +
        '      </div>' +
        '      <div class="form-group">' +
        '        <label class="form-label" for="ai-preview-card">💳 Tiền thẻ</label>' +
        '        <input id="ai-preview-card" class="input input-money" type="text" inputmode="numeric" placeholder="0" value="' +
        utils.escapeHTML(firstDay.salonCardRaw) +
        '" />' +
        '        <div id="ai-preview-card-note" class="ai-preview-sub mt-1">' +
        getFinanceSubNoteHTML(firstDay.salonCardBreakdown, firstDay.salonCard) +
        '</div>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</div>' +
        '<div id="ai-preview-tbody" class="ai-preview-list">' +
        buildRowsHTML(firstDay) +
        '</div>',
      buttons: [
        { label: 'Hủy bỏ', className: 'btn-outline' },
        {
          label: '✅ Xác nhận & Lưu',
          className: 'btn-primary',
          onClick: async function (close, bodyEl) {
            const preparedDays = [];
            let hasAnyDataToSave = false;

            for (let dIdx = 0; dIdx < dayDrafts.length; dIdx++) {
              const d = dayDrafts[dIdx];
              if (!utils.parseISODate(d.date)) {
                switchDayTab(dIdx, bodyEl);
                utils.showToast('Ngày áp dụng không hợp lệ.', 'warning');
                return;
              }

              const cashRaw = String(d.salonCashRaw || '').trim();
              const cardRaw = String(d.salonCardRaw || '').trim();

              let salonCash = null;
              if (cashRaw !== '') {
                const pCash = utils.parsePLN(cashRaw, false);
                if (isNaN(pCash)) {
                  switchDayTab(dIdx, bodyEl);
                  const cashInp = bodyEl.querySelector('#ai-preview-cash');
                  utils.showToast('Tiền mặt (TM) không hợp lệ.', 'warning');
                  if (cashInp) cashInp.focus();
                  return;
                }
                salonCash = pCash > 0 ? pCash : null;
              }

              let salonCard = null;
              if (cardRaw !== '') {
                const pCard = utils.parsePLN(cardRaw, false);
                if (isNaN(pCard)) {
                  switchDayTab(dIdx, bodyEl);
                  const cardInp = bodyEl.querySelector('#ai-preview-card');
                  utils.showToast('Tiền thẻ (Thẻ) không hợp lệ.', 'warning');
                  if (cardInp) cardInp.focus();
                  return;
                }
                salonCard = pCard > 0 ? pCard : null;
              }

              const selected = [];
              for (let rIdx = 0; rIdx < d.rows.length; rIdx++) {
                const r = d.rows[rIdx];
                if (!r.checked) continue;
                if (!r.employeeId) {
                  switchDayTab(dIdx, bodyEl);
                  utils.showToast('Có dòng đã chọn nhưng chưa khớp nhân viên. Hãy chọn tên nhân viên hoặc bỏ tick.', 'warning');
                  return;
                }
                const empObj = getEmployee(r.employeeId);
                const empName = empObj ? empObj.name : r.rawNameInImage || '';
                const revRaw = String(r.revRaw || '').trim();
                const revVal = r.isOffDay ? null : revRaw === '' ? 0 : utils.parsePLN(revRaw, false);
                if (!r.isOffDay && revRaw !== '' && isNaN(revVal)) {
                  switchDayTab(dIdx, bodyEl);
                  utils.showToast('Doanh thu không hợp lệ ở dòng nhân viên ' + empName, 'warning');
                  return;
                }
                const tipRaw = String(r.tipRaw || '').trim();
                const tipVal = tipRaw === '' ? 0 : utils.parsePLN(tipRaw, false);
                if (tipRaw !== '' && isNaN(tipVal)) {
                  switchDayTab(dIdx, bodyEl);
                  utils.showToast('Tiền tip không hợp lệ ở dòng nhân viên ' + empName, 'warning');
                  return;
                }
                const advRaw = String(r.advRaw || '').trim();
                const advVal = advRaw === '' ? 0 : utils.parsePLN(advRaw, false);
                if (advRaw !== '' && isNaN(advVal)) {
                  switchDayTab(dIdx, bodyEl);
                  utils.showToast('Tạm ứng không hợp lệ ở dòng nhân viên ' + empName, 'warning');
                  return;
                }
                selected.push({
                  employeeId: r.employeeId,
                  isOffDay: r.isOffDay,
                  revenue: revVal,
                  tip: tipVal,
                  advance: advVal,
                  note: String(r.note || '').trim()
                });
              }

              const dayHasData =
                selected.length > 0 ||
                salonCash !== null ||
                salonCard !== null ||
                d.cashUserEdited ||
                d.cardUserEdited;

              if (dayHasData) {
                hasAnyDataToSave = true;
                preparedDays.push({
                  targetDate: d.date,
                  selected: selected,
                  salonFinance: {
                    cash: salonCash,
                    card: salonCard,
                    cashExplicit: salonCash !== null || d.cashUserEdited,
                    cardExplicit: salonCard !== null || d.cardUserEdited
                  }
                });
              }
            }

            if (!hasAnyDataToSave) {
              utils.showToast('Chưa chọn dòng nào hoặc nhập TM/Thẻ để lưu.', 'warning');
              return;
            }

            close();
            await commitAIImportedDays(preparedDays);
          }
        }
      ],
      onMount: function (bodyEl) {
        bindDayTabEvents(bodyEl);
        bindTableEvents(bodyEl);
        const cashInp = bodyEl.querySelector('#ai-preview-cash');
        const cardInp = bodyEl.querySelector('#ai-preview-card');
        if (cashInp) {
          utils.attachMoneyInputBehavior(cashInp);
          cashInp.addEventListener('input', function () {
            const day = activeDay();
            day.cashUserEdited = true;
            day.salonCashRaw = cashInp.value;
            const p = utils.parsePLN(cashInp.value.trim(), false);
            if (!isNaN(p)) day.salonCash = p;
          });
        }
        if (cardInp) {
          utils.attachMoneyInputBehavior(cardInp);
          cardInp.addEventListener('input', function () {
            const day = activeDay();
            day.cardUserEdited = true;
            day.salonCardRaw = cardInp.value;
            const p = utils.parsePLN(cardInp.value.trim(), false);
            if (!isNaN(p)) day.salonCard = p;
          });
        }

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
            const day = activeDay();
            day.date = dateInp.value;
            if (utils.parseISODate(dateInp.value)) {
              tbody.innerHTML = buildRowsHTML(day);
              bindTableEvents(bodyEl);
              refreshDayTabsUI(bodyEl);
            }
          });
        }
      }
    });
  }

  async function commitAIImportedDays(preparedDays) {
    if (!Array.isArray(preparedDays) || !preparedDays.length) return;
    if (preparedDays.length === 1) {
      const only = preparedDays[0];
      await commitAIImportedRows(only.targetDate, only.selected, only.salonFinance);
      return;
    }

    let totalRows = 0;
    let totalFinanceDays = 0;
    const savedDates = [];

    for (let i = 0; i < preparedDays.length; i++) {
      const item = preparedDays[i];
      const res = await commitAIImportedRows(item.targetDate, item.selected, item.salonFinance, {
        skipRender: true,
        silentToast: true
      });
      if (res && (res.savedCount > 0 || res.financeSaved)) {
        totalRows += res.savedCount || 0;
        if (res.financeSaved) totalFinanceDays++;
        savedDates.push(item.targetDate);
      }
    }

    if (savedDates.length > 0) {
      uiState.dailyDate = savedDates[savedDates.length - 1];
      const dateLabels = savedDates.map(function (d) { return utils.formatDateVN(d); }).join(', ');
      utils.showToast(
        'Đã lưu ' +
          savedDates.length +
          ' ngày (' +
          dateLabels +
          '): ' +
          totalRows +
          ' dòng nhân viên' +
          (totalFinanceDays > 0 ? ' & TM/Thẻ Salon.' : '.'),
        'success'
      );
    }
    renderAll();
  }

  async function commitAIImportedRows(targetDate, rows, salonFinance, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const activeEmpIdSet = new Set(getActiveEmployees().map(function (e) { return e.id; }));
    let savedCount = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row.employeeId || !activeEmpIdSet.has(row.employeeId)) continue;
      const emp = getEmployee(row.employeeId);
      if (!emp || emp.isHidden) continue;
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
              delete t.salonClosedAuto;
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
            removeSalonClosedOverride(st, targetDate, emp.id);
          } else {
            if (existing) {
              const t = st.dailyEntries.find(function (x) { return x.id === existing.id; });
              t.isOffDay = false;
              delete t.salonClosedAuto;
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
            if (Array.isArray(st.salonClosedDays) && st.salonClosedDays.indexOf(targetDate) !== -1) {
              addSalonClosedOverride(st, targetDate, emp.id);
              autoOpenSalonIfClosed(st, targetDate);
            }
            addHolidayOffOverride(st, targetDate, emp.id);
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

    let financeSaved = false;
    if (
      salonFinance &&
      (salonFinance.cash !== null ||
        salonFinance.card !== null ||
        salonFinance.cashExplicit ||
        salonFinance.cardExplicit)
    ) {
      const prevFin = getSalonDayFinance(targetDate);
      const nextCash = salonFinance.cashExplicit
        ? salonFinance.cash
        : salonFinance.cash !== null
        ? salonFinance.cash
        : prevFin.cash;
      const nextCard = salonFinance.cardExplicit
        ? salonFinance.card
        : salonFinance.card !== null
        ? salonFinance.card
        : prevFin.card;
      if (nextCash !== prevFin.cash || nextCard !== prevFin.card) {
        storage.commitMutation(state, {
          action: prevFin.cash !== null || prevFin.card !== null ? 'EDIT' : 'ADD',
          entityType: 'salonFinance',
          entityId: 'sal_fin_' + targetDate,
          employeeId: '',
          employeeName: 'Salon',
          date: targetDate,
          oldValue: prevFin,
          newValue: {
            cash: nextCash,
            card: nextCard,
            cashCollected: Boolean(prevFin.cashCollected && nextCash !== null)
          },
          reason: 'Cập nhật TM & Thẻ từ quét ảnh sổ AI',
          description:
            'Cập nhật TM/Thẻ ngày ' +
            utils.formatDateVN(targetDate) +
            ' từ ảnh sổ (TM: ' +
            (nextCash !== null ? utils.formatPLN(nextCash) : '0') +
            ', Thẻ: ' +
            (nextCard !== null ? utils.formatPLN(nextCard) : '0') +
            ')',
          mutate: function (st) {
            st.salonDailyFinance =
              st.salonDailyFinance && typeof st.salonDailyFinance === 'object'
                ? st.salonDailyFinance
                : {};
            const prevRec = st.salonDailyFinance[targetDate] || {};
            const keepCollected = reconcileCashCollectionOnCashChange(st, targetDate, prevRec, nextCash);
            if (nextCash === null && nextCard === null) {
              delete st.salonDailyFinance[targetDate];
            } else {
              st.salonDailyFinance[targetDate] = {
                cash: nextCash,
                card: nextCard,
                cashCollected: keepCollected,
                cashCollectionId: keepCollected ? prevRec.cashCollectionId || null : null
              };
            }
          }
        });
        financeSaved = true;
      }
    }

    if (!options.silentToast) {
      uiState.dailyDate = targetDate;
      if (savedCount > 0 && financeSaved) {
        utils.showToast(
          'Đã lưu ' + savedCount + ' dòng nhân viên & cập nhật TM/Thẻ ngày ' + utils.formatDateVN(targetDate),
          'success'
        );
      } else if (savedCount > 0) {
        utils.showToast('Đã lưu ' + savedCount + ' dòng từ ảnh sổ vào ngày ' + utils.formatDateVN(targetDate), 'success');
      } else if (financeSaved) {
        utils.showToast('Đã cập nhật TM/Thẻ ngày ' + utils.formatDateVN(targetDate) + ' từ ảnh sổ.', 'success');
      }
    }
    if (!options.skipRender) {
      renderAll();
    }
    return { savedCount: savedCount, financeSaved: financeSaved };
  }

  /* =========================================================
     SETTINGS: FLEXIBLE EMPLOYEES, JSON RESTORE, RESET, UNDO
     ========================================================= */
  function refreshEmployeeSettingsOrderUI() {
    const tbody = document.getElementById('settings-emp-tbody');
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll('[data-emp-setting-row]'));
    rows.forEach(function (row, idx) {
      const numEl = row.querySelector('.emp-order-num');
      if (numEl) numEl.textContent = String(idx + 1);
      const upBtn = row.querySelector('[data-action="move-emp-up"]');
      const downBtn = row.querySelector('[data-action="move-emp-down"]');
      if (upBtn) upBtn.disabled = idx === 0;
      if (downBtn) downBtn.disabled = idx === rows.length - 1;
    });
  }

  function handleMoveEmployeeRow(empId, direction) {
    const tbody = document.getElementById('settings-emp-tbody');
    if (!tbody) return;
    const row = tbody.querySelector('[data-emp-setting-row="' + empId + '"]');
    if (!row) return;
    if (direction < 0 && row.previousElementSibling) {
      tbody.insertBefore(row, row.previousElementSibling);
    } else if (direction > 0 && row.nextElementSibling) {
      tbody.insertBefore(row.nextElementSibling, row);
    } else {
      return;
    }
    refreshEmployeeSettingsOrderUI();
    row.classList.remove('emp-row-moved');
    void row.offsetWidth;
    row.classList.add('emp-row-moved');
  }

  function openEmpConfigNoteModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const currentNote = typeof emp.note === 'string' ? emp.note : '';
    openModal({
      title: '📝 Ghi chú nhân viên — ' + utils.escapeHTML(emp.name || ''),
      bodyHTML:
        '<div class="form-group mb-0">' +
        '  <label class="form-label" for="emp-cfg-note-textarea">Nội dung ghi chú (chỉ quản lý xem)</label>' +
        '  <textarea id="emp-cfg-note-textarea" class="input emp-note-modal-textarea" rows="5" placeholder="Nhập ghi chú về nhân viên...">' +
        utils.escapeHTML(currentNote) +
        '</textarea>' +
        '</div>',
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: '💾 Lưu',
          className: 'btn-primary',
          onClick: function (close, bodyEl) {
            const ta = bodyEl.querySelector('#emp-cfg-note-textarea');
            const nextNote = ta ? ta.value.trim() : '';
            storage.commitMutation(state, {
              action: 'CONFIG',
              entityType: 'employeeNote',
              entityId: emp.id,
              employeeId: emp.id,
              employeeName: emp.name || '',
              date: '',
              oldValue: { note: currentNote },
              newValue: { note: nextNote },
              reason: 'Cập nhật ghi chú hồ sơ nhân viên',
              description: 'Cập nhật ghi chú hồ sơ ' + (emp.name || ''),
              mutate: function (st) {
                const target = (st.employees || []).find(function (x) { return x && x.id === emp.id; });
                if (target) target.note = nextNote;
              }
            });
            close();
            renderEmployees();
            utils.showToast('Đã lưu ghi chú cho ' + (emp.name || 'nhân viên') + '.', 'success');
          }
        }
      ],
      onMount: function (bodyEl) {
        const ta = bodyEl.querySelector('#emp-cfg-note-textarea');
        if (ta) ta.focus();
      }
    });
  }

  async function handleSaveEmployeeSettingsDetail(empId, triggerBtn) {
    if (getSuperAdminInspectFlags().isLockedReadOnly) {
      utils.showToast('Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để thao tác.', 'warning');
      return;
    }
    const emp = getEmployee(empId);
    if (!emp) return;
    const nameEl = document.getElementById('emp-cfg-name');
    const phoneEl = document.getElementById('emp-cfg-phone');
    const baseEl = document.getElementById('emp-cfg-base-salary');
    const zusSalonEl = document.getElementById('emp-cfg-zus-salon');
    const zusEmpEl = document.getElementById('emp-cfg-zus-employee');
    const startEl = document.getElementById('emp-cfg-period-start');
    const endEl = document.getElementById('emp-cfg-period-end');
    const startWorkEl = document.getElementById('emp-cfg-start-work-date');
    const sundaysOffEl = document.getElementById('emp-cfg-sundays-off');
    const workStartEl = document.getElementById('emp-cfg-work-start');
    const workEndEl = document.getElementById('emp-cfg-work-end');
    const emailEl = document.getElementById('emp-cfg-email');
    const codeEl = document.getElementById('emp-cfg-access-code');

    const name = nameEl ? nameEl.value.trim() : '';
    const phone = phoneEl ? phoneEl.value.trim() : '';
    const baseRaw = baseEl ? baseEl.value.trim() : '';
    const baseSalary = baseRaw === '' ? 0 : utils.parsePLN(baseRaw, false);
    const zusSalonRaw = zusSalonEl ? zusSalonEl.value.trim() : '';
    const zusSalon = zusSalonRaw === '' ? 0 : utils.parsePLN(zusSalonRaw, false);
    const zusEmpRaw = zusEmpEl ? zusEmpEl.value.trim() : '';
    const zusEmployee = zusEmpRaw === '' ? 0 : utils.parsePLN(zusEmpRaw, false);
    const periodStart = startEl ? startEl.value : '';
    const periodEnd = endEl ? endEl.value : '';
    const startWorkDate = startWorkEl ? startWorkEl.value : '';
    const sundaysOffRaw = sundaysOffEl ? String(sundaysOffEl.value || '').trim() : '';
    const allowedSundaysOff =
      sundaysOffRaw === ''
        ? (emp.allowedSundaysOff !== undefined &&
          emp.allowedSundaysOff !== null &&
          Number.isFinite(Number(emp.allowedSundaysOff))
            ? Math.max(0, Math.trunc(Number(emp.allowedSundaysOff)))
            : 2)
        : Math.trunc(Number(sundaysOffRaw));
    const emailVal = emailEl ? emailEl.value.trim().toLowerCase() : '';
    const codeVal = codeEl ? codeEl.value.trim() : String(emp.accessCode || '');
    const workStartTime = normalizeTimeHHMM(workStartEl && workStartEl.value);
    const workEndTime = normalizeTimeHHMM(workEndEl && workEndEl.value);

    if (!name) {
      utils.showToast('Tên nhân viên không được để trống.', 'warning');
      if (nameEl) nameEl.focus();
      return;
    }
    if (isNaN(baseSalary) || baseSalary < 0) {
      utils.showToast('Lương cứng của ' + name + ' phải là số nguyên không âm.', 'warning');
      if (baseEl) baseEl.focus();
      return;
    }
    if (isNaN(zusSalon) || zusSalon < 0) {
      utils.showToast('Tiền Salon hỗ trợ phải là số nguyên không âm.', 'warning');
      if (zusSalonEl) zusSalonEl.focus();
      return;
    }
    if (isNaN(zusEmployee) || zusEmployee < 0) {
      utils.showToast('Tiền nhân viên đóng phải là số nguyên không âm.', 'warning');
      if (zusEmpEl) zusEmpEl.focus();
      return;
    }
    if (!utils.parseISODate(periodStart) || !utils.parseISODate(periodEnd) || periodStart > periodEnd) {
      utils.showToast('Kỳ tính lương (Từ ngày – Đến ngày) không hợp lệ.', 'warning');
      return;
    }
    if (startWorkDate && !utils.parseISODate(startWorkDate)) {
      utils.showToast('Ngày bắt đầu làm việc không hợp lệ.', 'warning');
      return;
    }
    if (!Number.isFinite(allowedSundaysOff) || allowedSundaysOff < 0 || allowedSundaysOff > 6) {
      utils.showToast('Số ngày Chủ nhật được nghỉ phải từ 0 đến 6.', 'warning');
      if (sundaysOffEl) sundaysOffEl.focus();
      return;
    }
    if (emailVal && emailVal.indexOf('@') === -1) {
      utils.showToast('Email nhân viên không hợp lệ.', 'warning');
      if (emailEl) emailEl.focus();
      return;
    }

    const startDayNum = parseInt((periodStart || '').slice(8, 10), 10);
    const cycleDay = Number.isFinite(startDayNum) ? Math.max(1, Math.min(28, startDayNum)) : emp.cycleDay || 1;
    const finalCode = /^\d{6}$/.test(codeVal)
      ? codeVal
      : (App.supabaseSync ? App.supabaseSync.generate6DigitCode() : String(Math.floor(100000 + Math.random() * 900000)));

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employee',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: name,
      date: '',
      oldValue: Object.assign({}, emp),
      newValue: Object.assign({}, emp, {
        name: name,
        phone: phone,
        baseSalary: baseSalary,
        zusSalon: zusSalon,
        zusEmployee: zusEmployee,
        periodStart: periodStart,
        periodEnd: periodEnd,
        startWorkDate: startWorkDate,
        allowedSundaysOff: allowedSundaysOff,
        workStartTime: workStartTime,
        workEndTime: workEndTime,
        cycleDay: cycleDay,
        email: emailVal,
        accessCode: finalCode
      }),
      reason: 'Cập nhật chi tiết hồ sơ nhân viên',
      description: 'Lưu cài đặt nhân viên ' + name,
      mutate: function (st) {
        const target = (st.employees || []).find(function (x) { return x && x.id === emp.id; });
        if (!target) return;
        target.name = name;
        target.phone = phone;
        target.baseSalary = baseSalary;
        target.zusSalon = zusSalon;
        target.zusEmployee = zusEmployee;
        target.periodStart = periodStart;
        target.periodEnd = periodEnd;
        target.startWorkDate = startWorkDate;
        target.allowedSundaysOff = allowedSundaysOff;
        target.workStartTime = workStartTime;
        target.workEndTime = workEndTime;
        target.cycleDay = cycleDay;
        target.email = emailVal;
        target.accessCode = finalCode;

        // 2-way sync Ô 2 ("Nhân viên") -> state.zus for the active payroll period (only if period is NOT locked)
        const isLockedActive = calc.findOverlappingLockedPeriod(emp.id, periodStart, periodEnd, st.closedPeriods);
        if (!isLockedActive) {
          const zusLabelNow = calc.getZusLabel(st);
          const existingPeriodZus = (st.zus || []).filter(function (z) {
            return z && z.employeeId === emp.id && utils.isDateInRange(z.date, periodStart, periodEnd);
          });
          const existingNoteObj = existingPeriodZus.find(function (z) { return z && z.note; });
          const preservedNote = existingNoteObj ? existingNoteObj.note : '';
          st.zus = (st.zus || []).filter(function (z) {
            return !(z && z.employeeId === emp.id && utils.isDateInRange(z.date, periodStart, periodEnd));
          });
          if (zusEmployee > 0) {
            st.zus.push({
              id: utils.genId('zus'),
              employeeId: emp.id,
              date: periodEnd,
              amount: zusEmployee,
              reason: zusLabelNow,
              note: preservedNote,
              periodKey: periodStart + '|' + periodEnd
            });
          }
        }
      }
    });

    if (emailVal && App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'owner') {
      if (triggerBtn) triggerBtn.disabled = true;
      const res = await App.supabaseSync.provisionStaffAccess(getEmployee(emp.id) || emp, finalCode);
      if (triggerBtn) triggerBtn.disabled = false;
      const updatedEmp = getEmployee(emp.id);
      if (res && res.ok) {
        if (updatedEmp) updatedEmp.codeVersion = res.codeVersion;
        storage.saveStateRaw(state);
        utils.showToast('Đã lưu thông tin & đồng bộ mã kích hoạt cho ' + name + '!', 'success');
      } else {
        utils.showToast((res && res.error) || 'Đã lưu thông tin nhân viên (chưa đồng bộ được tài khoản).', 'warning');
      }
    } else {
      utils.showToast('Đã lưu thông tin nhân viên ' + name + '!', 'success');
    }
    renderAll();
  }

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
      const startDayNum = parseInt((periodStart || '').slice(8, 10), 10);
      const cycleDay = Number.isFinite(startDayNum)
        ? Math.max(1, Math.min(28, startDayNum))
        : prevEmp.cycleDay || 1;

      if (!name) {
        utils.showToast('Tên nhân viên thứ ' + (i + 1) + ' không được để trống.', 'warning');
        return;
      }
      if (isNaN(baseSalary) || baseSalary < 0) {
        utils.showToast('Lương cứng của ' + name + ' phải là số nguyên không âm.', 'warning');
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
        isHidden: false
      });
    }

    const resignedPreserved = (state.employees || []).filter(function (e) {
      return Boolean(e.isHidden);
    });
    const finalEmployees = updated.concat(resignedPreserved);

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employees',
      entityId: 'all',
      employeeId: '',
      employeeName: updated.length + ' nhân viên',
      date: '',
      oldValue: state.employees,
      newValue: finalEmployees,
      reason: 'Cập nhật cấu hình danh sách nhân viên',
      description: 'Cập nhật tên, lương cứng và kỳ tính lương (' + updated.length + ' nhân viên)',
      mutate: function (st) {
        st.employees = finalEmployees;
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
        '  <label class="form-label">Lương cứng tối thiểu *</label>' +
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
              err.textContent = 'Lương cứng phải là số nguyên không âm.';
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
        const startEl = bodyEl.querySelector('#new-emp-start');
        const endEl = bodyEl.querySelector('#new-emp-end');
        if (startEl && endEl) {
          startEl.addEventListener('change', function () {
            if (utils.parseISODate(startEl.value)) {
              endEl.value = utils.addMonthsISO(startEl.value, 1);
            }
          });
        }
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

  function openResignedEmployeeInfoModal(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;
    const baseSal = Math.max(0, Math.trunc(Number(emp.baseSalary) || 0));
    const periodText =
      (emp.periodStart ? utils.formatDateVN(emp.periodStart) : '—') +
      ' – ' +
      (emp.periodEnd ? utils.formatDateVN(emp.periodEnd) : '—');
    const startWorkText = emp.startWorkDate ? utils.formatDateVN(emp.startWorkDate) : 'Chưa cập nhật';
    const phoneText = emp.phone && String(emp.phone).trim() ? String(emp.phone).trim() : 'Chưa cập nhật';
    const noteText = typeof emp.note === 'string' && emp.note.trim() ? emp.note.trim() : 'Chưa có ghi chú.';

    openModal({
      title: '👤 Thông tin nhân viên nghỉ việc — ' + utils.escapeHTML(emp.name || ''),
      large: true,
      bodyHTML:
        '<div class="payslip-summary-box mb-2">' +
        '  <div class="fw-bold mb-1">1. Thông tin cơ bản</div>' +
        '  <div class="emp-portal-profile-grid">' +
        '    <div class="summary-line"><span>Tên nhân viên</span><strong>' + utils.escapeHTML(emp.name || '') + '</strong></div>' +
        '    <div class="summary-line"><span>Điện thoại</span><strong>' + utils.escapeHTML(phoneText) + '</strong></div>' +
        '    <div class="summary-line"><span>Lương cứng (Đã khóa)</span><strong class="money">' + utils.formatPLN(baseSal, true) + '</strong></div>' +
        '    <div class="summary-line"><span>Từ ngày – Đến ngày</span><strong>' + utils.escapeHTML(periodText) + '</strong></div>' +
        '    <div class="summary-line"><span>Ngày bắt đầu làm việc</span><strong>' + utils.escapeHTML(startWorkText) + '</strong></div>' +
        '  </div>' +
        '</div>' +
        '<div class="payslip-summary-box mb-2">' +
        '  <div class="fw-bold mb-1">2. Ghi chú</div>' +
        '  <div class="small" style="white-space:pre-wrap">' + utils.escapeHTML(noteText) + '</div>' +
        '</div>' +
        '<div class="payslip-summary-box mb-2">' +
        '  <div class="fw-bold mb-1">3. Lịch sử đánh giá (tối đa 12 tháng gần nhất)</div>' +
        buildEmployeeMonthlyRatingsGridHTML(emp.id) +
        '</div>' +
        '<div class="payslip-summary-box">' +
        '  <div class="fw-bold mb-1">4. Lịch sử lương (chưa trừ ZUS)</div>' +
        buildEmployeeSalaryHistoryHTML(emp) +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-primary' }]
    });
  }

  function handleDeleteEmployeePickerModal() {
    const workingEmps = (state.employees || []).filter(function (e) { return !e.isHidden; });
    if (workingEmps.length <= 1) {
      utils.showToast('Không thể chuyển nhân viên đang làm cuối cùng sang nghỉ việc.', 'warning');
      return;
    }
    let selectedId = workingEmps[0].id;
    openModal({
      title: '🗑️ Chuyển nhân viên sang Nghỉ việc',
      bodyHTML:
        '<p class="small text-muted" style="margin:0 0 10px">Chọn nhân viên cần cho nghỉ việc. Toàn bộ dữ liệu doanh thu, tip, thưởng/phạt, tạm ứng, lịch salon và các kỳ trước đó <strong>vẫn được giữ nguyên</strong> trong mục <strong>Nhân viên nghỉ việc</strong>.</p>' +
        '<div class="form-group mb-0">' +
        '  <label class="form-label">Danh sách nhân viên đang làm việc (' + workingEmps.length + ' người) *</label>' +
        '  <div id="delete-emp-picker-list" class="emp-delete-picker-list">' +
        workingEmps
          .map(function (e, idx) {
            const checked = idx === 0;
            return (
              '<label class="emp-delete-picker-item' + (checked ? ' is-selected' : '') + '">' +
              '  <input type="radio" name="delete-emp-radio" value="' + utils.escapeHTML(e.id) + '"' + (checked ? ' checked' : '') + ' />' +
              '  <span class="emp-delete-picker-name">' + (idx + 1) + '. ' + utils.escapeHTML(e.name || 'Nhân viên') + '</span>' +
              '</label>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>',
      onMount: function (bodyEl) {
        const listEl = bodyEl.querySelector('#delete-emp-picker-list');
        if (!listEl) return;
        listEl.addEventListener('change', function (ev) {
          const inp = ev.target;
          if (!inp || inp.name !== 'delete-emp-radio') return;
          selectedId = inp.value || '';
          listEl.querySelectorAll('.emp-delete-picker-item').forEach(function (lbl) {
            lbl.classList.remove('is-selected');
          });
          const parentLbl = inp.closest('.emp-delete-picker-item');
          if (parentLbl) parentLbl.classList.add('is-selected');
        });
      },
      buttons: [
        { label: 'Hủy', className: 'btn-outline' },
        {
          label: 'Chuyển sang Nghỉ việc',
          className: 'btn-danger',
          onClick: function (close, bodyEl) {
            const checkedInp = bodyEl.querySelector('input[name="delete-emp-radio"]:checked');
            const targetId = checkedInp ? checkedInp.value : selectedId;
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
    if (!emp || emp.isHidden) return;
    const workingEmps = (state.employees || []).filter(function (e) { return !e.isHidden; });
    if (workingEmps.length <= 1) {
      utils.showToast('Không thể chuyển nhân viên đang làm cuối cùng sang nghỉ việc.', 'warning');
      return;
    }

    const conf = await askConfirm({
      title: 'Chuyển nhân viên sang mục "Nhân viên nghỉ việc"',
      message:
        'Bạn muốn chuyển "' +
        emp.name +
        '" sang danh sách Nhân viên nghỉ việc? Toàn bộ lịch sử doanh thu, tip, tạm ứng, đánh giá và báo cáo salon trước đây vẫn được bảo toàn nguyên vẹn; bạn có thể Khôi phục hoặc Xóa vĩnh viễn sau đó.',
      requireReason: false,
      confirmLabel: '🚪 Chuyển sang Nghỉ việc',
      confirmClass: 'btn-danger'
    });
    if (!conf.confirmed) return;

    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employee',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: emp.name,
      date: '',
      oldValue: { isHidden: false },
      newValue: { isHidden: true },
      reason: 'Chuyển nhân viên sang mục Nghỉ việc',
      description: 'Chuyển ' + emp.name + ' sang mục Nhân viên nghỉ việc (bảo toàn số liệu lịch sử)',
      mutate: function (st) {
        const target = (st.employees || []).find(function (x) { return x.id === empId; });
        if (target) {
          target.isHidden = true;
          target.resignedAt = new Date().toISOString();
        }
      }
    });

    const nextActive = getActiveEmployees();
    const fallbackId = nextActive.length ? nextActive[0].id : '';
    if (uiState.dailySelectedEmpId === empId) uiState.dailySelectedEmpId = fallbackId;
    if (uiState.compareEmployeeId === empId) uiState.compareEmployeeId = fallbackId;
    if (uiState.payslipEmployeeFilter === empId) uiState.payslipEmployeeFilter = 'all';

    utils.showToast('Đã chuyển "' + emp.name + '" vào mục Nhân viên nghỉ việc (đã khóa chỉnh lương).', 'info', 4000);
    renderAll();
  }

  async function handleRestoreResignedEmployee(empId) {
    const emp = getEmployee(empId);
    if (!emp || !emp.isHidden) return;
    const conf = await askConfirm({
      title: '↩️ Xác nhận khôi phục nhân viên',
      message: 'Khôi phục "' + (emp.name || 'nhân viên') + '" quay lại danh sách nhân viên đang làm việc?',
      confirmLabel: '↩️ Khôi phục',
      confirmClass: 'btn-primary'
    });
    if (!conf || !conf.confirmed) return;
    storage.commitMutation(state, {
      action: 'CONFIG',
      entityType: 'employee',
      entityId: emp.id,
      employeeId: emp.id,
      employeeName: emp.name,
      date: '',
      oldValue: { isHidden: true },
      newValue: { isHidden: false },
      reason: 'Khôi phục nhân viên nghỉ việc quay lại làm việc',
      description: 'Khôi phục ' + emp.name + ' quay lại danh sách đang làm việc',
      mutate: function (st) {
        const target = (st.employees || []).find(function (x) { return x.id === empId; });
        if (target) {
          target.isHidden = false;
          delete target.resignedAt;
        }
      }
    });
    utils.showToast('Đã khôi phục "' + emp.name + '" quay lại danh sách đang làm việc.', 'success', 3200);
    renderAll();
  }

  async function handlePermanentDeleteEmployee(empId) {
    const emp = getEmployee(empId);
    if (!emp) return;

    const empDaily = (state.dailyEntries || []).filter(function (x) { return x.employeeId === empId; });
    const empAdvances = (state.advances || []).filter(function (x) { return x.employeeId === empId; });
    const empRatings = (state.ratings || []).filter(function (x) { return x.employeeId === empId; });
    const empBonuses = (state.bonuses || []).filter(function (x) { return x.employeeId === empId; });
    const empPenalties = (state.penalties || []).filter(function (x) { return x.employeeId === empId; });
    const empClosed = (state.closedPeriods || []).filter(function (x) { return x.employeeId === empId; });
    const totalLinkedRecords =
      empDaily.length + empAdvances.length + empRatings.length + empBonuses.length + empPenalties.length + empClosed.length;

    const conf = await askConfirm({
      title: '⚠️ Cảnh báo — Xóa vĩnh viễn nhân viên',
      message:
        'Xóa vĩnh viễn sẽ làm mất dữ liệu của "' +
        emp.name +
        '" (' +
        totalLinkedRecords +
        ' bản ghi liên quan) và ảnh hưởng đến thông tin thu chi, báo cáo trước đó. Nên để nguyên để bảo toàn số liệu. Bạn có chắc chắn muốn xóa vĩnh viễn?',
      requireReason: false,
      confirmLabel: '🗑️ Xác nhận xóa vĩnh viễn',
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
        }
      },
      newValue: null,
      reason: 'Xóa vĩnh viễn nhân viên nghỉ việc',
      description: 'Xóa vĩnh viễn ' + emp.name + ' và ' + totalLinkedRecords + ' bản ghi liên quan',
      mutate: function (st) {
        st.employees = st.employees.filter(function (x) { return x.id !== empId; });
        st.dailyEntries = (st.dailyEntries || []).filter(function (x) { return x.employeeId !== empId; });
        st.bonuses = (st.bonuses || []).filter(function (x) { return x.employeeId !== empId; });
        st.penalties = (st.penalties || []).filter(function (x) { return x.employeeId !== empId; });
        st.advances = (st.advances || []).filter(function (x) { return x.employeeId !== empId; });
        st.ratings = (st.ratings || []).filter(function (x) { return x.employeeId !== empId; });
        st.closedPeriods = (st.closedPeriods || []).filter(function (x) { return x.employeeId !== empId; });
        if (st.salonClosedOverrides && typeof st.salonClosedOverrides === 'object') {
          Object.keys(st.salonClosedOverrides).forEach(function (dKey) {
            if (Array.isArray(st.salonClosedOverrides[dKey])) {
              st.salonClosedOverrides[dKey] = st.salonClosedOverrides[dKey].filter(function (id) { return id !== empId; });
            }
          });
        }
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

    if (emp.email && App.supabaseSync && (App.supabaseSync.authState.mode === 'owner' || App.supabaseSync.authState.isAdmin)) {
      App.supabaseSync.deleteStaffAccount({ email: emp.email }).catch(function () {});
    }

    utils.showToast('Đã xóa vĩnh viễn nhân viên "' + emp.name + '" khỏi toàn hệ thống.', 'info', 4000);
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
          {
            appName: 'Salon của tôi',
            roundingMode: 'floor',
            reviewBonusEnabled: true,
            reviewPenaltyCountMode: 'all',
            reviewBonusCountMode: 'all',
            reviewMode2Enabled: true,
            goodReviewBonus: 200,
            reviewMode2ExcludeMin: 1,
            reviewMode2ExcludeMax: 3,
            reviewStarRules: calc.getDefaultReviewStarRules(),
            bonusSlotLabels: ['CN 1', 'CN 2', 'CN 3']
          },
          payload.settings || {}
        ),
        employees: payload.employees.map(function (e) {
          return Object.assign({ isHidden: false, cycleDay: 1 }, e);
        }),
        dailyEntries: payload.dailyEntries,
        bonuses: payload.bonuses,
        penalties: payload.penalties,
        advances: payload.advances,
        zus: Array.isArray(payload.zus) ? payload.zus : [],
        ratings: Array.isArray(payload.ratings) ? payload.ratings : [],
        salonClosedDays: Array.isArray(payload.salonClosedDays) ? payload.salonClosedDays : [],
        salonClosedOverrides:
          payload.salonClosedOverrides &&
          typeof payload.salonClosedOverrides === 'object' &&
          !Array.isArray(payload.salonClosedOverrides)
            ? payload.salonClosedOverrides
            : {},
        salonDailyFinance:
          payload.salonDailyFinance &&
          typeof payload.salonDailyFinance === 'object' &&
          !Array.isArray(payload.salonDailyFinance)
            ? payload.salonDailyFinance
            : {},
        salonCashCollections:
          payload.salonCashCollections &&
          typeof payload.salonCashCollections === 'object' &&
          !Array.isArray(payload.salonCashCollections)
            ? payload.salonCashCollections
            : {},
        empTipPayments:
          payload.empTipPayments &&
          typeof payload.empTipPayments === 'object' &&
          !Array.isArray(payload.empTipPayments)
            ? payload.empTipPayments
            : {},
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
      if (typeof storage.syncClosedDaysToEmployees === 'function') {
        storage.syncClosedDaysToEmployees(restored);
      }

      const saved = storage.saveStateRaw(restored);
      if (saved.ok) {
        state = restored;
        uiState.payrollViewPeriod = {};
        uiState.payslipCustomPeriod = null;
        uiState.payslipSnapshotId = 'active';
        uiState.salonCashCollectMode = false;
        uiState.salonCashCollectSelectedDates = [];
        uiState.empTipPayModeEmpId = '';
        uiState.empTipPaySelectedDates = [];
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
    if (App.supabaseSync && typeof App.supabaseSync.checkOwnerLockStatus === 'function') {
      App.supabaseSync.checkOwnerLockStatus();
    }
    const wantsPayslips = tabName === 'payslips';
    const normalized = wantsPayslips ? 'payroll' : tabName;
    const target = VALID_TABS.indexOf(normalized) !== -1 ? normalized : 'overview';
    uiState.activeTab = target;
    saveActiveTab(target);
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === target);
    });
    document.querySelectorAll('.tab-view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + target);
    });
    renderActiveTab();
    if (wantsPayslips) {
      requestAnimationFrame(function () {
        const sec = document.getElementById('payroll-payslips-section');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  function getPortalMonthBounds(ym) {
    const fallbackYM = utils.todayISO().slice(0, 7);
    const clean = /^\d{4}-\d{2}$/.test(String(ym || '')) ? String(ym) : fallbackYM;
    const parts = clean.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const lastDay = new Date(year, month, 0).getDate();
    return {
      ym: clean,
      label: 'Tháng ' + utils.pad2(month) + '/' + year,
      startDate: clean + '-01',
      endDate: clean + '-' + utils.pad2(lastDay)
    };
  }

  function shiftPortalMonth(ym, delta) {
    const bounds = getPortalMonthBounds(ym);
    const parts = bounds.ym.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const dt = new Date(year, month + delta, 1);
    return dt.getFullYear() + '-' + utils.pad2(dt.getMonth() + 1);
  }

  function getWeekdayLabelVN(iso) {
    const dt = utils.parseISODate(iso);
    if (!dt) return '';
    const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return map[dt.getDay()] || '';
  }

  function findLatestEmployeeMonth(emp) {
    const todayYM = utils.todayISO().slice(0, 7);
    if (!emp || !emp.id) return todayYM;
    const todayBounds = getPortalMonthBounds(todayYM);
    if (calc.hasEmployeeDataInPeriod(emp.id, todayBounds.startDate, todayBounds.endDate, state)) {
      return todayYM;
    }
    let latestYM = '';
    const considerDate = function (d) {
      if (typeof d === 'string' && /^\d{4}-\d{2}/.test(d)) {
        const ym = d.slice(0, 7);
        if (!latestYM || ym > latestYM) latestYM = ym;
      }
    };
    ['dailyEntries', 'bonuses', 'penalties', 'advances', 'zus', 'ratings'].forEach(function (key) {
      const arr = state && Array.isArray(state[key]) ? state[key] : [];
      arr.forEach(function (item) {
        if (item && item.employeeId === emp.id) considerDate(item.date);
      });
    });
    (state && Array.isArray(state.closedPeriods) ? state.closedPeriods : []).forEach(function (p) {
      if (p && p.employeeId === emp.id) {
        considerDate(p.endDate || p.startDate);
      }
    });
    if (latestYM) return latestYM;
    if (emp.periodStart && /^\d{4}-\d{2}/.test(emp.periodStart)) {
      return emp.periodStart.slice(0, 7);
    }
    return todayYM;
  }

  function renderEmployeePortal() {
    const portalEl = document.getElementById('view-employee-portal');
    if (!portalEl) return;
    try {
      const allEmps = Array.isArray(state && state.employees) ? state.employees.slice() : [];
      const activeEmps = getActiveEmployees();
      const selectableEmps = activeEmps.length ? activeEmps : allEmps;

      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      const supaUser = supaAuth && supaAuth.session ? supaAuth.session.user : null;
      const supaMeta = (supaUser && supaUser.user_metadata) || {};
      // Role comes ONLY from the verified auth mode (staff_access); user_metadata is user-editable and never trusted.
      const isStaffOnly = Boolean(supaAuth && supaAuth.mode === 'staff');
      const staffEmpId =
        (supaAuth && supaAuth.staffAccess && supaAuth.staffAccess.employee_id) ||
        '';
      const staffEmail = String(
        (supaAuth && supaAuth.staffAccess && supaAuth.staffAccess.email) ||
          (supaUser && supaUser.email) ||
          ''
      )
        .trim()
        .toLowerCase();

      const topActionBtnHTML = isStaffOnly
        ? ''
        : '<button type="button" class="btn btn-primary btn-sm" data-action="exit-employee-portal">← Quay lại giao diện Chủ tiệm</button>';

      if (!selectableEmps.length) {
        portalEl.innerHTML =
          '<div class="emp-portal-topbar">' +
          '  <div class="emp-portal-title-wrap"><h2 class="page-title">👤 Lương của tôi</h2></div>' +
          topActionBtnHTML +
          '</div>' +
          '<div class="card"><p class="text-muted mb-0">Chưa có nhân viên nào trong hệ thống.</p></div>';
        return;
      }

      const matchStaffEmp = function (e) {
        if (!e) return false;
        if (staffEmpId && e.id === staffEmpId) return true;
        if (staffEmail && String(e.email || '').trim().toLowerCase() === staffEmail) return true;
        return false;
      };

      let emp = isStaffOnly
        ? selectableEmps.find(matchStaffEmp) || allEmps.find(matchStaffEmp)
        : selectableEmps.find(function (e) { return e && e.id === uiState.employeePortalEmpId; });
      if (!emp && !isStaffOnly) {
        emp = selectableEmps[0];
      }
      if (!emp) {
        portalEl.innerHTML =
          '<div class="emp-portal-topbar">' +
          '  <div class="emp-portal-title-wrap"><h2 class="page-title">👤 Lương của tôi</h2></div>' +
          topActionBtnHTML +
          '</div>' +
          '<div class="card"><p class="text-muted mb-0">Không tìm thấy hồ sơ nhân viên khớp với tài khoản này.</p></div>';
        return;
      }
      uiState.employeePortalEmpId = emp.id;

      if (!uiState.employeePortalMonth) {
        uiState.employeePortalMonth = utils.todayISO().slice(0, 7);
      }

      const monthInfo = getPortalMonthBounds(uiState.employeePortalMonth);
      uiState.employeePortalMonth = monthInfo.ym;

      const summary = getPeriodSummaryForRange(emp, monthInfo.startDate, monthInfo.endDate);
      if (summary.isSnapshot && (!Array.isArray(summary.dailyBreakdown) || !summary.dailyBreakdown.length)) {
        const liveForBreakdown = calc.calculateEmployeePayroll(emp, monthInfo.startDate, monthInfo.endDate, state);
        summary.dailyBreakdown = Array.isArray(liveForBreakdown.dailyBreakdown) ? liveForBreakdown.dailyBreakdown : [];
      }

      const bonusTotalAll = Math.max(0, (summary.totalBonus || 0) + (summary.reviewBonus || 0));
      const penaltyTotalAll = Math.max(0, (summary.totalPenalty || 0) + (summary.reviewPenalty || 0));
      const advTotal = Math.max(0, summary.totalAdvance || 0);
      const zusTotal = Math.max(0, summary.totalZus || 0);

      const adjustmentLines = [];
      if (advTotal > 0) adjustmentLines.push('Tạm ứng: -' + utils.formatPLN(advTotal, true));
      if (zusTotal > 0) adjustmentLines.push('ZUS: -' + utils.formatPLN(zusTotal, true));
      if (bonusTotalAll > 0) adjustmentLines.push('Thưởng: +' + utils.formatPLN(bonusTotalAll, true));
      if (penaltyTotalAll > 0) adjustmentLines.push('Phạt: -' + utils.formatPLN(penaltyTotalAll, true));

      const adjNet = bonusTotalAll - penaltyTotalAll - advTotal - zusTotal;
      const adjDisplay =
        adjustmentLines.length > 0
          ? utils.formatSignedPLN(adjNet, true)
          : '0';

      const formulaDesc =
        summary.formulaMode === 'split'
          ? 'Chia 50% doanh thu (> ' + utils.formatPLN(summary.splitThreshold || 0, true) + ')'
          : 'Lương cơ bản (≤ ' + utils.formatPLN(summary.splitThreshold || 0, true) + ')';

      const tipSub =
        (summary.paidTip || 0) > 0
          ? 'Đã trả: ' + utils.formatPLN(summary.paidTip, true) + ' · Còn: ' + utils.formatPLN(summary.unpaidTip || 0, true)
          : 'Nhận đủ 100%';

      const portalStars = getEmployeeStarCounts(emp.id, monthInfo.startDate, monthInfo.endDate);
      const portalStarsHTML = [5, 4, 3, 2, 1]
        .map(function (star) {
          const cnt = portalStars[star] || 0;
          let cls = 'text-muted';
          if (cnt > 0) {
            if (star >= 4) cls = 'text-success fw-700';
            else if (star === 3) cls = 'text-warning fw-700';
            else cls = 'text-danger fw-700';
          }
          return '<span class="' + cls + '">' + star + '★: ' + cnt + '</span>';
        })
        .join(' <span class="text-muted">|</span> ');

      const dailyRows = (Array.isArray(summary.dailyBreakdown) ? summary.dailyBreakdown : []).filter(function (d) {
        return d && (d.status === 'worked' || d.status === 'off' || (d.advanceTotal || 0) > 0 || (d.bonusTotal || 0) > 0 || (d.penaltyTotal || 0) > 0);
      });

      const dailyListHTML = dailyRows.length
        ? '<div class="emp-portal-daily-list">' +
          dailyRows
            .map(function (d) {
              const isOff = d.status === 'off';
              const wd = getWeekdayLabelVN(d.date);
              const dateText = utils.formatDateVN(d.date) + (wd ? ' · ' + wd : '');
              const plHoliday =
                typeof calc.getEffectiveHolidayName === 'function'
                  ? calc.getEffectiveHolidayName(d.date, state)
                  : (typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(d.date) : '');
              const badgeHTML =
                (plHoliday
                  ? '<span class="badge badge-danger" style="font-size:10px;margin-right:4px" title="' + utils.escapeHTML(plHoliday) + '">🇵🇱 ' + utils.escapeHTML(plHoliday) + '</span>'
                  : '') +
                (isOff
                  ? '<span class="badge badge-danger">Nghỉ</span>'
                  : '<span class="badge badge-success">Đi làm</span>');
              const noteParts = [];
              if (d.note) noteParts.push(d.note);
              if (d.ratingNote) noteParts.push('Đánh giá: ' + d.ratingNote);
              const noteText = noteParts.join(' · ');

              return (
                '<div class="emp-portal-day-row' + (isOff ? ' is-off' : '') + '">' +
                '  <div class="emp-portal-day-top">' +
                '    <span class="emp-portal-day-date">📅 ' + utils.escapeHTML(dateText) + '</span>' +
                badgeHTML +
                '  </div>' +
                '  <div class="emp-portal-day-metrics">' +
                '    <div class="emp-portal-day-metric">' +
                '      <div class="emp-portal-day-metric-lbl">Doanh thu</div>' +
                '      <div class="emp-portal-day-metric-val">' + (isOff ? '—' : utils.formatPLN(d.revenue || 0, true)) + '</div>' +
                '    </div>' +
                '    <div class="emp-portal-day-metric">' +
                '      <div class="emp-portal-day-metric-lbl">Tiền Tip</div>' +
                '      <div class="emp-portal-day-metric-val">' + utils.formatPLN(d.tip || 0, true) + '</div>' +
                '    </div>' +
                '    <div class="emp-portal-day-metric">' +
                '      <div class="emp-portal-day-metric-lbl">Tạm ứng</div>' +
                '      <div class="emp-portal-day-metric-val">' + ((d.advanceTotal || 0) > 0 ? utils.formatPLN(d.advanceTotal, true) : '0') + '</div>' +
                '    </div>' +
                '  </div>' +
                (noteText ? '<div class="emp-portal-day-note">📝 ' + utils.escapeHTML(noteText) + '</div>' : '') +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="small text-muted text-center" style="padding:14px 8px">Chưa có dữ liệu ngày làm việc trong ' + utils.escapeHTML(monthInfo.label) + '.</div>';

      const empSelectControlHTML = isStaffOnly
        ? '<div class="form-group">' +
          '  <label class="form-label">Nhân viên</label>' +
          '  <div class="fw-bold" style="padding:7px 0">' + utils.escapeHTML(emp.name) + '</div>' +
          '</div>'
        : '<div class="form-group">' +
          '  <label class="form-label" for="emp-portal-select-emp">Nhân viên</label>' +
          '  <select id="emp-portal-select-emp" class="select">' +
          selectableEmps
            .map(function (e) {
              return '<option value="' + utils.escapeHTML(e.id) + '"' + (e.id === emp.id ? ' selected' : '') + '>' + utils.escapeHTML(e.name) + '</option>';
            })
            .join('') +
          '  </select>' +
          '</div>';

      const portalAutoNote =
        summary &&
        (summary.isSnapshot || summary.status === 'locked' || summary.status === 'paid') &&
        typeof summary.autoPayslipNote === 'string'
          ? summary.autoPayslipNote.trim()
          : '';
      const portalPayslipNote = getPortalPayslipNote(emp.id, monthInfo.startDate, monthInfo.endDate, summary);

      const empBaseSalary = Math.max(0, Math.trunc(Number(emp.baseSalary) || 0));
      const empPeriodText =
        (emp.periodStart ? utils.formatDateVN(emp.periodStart) : '—') +
        ' – ' +
        (emp.periodEnd ? utils.formatDateVN(emp.periodEnd) : '—');
      const empStartWorkText = emp.startWorkDate ? utils.formatDateVN(emp.startWorkDate) : 'Chưa cập nhật';
      const empPhoneText = emp.phone && String(emp.phone).trim() ? String(emp.phone).trim() : 'Chưa cập nhật';

      const monthPickerYear = parseInt((monthInfo.ym || utils.todayISO().slice(0, 7)).slice(0, 4), 10) || new Date().getFullYear();
      const monthPickerOpen = Boolean(uiState.employeePortalMonthPickerOpen);
      const dailyExpanded = Boolean(uiState.employeePortalDailyExpanded);
      const monthGridHTML = monthPickerOpen
        ? '<div class="emp-portal-month-picker-box">' +
          '  <div class="emp-portal-month-picker-year-row">' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="emp-portal-picker-year" data-year="' + (monthPickerYear - 1) + '">◀ ' + (monthPickerYear - 1) + '</button>' +
          '    <span class="fw-bold">Năm ' + monthPickerYear + '</span>' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="emp-portal-picker-year" data-year="' + (monthPickerYear + 1) + '">' + (monthPickerYear + 1) + ' ▶</button>' +
          '  </div>' +
          '  <div class="emp-portal-month-grid-3">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
            .map(function (mNum) {
              const ymVal = monthPickerYear + '-' + (mNum < 10 ? '0' + mNum : String(mNum));
              const isSelMonth = ymVal === monthInfo.ym;
              return (
                '<button type="button" class="btn btn-xs ' +
                (isSelMonth ? 'btn-primary' : 'btn-outline') +
                ' emp-portal-month-cell" data-action="select-emp-portal-month" data-ym="' + ymVal + '">Tháng ' + mNum + '</button>'
              );
            })
            .join('') +
          '  </div>' +
          '</div>'
        : '';

      const rawStartWorkISO = String((emp && (emp.startWorkDate || emp.startDate)) || '').trim();
      const hasValidStartWork = Boolean(rawStartWorkISO && utils.parseISODate(rawStartWorkISO));
      const isBeforeStartWork = Boolean(hasValidStartWork && monthInfo.ym < rawStartWorkISO.slice(0, 7));
      const portalSalonName =
        (typeof getAppName === 'function' && String(getAppName() || '').trim()) || 'Salon';

      const portalPayrollContentHTML = isBeforeStartWork
        ? '<div class="card">' +
          '  <div class="empty-state" style="padding:22px 14px">' +
          '    Hành trình của bạn tại <strong>' + utils.escapeHTML(portalSalonName) + '</strong> chưa bắt đầu trong tháng này nên chưa có dữ liệu lương.' +
          '  </div>' +
          '</div>'
        : '<div class="emp-portal-net-card">' +
          '  <div class="emp-portal-net-label">TỔNG THỰC NHẬN · ' + utils.escapeHTML(monthInfo.label.toUpperCase()) + (summary.isSnapshot ? ' (ĐÃ CHỐT)' : '') + '</div>' +
          '  <div class="emp-portal-net-amount">' + utils.formatPLN(summary.netPay || 0, true) + '</div>' +
          '  <div class="emp-portal-net-sub">Từ ' + utils.formatDateVN(monthInfo.startDate) + ' đến ' + utils.formatDateVN(monthInfo.endDate) + ' · Chỉ xem</div>' +
          '</div>' +
          (portalAutoNote
            ? '<div class="emp-portal-payslip-note">' + utils.escapeHTML(portalAutoNote.replace(/^\s*(?:✨\s*)?Ghi chú tự động\s*[:：\-–—]*\s*/i, '').trim()) + '</div>'
            : '') +
          (portalPayslipNote
            ? '<div class="emp-portal-payslip-note"><strong>📝 Ghi chú của salon:</strong> ' + utils.escapeHTML(portalPayslipNote) + '</div>'
            : '') +

          '<div class="emp-portal-summary-grid">' +
          '  <div class="emp-portal-stat">' +
          '    <div class="emp-portal-stat-label">Tổng doanh thu tháng</div>' +
          '    <div class="emp-portal-stat-value">' + utils.formatPLN(summary.totalRevenue || 0, true) + '</div>' +
          '    <div class="emp-portal-stat-sub">' + (summary.workingDays || 0) + ' ngày làm · ' + (summary.offDays || 0) + ' ngày nghỉ</div>' +
          '  </div>' +
          '  <div class="emp-portal-stat">' +
          '    <div class="emp-portal-stat-label">Lương theo doanh thu / CB</div>' +
          '    <div class="emp-portal-stat-value">' + utils.formatPLN(summary.revenueSalary || 0, true) + '</div>' +
          '    <div class="emp-portal-stat-sub">' + utils.escapeHTML(formulaDesc) + '</div>' +
          '  </div>' +
          '  <div class="emp-portal-stat">' +
          '    <div class="emp-portal-stat-label">Tổng tiền Tip (100%)</div>' +
          '    <div class="emp-portal-stat-value">' + utils.formatPLN(summary.totalTip || 0, true) + '</div>' +
          '    <div class="emp-portal-stat-sub">' + utils.escapeHTML(tipSub) + '</div>' +
          '  </div>' +
          '  <div class="emp-portal-stat">' +
          '    <div class="emp-portal-stat-label">Tạm ứng / ZUS / Thưởng-Phạt</div>' +
          '    <div class="emp-portal-stat-value">' + utils.escapeHTML(adjDisplay) + '</div>' +
          '    <div class="emp-portal-stat-sub">' + (adjustmentLines.length ? utils.escapeHTML(adjustmentLines.join(' · ')) : 'Không phát sinh') + '</div>' +
          '  </div>' +
          '  <div class="emp-portal-stat emp-portal-stat-full">' +
          '    <div class="emp-portal-stat-label">⭐ Đánh giá khách hàng trong kỳ (1–5 sao)</div>' +
          '    <div class="emp-portal-stat-stars">' + portalStarsHTML + '</div>' +
          '    <div class="emp-portal-stat-sub">' + (portalStars.total > 0 ? 'Tổng cộng ' + portalStars.total + ' lượt đánh giá' : 'Chưa có đánh giá trong kỳ') + '</div>' +
          '  </div>' +
          '</div>' +

          '<div class="card">' +
          '  <div class="card-header"' + (dailyExpanded ? '' : ' style="margin-bottom:0"') + '>' +
          '    <div>' +
          '      <h3 class="card-title">' + renderAppIcon('calendar') + ' Chi tiết từng ngày (' + dailyRows.length + ' ngày)</h3>' +
          '      <div class="small text-muted">Dữ liệu riêng của ' + utils.escapeHTML(emp.name) + ' · Không thể chỉnh sửa</div>' +
          '    </div>' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="toggle-emp-portal-daily">' +
          (dailyExpanded ? '▲ Thu gọn' : '▼ Xem chi tiết') +
          '</button>' +
          '  </div>' +
          (dailyExpanded ? dailyListHTML : '') +
          '</div>' +

          '<div class="card mt-3">' +
          '  <button type="button" class="emp-cfg-accordion-btn" data-action="toggle-emp-portal-rev-logs">' +
          '    <span class="fw-bold">📜 Lịch sử cập nhật doanh thu</span>' +
          (function () {
            const cnt = getFilteredEmployeeRevenueLogs(emp.id, {
              startDate: monthInfo.startDate,
              endDate: monthInfo.endDate,
              minAgeMs: 5 * 24 * 60 * 60 * 1000
            }).length;
            if (cnt <= 1) return '';
            return '<span class="small text-muted">' + (uiState.empPortalRevLogsOpen ? '▲ Thu gọn' : '▼ Mở rộng (' + cnt + ')') + '</span>';
          })() +
          '  </button>' +
          '  <div class="mt-2">' +
          buildEmployeeRevenueUpdateHistoryHTML(emp.id, {
            startDate: monthInfo.startDate,
            endDate: monthInfo.endDate,
            minAgeMs: 5 * 24 * 60 * 60 * 1000,
            expanded: Boolean(uiState.empPortalRevLogsOpen)
          }) +
          '  </div>' +
          '</div>';

      const portalTab = uiState.empPortalTab === 'attendance' ? 'attendance' : 'payroll';
      const portalTabsHTML =
        '<div class="btn-group mb-3">' +
        '  <button type="button" class="btn btn-sm ' + (portalTab === 'attendance' ? 'btn-primary' : 'btn-outline') + '" data-action="emp-portal-switch-tab" data-portal-tab="attendance">⏱️ Chấm công</button>' +
        '  <button type="button" class="btn btn-sm ' + (portalTab === 'payroll' ? 'btn-primary' : 'btn-outline') + '" data-action="emp-portal-switch-tab" data-portal-tab="payroll">👤 Lương của tôi</button>' +
        '</div>';

      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      const supaSync = App.supabaseSync || null;
      const supaAuthAtt = supaSync && supaSync.authState ? supaSync.authState : null;
      if (portalTab === 'attendance' && supaSync && typeof supaSync.loadAttendanceLogs === 'function') {
        const loadKey = String(emp.id || '') + ':' + String((supaAuthAtt && supaAuthAtt.activeSalonId) || '');
        if (uiState.empAttLoadedKey !== loadKey && !uiState.empAttLoading) {
          uiState.empAttLoadedKey = loadKey;
          uiState.empAttLoading = true;
          uiState.empAttError = '';
          Promise.resolve(supaSync.loadAttendanceLogs({})).then(function (res) {
            uiState.empAttLoading = false;
            if (!res || !res.ok) {
              uiState.empAttError = (res && res.error) || 'Không tải được lịch sử chấm công từ cloud.';
            }
            if (uiState.employeePortalMode && uiState.empPortalTab === 'attendance') {
              renderEmployeePortal();
            }
          }).catch(function (err) {
            uiState.empAttLoading = false;
            uiState.empAttError = (err && err.message) || 'Lỗi tải lịch sử chấm công.';
            if (uiState.employeePortalMode && uiState.empPortalTab === 'attendance') {
              renderEmployeePortal();
            }
          });
        }
      }
      const rawAttLogs = (supaAuthAtt && Array.isArray(supaAuthAtt.attendanceLogs) && supaAuthAtt.attendanceLogs.length)
        ? supaAuthAtt.attendanceLogs
        : (Array.isArray(state && state.attendanceLogs) ? state.attendanceLogs : []);
      const myAttLogs = rawAttLogs
        .filter(function (x) { return x && (!emp.id || !x.employeeId || x.employeeId === emp.id); })
        .slice(0, 20);
      const empAttendanceHTML =
        (uiState.empLastScanNotice
          ? '<div class="banner ' + (uiState.empLastScanNotice.ok ? 'banner-success' : 'banner-danger') + ' mb-3">' +
            '  <div style="width:100%;">' +
            '    <div style="font-size:1.05rem;font-weight:700;">' +
            (uiState.empLastScanNotice.ok ? '👍 ' : '👎 ') + utils.escapeHTML(uiState.empLastScanNotice.text) +
            '      <span class="small fw-600">(' + (uiState.empLastScanNotice.type === 'out' ? 'Ra về' : 'Mở cửa') + ' · ' + utils.escapeHTML(uiState.empLastScanNotice.timeText || '') + ')</span>' +
            '    </div>' +
            (uiState.empLastScanNotice.quoteText
              ? '<div class="small mt-1" style="font-weight:500;">💬 ' + utils.escapeHTML(uiState.empLastScanNotice.quoteText) + '</div>'
              : '') +
            (uiState.empLastScanNotice.dailyRecordText
              ? '<div class="small mt-1" style="font-weight:700;color:#b45309;">🏆 ' + utils.escapeHTML(uiState.empLastScanNotice.dailyRecordText) + '</div>'
              : '') +
            '  </div>' +
            '</div>'
          : '') +
        '<div class="card mb-3">' +
        '  <div class="card-header"><h3 class="card-title">📷 Chấm công QR</h3></div>' +
        (!isOnline
          ? '<div class="banner banner-warning mb-3"><span>📡 <strong>Cần có mạng để chấm công.</strong> Vui lòng bật Wi-Fi hoặc 4G rồi thử lại.</span></div>'
          : '') +
        '  <p class="small text-muted mb-3">Hướng camera vào mã QR tại quầy lễ tân (mã tự đổi mỗi 60 giây) để ghi nhận giờ mở cửa/ra về.</p>' +
        '  <button type="button" class="btn btn-primary" style="width:100%" data-action="emp-open-qr-scanner"' + (!isOnline ? ' disabled' : '') + '>📷 Mở camera quét QR</button>' +
        '</div>' +
        '<div class="card">' +
        '  <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '    <h3 class="card-title">🕒 Lịch sử chấm công cá nhân</h3>' +
        '    <button type="button" class="btn btn-outline btn-sm" data-action="emp-refresh-attendance-logs"' + (uiState.empAttLoading ? ' disabled' : '') + '>' + (uiState.empAttLoading ? '⏳ Đang tải...' : '🔄 Tải lại') + '</button>' +
        '  </div>' +
        (uiState.empAttError
          ? '<div class="banner banner-danger mb-2"><span>❌ ' + utils.escapeHTML(uiState.empAttError) + '</span></div>'
          : '') +
        (myAttLogs.length
          ? '<div class="admin-owner-list">' +
            myAttLogs.map(function (log) {
              const ev = evaluateAttendanceLog(log);
              return (
                '<div class="admin-owner-row admin-owner-row-compact">' +
                '  <div class="admin-owner-info-line">' +
                '    <span class="badge ' + (log.type === 'out' ? 'badge-warning' : 'badge-success') + '">' + (log.type === 'out' ? 'Ra về' : 'Mở cửa') + '</span>' +
                '    <span class="fw-600" style="color:' + ev.color + ';">' + ev.icon + ' ' + utils.escapeHTML(log.timeText || '') + ' · ' + utils.escapeHTML(ev.label) + '</span>' +
                '  </div>' +
                '  <span class="small fw-600" style="color:' + ev.color + ';">' + utils.escapeHTML(log.dateText || '') + '</span>' +
                '</div>'
              );
            }).join('') +
            '</div>'
          : '<div class="small text-muted">' + (uiState.empAttLoading ? 'Đang tải lịch sử chấm công từ Supabase...' : 'Chưa có lượt chấm công nào.') + '</div>') +
        '</div>';

      portalEl.innerHTML =
        '<div class="emp-portal-topbar">' +
        '  <div class="emp-portal-title-wrap">' +
        '    <h2 class="page-title">' + (portalTab === 'attendance' ? '⏱️ Chấm công' : '👤 Lương của tôi') + '</h2>' +
        '    <p class="page-desc">Tài khoản nhân viên · ' + utils.escapeHTML(emp.name) + '</p>' +
        '  </div>' +
        topActionBtnHTML +
        '</div>' +
        portalTabsHTML +
        (portalTab === 'attendance'
          ? empAttendanceHTML
          : '<div class="card mb-3">' +
            '  <div class="emp-portal-controls">' +
            empSelectControlHTML +
            '    <div class="form-group">' +
            '      <label class="form-label">Kỳ lương theo tháng</label>' +
            '      <button type="button" class="emp-portal-month-picker-btn" data-action="toggle-emp-portal-month-picker">' +
            '        <span>📅 ' + utils.escapeHTML(monthInfo.label) + '</span>' +
            '        <span class="small text-muted">' + (monthPickerOpen ? '▲' : '▼') + '</span>' +
            '      </button>' +
            '    </div>' +
            '  </div>' +
            monthGridHTML +
            '</div>' +

            '<div class="card mb-3">' +
            '  <div class="card-header"><h3 class="card-title">' + renderAppIcon('idcard') + ' Thông tin nhân viên</h3></div>' +
            '  <div class="emp-portal-profile-grid">' +
            '    <div class="summary-line"><span>Tên nhân viên</span><strong>' + utils.escapeHTML(emp.name || 'Nhân viên') + '</strong></div>' +
            '    <div class="summary-line"><span>Điện thoại</span><strong>' + utils.escapeHTML(empPhoneText) + '</strong></div>' +
            '    <div class="summary-line"><span>Lương cứng</span><strong class="money">' + utils.formatPLN(empBaseSalary, true) + '</strong></div>' +
            '    <div class="summary-line"><span>Từ ngày – Đến ngày</span><strong>' + utils.escapeHTML(empPeriodText) + '</strong></div>' +
            '    <div class="summary-line"><span>Ngày bắt đầu làm việc</span><strong>' + utils.escapeHTML(empStartWorkText) + '</strong></div>' +
            '  </div>' +
            '  <div class="payslip-summary-box mt-2">' +
            '    <div class="fw-bold mb-1">Lịch sử sao xấu theo tháng (1–3★)</div>' +
            buildEmployeeMonthlyBadStarsHTML(emp.id) +
            '  </div>' +
            '</div>' +

            portalPayrollContentHTML);
    } catch (err) {
      console.error(err);
      const errMsg = err && err.message ? err.message : String(err || 'Unknown error');
      portalEl.innerHTML =
        '<div class="emp-portal-topbar">' +
        '  <h2 class="page-title">👤 Lương của tôi</h2>' +
        '  <button type="button" class="btn btn-primary btn-sm" data-action="exit-employee-portal">← Quay lại giao diện Chủ tiệm</button>' +
        '</div>' +
        '<div class="card">' +
        '  <p class="text-danger mb-1">Không thể hiển thị dữ liệu lương. Vui lòng quay lại giao diện Chủ tiệm.</p>' +
        '  <p class="small text-muted mb-0">Chi tiết lỗi: ' + utils.escapeHTML(errMsg) + '</p>' +
        '</div>';
    }
  }

  function openAdminSalonNameModal(opts) {
    const o = opts || {};
    const isCreate = o.mode === 'create';
    let escListener = null;

    function cleanupEsc() {
      if (escListener) {
        document.removeEventListener('keydown', escListener);
        escListener = null;
      }
    }

    function handleSubmit(close, bodyEl) {
      const inp = bodyEl.querySelector('#modal-admin-salon-name-input');
      const errEl = bodyEl.querySelector('#modal-admin-salon-name-err');
      const val = inp ? inp.value.trim() : '';
      if (!val) {
        if (errEl) {
          errEl.textContent = 'Vui lòng nhập tên salon.';
          errEl.classList.remove('hidden');
        }
        if (inp) inp.focus();
        return;
      }
      if (errEl) errEl.classList.add('hidden');
      cleanupEsc();
      close();
      if (typeof o.onSubmit === 'function') o.onSubmit(val);
    }

    openModal({
      title: isCreate ? '➕ Thêm salon mới' : '✏️ Sửa tên salon',
      bodyHTML:
        '<div class="form-group mb-0">' +
        '  <label class="form-label" for="modal-admin-salon-name-input">Tên salon</label>' +
        '  <input id="modal-admin-salon-name-input" class="input" type="text" maxlength="60" value="' +
        utils.escapeHTML(o.defaultValue || '') +
        '" placeholder="Ví dụ: Salon 3" />' +
        '  <div id="modal-admin-salon-name-err" class="small text-danger hidden mt-1"></div>' +
        '</div>',
      buttons: [
        {
          label: 'Hủy',
          className: 'btn-outline',
          onClick: function (close) {
            cleanupEsc();
            close();
          }
        },
        {
          label: isCreate ? 'Tạo salon' : 'Lưu tên',
          className: 'btn-primary',
          onClick: handleSubmit
        }
      ],
      onMount: function (bodyEl, close) {
        const inp = bodyEl.querySelector('#modal-admin-salon-name-input');
        if (inp) {
          inp.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit(close, bodyEl);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cleanupEsc();
              close();
            }
          });
          setTimeout(function () {
            inp.focus();
            inp.select();
          }, 40);
        }
        escListener = function (e) {
          if (e.key === 'Escape') {
            const overlay = document.getElementById('modal-overlay');
            if (overlay && !overlay.classList.contains('hidden')) {
              e.preventDefault();
              cleanupEsc();
              close();
            }
          }
        };
        document.addEventListener('keydown', escListener);
      }
    });
  }

  function isAdminDashboardActive() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    return Boolean(
      supaAuth &&
      supaAuth.mode === 'owner' &&
      (supaAuth.isAdmin || supaAuth.isMultiSalonOwner) &&
      supaAuth.adminView === 'dashboard'
    );
  }

  function formatDashboardNetHTML(amount) {
    const val = Math.trunc(Number(amount) || 0);
    const cls = val < 0 ? 'is-net-negative' : 'is-net-positive';
    const text = utils.formatSignedPLN(val);
    return '<div class="admin-salon-tile-net ' + cls + '">' + utils.escapeHTML(text) + '</div>';
  }

  function isDefaultSalonName(name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return true;
    return n === 'salon của tôi' || n === 'my salon' || n === 'sổ lương' || n === 'chưa đặt tên';
  }

  function formatTrialBadgeText(profile) {
    try {
      const info = App.supabaseSync && typeof App.supabaseSync.computeTrialInfo === 'function'
        ? App.supabaseSync.computeTrialInfo(profile)
        : null;
      if (!info || !info.isTrial) return 'Hết hạn';
      const totalHours = Math.floor((Number(info.remainingMs) || 0) / 3600000);
      const days = Math.floor(totalHours / 24);
      const hours = totalHours % 24;
      if (days > 0 && hours > 0) return 'Còn ' + days + 'n ' + hours + 'g';
      if (days > 0) return 'Còn ' + days + ' ngày';
      if (hours > 0) return 'Còn ' + hours + ' giờ';
      return 'Còn <1 giờ';
    } catch (e) {
      return 'Dùng thử';
    }
  }

  function renderAdminOwnersModalBodyHTML() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const allProfiles = (supaAuth && Array.isArray(supaAuth.adminProfiles) ? supaAuth.adminProfiles : [])
      .filter(function (p) {
        if (!p) return false;
        const roleLower = String(p.role || '').trim().toLowerCase();
        const em = String(p.email || '').trim().toLowerCase();
        return roleLower !== 'staff' && roleLower !== 'admin' && roleLower !== 'super_admin' && em !== 'viengthieugia@gmail.com';
      });
    const superAdmins = App.supabaseSync && typeof App.supabaseSync.getSuperAdminProfiles === 'function'
      ? App.supabaseSync.getSuperAdminProfiles()
      : [];
    const canAddSuperAdmin = superAdmins.length < 5;
    const ownerMetaMap = (supaAuth && supaAuth.ownerSalonMetaMap) || {};

    const trialOwners = [];
    const pendingOwners = [];
    const activeOwners = [];

    allProfiles.forEach(function (p) {
      if (p.is_approved === true) {
        activeOwners.push(p);
        return;
      }
      if (p.is_locked === true) {
        pendingOwners.push(p);
        return;
      }
      const info = App.supabaseSync && typeof App.supabaseSync.computeTrialInfo === 'function'
        ? App.supabaseSync.computeTrialInfo(p)
        : { isTrial: false };
      if (info && info.isTrial) trialOwners.push(p);
      else pendingOwners.push(p);
    });

    const trialHTML =
      '<div class="admin-subcard mb-3">' +
      '  <div class="admin-subcard-head">' +
      '    <span class="fw-bold">🧪 Salon dùng thử (' + trialOwners.length + ')</span>' +
      '  </div>' +
      (trialOwners.length
        ? '<div class="admin-owner-list">' +
          trialOwners
            .map(function (p) {
              const pid = String(p.id || '');
              const pemail = String(p.email || '—');
              const trialText = formatTrialBadgeText(p);
              return (
                '<div class="admin-owner-row admin-owner-row-compact">' +
                '  <div class="admin-owner-info-line">' +
                '    <span class="fw-600 admin-owner-email">' + utils.escapeHTML(pemail) + '</span>' +
                '    <span class="badge badge-info">' + utils.escapeHTML(trialText) + '</span>' +
                '  </div>' +
                '  <div class="admin-owner-actions">' +
                '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-activate-owner" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Kích hoạt</button>' +
                (canAddSuperAdmin
                  ? '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-promote-super-admin" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Super Admin</button>'
                  : '') +
                '    <button type="button" class="btn btn-xs btn-danger" data-action="admin-delete-user" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Xóa</button>' +
                '  </div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="small text-muted">Chưa có email nào đang dùng thử.</div>') +
      '</div>';

    const pendingHTML =
      '<div class="admin-subcard mb-3">' +
      '  <div class="admin-subcard-head">' +
      '    <span class="fw-bold">⏳ Salon chờ kích hoạt (' + pendingOwners.length + ')</span>' +
      '  </div>' +
      (pendingOwners.length
        ? '<div class="admin-owner-list">' +
          pendingOwners
            .map(function (p) {
              const pid = String(p.id || '');
              const pemail = String(p.email || '—');
              return (
                '<div class="admin-owner-row admin-owner-row-compact">' +
                '  <div class="admin-owner-info-line">' +
                '    <span class="fw-600 admin-owner-email">' + utils.escapeHTML(pemail) + '</span>' +
                '    <span class="badge badge-warning">Chờ kích hoạt</span>' +
                '  </div>' +
                '  <div class="admin-owner-actions">' +
                '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-activate-owner" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Kích hoạt</button>' +
                '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-promote-super-admin" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '"' + (canAddSuperAdmin ? '' : ' title="Đã đạt tối đa 5 Super Admin"') + '>Super Admin</button>' +
                '    <button type="button" class="btn btn-xs btn-danger" data-action="admin-delete-user" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Xóa</button>' +
                '  </div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<div class="small text-muted">Không có email nào đang chờ kích hoạt.</div>') +
      '</div>';

    activeOwners.sort(function (a, b) {
      const ta = Date.parse(String(a.activated_at || a.updated_at || a.created_at || '')) || 0;
      const tb = Date.parse(String(b.activated_at || b.updated_at || b.created_at || '')) || 0;
      return tb - ta;
    });

    const visibleActiveOwners = activeOwners.slice(0, 1);

    const renderActiveOwnerCardHTML = function (p) {
      try {
        const pid = String((p && p.id) || '');
        const pemail = String((p && p.email) || '—');
        const isLocked = Boolean(p && p.is_locked === true);
        const salonLimit = Math.max(1, Math.min(8, Math.trunc(Number(p && p.salon_limit) || 1)));
        const meta = ownerMetaMap[pid] || null;
        const salonsList = meta && Array.isArray(meta.salons) && meta.salons.length
          ? meta.salons
          : [{ id: 'default', name: 'Salon của tôi' }];
        const isMulti = salonLimit >= 2 || salonsList.length >= 2;
        const customNames = salonsList
          .map(function (s) { return String((s && s.name) || '').trim(); })
          .filter(function (nm) { return nm && !isDefaultSalonName(nm); });
        let salonText = '';
        if (customNames.length > 0) {
          salonText = isMulti
            ? customNames.slice(0, 2).join(' / ') + (customNames.length > 2 ? ' ...' : '')
            : customNames[0];
        }
        const firstSalon = salonsList[0] || { id: 'default', name: 'Salon của tôi' };
        return (
          '<div class="admin-owner-row admin-owner-card-2line">' +
          '  <div class="admin-owner-top-row">' +
          '    <div class="admin-owner-email-wrap">' +
          '      <span class="fw-600 admin-owner-email" title="' + utils.escapeHTML(pemail) + '">' + utils.escapeHTML(pemail) + '</span>' +
          (salonText
            ? '      <span class="admin-owner-salon-inline ' + (isMulti ? 'admin-owner-multi-salon' : 'text-muted') + '"' +
              (isMulti ? ' style="cursor:pointer;text-decoration:underline dotted" data-action="admin-open-owner-salons-modal" data-owner-id="' + utils.escapeHTML(pid) + '" data-owner-email="' + utils.escapeHTML(pemail) + '"' : '') +
              ' title="' + utils.escapeHTML(salonText) + '">- ' + utils.escapeHTML(salonText) + '</span>'
            : '') +
          (isLocked ? ' <span class="badge badge-danger">Đã khóa</span>' : '') +
          '    </div>' +
          '  </div>' +
          '  <div class="admin-owner-actions-row">' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-toggle-lock" data-profile-id="' + utils.escapeHTML(pid) + '" data-next-locked="' + (isLocked ? '0' : '1') + '">' + (isLocked ? 'Mở khóa' : 'Khóa') + '</button>' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-deactivate-owner" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Hủy kích hoạt</button>' +
          '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-open-owner-salon-limit" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '" data-salon-limit="' + salonLimit + '">Thêm salon</button>' +
          '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-inspect-owner-salon" data-owner-id="' + utils.escapeHTML(pid) + '" data-owner-email="' + utils.escapeHTML(pemail) + '" data-salon-id="' + utils.escapeHTML(firstSalon.id) + '" data-salon-name="' + utils.escapeHTML(firstSalon.name) + '">Xem salon</button>' +
          '  </div>' +
          '</div>'
        );
      } catch (e) {
        return '';
      }
    };

    const activeHTML =
      '<div class="admin-subcard">' +
      '  <div class="admin-subcard-head">' +
      '    <span class="fw-bold">🏪 Salon hoạt động (' + activeOwners.length + ')</span>' +
      '    <div class="admin-owner-actions">' +
      '      <button type="button" class="btn btn-xs btn-outline" data-action="admin-open-search-salons-modal">🔍 Tìm kiếm</button>' +
      (activeOwners.length > 1
        ? '      <button type="button" class="btn btn-xs btn-outline" data-action="admin-open-active-owners-modal">Mở rộng</button>'
        : '') +
      '    </div>' +
      '  </div>' +
      (visibleActiveOwners.length
        ? '<div class="admin-owner-list">' +
          visibleActiveOwners.map(renderActiveOwnerCardHTML).join('') +
          '</div>'
        : '<div class="small text-muted">Chưa có Chủ salon nào đang hoạt động.</div>') +
      '</div>';

    return (
      '<div style="display:flex;align-items:center;justify-content:flex-end;margin-bottom:10px">' +
      '  <button type="button" class="btn btn-outline btn-xs" data-action="admin-refresh-profiles">🔄 Tải lại</button>' +
      '</div>' +
      trialHTML +
      pendingHTML +
      activeHTML
    );
  }

  function openAdminOwnersModal() {
    uiState.adminActiveModal = 'owners';
    openModal({
      title: '🛡️ Quản lý chủ salon',
      xlarge: true,
      bodyHTML: renderAdminOwnersModalBodyHTML(),
      buttons: [
        {
          label: 'Đóng',
          className: 'btn-outline',
          onClick: function (close) {
            uiState.adminActiveModal = '';
            close();
          }
        }
      ]
    });
  }

  function renderAdminSuperAdminsModalBodyHTML() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const superAdmins = App.supabaseSync && typeof App.supabaseSync.getSuperAdminProfiles === 'function'
      ? App.supabaseSync.getSuperAdminProfiles()
      : [];
    const currentUserId = supaAuth && supaAuth.session && supaAuth.session.user ? supaAuth.session.user.id : '';
    return (
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;flex-wrap:wrap">' +
      '  <span class="badge badge-info">Tổng Super Admin: ' + superAdmins.length + ' / 5</span>' +
      '  <button type="button" class="btn btn-outline btn-xs" data-action="admin-refresh-profiles">🔄 Tải lại</button>' +
      '</div>' +
      (superAdmins.length
        ? '<div class="table-wrap">' +
          '  <table class="data-table admin-compact-table">' +
          '    <thead><tr><th>Email</th><th>Họ tên</th><th>Loại</th><th class="text-right">Thao tác</th></tr></thead>' +
          '    <tbody>' +
          superAdmins
            .map(function (p) {
              const em = String(p.email || '').trim().toLowerCase();
              const isPrimary = em === 'viengthieugia@gmail.com';
              const isSelf = p.id === currentUserId;
              return (
                '<tr>' +
                '  <td class="fw-600">' + utils.escapeHTML(p.email || '—') + '</td>' +
                '  <td>' + utils.escapeHTML(p.full_name || '—') + '</td>' +
                '  <td>' + (isPrimary ? '<span class="badge badge-info">Super Admin gốc</span>' : '<span class="badge badge-success">Super Admin</span>') + '</td>' +
                '  <td class="text-right">' +
                (!isPrimary && !isSelf
                  ? '<div class="admin-actions-inline">' +
                    '  <button type="button" class="btn btn-xs btn-outline" data-action="admin-demote-super-admin" data-profile-id="' + utils.escapeHTML(p.id) + '" data-profile-email="' + utils.escapeHTML(p.email || '') + '">Hạ quyền</button>' +
                    '  <button type="button" class="btn btn-xs btn-danger" data-action="admin-delete-user" data-profile-id="' + utils.escapeHTML(p.id) + '" data-profile-email="' + utils.escapeHTML(p.email || '') + '">Xóa</button>' +
                    '</div>'
                  : '<span class="small text-muted">' + (isPrimary ? 'Tài khoản gốc' : 'Đang đăng nhập') + '</span>') +
                '  </td>' +
                '</tr>'
              );
            })
            .join('') +
          '    </tbody>' +
          '  </table>' +
          '</div>'
        : '<div class="small text-muted">Chưa có tài khoản Super Admin nào.</div>')
    );
  }

  function openAdminSuperAdminsModal() {
    uiState.adminActiveModal = 'super_admins';
    openModal({
      title: '👑 Super Admin',
      large: true,
      bodyHTML: renderAdminSuperAdminsModalBodyHTML(),
      buttons: [
        {
          label: 'Đóng',
          className: 'btn-outline',
          onClick: function (close) {
            uiState.adminActiveModal = '';
            close();
          }
        }
      ]
    });
  }

  function openTotalSalonsSummaryModal() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const salons = (supaAuth && Array.isArray(supaAuth.adminSalons) ? supaAuth.adminSalons : []).slice(0, 8);
    const netMap = (supaAuth && supaAuth.salonNetIncomes) || {};
    let total = 0;
    const rowsHTML = salons
      .map(function (s) {
        const sid = String(s.id || 'default');
        const val = Math.trunc(Number(netMap[sid]) || 0);
        total += val;
        const cls = val < 0 ? 'is-net-negative' : 'is-net-positive';
        return (
          '<tr>' +
          '  <td class="fw-600">' + utils.escapeHTML(s.name || 'Salon') + '</td>' +
          '  <td class="text-right fw-bold ' + cls + '">' + utils.escapeHTML(utils.formatSignedPLN(val)) + '</td>' +
          '</tr>'
        );
      })
      .join('');
    const totalCls = total < 0 ? 'is-net-negative' : 'is-net-positive';
    openModal({
      title: '📊 Tổng các salon (Tháng hiện tại)',
      bodyHTML:
        '<div class="table-wrap">' +
        '  <table class="data-table">' +
        '    <thead><tr><th>Salon</th><th class="text-right">Thu nhập ròng</th></tr></thead>' +
        '    <tbody>' +
        rowsHTML +
        '      <tr class="overview-mini-total-row">' +
        '        <td class="fw-800">Tổng cộng (' + salons.length + ' salon)</td>' +
        '        <td class="text-right fw-800 ' + totalCls + '">' + utils.escapeHTML(utils.formatSignedPLN(total)) + '</td>' +
        '      </tr>' +
        '    </tbody>' +
        '  </table>' +
        '</div>',
      buttons: [{ label: 'Đóng', className: 'btn-outline', onClick: function (close) { close(); } }]
    });
  }

  function getAdminAccountTilesOrder() {
    try {
      const raw = localStorage.getItem('admin_account_tiles_order_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 2 && parsed.indexOf('owners') !== -1 && parsed.indexOf('super_admins') !== -1) {
          return parsed;
        }
      }
    } catch (e) { /* ignore */ }
    return ['owners', 'super_admins'];
  }

  function saveAdminAccountTilesOrder(order) {
    try {
      localStorage.setItem('admin_account_tiles_order_v1', JSON.stringify(order));
    } catch (e) { /* ignore */ }
  }

  function attachAdminHomeDragAndDrop(dashEl) {
    if (!dashEl || !uiState.adminReorderMode) return;
    let dragState = null;
    let currentDropEl = null;

    function clearDropHighlight() {
      if (currentDropEl) {
        currentDropEl.classList.remove('admin-tile-drop-target');
        currentDropEl = null;
      }
    }

    function cleanup() {
      if (dragState && dragState.el) {
        dragState.el.classList.remove('admin-tile-dragging');
      }
      clearDropHighlight();
      dragState = null;
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(e) {
      if (!dragState) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) > 6) {
        dragState.moved = true;
        dragState.el.classList.add('admin-tile-dragging');
      }
      if (!dragState.moved) return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const targetTile = under && under.closest
        ? under.closest('[data-drag-group="' + dragState.group + '"]')
        : null;
      if (targetTile && targetTile !== dragState.el) {
        if (currentDropEl !== targetTile) {
          clearDropHighlight();
          currentDropEl = targetTile;
          currentDropEl.classList.add('admin-tile-drop-target');
        }
      } else {
        clearDropHighlight();
      }
    }

    function onPointerUp() {
      if (!dragState) return;
      const fromGroup = dragState.group;
      const fromKey = dragState.key;
      const dropEl = currentDropEl;
      cleanup();
      if (!dropEl) return;
      const toKey = dropEl.getAttribute('data-drag-key');
      if (!toKey || toKey === fromKey) return;

      if (fromGroup === 'salon' && App.supabaseSync) {
        App.supabaseSync.swapAdminSalons(fromKey, toKey).then(function (res) {
          if (res && res.ok) {
            renderAdminDashboard();
            utils.showToast('Đã cập nhật vị trí salon!', 'success');
          }
        });
      } else if (fromGroup === 'account') {
        const order = getAdminAccountTilesOrder();
        const i1 = order.indexOf(fromKey);
        const i2 = order.indexOf(toKey);
        if (i1 !== -1 && i2 !== -1) {
          const tmp = order[i1];
          order[i1] = order[i2];
          order[i2] = tmp;
          saveAdminAccountTilesOrder(order);
          renderAdminDashboard();
          utils.showToast('Đã cập nhật vị trí ô quản lý!', 'success');
        }
      }
    }

    dashEl.querySelectorAll('[data-drag-group]').forEach(function (tile) {
      tile.addEventListener('pointerdown', function (e) {
        if (e.button && e.button !== 0) return;
        const group = tile.getAttribute('data-drag-group');
        const key = tile.getAttribute('data-drag-key');
        if (!group || !key) return;
        e.preventDefault();
        dragState = {
          group: group,
          key: key,
          el: tile,
          startX: e.clientX,
          startY: e.clientY,
          moved: false
        };
        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        document.addEventListener('pointercancel', onPointerUp);
      });
    });
  }

  function renderAdminSalonsManageModalBodyHTML() {
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const salons = supaAuth && Array.isArray(supaAuth.adminSalons) ? supaAuth.adminSalons : [];
    const maxSalons = supaAuth && supaAuth.isAdmin
      ? 8
      : Math.max(1, Math.min(8, Math.trunc(Number(supaAuth && supaAuth.salonLimit) || 8)));
    const reachedMax = salons.length >= maxSalons;
    const suggestedName = 'Salon ' + (salons.length + 1);

    const addBoxHTML = reachedMax
      ? '<div class="banner banner-warning mb-3"><span>⚠️ Đã đạt giới hạn tối đa <strong>' + maxSalons + ' salon</strong>. Hãy xóa bớt nếu muốn tạo thêm.</span></div>'
      : '<div class="payslip-summary-box mb-3">' +
        '  <div class="fw-bold mb-2">➕ Thêm salon mới (' + salons.length + '/' + maxSalons + ')</div>' +
        '  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
        '    <input id="modal-new-salon-name" class="input" type="text" maxlength="60" style="flex:1;min-width:180px" value="' + utils.escapeHTML(suggestedName) + '" placeholder="Nhập tên salon mới..." />' +
        '    <button type="button" class="btn btn-primary btn-sm" data-action="admin-add-salon-inline">➕ Tạo salon</button>' +
        '  </div>' +
        '</div>';

    const listHTML = salons.length
      ? '<div>' +
        '  <div class="fw-bold mb-1">✏️ Chỉnh sửa tên &amp; Xóa salon hiện có</div>' +
        salons
          .map(function (s) {
            const sid = String(s.id || 'default');
            const sname = String(s.name || 'Salon của tôi');
            return (
              '<div class="admin-salon-manage-row">' +
              '  <input class="input" type="text" maxlength="60" id="modal-salon-rename-' + utils.escapeHTML(sid) + '" value="' + utils.escapeHTML(sname) + '" />' +
              '  <button type="button" class="btn btn-outline btn-xs" data-action="admin-rename-salon-inline" data-salon-id="' + utils.escapeHTML(sid) + '">💾 Lưu tên</button>' +
              '  <button type="button" class="btn btn-danger btn-xs" data-action="admin-delete-salon" data-salon-id="' + utils.escapeHTML(sid) + '" data-salon-name="' + utils.escapeHTML(sname) + '">🗑️ Xóa</button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="small text-muted">Chưa có salon nào.</div>';

    return addBoxHTML + listHTML;
  }

  function openAdminSalonsManageModal() {
    uiState.adminActiveModal = 'salons';
    openModal({
      title: 'Cài đặt Salon',
      large: true,
      bodyHTML: renderAdminSalonsManageModalBodyHTML(),
      buttons: [
        {
          label: 'Đóng',
          className: 'btn-outline',
          onClick: function (close) {
            uiState.adminActiveModal = '';
            close();
          }
        }
      ]
    });
  }

  function renderAdminDashboard() {
    const dashEl = document.getElementById('view-admin-dashboard');
    if (!dashEl) return;
    const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
    const isInspectingDashboard = Boolean(supaAuth && supaAuth.inspectingOwner && supaAuth.inspectingOwner.isMultiSalon);
    const isSuperAdmin = Boolean(supaAuth && supaAuth.isAdmin && !isInspectingDashboard);
    const salons = (supaAuth && Array.isArray(supaAuth.adminSalons) ? supaAuth.adminSalons : []).slice(0, 8);
    const netMap = (supaAuth && supaAuth.salonNetIncomes) || {};
    const adminProfiles = (supaAuth && Array.isArray(supaAuth.adminProfiles) ? supaAuth.adminProfiles : [])
      .filter(function (p) {
        if (!p) return false;
        const r = String(p.role || '').trim().toLowerCase();
        const em = String(p.email || '').trim().toLowerCase();
        return r !== 'staff' && r !== 'admin' && r !== 'super_admin' && em !== 'viengthieugia@gmail.com';
      });
    const superAdmins = App.supabaseSync && typeof App.supabaseSync.getSuperAdminProfiles === 'function'
      ? App.supabaseSync.getSuperAdminProfiles()
      : [];
    const isReorder = Boolean(uiState.adminReorderMode);

    let totalNetAllSalons = 0;
    salons.forEach(function (s) {
      if (s && s.id) totalNetAllSalons += Math.trunc(Number(netMap[s.id]) || 0);
    });

    const totalGridTiles = salons.length ? salons.length + 1 : 0; // salons (max 8) + 1 "Tổng các salon" tile
    const emptySlotsCount = Math.max(0, 9 - totalGridTiles);
    const emptySlotsHTML = salons.length
      ? Array(emptySlotsCount)
          .fill('<div class="admin-salon-slot-empty" aria-hidden="true"></div>')
          .join('')
      : '';

    const totalTileHTML = salons.length
      ? '<button type="button" class="admin-salon-tile admin-total-salons-tile" data-action="admin-open-total-salons-modal">' +
        '  <div class="admin-salon-tile-name">Tổng các salon</div>' +
        formatDashboardNetHTML(totalNetAllSalons) +
        '</button>'
      : '';

    const salonGridHTML = salons.length
      ? '<div class="admin-salon-grid-3">' +
        emptySlotsHTML +
        salons
          .map(function (salon) {
            const sid = String(salon.id || 'default');
            const sname = String(salon.name || 'Salon của tôi');
            const netVal = Math.trunc(Number(netMap[sid]) || 0);
            if (isReorder) {
              return (
                '<div class="admin-salon-tile is-editing" data-drag-group="salon" data-drag-key="' + utils.escapeHTML(sid) + '">' +
                '  <div class="admin-salon-tile-name">' + utils.escapeHTML(sname) + '</div>' +
                formatDashboardNetHTML(netVal) +
                '</div>'
              );
            }
            return (
              '<button type="button" class="admin-salon-tile" data-action="admin-open-salon" data-salon-id="' + utils.escapeHTML(sid) + '" data-salon-name="' + utils.escapeHTML(sname) + '">' +
              '  <div class="admin-salon-tile-name">' + utils.escapeHTML(sname) + '</div>' +
              formatDashboardNetHTML(netVal) +
              '</button>'
            );
          })
          .join('') +
        totalTileHTML +
        '</div>'
      : '<div class="card text-center"><p class="small text-muted mb-0">Chưa có salon nào. Bấm <strong>Cài đặt Salon</strong> bên dưới để tạo salon mới.</p></div>';

    const accountOrder = getAdminAccountTilesOrder();
    const accountTilesMap = {
      owners: {
        action: 'admin-open-owners-modal',
        label: 'Quản lý chủ salon',
        sub: adminProfiles.length + ' tài khoản'
      },
      super_admins: {
        action: 'admin-open-super-admins-modal',
        label: 'Super Admin',
        sub: superAdmins.length + '/5 tài khoản'
      }
    };

    const accountRowHTML = isSuperAdmin
      ? '<div class="admin-home-middle">' +
        '  <div class="admin-row-2">' +
        accountOrder
          .map(function (key) {
            const item = accountTilesMap[key];
            if (!item) return '';
            if (isReorder) {
              return (
                '<div class="admin-action-tile is-editing" data-drag-group="account" data-drag-key="' + utils.escapeHTML(key) + '">' +
                '  <span class="admin-action-tile-label">' + utils.escapeHTML(item.label) + '</span>' +
                '  <span class="admin-action-tile-sub">' + utils.escapeHTML(item.sub) + '</span>' +
                '</div>'
              );
            }
            return (
              '<button type="button" class="admin-action-tile" data-action="' + utils.escapeHTML(item.action) + '">' +
              '  <span class="admin-action-tile-label">' + utils.escapeHTML(item.label) + '</span>' +
              '  <span class="admin-action-tile-sub">' + utils.escapeHTML(item.sub) + '</span>' +
              '</button>'
            );
          })
          .join('') +
        '  </div>' +
        '</div>'
      : '';

    dashEl.innerHTML =
      '<div class="admin-home-wrap">' +
      '  <div class="admin-home-header">' +
      '    <div class="admin-home-logo" aria-hidden="true">$</div>' +
      '    <h1 class="admin-home-title">Sổ Lương</h1>' +
      '  </div>' +
      '  <div class="admin-home-salons">' +
      (isReorder
        ? '<div class="banner banner-info" style="margin:0"><span>Giữ và kéo thả trực tiếp các ô salon' + (isSuperAdmin ? ' hoặc 2 ô quản lý' : '') + ' để đổi vị trí.</span></div>'
        : '') +
      salonGridHTML +
      '  </div>' +
      accountRowHTML +
      '  <div class="admin-home-lower">' +
      (isInspectingDashboard
        ? '    <div class="admin-row-2">' +
          '      <button type="button" class="admin-action-tile" data-action="admin-exit-inspect-to-super-admin">' +
          '        <span class="admin-action-tile-label">⬅️ Quay lại Super Admin</span>' +
          '      </button>' +
          '      <button type="button" class="admin-action-tile" data-action="admin-open-total-salons-modal">' +
          '        <span class="admin-action-tile-label">📊 Tổng các salon</span>' +
          '      </button>' +
          '    </div>'
        : '    <div class="admin-row-3">' +
          '      <button type="button" class="admin-action-tile" data-action="admin-confirm-logout">' +
          '        <span class="admin-action-tile-label">Đăng xuất</span>' +
          '      </button>' +
          '      <button type="button" class="admin-action-tile" data-action="admin-open-salons-modal">' +
          '        <span class="admin-action-tile-label">Cài đặt Salon</span>' +
          '      </button>' +
          '      <button type="button" class="admin-action-tile' + (isReorder ? ' is-active' : '') + '" data-action="admin-toggle-reorder">' +
          '        <span class="admin-action-tile-label">' + (isReorder ? 'Xong / Lưu vị trí' : 'Chỉnh sửa vị trí') + '</span>' +
          '      </button>' +
          '    </div>') +
      '    <div class="admin-home-footer">VTG</div>' +
      '  </div>' +
      '</div>';

    const ownerTile = dashEl.querySelector('[data-action="admin-open-owners-modal"], [data-drag-key="owners"]');
    const salonGrid = dashEl.querySelector('.admin-salon-grid-3');
    if (ownerTile && salonGrid) {
      const ownerHeight = ownerTile.getBoundingClientRect().height;
      if (ownerHeight > 0) {
        salonGrid.style.setProperty('--admin-salon-min-h', Math.round(ownerHeight * 1.5) + 'px');
      }
    }

    if (isReorder) {
      attachAdminHomeDragAndDrop(dashEl);
    }
  }

  function renderActiveTab() {
    const adminDash = isAdminDashboardActive();
    document.body.classList.toggle('is-admin-dashboard', adminDash);
    syncThemeColorMeta();
    if (adminDash) {
      stopAttendanceQrTimer();
      document.body.classList.remove('is-employee-portal');
      document.querySelectorAll('.tab-view').forEach(function (v) {
        v.classList.toggle('active', v.id === 'view-admin-dashboard');
      });
      renderAdminDashboard();
      return;
    }
    document.body.classList.toggle('is-employee-portal', Boolean(uiState.employeePortalMode));
    if (uiState.employeePortalMode) {
      stopAttendanceQrTimer();
      document.querySelectorAll('.tab-view').forEach(function (v) {
        v.classList.toggle('active', v.id === 'view-employee-portal');
      });
      renderEmployeePortal();
      return;
    }
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === uiState.activeTab);
    });
    document.querySelectorAll('.tab-view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + uiState.activeTab);
    });
    if (uiState.activeTab !== 'attendance') {
      stopAttendanceQrTimer();
    }
    if (uiState.activeTab === 'overview') renderOverview();
    else if (uiState.activeTab === 'daily') renderDaily();
    else if (uiState.activeTab === 'payroll') renderPayroll();
    else if (uiState.activeTab === 'salon') renderSalon();
    else if (uiState.activeTab === 'employees') renderEmployees();
    else if (uiState.activeTab === 'attendance') renderAttendance();
    else if (uiState.activeTab === 'settings') renderSettings();
    applyInspectLockToDom();
  }

  let attendanceQrTimer = null;

  function stopAttendanceQrTimer() {
    if (attendanceQrTimer !== null) {
      clearInterval(attendanceQrTimer);
      attendanceQrTimer = null;
    }
  }

  function computeLocalQrToken(salonId, slot, salt) {
    try {
      const sid = String(salonId || 'default').replace(/\|/g, '_');
      const raw = sid + '|' + String(slot) + '|' + String(salt || 0);
      let h = 2166136261;
      for (let i = 0; i < raw.length; i++) {
        h ^= raw.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const code = (h >>> 0).toString(36).toUpperCase().padStart(7, '0');
      return 'SLQR|' + sid + '|' + String(slot) + '|' + code;
    } catch (e) {
      return 'SLQR|default|0|LOCAL';
    }
  }

  function drawLocalQrMatrix(canvas, text) {
    try {
      if (!canvas || typeof canvas.getContext !== 'function') return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const size = canvas.width;
      if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
        const qr = window.qrcode(0, 'M');
        qr.addData(String(text || 'SLQR'));
        qr.make();
        const count = qr.getModuleCount();
        const margin = 2;
        const cell = Math.floor(size / (count + margin * 2));
        const offset = Math.floor((size - cell * count) / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#0f172a';
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
            }
          }
        }
        return;
      }
      // Offline fallback if qrcode-generator script did not load
      const n = 21;
      const cell = Math.floor(size / (n + 2));
      const offset = Math.floor((size - cell * n) / 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#0f172a';
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
            ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
            ctx.fillRect(offset + (n - 7 + c) * cell, offset + r * cell, cell, cell);
            ctx.fillRect(offset + c * cell, offset + (n - 7 + r) * cell, cell, cell);
          }
        }
      }
    } catch (e) { /* ignore */ }
  }

  function normalizeTimeHHMM(val) {
    try {
      const s = String(val || '').trim();
      const m = s.match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return '';
      const hh = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
        return '';
      }
      return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    } catch (e) {
      return '';
    }
  }

  function timeToMinutes(hhmm) {
    const norm = normalizeTimeHHMM(hhmm);
    if (!norm) return null;
    const parts = norm.split(':');
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  }

  function resolveAttendanceExpectedHours(workDateISO, empOrId, settingsObj) {
    const stSettings = settingsObj || (state && state.settings) || {};
    const defaultOpen = normalizeTimeHHMM(stSettings.attendanceDefaultOpen) || '09:00';
    const defaultClose = normalizeTimeHHMM(stSettings.attendanceDefaultClose) || '19:00';
    let openTime = '';
    let closeTime = '';
    let sourceOpen = 'default';
    let sourceClose = 'default';

    try {
      // Ưu tiên 1: Ghi đè theo ngày cụ thể (YYYY-MM-DD)
      const overrides = stSettings.attendanceDateOverrides && typeof stSettings.attendanceDateOverrides === 'object'
        ? stSettings.attendanceDateOverrides
        : null;
      const dateOvr = overrides && workDateISO ? overrides[workDateISO] : null;
      if (dateOvr && typeof dateOvr === 'object') {
        const ovrOpen = normalizeTimeHHMM(dateOvr.open);
        const ovrClose = normalizeTimeHHMM(dateOvr.close);
        if (ovrOpen) { openTime = ovrOpen; sourceOpen = 'date'; }
        if (ovrClose) { closeTime = ovrClose; sourceClose = 'date'; }
      }

      // Ưu tiên 2: Giờ làm riêng của nhân viên
      let emp = null;
      if (empOrId && typeof empOrId === 'object') {
        emp = empOrId;
      } else if (empOrId) {
        const empList = Array.isArray(state && state.employees) ? state.employees : [];
        emp = empList.find(function (e) { return e && e.id === empOrId; }) || null;
      }
      if (emp) {
        const empOpen = normalizeTimeHHMM(emp.workStartTime);
        const empClose = normalizeTimeHHMM(emp.workEndTime);
        if (!openTime && empOpen) { openTime = empOpen; sourceOpen = 'employee'; }
        if (!closeTime && empClose) { closeTime = empClose; sourceClose = 'employee'; }
      }

      // Ưu tiên 3: Giờ theo thứ trong tuần (0=CN, 1=T2..6=T7) -> fallback mặc định salon
      if ((!openTime || !closeTime) && workDateISO) {
        const dt = new Date(String(workDateISO) + 'T12:00:00');
        if (!isNaN(dt.getTime())) {
          const dow = String(dt.getDay());
          const wdMap = stSettings.attendanceWeekdayHours && typeof stSettings.attendanceWeekdayHours === 'object'
            ? stSettings.attendanceWeekdayHours
            : null;
          const wd = wdMap ? wdMap[dow] : null;
          if (wd && typeof wd === 'object') {
            const wdOpen = normalizeTimeHHMM(wd.open);
            const wdClose = normalizeTimeHHMM(wd.close);
            if (!openTime && wdOpen) { openTime = wdOpen; sourceOpen = 'weekday'; }
            if (!closeTime && wdClose) { closeTime = wdClose; sourceClose = 'weekday'; }
          }
        }
      }
    } catch (e) {
      console.warn('resolveAttendanceExpectedHours error:', e);
    }

    if (!openTime) { openTime = defaultOpen; sourceOpen = 'default'; }
    if (!closeTime) { closeTime = defaultClose; sourceClose = 'default'; }
    return { open: openTime, close: closeTime, sourceOpen: sourceOpen, sourceClose: sourceClose };
  }

  function evaluateAttendanceLog(log, settingsObj) {
    try {
      if (!log) return { ok: true, icon: '👍', color: '#2563eb', label: 'Đúng giờ', expectedTime: '' };
      const t = normalizeTimeHHMM(log.timeText);
      const tMin = timeToMinutes(t);
      const expected = resolveAttendanceExpectedHours(log.dateISO || '', log.employeeId || '', settingsObj);
      if (log.type === 'out') {
        const expOutMin = timeToMinutes(expected.close);
        const isGoodOut = (tMin === null || expOutMin === null) ? true : (tMin >= expOutMin - 5);
        return {
          ok: isGoodOut,
          icon: isGoodOut ? '👍' : '👎',
          color: isGoodOut ? '#2563eb' : '#dc2626',
          label: isGoodOut ? 'Đủ giờ' : 'Về sớm (chuẩn ' + expected.close + ')',
          expectedTime: expected.close
        };
      }
      const expInMin = timeToMinutes(expected.open);
      const isGoodIn = (tMin === null || expInMin === null) ? true : (tMin <= expInMin + 5);
      return {
        ok: isGoodIn,
        icon: isGoodIn ? '👍' : '👎',
        color: isGoodIn ? '#2563eb' : '#dc2626',
        label: isGoodIn ? 'Đúng giờ' : 'Đi muộn (chuẩn ' + expected.open + ')',
        expectedTime: expected.open
      };
    } catch (e) {
      return { ok: true, icon: '👍', color: '#2563eb', label: 'Đúng giờ', expectedTime: '' };
    }
  }

  function summarizeEmployeeAttendancePeriod(empId, startDateISO, endDateISO, logsSource, settingsObj) {
    let likeDays = 0;
    let dislikeDays = 0;
    let totalDays = 0;
    try {
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      const list = Array.isArray(logsSource)
        ? logsSource
        : ((supaAuth && Array.isArray(supaAuth.attendanceLogs) && supaAuth.attendanceLogs.length)
            ? supaAuth.attendanceLogs
            : (Array.isArray(state && state.attendanceLogs) ? state.attendanceLogs : []));
      const byDate = {};
      list.forEach(function (log) {
        if (!log || (empId && log.employeeId !== empId)) return;
        const d = String(log.dateISO || '');
        if (!d) return;
        if (startDateISO && d < startDateISO) return;
        if (endDateISO && d > endDateISO) return;
        if (!byDate[d]) byDate[d] = [];
        byDate[d].push(log);
      });
      Object.keys(byDate).forEach(function (d) {
        totalDays++;
        const dayLogs = byDate[d];
        const hasBad = dayLogs.some(function (l) {
          return !evaluateAttendanceLog(l, settingsObj).ok;
        });
        if (hasBad) dislikeDays++;
        else likeDays++;
      });
    } catch (e) {
      console.warn('summarizeEmployeeAttendancePeriod error:', e);
    }
    return { totalDays: totalDays, likeDays: likeDays, dislikeDays: dislikeDays };
  }

  const ATTENDANCE_RECORD_MESSAGES = {
    earliest_in: 'Kỷ lục mới đã được thiết lập, xin chúc mừng nhà vô địch đến sớm của salon.',
    latest_out: 'Một pha chốt ca muộn đầy uy tín! Giờ thì về nghỉ ngơi nạp lại năng lượng thôi.',
    latest_in: 'Cảm ơn vì cuối cùng cũng đã hạ cánh an toàn tại salon sau chuyến hành trình buổi sáng.',
    earliest_out: 'Salon xin phép ghi nhận pha về sớm rất dứt khoát của ngày hôm nay.'
  };

  const ATTENDANCE_QUOTE_POOLS = {
    early_in: [
      'Hôm nay đến sớm thế, chắc đồng hồ của salon chạy chậm mất rồi!',
      'Đúng là ngôi sao đúng giờ của ngày, bật chế độ "turbo" từ sáng sớm.',
      'Có mặt sớm hơn cả tiếng gọi của cà phê, xin nhận một tràng pháo tay!',
      'Hôm nay mở bát chuẩn chỉnh quá, cả ngày chắc chắn chạy mượt.',
      'Đến sớm thế này thì ai mà đuổi kịp phong độ của ngày hôm nay.',
      'Chào buổi sáng sớm nhất tiệm, năng lượng hôm nay căng đét rồi.',
      'Đến trước cả lịch hẹn của ngày mới, uy tín này ai bì kịp.',
      'Đến sớm như này thì chắc hôm nay định "gom hết" lộc đầu ca đây.',
      'Đúng là chuẩn mực của sự chuyên nghiệp, sáng nay đẹp từ giờ giấc.',
      'Đúng giờ thế này thì không ai dám đến muộn nữa đâu.',
      'Hôm nay chạy khởi động mượt mà quá, chúc cả ngày suôn sẻ.',
      'Bắt sóng ca làm việc cực nhanh, chào buổi sáng thật rực rỡ.',
      'Tốc độ xuất hiện hôm nay đáng nể thật, cảm ơn vì sự đúng giờ.',
      'Chào người giữ nhịp đầu ngày, có mặt sớm là thấy yên tâm hẳn.',
      'Hôm nay độ uy tín tăng thêm một bậc nhờ pha xuất hiện đúng giờ.',
      'Đúng giờ đến mức máy chấm công cũng phải giật mình mừng rỡ.',
      'Mở đầu ca làm việc quá đẹp, hy vọng hôm nay khách cũng dễ thương như vậy.',
      'Hôm nay đến sớm hơn dự kiến, tặng ngay một điểm cộng tinh thần.',
      'Đúng là "người của công việc", sáng sớm đã có mặt đầy đủ năng lượng.',
      'Đến sớm thế này thì ca làm việc hôm nay coi như thắng một nửa rồi.',
      'Giờ giấc chuẩn không cần chỉnh, cảm ơn vì đã đồng hành rất đúng lúc.',
      'Sáng nay mở màn đỉnh thật, chúc cả ngày toàn niềm vui và tip đầy tay!'
    ],
    late_out: [
      'Hôm nay về muộn rồi, cảm ơn vì đã cháy hết mình tới phút cuối cùng nhé!',
      'Tiệm tắt đèn rồi mà độ tận tâm hôm nay vẫn sáng rực luôn. Về cẩn thận nhé!',
      'Nán lại lo cho khách trọn vẹn đến tận giờ này, đẳng cấp chuyên nghiệp là đây chứ đâu.',
      'Vất vả rồi, tiệm ghi nhận công sức tối nay rất nhiều. Nhớ ăn gì ngon nhé!',
      'Cảm ơn vì đã không bỏ dở công việc khi tiệm đông. Hôm nay quá xuất sắc!',
      'Khách về hết rồi, giờ đến lượt nhân vật chính của ngày hôm nay được về nghỉ.',
      'Về muộn một chút nhưng sự chỉn chu hôm nay thì không chê vào đâu được.',
      'Chốt sổ ngày dài bằng một điểm 10 tròn trĩnh cho sự nhiệt tình này!',
      'Cảm ơn vì luôn đồng hành cùng tiệm tới tận những giây cuối cùng của ngày.',
      'Tối nay về nhớ tự thưởng cho mình một món thật ngon nhé, hoàn toàn xứng đáng!',
      'Không phải ai cũng giữ được sự kiên nhẫn tới phút chót như thế đâu. Quá nể luôn!',
      'Tan ca muộn nhưng tinh thần vẫn quá chất lượng. Chúc một buổi tối thật thư giãn!',
      'Nhờ có sự nhiệt tình hôm nay mà tiệm đóng cửa thật nhẹ nhàng và yên tâm.',
      'Đóng ca an toàn! Về nhà ngủ một giấc thật sâu để mai lại tươi tỉnh nhé.',
      'Tiệm nợ một lời cảm ơn thật to cho sự tận tụy tối nay. Về nhà cẩn thận nha!',
      'Căng sức tới giờ này rồi, giờ thì gác hết công việc lại và tận hưởng buổi tối thôi.',
      'Giờ này mới check-out thì chắc hôm nay khách ưng ý lắm đây. Nghỉ ngơi sớm nhé!',
      'Tinh thần "không xong việc không về" hôm nay thực sự quá đỉnh. Cảm ơn rất nhiều!',
      'Một ngày dài khép lại trọn vẹn nhờ những bàn tay tận tâm ở lại phút cuối.',
      'Đã hoàn thành nhiệm vụ tối nay một cách xuất sắc! Về đường vắng nhớ đi chậm thôi nhé.',
      'Đồng hồ chạy quá giờ rồi mà nhiệt huyết vẫn chưa hạ nhiệt. Hôm nay tuyệt vời lắm!',
      'Cảm ơn vì đã ở lại dọn dẹp và chốt ca thật gọn gàng. Về nghỉ ngơi ngay đi nhé!',
      'Dù về muộn nhưng nhìn lại thành quả hôm nay chắc chắn sẽ thấy rất xứng đáng.',
      'Năng lượng cuối ngày vẫn "căng đét" thế này, tiệm thực sự rất trân trọng!',
      'Về muộn là bằng chứng rõ nhất cho một ngày làm việc hết công suất. Nghỉ khỏe nhé!',
      'Cảm ơn vì sự hỗ trợ quá nhiệt tình lúc cuối ngày. Nhờ vậy mà mọi thứ suôn sẻ hẳn!',
      'Lại thêm một ngày cống hiến hết mình. Cảm ơn rất nhiều vì đã luôn vững tay chèo!',
      'Cảm ơn vì đã gồng gánh ca cuối quá mượt. Hôm nay thực sự rất vất vả rồi!',
      'Đóng máy, tắt đèn, về nghỉ thôi! Một ngày làm việc quá trọn vẹn và đáng tự hào.'
    ],
    late_in: [
      'Có vẻ hôm nay giao thông muốn thử thách độ kiên nhẫn của cả team bằng một màn trễ hẹn.',
      'Đến sớm một chút thì thảnh thơi, đế muộn một chút thì tim đập hơi nhanh nhỉ.',
      'Hôm nay có màn điểm danh hơi trễ, coi như thêm gia vị cho buổi sáng đỡ nhàm.',
      'Ai đang trên đường thì nhớ giữ an toàn nhé, còn ai vừa tới thì xin mời... vào làm ngay cho nóng.',
      'Pha ấm trà đợi người quen, trà nguội mất mấy phút mà người mới tới.',
      'Ca sáng nay có pha vào sân hơi muộn, mong hiệp hai sẽ bùng nổ bù lại.',
      'Đúng hẹn với khách đã khó, đúng hẹn với chính mình sáng nay còn khó hơn một bậc.',
      'Cảm ơn vì đã có mặt, lần sau chỉ cần rút ngắn quãng đường thêm vài phút là hoàn hảo.',
      'Hôm nay salon có màn "chào sân" hơi muộn màng nhưng hy vọng vẫn đầy năng lượng.',
      'Đúng giờ là điểm cộng, hôm nay xin phép tạm giữ điểm cộng này chờ ngày mai trao lại.',
      'Hôm nay bạn vào ca muộn hơn giờ quy định một chút. Lần sau cố gắng sắp xếp đi sớm hơn nhé.',
      'Mình nhắc nhẹ là hôm nay bạn đến muộn hơn giờ quy định. Lần sau chú ý đi sớm hơn vài phút cho thoải mái.',
      'Vì đặc thù ngành dịch vụ cần đúng giờ đón khách, nên hôm nay vào muộn một chút tiệm xin phép nhắc nhẹ để các ca sau được chỉn chu hơn.',
      'Trong môi trường làm việc chuyên nghiệp, đúng giờ rất quan trọng. Hôm nay bị trễ một nhịp, mình cùng điều chỉnh lại cho các ngày tới nhé.',
      'Cảm ơn bạn đã có mặt, tuy nhiên hôm nay hơi trễ so với giờ ca. Lần sau trừ hao thêm thời gian đi đường giúp tiệm nhé.'
    ],
    early_out: [
      'Hôm nay thấy mọi người ra về hơi sớm hơn giờ quy định. Lần sau lưu ý ở lại đủ ca nhé.',
      'Hôm nay ca làm kết thúc sớm hơn lịch một chút. Từ ngày mai cố gắng đảm bảo đủ giờ giúp salon nhé.',
      'Hôm nay tiệm ghi nhận giờ ra về sớm hơn bình thường. Nhờ mọi người chú ý bám sát lịch làm việc hơn.',
      'Hôm nay đồng hồ chạy hơi nhanh với ai đó thì phải, về sớm hơn dự kiến một chút rồi nè.',
      'Có người rời ca sớm hơn lịch một đoạn, may mà khách hôm nay cũng dễ thương.',
      'Về sớm trước giờ đóng ca một chút, nhớ mai ghé lại đúng giờ để salon đỡ nhớ.',
      'Salon xin phép ghi nhận pha về sớm rất dứt khoát của ngày hôm nay.',
      'Hệ thống báo về sớm rồi kìa, hôm nay có kèo gì hấp dẫn mà vội thế?',
      'Salon chưa đổi giờ đóng cửa đâu nha, tranh thủ nán lại thêm chút cho tròn ca.',
      'Về sớm thế này là để dành năng lượng cho ngày mai "cày" tiếp đúng không?',
      'Ai cũng muốn về sớm cho khỏe, nên mình thống nhất đúng giờ mới bấm ra ca cho công bằng.',
      'Nhắc nhẹ mình chút là hôm nay về sớm hơn giờ chốt ca, mai mình canh đúng giờ hơn nhé.',
      'Hôm nay bạn đi trước đồng đội một đoạn khá xa, lần sau nhớ đi cùng đoàn cho vui.',
      'Về sớm thế này dễ làm khách tưởng tiệm nghỉ sớm lắm, nhớ giữ đúng khung giờ nhé.',
      'Đúng là người nhanh nhẹn có khác, mới chớp mắt đã thấy về sớm rồi.',
      'Đừng để đồng hồ cá nhân chạy nhanh hơn đồng hồ của salon nhé, hôm nay về hơi sớm rồi.'
    ]
  };

  function selectAttendanceQuoteAndRecord(opts) {
    try {
      const o = opts || {};
      const type = o.type === 'out' ? 'out' : 'in';
      const dateISO = String(o.dateISO || utils.todayISO());
      const timeText = String(o.timeText || '');
      const empId = String(o.empId || '');
      const scanEval = o.scanEval || { ok: true };
      const salonTodayRows = Array.isArray(o.salonTodayRows) ? o.salonTodayRows : [];
      const empLogs = Array.isArray(o.empLogs) ? o.empLogs : [];

      const category = type === 'out'
        ? (scanEval && !scanEval.ok ? 'early_out' : 'late_out')
        : (scanEval && !scanEval.ok ? 'late_in' : 'early_in');

      // 1. Check daily record
      let dailyRecordType = '';
      let dailyRecordText = '';
      const tMin = timeToMinutes(timeText);
      if (tMin !== null) {
        const sameTypeMins = salonTodayRows
          .filter(function (r) { return r && (r.type === 'out' ? 'out' : 'in') === type; })
          .map(function (r) { return timeToMinutes(r.time_text || r.timeText); })
          .filter(function (m) { return m !== null; });

        if (type === 'in') {
          if (sameTypeMins.length === 0) {
            dailyRecordType = 'earliest_in';
          } else {
            const minIn = Math.min.apply(null, sameTypeMins);
            const maxIn = Math.max.apply(null, sameTypeMins);
            if (tMin < minIn) dailyRecordType = 'earliest_in';
            else if (tMin > maxIn) dailyRecordType = 'latest_in';
          }
        } else {
          if (sameTypeMins.length === 0) {
            dailyRecordType = (scanEval && !scanEval.ok) ? 'earliest_out' : 'latest_out';
          } else {
            const minOut = Math.min.apply(null, sameTypeMins);
            const maxOut = Math.max.apply(null, sameTypeMins);
            if (tMin > maxOut) dailyRecordType = 'latest_out';
            else if (tMin < minOut) dailyRecordType = 'earliest_out';
          }
        }
        if (dailyRecordType && ATTENDANCE_RECORD_MESSAGES[dailyRecordType]) {
          dailyRecordText = ATTENDANCE_RECORD_MESSAGES[dailyRecordType];
        }
      }

      // 2. Pick random quote with strict anti-duplication
      const pool = ATTENDANCE_QUOTE_POOLS[category] || [];
      let quoteKey = '';
      let quoteText = '';
      if (pool.length > 0) {
        const usedTodaySet = {};
        salonTodayRows.forEach(function (r) {
          const k = String((r && (r.quote_key || r.quoteKey)) || '').trim();
          if (k) usedTodaySet[k] = true;
        });

        const cutoffDate = new Date(dateISO + 'T12:00:00');
        cutoffDate.setDate(cutoffDate.getDate() - 7);
        const cutoffISO = cutoffDate.toISOString().slice(0, 10);
        const used7DaysEmpSet = {};
        empLogs.forEach(function (l) {
          if (!l) return;
          if (empId && l.employeeId && l.employeeId !== empId) return;
          const ld = String(l.dateISO || '');
          if (ld && ld >= cutoffISO) {
            const k = String(l.quoteKey || l.quote_key || '').trim();
            if (k) used7DaysEmpSet[k] = true;
          }
        });

        const indexedPool = pool.map(function (txt, idx) {
          return { key: category + '_' + idx, text: txt };
        });

        let candidates = indexedPool.filter(function (item) {
          return !usedTodaySet[item.key] && !used7DaysEmpSet[item.key];
        });
        if (candidates.length === 0) {
          candidates = indexedPool.filter(function (item) { return !usedTodaySet[item.key]; });
        }
        if (candidates.length === 0) {
          candidates = indexedPool;
        }
        const chosen = candidates[Math.floor(Math.random() * candidates.length)] || indexedPool[0];
        if (chosen) {
          quoteKey = chosen.key;
          quoteText = chosen.text;
        }
      }

      return {
        quoteCategory: category,
        quoteKey: quoteKey,
        quoteText: quoteText,
        dailyRecordType: dailyRecordType,
        dailyRecordText: dailyRecordText
      };
    } catch (e) {
      console.warn('selectAttendanceQuoteAndRecord error:', e);
      return {
        quoteCategory: '',
        quoteKey: '',
        quoteText: '',
        dailyRecordType: '',
        dailyRecordText: ''
      };
    }
  }

  function renderAttendance() {
    const rootEl = document.getElementById('view-attendance');
    if (!rootEl) return;
    try {
      stopAttendanceQrTimer();
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      const sid = (supaAuth && supaAuth.activeSalonId) || 'default';
      const paused = Boolean(uiState.attendanceQrPaused);
      const salt = Math.trunc(Number(uiState.attendanceQrSalt) || 0);
      const nowSec = Math.floor(Date.now() / 1000);
      const slot = Math.floor(nowSec / 60);
      const remain = 60 - (nowSec % 60);
      const token = computeLocalQrToken(sid, slot, salt);

      const todayISO = utils.todayISO();
      const supaSyncAtt = App.supabaseSync || null;
      const supaAuthOwnerAtt = supaSyncAtt && supaSyncAtt.authState ? supaSyncAtt.authState : null;
      const inspectAttFlags = getSuperAdminInspectFlags();
      const isAttReadOnly = Boolean(inspectAttFlags && inspectAttFlags.isLockedReadOnly);
      const attDisAttr = isAttReadOnly ? ' disabled aria-disabled="true"' : '';
      const attLockWrapStyle = isAttReadOnly ? ' style="pointer-events:none;opacity:0.6;"' : '';
      if (supaSyncAtt && typeof supaSyncAtt.loadAttendanceLogs === 'function') {
        const ownerLoadKey = String(sid) + ':all:' + String(todayISO);
        if (uiState.ownerAttLoadedKey !== ownerLoadKey && !uiState.ownerAttLoading) {
          uiState.ownerAttLoadedKey = ownerLoadKey;
          uiState.ownerAttLoading = true;
          uiState.ownerAttError = '';
          Promise.resolve(supaSyncAtt.loadAttendanceLogs({})).then(function (res) {
            uiState.ownerAttLoading = false;
            if (!res || !res.ok) {
              uiState.ownerAttError = (res && res.error) || 'Không tải được lượt chấm công từ Supabase.';
            }
            if (uiState.activeTab === 'attendance' && !uiState.employeePortalMode && !isAdminDashboardActive()) {
              renderAttendance();
            }
          }).catch(function (err) {
            uiState.ownerAttLoading = false;
            uiState.ownerAttError = (err && err.message) || 'Lỗi tải lượt chấm công.';
            if (uiState.activeTab === 'attendance' && !uiState.employeePortalMode && !isAdminDashboardActive()) {
              renderAttendance();
            }
          });
        }
      }
      const ownerRawLogs = (supaAuthOwnerAtt && Array.isArray(supaAuthOwnerAtt.attendanceLogs) && supaAuthOwnerAtt.attendanceLogs.length)
        ? supaAuthOwnerAtt.attendanceLogs
        : (Array.isArray(state && state.attendanceLogs) ? state.attendanceLogs : []);
      const logs = ownerRawLogs
        .filter(function (x) { return x && x.dateISO === todayISO; });
      const historyLogs = ownerRawLogs.slice(0, 50);

      const stSettings = (state && state.settings) || {};
      const defOpenVal = normalizeTimeHHMM(stSettings.attendanceDefaultOpen) || '09:00';
      const defCloseVal = normalizeTimeHHMM(stSettings.attendanceDefaultClose) || '19:00';
      const wdHoursMap = (stSettings.attendanceWeekdayHours && typeof stSettings.attendanceWeekdayHours === 'object')
        ? stSettings.attendanceWeekdayHours
        : {};
      const dateOvrMap = (stSettings.attendanceDateOverrides && typeof stSettings.attendanceDateOverrides === 'object')
        ? stSettings.attendanceDateOverrides
        : {};
      const weekdayDefs = [
        { key: '1', label: 'Thứ 2' },
        { key: '2', label: 'Thứ 3' },
        { key: '3', label: 'Thứ 4' },
        { key: '4', label: 'Thứ 5' },
        { key: '5', label: 'Thứ 6' },
        { key: '6', label: 'Thứ 7' },
        { key: '0', label: 'Chủ nhật' }
      ];
      const dateOvrKeys = Object.keys(dateOvrMap).sort().reverse();
      const renderAttLogRowHTML = function (log, showDate) {
        const ev = evaluateAttendanceLog(log, stSettings);
        return (
          '<div class="admin-owner-row admin-owner-row-compact">' +
          '  <div class="admin-owner-info-line">' +
          '    <span class="fw-600">' + utils.escapeHTML(log.employeeName || 'Nhân viên') + '</span>' +
          '    <span class="badge ' + (log.type === 'out' ? 'badge-warning' : 'badge-success') + '">' + (log.type === 'out' ? 'Ra về' : 'Mở cửa') + '</span>' +
          '    <span class="fw-600" style="color:' + ev.color + ';">' + ev.icon + ' ' + utils.escapeHTML(ev.label) + '</span>' +
          '  </div>' +
          '  <span class="small fw-600" style="color:' + ev.color + ';">' +
          (showDate && log.dateText ? utils.escapeHTML(log.dateText) + ' · ' : '') +
          utils.escapeHTML(log.timeText || '') +
          '</span>' +
          '</div>'
        );
      };

      const hoursExpanded = Boolean(uiState.attendanceHoursExpanded);
      const renderTime24SelectHTML = function (baseId, currentHHMM, allowEmpty, disAttr) {
        try {
          const norm = normalizeTimeHHMM(currentHHMM);
          const curH = norm ? norm.slice(0, 2) : '';
          const curM = norm ? norm.slice(3, 5) : '';
          let hOpts = allowEmpty ? '<option value="">--</option>' : '';
          for (let h = 0; h < 24; h++) {
            const hs = String(h).padStart(2, '0');
            hOpts += '<option value="' + hs + '"' + (curH === hs ? ' selected' : '') + '>' + hs + '</option>';
          }
          let mOpts = allowEmpty ? '<option value="">--</option>' : '';
          for (let m = 0; m < 60; m++) {
            const ms = String(m).padStart(2, '0');
            mOpts += '<option value="' + ms + '"' + (curM === ms ? ' selected' : '') + '>' + ms + '</option>';
          }
          return (
            '<div style="display:inline-flex;align-items:center;gap:2px;flex-shrink:0;">' +
            '  <select id="' + utils.escapeHTML(baseId) + '-h" class="input" style="width:46px;min-width:0;padding:3px 2px;font-size:13px;text-align:center;" aria-label="Giờ (24h)"' + (disAttr || '') + '>' + hOpts + '</select>' +
            '  <span class="fw-600" style="font-size:12px;">:</span>' +
            '  <select id="' + utils.escapeHTML(baseId) + '-m" class="input" style="width:46px;min-width:0;padding:3px 2px;font-size:13px;text-align:center;" aria-label="Phút"' + (disAttr || '') + '>' + mOpts + '</select>' +
            '</div>'
          );
        } catch (e) {
          return '';
        }
      };

      const qrSalonName = String(
        (state && state.settings && (state.settings.appName || state.settings.salonName)) ||
        'Salon của tôi'
      ).trim() || 'Salon của tôi';
      const formatQrTimestamp = function (d) {
        const dt = d instanceof Date ? d : new Date();
        const dd = String(dt.getDate()).padStart(2, '0');
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const yyyy = String(dt.getFullYear());
        const hh = String(dt.getHours()).padStart(2, '0');
        const mi = String(dt.getMinutes()).padStart(2, '0');
        const ss = String(dt.getSeconds()).padStart(2, '0');
        return dd + '/' + mm + '/' + yyyy + ' ' + hh + ':' + mi + ':' + ss;
      };
      const qrLabelText = qrSalonName + ' / ' + formatQrTimestamp(new Date());

      rootEl.innerHTML =
        '<div class="page-header">' +
        '  <div>' +
        '    <h2 class="page-title">' + renderAppIcon('attendance') + ' Chấm công QR — Quầy lễ tân</h2>' +
        '    <p class="page-desc">Mã QR tự động đổi mỗi 60 giây tại trình duyệt (không gọi API máy chủ)</p>' +
        '  </div>' +
        '</div>' +
        '<div class="grid grid-2">' +
        '  <div class="card">' +
        '    <div class="card-header"><h3 class="card-title">📱 Mã QR Điểm Danh</h3></div>' +
        '    <div class="qr-reception-box">' +
        '      <div class="qr-canvas-frame' + (paused ? ' is-paused' : '') + '">' +
        '        <canvas id="attendance-qr-canvas" width="210" height="210" aria-label="Mã QR chấm công"></canvas>' +
        '      </div>' +
        '      <div class="small fw-600" id="qr-countdown-text">' +
        (paused ? '⏸️ Đang tạm khóa mã QR' : '⏳ Tự đổi mã sau: ' + remain + 's') +
        '      </div>' +
        '      <div class="qr-countdown-track"><div id="qr-countdown-fill" class="qr-countdown-fill" style="width:' + Math.round((remain / 60) * 100) + '%"></div></div>' +
        '      <div class="small fw-600 text-muted" id="attendance-qr-salon-label">' + utils.escapeHTML(qrLabelText) + '</div>' +
        '      <div class="btn-group"' + attLockWrapStyle + '>' +
        '        <button type="button" class="btn btn-outline btn-sm" data-action="attendance-refresh-qr"' + attDisAttr + '>🔄 Làm mới mã</button>' +
        '        <button type="button" class="btn ' + (paused ? 'btn-primary' : 'btn-outline') + ' btn-sm" data-action="attendance-toggle-qr-pause"' + attDisAttr + '>' +
        (paused ? '▶️ Mở lại QR' : '⏸️ Khóa tạm') +
        '</button>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="card">' +
        '    <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '      <h3 class="card-title">📋 Lượt chấm công hôm nay (' + utils.formatDateVN(todayISO) + ')</h3>' +
        '      <button type="button" class="btn btn-outline btn-sm"' + attLockWrapStyle + ' data-action="attendance-refresh-logs"' + ((uiState.ownerAttLoading || isAttReadOnly) ? ' disabled aria-disabled="true"' : '') + '>' + (uiState.ownerAttLoading ? '⏳ Đang tải...' : '🔄 Tải lại') + '</button>' +
        '    </div>' +
        (uiState.ownerAttError
          ? '<div class="banner banner-danger mb-2"><span>❌ ' + utils.escapeHTML(uiState.ownerAttError) + '</span></div>'
          : '') +
        (logs.length
          ? '<div class="admin-owner-list">' +
            logs.map(function (log) { return renderAttLogRowHTML(log, false); }).join('') +
            '</div>'
          : '<div class="empty-state">' + (uiState.ownerAttLoading ? 'Đang tải lượt chấm công từ Supabase...' : 'Chưa có lượt chấm công nào hôm nay.') + '</div>') +
        '  </div>' +
        '</div>' +
        '<div class="card mt-3">' +
        '  <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
        '    <div>' +
        '      <h3 class="card-title">⏰ Cài đặt giờ mở cửa &amp; đóng cửa (24h)</h3>' +
        '      <div class="small text-muted">Ưu tiên: Ngày cụ thể (YYYY-MM-DD) &gt; Giờ riêng nhân viên &gt; Thứ trong tuần &gt; Mặc định salon</div>' +
        '    </div>' +
        '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        (hoursExpanded && !isAttReadOnly
          ? '<button type="button" class="btn btn-primary btn-sm" data-action="attendance-save-hours">💾 Lưu cài đặt giờ</button>'
          : '') +
        '      <button type="button" class="btn btn-outline btn-sm" data-action="attendance-toggle-hours-panel">' +
        (hoursExpanded ? '▲ Thu gọn' : '▼ Mở rộng') +
        '</button>' +
        '    </div>' +
        '  </div>' +
        (hoursExpanded
          ? '<div' + attLockWrapStyle + '>' +
            '  <div class="mb-3" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">' +
            '    <div class="form-group mb-0" style="min-width:0;">' +
            '      <label class="form-label" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Giờ mở cửa mặc định</label>' +
            '      <div>' + renderTime24SelectHTML('att-default-open', defOpenVal, false, attDisAttr) + '</div>' +
            '    </div>' +
            '    <div class="form-group mb-0" style="min-width:0;">' +
            '      <label class="form-label" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Giờ đóng cửa mặc định</label>' +
            '      <div>' + renderTime24SelectHTML('att-default-close', defCloseVal, false, attDisAttr) + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <div class="mb-3">' +
            '    <div class="fw-600 small mb-2">📅 Giờ riêng theo từng ngày trong tuần (24h · để --:-- nếu dùng giờ mặc định)</div>' +
            '    <div style="display:flex;align-items:center;gap:6px;padding:0 6px 4px;">' +
            '      <span style="min-width:58px;flex-shrink:0;"></span>' +
            '      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;flex:1;min-width:0;">' +
            '        <div class="text-center small fw-600 text-muted">Mở cửa</div>' +
            '        <div class="text-center small fw-600 text-muted">Đóng cửa</div>' +
            '      </div>' +
            '    </div>' +
            '    <div class="admin-owner-list">' +
            weekdayDefs.map(function (wd) {
              const curWd = wdHoursMap[wd.key] || {};
              return (
                '<div class="admin-owner-row admin-owner-row-compact" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:nowrap;">' +
                '  <span class="fw-600" style="min-width:58px;font-size:12.5px;flex-shrink:0;">' + wd.label + '</span>' +
                '  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;flex:1;min-width:0;">' +
                '    <div style="display:flex;justify-content:center;min-width:0;">' +
                renderTime24SelectHTML('att-wd-open-' + wd.key, curWd.open || '', true, attDisAttr) + '</div>' +
                '    <div style="display:flex;justify-content:center;min-width:0;">' +
                renderTime24SelectHTML('att-wd-close-' + wd.key, curWd.close || '', true, attDisAttr) + '</div>' +
                '  </div>' +
                '</div>'
              );
            }).join('') +
            '    </div>' +
            '  </div>' +
            '  <div>' +
            '    <div class="fw-600 small mb-2">📌 Ghi đè nhanh theo ngày cụ thể (Ngày lễ / Làm sớm / Làm muộn · 24h)</div>' +
            '    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">' +
            '      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;">' +
            '        <div><label class="form-label small" for="att-ovr-date">Chọn ngày</label><input id="att-ovr-date" class="input" type="date" value="' + utils.escapeHTML(todayISO) + '"' + attDisAttr + ' /></div>' +
            '        <div style="flex:1;min-width:140px;"><label class="form-label small" for="att-ovr-note">Ghi chú</label>' +
            '          <div style="display:flex;gap:6px;align-items:center;">' +
            '            <input id="att-ovr-note" class="input" type="text" placeholder="VD: Lễ / Làm sớm"' + attDisAttr + ' />' +
            (!isAttReadOnly
              ? '            <button type="button" class="btn btn-primary btn-sm" style="white-space:nowrap;" data-action="attendance-add-date-override">💾 Lưu</button>'
              : '') +
            '          </div>' +
            '        </div>' +
            '      </div>' +
            '      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">' +
            '        <div><label class="form-label small">Giờ mở cửa (24h)</label><div>' + renderTime24SelectHTML('att-ovr-open', '', true, attDisAttr) + '</div></div>' +
            '        <div><label class="form-label small">Giờ đóng cửa (24h)</label><div>' + renderTime24SelectHTML('att-ovr-close', '', true, attDisAttr) + '</div></div>' +
            '      </div>' +
            '    </div>' +
            (dateOvrKeys.length
              ? '<div class="admin-owner-list">' +
                dateOvrKeys.map(function (dKey) {
                  const item = dateOvrMap[dKey] || {};
                  return (
                    '<div class="admin-owner-row admin-owner-row-compact">' +
                    '  <div class="admin-owner-info-line">' +
                    '    <span class="fw-600">' + utils.formatDateVN(dKey) + '</span>' +
                    '    <span class="small text-primary">Mở cửa: ' + utils.escapeHTML(normalizeTimeHHMM(item.open) || '—') + ' · Đóng cửa: ' + utils.escapeHTML(normalizeTimeHHMM(item.close) || '—') + '</span>' +
                    (item.note ? '<span class="small text-muted">(' + utils.escapeHTML(item.note) + ')</span>' : '') +
                    '  </div>' +
                    (!isAttReadOnly
                      ? '<button type="button" class="btn btn-xs btn-danger" data-action="attendance-remove-date-override" data-date="' + utils.escapeHTML(dKey) + '">🗑️ Xóa</button>'
                      : '') +
                    '</div>'
                  );
                }).join('') +
                '</div>'
              : '<div class="small text-muted">Chưa có ngày ghi đè riêng nào.</div>') +
            '  </div>' +
            '</div>'
          : '') +
        '</div>' +
        '<div class="card mt-3">' +
        '  <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '    <h3 class="card-title">🕒 Lịch sử chấm công</h3>' +
        '    <button type="button" class="btn btn-outline btn-sm"' + attLockWrapStyle + ' data-action="attendance-refresh-logs"' + ((uiState.ownerAttLoading || isAttReadOnly) ? ' disabled aria-disabled="true"' : '') + '>🔄 Tải lại</button>' +
        '  </div>' +
        (historyLogs.length
          ? '<div class="admin-owner-list">' +
            historyLogs.map(function (log) { return renderAttLogRowHTML(log, true); }).join('') +
            '</div>'
          : '<div class="small text-muted">Chưa có lịch sử chấm công nào.</div>') +
        '</div>';

      const canvas = document.getElementById('attendance-qr-canvas');
      drawLocalQrMatrix(canvas, token);

      if (!paused) {
        let lastSlot = slot;
        attendanceQrTimer = setInterval(function () {
          try {
            if (uiState.activeTab !== 'attendance' || uiState.employeePortalMode || isAdminDashboardActive()) {
              stopAttendanceQrTimer();
              return;
            }
            const curSec = Math.floor(Date.now() / 1000);
            const curSlot = Math.floor(curSec / 60);
            const curRemain = 60 - (curSec % 60);
            const txtEl = document.getElementById('qr-countdown-text');
            const fillEl = document.getElementById('qr-countdown-fill');
            if (txtEl) txtEl.textContent = '⏳ Tự đổi mã sau: ' + curRemain + 's';
            if (fillEl) fillEl.style.width = Math.round((curRemain / 60) * 100) + '%';
            if (curSlot !== lastSlot) {
              lastSlot = curSlot;
              const nextToken = computeLocalQrToken(sid, curSlot, uiState.attendanceQrSalt || 0);
              const lblEl = document.getElementById('attendance-qr-salon-label');
              if (lblEl) lblEl.textContent = qrSalonName + ' / ' + formatQrTimestamp(new Date());
              drawLocalQrMatrix(document.getElementById('attendance-qr-canvas'), nextToken);
            }
          } catch (e) { /* ignore */ }
        }, 1000);
      }
    } catch (e) {
      rootEl.innerHTML = '<div class="card"><p class="text-muted mb-0">Không thể hiển thị màn hình chấm công.</p></div>';
    }
  }

  function getSuperAdminInspectFlags() {
    try {
      if (App.supabaseSync && typeof App.supabaseSync.getInspectFlags === 'function') {
        return App.supabaseSync.getInspectFlags();
      }
      const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
      const isViewing = Boolean(supaAuth && supaAuth.isAdmin && supaAuth.inspectingOwner && supaAuth.inspectingOwner.ownerId);
      const isUnlocked = Boolean(isViewing && supaAuth.inspectingOwner.unlocked === true && supaAuth.inspectingOwner.readOnly === false);
      return {
        isSuperAdminViewingSalon: isViewing,
        viewingSalonId: isViewing ? String(supaAuth.inspectingOwner.salonId || supaAuth.activeSalonId || '') : '',
        isEditingUnlocked: isUnlocked,
        isLockedReadOnly: Boolean(isViewing && !isUnlocked)
      };
    } catch (e) {
      return {
        isSuperAdminViewingSalon: false,
        viewingSalonId: '',
        isEditingUnlocked: false,
        isLockedReadOnly: false
      };
    }
  }

  function applyInspectLockToDom() {
    try {
      const flags = getSuperAdminInspectFlags();
      const locked = Boolean(flags && flags.isLockedReadOnly);
      if (!locked) return;

      const lockSelectors = [
        // 1 & 2. Chụp ảnh sổ / Tải ảnh sổ
        '#ai-camera-input',
        '#ai-file-input',
        // 3. Nhập thủ công
        '[data-action="open-manual-daily-entry"]',
        '[data-action="open-manual-daily-entry-selected"]',
        // 4. Nhập / dán JSON
        '[data-action="toggle-paste-json-box"]',
        '[data-action="apply-paste-json"]',
        '[data-action="clear-paste-json"]',
        '[data-action="paste-clipboard-json"]',
        '#daily-json-file-input',
        '#daily-paste-json-textarea',
        // 5. Ghi chú
        '[data-action="open-emp-note-modal"]',
        '[data-action="open-emp-cfg-note-modal"]',
        '[data-action="save-payslip-note"]',
        '.emp-cfg-note-btn',
        '[data-payslip-note-input]',
        // 6. Nhập email & cài đặt nhân viên
        '#view-employees input',
        '#view-employees textarea',
        '#view-employees select',
        '#emp-cfg-email',
        '#emp-access-email-input',
        '[data-action="save-emp-settings-detail"]',
        '[data-action="edit-emp-zus"]',
        '[data-action="edit-emp-bonus"]',
        '[data-action="edit-emp-period"]',
        '[data-action="save-emp-access"]',
        '[data-action="save-emp-cfg-access"]',
        '[data-action="rotate-emp-access"]',
        '[data-action="rotate-emp-cfg-access"]',
        '[data-action="delete-emp-access"]',
        '[data-action="delete-emp-cfg-access"]',
        '[data-action="move-emp-up"]',
        '[data-action="move-emp-down"]',
        '[data-action="toggle-emp-reorder-mode"]',
        '[data-action="save-emp-reorder"]',
        '[data-action="restore-resigned-emp"]',
        '[data-action="permanent-delete-emp"]',
        '#btn-add-employee',
        '#btn-delete-emp-access',
        '#btn-delete-emp-cfg-access',
        // 7. Cài đặt Gemini API
        '#settings-api-key',
        '#settings-ai-model',
        '#btn-paste-settings-api-key',
        '#btn-test-save-ai-settings',
        '#btn-save-ai-settings',
        // 8. Khôi phục từ JSON
        '#restore-json-input'
      ];

      document.querySelectorAll(lockSelectors.join(', ')).forEach(function (el) {
        if (!el) return;
        el.disabled = true;
        if ('readOnly' in el) {
          try { el.readOnly = true; } catch (e) { /* ignore */ }
        }
        el.setAttribute('aria-disabled', 'true');
        el.classList.add('is-inspect-locked-ctrl');
        if (el.tagName === 'INPUT' && el.type === 'file') {
          const parentLbl = el.closest('label');
          if (parentLbl) {
            parentLbl.setAttribute('aria-disabled', 'true');
            parentLbl.classList.add('is-inspect-locked-ctrl');
          }
        }
      });
    } catch (e) { /* ignore */ }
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
    document.getElementById('btn-edit-app-name').addEventListener('click', openRenameAppModal);

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    // Horizontal swipe left/right to change months on both Salon & Employee calendars
    // + 1-second long-press on Salon calendar day cells (edit TM/Card) & 'Thu tiền mặt' button (view monthly history)
    let calSwipeStart = null;
    let calLastSwipeTs = 0;
    let longPressState = null;
    let lastLongPressTs = 0;
    const LONG_PRESS_MS = 1000;

    function cancelLongPress() {
      if (!longPressState) return;
      if (longPressState.timer) clearTimeout(longPressState.timer);
      if (longPressState.visualTimer) clearTimeout(longPressState.visualTimer);
      if (longPressState.el) longPressState.el.classList.remove('is-long-pressing');
      longPressState = null;
    }

    function startLongPress(x, y, target) {
      cancelLongPress();
      if (!target || !target.closest) return;
      if (uiState.salonCashCollectMode) return;
      const salonCell = target.closest('.salon-cal-cell[data-date]');
      if (!salonCell) return;
      const dateISO = salonCell.getAttribute('data-date');
      if (!dateISO || !utils.parseISODate(dateISO)) return;

      const effHoliday =
        typeof calc.getEffectiveHolidayName === 'function'
          ? calc.getEffectiveHolidayName(dateISO, state)
          : (typeof utils.getPolandHoliday === 'function' ? utils.getPolandHoliday(dateISO) : '');
      const isHoliday = Boolean(effHoliday);
      const holdMs = isHoliday ? 1000 : 2000;

      const visualTimer = setTimeout(function () {
        if (longPressState && longPressState.el === salonCell) {
          salonCell.classList.add('is-long-pressing');
        }
      }, 160);

      const timer = setTimeout(function () {
        lastLongPressTs = Date.now();
        cancelLongPress();
        handleConfirmSalonHolidayLongPress(dateISO, !isHoliday);
      }, holdMs);

      longPressState = {
        el: salonCell,
        x: x,
        y: y,
        timer: timer,
        visualTimer: visualTimer
      };
    }

    function moveLongPress(x, y) {
      if (!longPressState) return;
      const dx = x - longPressState.x;
      const dy = y - longPressState.y;
      if (Math.hypot(dx, dy) > 14) {
        cancelLongPress();
      }
    }

    function startCalSwipe(x, y, target) {
      if (target && target.closest && target.closest('.emp-yearly-scroll-wrap')) {
        calSwipeStart = null;
        return;
      }
      const calEl = target && target.closest ? target.closest('.cal-swipeable') : null;
      if (!calEl) {
        calSwipeStart = null;
        return;
      }
      calSwipeStart = {
        x: x,
        y: y,
        time: Date.now(),
        kind: calEl.getAttribute('data-cal-type') || 'cal'
      };
    }

    function endCalSwipe(x, y) {
      if (!calSwipeStart) return;
      const dx = x - calSwipeStart.x;
      const dy = y - calSwipeStart.y;
      const elapsed = Date.now() - calSwipeStart.time;
      const kind = calSwipeStart.kind;
      calSwipeStart = null;
      if (elapsed > 1000) return;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        calLastSwipeTs = Date.now();
        if (kind === 'overview-emp-chart') {
          shiftOverviewChartMonth(dx < 0 ? 1 : -1);
          return;
        }
        if (kind === 'overview-monthly-chart') {
          shiftOverviewMonthlyChartWindow(dx < 0 ? 1 : -1);
          return;
        }
        if (kind === 'salon-monthly-chart') {
          shiftSalonMonthlyChartWindow(dx < 0 ? 1 : -1);
          return;
        }
        // Swipe left (dx < 0) => next month; swipe right (dx > 0) => previous month
        uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, dx < 0 ? 1 : -1);
        uiState.salonCashCollectMode = false;
        uiState.salonCashCollectSelectedDates = [];
        uiState.empTipPayModeEmpId = '';
        uiState.empTipPaySelectedDates = [];
        renderDaily();
      }
    }

    let lastTouchTs = 0;

    document.addEventListener(
      'touchstart',
      function (e) {
        lastTouchTs = Date.now();
        if (e.touches && e.touches.length === 1) {
          startCalSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
          startLongPress(e.touches[0].clientX, e.touches[0].clientY, e.target);
        } else {
          cancelLongPress();
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'touchmove',
      function (e) {
        if (e.touches && e.touches.length === 1) {
          moveLongPress(e.touches[0].clientX, e.touches[0].clientY);
        } else {
          cancelLongPress();
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'touchend',
      function (e) {
        lastTouchTs = Date.now();
        cancelLongPress();
        if (e.changedTouches && e.changedTouches.length === 1) {
          endCalSwipe(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'touchcancel',
      function () {
        lastTouchTs = Date.now();
        cancelLongPress();
        calSwipeStart = null;
      },
      { passive: true }
    );

    document.addEventListener('mousedown', function (e) {
      if (Date.now() - lastTouchTs < 650) return;
      if (e.button === 0) {
        startCalSwipe(e.clientX, e.clientY, e.target);
        startLongPress(e.clientX, e.clientY, e.target);
      }
    });

    document.addEventListener('mousemove', function (e) {
      if (longPressState) {
        moveLongPress(e.clientX, e.clientY);
      }
    });

    document.addEventListener('mouseup', function (e) {
      if (Date.now() - lastTouchTs < 650) return;
      cancelLongPress();
      if (e.button === 0) {
        endCalSwipe(e.clientX, e.clientY);
      }
    });

    document.addEventListener('mouseout', function (e) {
      if (
        longPressState &&
        longPressState.el &&
        e.target &&
        longPressState.el.contains(e.target) &&
        (!e.relatedTarget || !longPressState.el.contains(e.relatedTarget))
      ) {
        cancelLongPress();
      }
    });

    window.addEventListener(
      'scroll',
      function () {
        if (longPressState) cancelLongPress();
      },
      { passive: true }
    );

    document.addEventListener('contextmenu', function (e) {
      if (
        e.target &&
        e.target.closest &&
        ((uiState.overviewKpiEditMode && e.target.closest('#overview-kpi-grid .kpi-card[data-kpi-key]')) ||
          (uiState.salonKpiEditMode && e.target.closest('#salon-kpi-grid .kpi-card[data-salon-kpi-key]')) ||
          e.target.closest('#payroll-current-table-wrap [data-payroll-col]'))
      ) {
        e.preventDefault();
      }
    });

    // Long-press + drag-to-reorder for Payroll current table columns
    let lastPayrollColDragEndTs = 0;
    (function setupPayrollColDragReorder() {
      const COL_LONG_PRESS_MS = 280;
      let colDrag = null;
      let lastKPITouchTs = 0;

      function cleanupColDrag(saveOrder, ev) {
        if (!colDrag) return;
        const wasActive = Boolean(colDrag.active);
        if (wasActive) {
          lastPayrollColDragEndTs = Date.now();
          if (ev && ev.cancelable) ev.preventDefault();
        }
        if (colDrag.timer) clearTimeout(colDrag.timer);
        if (colDrag.ghostEl && colDrag.ghostEl.parentNode) {
          colDrag.ghostEl.parentNode.removeChild(colDrag.ghostEl);
        }
        if (colDrag.tableEl) {
          colDrag.tableEl
            .querySelectorAll('.is-payroll-col-dragging')
            .forEach(function (el) { el.classList.remove('is-payroll-col-dragging'); });
        }
        if (colDrag.wrapEl) {
          colDrag.wrapEl.classList.remove('is-payroll-wrap-dragging');
        }
        document.body.classList.remove('kpi-drag-lock');

        if (saveOrder && wasActive && colDrag.tableEl) {
          const domCols = Array.from(colDrag.tableEl.querySelectorAll('thead th[data-payroll-col]'))
            .map(function (el) { return el.getAttribute('data-payroll-col'); })
            .filter(Boolean);
          const current = getPayrollColOrder();
          const merged = [];
          domCols.forEach(function (k) {
            if (merged.indexOf(k) === -1) merged.push(k);
          });
          current.forEach(function (k) {
            if (merged.indexOf(k) === -1) merged.push(k);
          });
          savePayrollColOrder(merged);

          const ths = Array.from(colDrag.tableEl.querySelectorAll('thead th[data-payroll-col]'));
          const empIsFirst = ths.length > 0 && ths[0].getAttribute('data-payroll-col') === 'employee';
          colDrag.tableEl.querySelectorAll('[data-payroll-col]').forEach(function (cell) {
            if (empIsFirst && cell.getAttribute('data-payroll-col') === 'employee') {
              cell.classList.add('sticky-col');
            } else {
              cell.classList.remove('sticky-col');
            }
          });

          const resetBtn = document.getElementById('payroll-col-reset-btn');
          if (resetBtn) {
            if (isPayrollColOrderCustomized(merged)) resetBtn.classList.remove('hidden');
            else resetBtn.classList.add('hidden');
          }
        }
        colDrag = null;
      }

      function activateColDrag() {
        if (!colDrag || colDrag.active) return;
        const tableEl = colDrag.tableEl;
        const wrapEl = colDrag.wrapEl;
        const colKey = colDrag.colKey;
        if (!tableEl || !wrapEl || !colKey) return;

        const thEl = tableEl.querySelector('thead th[data-payroll-col="' + colKey + '"]');
        if (!thEl) return;
        const rect = thEl.getBoundingClientRect();

        const ghostEl = document.createElement('div');
        ghostEl.className = 'payroll-col-ghost';
        ghostEl.textContent = thEl.textContent.trim();
        ghostEl.style.left = rect.left + 'px';
        ghostEl.style.top = rect.top + 'px';
        ghostEl.style.width = Math.max(70, rect.width) + 'px';
        ghostEl.style.height = rect.height + 'px';
        document.body.appendChild(ghostEl);

        tableEl
          .querySelectorAll('[data-payroll-col="' + colKey + '"]')
          .forEach(function (el) { el.classList.add('is-payroll-col-dragging'); });
        wrapEl.classList.add('is-payroll-wrap-dragging');
        document.body.classList.add('kpi-drag-lock');

        colDrag.active = true;
        colDrag.ghostEl = ghostEl;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(25); } catch (err) { /* ignore */ }
        }
      }

      function startColDragCandidate(x, y, target) {
        cleanupColDrag(false);
        if (!uiState.payrollColEditMode) return;
        if (!target || !target.closest) return;
        if (target.closest('#payroll-current-table-wrap select, #payroll-current-table-wrap input')) return;
        const cellEl = target.closest('#payroll-current-table-wrap [data-payroll-col]');
        if (!cellEl) return;
        const wrapEl = document.getElementById('payroll-current-table-wrap');
        const tableEl = wrapEl ? wrapEl.querySelector('.payroll-current-table') : null;
        if (!wrapEl || !tableEl) return;

        const colKey = cellEl.getAttribute('data-payroll-col');
        if (!colKey) return;

        const timer = setTimeout(activateColDrag, COL_LONG_PRESS_MS);
        colDrag = {
          colKey: colKey,
          wrapEl: wrapEl,
          tableEl: tableEl,
          ghostEl: null,
          startX: x,
          startY: y,
          active: false,
          timer: timer
        };
      }

      function moveColDrag(x, y, ev) {
        if (!colDrag) return;
        const dx = x - colDrag.startX;
        const dy = y - colDrag.startY;
        if (!colDrag.active) {
          if (Math.hypot(dx, dy) > 10) {
            cleanupColDrag(false);
          }
          return;
        }
        if (ev && ev.cancelable) ev.preventDefault();
        if (colDrag.ghostEl) {
          colDrag.ghostEl.style.transform = 'translate3d(' + dx + 'px, 0, 0) scale(1.03)';
        }
        const ths = Array.from(colDrag.tableEl.querySelectorAll('thead th[data-payroll-col]'));
        let dragIdx = -1;
        let targetIdx = -1;
        let targetKey = '';
        for (let i = 0; i < ths.length; i++) {
          const k = ths[i].getAttribute('data-payroll-col');
          if (k === colDrag.colKey) dragIdx = i;
          const r = ths[i].getBoundingClientRect();
          if (k !== colDrag.colKey && x >= r.left && x <= r.right) {
            targetIdx = i;
            targetKey = k;
          }
        }
        if (dragIdx !== -1 && targetIdx !== -1 && targetKey) {
          Array.from(colDrag.tableEl.rows).forEach(function (tr) {
            const dragCell = tr.querySelector('[data-payroll-col="' + colDrag.colKey + '"]');
            const targetCell = tr.querySelector('[data-payroll-col="' + targetKey + '"]');
            if (dragCell && targetCell) {
              if (dragIdx < targetIdx) {
                tr.insertBefore(dragCell, targetCell.nextSibling);
              } else {
                tr.insertBefore(dragCell, targetCell);
              }
            }
          });
        }
      }

      document.addEventListener(
        'touchstart',
        function (e) {
          lastKPITouchTs = Date.now();
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            startColDragCandidate(t.clientX, t.clientY, e.target);
          } else if (colDrag) {
            cleanupColDrag(false);
          }
        },
        { passive: true }
      );
      document.addEventListener(
        'touchmove',
        function (e) {
          if (!colDrag) return;
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            moveColDrag(t.clientX, t.clientY, e);
          }
        },
        { passive: false }
      );
      document.addEventListener(
        'touchend',
        function (e) {
          lastKPITouchTs = Date.now();
          cleanupColDrag(true, e);
        },
        { passive: false }
      );
      document.addEventListener('touchcancel', function () {
        lastKPITouchTs = Date.now();
        cleanupColDrag(false);
      });
      document.addEventListener('mousedown', function (e) {
        if (Date.now() - lastKPITouchTs < 700) return;
        if (e.button === 0) {
          startColDragCandidate(e.clientX, e.clientY, e.target);
        }
      });
      document.addEventListener('mousemove', function (e) {
        if (colDrag) {
          moveColDrag(e.clientX, e.clientY, e);
        }
      });
      document.addEventListener('mouseup', function (e) {
        cleanupColDrag(true, e);
      });
    })();

    // Long-press (1s) + drag-to-reorder for Overview & Salon KPI cards (only when Sửa vị trí mode is active)
    let lastKPIDragEndTs = 0;
    function setupGridKPIDragReorder(opts) {
      const KPI_LONG_PRESS_MS = 1000;
      const gridId = opts.gridId;
      const cardAttr = opts.cardAttr;
      const resetBtnId = opts.resetBtnId;
      const isEditModeFn = opts.isEditModeFn;
      const getOrderFn = opts.getOrderFn;
      const saveOrderFn = opts.saveOrderFn;
      const isCustomizedFn = opts.isCustomizedFn;

      let kpiDrag = null;
      let lastTouchTs = 0;

      function swapDOMNodes(a, b) {
        if (!a || !b || a === b || !a.parentNode || a.parentNode !== b.parentNode) return;
        const parent = a.parentNode;
        const aNext = a.nextSibling;
        const bNext = b.nextSibling;
        if (aNext === b) {
          parent.insertBefore(b, a);
        } else if (bNext === a) {
          parent.insertBefore(a, b);
        } else {
          parent.insertBefore(a, bNext);
          parent.insertBefore(b, aNext);
        }
      }

      function cleanupKPIDrag(saveOrder, ev) {
        if (!kpiDrag) return;
        const wasActive = Boolean(kpiDrag.active);
        if (wasActive) {
          lastKPIDragEndTs = Date.now();
          if (ev && ev.cancelable) ev.preventDefault();
        }
        if (kpiDrag.timer) clearTimeout(kpiDrag.timer);
        if (kpiDrag.ghostEl && kpiDrag.ghostEl.parentNode) {
          kpiDrag.ghostEl.parentNode.removeChild(kpiDrag.ghostEl);
        }
        if (kpiDrag.cardEl) {
          kpiDrag.cardEl.classList.remove('is-kpi-placeholder');
        }
        if (kpiDrag.swapTargetEl) {
          kpiDrag.swapTargetEl.classList.remove('is-kpi-swap-target');
        }
        if (kpiDrag.gridEl) {
          kpiDrag.gridEl.classList.remove('is-kpi-grid-dragging');
        }
        document.body.classList.remove('kpi-drag-lock');

        if (saveOrder && wasActive && kpiDrag.gridEl) {
          if (kpiDrag.swapTargetEl && kpiDrag.cardEl && kpiDrag.swapTargetEl !== kpiDrag.cardEl) {
            swapDOMNodes(kpiDrag.cardEl, kpiDrag.swapTargetEl);
          }
          const domKeys = Array.from(kpiDrag.gridEl.querySelectorAll('.kpi-card[' + cardAttr + ']'))
            .map(function (el) { return el.getAttribute(cardAttr); })
            .filter(Boolean);
          const current = getOrderFn();
          const merged = [];
          domKeys.forEach(function (k) {
            if (merged.indexOf(k) === -1) merged.push(k);
          });
          current.forEach(function (k) {
            if (merged.indexOf(k) === -1) merged.push(k);
          });
          saveOrderFn(merged);
          const resetBtn = resetBtnId ? document.getElementById(resetBtnId) : null;
          if (resetBtn) {
            if (isCustomizedFn(merged)) resetBtn.classList.remove('hidden');
            else resetBtn.classList.add('hidden');
          }
        }
        kpiDrag = null;
      }

      function activateKPIDrag() {
        if (!kpiDrag || kpiDrag.active) return;
        if (!isEditModeFn()) {
          cleanupKPIDrag(false);
          return;
        }
        const cardEl = kpiDrag.cardEl;
        const gridEl = kpiDrag.gridEl;
        if (!cardEl || !gridEl) return;

        const rect = cardEl.getBoundingClientRect();
        const ghostEl = cardEl.cloneNode(true);
        ghostEl.classList.add('kpi-card-ghost');
        ghostEl.style.left = rect.left + 'px';
        ghostEl.style.top = rect.top + 'px';
        ghostEl.style.width = rect.width + 'px';
        ghostEl.style.height = rect.height + 'px';
        document.body.appendChild(ghostEl);

        cardEl.classList.add('is-kpi-placeholder');
        gridEl.classList.add('is-kpi-grid-dragging');
        document.body.classList.add('kpi-drag-lock');

        kpiDrag.active = true;
        kpiDrag.ghostEl = ghostEl;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(25); } catch (err) { /* ignore */ }
        }
      }

      function startKPIDragCandidate(x, y, target) {
        cleanupKPIDrag(false);
        if (!isEditModeFn() || !target || !target.closest) return;
        const cardEl = target.closest('#' + gridId + ' .kpi-card[' + cardAttr + ']');
        if (!cardEl) return;
        const gridEl = document.getElementById(gridId);
        if (!gridEl) return;

        const timer = setTimeout(activateKPIDrag, KPI_LONG_PRESS_MS);
        kpiDrag = {
          cardEl: cardEl,
          gridEl: gridEl,
          ghostEl: null,
          swapTargetEl: null,
          startX: x,
          startY: y,
          active: false,
          timer: timer
        };
      }

      function moveKPIDrag(x, y, ev) {
        if (!kpiDrag) return;
        const dx = x - kpiDrag.startX;
        const dy = y - kpiDrag.startY;
        if (!kpiDrag.active) {
          if (Math.hypot(dx, dy) > 10) {
            cleanupKPIDrag(false);
          }
          return;
        }
        if (ev && ev.cancelable) ev.preventDefault();
        if (kpiDrag.ghostEl) {
          kpiDrag.ghostEl.style.transform = 'translate3d(' + dx + 'px, ' + dy + 'px, 0) scale(1.04)';
        }
        const cards = Array.from(kpiDrag.gridEl.querySelectorAll('.kpi-card[' + cardAttr + ']'));
        let hitCard = null;
        for (let i = 0; i < cards.length; i++) {
          const other = cards[i];
          if (other === kpiDrag.cardEl) continue;
          const r = other.getBoundingClientRect();
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            hitCard = other;
            break;
          }
        }
        if (kpiDrag.swapTargetEl && kpiDrag.swapTargetEl !== hitCard) {
          kpiDrag.swapTargetEl.classList.remove('is-kpi-swap-target');
        }
        kpiDrag.swapTargetEl = hitCard;
        if (hitCard) {
          hitCard.classList.add('is-kpi-swap-target');
        }
      }

      document.addEventListener(
        'touchstart',
        function (e) {
          lastTouchTs = Date.now();
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            startKPIDragCandidate(t.clientX, t.clientY, e.target);
          } else if (kpiDrag) {
            cleanupKPIDrag(false);
          }
        },
        { passive: true }
      );
      document.addEventListener(
        'touchmove',
        function (e) {
          if (!kpiDrag) return;
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            moveKPIDrag(t.clientX, t.clientY, e);
          }
        },
        { passive: false }
      );
      document.addEventListener(
        'touchend',
        function (e) {
          lastTouchTs = Date.now();
          cleanupKPIDrag(true, e);
        },
        { passive: false }
      );
      document.addEventListener('touchcancel', function () {
        lastTouchTs = Date.now();
        cleanupKPIDrag(false);
      });

      document.addEventListener('mousedown', function (e) {
        if (Date.now() - lastTouchTs < 700) return;
        if (e.button === 0) {
          startKPIDragCandidate(e.clientX, e.clientY, e.target);
        }
      });
      document.addEventListener('mousemove', function (e) {
        if (kpiDrag) {
          moveKPIDrag(e.clientX, e.clientY, e);
        }
      });
      document.addEventListener('mouseup', function (e) {
        cleanupKPIDrag(true, e);
      });
    }

    setupGridKPIDragReorder({
      gridId: 'overview-kpi-grid',
      cardAttr: 'data-kpi-key',
      resetBtnId: 'overview-kpi-reset-btn',
      isEditModeFn: function () { return Boolean(uiState.overviewKpiEditMode); },
      getOrderFn: getOverviewKPIOrder,
      saveOrderFn: saveOverviewKPIOrder,
      isCustomizedFn: isOverviewKPIOrderCustomized
    });

    setupGridKPIDragReorder({
      gridId: 'salon-kpi-grid',
      cardAttr: 'data-salon-kpi-key',
      resetBtnId: 'salon-kpi-reset-btn',
      isEditModeFn: function () { return Boolean(uiState.salonKpiEditMode); },
      getOrderFn: getSalonKPIOrder,
      saveOrderFn: saveSalonKPIOrder,
      isCustomizedFn: isSalonKPIOrderCustomized
    });

    // Long-press (1s) + drag-to-reorder for Employee Settings Grid when in Sửa vị trí mode
    (function setupEmployeeSettingsDragReorder() {
      const EMP_LONG_PRESS_MS = 1000;
      let empDrag = null;
      let lastEmpTouchTs = 0;

      function cleanupEmpDrag(saveDraft, ev) {
        if (!empDrag) return;
        const wasActive = Boolean(empDrag.active);
        if (wasActive && ev && ev.cancelable) ev.preventDefault();
        if (empDrag.timer) clearTimeout(empDrag.timer);
        if (empDrag.ghostEl && empDrag.ghostEl.parentNode) {
          empDrag.ghostEl.parentNode.removeChild(empDrag.ghostEl);
        }
        if (empDrag.cardEl) empDrag.cardEl.classList.remove('is-emp-placeholder');
        document.body.classList.remove('kpi-drag-lock');

        if (saveDraft && wasActive && empDrag.gridEl) {
          const cards = Array.from(empDrag.gridEl.querySelectorAll('[data-emp-reorder-id]'));
          uiState.empReorderDraftIds = cards
            .map(function (el) { return el.getAttribute('data-emp-reorder-id'); })
            .filter(Boolean);
          cards.forEach(function (el, idx) {
            const numEl = el.querySelector('.emp-order-num');
            if (numEl) numEl.textContent = String(idx + 1);
          });
        }
        empDrag = null;
      }

      function activateEmpDrag() {
        if (!empDrag || empDrag.active) return;
        const cardEl = empDrag.cardEl;
        const gridEl = empDrag.gridEl;
        if (!cardEl || !gridEl) return;

        const rect = cardEl.getBoundingClientRect();
        const ghostEl = cardEl.cloneNode(true);
        ghostEl.classList.add('emp-card-ghost');
        ghostEl.style.left = rect.left + 'px';
        ghostEl.style.top = rect.top + 'px';
        ghostEl.style.width = rect.width + 'px';
        ghostEl.style.height = rect.height + 'px';
        document.body.appendChild(ghostEl);

        cardEl.classList.add('is-emp-placeholder');
        document.body.classList.add('kpi-drag-lock');
        empDrag.active = true;
        empDrag.ghostEl = ghostEl;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(25); } catch (err) { /* ignore */ }
        }
      }

      function startEmpDragCandidate(x, y, target) {
        cleanupEmpDrag(false);
        if (!uiState.empReorderMode || !target || !target.closest) return;
        const cardEl = target.closest('#emp-settings-grid [data-emp-reorder-id]');
        if (!cardEl) return;
        const gridEl = document.getElementById('emp-settings-grid');
        if (!gridEl) return;

        const timer = setTimeout(activateEmpDrag, EMP_LONG_PRESS_MS);
        empDrag = {
          cardEl: cardEl,
          gridEl: gridEl,
          ghostEl: null,
          startX: x,
          startY: y,
          active: false,
          timer: timer
        };
      }

      function moveEmpDrag(x, y, ev) {
        if (!empDrag) return;
        const dx = x - empDrag.startX;
        const dy = y - empDrag.startY;
        if (!empDrag.active) {
          if (Math.hypot(dx, dy) > 10) cleanupEmpDrag(false);
          return;
        }
        if (ev && ev.cancelable) ev.preventDefault();
        if (empDrag.ghostEl) {
          empDrag.ghostEl.style.transform = 'translate3d(' + dx + 'px, ' + dy + 'px, 0) scale(1.03)';
        }
        const cards = Array.from(empDrag.gridEl.querySelectorAll('[data-emp-reorder-id]'));
        for (let i = 0; i < cards.length; i++) {
          const other = cards[i];
          if (other === empDrag.cardEl) continue;
          const r = other.getBoundingClientRect();
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            const cardIdx = cards.indexOf(empDrag.cardEl);
            if (cardIdx < i) {
              empDrag.gridEl.insertBefore(empDrag.cardEl, other.nextSibling);
            } else {
              empDrag.gridEl.insertBefore(empDrag.cardEl, other);
            }
            break;
          }
        }
      }

      document.addEventListener(
        'touchstart',
        function (e) {
          lastEmpTouchTs = Date.now();
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            startEmpDragCandidate(t.clientX, t.clientY, e.target);
          } else if (empDrag) {
            cleanupEmpDrag(false);
          }
        },
        { passive: true }
      );
      document.addEventListener(
        'touchmove',
        function (e) {
          if (!empDrag) return;
          if (e.touches && e.touches.length === 1) {
            const t = e.touches[0];
            moveEmpDrag(t.clientX, t.clientY, e);
          }
        },
        { passive: false }
      );
      document.addEventListener(
        'touchend',
        function (e) {
          lastEmpTouchTs = Date.now();
          cleanupEmpDrag(true, e);
        },
        { passive: false }
      );
      document.addEventListener('touchcancel', function () {
        lastEmpTouchTs = Date.now();
        cleanupEmpDrag(false);
      });
      document.addEventListener('mousedown', function (e) {
        if (Date.now() - lastEmpTouchTs < 700) return;
        if (e.button === 0) startEmpDragCandidate(e.clientX, e.clientY, e.target);
      });
      document.addEventListener('mousemove', function (e) {
        if (empDrag) moveEmpDrag(e.clientX, e.clientY, e);
      });
      document.addEventListener('mouseup', function (e) {
        cleanupEmpDrag(true, e);
      });
    })();

    document.addEventListener('click', async function (e) {
      if (e.target.closest('.payroll-current-table') && Date.now() - lastPayrollColDragEndTs < 600) {
        return;
      }

      const kpiCardEl = e.target.closest('#overview-kpi-grid .kpi-card[data-kpi-key]');
      if (kpiCardEl) {
        if (uiState.overviewKpiEditMode) return;
        if (Date.now() - lastKPIDragEndTs < 450) return;
        const kpiKey = kpiCardEl.getAttribute('data-kpi-key');
        if (kpiKey) openOverviewKPIDetailModal(kpiKey);
        return;
      }

      const salonKpiCardEl = e.target.closest('#salon-kpi-grid .kpi-card[data-salon-kpi-key]');
      if (salonKpiCardEl) {
        if (uiState.salonKpiEditMode) return;
        if (Date.now() - lastKPIDragEndTs < 450) return;
        const salonKpiKey = salonKpiCardEl.getAttribute('data-salon-kpi-key');
        if (salonKpiKey) openSalonKPIDetailModal(salonKpiKey);
        return;
      }

      const gotoBtn = e.target.closest('[data-goto-tab]');
      if (gotoBtn) {
        switchTab(gotoBtn.getAttribute('data-goto-tab'));
        return;
      }

      const actEl = e.target.closest('[data-action]');
      if (actEl) {
        const action = actEl.getAttribute('data-action');

        if (action === 'edit-gemini-key') {
          uiState.geminiKeyEditing = true;
          if (uiState.activeTab === 'settings') renderSettings();
          return;
        }
        if (action === 'cancel-edit-gemini-key') {
          uiState.geminiKeyEditing = false;
          if (uiState.activeTab === 'settings') renderSettings();
          return;
        }
        if (action === 'delete-gemini-key') {
          const conf = await askConfirm({
            title: '🗑️ Xóa Gemini API Key',
            message: 'Bạn có chắc muốn xóa API Key?',
            confirmLabel: 'Xóa key',
            confirmClass: 'btn-danger'
          });
          if (!conf || !conf.confirmed) return;
          const curModel = getActiveGeminiConfig().model;
          await saveUserGeminiKey('', curModel);
          uiState.geminiKeyError = false;
          uiState.geminiKeyEditing = false;
          utils.showToast('Đã xóa Gemini API Key.', 'info');
          renderSettings();
          return;
        }
        if (action === 'open-salon-settings-modal') {
          try {
            const isReadOnly = Boolean(getSuperAdminInspectFlags().isLockedReadOnly);
            const stSettings = (state && state.settings) || {};
            const curName = String(getAppName() || 'Salon của tôi').slice(0, 15);
            const curStreet = String(stSettings.salonStreet || '');
            const curHouse = String(stSettings.salonHouseNumber || '');
            let curPostalCode = String(stSettings.salonPostalCode || '').trim();
            let curCity = String(stSettings.salonCity || '').trim();
            if (!curPostalCode && !curCity && stSettings.salonPostalCity) {
              const legacy = String(stSettings.salonPostalCity || '').trim();
              const m = legacy.match(/^([0-9A-Za-z\-]{3,10})\s+(.+)$/);
              if (m) {
                curPostalCode = m[1];
                curCity = m[2];
              } else {
                curCity = legacy;
              }
            }
            const curEmail = String(stSettings.salonEmail || '');
            const curPhone = String(stSettings.salonPhone || '');
            const roAttrs = isReadOnly ? ' disabled readonly' : '';
            const modalButtons = [{ label: 'Đóng', className: 'btn-outline' }];
            if (!isReadOnly) {
              modalButtons.push({
                label: '💾 Lưu',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  if (getSuperAdminInspectFlags().isLockedReadOnly) return;
                  const nameVal = String((bodyEl.querySelector('#salon-cfg-name') && bodyEl.querySelector('#salon-cfg-name').value) || '').trim().slice(0, 15);
                  if (!nameVal) {
                    utils.showToast('Vui lòng nhập Tên salon.', 'warning');
                    return;
                  }
                  const postalCodeVal = String((bodyEl.querySelector('#salon-cfg-postal-code') && bodyEl.querySelector('#salon-cfg-postal-code').value) || '').trim();
                  const cityVal = String((bodyEl.querySelector('#salon-cfg-city') && bodyEl.querySelector('#salon-cfg-city').value) || '').trim();
                  state.settings = state.settings || {};
                  state.settings.appName = nameVal;
                  state.settings.salonStreet = String((bodyEl.querySelector('#salon-cfg-street') && bodyEl.querySelector('#salon-cfg-street').value) || '').trim();
                  state.settings.salonHouseNumber = String((bodyEl.querySelector('#salon-cfg-house') && bodyEl.querySelector('#salon-cfg-house').value) || '').trim();
                  state.settings.salonPostalCode = postalCodeVal;
                  state.settings.salonCity = cityVal;
                  state.settings.salonPostalCity = [postalCodeVal, cityVal].filter(Boolean).join(' ');
                  state.settings.salonEmail = String((bodyEl.querySelector('#salon-cfg-email') && bodyEl.querySelector('#salon-cfg-email').value) || '').trim();
                  state.settings.salonPhone = String((bodyEl.querySelector('#salon-cfg-phone') && bodyEl.querySelector('#salon-cfg-phone').value) || '').trim();
                  storage.saveStateRaw(state);
                  if (App.supabaseSync) {
                    const sid = (App.supabaseSync.authState && App.supabaseSync.authState.activeSalonId) || 'default';
                    if (typeof App.supabaseSync.syncRenamedSalonName === 'function') {
                      App.supabaseSync.syncRenamedSalonName(sid, nameVal, state);
                    } else if (typeof App.supabaseSync.setCachedSalonName === 'function') {
                      App.supabaseSync.setCachedSalonName(sid, nameVal);
                    }
                  }
                  close();
                  renderSystemChrome();
                  if (uiState.activeTab === 'settings') renderSettings();
                  utils.showToast('Đã lưu cài đặt salon "' + nameVal + '".', 'success');
                }
              });
            }
            openModal({
              title: isReadOnly ? '👁️ Xem cài đặt salon' : '🏪 Cài đặt salon',
              bodyHTML:
                '<div class="form-group">' +
                '  <label class="form-label" for="salon-cfg-name">Tên salon * <span class="small text-muted">(tối đa 15 ký tự)</span></label>' +
                '  <input id="salon-cfg-name" class="input" type="text" maxlength="15" value="' + utils.escapeHTML(curName) + '" placeholder="Salon của tôi"' + roAttrs + ' />' +
                '</div>' +
                '<div class="grid grid-2" style="gap:10px">' +
                '  <div class="form-group">' +
                '    <label class="form-label" for="salon-cfg-street">Đường phố</label>' +
                '    <input id="salon-cfg-street" class="input" type="text" value="' + utils.escapeHTML(curStreet) + '" placeholder="Nhập tên đường..."' + roAttrs + ' />' +
                '  </div>' +
                '  <div class="form-group">' +
                '    <label class="form-label" for="salon-cfg-house">Số nhà</label>' +
                '    <input id="salon-cfg-house" class="input" type="text" value="' + utils.escapeHTML(curHouse) + '" placeholder="VD: 12A/4..."' + roAttrs + ' />' +
                '  </div>' +
                '</div>' +
                '<div class="grid grid-2" style="gap:10px">' +
                '  <div class="form-group">' +
                '    <label class="form-label" for="salon-cfg-postal-code">Mã bưu điện</label>' +
                '    <input id="salon-cfg-postal-code" class="input" type="text" value="' + utils.escapeHTML(curPostalCode) + '" placeholder="VD: 00-001"' + roAttrs + ' />' +
                '  </div>' +
                '  <div class="form-group">' +
                '    <label class="form-label" for="salon-cfg-city">Thành phố</label>' +
                '    <input id="salon-cfg-city" class="input" type="text" value="' + utils.escapeHTML(curCity) + '" placeholder="VD: Warszawa"' + roAttrs + ' />' +
                '  </div>' +
                '</div>' +
                '<div class="grid grid-2" style="gap:10px">' +
                '  <div class="form-group mb-0">' +
                '    <label class="form-label" for="salon-cfg-email">Email</label>' +
                '    <input id="salon-cfg-email" class="input" type="email" value="' + utils.escapeHTML(curEmail) + '" placeholder="salon@example.com"' + roAttrs + ' />' +
                '  </div>' +
                '  <div class="form-group mb-0">' +
                '    <label class="form-label" for="salon-cfg-phone">Số điện thoại</label>' +
                '    <input id="salon-cfg-phone" class="input" type="tel" value="' + utils.escapeHTML(curPhone) + '" placeholder="Nhập số điện thoại..."' + roAttrs + ' />' +
                '  </div>' +
                '</div>',
              buttons: modalButtons,
              onMount: function (bodyEl) {
                if (!isReadOnly) {
                  const inp = bodyEl.querySelector('#salon-cfg-name');
                  if (inp) setTimeout(function () { inp.focus(); }, 40);
                }
              }
            });
          } catch (e) { /* ignore */ }
          return;
        }
        if (action === 'edit-app-name-mode') {
          uiState.appNameEditMode = true;
          renderSettings();
          const inp = document.getElementById('settings-app-name');
          if (inp) setTimeout(function () { inp.focus(); }, 20);
          return;
        }
        if (action === 'cancel-app-name-mode') {
          uiState.appNameEditMode = false;
          renderSettings();
          return;
        }
        if (action === 'save-app-name-setting') {
          const inp = document.getElementById('settings-app-name');
          const v = inp ? inp.value.trim() : '';
          if (!v) {
            utils.showToast('Vui lòng nhập tên ứng dụng.', 'warning');
            if (inp) inp.focus();
            return;
          }
          state.settings = state.settings || {};
          state.settings.appName = v;
          storage.saveStateRaw(state);
          if (App.supabaseSync) {
            const sid = (App.supabaseSync.authState && App.supabaseSync.authState.activeSalonId) || 'default';
            if (typeof App.supabaseSync.syncRenamedSalonName === 'function') {
              App.supabaseSync.syncRenamedSalonName(sid, v, state);
            } else if (typeof App.supabaseSync.setCachedSalonName === 'function') {
              App.supabaseSync.setCachedSalonName(sid, v);
            }
          }
          const hdr = document.getElementById('header-app-name');
          if (hdr) hdr.textContent = v;
          document.title = v + ' — Quản Lý Doanh Thu & Tính Lương';
          uiState.appNameEditMode = false;
          renderSystemChrome();
          renderSettings();
          utils.showToast('Đã lưu tên ứng dụng!', 'success');
          return;
        }
        if (action === 'edit-review-bonus-mode') {
          uiState.reviewBonusEditMode = true;
          renderSettings();
          return;
        }
        if (action === 'cancel-review-bonus-mode') {
          uiState.reviewBonusEditMode = false;
          renderSettings();
          return;
        }
        if (action === 'toggle-salon-cash-history') {
          uiState.salonCashHistoryExpanded = !uiState.salonCashHistoryExpanded;
          renderSalon();
          return;
        }
        if (action === 'select-emp-info-profile') {
          const empId = actEl.getAttribute('data-emp-id');
          if (empId) {
            uiState.employeesSelectedInfoId = uiState.employeesSelectedInfoId === empId ? '' : empId;
            uiState.empInfoExpandedPastKey = '';
            renderEmployees();
          }
          return;
        }
        if (action === 'collapse-emp-info-profile') {
          uiState.employeesSelectedInfoId = '';
          uiState.empInfoExpandedPastKey = '';
          renderEmployees();
          return;
        }
        if (action === 'select-emp-settings-profile') {
          const empId = actEl.getAttribute('data-emp-id');
          if (empId) {
            const isClosing = uiState.employeesConfigSelectedId === empId;
            uiState.employeesConfigSelectedId = isClosing ? '' : empId;
            uiState.empCfgRatingsOpen = false;
            uiState.empCfgSalaryHistoryOpen = false;
            renderEmployees();
          }
          return;
        }
        if (action === 'collapse-emp-settings-detail') {
          uiState.employeesConfigSelectedId = '';
          uiState.empCfgRatingsOpen = false;
          uiState.empCfgSalaryHistoryOpen = false;
          renderEmployees();
          return;
        }
        if (action === 'toggle-emp-cfg-ratings') {
          uiState.empCfgRatingsOpen = !uiState.empCfgRatingsOpen;
          renderEmployees();
          return;
        }
        if (action === 'toggle-emp-cfg-salary-history') {
          uiState.empCfgSalaryHistoryOpen = !uiState.empCfgSalaryHistoryOpen;
          renderEmployees();
          return;
        }
        if (action === 'toggle-emp-reorder-mode') {
          const workingEmps = getActiveEmployees();
          uiState.empReorderMode = true;
          uiState.empReorderDraftIds = workingEmps.map(function (e) { return e.id; });
          uiState.employeesConfigSelectedId = '';
          renderEmployees();
          return;
        }
        if (action === 'cancel-emp-reorder') {
          uiState.empReorderMode = false;
          uiState.empReorderDraftIds = [];
          renderEmployees();
          return;
        }
        if (action === 'save-emp-reorder') {
          const gridEl = document.getElementById('emp-settings-grid');
          const domIds = gridEl
            ? Array.from(gridEl.querySelectorAll('[data-emp-reorder-id]'))
                .map(function (el) { return el.getAttribute('data-emp-reorder-id'); })
                .filter(Boolean)
            : (Array.isArray(uiState.empReorderDraftIds) ? uiState.empReorderDraftIds.slice() : []);
          const allEmps = Array.isArray(state.employees) ? state.employees : [];
          const activeById = {};
          allEmps.forEach(function (e) {
            if (e && !e.isHidden && e.id) activeById[e.id] = e;
          });
          const reorderedActive = [];
          domIds.forEach(function (id) {
            if (activeById[id]) {
              reorderedActive.push(activeById[id]);
              delete activeById[id];
            }
          });
          allEmps.forEach(function (e) {
            if (e && !e.isHidden && e.id && activeById[e.id]) reorderedActive.push(e);
          });
          const resignedPreserved = allEmps.filter(function (e) { return Boolean(e && e.isHidden); });
          const nextEmployees = reorderedActive.concat(resignedPreserved);

          storage.commitMutation(state, {
            action: 'CONFIG',
            entityType: 'employees',
            entityId: 'reorder',
            employeeId: '',
            employeeName: reorderedActive.length + ' nhân viên',
            date: '',
            oldValue: allEmps,
            newValue: nextEmployees,
            reason: 'Sắp xếp vị trí nhân viên',
            description: 'Cập nhật thứ tự hiển thị nhân viên',
            mutate: function (st) {
              st.employees = nextEmployees;
            }
          });
          uiState.empReorderMode = false;
          uiState.empReorderDraftIds = [];
          utils.showToast('Đã lưu vị trí nhân viên mới!', 'success');
          renderAll();
          return;
        }
        if (action === 'save-emp-cfg-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = getEmployee(empId);
          if (!emp) return;
          const emailInp = document.getElementById('emp-cfg-email');
          const codeInp = document.getElementById('emp-cfg-access-code');
          const emailVal = emailInp ? emailInp.value.trim().toLowerCase() : '';
          if (!emailVal || emailVal.indexOf('@') === -1) {
            utils.showToast('Vui lòng nhập Email nhân viên hợp lệ.', 'error');
            if (emailInp) emailInp.focus();
            return;
          }
          const newCode =
            !codeInp || !/^\d{6}$/.test(codeInp.value.trim())
              ? (App.supabaseSync ? App.supabaseSync.generate6DigitCode() : String(Math.floor(100000 + Math.random() * 900000)))
              : codeInp.value.trim();
          emp.email = emailVal;
          emp.accessCode = newCode;
          if (codeInp) codeInp.value = newCode;

          if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'owner') {
            actEl.disabled = true;
            App.supabaseSync.provisionStaffAccess(emp, newCode).then(function (res) {
              actEl.disabled = false;
              if (res && res.ok) {
                emp.codeVersion = res.codeVersion;
                storage.saveStateRaw(state);
                utils.showToast('Đã lưu Email & cấp mã (' + newCode + ') cho ' + (emp.name || '') + '!', 'success');
                renderEmployees();
              } else {
                storage.saveStateRaw(state);
                utils.showToast((res && res.error) || 'Đã lưu local, nhưng chưa đồng bộ được tài khoản.', 'warning');
              }
            });
          } else {
            emp.codeVersion = (Number(emp.codeVersion) || 0) + 1;
            storage.saveStateRaw(state);
            utils.showToast('Đã lưu Email & Mã kích hoạt (' + newCode + ')!', 'success');
            renderEmployees();
          }
          return;
        }
        if (action === 'view-resigned-emp-info') {
          openResignedEmployeeInfoModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'toggle-resigned-expand') {
          uiState.resignedEmpsExpanded = !uiState.resignedEmpsExpanded;
          renderEmployees();
          return;
        }
        if (action === 'edit-zus-label') {
          const currentLabel = calc.getZusLabel(state);
          openModal({
            title: '✏️ Đổi tên mục ' + currentLabel,
            bodyHTML:
              '<div class="small text-muted mb-2">Tên này sẽ tự động đồng bộ sang Cài đặt nhân viên, Thông tin nhân viên, Bảng lương, Phiếu lương và Chi phí vận hành salon.</div>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="zus-label-modal-input">Tên hiển thị mới *</label>' +
              '  <input id="zus-label-modal-input" class="input" type="text" maxlength="30" value="' + utils.escapeHTML(currentLabel) + '" placeholder="Ví dụ: ZUS, Nhậu..." />' +
              '</div>',
            buttons: [
              { label: 'Hủy', className: 'btn-outline' },
              {
                label: '💾 Lưu tên',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  const inp = bodyEl.querySelector('#zus-label-modal-input');
                  const nextLabel = (inp ? inp.value.trim() : '') || 'ZUS';
                  storage.commitMutation(state, {
                    action: 'CONFIG',
                    entityType: 'settings',
                    entityId: 'zusLabel',
                    employeeId: '',
                    employeeName: 'Salon',
                    date: '',
                    oldValue: { zusLabel: currentLabel },
                    newValue: { zusLabel: nextLabel },
                    reason: 'Đổi tên mục ZUS thành ' + nextLabel,
                    description: 'Đổi tên mục ' + currentLabel + ' -> ' + nextLabel,
                    mutate: function (st) {
                      st.settings = st.settings && typeof st.settings === 'object' ? st.settings : {};
                      st.settings.zusLabel = nextLabel;
                    }
                  });
                  close();
                  utils.showToast('Đã đổi tên mục thành "' + nextLabel + '"!', 'success');
                  renderAll();
                }
              }
            ],
            onMount: function (bodyEl) {
              const inp = bodyEl.querySelector('#zus-label-modal-input');
              if (inp) setTimeout(function () { inp.focus(); inp.select(); }, 40);
            }
          });
          return;
        }
        if (action === 'open-emp-cfg-note-modal') {
          openEmpConfigNoteModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'save-emp-settings-detail') {
          await handleSaveEmployeeSettingsDetail(actEl.getAttribute('data-emp-id'), actEl);
          return;
        }
        if (action === 'copy-emp-cfg-access') {
          const emailInp = document.getElementById('emp-cfg-email');
          const codeInp = document.getElementById('emp-cfg-access-code');
          const txt =
            'Email: ' + (emailInp ? emailInp.value.trim() : '') +
            ' | Mã kích hoạt: ' + (codeInp ? codeInp.value.trim() : '');
          utils.copyText(txt).then(function (ok) {
            if (ok) utils.showToast('Đã sao chép Email và Mã kích hoạt!', 'success');
          });
          return;
        }
        if (action === 'rotate-emp-cfg-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = getEmployee(empId);
          if (!emp) return;
          const emailInp = document.getElementById('emp-cfg-email');
          const codeInp = document.getElementById('emp-cfg-access-code');
          const currentEmail = emailInp ? emailInp.value.trim().toLowerCase() : String(emp.email || '').trim().toLowerCase();
          if (currentEmail) {
            emp.email = currentEmail;
          }
          const newCode = App.supabaseSync
            ? App.supabaseSync.generate6DigitCode()
            : String(Math.floor(100000 + Math.random() * 900000));
          emp.accessCode = newCode;
          if (codeInp) codeInp.value = newCode;
          storage.saveStateRaw(state);
          utils.showToast('Đã tạo mã mới (' + newCode + '). Bấm "Lưu" hoặc "Lưu và cấp mã" để áp dụng!', 'info');
          return;
        }
        if (action === 'delete-emp-cfg-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = getEmployee(empId);
          if (!emp) return;
          const emailInp = document.getElementById('emp-cfg-email');
          const supaStaffMap =
            App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.ownerStaffByEmpId
              ? App.supabaseSync.authState.ownerStaffByEmpId
              : {};
          const emailVal = String(
            (emailInp && emailInp.value ? emailInp.value : '') || emp.email || supaStaffMap[emp.id] || ''
          ).trim().toLowerCase();
          if (!emailVal || emailVal.indexOf('@') === -1) {
            utils.showToast('Chưa có Email nhân viên hợp lệ để xóa.', 'error');
            return;
          }
          askConfirm({
            title: '🗑️ Xóa tài khoản nhân viên',
            message: 'Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản đăng nhập (' + emailVal + ') của ' + (emp.name || '') + '?',
            confirmLabel: 'Xóa vĩnh viễn',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) return;
            const finishClear = function () {
              emp.email = '';
              emp.accessCode = '';
              emp.codeVersion = 0;
              storage.saveStateRaw(state);
              renderEmployees();
            };
            if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'owner') {
              const supaStaffRows = Array.isArray(App.supabaseSync.authState.ownerStaffList)
                ? App.supabaseSync.authState.ownerStaffList
                : [];
              const matchedRow = supaStaffRows.find(function (r) {
                return r && (r.employee_id === emp.id || String(r.email || '').trim().toLowerCase() === emailVal);
              });
              actEl.disabled = true;
              App.supabaseSync.deleteStaffAccount({
                id: matchedRow ? matchedRow.id : '',
                email: emailVal,
                salonId: matchedRow ? matchedRow.salon_id : '',
                salonOwnerId: matchedRow ? matchedRow.salon_owner_id : ''
              }).then(function (res) {
                actEl.disabled = false;
                if (res && res.ok) {
                  finishClear();
                  utils.showToast('Đã xóa tài khoản đăng nhập của ' + (emp.name || '') + '!', 'success');
                } else {
                  utils.showToast((res && res.error) || 'Không thể xóa tài khoản trên Supabase.', 'error', 6000);
                }
              });
            } else {
              finishClear();
              utils.showToast('Đã xóa thông tin tài khoản của ' + (emp.name || '') + '!', 'success');
            }
          });
          return;
        }
        if (action === 'toggle-emp-info-past-period') {
          const pKey = actEl.getAttribute('data-period-key');
          if (pKey) {
            uiState.empInfoExpandedPastKey = uiState.empInfoExpandedPastKey === pKey ? '' : pKey;
            renderEmployees();
          }
          return;
        }
        if (action === 'toggle-icon-pack-expand') {
          uiState.iconPackExpanded = !uiState.iconPackExpanded;
          if (uiState.iconPackExpanded) {
            uiState.pendingIconPack = getSavedIconPack();
          }
          renderSettings();
          return;
        }
        if (action === 'select-icon-pack') {
          const packId = actEl.getAttribute('data-pack-id');
          if (packId) {
            uiState.pendingIconPack = packId;
            renderSettings();
          }
          return;
        }
        if (action === 'open-ledger-guide') {
          openModal({
            title: '📖 Hướng dẫn ghi sổ & Quét ảnh sổ giấy',
            bodyHTML:
              '<div style="display:flex;flex-direction:column;gap:14px;line-height:1.55;font-size:13.5px">' +
              '  <div class="payslip-summary-box">' +
              '    <div class="fw-bold mb-1" style="font-size:14px;color:var(--primary)">1. Hướng dẫn viết sổ giấy để app nhận diện được</div>' +
              '    <ul style="margin:6px 0 0 18px;padding:0;display:flex;flex-direction:column;gap:5px">' +
              '      <li><strong>Ghi rõ ngày tháng:</strong> Viết rõ ngày ở đầu trang hoặc đầu mỗi mục (VD: <code>15/12/2026</code> hoặc <code>15/12</code>).</li>' +
              '      <li><strong>Ghi rõ tên nhân viên:</strong> Viết đúng tên nhân viên trùng với danh sách trong app ở đầu mỗi cột/dòng.</li>' +
              '      <li><strong>Tách cột Doanh thu, Tip &amp; Salon rõ ràng:</strong>' +
              '        <ul style="margin:4px 0 0 16px;padding:0">' +
              '          <li><strong>Doanh thu nhân viên:</strong> Viết số nguyên (không thập phân) và <strong>khoanh tròn</strong> gọn quanh con số.</li>' +
              '          <li><strong>Tiền Tip:</strong> Viết trong <strong>khung vuông / chữ nhật</strong> (VD: <code>[20]</code>) hoặc ghi kèm chữ <code>tip</code>.</li>' +
              '          <li><strong>Cột Salon:</strong> Tách riêng dòng/cột <code>TM (tiền mặt)</code> và <code>Thẻ</code>, khoanh tròn tổng từng loại.</li>' +
              '          <li>Nếu nhân viên nghỉ, ghi rõ <code>nghỉ</code> / <code>off</code>; nếu tạm ứng, ghi rõ <code>ứng</code>.</li>' +
              '        </ul>' +
              '      </li>' +
              '      <li><strong>Chữ số viết tách bạch:</strong> Không gạch xóa đè lên số, không để nét khoanh chạm dính vào chữ số (tránh nhầm thành số <code>0</code>).</li>' +
              '      <li><strong>Chất lượng ảnh chụp:</strong> Chụp nơi đủ sáng, giữ điện thoại thẳng góc với mặt sổ, không bị lóa đèn, bóng che hoặc mất góc trang sổ.</li>' +
              '    </ul>' +
              '  </div>' +
              '  <div class="payslip-summary-box">' +
              '    <div class="fw-bold mb-1" style="font-size:14px;color:var(--indigo)">2. Hướng dẫn thiết lập chế độ chụp / tải ảnh sổ lên</div>' +
              '    <ol style="margin:6px 0 0 18px;padding:0;display:flex;flex-direction:column;gap:5px">' +
              '      <li>Vào mục <strong>🤖 Cài đặt Gemini API (Quét ảnh sổ)</strong> trong Tab Cài đặt, dán API Key, chọn model AI rồi bấm <strong>Kiểm tra &amp; Lưu</strong>.</li>' +
              '      <li>Mở mục <strong>📝 Ghi sổ</strong>, chọn nút <strong>📷 Chụp ảnh sổ</strong> (chụp trực tiếp bằng camera) hoặc <strong>🖼️ Tải ảnh lên</strong> (chọn ảnh có sẵn từ thư viện).</li>' +
              '      <li>Chờ AI tự động đọc và bóc tách số liệu từng ngày, từng nhân viên và cột Salon.</li>' +
              '      <li><strong>Kiểm tra lại toàn bộ bảng xem trước</strong> (ngày, tên nhân viên, doanh thu, tip, tiền mặt/thẻ Salon), chỉnh sửa trực tiếp nếu có sai lệch rồi bấm <strong>Lưu vào sổ</strong>.</li>' +
              '    </ol>' +
              '  </div>' +
              '</div>',
            buttons: [{ label: 'Đã hiểu', className: 'btn-primary' }]
          });
          return;
        }
        if (action === 'delete-icon-pack') {
          const packId = actEl.getAttribute('data-pack-id');
          if (!packId) return;
          const deleted = getDeletedIconPacks();
          if (deleted.indexOf(packId) === -1) {
            deleted.push(packId);
            saveDeletedIconPacks(deleted);
          }
          if (getSavedIconPack() === packId) {
            saveIconPack('default');
            applyAppIconPackToChrome();
          }
          if (uiState.pendingIconPack === packId) {
            uiState.pendingIconPack = 'default';
          }
          const packObj = APP_ICON_PACKS.find(function (p) { return p.id === packId; });
          utils.showToast('Đã xóa bộ icon "' + (packObj ? packObj.name : packId) + '" (đã chuyển về Mặc định nếu đang dùng).', 'info');
          renderSettings();
          return;
        }
        if (action === 'restore-deleted-icon-packs') {
          saveDeletedIconPacks([]);
          utils.showToast('Đã khôi phục các bộ icon bổ sung!', 'success');
          renderSettings();
          return;
        }
        if (action === 'save-icon-pack') {
          const packToSave = uiState.pendingIconPack || getSavedIconPack();
          saveIconPack(packToSave);
          applyAppIconPackToChrome();
          uiState.iconPackExpanded = false;
          renderSettings();
          const packObj = APP_ICON_PACKS.find(function (p) { return p.id === packToSave; });
          utils.showToast('Đã lưu bộ icon "' + (packObj ? packObj.name : packToSave) + '"!', 'success');
          return;
        }
        if (action === 'enter-employee-portal') {
          uiState.employeePortalMode = true;
          uiState.employeePortalMonth = utils.todayISO().slice(0, 7);
          uiState.employeePortalMonthPickerOpen = false;
          uiState.employeePortalDailyExpanded = false;
          renderActiveTab();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (action === 'toggle-emp-portal-month-picker') {
          uiState.employeePortalMonthPickerOpen = !uiState.employeePortalMonthPickerOpen;
          renderEmployeePortal();
          return;
        }
        if (action === 'emp-portal-picker-year') {
          const yr = parseInt(actEl.getAttribute('data-year'), 10);
          if (Number.isFinite(yr)) {
            const curM = (uiState.employeePortalMonth || utils.todayISO().slice(0, 7)).slice(5, 7) || '01';
            uiState.employeePortalMonth = yr + '-' + curM;
            renderEmployeePortal();
          }
          return;
        }
        if (action === 'select-emp-portal-month') {
          const ym = actEl.getAttribute('data-ym');
          if (ym && /^\d{4}-\d{2}$/.test(ym)) {
            uiState.employeePortalMonth = ym;
            uiState.employeePortalMonthPickerOpen = false;
            renderEmployeePortal();
          }
          return;
        }
        if (action === 'toggle-emp-info-rev-logs') {
          uiState.empInfoRevLogsOpen = !uiState.empInfoRevLogsOpen;
          renderEmployees();
          return;
        }
        if (action === 'toggle-emp-portal-rev-logs') {
          uiState.empPortalRevLogsOpen = !uiState.empPortalRevLogsOpen;
          renderEmployeePortal();
          return;
        }
        if (action === 'attendance-refresh-qr') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          uiState.attendanceQrSalt = (Math.trunc(Number(uiState.attendanceQrSalt) || 0) + 1) % 100000;
          renderAttendance();
          return;
        }
        if (action === 'attendance-toggle-qr-pause') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          uiState.attendanceQrPaused = !uiState.attendanceQrPaused;
          renderAttendance();
          return;
        }
        if (action === 'attendance-refresh-logs') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          uiState.ownerAttLoadedKey = '';
          renderAttendance();
          return;
        }
        if (action === 'attendance-toggle-hours-panel') {
          uiState.attendanceHoursExpanded = !uiState.attendanceHoursExpanded;
          renderAttendance();
          return;
        }
        if (action === 'attendance-save-hours') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          (async function () {
            try {
              const readTime24FromSelects = function (baseId) {
                const hEl = document.getElementById(baseId + '-h');
                const mEl = document.getElementById(baseId + '-m');
                const hVal = String((hEl && hEl.value) || '').trim();
                const mVal = String((mEl && mEl.value) || '').trim();
                if (!hVal) return '';
                return normalizeTimeHHMM(hVal + ':' + (mVal || '00'));
              };
              const defOpen = readTime24FromSelects('att-default-open') || '09:00';
              const defClose = readTime24FromSelects('att-default-close') || '19:00';
              const wdKeys = ['1', '2', '3', '4', '5', '6', '0'];
              const nextWd = {};
              for (let i = 0; i < wdKeys.length; i++) {
                const k = wdKeys[i];
                const oVal = readTime24FromSelects('att-wd-open-' + k);
                const cVal = readTime24FromSelects('att-wd-close-' + k);
                if (oVal || cVal) {
                  nextWd[k] = { open: oVal, close: cVal };
                }
              }
              state.settings = state.settings || {};
              state.settings.attendanceDefaultOpen = defOpen;
              state.settings.attendanceDefaultClose = defClose;
              state.settings.attendanceWeekdayHours = nextWd;
              storage.saveStateRaw(state);
              if (App.supabaseSync && typeof App.supabaseSync.saveUserSettingsNow === 'function') {
                const syncRes = await App.supabaseSync.saveUserSettingsNow(state);
                if (!syncRes || !syncRes.ok) {
                  const errMsg = (syncRes && syncRes.error) || 'Không lưu được lên Supabase.';
                  console.error('attendance-save-hours Supabase error:', errMsg);
                  utils.showToast('❌ Lỗi lưu Supabase: ' + errMsg, 'error', 6000);
                  return;
                }
              }
              renderAttendance();
              utils.showToast('✅ Đã lưu cài đặt giờ 24h lên Supabase!', 'success');
            } catch (e) {
              console.error('attendance-save-hours error:', e);
              utils.showToast('Lỗi khi lưu cài đặt giờ.', 'error');
            }
          })();
          return;
        }
        if (action === 'attendance-add-date-override') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          (async function () {
            try {
              const readTime24FromSelects = function (baseId) {
                const hEl = document.getElementById(baseId + '-h');
                const mEl = document.getElementById(baseId + '-m');
                const hVal = String((hEl && hEl.value) || '').trim();
                const mVal = String((mEl && mEl.value) || '').trim();
                if (!hVal) return '';
                return normalizeTimeHHMM(hVal + ':' + (mVal || '00'));
              };
              const dEl = document.getElementById('att-ovr-date');
              const nEl = document.getElementById('att-ovr-note');
              const dVal = String((dEl && dEl.value) || '').trim();
              const oVal = readTime24FromSelects('att-ovr-open');
              const cVal = readTime24FromSelects('att-ovr-close');
              const nVal = String((nEl && nEl.value) || '').trim();
              if (!utils.parseISODate(dVal)) {
                utils.showToast('Vui lòng chọn ngày hợp lệ.', 'warning');
                return;
              }
              if (!oVal && !cVal && !nVal) {
                utils.showToast('Nhập ghi chú hoặc chọn ít nhất Giờ mở cửa / Giờ đóng cửa cho ngày này.', 'warning');
                return;
              }
              state.settings = state.settings || {};
              state.settings.attendanceDateOverrides =
                state.settings.attendanceDateOverrides && typeof state.settings.attendanceDateOverrides === 'object'
                  ? state.settings.attendanceDateOverrides
                  : {};
              state.settings.attendanceDateOverrides[dVal] = { open: oVal, close: cVal, note: nVal };
              storage.saveStateRaw(state);
              if (App.supabaseSync && typeof App.supabaseSync.saveUserSettingsNow === 'function') {
                const syncRes = await App.supabaseSync.saveUserSettingsNow(state);
                if (!syncRes || !syncRes.ok) {
                  const errMsg = (syncRes && syncRes.error) || 'Không lưu được lên Supabase.';
                  console.error('attendance-add-date-override Supabase error:', errMsg);
                  utils.showToast('❌ Lỗi lưu Supabase: ' + errMsg, 'error', 6000);
                  return;
                }
              }
              renderAttendance();
              utils.showToast('✅ Đã lưu giờ riêng ngày ' + utils.formatDateVN(dVal) + ' lên Supabase!', 'success');
            } catch (e) {
              console.error('attendance-add-date-override error:', e);
              utils.showToast('Lỗi khi thêm ngày ghi đè.', 'error');
            }
          })();
          return;
        }
        if (action === 'attendance-remove-date-override') {
          if (getSuperAdminInspectFlags().isLockedReadOnly) return;
          (async function () {
            try {
              const dKey = String(actEl.getAttribute('data-date') || '').trim();
              if (dKey && state.settings && state.settings.attendanceDateOverrides) {
                delete state.settings.attendanceDateOverrides[dKey];
                storage.saveStateRaw(state);
                if (App.supabaseSync && typeof App.supabaseSync.saveUserSettingsNow === 'function') {
                  const syncRes = await App.supabaseSync.saveUserSettingsNow(state);
                  if (!syncRes || !syncRes.ok) {
                    const errMsg = (syncRes && syncRes.error) || 'Không cập nhật được lên Supabase.';
                    console.error('attendance-remove-date-override Supabase error:', errMsg);
                    utils.showToast('❌ Lỗi lưu Supabase: ' + errMsg, 'error', 6000);
                    return;
                  }
                }
                renderAttendance();
                utils.showToast('Đã xóa giờ ghi đè ngày ' + utils.formatDateVN(dKey), 'info');
              }
            } catch (e) {
              console.error('attendance-remove-date-override error:', e);
            }
          })();
          return;
        }
        if (action === 'emp-refresh-attendance-logs') {
          uiState.empAttLoadedKey = '';
          renderEmployeePortal();
          return;
        }
        if (action === 'emp-portal-switch-tab') {
          const nextTab = actEl.getAttribute('data-portal-tab') === 'attendance' ? 'attendance' : 'payroll';
          uiState.empPortalTab = nextTab;
          renderEmployeePortal();
          return;
        }
        if (action === 'emp-open-qr-scanner') {
          try {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              utils.showToast('Cần có mạng để chấm công', 'warning');
              return;
            }
            let activeStream = null;
            let scanTimerId = null;
            let isHandlingScan = false;
            let stopped = false;

            const cleanupScanner = function () {
              stopped = true;
              if (scanTimerId !== null) {
                clearTimeout(scanTimerId);
                scanTimerId = null;
              }
              if (activeStream && typeof activeStream.getTracks === 'function') {
                activeStream.getTracks().forEach(function (tr) {
                  try { tr.stop(); } catch (e) { /* ignore */ }
                });
                activeStream = null;
              }
            };
            window.__empQrScanCleanup = cleanupScanner;

            const parseAttendanceQr = function (rawText) {
              const txt = String(rawText || '').trim();
              if (!txt) return { ok: false, error: 'Sai định dạng: mã QR trống.' };
              const sep = txt.indexOf('|') !== -1 ? '|' : '-';
              const parts = txt.split(sep);
              if (parts.length < 4 || parts[0] !== 'SLQR') {
                return { ok: false, error: 'Sai định dạng: mã QR không thuộc Sổ Lương.' };
              }
              const qrSalonId = String(parts[1] || 'default');
              const qrSlot = parseInt(parts[2], 10);
              const qrCodePart = String(parts[3] || '').trim();
              if (!qrCodePart) {
                return { ok: false, error: 'Sai mã/secret: thiếu chữ ký xác thực.' };
              }
              const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
              const mySalonId =
                (supaAuth && supaAuth.staffAccess && supaAuth.staffAccess.salon_id) ||
                (supaAuth && supaAuth.activeSalonId) ||
                '';
              if (mySalonId && qrSalonId !== String(mySalonId)) {
                return { ok: false, error: 'Sai salon_id: mã thuộc salon "' + qrSalonId + '" (bạn thuộc "' + mySalonId + '").' };
              }
              const curSlot = Math.floor(Date.now() / 60000);
              if (!Number.isFinite(qrSlot) || Math.abs(curSlot - qrSlot) > 1) {
                return { ok: false, error: 'Hết hạn: mã QR đã quá chu kỳ 60s (±1 bước).' };
              }
              return { ok: true, salonId: qrSalonId, slot: qrSlot, token: txt };
            };

            const processDecodedQr = async function (rawText, statusEl, debugRawEl) {
              if (isHandlingScan || stopped) return;
              isHandlingScan = true;
              try {
                const now = new Date();
                const hhmmss =
                  String(now.getHours()).padStart(2, '0') + ':' +
                  String(now.getMinutes()).padStart(2, '0') + ':' +
                  String(now.getSeconds()).padStart(2, '0');
                if (debugRawEl) {
                  debugRawEl.textContent = '📥 Đọc được (' + hhmmss + '): ' + String(rawText || '');
                  debugRawEl.className = 'small fw-600 text-primary';
                }

                const parsed = parseAttendanceQr(rawText);
                if (!parsed.ok) {
                  if (statusEl) {
                    statusEl.textContent = '❌ Từ chối: ' + parsed.error;
                    statusEl.className = 'small text-danger fw-600';
                  }
                  utils.showToast(parsed.error, 'warning');
                  setTimeout(function () { isHandlingScan = false; }, 1500);
                  return;
                }

                if (navigator && typeof navigator.vibrate === 'function') {
                  try {
                    navigator.vibrate(100);
                  } catch (vibErr) {
                    console.warn('vibrate error:', vibErr);
                  }
                }

                if (statusEl) {
                  statusEl.textContent = '⏳ Đang xử lý chấm công...';
                  statusEl.className = 'small text-primary fw-600';
                }

                const empId = uiState.employeePortalEmpId || '';
                const empObj = (Array.isArray(state && state.employees) ? state.employees : []).find(function (e) {
                  return e && e.id === empId;
                });
                const todayISO = utils.todayISO();
                const timeText = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
                const dateText = utils.formatDateVN(todayISO);

                const supaSync = App.supabaseSync || null;
                const supaAuth = supaSync && supaSync.authState ? supaSync.authState : null;
                const currentLogs = (supaAuth && Array.isArray(supaAuth.attendanceLogs) && supaAuth.attendanceLogs.length)
                  ? supaAuth.attendanceLogs
                  : (Array.isArray(state.attendanceLogs) ? state.attendanceLogs : []);
                const myTodayLogs = currentLogs.filter(function (x) {
                  return x && (!empId || !x.employeeId || x.employeeId === empId) && x.dateISO === todayISO;
                });
                const lastLog = myTodayLogs.length ? myTodayLogs[0] : null;
                const nextType = lastLog && lastLog.type === 'in' ? 'out' : 'in';
                const empName = (empObj && empObj.name) || (supaAuth && supaAuth.staffAccess && supaAuth.staffAccess.staff_name) || 'Nhân viên';
                const staffEmail = (supaAuth && supaAuth.user && supaAuth.user.email) || '';

                if (!supaSync || typeof supaSync.recordAttendanceLog !== 'function') {
                  throw new Error('Không tìm thấy module đồng bộ Supabase (recordAttendanceLog).');
                }

                let scanEval = { ok: true };
                try {
                  scanEval = evaluateAttendanceLog({
                    employeeId: empId,
                    type: nextType,
                    dateISO: todayISO,
                    timeText: timeText
                  });
                } catch (evalErr) {
                  console.warn('evaluateAttendanceLog pre-save error:', evalErr);
                }

                let salonTodayRows = [];
                if (typeof supaSync.loadSalonDailyAttendanceQuotes === 'function') {
                  try {
                    const qRes = await supaSync.loadSalonDailyAttendanceQuotes(todayISO);
                    if (qRes && Array.isArray(qRes.rows)) {
                      salonTodayRows = qRes.rows;
                    }
                  } catch (qErr) {
                    console.warn('loadSalonDailyAttendanceQuotes error:', qErr);
                  }
                }
                if (!salonTodayRows.length) {
                  salonTodayRows = currentLogs
                    .filter(function (x) { return x && x.dateISO === todayISO; })
                    .map(function (x) {
                      return {
                        employee_id: x.employeeId || '',
                        type: x.type || 'in',
                        time_text: x.timeText || '',
                        quote_key: x.quoteKey || ''
                      };
                    });
                }

                const quoteResult = selectAttendanceQuoteAndRecord({
                  type: nextType,
                  dateISO: todayISO,
                  timeText: timeText,
                  empId: empId,
                  scanEval: scanEval,
                  salonTodayRows: salonTodayRows,
                  empLogs: currentLogs
                });

                const saveRes = await supaSync.recordAttendanceLog({
                  employeeId: empId,
                  employeeName: empName,
                  staffEmail: staffEmail,
                  type: nextType,
                  dateISO: todayISO,
                  timeText: timeText,
                  qrToken: parsed.token,
                  quoteCategory: quoteResult.quoteCategory,
                  quoteKey: quoteResult.quoteKey,
                  quoteText: quoteResult.quoteText,
                  dailyRecordType: quoteResult.dailyRecordType,
                  dailyRecordText: quoteResult.dailyRecordText
                });
                if (!saveRes || !saveRes.ok) {
                  const errMsg = (saveRes && saveRes.error) || 'Không lưu được lượt chấm công lên Supabase.';
                  console.error('recordAttendanceLog failed:', errMsg);
                  if (statusEl) {
                    statusEl.textContent = '❌ Lỗi lưu Supabase: ' + errMsg;
                    statusEl.className = 'small text-danger fw-600';
                  }
                  utils.showToast('Lỗi lưu Supabase: ' + errMsg, 'error', 6000);
                  setTimeout(function () { isHandlingScan = false; }, 1500);
                  return;
                }

                const savedLog = saveRes.log || {
                  id: 'att_' + Date.now(),
                  employeeId: empId,
                  employeeName: empName,
                  type: nextType,
                  dateISO: todayISO,
                  dateText: dateText,
                  timeText: timeText,
                  salonId: parsed.salonId,
                  quoteCategory: quoteResult.quoteCategory,
                  quoteKey: quoteResult.quoteKey,
                  quoteText: quoteResult.quoteText,
                  dailyRecordType: quoteResult.dailyRecordType,
                  dailyRecordText: quoteResult.dailyRecordText,
                  createdAt: now.toISOString()
                };
                state.attendanceLogs = Array.isArray(state.attendanceLogs) ? state.attendanceLogs : [];
                state.attendanceLogs.unshift(savedLog);
                storage.saveStateRaw(state);
                uiState.empAttLoadedKey = '';

                uiState.empLastScanNotice = {
                  ok: Boolean(scanEval && scanEval.ok),
                  text: (scanEval && !scanEval.ok) ? 'AAA' : 'BBB',
                  timeText: savedLog.timeText || timeText,
                  type: nextType,
                  quoteText: savedLog.quoteText || quoteResult.quoteText || '',
                  dailyRecordText: savedLog.dailyRecordText || quoteResult.dailyRecordText || ''
                };

                cleanupScanner();
                closeModal();
                renderEmployeePortal();
                const toastMsg =
                  ((scanEval && !scanEval.ok) ? '👎 AAA' : '👍 BBB') +
                  (uiState.empLastScanNotice.quoteText ? ' — ' + uiState.empLastScanNotice.quoteText : '') +
                  (uiState.empLastScanNotice.dailyRecordText ? ' 🏆 ' + uiState.empLastScanNotice.dailyRecordText : '');
                if (scanEval && !scanEval.ok) {
                  utils.showToast(toastMsg, 'error', 7000);
                } else {
                  utils.showToast(toastMsg, 'success', 7000);
                }
              } catch (err) {
                console.error('processDecodedQr error:', err);
                const msg = (err && err.message) || 'Lỗi xử lý chấm công.';
                if (statusEl) {
                  statusEl.textContent = '❌ Lỗi: ' + msg;
                  statusEl.className = 'small text-danger fw-600';
                }
                utils.showToast('Lỗi chấm công: ' + msg, 'error', 5000);
                setTimeout(function () { isHandlingScan = false; }, 1500);
              }
            };

            openModal({
              title: '📷 Quét mã QR chấm công',
              bodyHTML:
                '<div style="display:flex;flex-direction:column;align-items:center;gap:8px">' +
                '  <video id="emp-qr-video" class="qr-camera-video" autoplay playsinline muted></video>' +
                '  <div id="emp-qr-cam-status" class="small fw-600 text-muted" style="text-align:center">Đang mở camera...</div>' +
                '  <div id="emp-qr-debug-raw" class="small text-muted" style="text-align:center;word-break:break-all">Chưa bắt được mã QR nào.</div>' +
                '  <div style="width:100%;border-top:1px dashed var(--border);padding-top:10px">' +
                '    <div class="small fw-600 mb-1">Hoặc nhập mã thủ công / chọn ảnh QR:</div>' +
                '    <div class="btn-group" style="width:100%">' +
                '      <input id="emp-qr-manual-input" class="input" type="text" placeholder="SLQR|default|..." autocomplete="off" />' +
                '      <button type="button" class="btn btn-primary btn-sm" id="btn-emp-qr-manual-submit">Xác nhận</button>' +
                '    </div>' +
                '    <label class="btn btn-outline btn-xs mt-2" style="cursor:pointer">' +
                '      🖼️ Chọn ảnh QR từ máy' +
                '      <input id="emp-qr-file-input" type="file" accept="image/*" class="hidden" />' +
                '    </label>' +
                '  </div>' +
                '</div>',
              buttons: [
                {
                  label: 'Đóng',
                  className: 'btn-outline',
                  onClick: function (close) {
                    cleanupScanner();
                    close();
                  }
                }
              ],
              onMount: function (bodyEl) {
                const videoEl = bodyEl.querySelector('#emp-qr-video');
                const statusEl = bodyEl.querySelector('#emp-qr-cam-status');
                const debugRawEl = bodyEl.querySelector('#emp-qr-debug-raw');
                const manualInp = bodyEl.querySelector('#emp-qr-manual-input');
                const manualBtn = bodyEl.querySelector('#btn-emp-qr-manual-submit');
                const fileInp = bodyEl.querySelector('#emp-qr-file-input');

                if (manualBtn && manualInp) {
                  manualBtn.addEventListener('click', function () {
                    processDecodedQr(manualInp.value, statusEl, debugRawEl);
                  });
                }

                if (fileInp) {
                  fileInp.addEventListener('change', function (ev) {
                    const f = ev.target && ev.target.files && ev.target.files[0];
                    if (!f) return;
                    const img = new Image();
                    const objUrl = URL.createObjectURL(f);
                    img.onload = function () {
                      try {
                        const c = document.createElement('canvas');
                        c.width = img.width;
                        c.height = img.height;
                        const ctx = c.getContext('2d');
                        ctx.drawImage(img, 0, 0);
                        if (typeof window.jsQR === 'function') {
                          const imgData = ctx.getImageData(0, 0, c.width, c.height);
                          const code = window.jsQR(imgData.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
                          if (code && code.data) {
                            processDecodedQr(code.data, statusEl, debugRawEl);
                            return;
                          }
                        }
                        if (statusEl) {
                          statusEl.textContent = '⚠️ Không tìm thấy mã QR hợp lệ trong ảnh.';
                          statusEl.className = 'small text-warning fw-600';
                        }
                      } catch (err) {
                        console.error('QR image decode error:', err);
                        if (statusEl) {
                          statusEl.textContent = '❌ Lỗi đọc ảnh QR: ' + (err && err.message ? err.message : 'Không xác định');
                          statusEl.className = 'small text-danger fw-600';
                        }
                      } finally {
                        URL.revokeObjectURL(objUrl);
                      }
                    };
                    img.onerror = function (err) {
                      console.error('QR image load error:', err);
                      if (statusEl) {
                        statusEl.textContent = '❌ Không thể tải ảnh QR đã chọn.';
                        statusEl.className = 'small text-danger fw-600';
                      }
                    };
                    img.src = objUrl;
                  });
                }

                const offCanvas = document.createElement('canvas');
                const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
                let detector = null;
                if (typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function') {
                  try {
                    detector = new window.BarcodeDetector({ formats: ['qr_code'] });
                  } catch (detInitErr) {
                    console.warn('BarcodeDetector init fallback to jsQR:', detInitErr);
                    detector = null;
                  }
                }
                const hasJsQr = typeof window.jsQR === 'function';
                const decoderLabel = detector && hasJsQr
                  ? 'BarcodeDetector + jsQR'
                  : hasJsQr
                    ? 'jsQR (Canvas)'
                    : detector
                      ? 'BarcodeDetector'
                      : 'Không có';

                const scanTick = async function () {
                  if (stopped) return;
                  try {
                    if (!detector && !hasJsQr) {
                      if (statusEl) {
                        statusEl.textContent = '❌ Thiếu thư viện giải mã QR (jsQR). Hãy tải lại trang có mạng.';
                        statusEl.className = 'small text-danger fw-600';
                      }
                      return;
                    }
                    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && !isHandlingScan) {
                      let decodedValue = '';
                      if (detector) {
                        try {
                          const barcodes = await detector.detect(videoEl);
                          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                            decodedValue = barcodes[0].rawValue;
                          }
                        } catch (detErr) {
                          console.warn('BarcodeDetector detect fallback:', detErr);
                          detector = null;
                        }
                      }
                      if (!decodedValue && hasJsQr && offCtx) {
                        const w = Math.min(640, videoEl.videoWidth);
                        const h = Math.round((videoEl.videoHeight / videoEl.videoWidth) * w);
                        offCanvas.width = w;
                        offCanvas.height = h;
                        offCtx.drawImage(videoEl, 0, 0, w, h);
                        const frame = offCtx.getImageData(0, 0, w, h);
                        const decoded = window.jsQR(frame.data, w, h, { inversionAttempts: 'attemptBoth' });
                        if (decoded && decoded.data) {
                          decodedValue = decoded.data;
                        }
                      }
                      if (decodedValue) {
                        await processDecodedQr(decodedValue, statusEl, debugRawEl);
                      }
                    }
                  } catch (tickErr) {
                    console.error('QR scanTick error:', tickErr);
                    if (statusEl) {
                      statusEl.textContent = '❌ Lỗi quét khung hình: ' + (tickErr && tickErr.message ? tickErr.message : 'Không xác định');
                      statusEl.className = 'small text-danger fw-600';
                    }
                  }
                  if (!stopped) {
                    scanTimerId = setTimeout(scanTick, 160);
                  }
                };

                if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
                  if (statusEl) {
                    statusEl.textContent = '❌ Trình duyệt không hỗ trợ camera. Hãy nhập mã thủ công hoặc chọn ảnh QR.';
                    statusEl.className = 'small text-danger fw-600';
                  }
                  return;
                }
                navigator.mediaDevices
                  .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
                  .then(function (stream) {
                    if (stopped) {
                      stream.getTracks().forEach(function (t) { t.stop(); });
                      return;
                    }
                    activeStream = stream;
                    if (videoEl) {
                      videoEl.setAttribute('playsinline', '');
                      videoEl.setAttribute('muted', '');
                      videoEl.setAttribute('autoplay', '');
                      videoEl.muted = true;
                      videoEl.playsInline = true;
                      videoEl.srcObject = stream;
                      videoEl.play().catch(function (playErr) {
                        console.error('video.play error:', playErr);
                      });
                    }
                    if (statusEl) {
                      statusEl.textContent = '✅ Đã sẵn sàng quét (' + decoderLabel + ')';
                      statusEl.className = 'small text-success fw-600';
                    }
                    scanTimerId = setTimeout(scanTick, 200);
                  })
                  .catch(function (camErr) {
                    console.error('getUserMedia error:', camErr);
                    if (statusEl) {
                      statusEl.textContent = '❌ Lỗi mở camera: ' + (camErr && camErr.message ? camErr.message : 'Bị từ chối quyền camera');
                      statusEl.className = 'small text-danger fw-600';
                    }
                  });
              }
            });
          } catch (e) {
            console.error('emp-open-qr-scanner error:', e);
            utils.showToast('Không thể mở camera quét QR.', 'error');
          }
          return;
        }
        if (action === 'toggle-emp-portal-daily') {
          uiState.employeePortalDailyExpanded = !uiState.employeePortalDailyExpanded;
          renderEmployeePortal();
          return;
        }
        if (action === 'exit-employee-portal') {
          const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
          if (supaAuth && supaAuth.mode === 'staff') return;
          uiState.employeePortalMode = false;
          renderAll();
          return;
        }
        if (action === 'supabase-login-google') {
          if (!App.supabaseSync) return;
          App.supabaseSync.signInWithGoogle().then(function (res) {
            if (res && res.error) {
              utils.showToast(res.error.message || String(res.error), 'error');
            }
          });
          return;
        }
        if (action === 'toggle-pw-visibility') {
          const targetId = actEl.getAttribute('data-target');
          const inp = targetId ? document.getElementById(targetId) : null;
          if (!inp) return;
          const isHidden = inp.type === 'password';
          inp.type = isHidden ? 'text' : 'password';
          actEl.textContent = isHidden ? 'Ẩn' : 'Hiện';
          return;
        }
        if (action === 'supabase-login-owner-pw' || action === 'supabase-signup-owner-pw') {
          if (!App.supabaseSync) return;
          const emailInp = document.getElementById('auth-owner-email');
          const pwInp = document.getElementById('auth-owner-password');
          const confirmGroup = document.getElementById('auth-owner-confirm-group');
          const confirmInp = document.getElementById('auth-owner-password-confirm');
          const confirmToggle = document.getElementById('auth-owner-confirm-toggle');
          const rememberChk = document.getElementById('auth-owner-remember');
          const msgEl = document.getElementById('auth-owner-msg');
          const email = emailInp ? emailInp.value.trim() : '';
          const password = pwInp ? pwInp.value : '';
          const isSignup = action === 'supabase-signup-owner-pw';
          if (isSignup && confirmInp && confirmInp.disabled) {
            confirmInp.disabled = false;
            if (confirmToggle) confirmToggle.disabled = false;
            if (confirmGroup) confirmGroup.classList.remove('is-locked');
            if (msgEl) {
              msgEl.className = 'small text-primary mb-2';
              msgEl.textContent = 'Vui lòng nhập lại mật khẩu để xác nhận, sau đó bấm "Đăng ký mới" để tạo tài khoản.';
            }
            confirmInp.focus();
            return;
          }
          const confirmPassword = confirmInp ? confirmInp.value : '';
          if (!email || email.indexOf('@') === -1 || password.length < 6) {
            if (msgEl) {
              msgEl.className = 'small text-danger mb-2';
              msgEl.textContent = 'Vui lòng nhập Email hợp lệ và Mật khẩu từ 6 ký tự trở lên.';
            }
            return;
          }
          if (isSignup && (!confirmPassword || password !== confirmPassword)) {
            if (msgEl) {
              msgEl.className = 'small text-danger mb-2';
              msgEl.textContent = 'Mật khẩu và Nhập lại mật khẩu không khớp. Vui lòng kiểm tra lại.';
            }
            return;
          }
          actEl.disabled = true;
          const fn = isSignup
            ? App.supabaseSync.signUpOwnerWithPassword
            : App.supabaseSync.signInOwnerWithPassword;
          fn(email, password).then(function (res) {
            actEl.disabled = false;
            if (res && res.error) {
              if (msgEl) {
                msgEl.className = 'small text-danger mb-2';
                msgEl.textContent = res.error.message || 'Không thể thực hiện.';
              }
              return;
            }
            saveLoginCreds(
              OWNER_CREDS_STORAGE_KEY,
              email,
              password,
              rememberChk ? rememberChk.checked : true
            );
            if (isSignup && res && res.data && !res.data.session) {
              if (msgEl) {
                msgEl.className = 'small text-success mb-2';
                msgEl.textContent = 'Đã đăng ký thành công! Vui lòng xác nhận email (nếu được yêu cầu) và chờ Admin kích hoạt tài khoản.';
              }
            }
          });
          return;
        }
        if (action === 'supabase-login-staff') {
          if (!App.supabaseSync) return;
          const emailInp = document.getElementById('auth-staff-email');
          const codeInp = document.getElementById('auth-staff-code');
          const rememberChk = document.getElementById('auth-staff-remember');
          const errEl = document.getElementById('auth-staff-error');
          const email = emailInp ? emailInp.value.trim() : '';
          const code = codeInp ? codeInp.value.trim() : '';
          if (!email || !/^\d{6}$/.test(code)) {
            if (errEl) {
              errEl.textContent = 'Vui lòng nhập Email hợp lệ và Mã kích hoạt gồm đúng 6 chữ số.';
              errEl.classList.remove('hidden');
            }
            return;
          }
          actEl.disabled = true;
          App.supabaseSync.signInStaffWithCode(email, code).then(function (res) {
            actEl.disabled = false;
            if (res && res.error) {
              if (errEl) {
                errEl.textContent = res.error.message || 'Email hoặc Mã kích hoạt không đúng.';
                errEl.classList.remove('hidden');
              }
              return;
            }
            saveLoginCreds(
              STAFF_CREDS_STORAGE_KEY,
              email,
              code,
              rememberChk ? rememberChk.checked : true
            );
          });
          return;
        }
        if (action === 'supabase-check-approval') {
          if (!App.supabaseSync) return;
          actEl.disabled = true;
          App.supabaseSync.refreshAuthStatus(function () { return state; }).finally(function () {
            actEl.disabled = false;
          });
          return;
        }
        if (action === 'supabase-logout') {
          if (!App.supabaseSync) return;
          uiState.employeePortalMode = false;
          App.supabaseSync.signOut();
          return;
        }
        if (action === 'supabase-push-local') {
          if (!App.supabaseSync) return;
          actEl.disabled = true;
          App.supabaseSync.pushLocalStateToCloud(state).then(function (res) {
            actEl.disabled = false;
            if (res && res.ok) {
              utils.showToast('Đã đẩy dữ liệu lên đám mây (' + res.daysCount + ' ngày)!', 'success');
              renderAll();
            } else {
              utils.showToast((res && res.error) || 'Không thể đẩy dữ liệu lên đám mây.', 'error');
            }
          });
          return;
        }
        if (action === 'salon-refresh-staff') {
          if (!App.supabaseSync) return;
          actEl.disabled = true;
          App.supabaseSync.loadOwnerStaffAccounts().then(function () {
            actEl.disabled = false;
            renderSettings();
          });
          return;
        }
        if (action === 'salon-delete-staff') {
          if (!App.supabaseSync) return;
          const rowId = actEl.getAttribute('data-staff-row-id') || '';
          const salonId = actEl.getAttribute('data-salon-id') || '';
          const salonOwnerId = actEl.getAttribute('data-salon-owner-id') || '';
          const staffEmail = String(actEl.getAttribute('data-staff-email') || '').trim().toLowerCase();
          const empId = actEl.getAttribute('data-emp-id') || '';
          const empName = actEl.getAttribute('data-emp-name') || staffEmail;
          if (!rowId && !staffEmail) return;
          askConfirm({
            title: '🗑️ Xóa tài khoản nhân viên',
            message:
              'Bạn có chắc chắn muốn thu hồi quyền đăng nhập và xóa tài khoản (' +
              staffEmail +
              ') của ' +
              empName +
              '? Tên và lịch sử lương của nhân viên vẫn được giữ nguyên.',
            confirmLabel: 'Xóa tài khoản',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) return;
            actEl.disabled = true;
            App.supabaseSync
              .deleteStaffAccount({
                id: rowId,
                email: staffEmail,
                salonId: salonId,
                salonOwnerId: salonOwnerId
              })
              .then(function (res) {
                actEl.disabled = false;
                if (res && res.ok) {
                  const matchedEmp = (state.employees || []).find(function (e) {
                    return e && (e.id === empId || String(e.email || '').trim().toLowerCase() === staffEmail);
                  });
                  if (matchedEmp) {
                    matchedEmp.email = '';
                    matchedEmp.accessCode = '';
                    matchedEmp.codeVersion = 0;
                    storage.saveStateRaw(state);
                  }
                  utils.showToast('Đã xóa tài khoản đăng nhập của ' + empName + '!', 'success');
                  renderSettings();
                } else {
                  utils.showToast((res && res.error) || 'Không thể xóa tài khoản nhân viên.', 'error', 6000);
                }
              });
          });
          return;
        }
        if (action === 'admin-refresh-profiles') {
          if (!App.supabaseSync) return;
          actEl.disabled = true;
          App.supabaseSync.loadAdminProfiles().then(function () {
            actEl.disabled = false;
            if (isAdminDashboardActive()) {
              renderAdminDashboard();
              if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
              else if (uiState.adminActiveModal === 'super_admins') openAdminSuperAdminsModal();
            } else {
              renderSettings();
            }
          });
          return;
        }
        if (action === 'inspect-unlock-edit') {
          if (!App.supabaseSync) return;
          openModal({
            title: '🔐 Xác thực quyền Chỉnh sửa',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Vui lòng nhập mã số xác thực để mở quyền chỉnh sửa dữ liệu salon này.</p>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="inspect-pin-input">Mã xác thực *</label>' +
              '  <input id="inspect-pin-input" class="input" type="password" inputmode="numeric" placeholder="Nhập mã số xác thực..." autocomplete="off" />' +
              '  <div id="inspect-pin-err" class="small text-danger hidden" style="margin-top:6px">Mã số xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              { label: 'Hủy', className: 'btn-outline', onClick: function (close) { close(); } },
              {
                label: 'Xác nhận',
                className: 'btn-danger',
                onClick: function (close, bodyEl) {
                  const inp = bodyEl.querySelector('#inspect-pin-input');
                  const errEl = bodyEl.querySelector('#inspect-pin-err');
                  const pin = inp ? inp.value : '';
                  const res = App.supabaseSync.unlockInspectEdit(pin);
                  if (!res || !res.ok) {
                    if (errEl) {
                      errEl.textContent = (res && res.error) || 'Mã số xác thực không đúng.';
                      errEl.classList.remove('hidden');
                    }
                    if (inp) inp.focus();
                    return;
                  }
                  close();
                  renderSystemChrome();
                  renderAll();
                  utils.showToast('Đã mở quyền chỉnh sửa.', 'success');
                }
              }
            ],
            onMount: function (bodyEl) {
              const inp = bodyEl.querySelector('#inspect-pin-input');
              if (inp) setTimeout(function () { inp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-open-search-salons-modal') {
          try {
            const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
            const ownerMetaMap = (supaAuth && supaAuth.ownerSalonMetaMap) || {};
            const activeOwners = (supaAuth && Array.isArray(supaAuth.adminProfiles) ? supaAuth.adminProfiles : [])
              .filter(function (p) {
                if (!p) return false;
                const roleLower = String(p.role || '').trim().toLowerCase();
                const em = String(p.email || '').trim().toLowerCase();
                return roleLower !== 'staff' && roleLower !== 'admin' && roleLower !== 'super_admin' && em !== 'viengthieugia@gmail.com' && p.is_approved === true;
              });
            const allEntries = [];
            activeOwners.forEach(function (p) {
              const pid = String((p && p.id) || '');
              const pemail = String((p && p.email) || '');
              const meta = ownerMetaMap[pid] || null;
              const salonsList = meta && Array.isArray(meta.salons) && meta.salons.length
                ? meta.salons
                : [{ id: 'default', name: 'Salon của tôi' }];
              salonsList.forEach(function (s) {
                if (!s) return;
                const sname = String(s.name || 'Salon của tôi').trim() || 'Salon của tôi';
                const addrParts = [
                  s.salonStreet || '',
                  s.salonHouseNumber || '',
                  s.salonPostalCode || '',
                  s.salonCity || '',
                  (!s.salonPostalCode && !s.salonCity ? (s.salonPostalCity || '') : '')
                ]
                  .map(function (x) { return String(x || '').trim(); })
                  .filter(Boolean);
                allEntries.push({
                  ownerId: pid,
                  ownerEmail: pemail,
                  salonId: String(s.id || 'default'),
                  salonName: sname,
                  salonEmail: String(s.salonEmail || '').trim(),
                  salonPhone: String(s.salonPhone || '').trim(),
                  addressText: addrParts.join(', ')
                });
              });
            });

            const buildResultsHTML = function (kwRaw, field) {
              const kw = String(kwRaw || '').trim().toLowerCase();
              const matched = allEntries.filter(function (item) {
                if (!kw) return true;
                const nameHay = item.salonName.toLowerCase();
                const emailHay = (item.ownerEmail + ' ' + item.salonEmail).toLowerCase();
                const phoneHay = item.salonPhone.toLowerCase();
                const addrHay = item.addressText.toLowerCase();
                if (field === 'name') return nameHay.includes(kw);
                if (field === 'email') return emailHay.includes(kw);
                if (field === 'phone') return phoneHay.includes(kw);
                if (field === 'address') return addrHay.includes(kw);
                return nameHay.includes(kw) || emailHay.includes(kw) || phoneHay.includes(kw) || addrHay.includes(kw);
              });
              if (!matched.length) {
                return '<div class="small text-muted">Không tìm thấy salon phù hợp.</div>';
              }
              return matched.map(function (item) {
                const subParts = [item.ownerEmail];
                if (item.salonPhone) subParts.push('📞 ' + item.salonPhone);
                if (item.addressText) subParts.push('📍 ' + item.addressText);
                return (
                  '<div class="admin-owner-row admin-owner-row-compact">' +
                  '  <div class="admin-owner-info" style="min-width:0">' +
                  '    <div class="fw-600">' + utils.escapeHTML(item.salonName) + '</div>' +
                  '    <div class="small text-muted" style="word-break:break-word">' + utils.escapeHTML(subParts.join(' · ')) + '</div>' +
                  '  </div>' +
                  '  <div class="admin-owner-actions">' +
                  '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-inspect-owner-salon" data-owner-id="' + utils.escapeHTML(item.ownerId) + '" data-owner-email="' + utils.escapeHTML(item.ownerEmail) + '" data-salon-id="' + utils.escapeHTML(item.salonId) + '" data-salon-name="' + utils.escapeHTML(item.salonName) + '">Xem salon</button>' +
                  '  </div>' +
                  '</div>'
                );
              }).join('');
            };

            openModal({
              title: '🔍 Tìm kiếm Salon hoạt động',
              xlarge: true,
              bodyHTML:
                '<div class="grid grid-2 mb-3" style="gap:8px">' +
                '  <input id="admin-salon-search-input" class="input" type="text" placeholder="Nhập từ khóa tìm kiếm..." />' +
                '  <select id="admin-salon-search-field" class="select">' +
                '    <option value="all">Tìm theo: Tất cả</option>' +
                '    <option value="name">Tên salon</option>' +
                '    <option value="email">Email</option>' +
                '    <option value="phone">Số điện thoại</option>' +
                '    <option value="address">Địa chỉ</option>' +
                '  </select>' +
                '</div>' +
                '<div id="admin-salon-search-results" class="admin-owner-list" style="max-height:55vh;overflow-y:auto">' +
                buildResultsHTML('', 'all') +
                '</div>',
              buttons: [
                {
                  label: 'Đóng',
                  className: 'btn-outline',
                  onClick: function (close) {
                    close();
                    openAdminOwnersModal();
                  }
                }
              ],
              onMount: function (bodyEl) {
                const inp = bodyEl.querySelector('#admin-salon-search-input');
                const sel = bodyEl.querySelector('#admin-salon-search-field');
                const resEl = bodyEl.querySelector('#admin-salon-search-results');
                const refresh = function () {
                  if (resEl) {
                    resEl.innerHTML = buildResultsHTML(inp ? inp.value : '', sel ? sel.value : 'all');
                  }
                };
                if (inp) {
                  inp.addEventListener('input', refresh);
                  setTimeout(function () { inp.focus(); }, 40);
                }
                if (sel) sel.addEventListener('change', refresh);
              }
            });
          } catch (e) { /* ignore */ }
          return;
        }
        if (action === 'admin-open-active-owners-modal') {
          try {
            const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
            const ownerMetaMap = (supaAuth && supaAuth.ownerSalonMetaMap) || {};
            const activeOwners = (supaAuth && Array.isArray(supaAuth.adminProfiles) ? supaAuth.adminProfiles : [])
              .filter(function (p) {
                if (!p) return false;
                const roleLower = String(p.role || '').trim().toLowerCase();
                const em = String(p.email || '').trim().toLowerCase();
                return roleLower !== 'staff' && roleLower !== 'admin' && roleLower !== 'super_admin' && em !== 'viengthieugia@gmail.com' && p.is_approved === true;
              });
            activeOwners.sort(function (a, b) {
              const ta = Date.parse(String(a.activated_at || a.updated_at || a.created_at || '')) || 0;
              const tb = Date.parse(String(b.activated_at || b.updated_at || b.created_at || '')) || 0;
              return tb - ta;
            });
            const listHTML = activeOwners.length
              ? '<div class="admin-owner-list" style="max-height:60vh;overflow-y:auto">' +
                activeOwners.map(function (p) {
                  const pid = String((p && p.id) || '');
                  const pemail = String((p && p.email) || '—');
                  const isLocked = Boolean(p && p.is_locked === true);
                  const salonLimit = Math.max(1, Math.min(8, Math.trunc(Number(p && p.salon_limit) || 1)));
                  const meta = ownerMetaMap[pid] || null;
                  const salonsList = meta && Array.isArray(meta.salons) && meta.salons.length
                    ? meta.salons
                    : [{ id: 'default', name: 'Salon của tôi' }];
                  const isMulti = salonLimit >= 2 || salonsList.length >= 2;
                  const customNames = salonsList
                    .map(function (s) { return String((s && s.name) || '').trim(); })
                    .filter(function (nm) { return nm && !isDefaultSalonName(nm); });
                  const salonText = customNames.length > 0
                    ? (isMulti ? customNames.slice(0, 2).join(' / ') + (customNames.length > 2 ? ' ...' : '') : customNames[0])
                    : '';
                  const firstSalon = salonsList[0] || { id: 'default', name: 'Salon của tôi' };
                  return (
                    '<div class="admin-owner-row admin-owner-card-2line">' +
                    '  <div class="admin-owner-top-row">' +
                    '    <div class="admin-owner-email-wrap">' +
                    '      <span class="fw-600 admin-owner-email" title="' + utils.escapeHTML(pemail) + '">' + utils.escapeHTML(pemail) + '</span>' +
                    (salonText
                      ? '      <span class="admin-owner-salon-inline ' + (isMulti ? 'admin-owner-multi-salon' : 'text-muted') + '"' +
                        (isMulti ? ' style="cursor:pointer;text-decoration:underline dotted" data-action="admin-open-owner-salons-modal" data-owner-id="' + utils.escapeHTML(pid) + '" data-owner-email="' + utils.escapeHTML(pemail) + '"' : '') +
                        '>- ' + utils.escapeHTML(salonText) + '</span>'
                      : '') +
                    (isLocked ? ' <span class="badge badge-danger">Đã khóa</span>' : '') +
                    '    </div>' +
                    '  </div>' +
                    '  <div class="admin-owner-actions-row">' +
                    '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-toggle-lock" data-profile-id="' + utils.escapeHTML(pid) + '" data-next-locked="' + (isLocked ? '0' : '1') + '">' + (isLocked ? 'Mở khóa' : 'Khóa') + '</button>' +
                    '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-deactivate-owner" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '">Hủy kích hoạt</button>' +
                    '    <button type="button" class="btn btn-xs btn-outline" data-action="admin-open-owner-salon-limit" data-profile-id="' + utils.escapeHTML(pid) + '" data-profile-email="' + utils.escapeHTML(pemail) + '" data-salon-limit="' + salonLimit + '">Thêm salon</button>' +
                    '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-inspect-owner-salon" data-owner-id="' + utils.escapeHTML(pid) + '" data-owner-email="' + utils.escapeHTML(pemail) + '" data-salon-id="' + utils.escapeHTML(firstSalon.id) + '" data-salon-name="' + utils.escapeHTML(firstSalon.name) + '">Xem salon</button>' +
                    '  </div>' +
                    '</div>'
                  );
                }).join('') +
                '</div>'
              : '<div class="small text-muted">Chưa có Chủ salon nào đang hoạt động.</div>';
            openModal({
              title: '🏪 Danh sách Salon hoạt động (' + activeOwners.length + ')',
              xlarge: true,
              bodyHTML: listHTML,
              buttons: [
                {
                  label: 'Đóng',
                  className: 'btn-outline',
                  onClick: function (close) {
                    close();
                    openAdminOwnersModal();
                  }
                }
              ]
            });
          } catch (e) { /* ignore */ }
          return;
        }
        if (action === 'admin-open-owner-salons-modal') {
          try {
            const ownerId = actEl.getAttribute('data-owner-id') || '';
            const ownerEmail = actEl.getAttribute('data-owner-email') || '';
            const supaAuth = App.supabaseSync ? App.supabaseSync.authState : null;
            const ownerMetaMap = (supaAuth && supaAuth.ownerSalonMetaMap) || {};
            const meta = ownerMetaMap[ownerId] || null;
            const salonsList = meta && Array.isArray(meta.salons) && meta.salons.length
              ? meta.salons
              : [{ id: 'default', name: 'Salon của tôi' }];
            const rowsHTML = salonsList.map(function (s, idx) {
              const sid = String((s && s.id) || 'default');
              const sname = String((s && s.name) || 'Salon của tôi').trim() || 'Salon của tôi';
              return (
                '<div class="admin-owner-row admin-owner-row-compact">' +
                '  <div class="admin-owner-info-line">' +
                '    <span class="badge badge-neutral">#' + (idx + 1) + '</span>' +
                '    <span class="fw-600">' + utils.escapeHTML(sname) + '</span>' +
                '  </div>' +
                '  <div class="admin-owner-actions">' +
                '    <button type="button" class="btn btn-xs btn-primary" data-action="admin-inspect-owner-salon" data-owner-id="' + utils.escapeHTML(ownerId) + '" data-owner-email="' + utils.escapeHTML(ownerEmail) + '" data-salon-id="' + utils.escapeHTML(sid) + '" data-salon-name="' + utils.escapeHTML(sname) + '">Xem salon</button>' +
                '  </div>' +
                '</div>'
              );
            }).join('');
            openModal({
              title: '🏪 Danh sách salon — ' + utils.escapeHTML(ownerEmail || ownerId),
              bodyHTML: '<div class="admin-owner-list" style="max-height:55vh;overflow-y:auto">' + rowsHTML + '</div>',
              buttons: [
                {
                  label: 'Đóng',
                  className: 'btn-outline',
                  onClick: function (close) {
                    close();
                    openAdminOwnersModal();
                  }
                }
              ]
            });
          } catch (e) { /* ignore */ }
          return;
        }
        if (action === 'admin-toggle-active-owners-expand') {
          uiState.activeOwnersExpanded = actEl.getAttribute('data-expand') === '1';
          openAdminOwnersModal();
          return;
        }
        if (action === 'admin-toggle-owner-menu') {
          const pid = actEl.getAttribute('data-profile-id') || '';
          uiState.openActiveOwnerMenuId = uiState.openActiveOwnerMenuId === pid ? '' : pid;
          if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
          return;
        }
        if (action === 'admin-activate-owner') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          const prevModal = uiState.adminActiveModal;
          openModal({
            title: '🔐 Xác thực Kích hoạt salon',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Nhập mã xác thực để kích hoạt salon cho <strong>' + utils.escapeHTML(profileEmail || profileId) + '</strong>.</p>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="activate-pin-input">Mã xác thực *</label>' +
              '  <input id="activate-pin-input" class="input" type="password" inputmode="numeric" placeholder="Nhập mã xác thực..." autocomplete="off" />' +
              '  <div id="activate-pin-err" class="small text-danger hidden" style="margin-top:6px">Mã xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              {
                label: 'Hủy',
                className: 'btn-outline',
                onClick: function (close) {
                  close();
                  if (prevModal === 'owners') openAdminOwnersModal();
                }
              },
              {
                label: 'Xác nhận kích hoạt',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  const inp = bodyEl.querySelector('#activate-pin-input');
                  const errEl = bodyEl.querySelector('#activate-pin-err');
                  const cleaned = String((inp && inp.value) || '').replace(/\s+/g, '').trim();
                  if (cleaned !== '515151555') {
                    if (errEl) {
                      errEl.textContent = 'Mã xác thực không đúng.';
                      errEl.classList.remove('hidden');
                    }
                    if (inp) inp.focus();
                    return;
                  }
                  close();
                  App.supabaseSync.setProfileApproved(profileId, true).then(function (res) {
                    if (res && res.ok) {
                      utils.showToast('Đã kích hoạt salon (mặc định 1 salon)!', 'success');
                    } else {
                      utils.showToast((res && res.error) || 'Không thể kích hoạt.', 'error');
                    }
                    renderAdminDashboard();
                    if (prevModal === 'owners') openAdminOwnersModal();
                  });
                }
              }
            ],
            onMount: function (bodyEl) {
              const inp = bodyEl.querySelector('#activate-pin-input');
              if (inp) setTimeout(function () { inp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-deactivate-owner') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          askConfirm({
            title: '⏸️ Hủy kích hoạt Chủ salon',
            message: 'Thu hồi kích hoạt của "' + (profileEmail || profileId) + '" và chuyển về danh sách Salon chờ kích hoạt?',
            confirmLabel: 'Hủy kích hoạt',
            confirmClass: 'btn-warning'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) {
              if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
              return;
            }
            App.supabaseSync.setProfileApproved(profileId, false).then(function (res) {
              if (res && res.ok) {
                utils.showToast('Đã hủy kích hoạt và chuyển về Salon chờ kích hoạt.', 'success');
              } else {
                utils.showToast((res && res.error) || 'Không thể hủy kích hoạt.', 'error');
              }
              renderAdminDashboard();
              if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
            });
          });
          return;
        }
        if (action === 'admin-toggle-lock') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const nextLocked = actEl.getAttribute('data-next-locked') === '1';
          actEl.disabled = true;
          App.supabaseSync.setProfileLocked(profileId, nextLocked).then(function (res) {
            actEl.disabled = false;
            if (res && res.ok) {
              utils.showToast(nextLocked ? 'Đã khóa tạm thời tài khoản!' : 'Đã mở khóa tài khoản!', 'success');
              renderAdminDashboard();
              if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
            } else {
              utils.showToast((res && res.error) || 'Không thể cập nhật trạng thái khóa.', 'error');
            }
          });
          return;
        }
        if (action === 'admin-open-owner-salon-limit') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          const curLimit = Math.max(1, Math.min(8, Math.trunc(Number(actEl.getAttribute('data-salon-limit')) || 1)));
          const optionsHTML = [1, 2, 3, 4, 5, 6, 7, 8]
            .map(function (n) {
              return '<option value="' + n + '"' + (n === curLimit ? ' selected' : '') + '>' + n + ' salon</option>';
            })
            .join('');
          openModal({
            title: '➕ Thêm salon cho Chủ salon',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Tài khoản: <strong>' + utils.escapeHTML(profileEmail) + '</strong></p>' +
              '<div class="form-group mb-2">' +
              '  <label class="form-label" for="owner-salon-limit-select">Số lượng salon được quản lý (mặc định 1, tối đa 8)</label>' +
              '  <select id="owner-salon-limit-select" class="input">' + optionsHTML + '</select>' +
              '</div>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="owner-salon-limit-pin">Mã xác thực *</label>' +
              '  <input id="owner-salon-limit-pin" class="input" type="password" inputmode="numeric" placeholder="Nhập mã xác thực..." autocomplete="off" />' +
              '  <div id="owner-salon-limit-err" class="small text-danger hidden" style="margin-top:6px">Mã xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              {
                label: 'Hủy',
                className: 'btn-outline',
                onClick: function (close) {
                  close();
                  openAdminOwnersModal();
                }
              },
              {
                label: 'Lưu',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  const pinInp = bodyEl.querySelector('#owner-salon-limit-pin');
                  const errEl = bodyEl.querySelector('#owner-salon-limit-err');
                  const cleaned = String((pinInp && pinInp.value) || '').replace(/\s+/g, '').trim();
                  if (cleaned !== '515151555') {
                    if (errEl) errEl.classList.remove('hidden');
                    if (pinInp) pinInp.focus();
                    return;
                  }
                  const sel = bodyEl.querySelector('#owner-salon-limit-select');
                  const nextLimit = sel ? Number(sel.value) || 1 : 1;
                  App.supabaseSync.setProfileSalonLimit(profileId, nextLimit).then(function (res) {
                    close();
                    if (res && res.ok) {
                      utils.showToast('Đã cập nhật số salon được quản lý: ' + res.salonLimit + ' salon!', 'success');
                    } else {
                      utils.showToast((res && res.error) || 'Không thể lưu số lượng salon.', 'error');
                    }
                    renderAdminDashboard();
                    openAdminOwnersModal();
                  });
                }
              }
            ],
            onMount: function (bodyEl) {
              const pinInp = bodyEl.querySelector('#owner-salon-limit-pin');
              if (pinInp) setTimeout(function () { pinInp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-inspect-owner-salon') {
          if (!App.supabaseSync) return;
          const ownerId = actEl.getAttribute('data-owner-id') || '';
          const ownerEmail = actEl.getAttribute('data-owner-email') || '';
          const sid = actEl.getAttribute('data-salon-id') || 'default';
          const sname = actEl.getAttribute('data-salon-name') || 'Salon của tôi';
          const prevModal = uiState.adminActiveModal;
          openModal({
            title: '👁️ Xác thực Xem salon',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Nhập mã xác thực để mở chế độ xem ẩn danh của <strong>' + utils.escapeHTML(ownerEmail || ownerId) + '</strong>.</p>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="inspect-enter-pin">Mã xác thực *</label>' +
              '  <input id="inspect-enter-pin" class="input" type="password" inputmode="numeric" placeholder="Nhập mã xác thực..." autocomplete="off" />' +
              '  <div id="inspect-enter-err" class="small text-danger hidden" style="margin-top:6px">Mã xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              {
                label: 'Hủy',
                className: 'btn-outline',
                onClick: function (close) {
                  close();
                  if (prevModal === 'owners') openAdminOwnersModal();
                }
              },
              {
                label: 'Mở xem',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  const pinInp = bodyEl.querySelector('#inspect-enter-pin');
                  const errEl = bodyEl.querySelector('#inspect-enter-err');
                  const cleaned = String((pinInp && pinInp.value) || '').replace(/\s+/g, '').trim();
                  if (cleaned !== '515151555') {
                    if (errEl) errEl.classList.remove('hidden');
                    if (pinInp) pinInp.focus();
                    return;
                  }
                  close();
                  App.supabaseSync.inspectOwnerSalon(ownerId, ownerEmail, sid, sname).then(function (res) {
                    if (res && res.ok) {
                      uiState.adminActiveModal = '';
                      if (res.view === 'salon') {
                        uiState.activeTab = 'overview';
                      }
                      closeModal();
                    } else {
                      utils.showToast((res && res.error) || 'Không thể mở salon.', 'error');
                    }
                  });
                }
              }
            ],
            onMount: function (bodyEl) {
              const pinInp = bodyEl.querySelector('#inspect-enter-pin');
              if (pinInp) setTimeout(function () { pinInp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-exit-inspect-to-super-admin') {
          if (!App.supabaseSync || typeof App.supabaseSync.exitInspectToSuperAdmin !== 'function') return;
          actEl.disabled = true;
          App.supabaseSync.exitInspectToSuperAdmin(function () { return state; }).finally(function () {
            actEl.disabled = false;
          });
          return;
        }
        if (action === 'admin-promote-super-admin') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          const currentAdmins = typeof App.supabaseSync.getSuperAdminProfiles === 'function'
            ? App.supabaseSync.getSuperAdminProfiles()
            : [];
          if (currentAdmins.length >= 5) {
            utils.showToast('Đã đạt giới hạn tối đa 5 tài khoản Super Admin!', 'error');
            return;
          }
          const prevModal = uiState.adminActiveModal;
          openModal({
            title: '👑 Xác thực cấp quyền Super Admin',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Cấp toàn quyền Super Admin cho <strong>' + utils.escapeHTML(profileEmail || profileId) + '</strong> (' + currentAdmins.length + '/5).</p>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="admin-role-pw-input">Mã số xác thực *</label>' +
              '  <input id="admin-role-pw-input" class="input" type="password" inputmode="numeric" placeholder="Nhập mã số xác thực..." autocomplete="off" />' +
              '  <div id="admin-role-pw-err" class="small text-danger hidden" style="margin-top:6px">Mã số xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              {
                label: 'Hủy',
                className: 'btn-outline',
                onClick: function (close) {
                  close();
                  if (prevModal === 'owners') openAdminOwnersModal();
                }
              },
              {
                label: 'Xác nhận Super Admin',
                className: 'btn-primary',
                onClick: function (close, bodyEl) {
                  const pwInp = bodyEl.querySelector('#admin-role-pw-input');
                  const errEl = bodyEl.querySelector('#admin-role-pw-err');
                  const cleaned = String((pwInp && pwInp.value) || '').replace(/\s+/g, '').trim();
                  if (cleaned !== '515151555') {
                    if (errEl) {
                      errEl.textContent = 'Mã số xác thực không đúng.';
                      errEl.classList.remove('hidden');
                    }
                    if (pwInp) pwInp.focus();
                    return;
                  }
                  close();
                  App.supabaseSync.setProfileRole(profileId, 'super_admin').then(function (res) {
                    if (res && res.ok) {
                      utils.showToast('Đã nâng quyền Super Admin cho ' + (profileEmail || profileId) + '!', 'success');
                    } else {
                      utils.showToast((res && res.error) || 'Không thể nâng quyền Super Admin.', 'error');
                    }
                    renderAdminDashboard();
                    if (prevModal === 'owners') openAdminOwnersModal();
                  });
                }
              }
            ],
            onMount: function (bodyEl) {
              const pwInp = bodyEl.querySelector('#admin-role-pw-input');
              if (pwInp) setTimeout(function () { pwInp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-demote-super-admin') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          askConfirm({
            title: '⬇️ Hạ quyền Super Admin',
            message: 'Hạ quyền Super Admin của "' + (profileEmail || profileId) + '" xuống Chủ salon thông thường?',
            confirmLabel: 'Hạ quyền',
            confirmClass: 'btn-warning'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) {
              openAdminSuperAdminsModal();
              return;
            }
            App.supabaseSync.setProfileRole(profileId, 'user').then(function (res) {
              if (res && res.ok) {
                utils.showToast('Đã hạ quyền thành Chủ salon.', 'success');
              } else {
                utils.showToast((res && res.error) || 'Không thể hạ quyền.', 'error');
              }
              renderAdminDashboard();
              openAdminSuperAdminsModal();
            });
          });
          return;
        }
        if (action === 'admin-toggle-approve') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id');
          const nextApproved = actEl.getAttribute('data-next-approved') === '1';
          const adminProfiles =
            App.supabaseSync.authState && Array.isArray(App.supabaseSync.authState.adminProfiles)
              ? App.supabaseSync.authState.adminProfiles
              : [];
          const targetProfile = adminProfiles.find(function (p) { return p && p.id === profileId; });
          if (
            targetProfile &&
            String(targetProfile.email || '').trim().toLowerCase() === 'viengthieugia@gmail.com' &&
            !nextApproved
          ) {
            utils.showToast('Không thể khóa tài khoản Admin chính.', 'error');
            return;
          }
          actEl.disabled = true;
          App.supabaseSync.setProfileApproved(profileId, nextApproved).then(function (res) {
            actEl.disabled = false;
            if (res && res.ok) {
              utils.showToast(nextApproved ? 'Đã kích hoạt tài khoản!' : 'Đã khóa tài khoản!', 'success');
              if (isAdminDashboardActive()) {
                renderAdminDashboard();
                if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
              } else {
                renderSettings();
              }
            } else {
              utils.showToast((res && res.error) || 'Không thể cập nhật trạng thái.', 'error');
            }
          });
          return;
        }
        if (action === 'admin-toggle-role') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const nextRoleRaw = actEl.getAttribute('data-next-role') || '';
          const nextRole = (nextRoleRaw === 'super_admin' || nextRoleRaw === 'admin') ? 'super_admin' : 'user';
          const applyRoleChange = function () {
            actEl.disabled = true;
            App.supabaseSync.setProfileRole(profileId, nextRole).then(function (res) {
              actEl.disabled = false;
              if (res && res.ok) {
                utils.showToast('Đã cập nhật vai trò thành "' + nextRole + '"!', 'success');
                if (isAdminDashboardActive()) {
                  renderAdminDashboard();
                  if (uiState.adminActiveModal === 'owners') openAdminOwnersModal();
                } else {
                  renderSettings();
                }
              } else {
                utils.showToast((res && res.error) || 'Không thể đổi vai trò.', 'error');
              }
            });
          };
          if (nextRole === 'super_admin' || nextRole === 'admin') {
            const prevModal = uiState.adminActiveModal;
            openModal({
              title: '🔐 Xác thực cấp quyền Admin',
              bodyHTML:
                '<p class="small text-muted" style="margin:0 0 10px">Vui lòng nhập mật khẩu xác thực (số điện thoại Admin) để kích hoạt quyền <strong>Admin</strong>.</p>' +
                '<div class="form-group mb-0">' +
                '  <label class="form-label" for="admin-role-pw-input">Mật khẩu xác thực *</label>' +
                '  <input id="admin-role-pw-input" class="input" type="password" inputmode="numeric" placeholder="Nhập số điện thoại Admin..." autocomplete="off" />' +
                '  <div id="admin-role-pw-err" class="small text-danger hidden" style="margin-top:6px">Mật khẩu xác thực không đúng. Không thể kích hoạt quyền Admin.</div>' +
                '</div>',
              buttons: [
                {
                  label: 'Hủy',
                  className: 'btn-outline',
                  onClick: function (close) {
                    close();
                    if (prevModal === 'owners') openAdminOwnersModal();
                  }
                },
                {
                  label: 'Xác nhận kích hoạt Admin',
                  className: 'btn-primary',
                  onClick: function (close, bodyEl) {
                    const pwInp = bodyEl.querySelector('#admin-role-pw-input');
                    const errEl = bodyEl.querySelector('#admin-role-pw-err');
                    const cleaned = String((pwInp && pwInp.value) || '').replace(/\s+/g, '').trim();
                    if (cleaned !== '515151555') {
                      if (errEl) {
                        errEl.textContent = cleaned
                          ? 'Mật khẩu xác thực không đúng. Không thể kích hoạt quyền Admin.'
                          : 'Vui lòng nhập mật khẩu xác thực để kích hoạt quyền Admin.';
                        errEl.classList.remove('hidden');
                      }
                      if (pwInp) pwInp.focus();
                      return;
                    }
                    close();
                    applyRoleChange();
                  }
                }
              ],
              onMount: function (bodyEl) {
                const pwInp = bodyEl.querySelector('#admin-role-pw-input');
                if (pwInp) pwInp.focus();
              }
            });
            return;
          }
          applyRoleChange();
          return;
        }
        if (action === 'admin-delete-staff') {
          if (!App.supabaseSync) return;
          const rowId = actEl.getAttribute('data-staff-row-id') || '';
          const salonId = actEl.getAttribute('data-salon-id') || '';
          const salonOwnerId = actEl.getAttribute('data-salon-owner-id') || '';
          const staffEmail = String(actEl.getAttribute('data-staff-email') || '').trim().toLowerCase();
          if (!rowId && !staffEmail) return;
          const prevModal = uiState.adminActiveModal;
          askConfirm({
            title: '🗑️ Xóa tài khoản nhân viên',
            message: 'Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản đăng nhập nhân viên "' + staffEmail + '" khỏi hệ thống?',
            confirmLabel: 'Xóa vĩnh viễn',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) {
              if (prevModal === 'staff') openAdminStaffModal();
              return;
            }
            App.supabaseSync
              .deleteStaffAccount({
                id: rowId,
                email: staffEmail,
                salonId: salonId,
                salonOwnerId: salonOwnerId
              })
              .then(function (res) {
                if (res && res.ok) {
                  const matchedEmp = (state.employees || []).find(function (e) {
                    return e && String(e.email || '').trim().toLowerCase() === staffEmail;
                  });
                  if (matchedEmp) {
                    matchedEmp.email = '';
                    matchedEmp.accessCode = '';
                    matchedEmp.codeVersion = 0;
                    storage.saveStateRaw(state);
                  }
                  utils.showToast('Đã xóa tài khoản nhân viên ' + staffEmail + '!', 'success');
                  if (isAdminDashboardActive() && typeof App.supabaseSync.loadAdminProfiles === 'function') {
                    App.supabaseSync.loadAdminProfiles().then(function () {
                      renderAdminDashboard();
                      if (prevModal === 'staff') openAdminStaffModal();
                    });
                    return;
                  }
                } else {
                  utils.showToast((res && res.error) || 'Không thể xóa tài khoản nhân viên.', 'error', 6000);
                }
                if (isAdminDashboardActive()) {
                  renderAdminDashboard();
                  if (prevModal === 'staff') openAdminStaffModal();
                } else {
                  renderSettings();
                }
              });
          });
          return;
        }
        if (action === 'admin-delete-user') {
          if (!App.supabaseSync) return;
          const profileId = actEl.getAttribute('data-profile-id') || '';
          const profileEmail = actEl.getAttribute('data-profile-email') || '';
          if (profileEmail.trim().toLowerCase() === 'viengthieugia@gmail.com') {
            utils.showToast('Không thể xóa tài khoản Super Admin gốc.', 'error');
            return;
          }
          const prevModal = uiState.adminActiveModal;
          openModal({
            title: '🗑️ Xác nhận xóa tài khoản',
            bodyHTML:
              '<p class="small text-muted" style="margin:0 0 10px">Nhập mã xác thực để xóa sạch dữ liệu của <strong>' + utils.escapeHTML(profileEmail || profileId) + '</strong> (lần đăng nhập sau sẽ tính dùng thử lại từ đầu).</p>' +
              '<div class="form-group mb-0">' +
              '  <label class="form-label" for="delete-user-pin-input">Mã xác thực *</label>' +
              '  <input id="delete-user-pin-input" class="input" type="password" inputmode="numeric" placeholder="Nhập mã xác thực..." autocomplete="off" />' +
              '  <div id="delete-user-pin-err" class="small text-danger hidden" style="margin-top:6px">Mã xác thực không đúng.</div>' +
              '</div>',
            buttons: [
              {
                label: 'Hủy',
                className: 'btn-outline',
                onClick: function (close) {
                  close();
                  if (prevModal === 'owners') openAdminOwnersModal();
                  else if (prevModal === 'super_admins') openAdminSuperAdminsModal();
                }
              },
              {
                label: 'Xóa sạch dữ liệu',
                className: 'btn-danger',
                onClick: function (close, bodyEl) {
                  const pinInp = bodyEl.querySelector('#delete-user-pin-input');
                  const errEl = bodyEl.querySelector('#delete-user-pin-err');
                  const cleaned = String((pinInp && pinInp.value) || '').replace(/\s+/g, '').trim();
                  if (cleaned !== '515151555') {
                    if (errEl) {
                      errEl.textContent = 'Mã xác thực không đúng.';
                      errEl.classList.remove('hidden');
                    }
                    if (pinInp) pinInp.focus();
                    return;
                  }
                  close();
                  App.supabaseSync.deleteAdminUser(profileId, profileEmail).then(function (res) {
                    if (res && res.ok) {
                      utils.showToast('Đã xóa sạch dữ liệu tài khoản ' + (profileEmail || profileId) + '!', 'success');
                    } else {
                      utils.showToast((res && res.error) || 'Không thể xóa tài khoản.', 'error');
                    }
                    if (isAdminDashboardActive()) {
                      renderAdminDashboard();
                      if (prevModal === 'owners') openAdminOwnersModal();
                      else if (prevModal === 'super_admins') openAdminSuperAdminsModal();
                    } else {
                      renderSettings();
                    }
                  });
                }
              }
            ],
            onMount: function (bodyEl) {
              const pinInp = bodyEl.querySelector('#delete-user-pin-input');
              if (pinInp) setTimeout(function () { pinInp.focus(); }, 40);
            }
          });
          return;
        }
        if (action === 'admin-open-owners-modal') {
          openAdminOwnersModal();
          return;
        }
        if (action === 'admin-open-super-admins-modal') {
          openAdminSuperAdminsModal();
          return;
        }
        if (action === 'admin-open-total-salons-modal') {
          openTotalSalonsSummaryModal();
          return;
        }
        if (action === 'admin-open-salons-modal') {
          openAdminSalonsManageModal();
          return;
        }
        if (action === 'admin-toggle-reorder') {
          uiState.adminReorderMode = !uiState.adminReorderMode;
          renderAdminDashboard();
          return;
        }
        if (action === 'admin-confirm-logout') {
          if (!App.supabaseSync) return;
          askConfirm({
            title: '🚪 Đăng xuất',
            message: 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản Admin?',
            confirmLabel: 'Đăng xuất',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (ans && ans.confirmed) {
              uiState.employeePortalMode = false;
              uiState.adminReorderMode = false;
              uiState.adminActiveModal = '';
              App.supabaseSync.signOut();
            }
          });
          return;
        }
        if (action === 'admin-add-salon-inline') {
          if (!App.supabaseSync) return;
          const inp = document.getElementById('modal-new-salon-name');
          const name = inp ? inp.value.trim() : '';
          if (!name) {
            utils.showToast('Vui lòng nhập tên salon mới.', 'warning');
            if (inp) inp.focus();
            return;
          }
          actEl.disabled = true;
          App.supabaseSync.createAdminSalon(name).then(function (res) {
            actEl.disabled = false;
            if (res && res.ok) {
              utils.showToast('Đã thêm salon "' + res.salon.name + '"!', 'success');
              renderAdminDashboard();
              openAdminSalonsManageModal();
            } else {
              utils.showToast((res && res.error) || 'Không thể thêm salon.', 'error');
            }
          });
          return;
        }
        if (action === 'admin-rename-salon-inline') {
          if (!App.supabaseSync) return;
          const sid = actEl.getAttribute('data-salon-id');
          const inp = document.getElementById('modal-salon-rename-' + sid);
          const nextName = inp ? inp.value.trim() : '';
          if (!nextName) {
            utils.showToast('Tên salon không được để trống.', 'warning');
            if (inp) inp.focus();
            return;
          }
          actEl.disabled = true;
          App.supabaseSync.renameAdminSalon(sid, nextName).then(function (res) {
            actEl.disabled = false;
            if (res && res.ok) {
              utils.showToast('Đã đổi tên salon thành "' + nextName + '"!', 'success');
              renderAdminDashboard();
              openAdminSalonsManageModal();
            } else {
              utils.showToast((res && res.error) || 'Không thể đổi tên salon.', 'error');
            }
          });
          return;
        }
        if (action === 'admin-open-salon') {
          if (!App.supabaseSync) return;
          const sid = actEl.getAttribute('data-salon-id');
          const sname = actEl.getAttribute('data-salon-name') || '';
          if (sname && typeof App.supabaseSync.setCachedSalonName === 'function') {
            App.supabaseSync.setCachedSalonName(sid, sname);
          }
          if (sname && state && state.settings) {
            state.settings.appName = sname;
          }
          actEl.disabled = true;
          App.supabaseSync.openAdminSalon(sid, function () { return state; }, sname).then(function (res) {
            actEl.disabled = false;
            if (!res || !res.ok) {
              utils.showToast((res && res.error) || 'Không thể mở salon.', 'error');
            }
          });
          return;
        }
        if (action === 'admin-exit-salon') {
          if (!App.supabaseSync) return;
          actEl.disabled = true;
          App.supabaseSync.exitAdminSalon(function () { return state; }).finally(function () {
            actEl.disabled = false;
          });
          return;
        }
        if (action === 'admin-add-salon') {
          if (!App.supabaseSync) return;
          const supaAuth = App.supabaseSync.authState;
          const salons = (supaAuth && supaAuth.adminSalons) || [];
          const maxSalons = supaAuth && supaAuth.isAdmin ? 8 : Math.max(1, Math.min(8, Math.trunc(Number(supaAuth && supaAuth.salonLimit) || 8)));
          if (salons.length >= maxSalons) {
            utils.showToast('Đã đạt giới hạn tối đa ' + maxSalons + ' salon.', 'warning');
            return;
          }
          openAdminSalonNameModal({
            mode: 'create',
            defaultValue: 'Salon ' + (salons.length + 1),
            onSubmit: function (name) {
              actEl.disabled = true;
              App.supabaseSync.createAdminSalon(name).then(function (res) {
                actEl.disabled = false;
                if (res && res.ok) {
                  utils.showToast('Đã thêm salon "' + res.salon.name + '"!', 'success');
                  renderAdminDashboard();
                } else {
                  utils.showToast((res && res.error) || 'Không thể thêm salon.', 'error');
                }
              });
            }
          });
          return;
        }
        if (action === 'admin-rename-salon') {
          if (!App.supabaseSync) return;
          const sid = actEl.getAttribute('data-salon-id');
          const salons = (App.supabaseSync.authState && App.supabaseSync.authState.adminSalons) || [];
          const target = salons.find(function (s) { return s && s.id === sid; });
          openAdminSalonNameModal({
            mode: 'rename',
            defaultValue: target ? target.name : '',
            onSubmit: function (nextName) {
              actEl.disabled = true;
              App.supabaseSync.renameAdminSalon(sid, nextName).then(function (res) {
                actEl.disabled = false;
                if (res && res.ok) {
                  utils.showToast('Đã đổi tên salon!', 'success');
                  renderAdminDashboard();
                } else {
                  utils.showToast((res && res.error) || 'Không thể đổi tên salon.', 'error');
                }
              });
            }
          });
          return;
        }
        if (action === 'admin-move-salon') {
          if (!App.supabaseSync) return;
          const sid = actEl.getAttribute('data-salon-id');
          const dir = parseInt(actEl.getAttribute('data-dir') || '0', 10);
          App.supabaseSync.moveAdminSalon(sid, dir).then(function (res) {
            if (res && res.ok) renderAdminDashboard();
          });
          return;
        }
        if (action === 'admin-delete-salon') {
          if (!App.supabaseSync) return;
          const sid = actEl.getAttribute('data-salon-id');
          const sname = actEl.getAttribute('data-salon-name') || sid;
          const prevModal = uiState.adminActiveModal;
          askConfirm({
            title: '🗑️ Xóa salon',
            message: 'Bạn có chắc chắn muốn xóa bỏ salon "' + sname + '" (ID: ' + sid + ') và toàn bộ dữ liệu của salon này trên Supabase?',
            confirmLabel: 'Xóa salon',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) {
              if (prevModal === 'salons') openAdminSalonsManageModal();
              return;
            }
            App.supabaseSync.deleteAdminSalon(sid).then(function (res) {
              if (res && res.ok) {
                utils.showToast('Đã xóa salon "' + sname + '".', 'success');
              } else {
                utils.showToast((res && res.error) || 'Không thể xóa salon.', 'error');
              }
              renderAdminDashboard();
              if (prevModal === 'salons') openAdminSalonsManageModal();
            });
          });
          return;
        }
        if (action === 'copy-emp-access') {
          const emailInp = document.getElementById('emp-access-email-input');
          const codeInp = document.getElementById('emp-access-code-input');
          const txt =
            'Email: ' + (emailInp ? emailInp.value.trim() : '') +
            ' | Mã kích hoạt: ' + (codeInp ? codeInp.value.trim() : '');
          utils.copyText(txt).then(function (ok) {
            if (ok) utils.showToast('Đã sao chép Email và Mã kích hoạt!', 'success');
          });
          return;
        }
        if (action === 'rotate-emp-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = (state.employees || []).find(function (e) { return e.id === empId; });
          if (!emp) return;
          const emailInp = document.getElementById('emp-access-email-input');
          const codeInp = document.getElementById('emp-access-code-input');
          const currentEmail = emailInp ? emailInp.value.trim().toLowerCase() : String(emp.email || '').trim().toLowerCase();
          if (currentEmail) {
            emp.email = currentEmail;
          }
          const newCode = App.supabaseSync
            ? App.supabaseSync.generate6DigitCode()
            : String(Math.floor(100000 + Math.random() * 900000));
          emp.accessCode = newCode;
          if (codeInp) codeInp.value = newCode;
          storage.saveStateRaw(state);
          utils.showToast('Đã tạo mã mới (' + newCode + '). Bấm "Lưu & Cấp mã" để đồng bộ!', 'info');
          return;
        }
        if (action === 'save-emp-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = (state.employees || []).find(function (e) { return e.id === empId; });
          if (!emp) return;
          const emailInp = document.getElementById('emp-access-email-input');
          const codeInp = document.getElementById('emp-access-code-input');
          const emailVal = emailInp ? emailInp.value.trim().toLowerCase() : '';
          if (!emailVal || emailVal.indexOf('@') === -1) {
            utils.showToast('Vui lòng nhập Email nhân viên hợp lệ.', 'error');
            return;
          }
          const newCode =
            !codeInp || !/^\d{6}$/.test(codeInp.value.trim())
              ? (App.supabaseSync ? App.supabaseSync.generate6DigitCode() : String(Math.floor(100000 + Math.random() * 900000)))
              : codeInp.value.trim();

          emp.email = emailVal;
          emp.accessCode = newCode;
          if (codeInp) codeInp.value = newCode;

          if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'owner') {
            actEl.disabled = true;
            App.supabaseSync.provisionStaffAccess(emp, newCode).then(function (res) {
              actEl.disabled = false;
              if (res && res.ok) {
                emp.codeVersion = res.codeVersion;
                storage.saveStateRaw(state);
                utils.showToast('Đã cấp/cập nhật mã 6 số (' + newCode + ') cho ' + emp.name + '!', 'success');
                renderEmployees();
              } else {
                storage.saveStateRaw(state);
                utils.showToast((res && res.error) || 'Đã lưu local, nhưng chưa đồng bộ được Edge Function.', 'warning');
              }
            });
          } else {
            emp.codeVersion = (Number(emp.codeVersion) || 0) + 1;
            storage.saveStateRaw(state);
            utils.showToast('Đã lưu Email & Mã 6 số (' + newCode + ')!', 'success');
          }
          return;
        }
        if (action === 'delete-emp-access') {
          const empId = actEl.getAttribute('data-emp-id');
          const emp = (state.employees || []).find(function (e) { return e.id === empId; });
          if (!emp) return;
          const emailInp = document.getElementById('emp-access-email-input');
          const supaStaffMap =
            App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.ownerStaffByEmpId
              ? App.supabaseSync.authState.ownerStaffByEmpId
              : {};
          const emailVal = String(
            (emailInp && emailInp.value ? emailInp.value : '') || emp.email || supaStaffMap[emp.id] || ''
          )
            .trim()
            .toLowerCase();
          if (!emailVal || emailVal.indexOf('@') === -1) {
            utils.showToast('Chưa có Email nhân viên hợp lệ để xóa.', 'error');
            return;
          }
          askConfirm({
            title: '🗑️ Xóa tài khoản nhân viên',
            message:
              'Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản đăng nhập (' +
              emailVal +
              ') của ' +
              emp.name +
              '? Tên và lịch sử lương của nhân viên vẫn được giữ nguyên.',
            confirmLabel: 'Xóa vĩnh viễn',
            confirmClass: 'btn-danger'
          }).then(function (ans) {
            if (!ans || !ans.confirmed) return;
            const finishClearLocal = function () {
              emp.email = '';
              emp.accessCode = '';
              emp.codeVersion = 0;
              const emailInp = document.getElementById('emp-access-email-input');
              const codeInp = document.getElementById('emp-access-code-input');
              if (emailInp) emailInp.value = '';
              if (codeInp) codeInp.value = '';
              storage.saveStateRaw(state);
              renderEmployees();
            };
            if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'owner') {
              const supaStaffRows = Array.isArray(App.supabaseSync.authState.ownerStaffList)
                ? App.supabaseSync.authState.ownerStaffList
                : [];
              const matchedRow = supaStaffRows.find(function (r) {
                return r && (r.employee_id === emp.id || String(r.email || '').trim().toLowerCase() === emailVal);
              });
              actEl.disabled = true;
              App.supabaseSync
                .deleteStaffAccount({
                  id: matchedRow ? matchedRow.id : '',
                  email: emailVal,
                  salonId: matchedRow ? matchedRow.salon_id : '',
                  salonOwnerId: matchedRow ? matchedRow.salon_owner_id : ''
                })
                .then(function (res) {
                  actEl.disabled = false;
                  if (res && res.ok) {
                    finishClearLocal();
                    utils.showToast('Đã xóa vĩnh viễn tài khoản đăng nhập của ' + emp.name + '!', 'success');
                  } else {
                    utils.showToast((res && res.error) || 'Không thể xóa tài khoản nhân viên trên Supabase.', 'error', 6000);
                  }
                });
            } else {
              finishClearLocal();
              utils.showToast('Đã xóa Email & Mã kích hoạt của ' + emp.name + '!', 'success');
            }
          });
          return;
        }
        if (action === 'emp-portal-prev-month') {
          uiState.employeePortalMonth = shiftPortalMonth(uiState.employeePortalMonth, -1);
          renderEmployeePortal();
          return;
        }
        if (action === 'emp-portal-next-month') {
          uiState.employeePortalMonth = shiftPortalMonth(uiState.employeePortalMonth, 1);
          renderEmployeePortal();
          return;
        }
        if (action === 'toggle-paste-json-box') {
          uiState.pasteJsonOpen = !uiState.pasteJsonOpen;
          renderDaily();
          if (uiState.pasteJsonOpen) {
            const ta = document.getElementById('daily-paste-json-textarea');
            if (ta) setTimeout(function () { ta.focus(); }, 20);
          }
          return;
        }
        if (action === 'toggle-json-prompt') {
          uiState.pasteJsonPromptOpen = !uiState.pasteJsonPromptOpen;
          const box = document.getElementById('daily-json-prompt-box');
          const toggleBtn = document.getElementById('btn-toggle-json-prompt');
          if (box) {
            box.classList.toggle('hidden', !uiState.pasteJsonPromptOpen);
            if (toggleBtn) {
              toggleBtn.textContent = uiState.pasteJsonPromptOpen ? 'Ẩn' : 'Prompt lấy JSON';
            }
          } else {
            renderDaily();
          }
          return;
        }
        if (action === 'copy-json-prompt') {
          const textToCopy = LEDGER_JSON_PROMPT_TEMPLATE;
          let copied = false;
          try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              await navigator.clipboard.writeText(textToCopy);
              copied = true;
            }
          } catch (_err) {
            copied = false;
          }
          if (!copied) {
            let tempTa = null;
            try {
              tempTa = document.createElement('textarea');
              tempTa.value = textToCopy;
              tempTa.setAttribute('readonly', '');
              tempTa.style.position = 'fixed';
              tempTa.style.left = '-9999px';
              tempTa.style.top = '0';
              document.body.appendChild(tempTa);
              tempTa.focus();
              tempTa.select();
              tempTa.setSelectionRange(0, tempTa.value.length);
              copied = document.execCommand('copy');
            } catch (_err2) {
              copied = false;
            } finally {
              if (tempTa && tempTa.parentNode) {
                tempTa.parentNode.removeChild(tempTa);
              }
            }
          }
          if (copied) {
            utils.showToast('Đã sao chép Prompt lấy JSON!', 'success');
          } else {
            utils.showToast('Trình duyệt chặn sao chép tự động. Hãy bấm "Prompt lấy JSON" để xem hoặc thử lại.', 'warning', 4500);
          }
          return;
        }
        if (action === 'paste-clipboard-json') {
          const ta = document.getElementById('daily-paste-json-textarea');
          const errEl = document.getElementById('daily-paste-json-error');
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
          if (!ta) return;
          try {
            if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
              throw new Error('Clipboard API unavailable');
            }
            const clipText = await navigator.clipboard.readText();
            if (!clipText || !clipText.trim()) {
              utils.showToast('Clipboard đang trống. Hãy sao chép JSON trước.', 'warning');
              ta.focus();
              return;
            }
            ta.value = clipText;
            ta.focus();
            utils.showToast('Đã dán nội dung vào ô JSON.', 'success');
          } catch (_err) {
            ta.focus();
            utils.showToast('Trình duyệt chặn đọc clipboard tự động. Hãy chạm giữ vào ô nhập và chọn Dán.', 'warning', 4500);
          }
          return;
        }
        if (action === 'clear-paste-json') {
          const ta = document.getElementById('daily-paste-json-textarea');
          const errEl = document.getElementById('daily-paste-json-error');
          const fi = document.getElementById('daily-json-file-input');
          if (ta) {
            ta.value = '';
            ta.focus();
          }
          if (fi) fi.value = '';
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
          return;
        }
        if (action === 'apply-paste-json') {
          const ta = document.getElementById('daily-paste-json-textarea');
          const errEl = document.getElementById('daily-paste-json-error');
          const raw = ta ? ta.value : '';
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
          try {
            const scanResult = ai.parseLedgerJsonText(raw, state.employees, uiState.dailyDate);
            openAIPreviewModal(scanResult);
          } catch (err) {
            if (errEl) {
              errEl.textContent = err && err.message ? err.message : 'JSON không hợp lệ. Vui lòng kiểm tra lại.';
              errEl.classList.remove('hidden');
            }
          }
          return;
        }
        if (action === 'scroll-to-payslips') {
          const sec = document.getElementById('payroll-payslips-section');
          if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        if (action === 'toggle-payroll-col-edit') {
          uiState.payrollColEditMode = true;
          renderPayroll();
          return;
        }
        if (action === 'save-payroll-col-order') {
          const tableEl = document.querySelector('#payroll-current-table-wrap .payroll-current-table');
          if (tableEl) {
            const domCols = Array.from(tableEl.querySelectorAll('thead th[data-payroll-col]'))
              .map(function (el) { return el.getAttribute('data-payroll-col'); })
              .filter(Boolean);
            const current = getPayrollColOrder();
            const merged = [];
            domCols.forEach(function (k) {
              if (merged.indexOf(k) === -1) merged.push(k);
            });
            current.forEach(function (k) {
              if (merged.indexOf(k) === -1) merged.push(k);
            });
            savePayrollColOrder(merged);
          }
          uiState.payrollColEditMode = false;
          renderPayroll();
          utils.showToast('Đã lưu thứ tự cột Bảng lương!', 'success');
          return;
        }
        if (action === 'reset-payroll-col-order') {
          payrollColOrderCache = null;
          try { localStorage.removeItem(PAYROLL_COL_ORDER_KEY); } catch (err) { /* ignore */ }
          renderPayroll();
          utils.showToast('Đã đặt lại thứ tự cột mặc định của Bảng lương.', 'info');
          return;
        }
        if (action === 'toggle-overview-kpi-edit') {
          if (uiState.overviewKpiEditMode) {
            const gridEl = document.getElementById('overview-kpi-grid');
            if (gridEl) {
              const domKeys = Array.from(gridEl.querySelectorAll('.kpi-card[data-kpi-key]'))
                .map(function (el) { return el.getAttribute('data-kpi-key'); })
                .filter(Boolean);
              const current = getOverviewKPIOrder();
              const merged = [];
              domKeys.forEach(function (k) { if (merged.indexOf(k) === -1) merged.push(k); });
              current.forEach(function (k) { if (merged.indexOf(k) === -1) merged.push(k); });
              saveOverviewKPIOrder(merged);
            }
            uiState.overviewKpiOrderSnapshot = null;
            uiState.overviewKpiEditMode = false;
            renderOverview();
            utils.showToast('Đã lưu vị trí các ô Tổng quan!', 'success');
          } else {
            uiState.overviewKpiOrderSnapshot = getOverviewKPIOrder().slice();
            uiState.overviewKpiEditMode = true;
            renderOverview();
          }
          return;
        }
        if (action === 'cancel-overview-kpi-edit') {
          if (Array.isArray(uiState.overviewKpiOrderSnapshot)) {
            saveOverviewKPIOrder(uiState.overviewKpiOrderSnapshot.slice());
          }
          uiState.overviewKpiOrderSnapshot = null;
          uiState.overviewKpiEditMode = false;
          renderOverview();
          utils.showToast('Đã hủy thay đổi vị trí Tổng quan.', 'info');
          return;
        }
        if (action === 'reset-overview-kpi-order') {
          delete kpiOrderCaches[OVERVIEW_KPI_ORDER_KEY];
          try { localStorage.removeItem(OVERVIEW_KPI_ORDER_KEY); } catch (err) { /* ignore */ }
          if (uiState.overviewKpiEditMode) {
            uiState.overviewKpiOrderSnapshot = getOverviewKPIOrder().slice();
          }
          renderOverview();
          utils.showToast('Đã đặt lại thứ tự mặc định của các ô Tổng quan.', 'info');
          return;
        }
        if (action === 'toggle-salon-kpi-edit') {
          if (uiState.salonKpiEditMode) {
            const gridEl = document.getElementById('salon-kpi-grid');
            if (gridEl) {
              const domKeys = Array.from(gridEl.querySelectorAll('.kpi-card[data-salon-kpi-key]'))
                .map(function (el) { return el.getAttribute('data-salon-kpi-key'); })
                .filter(Boolean);
              const current = getSalonKPIOrder();
              const merged = [];
              domKeys.forEach(function (k) { if (merged.indexOf(k) === -1) merged.push(k); });
              current.forEach(function (k) { if (merged.indexOf(k) === -1) merged.push(k); });
              saveSalonKPIOrder(merged);
            }
            uiState.salonKpiOrderSnapshot = null;
            uiState.salonKpiEditMode = false;
            renderSalon();
            utils.showToast('Đã lưu vị trí các ô Tài chính Salon!', 'success');
          } else {
            uiState.salonKpiOrderSnapshot = getSalonKPIOrder().slice();
            uiState.salonKpiEditMode = true;
            renderSalon();
          }
          return;
        }
        if (action === 'cancel-salon-kpi-edit') {
          if (Array.isArray(uiState.salonKpiOrderSnapshot)) {
            saveSalonKPIOrder(uiState.salonKpiOrderSnapshot.slice());
          }
          uiState.salonKpiOrderSnapshot = null;
          uiState.salonKpiEditMode = false;
          renderSalon();
          utils.showToast('Đã hủy thay đổi vị trí Tài chính Salon.', 'info');
          return;
        }
        if (action === 'reset-salon-kpi-order') {
          delete kpiOrderCaches[SALON_KPI_ORDER_KEY];
          try { localStorage.removeItem(SALON_KPI_ORDER_KEY); } catch (err) { /* ignore */ }
          if (uiState.salonKpiEditMode) {
            uiState.salonKpiOrderSnapshot = getSalonKPIOrder().slice();
          }
          renderSalon();
          utils.showToast('Đã đặt lại thứ tự mặc định của các ô Tài chính Salon.', 'info');
          return;
        }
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
          uiState.collapsedCards = uiState.collapsedCards || {};
          const hasExplicit = Object.prototype.hasOwnProperty.call(uiState.collapsedCards, empId);
          const curCollapsed = hasExplicit
            ? Boolean(uiState.collapsedCards[empId])
            : true;
          uiState.collapsedCards[empId] = !curCollapsed;
          renderDaily();
          return;
        }
        if (action === 'overview-emp-chart-prev') {
          shiftOverviewChartMonth(-1);
          return;
        }
        if (action === 'overview-emp-chart-next') {
          shiftOverviewChartMonth(1);
          return;
        }
        if (action === 'overview-emp-chart-today') {
          const parts = utils.todayISO().split('-');
          uiState.overviewChartYear = parseInt(parts[0], 10);
          uiState.overviewChartMonth = parseInt(parts[1], 10);
          refreshOverviewEmployeeChartSection();
          return;
        }
        if (action === 'toggle-overview-emp-detail') {
          const empId = actEl.getAttribute('data-emp-id');
          uiState.overviewDetailEmpId = uiState.overviewDetailEmpId === empId ? '' : empId;
          refreshOverviewEmployeeChartSection();
          return;
        }
        if (action === 'set-overview-detail-metric') {
          const metric = actEl.getAttribute('data-metric');
          if (metric === 'netIncome' || metric === 'revenue') {
            uiState.overviewDetailMetric = metric;
            refreshOverviewEmployeeChartSection();
          }
          return;
        }
        if (action === 'overview-monthly-chart-prev') {
          shiftOverviewMonthlyChartWindow(-1);
          return;
        }
        if (action === 'overview-monthly-chart-next') {
          shiftOverviewMonthlyChartWindow(1);
          return;
        }
        if (action === 'close-overview-monthly-detail') {
          uiState.overviewMonthlyDetailKey = '';
          refreshOverviewMonthlyChartSection();
          return;
        }
        if (action === 'cal-prev-month') {
          uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, -1);
          uiState.salonCashCollectMode = false;
          uiState.salonCashCollectSelectedDates = [];
          uiState.empTipPayModeEmpId = '';
          uiState.empTipPaySelectedDates = [];
          renderDaily();
          return;
        }
        if (action === 'cal-next-month') {
          uiState.dailyDate = utils.addMonthsISO(uiState.dailyDate, 1);
          uiState.salonCashCollectMode = false;
          uiState.salonCashCollectSelectedDates = [];
          uiState.empTipPayModeEmpId = '';
          uiState.empTipPaySelectedDates = [];
          renderDaily();
          return;
        }
        if (action === 'cal-today') {
          uiState.dailyDate = utils.todayISO();
          uiState.salonCashCollectMode = false;
          uiState.salonCashCollectSelectedDates = [];
          uiState.empTipPayModeEmpId = '';
          uiState.empTipPaySelectedDates = [];
          uiState.dailySalonMonthPickerOpen = false;
          uiState.dailyEmpMonthPickerEmpId = '';
          renderDaily();
          return;
        }
        if (action === 'toggle-daily-salon-month-picker') {
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          uiState.dailySalonMonthPickerOpen = !uiState.dailySalonMonthPickerOpen;
          if (uiState.dailySalonMonthPickerOpen) {
            uiState.dailySalonMonthPickerYear = curDt.getFullYear();
          }
          renderDaily();
          return;
        }
        if (action === 'daily-salon-picker-prev-year') {
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          const curY = Number(uiState.dailySalonMonthPickerYear) || curDt.getFullYear();
          uiState.dailySalonMonthPickerYear = Math.max(2020, curY - 1);
          renderDaily();
          return;
        }
        if (action === 'daily-salon-picker-next-year') {
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          const curY = Number(uiState.dailySalonMonthPickerYear) || curDt.getFullYear();
          uiState.dailySalonMonthPickerYear = Math.min(2099, curY + 1);
          renderDaily();
          return;
        }
        if (action === 'toggle-daily-emp-month-picker') {
          const empId = actEl.getAttribute('data-emp-id') || '';
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          uiState.dailyEmpMonthPickerEmpId = uiState.dailyEmpMonthPickerEmpId === empId ? '' : empId;
          if (uiState.dailyEmpMonthPickerEmpId) {
            uiState.dailyEmpMonthPickerYear = curDt.getFullYear();
          }
          renderDaily();
          return;
        }
        if (action === 'daily-emp-picker-prev-year') {
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          const curY = Number(uiState.dailyEmpMonthPickerYear) || curDt.getFullYear();
          uiState.dailyEmpMonthPickerYear = Math.max(2020, curY - 1);
          renderDaily();
          return;
        }
        if (action === 'daily-emp-picker-next-year') {
          const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
          const curY = Number(uiState.dailyEmpMonthPickerYear) || curDt.getFullYear();
          uiState.dailyEmpMonthPickerYear = Math.min(2099, curY + 1);
          renderDaily();
          return;
        }
        if (action === 'select-daily-cal-month') {
          const yr = parseInt(actEl.getAttribute('data-year'), 10);
          const mo = parseInt(actEl.getAttribute('data-month'), 10);
          if (Number.isFinite(yr) && Number.isFinite(mo) && mo >= 1 && mo <= 12) {
            const safeY = Math.max(2020, Math.min(2099, yr));
            const curDt = utils.parseISODate(uiState.dailyDate) || new Date();
            const maxD = new Date(safeY, mo, 0).getDate();
            const safeD = Math.max(1, Math.min(maxD, curDt.getDate()));
            const mStr = mo < 10 ? '0' + mo : String(mo);
            const dStr = safeD < 10 ? '0' + safeD : String(safeD);
            uiState.dailyDate = safeY + '-' + mStr + '-' + dStr;
            uiState.salonCashCollectMode = false;
            uiState.salonCashCollectSelectedDates = [];
            uiState.empTipPayModeEmpId = '';
            uiState.empTipPaySelectedDates = [];
            uiState.dailySalonMonthPickerOpen = false;
            uiState.dailyEmpMonthPickerEmpId = '';
            renderDaily();
          }
          return;
        }
        if (action === 'toggle-cash-collect-mode') {
          handleToggleCashCollectMode();
          return;
        }
        if (action === 'open-cash-collection-history') {
          const monthKey = actEl.getAttribute('data-month') || (uiState.dailyDate || utils.todayISO()).slice(0, 7);
          openCashCollectionHistoryModal(monthKey);
          return;
        }
        if (action === 'confirm-cash-collect') {
          handleConfirmCashCollection();
          return;
        }
        if (action === 'cancel-cash-collect') {
          handleCancelCashCollection();
          return;
        }
        if (action === 'toggle-tip-pay-mode') {
          handleToggleTipPayMode(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'open-tip-payment-history') {
          const empId = actEl.getAttribute('data-emp-id') || '';
          const monthKey = actEl.getAttribute('data-month') || (uiState.dailyDate || utils.todayISO()).slice(0, 7);
          if (empId) openTipPaymentHistoryModal(empId, monthKey);
          return;
        }
        if (action === 'confirm-tip-pay') {
          handleConfirmTipPay(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'cancel-tip-pay') {
          handleCancelTipPay();
          return;
        }
        if (action === 'open-emp-advance-history') {
          openEmpAdvanceHistoryModal(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'open-emp-tip-detail') {
          openEmpTipDetailModal(actEl.getAttribute('data-emp-id'));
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
          uiState.salonMonthPickerYear = uiState.salonYear;
          uiState.salonMonthPickerOpen = false;
          renderSalon();
          return;
        }
        if (action === 'toggle-salon-month-picker') {
          uiState.salonMonthPickerOpen = !uiState.salonMonthPickerOpen;
          if (uiState.salonMonthPickerOpen) {
            uiState.salonMonthPickerYear = uiState.salonYear || new Date().getFullYear();
          }
          renderSalon();
          return;
        }
        if (action === 'salon-picker-prev-year') {
          const curY = Number(uiState.salonMonthPickerYear) || uiState.salonYear || new Date().getFullYear();
          uiState.salonMonthPickerYear = Math.max(2020, curY - 1);
          renderSalon();
          return;
        }
        if (action === 'salon-picker-next-year') {
          const curY = Number(uiState.salonMonthPickerYear) || uiState.salonYear || new Date().getFullYear();
          uiState.salonMonthPickerYear = Math.min(2099, curY + 1);
          renderSalon();
          return;
        }
        if (action === 'select-salon-month') {
          const yr = parseInt(actEl.getAttribute('data-year'), 10);
          const mo = parseInt(actEl.getAttribute('data-month'), 10);
          if (Number.isFinite(yr) && Number.isFinite(mo) && mo >= 1 && mo <= 12) {
            uiState.salonYear = yr;
            uiState.salonMonth = mo;
            uiState.salonMonthPickerYear = yr;
            uiState.salonMonthPickerOpen = false;
            renderSalon();
          }
          return;
        }
        if (action === 'toggle-salon-monthly-history') {
          uiState.salonMonthlyHistoryExpanded = !uiState.salonMonthlyHistoryExpanded;
          renderSalon();
          return;
        }
        if (action === 'salon-monthly-chart-prev') {
          shiftSalonMonthlyChartWindow(-1);
          return;
        }
        if (action === 'salon-monthly-chart-next') {
          shiftSalonMonthlyChartWindow(1);
          return;
        }
        if (action === 'close-salon-monthly-detail') {
          uiState.salonMonthlyDetailKey = '';
          refreshSalonMonthlyChartSection();
          return;
        }
        if (action === 'salon-jump-month') {
          const y = parseInt(actEl.getAttribute('data-year') || '0', 10);
          const m = parseInt(actEl.getAttribute('data-month') || '0', 10);
          if (y >= 2020 && y <= 2099 && m >= 1 && m <= 12) {
            uiState.salonYear = y;
            uiState.salonMonth = m;
            uiState.salonMonthlyDetailKey = y + '-' + (m < 10 ? '0' + m : String(m));
            renderSalon();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
        if (action === 'edit-salon-expenses') {
          uiState.salonExpenseEditMode = true;
          renderSalon();
          return;
        }
        if (action === 'save-salon-expenses') {
          storage.saveStateRaw(state);
          uiState.salonExpenseEditMode = false;
          renderSalon();
          utils.showToast('Đã lưu chi phí vận hành salon!', 'success');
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
        if (action === 'delete-salon-cash-collection') {
          deleteCashCollectionRecord(
            actEl.getAttribute('data-month-key'),
            actEl.getAttribute('data-cc-id'),
            false
          );
          return;
        }
        if (action === 'select-salon-calendar-day') {
          if (Date.now() - calLastSwipeTs < 350) return;
          if (Date.now() - lastLongPressTs < 500) return;
          const clickedDate = actEl.getAttribute('data-date');
          if (uiState.salonCashCollectMode) {
            handleToggleCashCollectDate(clickedDate);
          } else {
            uiState.dailyDate = clickedDate;
            renderDaily();
          }
          return;
        }
        if (action === 'select-emp-calendar-day') {
          if (Date.now() - calLastSwipeTs < 350) return;
          if (Date.now() - lastLongPressTs < 500) return;
          const clickedDate = actEl.getAttribute('data-date');
          const empId = actEl.getAttribute('data-emp-id');
          if (empId && uiState.empTipPayModeEmpId === empId) {
            handleToggleTipPayDate(empId, clickedDate);
            return;
          }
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
        if (action === 'copy-author-email') {
          const ok = await utils.copyText('viengthieugia@gmail.com');
          utils.showToast(
            ok ? 'Đã sao chép email: viengthieugia@gmail.com' : 'Không thể sao chép tự động.',
            ok ? 'success' : 'error'
          );
          return;
        }
        if (action === 'quick-backup-json') {
          if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.isTrial) {
            utils.showToast('Chức năng sao lưu JSON bị khóa trong thời gian dùng thử 3 phút.', 'warning');
            return;
          }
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
        if (action === 'open-manual-daily-entry') {
          openManualDailyEntryModal();
          return;
        }
        if (action === 'open-manual-daily-entry-selected') {
          const btnDate = actEl.getAttribute('data-date') || uiState.dailyDate;
          const safeDate = btnDate && utils.parseISODate(btnDate) ? btnDate : utils.todayISO();
          openManualDailyEntryModal(safeDate);
          return;
        }
        if (action === 'save-daily-rev') {
          await handleSaveDailyRevenue(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'collapse-emp-card') {
          const empId = actEl.getAttribute('data-emp-id');
          if (empId) {
            uiState.collapsedCards = uiState.collapsedCards || {};
            uiState.collapsedCards[empId] = true;
            renderDaily();
          }
          return;
        }
        if (action === 'reset-daily-emp') {
          await handleResetDailyEmployee(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'toggle-offday') {
          await handleToggleOffDay(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'open-emp-note-modal') {
          await openEmpDailyNoteModal(
            actEl.getAttribute('data-emp-id'),
            actEl.getAttribute('data-date') || uiState.dailyDate
          );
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
        if (action === 'edit-emp-bonus') {
          await handleEditEmployeeBonusModal(
            actEl.getAttribute('data-emp-id'),
            actEl.getAttribute('data-start'),
            actEl.getAttribute('data-end')
          );
          return;
        }
        if (action === 'edit-emp-zus') {
          await handleEditEmployeeZusModal(
            actEl.getAttribute('data-emp-id'),
            actEl.getAttribute('data-start'),
            actEl.getAttribute('data-end')
          );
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
        if (action === 'restore-resigned-emp') {
          await handleRestoreResignedEmployee(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'permanent-delete-emp') {
          await handlePermanentDeleteEmployee(actEl.getAttribute('data-emp-id'));
          return;
        }
        if (action === 'move-emp-up') {
          handleMoveEmployeeRow(actEl.getAttribute('data-emp-id'), -1);
          return;
        }
        if (action === 'move-emp-down') {
          handleMoveEmployeeRow(actEl.getAttribute('data-emp-id'), 1);
          return;
        }
        if (action === 'toggle-audit-log') {
          uiState.auditLogExpanded = !uiState.auditLogExpanded;
          renderSettings();
          return;
        }
        if (action === 'toggle-payslip-expand') {
          const key = actEl.getAttribute('data-key');
          if (key) {
            uiState.expandedPayslips = uiState.expandedPayslips || {};
            uiState.expandedPayslips[key] = !uiState.expandedPayslips[key];
            renderPayslips();
            applyInspectLockToDom();
          }
          return;
        }
        if (action === 'view-archive-payslip') {
          const snapId = actEl.getAttribute('data-snapshot-id');
          if (snapId) {
            uiState.payslipSnapshotId = snapId;
            uiState.payslipCustomPeriod = null;
            uiState.expandedPayslips = uiState.expandedPayslips || {};
            uiState.expandedPayslips[snapId] = true;
            renderPayslips();
            applyInspectLockToDom();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
        if (action === 'delete-archive-payslip') {
          await handleDeleteArchivePayslip(actEl.getAttribute('data-snapshot-id'));
          return;
        }
        if (action === 'view-snapshot-payslip') {
          uiState.payslipSnapshotId = actEl.getAttribute('data-snapshot-id');
          uiState.payslipCustomPeriod = null;
          switchTab('payslips');
          return;
        }
        if (action === 'save-payslip-note') {
          const key = actEl.getAttribute('data-key');
          const summaries = getPayslipSummariesToDisplay();
          const target = summaries.find(function (s) {
            return (s.snapshotId || s.employeeId) === key;
          });
          if (!target) return;
          const cardEl = actEl.closest('.payslip-sheet');
          const inputEl = cardEl ? cardEl.querySelector('[data-payslip-note-input]') : null;
          const trimmed = inputEl ? String(inputEl.value || '').trim() : '';
          const noteKey = getPayslipNoteKey(target.employeeId, target.startDate, target.endDate);
          const prevNote = getPayslipNote(target);

          storage.commitMutation(state, {
            action: 'EDIT',
            entityType: 'payslipNote',
            entityId: noteKey,
            employeeId: target.employeeId,
            employeeName: target.employeeName,
            date: target.startDate + ' -> ' + target.endDate,
            oldValue: { payslipNote: prevNote },
            newValue: { payslipNote: trimmed },
            reason: 'Cập nhật ghi chú phiếu lương',
            description: 'Lưu ghi chú phiếu lương ' + target.employeeName,
            mutate: function (st) {
              st.settings = st.settings || {};
              st.settings.payslipNotes = Object.assign({}, st.settings.payslipNotes || {});
              if (trimmed) {
                st.settings.payslipNotes[noteKey] = trimmed;
              } else {
                delete st.settings.payslipNotes[noteKey];
              }
              if (Array.isArray(st.closedPeriods)) {
                st.closedPeriods.forEach(function (cp) {
                  if (
                    cp &&
                    cp.employeeId === target.employeeId &&
                    cp.startDate === target.startDate &&
                    cp.endDate === target.endDate
                  ) {
                    if (trimmed) cp.payslipNote = trimmed;
                    else delete cp.payslipNote;
                  }
                });
              }
            }
          });
          utils.showToast(
            trimmed
              ? 'Đã lưu ghi chú phiếu lương cho ' + target.employeeName
              : 'Đã xóa ghi chú phiếu lương của ' + target.employeeName,
            'success'
          );
          renderAll();
          return;
        }
        if (
          action === 'payslip-save-snapshot' ||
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
          const exportTarget = Object.assign({}, target, {
            payslipNote: getPayslipNote(target)
          });
          if (action === 'payslip-save-snapshot') {
            await handleSavePayslipSnapshot(exportTarget);
          } else if (action === 'payslip-pdf') {
            exporter.printPayslips(buildPayslipCardHTML(exportTarget, false));
          } else if (action === 'payslip-png') {
            exporter.exportPayslipPNG(exportTarget, getAppName());
          } else if (action === 'payslip-csv') {
            exporter.exportPayslipCSV([exportTarget], 'phieu-luong-' + exportTarget.employeeId);
            utils.showToast('Đã xuất file CSV cho ' + exportTarget.employeeName, 'success');
          } else if (action === 'payslip-zalo') {
            const text = exporter.formatPayslipShareText(exportTarget, getAppName());
            const ok = await utils.copyText(text);
            utils.showToast(
              ok ? 'Đã sao chép phiếu lương & mở Zalo cho ' + exportTarget.employeeName : 'Không thể sao chép tự động.',
              ok ? 'success' : 'error'
            );
            window.open('https://zalo.me', '_blank', 'noopener');
          } else if (action === 'payslip-messenger') {
            const text = exporter.formatPayslipShareText(exportTarget, getAppName());
            const ok = await utils.copyText(text);
            utils.showToast(
              ok ? 'Đã sao chép phiếu lương & mở Messenger cho ' + exportTarget.employeeName : 'Không thể sao chép tự động.',
              ok ? 'success' : 'error'
            );
            window.open('https://www.messenger.com', '_blank', 'noopener');
          }
          return;
        }
      }

      const mode1Btn = e.target.closest('[data-review-mode1-opt]');
      if (mode1Btn) {
        handleSelectReviewMode1Option(mode1Btn.getAttribute('data-review-mode1-opt'));
        return;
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
        const sums = getPayslipSummariesToDisplay().map(function (s) {
          return Object.assign({}, s, { payslipNote: getPayslipNote(s) });
        });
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
      } else if (id === 'btn-paste-settings-api-key') {
        await pasteApiKeyToInput(
          document.getElementById('settings-api-key'),
          document.getElementById('settings-api-status')
        );
      } else if (id === 'btn-save-ai-settings') {
        const keyInp = document.getElementById('settings-api-key');
        const modelSel = document.getElementById('settings-ai-model');
        const key = keyInp ? keyInp.value.trim() : '';
        const model = modelSel ? modelSel.value : 'gemini-2.5-flash';
        const stEl = document.getElementById('settings-api-status');
        if (!key) {
          utils.showToast('Vui lòng nhập Gemini API Key.', 'warning');
          return;
        }
        await saveUserGeminiKey(key, model);
        uiState.geminiKeyError = false;
        uiState.geminiKeyEditing = false;
        if (stEl) {
          stEl.textContent = '💾 Đã lưu Gemini API Key.';
          stEl.className = 'small text-success fw-bold api-key-status';
        }
        utils.showToast('Đã lưu Gemini API Key.', 'success');
        renderSystemChrome();
        if (uiState.activeTab === 'settings') renderSettings();
      } else if (id === 'btn-test-save-ai-settings') {
        const key = document.getElementById('settings-api-key').value.trim();
        const model = document.getElementById('settings-ai-model').value;
        const stEl = document.getElementById('settings-api-status');
        await testAndSaveGeminiApiKey({
          key: key,
          model: model,
          statusEl: stEl
        });
      } else if (id === 'btn-reset-all-data') {
        try {
          const isTrialUser = Boolean(App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.isTrial);
          openModal({
            title: '⚠️ Bước 1/2 — Cảnh báo Đặt lại dữ liệu gốc',
            bodyHTML:
              '<p class="small" style="margin:0 0 10px">Thao tác này sẽ <strong>xóa sạch toàn bộ</strong>: doanh thu hàng ngày, tiền tip, thưởng/phạt, tạm ứng, kỳ lương đã chốt, cài đặt salon và khôi phục về 3 nhân viên mặc định.</p>' +
              '<div class="banner banner-info mb-0">' +
              '  <span>💡 Khuyến nghị: Hãy tải bản sao lưu JSON trước khi xóa.</span>' +
              (!isTrialUser
                ? '  <button type="button" class="btn btn-xs btn-primary" id="btn-reset-shortcut-backup">⬇️ Sao lưu JSON ngay</button>'
                : '') +
              '</div>',
            onMount: function (bodyEl) {
              const bkBtn = bodyEl.querySelector('#btn-reset-shortcut-backup');
              if (bkBtn) {
                bkBtn.addEventListener('click', function () {
                  exporter.exportBackupJSON(state);
                  renderSystemChrome();
                });
              }
            },
            buttons: [
              { label: 'Hủy', className: 'btn-outline' },
              {
                label: 'Tiếp tục đặt lại →',
                className: 'btn-danger',
                onClick: function (close) {
                  close();
                  openModal({
                    title: '🔐 Bước 2/2 — Xác nhận lần cuối',
                    bodyHTML:
                      '<p class="small text-danger fw-600" style="margin:0 0 10px">Dữ liệu sau khi đặt lại sẽ không thể khôi phục nếu chưa sao lưu JSON.</p>' +
                      '<div class="form-group mb-2">' +
                      '  <label class="form-label" for="reset-step2-keyword">Nhập chính xác từ khóa <code>DAT LAI</code> *</label>' +
                      '  <input id="reset-step2-keyword" class="input" type="text" placeholder="DAT LAI" autocomplete="off" />' +
                      '</div>' +
                      '<label class="auth-remember-row" style="margin-bottom:0">' +
                      '  <input id="reset-step2-check" type="checkbox" />' +
                      '  <span class="small">Tôi hiểu toàn bộ dữ liệu salon hiện tại sẽ bị xóa sạch.</span>' +
                      '</label>' +
                      '<div id="reset-step2-err" class="small text-danger hidden" style="margin-top:6px">Vui lòng nhập đúng "DAT LAI" và tick xác nhận.</div>',
                    onMount: function (bodyEl2) {
                      const kwInp = bodyEl2.querySelector('#reset-step2-keyword');
                      if (kwInp) setTimeout(function () { kwInp.focus(); }, 40);
                    },
                    buttons: [
                      { label: 'Hủy', className: 'btn-outline' },
                      {
                        label: '🗑️ Xác nhận xóa & Đặt lại',
                        className: 'btn-danger',
                        onClick: async function (close2, bodyEl2) {
                          const kw = String((bodyEl2.querySelector('#reset-step2-keyword') && bodyEl2.querySelector('#reset-step2-keyword').value) || '').trim().toUpperCase();
                          const chk = Boolean(bodyEl2.querySelector('#reset-step2-check') && bodyEl2.querySelector('#reset-step2-check').checked);
                          const errEl = bodyEl2.querySelector('#reset-step2-err');
                          if (kw !== 'DAT LAI' || !chk) {
                            if (errEl) errEl.classList.remove('hidden');
                            return;
                          }
                          close2();
                          state = storage.createDefaultState();
                          state.settings = state.settings || {};
                          state.settings.appName = 'Salon của tôi';
                          if ('name' in state.settings) delete state.settings.name;
                          storage.saveStateRaw(state);
                          storage.clearUndoStack();
                          if (App.supabaseSync && typeof App.supabaseSync.resetCurrentSalonData === 'function') {
                            await App.supabaseSync.resetCurrentSalonData(state);
                          }
                          uiState.payrollViewPeriod = {};
                          uiState.payslipCustomPeriod = null;
                          utils.showToast('Đã đặt lại dữ liệu mặc định sạch.', 'info');
                          renderSystemChrome();
                          renderAll();
                        }
                      }
                    ]
                  });
                }
              }
            ]
          });
        } catch (e) {
          utils.showToast('Không thể mở hộp thoại đặt lại dữ liệu.', 'error');
        }
      }
    });

    document.addEventListener('click', function (e) {
      if (uiState.adminActiveModal === 'owners' && uiState.openActiveOwnerMenuId) {
        const t = e.target;
        if (t && t.closest && !t.closest('.admin-owner-options-btn') && !t.closest('.admin-owner-menu-drawer')) {
          uiState.openActiveOwnerMenuId = '';
          openAdminOwnersModal();
        }
      }
    });

    document.addEventListener('click', function (e) {
      if (e.target.closest && (e.target.closest('.brand-logo') || e.target.closest('#header-app-name'))) {
        if (isAdminDashboardActive()) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (App.supabaseSync && App.supabaseSync.authState && App.supabaseSync.authState.mode === 'staff') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          switchTab('overview');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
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
      } else if (t.id === 'emp-portal-select-emp') {
        uiState.employeePortalEmpId = t.value;
        renderEmployeePortal();
      } else if (t.id === 'daily-json-file-input') {
        const f = t.files && t.files[0];
        if (!f) return;
        const ta = document.getElementById('daily-paste-json-textarea');
        const errEl = document.getElementById('daily-paste-json-error');
        const reader = new FileReader();
        reader.onload = function () {
          if (ta) ta.value = String(reader.result || '');
          if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
          }
        };
        reader.onerror = function () {
          if (errEl) {
            errEl.textContent = 'Không đọc được tệp .json đã chọn.';
            errEl.classList.remove('hidden');
          }
        };
        reader.readAsText(f);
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
      } else if (t.id === 'payslip-period-select') {
        const empId = t.getAttribute('data-emp-id');
        const emp = getEmployee(empId);
        const parts = (t.value || '').split('|');
        if (emp && parts.length === 2 && parts[0] && parts[1]) {
          if (parts[0] === emp.periodStart && parts[1] === emp.periodEnd) {
            uiState.payslipCustomPeriod = null;
          } else {
            uiState.payslipCustomPeriod = { employeeId: emp.id, startDate: parts[0], endDate: parts[1] };
          }
          renderPayslips();
        }
      } else if (t.id === 'payslip-month-picker') {
        const empId = t.getAttribute('data-emp-id');
        const emp = getEmployee(empId);
        const ym = t.value;
        if (emp && /^\d{4}-\d{2}$/.test(ym)) {
          const parts = ym.split('-');
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10);
          const anchor = Math.max(1, Math.min(28, parseInt(emp.cycleDay || 1, 10)));
          let sDate;
          let eDate;
          if (anchor === 1) {
            const lastDay = new Date(y, m, 0).getDate();
            sDate = ym + '-01';
            eDate = ym + '-' + (lastDay < 10 ? '0' + lastDay : String(lastDay));
          } else {
            const anchorStr = anchor < 10 ? '0' + anchor : String(anchor);
            sDate = ym + '-' + anchorStr;
            const nextStart = new Date(y, m, anchor);
            nextStart.setDate(nextStart.getDate() - 1);
            eDate = utils.toISODate(nextStart);
          }
          if (sDate === emp.periodStart && eDate === emp.periodEnd) {
            uiState.payslipCustomPeriod = null;
          } else {
            uiState.payslipCustomPeriod = { employeeId: emp.id, startDate: sDate, endDate: eDate };
          }
          renderPayslips();
        }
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
      } else if (t.matches && t.matches('[data-emp-setting-row] [data-field="periodStart"]')) {
        if (utils.parseISODate(t.value)) {
          const row = t.closest('[data-emp-setting-row]');
          const endInput = row && row.querySelector('[data-field="periodEnd"]');
          if (endInput) {
            endInput.value = utils.addMonthsISO(t.value, 1);
          }
        }
      } else if (t.id === 'settings-rounding-mode') {
        state.settings = state.settings || {};
        state.settings.roundingMode = t.value;
        storage.saveStateRaw(state);
        utils.showToast('Đã đổi quy tắc làm tròn: ' + calc.roundingModeLabel(t.value), 'success');
      } else if (t.id === 'settings-review-enabled') {
        handleToggleReviewFeature(Boolean(t.checked));
      } else if (t.id === 'settings-review-mode1-enabled') {
        handleToggleReviewMode1(Boolean(t.checked));
      } else if (t.id === 'settings-review-mode2-enabled') {
        handleToggleReviewMode2(Boolean(t.checked));
      } else if (t.id === 'settings-review-mode2-min' || t.id === 'settings-review-mode2-max') {
        handleChangeReviewMode2Range();
      } else if (t.hasAttribute && t.hasAttribute('data-star-rule-type')) {
        const starKey = t.getAttribute('data-star-rule-type');
        const mode = t.value;
        const row = t.closest('[data-star-rule-row]');
        const amtInp = document.querySelector('[data-star-rule-amount="' + starKey + '"]');
        if (row) {
          row.classList.toggle('is-penalty', mode === 'penalty');
          row.classList.toggle('is-bonus', mode === 'bonus');
          row.classList.toggle('is-none', mode === 'none');
        }
        if (amtInp) {
          amtInp.disabled = mode === 'none';
          if (mode === 'none') amtInp.value = '';
        }
      }
    });

    document.addEventListener('input', function (e) {
      const t = e.target;
      if (t.hasAttribute('data-salon-exp-name')) {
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
      } else if (t.id === 'emp-access-email-input') {
        const delBtn = document.getElementById('btn-delete-emp-access');
        if (delBtn) {
          delBtn.classList.toggle('hidden', !String(t.value || '').trim());
        }
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      if (uiState.activeTab !== 'overview' && uiState.activeTab !== 'salon' && uiState.activeTab !== 'employees' && uiState.activeTab !== 'payroll') return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (uiState.activeTab === 'salon') {
          drawSalonMonthlyChart();
          return;
        }
        if (uiState.activeTab === 'employees') {
          drawOverviewEmployeeCharts();
          return;
        }
        if (uiState.activeTab === 'payroll') {
          const c = document.getElementById('chart-payroll-emp-rev');
          const tt = document.getElementById('tooltip-payroll-emp-rev');
          if (c) {
            try {
              const emps = getActiveEmployees();
              const sums = emps.map(function (emp) { return calc.getActivePeriodSummary(emp, state); });
              if (sums.length > 0) {
                charts.renderEmployeeRevenueChart(c, tt, sums, {
                  emptyText: 'Chưa có doanh thu trong kỳ hiện tại'
                });
              }
            } catch (err) { /* ignore */ }
          }
          return;
        }
        drawOverviewMonthlyChart();
      }, 140);
    });
  }

  /* =========================================================
     SUPABASE AUTH GATE & INIT
     ========================================================= */
  const OWNER_CREDS_STORAGE_KEY = 'soluong_saved_owner_creds_v1';
  const STAFF_CREDS_STORAGE_KEY = 'soluong_saved_staff_creds_v1';

  function encodeSavedCredSecret(raw) {
    try {
      return btoa(unescape(encodeURIComponent('sl:' + String(raw || ''))));
    } catch (e) {
      return '';
    }
  }

  function decodeSavedCredSecret(encoded) {
    try {
      const dec = decodeURIComponent(escape(atob(String(encoded || ''))));
      return dec.indexOf('sl:') === 0 ? dec.slice(3) : '';
    } catch (e) {
      return '';
    }
  }

  function loadSavedLoginCreds(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.email) return null;
      return {
        email: String(parsed.email || ''),
        secret: decodeSavedCredSecret(parsed.secret || ''),
        remember: parsed.remember !== false
      };
    } catch (e) {
      return null;
    }
  }

  function saveLoginCreds(storageKey, email, secret, remember) {
    try {
      if (!remember) {
        localStorage.removeItem(storageKey);
        return;
      }
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          email: String(email || '').trim(),
          secret: encodeSavedCredSecret(secret),
          remember: true
        })
      );
    } catch (e) { /* ignore */ }
  }

  function renderAuthGateScreen(authState) {
    const gateEl = document.getElementById('auth-gate-screen');
    if (!gateEl) return;
    const mode = authState ? authState.mode : 'offline';

    if (mode !== 'anonymous' && mode !== 'pending' && mode !== 'locked' && mode !== 'offline') {
      document.body.classList.remove('is-auth-gated');
      gateEl.classList.add('hidden');
      gateEl.innerHTML = '';
      return;
    }

    document.body.classList.add('is-auth-gated');
    gateEl.classList.remove('hidden');

    if (mode === 'offline') {
      // Auth library unavailable / not verified yet: the app (and any cached payroll data) stays locked.
      gateEl.innerHTML =
        '<div class="auth-gate-card">' +
        '  <div class="auth-gate-brand">' +
        '    <div class="brand-logo" aria-hidden="true">$</div>' +
        '    <h2>Không thể xác thực tài khoản</h2>' +
        '    <p class="small text-muted">Không tải được thành phần đăng nhập hoặc chưa xác thực được quyền truy cập. Dữ liệu lương chỉ hiển thị sau khi xác thực. Hãy kiểm tra kết nối mạng rồi tải lại.</p>' +
        '  </div>' +
        '  <div class="btn-group mt-3" style="justify-content:center">' +
        '    <button type="button" class="btn btn-primary btn-sm" onclick="window.location.reload()">🔄 Tải lại</button>' +
        '  </div>' +
        '</div>';
      return;
    }

    if (mode === 'locked') {
      const email =
        (authState.profile && authState.profile.email) ||
        (authState.session && authState.session.user && authState.session.user.email) ||
        '';
      gateEl.innerHTML =
        '<div class="auth-gate-card">' +
        '  <div class="auth-gate-brand">' +
        '    <div class="brand-logo" aria-hidden="true">$</div>' +
        '    <h2>Tài khoản bị tạm khóa</h2>' +
        '    <p class="small text-muted">Tài khoản của bạn đang bị tạm khóa.</p>' +
        '  </div>' +
        '  <div class="auth-pending-box">' +
        '    <div class="small text-muted">Email:</div>' +
        '    <div class="fw-bold">' + utils.escapeHTML(email || '—') + '</div>' +
        '  </div>' +
        '  <div class="btn-group mt-3" style="justify-content:center">' +
        '    <button type="button" class="btn btn-primary btn-sm" data-action="supabase-check-approval">🔄 Kiểm tra lại trạng thái</button>' +
        '    <button type="button" class="btn btn-outline btn-sm" data-action="supabase-logout">🚪 Đăng xuất</button>' +
        '  </div>' +
        '</div>';
      return;
    }

    if (mode === 'pending') {
      const email =
        (authState.profile && authState.profile.email) ||
        (authState.session && authState.session.user && authState.session.user.email) ||
        '';
      gateEl.innerHTML =
        '<div class="auth-gate-card">' +
        '  <div class="auth-gate-brand">' +
        '    <div class="brand-logo" aria-hidden="true">$</div>' +
        '    <h2>Hết hạn dùng thử / Chờ kích hoạt</h2>' +
        '    <p class="small text-muted">Bạn đã hết hạn dùng thử, vui lòng liên hệ admin để kích hoạt.</p>' +
        '  </div>' +
        '  <div class="auth-pending-box">' +
        '    <div class="small text-muted">Email vừa đăng nhập:</div>' +
        '    <div class="fw-bold">' + utils.escapeHTML(email || '—') + '</div>' +
        '  </div>' +
        (authState.errorMessage
          ? '<p class="small text-danger mt-2 mb-0">' + utils.escapeHTML(authState.errorMessage) + '</p>'
          : '') +
        '  <div class="btn-group mt-3" style="justify-content:center">' +
        '    <button type="button" class="btn btn-primary btn-sm" data-action="supabase-check-approval">🔄 Kiểm tra lại trạng thái</button>' +
        '    <button type="button" class="btn btn-outline btn-sm" data-action="supabase-logout">🚪 Đăng xuất</button>' +
        '  </div>' +
        '</div>';
      return;
    }

    const forcedMsg = authState && authState.forcedLogoutMessage ? authState.forcedLogoutMessage : '';
    const savedOwner = loadSavedLoginCreds(OWNER_CREDS_STORAGE_KEY);
    const savedStaff = loadSavedLoginCreds(STAFF_CREDS_STORAGE_KEY);
    const ownerDetailsOpen = savedOwner && savedOwner.email ? ' open' : '';
    gateEl.innerHTML =
      '<div class="auth-gate-card">' +
      '  <div class="auth-gate-brand">' +
      '    <div class="brand-logo" aria-hidden="true">$</div>' +
      '    <h2>Sổ Lương</h2>' +
      '    <p class="small text-muted">Đăng nhập để quản lý tiệm hoặc xem bảng lương cá nhân</p>' +
      '  </div>' +
      (forcedMsg
        ? '<div class="banner banner-danger mb-3"><span>⚠️ ' + utils.escapeHTML(forcedMsg) + '</span></div>'
        : '') +
      '  <div class="auth-section-box mb-3">' +
      '    <h3 class="auth-section-title">👑 Chủ Salon</h3>' +
      '    <p class="small text-muted mb-2">Đăng nhập bằng Google (Gmail).</p>' +
      '    <button type="button" class="btn btn-primary" style="width:100%" data-action="supabase-login-google">Đăng nhập bằng Google (Gmail)</button>' +
      '  </div>' +
      '  <form id="auth-staff-form" class="auth-section-box" novalidate>' +
      '    <h3 class="auth-section-title">👤 Nhân viên xem lương</h3>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="auth-staff-email">Email nhân viên</label>' +
      '      <input id="auth-staff-email" type="email" class="input" value="' + utils.escapeHTML(savedStaff ? savedStaff.email : '') + '" placeholder="nhanvien@example.com" autocomplete="email" />' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="auth-staff-code">Mã kích hoạt (6 chữ số)</label>' +
      '      <div class="auth-pw-wrap">' +
      '        <input id="auth-staff-code" type="password" inputmode="numeric" maxlength="6" class="input" value="' + utils.escapeHTML(savedStaff ? savedStaff.secret : '') + '" placeholder="••••••" autocomplete="one-time-code" />' +
      '        <button type="button" class="auth-pw-toggle" data-action="toggle-pw-visibility" data-target="auth-staff-code" aria-label="Hiện hoặc ẩn mã kích hoạt">Hiện</button>' +
      '      </div>' +
      '    </div>' +
      '    <label class="auth-remember-row">' +
      '      <input id="auth-staff-remember" type="checkbox"' + (!savedStaff || savedStaff.remember ? ' checked' : '') + ' />' +
      '      <span>Lưu thông tin đăng nhập cho lần sau</span>' +
      '    </label>' +
      '    <p id="auth-staff-error" class="small text-danger hidden mb-2"></p>' +
      '    <button type="submit" class="btn btn-outline" style="width:100%" data-action="supabase-login-staff">Xem bảng lương</button>' +
      '  </form>' +
      '</div>';
  }

  let lastHandledAuthMode = '';

  function handleSupabaseAuthChanged(authState) {
    const nextMode = authState ? authState.mode : 'offline';
    const isFreshLogin = lastAuthTransition(lastHandledAuthMode, nextMode);
    lastHandledAuthMode = nextMode;

    if (!authState || nextMode === 'anonymous' || nextMode === 'pending' || nextMode === 'locked' || nextMode === 'offline') {
      uiState.employeePortalMode = false;
      uiState.employeePortalEmpId = '';
      uiState.geminiKeyError = false;
      uiState.geminiKeyEditing = false;
      stopTrialCountdownTimer();
    }
    renderAuthGateScreen(authState);
    if (!authState) return;
    if (nextMode === 'staff') {
      uiState.employeePortalMode = true;
      uiState.employeePortalEmpId = (authState.staffAccess && authState.staffAccess.employee_id) || '';
      renderAll();
      return;
    }
    if (nextMode === 'owner') {
      uiState.employeePortalMode = false;
      uiState.employeePortalEmpId = '';
      if (isFreshLogin) {
        if (authState.isAdmin || authState.isMultiSalonOwner) {
          if (authState.adminView !== 'dashboard' && App.supabaseSync && typeof App.supabaseSync.exitAdminSalon === 'function') {
            App.supabaseSync.exitAdminSalon();
            return;
          }
        } else {
          uiState.activeTab = 'overview';
          saveActiveTab('overview');
        }
      }
      if (authState.isAdmin && authState.adminView === 'dashboard' && App.supabaseSync) {
        App.supabaseSync.loadAdminProfiles().then(function () {
          if (isAdminDashboardActive()) renderAdminDashboard();
        });
      }
      renderAll();
      return;
    }
    if (nextMode === 'offline') {
      return; // stay locked behind the gate; never render the owner UI
    }
  }

  function lastAuthTransition(prevMode, nextMode) {
    return (
      (prevMode === 'anonymous' || prevMode === 'pending' || prevMode === 'locked' || prevMode === 'offline') &&
      nextMode === 'owner'
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindGlobalEvents();
    document.addEventListener('submit', function (e) {
      const form = e.target;
      if (!form || !form.id) return;
      if (form.id === 'auth-owner-form') {
        e.preventDefault();
        const confirmInp = document.getElementById('auth-owner-password-confirm');
        const isSignupMode = Boolean(confirmInp && !confirmInp.disabled);
        const btn = form.querySelector(
          isSignupMode
            ? '[data-action="supabase-signup-owner-pw"]'
            : '[data-action="supabase-login-owner-pw"]'
        );
        if (btn && !btn.disabled) btn.click();
        return;
      }
      if (form.id === 'auth-staff-form') {
        e.preventDefault();
        const btn = form.querySelector('[data-action="supabase-login-staff"]');
        if (btn && !btn.disabled) btn.click();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      const t = e.target;
      if (!t || !t.closest) return;
      const staffForm = t.closest('#auth-staff-form');
      if (staffForm && t.tagName === 'INPUT') {
        e.preventDefault();
        const btn = staffForm.querySelector('[data-action="supabase-login-staff"]');
        if (btn && !btn.disabled) btn.click();
      }
    });

    // Selective Read-Only guard when Super Admin is inspecting a salon before unlocking with PIN:
    // Allows free navigation (tabs, dropdowns, accordions, selecting employees, viewing reports/payslips),
    // while blocking all data/configuration mutations.
    (function installInspectReadOnlyGuard() {
      function isLockedInspect() {
        return Boolean(getSuperAdminInspectFlags().isLockedReadOnly);
      }
      function notifyReadOnly() {
        utils.showToast('Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để thao tác.', 'warning');
      }
      function isReadOnlyNavElement(target) {
        if (!target || !target.closest) return false;
        if (target.closest('#modal-root') && document.getElementById('inspect-pin-input')) return true;
        if (target.closest('#modal-close-x, .modal-close, [data-action="close-modal"]')) return true;
        if (target.closest('#btn-inspect-edit, #btn-inspect-exit-logo, #btn-inspect-exit-action, #btn-admin-home')) return true;
        if (target.closest('.nav-btn, [data-tab], [data-goto-tab], .quick-tab-btn, .cal-nav-btn, .ai-day-tab')) return true;
        if (target.closest('details, summary, .emp-settings-card-main, .emp-info-pill, .emp-info-past-row, .emp-cfg-accordion-btn, .salon-month-picker-btn, .emp-portal-month-picker-btn')) return true;
        if (target.closest('#past-period-select, #past-period-start, #past-period-end, #btn-past-apply-range, #btn-past-step-next, #btn-past-step-prev, #btn-print-all-payslips, [data-action="open-salon-settings-modal"], [data-action="toggle-payslip-expand"], [data-action="payslip-pdf"], [data-action="payslip-png"], [data-action="view-archive-payslip"], [data-action="view-past-periods"], [data-action="view-snapshot-payslip"], [data-action="open-past-payslip"]')) return true;
        if (
          target.closest('select') &&
          !target.closest('#view-attendance') &&
          !target.closest('#settings-theme-select, #settings-icon-pack-select, #settings-review-mode2-min, #settings-review-mode2-max, #settings-rounding-mode, #settings-ai-model') &&
          !target.closest('[data-field]')
        ) {
          return true;
        }
        return false;
      }

      const READ_ONLY_SAFE_ACTIONS = {
        'attendance-toggle-hours-panel': true,
        'open-salon-settings-modal': true,
        'toggle-payslip-expand': true,
        'payslip-pdf': true,
        'payslip-png': true,
        'view-archive-payslip': true,
        'view-past-periods': true,
        'view-snapshot-payslip': true,
        'open-past-payslip': true,
        'set-overview-detail-metric': true,
        'reset-emp-view-period': true,
        'reset-all-view-periods': true,
        'reset-payslip-custom-period': true
      };

      const READ_ONLY_BLOCKED_ACTIONS = {
        'attendance-refresh-qr': true,
        'attendance-toggle-qr-pause': true,
        'attendance-refresh-logs': true,
        'attendance-save-hours': true,
        'attendance-add-date-override': true,
        'attendance-remove-date-override': true,
        'mark-paid': true,
        'rate-employee-day': true,
        'toggle-offday': true,
        'advance-next-period': true,
        'rotate-emp-access': true,
        'rotate-emp-cfg-access': true,
        'select-icon-pack': true,
        'toggle-emp-reorder-mode': true,
        'supabase-push-local': true,
        'toggle-cash-collect-mode': true,
        'toggle-tip-pay-mode': true,
        'open-manual-daily-entry': true,
        'open-manual-daily-entry-selected': true,
        'toggle-paste-json-box': true,
        'apply-paste-json': true,
        'clear-paste-json': true,
        'paste-clipboard-json': true,
        'open-emp-note-modal': true,
        'open-emp-cfg-note-modal': true,
        'save-payslip-note': true,
        'admin-add-salon-inline': true,
        'admin-rename-salon-inline': true,
        'admin-delete-salon': true,
        'admin-toggle-reorder': true
      };

      document.addEventListener('submit', function (e) {
        if (!isLockedInspect()) return;
        const t = e.target;
        if (t && t.closest && t.closest('#modal-root') && document.getElementById('inspect-pin-input')) return;
        e.preventDefault();
        e.stopPropagation();
        notifyReadOnly();
      }, true);

      function handleMutatingInputEvent(e) {
        if (!isLockedInspect()) return;
        const t = e.target;
        if (!t) return;
        if (t.closest && t.closest('#modal-root') && document.getElementById('inspect-pin-input')) return;
        if (isReadOnlyNavElement(t)) return;
        if (
          t.closest('#view-settings, #view-employees, #view-daily, #view-salon, #view-payroll, #view-attendance, #modal-root') &&
          (t.matches('input, textarea, select[data-field], #settings-theme-select, #settings-icon-pack-select, #settings-review-mode2-min, #settings-review-mode2-max, #settings-rounding-mode, #settings-ai-model, #restore-json-input') ||
            t.closest('#view-attendance select') ||
            t.closest('#daily-entry-form, #manual-entry-form, #salon-expense-form'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (!t.closest('#view-attendance')) notifyReadOnly();
        }
      }

      document.addEventListener('change', handleMutatingInputEvent, true);
      document.addEventListener('input', handleMutatingInputEvent, true);

      document.addEventListener('click', function (e) {
        if (!isLockedInspect()) return;
        const t = e.target;
        if (isReadOnlyNavElement(t)) return;
        const lbl = t && t.closest ? t.closest('label') : null;
        if (
          (lbl && lbl.querySelector('#ai-camera-input, #ai-file-input, #restore-json-input, #daily-json-file-input')) ||
          (t && t.closest && t.closest('#ai-camera-input, #ai-file-input, #restore-json-input, #daily-json-file-input, #daily-paste-json-textarea, #emp-cfg-email, #emp-access-email-input, #settings-api-key, #btn-paste-settings-api-key, #btn-edit-app-name, #btn-reset-all-data, #btn-save-review-bonus, #btn-save-ai-settings, #btn-test-save-ai-settings, #btn-add-employee, #btn-delete-employee-modal, #btn-delete-emp-access, #btn-delete-emp-cfg-access, #btn-quick-save-day, #btn-save-manual-entry, .btn-salon-open, .btn-salon-closed, .btn-cash-collect, .btn-tip-pay, .rating-star-btn, .cash-history-del-btn, .icon-pack-del-btn, .emp-cfg-zus-edit-btn, .emp-cfg-note-btn, .payroll-edit-cell-btn, #settings-review-enabled, #settings-review-mode1-enabled, #settings-review-mode2-enabled'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          notifyReadOnly();
          return;
        }
        const actEl = t && t.closest ? t.closest('[data-action]') : null;
        if (actEl) {
          const act = actEl.getAttribute('data-action') || '';
          if (READ_ONLY_SAFE_ACTIONS[act]) return;
          if (
            READ_ONLY_BLOCKED_ACTIONS[act] ||
            /(save|add|create|delete|remove|lock|unlock|pay|forgive|collect|undo|reset|restore|rename|move|swap|open-salon|close-salon|provision|edit|set-|apply-|clear-|snooze|backup)/i.test(act)
          ) {
            e.preventDefault();
            e.stopPropagation();
            if (!actEl.closest('#view-attendance')) notifyReadOnly();
          }
        }
      }, true);
    })();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        if (App.supabaseSync && typeof App.supabaseSync.checkOwnerLockStatus === 'function') {
          App.supabaseSync.checkOwnerLockStatus();
        }
        updateTrialCountdownBadge();
      }
    });
    window.addEventListener('focus', function () {
      if (App.supabaseSync && typeof App.supabaseSync.checkOwnerLockStatus === 'function') {
        App.supabaseSync.checkOwnerLockStatus();
      }
      updateTrialCountdownBadge();
    });
    window.addEventListener('pagehide', function () {
      stopTrialCountdownTimer();
      stopAttendanceQrTimer();
    });

    renderSystemChrome();
    applyAppIconPackToChrome();
    // NOTE: no initial switchTab()/render of tab content here. Payroll data is rendered only after the
    // auth state is verified (handleSupabaseAuthChanged -> renderAll), so cached data is never shown unverified.

    // Keep the app locked until authentication/role is verified (prevents flashing cached payroll data).
    document.body.classList.add('is-auth-gated');
    if (!App.supabaseSync || typeof App.supabaseSync.init !== 'function') {
      renderAuthGateScreen({ mode: 'offline' });
    } else {
      setTimeout(function () {
        const st = App.supabaseSync && App.supabaseSync.authState;
        if (st && !st.initialized) renderAuthGateScreen({ mode: 'offline' });
      }, 10000);
    }

    if (App.supabaseSync && typeof App.supabaseSync.init === 'function') {
      App.supabaseSync.init({
        getState: function () { return state; },
        onStateReplaced: function (newState) {
          state = newState;
          uiState.selectedEmpId = '';
          uiState.employeesConfigSelectedId = '';
          uiState.employeesInfoSelectedId = '';
          uiState.empCfgRatingsOpen = false;
          uiState.empCfgSalaryHistoryOpen = false;
          uiState.empInfoPastPeriodOpen = false;
          uiState.empInfoRevLogsOpen = false;
          uiState.salonMonthlyHistoryOpen = false;
          uiState.salonCashHistoryOpen = false;
          uiState.auditLogExpanded = false;
          uiState.overviewEmpDetailId = '';
          uiState.payslipSnapshotId = '';
          uiState.payrollViewPeriod = {};
          uiState.payslipCustomPeriod = null;
          uiState.expandedPayslips = {};
          uiState.pasteJsonOpen = false;
          uiState.geminiKeyError = false;
          uiState.geminiKeyEditing = false;
          renderAll();
        },
        onAuthChanged: handleSupabaseAuthChanged
      });
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
