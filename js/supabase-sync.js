(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;
  const storage = App.storage;

  const CLOUD_MIGRATED_PREFIX = 'so_luong_cloud_migrated_v1_';
  const ACTIVE_SALON_OWNER_KEY = 'active_salon_owner_id';
  const ACTIVE_SALON_ID_KEY = 'active_salon_id';
  const ADMIN_VIEW_KEY = 'so_luong_admin_view_v1';
  const LAST_ACTIVE_USER_KEY = 'so_luong_last_auth_uid_v1';
  const DATA_OWNER_KEY = 'so_luong_data_owner_uid_v1';
  const SALON_NAME_CACHE_KEY = 'so_luong_salon_names_cache_v1';
  const TRIAL_META_PREFIX = 'so_luong_trial_meta_v1_';
  const INSPECT_SESSION_PREFIX = 'so_luong_inspect_session_v1_';
  const DEFAULT_SALON_ID = 'default';
  const ADMIN_SALONS_META_ID = '__admin_salons__';
  const MAX_ADMIN_SALONS = 8;
  const MAX_SUPER_ADMINS = 5;
  const PRIMARY_ADMIN_EMAIL = 'viengthieugia@gmail.com';
  function isAdminRole(role) {
    const r = String(role || '').trim().toLowerCase();
    return r === 'super_admin' || r === 'admin';
  }
  const INSPECT_EDIT_PIN = '515151555';
  const CLEAN_RESET_VERSION = 'clean_reset_2026_12_15_v1';
  const DEFAULT_ADMIN_SALONS = [
    { id: 'default', name: '1', order: 0 },
    { id: 'salon_2', name: '2', order: 1 },
    { id: 'salon_3', name: '3', order: 2 },
    { id: 'salon_4', name: '4', order: 3 }
  ];

  function getActiveSalonId() {
    try { return localStorage.getItem(ACTIVE_SALON_ID_KEY) || ''; } catch (e) { return ''; }
  }

  function setActiveSalonId(salonId) {
    try {
      if (salonId) localStorage.setItem(ACTIVE_SALON_ID_KEY, salonId);
      else localStorage.removeItem(ACTIVE_SALON_ID_KEY);
    } catch (e) { /* ignore */ }
  }

  function setSavedAdminView(view) {
    try {
      if (view) localStorage.setItem(ADMIN_VIEW_KEY, view);
      else localStorage.removeItem(ADMIN_VIEW_KEY);
    } catch (e) { /* ignore */ }
  }

  function getActiveSalonOwnerId() {
    try { return localStorage.getItem(ACTIVE_SALON_OWNER_KEY) || ''; } catch (e) { return ''; }
  }

  function setActiveSalonOwnerId(uid) {
    try {
      if (uid) localStorage.setItem(ACTIVE_SALON_OWNER_KEY, uid);
      else localStorage.removeItem(ACTIVE_SALON_OWNER_KEY);
    } catch (e) { /* ignore */ }
  }

  function getLastActiveUserId() {
    try { return localStorage.getItem(LAST_ACTIVE_USER_KEY) || ''; } catch (e) { return ''; }
  }

  function setLastActiveUserId(uid) {
    try {
      if (uid) localStorage.setItem(LAST_ACTIVE_USER_KEY, uid);
      else localStorage.removeItem(LAST_ACTIVE_USER_KEY);
    } catch (e) { /* ignore */ }
  }

  function getDataOwnerUserId() {
    try { return localStorage.getItem(DATA_OWNER_KEY) || ''; } catch (e) { return ''; }
  }

  function setDataOwnerUserId(uid) {
    try {
      if (uid) localStorage.setItem(DATA_OWNER_KEY, uid);
      else localStorage.removeItem(DATA_OWNER_KEY);
    } catch (e) { /* ignore */ }
  }

  function getCachedSalonName(salonId) {
    try {
      const sid = String(salonId || '').trim();
      if (!sid) return '';
      const raw = localStorage.getItem(SALON_NAME_CACHE_KEY);
      if (!raw) return '';
      const map = JSON.parse(raw);
      return map && typeof map[sid] === 'string' ? map[sid] : '';
    } catch (e) {
      return '';
    }
  }

  function setCachedSalonName(salonId, name) {
    try {
      const sid = String(salonId || '').trim();
      const sname = String(name || '').trim();
      if (!sid || !sname) return;
      const raw = localStorage.getItem(SALON_NAME_CACHE_KEY);
      const map = raw ? JSON.parse(raw) : {};
      if (map && typeof map === 'object') {
        map[sid] = sname;
        localStorage.setItem(SALON_NAME_CACHE_KEY, JSON.stringify(map));
      }
    } catch (e) { /* ignore */ }
  }

  function clearStoragePreservingSupabaseAuth(opts) {
    try {
      const o = opts || {};
      const preserved = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (/^sb-.*-auth-token/i.test(k) ||
            /^supabase\.auth\./i.test(k) ||
            k === 'salon_app_icon_pack_v1' ||
            k === 'salon_app_icon_pack_deleted_v1' ||
            k === 'salon_overview_kpi_order_v1' ||
            k === 'salon_finance_kpi_order_v1' ||
            k === 'salon_payroll_current_col_order_v1' ||
            k === 'admin_account_tiles_order_v1' ||
            (!o.clearLastUid && k === ADMIN_VIEW_KEY) ||
            (!o.clearLastUid && /^so_luong_5nv_active_tab_v1/i.test(k)) ||
            (!o.clearLastUid && /^so_luong_mgr_tab_/i.test(k)) ||
            (!o.clearLastUid && /^so_luong_staff_portal_tab_v1_/i.test(k)) ||
            (!o.clearLastUid && /^so_luong_owner_work_mode_v1_/i.test(k)) ||
            (!o.clearSalonNames && (k === SALON_NAME_CACHE_KEY || k === 'so_luong_salon_logos_cache_v1')) ||
            (!o.clearSavedCreds &&
              (k === 'soluong_saved_staff_creds_v1' || k === 'soluong_saved_owner_creds_v1')) ||
            k === 'soluong_kiosk_mode_pin_v1' ||
            (!o.clearLastUid && k === 'soluong_kiosk_mode_active_v1') ||
            k === 'so_luong_pending_sync_queue_v1' ||
            k.indexOf(TRIAL_META_PREFIX) === 0)
        ) {
          preserved[k] = localStorage.getItem(k);
        }
      }
      localStorage.clear();
      Object.keys(preserved).forEach(function (k) {
        if (preserved[k] !== null) {
          localStorage.setItem(k, preserved[k]);
        }
      });
    } catch (e) { /* ignore */ }
  }

  function clearLocalAccountData(opts) {
    const o = opts || {};
    clearTimeout(authState.syncTimer);
    authState.pendingDates.clear();
    authState.pendingSettings = false;
    authState.lastSyncedDatesJson = {};
    authState.lastSyncedSettingsJson = '';

    clearStoragePreservingSupabaseAuth({
      clearSalonNames: Boolean(o.clearLastUid),
      clearSavedCreds: Boolean(o.clearSavedCreds)
    });
    if (!o.clearLastUid && o.nextOwnerId) {
      setActiveSalonOwnerId(o.nextOwnerId);
      setLastActiveUserId(o.nextOwnerId);
    }
    if (!o.clearLastUid && o.nextSalonId) {
      setActiveSalonId(o.nextSalonId);
    }
    if (!o.clearLastUid && o.nextSalonId && o.nextSalonName) {
      setCachedSalonName(o.nextSalonId, o.nextSalonName);
    }

    if (o.resetInMemoryState) {
      authState.applyingRemote = true;
      try {
        const fresh =
          typeof storage.createDefaultState === 'function'
            ? storage.createDefaultState()
            : storage.loadState();
        if (o.nextSalonName && fresh && fresh.settings) {
          fresh.settings.appName = o.nextSalonName;
        }
        storage.saveStateRaw(fresh);
        if (typeof authState.onStateReplaced === 'function') {
          authState.onStateReplaced(fresh);
        }
      } finally {
        authState.applyingRemote = false;
      }
    }
  }

  const authState = {
    initialized: false,
    mode: 'anonymous', // 'anonymous' | 'pending' | 'owner' | 'staff' | 'offline'
    session: null,
    profile: null,
    staffAccess: null,
    initialCodeVersion: 0,
    manualSignOut: false,
    isAdmin: false,
    isMultiSalonOwner: false,
    isTrial: false,
    trialStartedAt: '',
    trialEndsAt: '',
    accountStatus: 'anonymous',
    salonLimit: 1,
    adminView: 'salon', // 'dashboard' | 'salon'
    activeSalonId: DEFAULT_SALON_ID,
    adminSalons: [],
    salonNetIncomes: {},
    salonNetIncomesLoading: false,
    ownerSalonMetaMap: {},
    inspectingOwner: null,
    sharedAdminOwnerId: '',
    inspectDiagnostic: '',
    profileSessionVersion: null,
    wasApprovedOwner: false,
    forceLandingOnLogin: false,
    forcedLogoutMessage: '',
    loading: false,
    errorMessage: '',
    adminProfiles: [],
    adminStaffAccounts: [],
    adminStaffEmailSet: new Set(),
    adminStaffEmployeePairs: new Set(),
    adminLoading: false,
    ownerStaffByEmpId: {},
    ownerStaffCodeByEmpId: {},
    ownerStaffAvatarByEmpId: {},
    ownerManagerByEmpId: {},
    ownerAllStaffEmails: new Set(),
    ownerStaffList: [],
    lastSavedAtByDate: {},
    lastBroadcastTsByDate: {},
    pendingAffectedEmpIdsByDate: {},
    managerSaveSeq: 0,
    managerSaveInFlight: false,
    lastManagerSaveTs: 0,
    managerReconcileTimer: null,
    attendanceLogs: [],
    realtimeChannel: null,
    profileChannel: null,
    staffChannel: null,
    staffSettingsChannel: null,
    ownerPollTimer: null,
    staffPollTimer: null,
    staffSettingsTimer: null,
    resumeSyncTimer: null,
    ownerRealtimeConnected: false,
    staffRealtimeConnected: false,
    ownerRefreshInFlight: false,
    lastStaffSyncAt: 0,
    applyingRemote: false,
    lastSyncedDatesJson: {},
    lastSyncedSettingsJson: '',
    syncTimer: null,
    syncInFlight: false,
    syncAgain: false,
    isFlushingQueue: false,
    latestStateToSync: null,
    lastSyncErrorToastAt: 0,
    pendingDates: new Set(),
    pendingSettings: false,
    onStateReplaced: null,
    onAuthChanged: null,
    onAttendanceChanged: null,
    onPendingQueueChanged: null,
    cloudLoadFailed: false,
    offlineFallback: false
  };

  function getClient() {
    return App.supabaseConfig ? App.supabaseConfig.getClient() : null;
  }

  const TRIAL_DURATION_MS = 24 * 60 * 60 * 1000;

  function parseUtcMs(raw) {
    try {
      const s = String(raw || '').trim();
      if (!s) return NaN;
      const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
      const iso = s.indexOf(' ') !== -1 && s.indexOf('T') === -1 ? s.replace(' ', 'T') : s;
      return Date.parse(hasTz ? iso : iso + 'Z');
    } catch (e) {
      return NaN;
    }
  }

  function getSavedTrialMeta(uid) {
    try {
      if (!uid) return null;
      const raw = localStorage.getItem(TRIAL_META_PREFIX + uid);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveTrialMeta(uid, startedAt, endsAt) {
    try {
      if (!uid || !startedAt || !endsAt) return;
      localStorage.setItem(
        TRIAL_META_PREFIX + uid,
        JSON.stringify({ trialStartedAt: startedAt, trialEndsAt: endsAt })
      );
    } catch (e) { /* ignore */ }
  }

  function saveInspectSession(adminId, insp) {
    try {
      if (!adminId || !insp || !insp.ownerId || typeof sessionStorage === 'undefined') return;
      sessionStorage.setItem(
        INSPECT_SESSION_PREFIX + adminId,
        JSON.stringify({
          ownerId: String(insp.ownerId || ''),
          ownerEmail: String(insp.ownerEmail || ''),
          salonId: String(insp.salonId || ''),
          salonName: String(insp.salonName || ''),
          isMultiSalon: Boolean(insp.isMultiSalon),
          unlocked: Boolean(insp.unlocked)
        })
      );
    } catch (e) { /* ignore */ }
  }

  function loadInspectSession(adminId) {
    try {
      if (!adminId || typeof sessionStorage === 'undefined') return null;
      const raw = sessionStorage.getItem(INSPECT_SESSION_PREFIX + adminId);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.ownerId ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function clearInspectSession(adminId) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      if (adminId) {
        sessionStorage.removeItem(INSPECT_SESSION_PREFIX + adminId);
      } else {
        Object.keys(sessionStorage).forEach(function (k) {
          if (k.indexOf(INSPECT_SESSION_PREFIX) === 0) sessionStorage.removeItem(k);
        });
      }
    } catch (e) { /* ignore */ }
  }

  function computeTrialInfo(profile, userIdOverride) {
    try {
      if (!profile) {
        return { isTrial: false, isExpired: true, trialStartedAt: '', trialEndsAt: '', remainingMs: 0 };
      }
      const uid = String(profile.id || userIdOverride || '');
      const hasExplicitNullTrial =
        'trial_ends_at' in profile &&
        profile.trial_ends_at === null &&
        'trial_started_at' in profile &&
        profile.trial_started_at === null;
      const savedMeta = uid && !hasExplicitNullTrial ? getSavedTrialMeta(uid) : null;
      const nowMs = Date.now();
      const rawStart =
        profile.trial_started_at ||
        (savedMeta && savedMeta.trialStartedAt) ||
        (!hasExplicitNullTrial ? profile.created_at : '') ||
        '';
      const parsedStart = rawStart ? parseUtcMs(rawStart) : NaN;
      const startMs = Number.isFinite(parsedStart) ? parsedStart : nowMs;
      const rawEnd =
        profile.trial_ends_at ||
        profile.trial_expires_at ||
        (savedMeta && savedMeta.trialEndsAt) ||
        '';
      const parsedEnd = rawEnd ? parseUtcMs(rawEnd) : NaN;
      const endMs = Number.isFinite(parsedEnd) ? parsedEnd : (startMs + TRIAL_DURATION_MS);

      const startIso = new Date(startMs).toISOString();
      const endIso = new Date(endMs).toISOString();
      if (uid) saveTrialMeta(uid, startIso, endIso);

      const roleLower = String(profile.role || '').trim().toLowerCase();
      const em = normalizeEmail(profile.email);
      if (isAdminRole(roleLower) || em === PRIMARY_ADMIN_EMAIL || profile.is_approved === true || profile.is_locked === true) {
        return {
          isTrial: false,
          isExpired: false,
          trialStartedAt: startIso,
          trialEndsAt: endIso,
          remainingMs: 0
        };
      }

      const remainingMs = Math.max(0, endMs - nowMs);
      const isTrial = remainingMs > 0;
      return {
        isTrial: isTrial,
        isExpired: !isTrial,
        trialStartedAt: startIso,
        trialEndsAt: endIso,
        remainingMs: remainingMs
      };
    } catch (e) {
      return { isTrial: false, isExpired: false, trialStartedAt: '', trialEndsAt: '', remainingMs: 0 };
    }
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function generate6DigitCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function generate10DigitCode() {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let out = '';
    for (let i = 0; i < 10; i++) {
      out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return out;
  }

  async function generateUniqueStaffCode10() {
    const client = getClient();
    if (client) {
      try {
        const res = await client.rpc('generate_unique_staff_code_10');
        const code = String((res && res.data) || '').replace(/\s+/g, '').toUpperCase();
        if (!res.error && /^[A-Z]{10}$/.test(code)) {
          return code;
        }
      } catch (_e) { /* fallback to local */ }
    }
    const used = new Set();
    (Array.isArray(authState.ownerStaffList) ? authState.ownerStaffList : []).forEach(function (r) {
      if (r && r.login_code && r.is_active !== false && !r.deleted_at) {
        used.add(String(r.login_code).replace(/\s+/g, '').toUpperCase());
      }
    });
    for (let tries = 0; tries < 50; tries++) {
      const candidate = generate10DigitCode();
      if (!used.has(candidate)) return candidate;
    }
    return generate10DigitCode();
  }

  function normalizeWorkDateKey(dateInput) {
    if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
      const y = dateInput.getFullYear();
      const m = dateInput.getMonth() + 1;
      const d = dateInput.getDate();
      return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (d < 10 ? '0' + d : String(d));
    }
    const raw = String(dateInput || '').trim();
    if (!raw) return '';
    const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      return isoMatch[1] + '-' + isoMatch[2].padStart(2, '0') + '-' + isoMatch[3].padStart(2, '0');
    }
    const vnMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (vnMatch) {
      return vnMatch[3] + '-' + vnMatch[2].padStart(2, '0') + '-' + vnMatch[1].padStart(2, '0');
    }
    const parsed = new Date(raw);
    return !isNaN(parsed.getTime()) ? normalizeWorkDateKey(parsed) : raw;
  }

  function collectAllWorkDatesFromState(st) {
    const dates = new Set();
    if (!st) return dates;
    ['dailyEntries', 'staffDayEntries', 'bonuses', 'penalties', 'advances', 'zus', 'ratings'].forEach(function (k) {
      (Array.isArray(st[k]) ? st[k] : []).forEach(function (item) {
        if (item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
          dates.add(item.date);
        }
      });
    });
    (Array.isArray(st.salonClosedDays) ? st.salonClosedDays : []).forEach(function (d) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    (Array.isArray(st.manualHolidays) ? st.manualHolidays : []).forEach(function (d) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    (Array.isArray(st.ignoredHolidays) ? st.ignoredHolidays : []).forEach(function (d) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    Object.keys(st.salonClosedOverrides || {}).forEach(function (d) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    Object.keys(st.holidayOffOverrides || {}).forEach(function (d) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    Object.keys(st.attendanceOffOverrides || {}).forEach(function (d) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    Object.keys(st.salonDailyFinance || {}).forEach(function (d) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    });
    return dates;
  }

  function extractDayPayload(st, workDate) {
    const filterDate = function (arr) {
      return (Array.isArray(arr) ? arr : []).filter(function (x) {
        return x && x.date === workDate;
      });
    };
    return {
      dailyEntries: filterDate(st.dailyEntries),
      staffDayEntries: filterDate(st.staffDayEntries),
      bonuses: filterDate(st.bonuses),
      penalties: filterDate(st.penalties),
      advances: filterDate(st.advances),
      zus: filterDate(st.zus),
      ratings: filterDate(st.ratings),
      isSalonClosed: Array.isArray(st.salonClosedDays) && st.salonClosedDays.indexOf(workDate) !== -1,
      isManualHoliday: Array.isArray(st.manualHolidays) && st.manualHolidays.indexOf(workDate) !== -1,
      isIgnoredHoliday: Array.isArray(st.ignoredHolidays) && st.ignoredHolidays.indexOf(workDate) !== -1,
      salonClosedOverrides:
        st.salonClosedOverrides && Array.isArray(st.salonClosedOverrides[workDate])
          ? st.salonClosedOverrides[workDate]
          : null,
      holidayOffOverrides:
        st.holidayOffOverrides && Array.isArray(st.holidayOffOverrides[workDate])
          ? st.holidayOffOverrides[workDate]
          : null,
      attendanceOffOverrides:
        st.attendanceOffOverrides && Array.isArray(st.attendanceOffOverrides[workDate])
          ? st.attendanceOffOverrides[workDate]
          : null,
      salonDailyFinance:
        st.salonDailyFinance && st.salonDailyFinance[workDate]
          ? st.salonDailyFinance[workDate]
          : null,
      salonCashCollections:
        st.salonCashCollections && st.salonCashCollections[workDate]
          ? st.salonCashCollections[workDate]
          : null,
      salonDailyExpenses:
        st.salonDailyExpenses && Array.isArray(st.salonDailyExpenses[workDate]) && st.salonDailyExpenses[workDate].length
          ? st.salonDailyExpenses[workDate]
          : null,
      salonDayNote:
        st.salonDayNotes && typeof st.salonDayNotes[workDate] === 'string' && st.salonDayNotes[workDate].trim() !== ''
          ? st.salonDayNotes[workDate]
          : null
    };
  }

  function applyDayPayloadToState(st, workDate, payload) {
    if (!st || !workDate) return;
    const stripDate = function (arr) {
      return (Array.isArray(arr) ? arr : []).filter(function (x) {
        return x && x.date !== workDate;
      });
    };
    const p = payload && typeof payload === 'object' ? payload : {};
    if (Array.isArray(p.dailyEntries)) {
      st.dailyEntries = stripDate(st.dailyEntries).concat(p.dailyEntries);
    }
    if (Array.isArray(p.staffDayEntries)) {
      st.staffDayEntries = stripDate(st.staffDayEntries).concat(p.staffDayEntries);
    }
    if (Array.isArray(p.bonuses)) {
      st.bonuses = stripDate(st.bonuses).concat(p.bonuses);
    }
    if (Array.isArray(p.penalties)) {
      st.penalties = stripDate(st.penalties).concat(p.penalties);
    }
    if (Array.isArray(p.advances)) {
      st.advances = stripDate(st.advances).concat(p.advances);
    }
    if (Array.isArray(p.zus)) {
      st.zus = stripDate(st.zus).concat(p.zus);
    }
    if (Array.isArray(p.ratings)) {
      st.ratings = stripDate(st.ratings).concat(p.ratings);
    }

    st.salonClosedDays = (Array.isArray(st.salonClosedDays) ? st.salonClosedDays : []).filter(function (d) {
      return d !== workDate;
    });
    if (p.isSalonClosed) st.salonClosedDays.push(workDate);

    st.manualHolidays = (Array.isArray(st.manualHolidays) ? st.manualHolidays : []).filter(function (d) {
      return d !== workDate;
    });
    if (p.isManualHoliday) st.manualHolidays.push(workDate);

    st.ignoredHolidays = (Array.isArray(st.ignoredHolidays) ? st.ignoredHolidays : []).filter(function (d) {
      return d !== workDate;
    });
    if (p.isIgnoredHoliday) st.ignoredHolidays.push(workDate);

    st.salonClosedOverrides = st.salonClosedOverrides || {};
    if (Array.isArray(p.salonClosedOverrides) && p.salonClosedOverrides.length) {
      st.salonClosedOverrides[workDate] = p.salonClosedOverrides;
    } else {
      delete st.salonClosedOverrides[workDate];
    }

    st.holidayOffOverrides = st.holidayOffOverrides || {};
    if (Array.isArray(p.holidayOffOverrides) && p.holidayOffOverrides.length) {
      st.holidayOffOverrides[workDate] = p.holidayOffOverrides;
    } else {
      delete st.holidayOffOverrides[workDate];
    }

    st.attendanceOffOverrides = st.attendanceOffOverrides || {};
    if (Array.isArray(p.attendanceOffOverrides) && p.attendanceOffOverrides.length) {
      st.attendanceOffOverrides[workDate] = p.attendanceOffOverrides;
    } else {
      delete st.attendanceOffOverrides[workDate];
    }

    st.salonDailyFinance = st.salonDailyFinance || {};
    if (p.salonDailyFinance && typeof p.salonDailyFinance === 'object') {
      st.salonDailyFinance[workDate] = p.salonDailyFinance;
    } else {
      delete st.salonDailyFinance[workDate];
    }

    st.salonCashCollections = st.salonCashCollections || {};
    if (p.salonCashCollections && typeof p.salonCashCollections === 'object') {
      st.salonCashCollections[workDate] = p.salonCashCollections;
    } else {
      delete st.salonCashCollections[workDate];
    }

    st.salonDailyExpenses = st.salonDailyExpenses || {};
    if (Array.isArray(p.salonDailyExpenses) && p.salonDailyExpenses.length) {
      st.salonDailyExpenses[workDate] = p.salonDailyExpenses;
    } else {
      delete st.salonDailyExpenses[workDate];
    }

    st.salonDayNotes = st.salonDayNotes || {};
    if (typeof p.salonDayNote === 'string' && p.salonDayNote.trim() !== '') {
      st.salonDayNotes[workDate] = p.salonDayNote;
    } else {
      delete st.salonDayNotes[workDate];
    }
  }

  function isValidSalonLogoUrl(val) {
    const s = typeof val === 'string' ? val.trim() : '';
    return s.indexOf('data:image/') === 0 || /^https?:\/\/.+/i.test(s);
  }

  function extractSettingsPayload(st) {
    return {
      settings: st.settings || {},
      employees: Array.isArray(st.employees) ? st.employees : [],
      empTipPayments: st.empTipPayments || {},
      periodSupports: st.periodSupports || {},
      salonExpenses: st.salonExpenses || {},
      salonCashCollections: st.salonCashCollections || {},
      closedPeriods: Array.isArray(st.closedPeriods) ? st.closedPeriods : [],
      cleanResetVersion:
        (st && st.meta && st.meta.cleanResetVersion) || CLEAN_RESET_VERSION
    };
  }

  function applySettingsPayloadToState(st, payload) {
    if (!st || !payload || typeof payload !== 'object') return;
    if (payload.settings && typeof payload.settings === 'object') {
      const prevLogo = st.settings && typeof st.settings.salonLogo === 'string' ? st.settings.salonLogo.trim() : '';
      st.settings = Object.assign({}, st.settings || {}, payload.settings);
      const nextLogo = typeof st.settings.salonLogo === 'string' ? st.settings.salonLogo.trim() : '';
      if ((!nextLogo || !isValidSalonLogoUrl(nextLogo)) && !st.settings.salonLogoCleared && isValidSalonLogoUrl(prevLogo)) {
        st.settings.salonLogo = prevLogo;
      }
      const effectiveLogo = typeof st.settings.salonLogo === 'string' ? st.settings.salonLogo.trim() : '';
      if (isValidSalonLogoUrl(effectiveLogo)) {
        const sid = getEffectiveSalonId() || DEFAULT_SALON_ID;
        authState.salonLogosById = authState.salonLogosById || {};
        authState.salonLogosById[sid] = effectiveLogo;
        try {
          const rawMap = localStorage.getItem('so_luong_salon_logos_cache_v1');
          const map = rawMap ? JSON.parse(rawMap) : {};
          map[sid] = effectiveLogo;
          localStorage.setItem('so_luong_salon_logos_cache_v1', JSON.stringify(map));
        } catch (e) { /* ignore */ }
      }
      const resolvedSettingsName = String(
        st.settings.salonName || st.settings.appName || st.settings.name || ''
      ).trim();
      if (
        resolvedSettingsName &&
        (!st.settings.appName ||
          String(st.settings.appName).trim() === '' ||
          String(st.settings.appName).trim() === 'Salon của tôi')
      ) {
        st.settings.appName = resolvedSettingsName;
      }
      if (!authState.inspectingOwner && typeof storage.saveAIConfig === 'function') {
        const cloudKey = typeof st.settings.geminiApiKey === 'string' ? st.settings.geminiApiKey.trim() : '';
        const cloudModel = typeof st.settings.geminiModel === 'string' && st.settings.geminiModel ? st.settings.geminiModel : 'gemini-2.5-flash';
        if (cloudKey) {
          storage.saveAIConfig({ apiKey: cloudKey, model: cloudModel });
        } else if ('geminiApiKey' in payload.settings && typeof storage.clearAIConfig === 'function') {
          storage.clearAIConfig();
        }
      }
    }
    if (Array.isArray(payload.employees)) {
      st.employees = payload.employees;
    }
    if (payload.empTipPayments && typeof payload.empTipPayments === 'object') {
      st.empTipPayments = payload.empTipPayments;
    }
    if (payload.periodSupports && typeof payload.periodSupports === 'object' && !Array.isArray(payload.periodSupports)) {
      st.periodSupports = payload.periodSupports;
    }
    if (payload.salonExpenses && typeof payload.salonExpenses === 'object') {
      st.salonExpenses = payload.salonExpenses;
    }
    if (payload.salonCashCollections && typeof payload.salonCashCollections === 'object') {
      st.salonCashCollections = payload.salonCashCollections;
    }
    if (Array.isArray(payload.closedPeriods)) {
      st.closedPeriods = payload.closedPeriods;
    }
    if (payload.cleanResetVersion) {
      st.meta = st.meta || {};
      st.meta.cleanResetVersion = payload.cleanResetVersion;
    }
  }

  function getRowJson(row, preferredKeys) {
    if (!row || typeof row !== 'object') return null;
    let firstObj = null;
    for (let i = 0; i < preferredKeys.length; i++) {
      const k = preferredKeys[i];
      let val = row[k];
      if (val === undefined || val === null) continue;
      if (typeof val === 'string') {
        try {
          val = JSON.parse(val);
        } catch (e) {
          val = null;
        }
      }
      if (val && typeof val === 'object') {
        if (Object.keys(val).length > 0) return val;
        if (!firstObj) firstObj = val;
      }
    }
    return firstObj;
  }

  function isDayPayloadEmpty(payload) {
    if (!payload || typeof payload !== 'object') return true;
    const hasArr =
      (Array.isArray(payload.dailyEntries) && payload.dailyEntries.length > 0) ||
      (Array.isArray(payload.staffDayEntries) && payload.staffDayEntries.length > 0) ||
      (Array.isArray(payload.bonuses) && payload.bonuses.length > 0) ||
      (Array.isArray(payload.penalties) && payload.penalties.length > 0) ||
      (Array.isArray(payload.advances) && payload.advances.length > 0) ||
      (Array.isArray(payload.zus) && payload.zus.length > 0) ||
      (Array.isArray(payload.ratings) && payload.ratings.length > 0) ||
      (Array.isArray(payload.salonClosedOverrides) && payload.salonClosedOverrides.length > 0);
    if (hasArr) return false;
    if (payload.isSalonClosed) return false;
    if (payload.salonDailyFinance && typeof payload.salonDailyFinance === 'object') return false;
    if (payload.salonCashCollections && typeof payload.salonCashCollections === 'object') return false;
    if (Array.isArray(payload.salonDailyExpenses) && payload.salonDailyExpenses.length > 0) return false;
    if (typeof payload.salonDayNote === 'string' && payload.salonDayNote.trim() !== '') return false;
    return true;
  }

  function isOnConflictError(err) {
    if (!err) return false;
    const code = String(err.code || '');
    const msg = String(err.message || '');
    return (
      code === '42P10' ||
      /no unique or exclusion constraint|on conflict|constraint matching/i.test(msg)
    );
  }

  function isMissingDataColError(err) {
    if (!err) return false;
    return /column.*["']?data["']?/i.test(String(err.message || ''));
  }

  function notifySyncError(contextLabel, err) {
    console.error('Supabase sync error [' + contextLabel + ']:', err);
    const now = Date.now();
    if (now - (authState.lastSyncErrorToastAt || 0) < 5000) return;
    authState.lastSyncErrorToastAt = now;
    if (utils && typeof utils.showToast === 'function') {
      const detail = err && err.message ? err.message : 'Lỗi kết nối máy chủ';
      utils.showToast('Không thể đồng bộ lên Supabase (' + contextLabel + '): ' + detail, 'error', 6000);
    }
  }

  const inFlightDailyUpserts = new Map();

  function markPendingAffectedEmployee(workDate, employeeId) {
    const d = normalizeWorkDateKey(workDate);
    const empId = String(employeeId || '').trim();
    if (!d || !empId) return;
    authState.pendingAffectedEmpIdsByDate = authState.pendingAffectedEmpIdsByDate || {};
    if (!authState.pendingAffectedEmpIdsByDate[d]) {
      authState.pendingAffectedEmpIdsByDate[d] = new Set();
    }
    authState.pendingAffectedEmpIdsByDate[d].add(empId);
  }

  function consumePendingAffectedEmployees(workDate) {
    const d = normalizeWorkDateKey(workDate);
    const map = authState.pendingAffectedEmpIdsByDate || {};
    const set = d ? map[d] : null;
    const list = set ? Array.from(set) : [];
    if (d && map[d]) delete map[d];
    return list;
  }

  function mergeDayPayloadByEmployees(existingPayload, incomingPayload, affectedEmpIds) {
    const existing = existingPayload && typeof existingPayload === 'object' ? existingPayload : {};
    const incoming = incomingPayload && typeof incomingPayload === 'object' ? incomingPayload : {};
    const empIds = Array.isArray(affectedEmpIds) ? affectedEmpIds.map(String).filter(Boolean) : [];
    if (!empIds.length) return incoming;
    const empSet = new Set(empIds);
    const merged = Object.assign({}, existing, incoming);
    const arrKeys = ['dailyEntries', 'staffDayEntries', 'bonuses', 'penalties', 'advances', 'zus', 'ratings'];
    arrKeys.forEach(function (k) {
      const exArr = Array.isArray(existing[k]) ? existing[k] : [];
      const inArr = Array.isArray(incoming[k]) ? incoming[k] : [];
      const kept = exArr.filter(function (item) {
        return item && !empSet.has(String(item.employeeId || ''));
      });
      const added = inArr.filter(function (item) {
        return item && empSet.has(String(item.employeeId || ''));
      });
      merged[k] = kept.concat(added);
    });
    return merged;
  }

  async function upsertDailyRecord(client, userId, workDate, payload, salonId, affectedEmpIds) {
    if (isReadOnlyInspect()) {
      return { data: null, error: { message: 'Đang ở chế độ Chỉ xem.' } };
    }
    const sid = salonId || DEFAULT_SALON_ID;
    const workDateKey = normalizeWorkDateKey(workDate);
    if (!workDateKey) {
      return { data: null, error: new Error('Invalid work_date') };
    }

    const inFlightKey = String(userId || '') + '|' + workDateKey;
    const payloadSignature = JSON.stringify(payload || null) + '|' + String(sid);
    const existingInFlight = inFlightDailyUpserts.get(inFlightKey);
    if (existingInFlight) {
      if (existingInFlight.signature === payloadSignature) {
        return existingInFlight.promise;
      }
      try {
        await existingInFlight.promise;
      } catch (e) {
        // ignore previous failure and proceed with latest payload
      }
    }

    const runUpsert = (async function () {
      const nowIso = new Date().toISOString();
      let payloadToSave = payload;
      const empIdsList = Array.isArray(affectedEmpIds) ? affectedEmpIds.filter(Boolean) : [];
      if (empIdsList.length > 0 && !isDayPayloadEmpty(payload)) {
        try {
          const curRes = await client
            .from('daily_records')
            .select('*')
            .eq('user_id', userId)
            .eq('salon_id', sid)
            .eq('work_date', workDateKey)
            .maybeSingle();
          if (curRes && !curRes.error && curRes.data) {
            const existingRowJson = getRowJson(curRes.data, ['data', 'record_data', 'payload']);
            if (existingRowJson && typeof existingRowJson === 'object') {
              payloadToSave = mergeDayPayloadByEmployees(existingRowJson, payload, empIdsList);
            }
          }
        } catch (mergeErr) { /* fallback to payload */ }
      }

      if (isDayPayloadEmpty(payloadToSave)) {
        const delRes = await client
          .from('daily_records')
          .delete()
          .eq('user_id', userId)
          .eq('salon_id', sid)
          .eq('work_date', workDateKey);
        if (!delRes.error) {
          return { error: null, deleted: true };
        }
        // If delete failed (e.g. RLS), fall through and save empty payload
      }

      async function writeWithCol(colName) {
        const row = {
          user_id: userId,
          salon_id: sid,
          work_date: workDateKey,
          updated_at: nowIso
        };
        row[colName] = payloadToSave;

        const res = await client
          .from('daily_records')
          .upsert(row, { onConflict: 'user_id,work_date' })
          .select();
        if (!res.error) return res;

        if (isOnConflictError(res.error)) {
          const altRes = await client
            .from('daily_records')
            .upsert(row, { onConflict: 'user_id,salon_id,work_date' })
            .select();
          if (!altRes.error) return altRes;

          if (isOnConflictError(altRes.error)) {
            const existingRes = await client
              .from('daily_records')
              .select('work_date')
              .eq('user_id', userId)
              .eq('work_date', workDateKey)
              .limit(1);

            if (!existingRes.error && Array.isArray(existingRes.data) && existingRes.data.length > 0) {
              const updFields = { salon_id: sid, updated_at: nowIso };
              updFields[colName] = payloadToSave;
              return client
                .from('daily_records')
                .update(updFields)
                .eq('user_id', userId)
                .eq('work_date', workDateKey)
                .select();
            }
            return client
              .from('daily_records')
              .upsert(row, { onConflict: 'user_id,work_date' })
              .select();
          }
          return altRes;
        }

        return res;
      }

      const firstRes = await writeWithCol('data');
      if (firstRes.error && isMissingDataColError(firstRes.error)) {
        return writeWithCol('record_data');
      }
      return firstRes;
    })();

    const entry = { signature: payloadSignature, promise: runUpsert };
    inFlightDailyUpserts.set(inFlightKey, entry);
    try {
      return await runUpsert;
    } finally {
      if (inFlightDailyUpserts.get(inFlightKey) === entry) {
        inFlightDailyUpserts.delete(inFlightKey);
      }
    }
  }

  async function upsertUserSettings(client, userId, payload, salonId) {
    if (isReadOnlyInspect()) {
      return { data: null, error: { message: 'Đang ở chế độ Chỉ xem.' } };
    }
    const sid = salonId || DEFAULT_SALON_ID;
    const nowIso = new Date().toISOString();

    async function writeWithCol(colName) {
      const row = {
        user_id: userId,
        salon_id: sid,
        updated_at: nowIso
      };
      row[colName] = payload;

      const res = await client
        .from('user_settings')
        .upsert(row, { onConflict: 'user_id,salon_id' });
      if (!res.error) return res;

      if (isOnConflictError(res.error)) {
        const existingRes = await client
          .from('user_settings')
          .select('salon_id')
          .eq('user_id', userId)
          .eq('salon_id', sid)
          .limit(1);

        if (!existingRes.error && Array.isArray(existingRes.data) && existingRes.data.length > 0) {
          const updFields = { updated_at: nowIso };
          updFields[colName] = payload;
          return client
            .from('user_settings')
            .update(updFields)
            .eq('user_id', userId)
            .eq('salon_id', sid);
        }
        return client.from('user_settings').insert(row);
      }

      return res;
    }

    const firstRes = await writeWithCol('data');
    if (firstRes.error && isMissingDataColError(firstRes.error)) {
      return writeWithCol('settings_data');
    }
    return firstRes;
  }

  async function fetchCloudStateForOwner(ownerUserId, currentState, salonId, fetchOpts) {
    const client = getClient();
    const o = fetchOpts || {};
    const byUserIdOnly = Boolean(o.byUserIdOnly);
    const sid = salonId || DEFAULT_SALON_ID;
    if (!client || !ownerUserId) {
      return { hasCloudData: false, hasSettingsRow: false, cleanResetVersion: '', state: currentState };
    }

    let settingsQuery = client
      .from('user_settings')
      .select('*')
      .eq('user_id', ownerUserId);
    if (byUserIdOnly) {
      settingsQuery = settingsQuery.neq('salon_id', ADMIN_SALONS_META_ID);
    } else {
      settingsQuery = settingsQuery.eq('salon_id', sid);
    }
    const settingsRes = await settingsQuery
      .order('updated_at', { ascending: false })
      .limit(1);

    // Any query error (network / RLS / server) must abort: never treat it as "no data".
    if (!settingsRes || settingsRes.error) {
      console.error('fetchCloudStateForOwner user_settings error:', settingsRes && settingsRes.error);
      throw new Error(
        'Không thể tải cài đặt từ đám mây: ' +
          ((settingsRes && settingsRes.error && settingsRes.error.message) || 'lỗi không xác định')
      );
    }

    let dailyQuery = client
      .from('daily_records')
      .select('*')
      .eq('user_id', ownerUserId);
    if (!byUserIdOnly) {
      dailyQuery = dailyQuery.eq('salon_id', sid);
    }
    const dailyRes = await dailyQuery.order('work_date', { ascending: true });

    if (!dailyRes || dailyRes.error) {
      console.error('fetchCloudStateForOwner daily_records error:', dailyRes && dailyRes.error);
      throw new Error(
        'Không thể tải dữ liệu ngày từ đám mây: ' +
          ((dailyRes && dailyRes.error && dailyRes.error.message) || 'lỗi không xác định')
      );
    }

    const resolvedSettingsRow =
      settingsRes && Array.isArray(settingsRes.data) && settingsRes.data.length > 0
        ? settingsRes.data[0]
        : null;
    const resolvedDailyRows = dailyRes && Array.isArray(dailyRes.data) ? dailyRes.data : [];

    const hasSettingsRow = Boolean(resolvedSettingsRow);
    const hasCloudData = hasSettingsRow || resolvedDailyRows.length > 0;
    const sPayload = resolvedSettingsRow
      ? getRowJson(resolvedSettingsRow, ['data', 'settings_data', 'settings', 'payload'])
      : null;
    const cleanResetVersion =
      sPayload && typeof sPayload.cleanResetVersion === 'string' ? sPayload.cleanResetVersion : '';

    if (!hasCloudData) {
      return {
        hasCloudData: false,
        hasSettingsRow: false,
        cleanResetVersion: cleanResetVersion,
        state: currentState
      };
    }

    const base =
      typeof storage.createDefaultState === 'function'
        ? storage.createDefaultState()
        : storage.loadState();
    if (sPayload) applySettingsPayloadToState(base, sPayload);
    try {
      const sidLogo = String(sid || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
      base.settings = base.settings || {};
      const serverLogo = typeof base.settings.salonLogo === 'string' ? base.settings.salonLogo.trim() : '';
      const rawLogoCache = localStorage.getItem('so_luong_salon_logos_cache_v1');
      const logoCache = rawLogoCache ? JSON.parse(rawLogoCache) : {};
      if (isValidSalonLogoUrl(serverLogo)) {
        logoCache[sidLogo] = serverLogo;
        localStorage.setItem('so_luong_salon_logos_cache_v1', JSON.stringify(logoCache));
        authState.salonLogosById = authState.salonLogosById || {};
        authState.salonLogosById[sidLogo] = serverLogo;
      } else if (base.settings.salonLogoCleared === true) {
        if (logoCache && sidLogo in logoCache) {
          delete logoCache[sidLogo];
          localStorage.setItem('so_luong_salon_logos_cache_v1', JSON.stringify(logoCache));
        }
        if (authState.salonLogosById) authState.salonLogosById[sidLogo] = '';
      } else {
        const cachedLogo =
          (logoCache && typeof logoCache[sidLogo] === 'string' ? logoCache[sidLogo].trim() : '') ||
          (authState.salonLogosById && typeof authState.salonLogosById[sidLogo] === 'string' ? authState.salonLogosById[sidLogo].trim() : '');
        if (isValidSalonLogoUrl(cachedLogo)) {
          base.settings.salonLogo = cachedLogo;
        }
      }
      console.info('[LOGO_TRACE][fetchCloudStateForOwner]', {
        sid: sidLogo,
        hasServerLogo: isValidSalonLogoUrl(serverLogo),
        finalLogoPrefix: String(base.settings.salonLogo || '').slice(0, 48),
        cleared: Boolean(base.settings.salonLogoCleared)
      });
    } catch (e) { /* ignore */ }
    try {
      const rawMascotCache = localStorage.getItem('so_luong_staff_mascots_cache_v1');
      const mascotCache = rawMascotCache ? JSON.parse(rawMascotCache) : null;
      if (mascotCache && typeof mascotCache === 'object' && Array.isArray(base.employees)) {
        base.employees.forEach(function (emp) {
          if (!emp || !emp.id) return;
          const serverMascot = String(emp.mascot || '').trim().toLowerCase();
          if (serverMascot) {
            mascotCache[emp.id] = serverMascot;
          } else if (typeof mascotCache[emp.id] === 'string' && mascotCache[emp.id]) {
            emp.mascot = mascotCache[emp.id];
          }
        });
        localStorage.setItem('so_luong_staff_mascots_cache_v1', JSON.stringify(mascotCache));
      }
    } catch (e) { /* ignore */ }

    // Reset daily collections before applying authoritative cloud daily_records
    base.dailyEntries = [];
    base.staffDayEntries = [];
    base.bonuses = [];
    base.penalties = [];
    base.advances = [];
    base.zus = [];
    base.ratings = [];
    base.salonClosedDays = [];
    base.salonClosedOverrides = {};
    base.manualHolidays = [];
    base.ignoredHolidays = [];
    base.holidayOffOverrides = {};
    base.attendanceOffOverrides = {};
    base.salonDailyFinance = {};
    base.salonDailyExpenses = {};
    base.salonDayNotes = {};
    if (!base.salonCashCollections || typeof base.salonCashCollections !== 'object') {
      base.salonCashCollections = {};
    }

    authState.lastSyncedDatesJson = {};
    resolvedDailyRows.forEach(function (row) {
      if (!row || !row.work_date) return;
      const dPayload = getRowJson(row, ['data', 'record_data', 'payload']);
      if (dPayload) {
        applyDayPayloadToState(base, row.work_date, dPayload);
        authState.lastSyncedDatesJson[row.work_date] = JSON.stringify(dPayload);
      }
    });
    authState.lastSyncedSettingsJson = JSON.stringify(extractSettingsPayload(base));

    authState.applyingRemote = true;
    try {
      storage.saveStateRaw(base);
    } finally {
      authState.applyingRemote = false;
    }

    return {
      hasCloudData: true,
      hasSettingsRow: hasSettingsRow,
      cleanResetVersion: cleanResetVersion,
      state: base
    };
  }

  function hasLocalBusinessData(st) {
    if (!st) return false;
    const currentUid = authState.session && authState.session.user ? authState.session.user.id : '';
    const dataOwner = getDataOwnerUserId();
    if (dataOwner && currentUid && dataOwner !== currentUid) {
      return false;
    }
    return (
      (st.dailyEntries && st.dailyEntries.length > 0) ||
      (st.bonuses && st.bonuses.length > 0) ||
      (st.penalties && st.penalties.length > 0) ||
      (st.advances && st.advances.length > 0) ||
      (st.zus && st.zus.length > 0) ||
      (st.ratings && st.ratings.length > 0) ||
      (st.closedPeriods && st.closedPeriods.length > 0)
    );
  }

  function isCloudMigratedForUser(userId) {
    try {
      if (localStorage.getItem(CLOUD_MIGRATED_PREFIX + userId) === '1') return true;
      const dataOwner = getDataOwnerUserId();
      if (dataOwner && dataOwner !== userId) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  function markCloudMigratedForUser(userId) {
    try {
      localStorage.setItem(CLOUD_MIGRATED_PREFIX + userId, '1');
    } catch (e) {
      // ignore
    }
  }

  function getAdminSalonOwnerId() {
    if (authState.isAdmin && authState.sharedAdminOwnerId) {
      return authState.sharedAdminOwnerId;
    }
    return authState.session && authState.session.user ? authState.session.user.id : '';
  }

  function getEffectiveOwnerId() {
    if (authState.inspectingOwner && authState.inspectingOwner.ownerId) {
      return authState.inspectingOwner.ownerId;
    }
    if (authState.isAdmin && authState.sharedAdminOwnerId) {
      return authState.sharedAdminOwnerId;
    }
    return authState.session && authState.session.user ? authState.session.user.id : '';
  }

  function isReadOnlyInspect() {
    return Boolean(authState.inspectingOwner && authState.inspectingOwner.readOnly);
  }

  function getInspectFlags() {
    try {
      const insp = authState.inspectingOwner;
      const isViewing = Boolean(authState.isAdmin && insp && insp.ownerId);
      const isUnlocked = Boolean(isViewing && insp.unlocked === true && insp.readOnly === false);
      return {
        isSuperAdminViewingSalon: isViewing,
        viewingSalonId: isViewing ? String(insp.salonId || authState.activeSalonId || '') : '',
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

  function getEffectiveSalonId() {
    if (authState.inspectingOwner && authState.inspectingOwner.salonId) {
      return authState.inspectingOwner.salonId;
    }
    if (authState.isAdmin || authState.isMultiSalonOwner) {
      return authState.activeSalonId || '';
    }
    return authState.activeSalonId || DEFAULT_SALON_ID;
  }

  async function pushLocalStateToCloud(st) {
    if (isReadOnlyInspect()) {
      return { ok: false, error: 'Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để lưu.' };
    }
    if (authState.pushInFlight || authState.syncInFlight) {
      return { ok: false, error: 'Đang đồng bộ dữ liệu, vui lòng đợi...' };
    }
    const client = getClient();
    const userId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId();
    if (!client || !userId || authState.mode !== 'owner') {
      return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ tiệm.' };
    }
    if (authState.cloudLoadFailed) {
      return { ok: false, error: 'Chưa tải được dữ liệu đám mây. Hãy kiểm tra mạng và tải lại trang trước khi đẩy dữ liệu.' };
    }
    if (!salonId) {
      return { ok: false, error: 'Vui lòng mở một ô salon trước khi đẩy dữ liệu.' };
    }
    authState.pushInFlight = true;
    try {
      const settingsPayload = extractSettingsPayload(st);
      const sRes = await upsertUserSettings(client, userId, settingsPayload, salonId);
      if (sRes.error) return { ok: false, error: sRes.error.message };
      authState.lastSyncedSettingsJson = JSON.stringify(settingsPayload);

      const normalizedDates = Array.from(
        new Set(
          Array.from(collectAllWorkDatesFromState(st))
            .map(normalizeWorkDateKey)
            .filter(Boolean)
        )
      );
      for (let i = 0; i < normalizedDates.length; i++) {
        const d = normalizedDates[i];
        const dPayload = extractDayPayload(st, d);
        const dRes = await upsertDailyRecord(client, userId, d, dPayload, salonId);
        if (dRes.error) return { ok: false, error: dRes.error.message };
        authState.lastSyncedDatesJson[d] = JSON.stringify(dPayload);
        authState.pendingDates.delete(d);
      }
      markCloudMigratedForUser(userId);
      setDataOwnerUserId(userId);
      return { ok: true, daysCount: normalizedDates.length };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    } finally {
      authState.pushInFlight = false;
      if (authState.syncAgain) {
        authState.syncAgain = false;
        if (authState.pendingSettings || authState.pendingDates.size > 0) {
          flushPendingSync(authState.latestStateToSync || st);
        }
      }
    }
  }

  function scheduleSyncFromLocalSave(st) {
    if (authState.applyingRemote || authState.cloudLoadFailed || isReadOnlyInspect()) return;
    if (authState.mode === 'staff' && authState.staffAccess && authState.staffAccess.is_manager === true) {
      const todayKey = utils.todayISO();
      const todayPayload = extractDayPayload(st, todayKey);
      const todayStr = JSON.stringify(todayPayload);
      const tipStr = JSON.stringify((st && st.empTipPayments) || {});
      const todayChanged = authState.lastSyncedDatesJson[todayKey] !== todayStr;
      const tipChanged = authState.lastSyncedManagerTipsJson !== tipStr;
      if (!todayChanged && !tipChanged) return;
      clearTimeout(authState.syncTimer);
      clearTimeout(authState.managerReconcileTimer);
      authState.managerSaveSeq = (authState.managerSaveSeq || 0) + 1;
      const seq = authState.managerSaveSeq;
      authState.lastSavedAtByDate[todayKey] = Date.now();
      authState.lastManagerSaveTs = Date.now();
      authState.syncTimer = setTimeout(function () {
        if (seq !== authState.managerSaveSeq) return;
        const freshPayload = extractDayPayload(st, todayKey);
        if (todayChanged) saveManagerTodayDaily(todayKey, freshPayload, seq);
        if (tipChanged) saveManagerTipPayments((st && st.empTipPayments) || {});
      }, 150);
      return;
    }
    if (authState.mode !== 'owner') return;
    const userId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId();
    if (!userId || !salonId) return;
    if (!authState.inspectingOwner) {
      setDataOwnerUserId(userId);
    }
    authState.latestStateToSync = st;

    const settingsStr = JSON.stringify(extractSettingsPayload(st));
    if (settingsStr !== authState.lastSyncedSettingsJson) {
      authState.pendingSettings = true;
    }

    const allDates = collectAllWorkDatesFromState(st);
    Object.keys(authState.lastSyncedDatesJson).forEach(function (d) {
      allDates.add(d);
    });
    allDates.forEach(function (rawDate) {
      const d = normalizeWorkDateKey(rawDate);
      if (!d) return;
      const payloadStr = JSON.stringify(extractDayPayload(st, d));
      if (authState.lastSyncedDatesJson[d] !== payloadStr) {
        authState.pendingDates.add(d);
      }
    });

    if (!authState.pendingSettings && authState.pendingDates.size === 0) return;

    clearTimeout(authState.syncTimer);
    authState.syncTimer = setTimeout(function () {
      flushPendingSync(authState.latestStateToSync || st);
    }, 150);
  }

  const PENDING_SYNC_QUEUE_KEY = 'so_luong_pending_sync_queue_v1';

  function readPendingSyncQueue() {
    try {
      const raw = localStorage.getItem(PENDING_SYNC_QUEUE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(function (x) { return x && typeof x === 'object' && x.ownerUserId; }) : [];
    } catch (e) {
      return [];
    }
  }

  function writePendingSyncQueue(arr) {
    try {
      const clean = Array.isArray(arr) ? arr : [];
      localStorage.setItem(PENDING_SYNC_QUEUE_KEY, JSON.stringify(clean));
    } catch (e) { /* ignore quota */ }
  }

  function maskEmailHint(email) {
    const s = String(email || '').trim();
    if (!s) return '';
    const at = s.indexOf('@');
    if (at === -1) return s.slice(-4);
    const local = s.slice(0, at);
    return local + '@...';
  }

  function getCurrentQueueActor() {
    const uid = authState.session && authState.session.user ? String(authState.session.user.id || '') : '';
    const email = authState.session && authState.session.user ? String(authState.session.user.email || '') : '';
    if (!uid) return null;
    if (authState.mode === 'staff' && authState.staffAccess) {
      const sa = authState.staffAccess;
      const isMgr = Boolean(sa.is_manager === true || String(sa.role || '').toLowerCase() === 'manager');
      const dispName = String(sa.employee_name || sa.staff_name || email || 'Nhân viên').trim();
      const saEmail = String(sa.email || sa.staff_email || email || '');
      const hint = /@staff\.local$/i.test(saEmail)
        ? (sa.employee_id ? 'ID ' + String(sa.employee_id).slice(-4) : '')
        : maskEmailHint(saEmail);
      return {
        ownerUserId: uid,
        staffId: String(sa.employee_id || sa.staff_id || ''),
        role: isMgr ? 'manager' : 'staff',
        displayName: dispName,
        identityHint: hint
      };
    }
    const profName = (authState.profile && (authState.profile.full_name || authState.profile.email)) || email || 'Chủ salon';
    return {
      ownerUserId: uid,
      staffId: '',
      role: 'owner',
      displayName: String(profName).trim(),
      identityHint: maskEmailHint(email)
    };
  }

  function notifyPendingQueueChanged(meta) {
    if (typeof authState.onPendingQueueChanged === 'function') {
      try {
        authState.onPendingQueueChanged(Object.assign({}, getPendingQueueSummary(), meta || {}));
      } catch (e) { /* ignore */ }
    }
  }

  function enqueuePendingSyncItem(entry) {
    const actor = getCurrentQueueActor();
    if (!actor || !actor.ownerUserId) return;
    const e = entry || {};
    const queue = readPendingSyncQueue();
    const matchKey = [
      actor.ownerUserId,
      String(e.salonId || DEFAULT_SALON_ID),
      String(e.type || ''),
      String(e.workDate || '')
    ].join('|');

    const now = Date.now();
    let updated = false;
    const nextQueue = queue.map(function (item) {
      const k = [
        String(item.ownerUserId || ''),
        String(item.salonId || DEFAULT_SALON_ID),
        String(item.type || ''),
        String(item.workDate || '')
      ].join('|');
      if (k === matchKey) {
        updated = true;
        return Object.assign({}, item, {
          payload: e.payload,
          affectedEmpIds: Array.isArray(e.affectedEmpIds) ? e.affectedEmpIds : item.affectedEmpIds,
          lastError: String(e.lastError || item.lastError || ''),
          updatedAt: now
        });
      }
      return item;
    });
    if (!updated) {
      nextQueue.push({
        client_id: 'psq_' + now + '_' + Math.random().toString(36).slice(2, 8),
        ownerUserId: actor.ownerUserId,
        staffId: actor.staffId,
        role: actor.role,
        displayName: actor.displayName,
        identityHint: actor.identityHint,
        salonId: String(e.salonId || DEFAULT_SALON_ID),
        type: String(e.type || ''),
        workDate: String(e.workDate || ''),
        payload: e.payload,
        affectedEmpIds: Array.isArray(e.affectedEmpIds) ? e.affectedEmpIds : [],
        lastError: String(e.lastError || ''),
        createdAt: now,
        updatedAt: now
      });
    }
    writePendingSyncQueue(nextQueue);
    notifyPendingQueueChanged({ failed: true, lastError: String(e.lastError || '') });
  }

  function getPendingQueueSummary() {
    try {
      const uid = authState.session && authState.session.user ? String(authState.session.user.id || '') : '';
      const all = readPendingSyncQueue();
      const mine = [];
      const others = [];
      (Array.isArray(all) ? all : []).forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        if (uid && String(item.ownerUserId || '') === uid) {
          mine.push(item);
        } else {
          others.push(item);
        }
      });
      const lastError = mine.length ? String(mine[mine.length - 1].lastError || '') : '';
      return { mine: mine, others: others, lastError: lastError };
    } catch (e) {
      return { mine: [], others: [], lastError: '' };
    }
  }

  async function flushPendingSyncQueue(opts) {
    const o = opts || {};
    if (authState.isFlushingQueue) return { ok: false, busy: true };
    const client = getClient();
    const uid = authState.session && authState.session.user ? String(authState.session.user.id || '') : '';
    if (!client || !uid || authState.mode === 'anonymous' || authState.mode === 'offline') {
      return { ok: false, skipped: true };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const sumOff = getPendingQueueSummary();
      if (sumOff.mine.length > 0) {
        notifyPendingQueueChanged({ failed: true, lastError: 'Đang mất kết nối mạng.', manual: Boolean(o.manual) });
      }
      return { ok: false, offline: true };
    }

    const summary = getPendingQueueSummary();
    if (!summary.mine.length) {
      return { ok: true, flushed: 0 };
    }

    authState.isFlushingQueue = true;
    let flushedCount = 0;
    let lastErrMsg = '';
    try {
      for (let i = 0; i < summary.mine.length; i++) {
        const item = summary.mine[i];
        let itemOk = false;
        let itemErr = '';
        try {
          if (item.type === 'owner_settings' && authState.mode === 'owner') {
            const ownerId = getEffectiveOwnerId();
            const res = await upsertUserSettings(client, ownerId, item.payload, item.salonId || DEFAULT_SALON_ID);
            if (!res || !res.error) itemOk = true;
            else itemErr = res.error.message || 'Lỗi đồng bộ cài đặt.';
          } else if (item.type === 'owner_daily' && authState.mode === 'owner') {
            const ownerId = getEffectiveOwnerId();
            const res = await upsertDailyRecord(client, ownerId, item.workDate, item.payload, item.salonId || DEFAULT_SALON_ID, item.affectedEmpIds);
            if (!res || !res.error) itemOk = true;
            else itemErr = res.error.message || 'Lỗi đồng bộ ngày ' + item.workDate;
          } else if (item.type === 'manager_daily' && authState.mode === 'staff' && authState.staffAccess && authState.staffAccess.is_manager) {
            const rpcRes = await client.rpc('save_manager_today_daily', {
              p_work_date: item.workDate,
              p_payload: item.payload || {},
              p_affected_employee_ids: Array.isArray(item.affectedEmpIds) && item.affectedEmpIds.length ? item.affectedEmpIds : null
            });
            if (rpcRes && !rpcRes.error && rpcRes.data && rpcRes.data.ok === true) {
              itemOk = true;
            } else {
              itemErr = (rpcRes && rpcRes.error && rpcRes.error.message) || (rpcRes && rpcRes.data && rpcRes.data.error) || 'Lỗi đồng bộ dữ liệu Quản lý.';
            }
          } else if (item.type === 'manager_tip' && authState.mode === 'staff' && authState.staffAccess && authState.staffAccess.is_manager) {
            const res = await client.rpc('save_manager_tip_payments', { p_emp_tip_payments: item.payload || {} });
            if (res && !res.error && res.data && res.data.ok === true) itemOk = true;
            else itemErr = (res && res.error && res.error.message) || 'Lỗi đồng bộ Trả tip.';
          } else if (item.type === 'staff_day' && authState.mode === 'staff') {
            const res = await client.functions.invoke('staff-payroll-data', {
              body: { action: 'save_staff_day', workDate: item.workDate, staffDayEntry: item.payload }
            });
            if (res && !res.error && res.data && res.data.ok === true) itemOk = true;
            else itemErr = (res && res.data && res.data.error) || (res && res.error && res.error.message) || 'Lỗi đồng bộ sổ ngày.';
          } else {
            itemErr = 'Không khớp quyền tài khoản hiện tại.';
          }
        } catch (ex) {
          itemErr = (ex && ex.message) || 'Lỗi kết nối máy chủ.';
        }

        const latestQueue = readPendingSyncQueue();
        if (itemOk) {
          flushedCount++;
          writePendingSyncQueue(latestQueue.filter(function (q) { return q.client_id !== item.client_id; }));
        } else {
          lastErrMsg = itemErr;
          writePendingSyncQueue(latestQueue.map(function (q) {
            return q.client_id === item.client_id ? Object.assign({}, q, { lastError: itemErr, updatedAt: Date.now() }) : q;
          }));
        }
      }
    } finally {
      authState.isFlushingQueue = false;
    }

    const after = getPendingQueueSummary();
    if (after.mine.length === 0 && flushedCount > 0) {
      if (typeof utils !== 'undefined' && utils.showToast) {
        utils.showToast('Đã cập nhật xong dữ liệu', 'success');
      }
      notifyPendingQueueChanged({ failed: false, flushedAll: true });
      return { ok: true, flushed: flushedCount };
    }
    if (after.mine.length > 0) {
      notifyPendingSyncFailureOrChange: notifyPendingQueueChanged({ failed: true, lastError: lastErrMsg || after.lastError, manual: Boolean(o.manual) });
    }
    return { ok: after.mine.length === 0, flushed: flushedCount, remaining: after.mine.length, lastError: lastErrMsg };
  }

  async function flushPendingSync(st) {
    if (isReadOnlyInspect()) return;
    const client = getClient();
    const userId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId();
    const targetState = st || authState.latestStateToSync;
    if (!client || !userId || !salonId || !targetState || authState.mode !== 'owner' || authState.cloudLoadFailed) return;

    if (authState.syncInFlight || authState.pushInFlight) {
      authState.syncAgain = true;
      return;
    }

    authState.syncInFlight = true;
    try {
      if (authState.pendingSettings) {
        const settingsPayload = extractSettingsPayload(targetState);
        const res = await upsertUserSettings(client, userId, settingsPayload, salonId);
        if (!res.error) {
          authState.pendingSettings = false;
          authState.lastSyncedSettingsJson = JSON.stringify(settingsPayload);
          if ((authState.isAdmin || authState.isMultiSalonOwner) && !authState.inspectingOwner && targetState && targetState.settings && targetState.settings.appName) {
            const matched = (authState.adminSalons || []).find(function (s) { return s && s.id === salonId; });
            if (matched && matched.name !== targetState.settings.appName) {
              matched.name = targetState.settings.appName;
              saveAdminSalons(userId, authState.adminSalons);
            }
          }
        } else {
          enqueuePendingSyncItem({
            salonId: salonId,
            type: 'owner_settings',
            workDate: '',
            payload: settingsPayload,
            lastError: (res.error && res.error.message) || 'Lỗi đồng bộ cài đặt.'
          });
          notifySyncError('cài đặt', res.error);
        }
      }

      const datesToSync = Array.from(
        new Set(Array.from(authState.pendingDates).map(normalizeWorkDateKey).filter(Boolean))
      );
      for (let i = 0; i < datesToSync.length; i++) {
        const d = datesToSync[i];
        const payload = extractDayPayload(targetState, d);
        const affectedEmpIds = consumePendingAffectedEmployees(d);
        authState.lastSavedAtByDate[d] = Date.now();
        const res = await upsertDailyRecord(client, userId, d, payload, salonId, affectedEmpIds);
        if (!res.error) {
          authState.pendingDates.delete(d);
          authState.lastSavedAtByDate[d] = Date.now();
          if (res.deleted) {
            delete authState.lastSyncedDatesJson[d];
          } else {
            authState.lastSyncedDatesJson[d] = JSON.stringify(payload);
          }
        } else {
          enqueuePendingSyncItem({
            salonId: salonId,
            type: 'owner_daily',
            workDate: d,
            payload: payload,
            affectedEmpIds: affectedEmpIds,
            lastError: (res.error && res.error.message) || 'Lỗi đồng bộ ngày ' + d
          });
          notifySyncError('ngày ' + d, res.error);
        }
      }
    } finally {
      authState.syncInFlight = false;
      if (authState.syncAgain) {
        authState.syncAgain = false;
        if (authState.pendingSettings || authState.pendingDates.size > 0) {
          flushPendingSync(authState.latestStateToSync || targetState);
        }
      }
    }
  }

  async function resetCurrentSalonData(freshState) {
    if (isReadOnlyInspect()) {
      return { ok: false, error: 'Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để thao tác.' };
    }
    const client = getClient();
    const userId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId();
    if (!client || !userId || !salonId || authState.mode !== 'owner') {
      return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ tiệm.' };
    }
    try {
      clearTimeout(authState.syncTimer);
      authState.pendingDates.clear();
      authState.pendingSettings = false;

      const delRes = await client
        .from('daily_records')
        .delete()
        .eq('user_id', userId)
        .eq('salon_id', salonId);
      if (delRes && delRes.error) {
        console.error('resetCurrentSalonData delete daily_records error:', delRes.error);
      }

      // Revoke/delete all staff & manager accounts belonging to this salon (never touch Owner or Super Admin)
      const ownerEmail = normalizeEmail(authState.session && authState.session.user ? authState.session.user.email : '');
      try {
        let saQuery = client.from('staff_access').select('*').eq('salon_owner_id', userId);
        if (salonId && salonId !== DEFAULT_SALON_ID) {
          saQuery = saQuery.eq('salon_id', salonId);
        }
        const saListRes = await saQuery;
        const saRows = Array.isArray(saListRes && saListRes.data) ? saListRes.data : [];
        for (let i = 0; i < saRows.length; i++) {
          const row = saRows[i];
          if (!row) continue;
          const rowSalonId = String(row.salon_id || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
          if (salonId && rowSalonId !== salonId) continue;
          const rowEmail = normalizeEmail(row.email || row.staff_email || '');
          if (rowEmail === PRIMARY_ADMIN_EMAIL || (ownerEmail && rowEmail === ownerEmail)) continue;
          try {
            await deleteStaffAccount({
              id: row.id || '',
              email: rowEmail,
              salonId: rowSalonId,
              salonOwnerId: userId,
              employeeId: row.employee_id || ''
            });
          } catch (delStaffErr) { /* best-effort */ }
        }
        // Ensure no staff_access rows remain for this salon
        await client
          .from('staff_access')
          .delete()
          .eq('salon_owner_id', userId)
          .eq('salon_id', salonId);
      } catch (saCleanupErr) {
        console.error('resetCurrentSalonData cleanup staff_access error:', saCleanupErr);
      }

      authState.ownerStaffList = [];
      authState.ownerStaffByEmpId = {};
      authState.ownerStaffCodeByEmpId = {};
      authState.ownerStaffAvatarByEmpId = {};
      if (Array.isArray(authState.adminStaffAccounts)) {
        authState.adminStaffAccounts = authState.adminStaffAccounts.filter(function (row) {
          if (!row) return false;
          const rOwner = String(row.salon_owner_id || '');
          const rSalon = String(row.salon_id || DEFAULT_SALON_ID);
          return !(rOwner === userId && rSalon === salonId);
        });
      }
      try { localStorage.removeItem('so_luong_staff_mascots_cache_v1'); } catch (e) { /* ignore */ }

      const base = freshState || storage.createDefaultState();
      base.settings = base.settings || {};
      base.settings.appName = 'Salon của tôi';
      if ('name' in base.settings) delete base.settings.name;
      base.meta = base.meta || {};
      base.meta.cleanResetVersion = CLEAN_RESET_VERSION;
      setCachedSalonName(salonId, 'Salon của tôi');

      if (authState.inspectingOwner) {
        authState.inspectingOwner.salonName = 'Salon của tôi';
        if (Array.isArray(authState.inspectingOwner.salons)) {
          authState.inspectingOwner.salons.forEach(function (s) {
            if (s && s.id === salonId) s.name = 'Salon của tôi';
          });
        }
        const adminUid = authState.session && authState.session.user ? authState.session.user.id : '';
        if (adminUid) saveInspectSession(adminUid, authState.inspectingOwner);
      }
      if (Array.isArray(authState.adminSalons)) {
        let changedAdminSalon = false;
        authState.adminSalons.forEach(function (s) {
          if (s && s.id === salonId && s.name !== 'Salon của tôi') {
            s.name = 'Salon của tôi';
            changedAdminSalon = true;
          }
        });
        if (changedAdminSalon && !authState.inspectingOwner && (authState.isAdmin || authState.isMultiSalonOwner)) {
          try { await saveAdminSalons(userId, authState.adminSalons); } catch (e) { /* ignore */ }
        }
      }

      const settingsPayload = extractSettingsPayload(base);
      const sRes = await upsertUserSettings(client, userId, settingsPayload, salonId);
      if (sRes && sRes.error) {
        notifySyncError('đặt lại dữ liệu', sRes.error);
        return { ok: false, error: sRes.error.message };
      }

      authState.lastSyncedDatesJson = {};
      authState.lastSyncedSettingsJson = JSON.stringify(settingsPayload);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  let lockPollTimer = null;

  function cleanupProfileRealtime() {
    if (lockPollTimer !== null) {
      clearInterval(lockPollTimer);
      lockPollTimer = null;
    }
    const client = getClient();
    if (!client) return;
    if (authState.profileChannel) {
      try { client.removeChannel(authState.profileChannel); } catch (e) { /* ignore */ }
      authState.profileChannel = null;
    }
  }

  function cleanupRealtime() {
    if (authState.staffPollTimer) {
      clearInterval(authState.staffPollTimer);
      authState.staffPollTimer = null;
    }
    if (authState.staffSettingsTimer) {
      clearTimeout(authState.staffSettingsTimer);
      authState.staffSettingsTimer = null;
    }
    authState.staffRealtimeConnected = false;
    if (authState.ownerPollTimer) {
      clearInterval(authState.ownerPollTimer);
      authState.ownerPollTimer = null;
    }
    if (authState.staffSettingsTimer) {
      clearTimeout(authState.staffSettingsTimer);
      authState.staffSettingsTimer = null;
    }
    if (authState.resumeSyncTimer) {
      clearTimeout(authState.resumeSyncTimer);
      authState.resumeSyncTimer = null;
    }
    authState.ownerRealtimeConnected = false;
    authState.staffRealtimeConnected = false;
    const client = getClient();
    if (!client) return;
    if (authState.realtimeChannel) {
      try { client.removeChannel(authState.realtimeChannel); } catch (e) { /* ignore */ }
      authState.realtimeChannel = null;
    }
    if (authState.staffChannel) {
      try { client.removeChannel(authState.staffChannel); } catch (e) { /* ignore */ }
      authState.staffChannel = null;
    }
    if (authState.staffSettingsChannel) {
      try { client.removeChannel(authState.staffSettingsChannel); } catch (e) { /* ignore */ }
      authState.staffSettingsChannel = null;
    }
  }

  async function forceSignOutWithMessage(message) {
    authState.manualSignOut = true;
    try {
      const client = getClient();
      const prevUid = authState.session && authState.session.user ? authState.session.user.id : '';
      clearTimeout(authState.syncTimer);
      authState.pendingDates.clear();
      authState.pendingSettings = false;
      cleanupRealtime();
      cleanupProfileRealtime();
      clearInspectSession(prevUid);
      authState.mode = 'anonymous';
      authState.session = null;
      authState.profile = null;
      authState.staffAccess = null;
      authState.isAdmin = false;
      authState.isMultiSalonOwner = false;
      authState.isTrial = false;
      authState.trialStartedAt = '';
      authState.trialEndsAt = '';
      authState.accountStatus = 'anonymous';
      authState.salonLimit = 1;
      authState.adminView = 'salon';
      authState.activeSalonId = DEFAULT_SALON_ID;
      authState.adminSalons = [];
      authState.salonNetIncomes = {};
      authState.ownerSalonMetaMap = {};
      authState.inspectingOwner = null;
      authState.sharedAdminOwnerId = '';
      authState.forcedLogoutMessage = String(message || '');
      clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true });
      authState.profileSessionVersion = null;
      authState.wasApprovedOwner = false;
      try {
        if (typeof sessionStorage !== 'undefined') {
          Object.keys(sessionStorage).forEach(function (k) {
            if (k.indexOf('so_luong_') === 0) sessionStorage.removeItem(k);
          });
        }
      } catch (e) { /* ignore */ }
      if (client) {
        try { await client.auth.signOut(); } catch (e) { /* ignore */ }
      }
      try {
        Object.keys(localStorage).forEach(function (k) {
          if (/^sb-.*-auth-token/i.test(k) || /^supabase\.auth\./i.test(k) || k === ROLE_CACHE_KEY) {
            localStorage.removeItem(k);
          }
        });
      } catch (e) { /* ignore */ }
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    } catch (e) { /* ignore */ }
  }

  function enforceAccountLocked() {
    forceSignOutWithMessage('Tài khoản của bạn đang bị tạm khóa.');
  }

  function enforceTrialExpired() {
    if (authState.isAdmin || !authState.isTrial) return;
    forceSignOutWithMessage('Thời gian dùng thử đã kết thúc. Vui lòng chờ kích hoạt hoặc liên hệ quản trị viên.');
  }

  async function checkOwnerLockStatus() {
    try {
      const client = getClient();
      const uid = authState.session && authState.session.user ? authState.session.user.id : '';
      const email = normalizeEmail(authState.session && authState.session.user && authState.session.user.email);
      if (!client || !uid || email === PRIMARY_ADMIN_EMAIL) return false;
      if (authState.mode !== 'owner' && authState.mode !== 'pending') return false;
      let res = await client
        .from('profiles')
        .select('is_locked, is_approved, role, trial_started_at, trial_ends_at, session_version, revoked_at')
        .eq('id', uid)
        .maybeSingle();
      if (res && res.error && /session_version|revoked_at/i.test(res.error.message || '')) {
        res = await client
          .from('profiles')
          .select('is_locked, is_approved, role, trial_started_at, trial_ends_at')
          .eq('id', uid)
          .maybeSingle();
      }
      if (res && !res.error && res.data) {
        const versionBumped =
          authState.profileSessionVersion !== null &&
          res.data.session_version !== undefined &&
          res.data.session_version !== null &&
          Number(res.data.session_version) > authState.profileSessionVersion;
        const wasDeactivated = Boolean(authState.wasApprovedOwner && res.data.is_approved === false);
        if (res.data.is_locked === true || wasDeactivated || versionBumped) {
          enforceAccountLocked();
          return true;
        }
        if (authState.profile) {
          authState.profile.is_locked = Boolean(res.data.is_locked);
          if (res.data.is_approved !== undefined) authState.profile.is_approved = res.data.is_approved;
          if (res.data.trial_started_at) authState.profile.trial_started_at = res.data.trial_started_at;
          if (res.data.trial_ends_at) authState.profile.trial_ends_at = res.data.trial_ends_at;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function subscribeOwnerProfileRealtime(ownerUserId) {
    try {
      const client = getClient();
      if (!client || !ownerUserId) return;
      cleanupProfileRealtime();
      authState.profileChannel = client
        .channel('account-security-' + ownerUserId)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'profiles', filter: 'id=eq.' + ownerUserId },
          function (payload) {
            const row = payload && payload.new ? payload.new : null;
            if (!row) return;
            const em = normalizeEmail(row.email || (authState.session && authState.session.user && authState.session.user.email));
            const versionBumped =
              authState.profileSessionVersion !== null &&
              row.session_version !== undefined &&
              row.session_version !== null &&
              Number(row.session_version) > authState.profileSessionVersion;
            const wasDeactivated = Boolean(authState.wasApprovedOwner && row.is_approved === false);
            if (em !== PRIMARY_ADMIN_EMAIL && (row.is_locked === true || wasDeactivated || versionBumped)) {
              enforceAccountLocked();
            }
          }
        )
        .on('broadcast', { event: 'force_logout' }, function (msg) {
          const pl = msg && msg.payload ? msg.payload : null;
          if (!pl || pl.locked !== false) {
            enforceAccountLocked();
          }
        })
        .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance_logs', filter: 'salon_owner_id=eq.' + ownerUserId },
        function (payload) {
          const row = (payload && (payload.new || payload.old)) || null;
          if (row && row.salon_id && row.salon_id !== sid) return;
          if (typeof authState.onAttendanceChanged === 'function') {
            authState.onAttendanceChanged(payload);
          }
        }
      )
      .on('broadcast', { event: 'manager_daily_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.workDate || !pl.data) return;
        const incomingTs = Number(pl.ts) || 0;
        const prevTs = (authState.lastBroadcastTsByDate && authState.lastBroadcastTsByDate[pl.workDate]) || 0;
        if (incomingTs && prevTs && incomingTs < prevTs) return;
        if (incomingTs) authState.lastBroadcastTsByDate[pl.workDate] = incomingTs;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          applyDayPayloadToState(st, pl.workDate, pl.data);
          authState.lastSyncedDatesJson[pl.workDate] = JSON.stringify(pl.data);
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .on('broadcast', { event: 'manager_tip_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.empTipPayments) return;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          st.empTipPayments = pl.empTipPayments;
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .subscribe();

      lockPollTimer = setInterval(function () {
        if (authState.inspectingOwner) return;
        checkOwnerLockStatus();
      }, 15000);
    } catch (e) { /* ignore */ }
  }

  async function refreshOwnerStateSilently(getStateFn) {
    if (
      authState.mode !== 'owner' ||
      authState.inspectingOwner ||
      authState.cloudLoadFailed ||
      authState.syncInFlight ||
      authState.pushInFlight ||
      authState.ownerRefreshInFlight ||
      authState.pendingSettings ||
      (authState.pendingDates && authState.pendingDates.size > 0)
    ) {
      return false;
    }
    const ownerUserId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId();
    if (!ownerUserId || !salonId) return false;
    authState.ownerRefreshInFlight = true;
    try {
      const curState = getStateFn ? getStateFn() : storage.loadState();
      const prevSettingsJson = authState.lastSyncedSettingsJson || '';
      const prevDatesJsonStr = JSON.stringify(authState.lastSyncedDatesJson || {});
      const cloudRes = await fetchCloudStateForOwner(ownerUserId, curState, salonId);
      if (!cloudRes || !cloudRes.hasCloudData || !cloudRes.state) return false;
      const nextSettingsJson = authState.lastSyncedSettingsJson || '';
      const nextDatesJsonStr = JSON.stringify(authState.lastSyncedDatesJson || {});
      if (prevSettingsJson === nextSettingsJson && prevDatesJsonStr === nextDatesJsonStr) {
        return false;
      }
      if (cloudRes.state.settings && cloudRes.state.settings.appName) {
        setCachedSalonName(salonId, cloudRes.state.settings.appName);
      }
      authState.applyingRemote = true;
      try {
        storage.saveStateRaw(cloudRes.state);
        if (typeof authState.onStateReplaced === 'function') {
          authState.onStateReplaced(cloudRes.state);
        }
      } finally {
        authState.applyingRemote = false;
      }
      return true;
    } catch (e) {
      return false;
    } finally {
      authState.ownerRefreshInFlight = false;
    }
  }

  function subscribeOwnerDataRealtime(ownerUserId, getStateFn, salonId) {
    const client = getClient();
    const sid = salonId || DEFAULT_SALON_ID;
    if (!client || !ownerUserId) return;
    if (authState.realtimeChannel) {
      try { client.removeChannel(authState.realtimeChannel); } catch (e) { /* ignore */ }
    }
    if (authState.ownerPollTimer) {
      clearInterval(authState.ownerPollTimer);
      authState.ownerPollTimer = null;
    }
    authState.ownerRealtimeConnected = false;

    authState.realtimeChannel = client
      .channel('salon-sync-' + ownerUserId + '-' + sid)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_records', filter: 'user_id=eq.' + ownerUserId },
        function (payload) {
          const row = payload.new || payload.old;
          if (!row || !row.work_date) return;
          if ((row.salon_id || DEFAULT_SALON_ID) !== sid) return;
          if (authState.pushInFlight || (authState.pendingDates && authState.pendingDates.has(row.work_date))) return;
          const lastSaved = (authState.lastSavedAtByDate && authState.lastSavedAtByDate[row.work_date]) || 0;
          if (Date.now() - lastSaved < 2500) return;
          const st = getStateFn ? getStateFn() : storage.loadState();
          const dPayload =
            payload.eventType === 'DELETE'
              ? {}
              : getRowJson(payload.new, ['data', 'record_data', 'payload']) || {};
          const incomingStr = JSON.stringify(dPayload);
          if (authState.lastSyncedDatesJson[row.work_date] === incomingStr) return;
          const lastBcTs = (authState.lastBroadcastTsByDate && authState.lastBroadcastTsByDate[row.work_date]) || 0;
          if (Date.now() - lastBcTs < 2500 && (!Array.isArray(dPayload.dailyEntries) || dPayload.dailyEntries.length === 0)) {
            return;
          }

          authState.applyingRemote = true;
          try {
            applyDayPayloadToState(st, row.work_date, dPayload);
            authState.lastSyncedDatesJson[row.work_date] = incomingStr;
            storage.saveStateRaw(st);
            if (typeof authState.onStateReplaced === 'function') {
              authState.onStateReplaced(st);
            }
          } finally {
            authState.applyingRemote = false;
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_settings', filter: 'user_id=eq.' + ownerUserId },
        function (payload) {
          if (!payload.new) return;
          if ((payload.new.salon_id || DEFAULT_SALON_ID) !== sid) return;
          const sPayload = getRowJson(payload.new, ['data', 'settings_data', 'settings', 'payload']);
          if (!sPayload) return;
          const incomingStr = JSON.stringify(sPayload);
          if (authState.lastSyncedSettingsJson === incomingStr) return;

          const st = getStateFn ? getStateFn() : storage.loadState();
          authState.applyingRemote = true;
          try {
            applySettingsPayloadToState(st, sPayload);
            authState.lastSyncedSettingsJson = incomingStr;
            storage.saveStateRaw(st);
            if (typeof authState.onStateReplaced === 'function') {
              authState.onStateReplaced(st);
            }
          } finally {
            authState.applyingRemote = false;
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance_logs', filter: 'salon_owner_id=eq.' + ownerUserId },
        function (payload) {
          const row = (payload && (payload.new || payload.old)) || null;
          if (row && row.salon_id && row.salon_id !== sid) return;
          if (typeof authState.onAttendanceChanged === 'function') {
            authState.onAttendanceChanged(payload);
          }
        }
      )
      .on('broadcast', { event: 'manager_daily_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.workDate || !pl.data) return;
        const incomingTs = Number(pl.ts) || 0;
        const prevTs = (authState.lastBroadcastTsByDate && authState.lastBroadcastTsByDate[pl.workDate]) || 0;
        if (incomingTs && prevTs && incomingTs < prevTs) return;
        if (incomingTs) authState.lastBroadcastTsByDate[pl.workDate] = incomingTs;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          applyDayPayloadToState(st, pl.workDate, pl.data);
          authState.lastSyncedDatesJson[pl.workDate] = JSON.stringify(pl.data);
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .on('broadcast', { event: 'manager_tip_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.empTipPayments) return;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          st.empTipPayments = pl.empTipPayments;
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .subscribe(function (status) {
        authState.ownerRealtimeConnected = status === 'SUBSCRIBED';
      });

    authState.ownerPollTimer = setInterval(function () {
      if (authState.mode !== 'owner' || authState.inspectingOwner) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (authState.ownerRealtimeConnected) return;
      refreshOwnerStateSilently(getStateFn);
    }, 25000);
  }

  async function handleStaffCodeVersionChanged() {
    const client = getClient();
    cleanupRealtime();
    clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true });
    authState.forcedLogoutMessage =
      'Mã đăng nhập đã được thay đổi, vui lòng liên hệ quản lý để nhận mã mới';
    authState.mode = 'anonymous';
    authState.session = null;
    authState.staffAccess = null;
    if (client) {
      try { await client.auth.signOut(); } catch (e) { /* ignore */ }
    }
    if (typeof authState.onAuthChanged === 'function') {
      authState.onAuthChanged(authState);
    }
  }

  function subscribeStaffAccessRealtime(staffRow) {
    const client = getClient();
    if (!client || !staffRow || !staffRow.email) return;
    if (authState.staffChannel) {
      try { client.removeChannel(authState.staffChannel); } catch (e) { /* ignore */ }
    }
    if (authState.staffSettingsChannel) {
      try { client.removeChannel(authState.staffSettingsChannel); } catch (e) { /* ignore */ }
    }
    if (authState.staffPollTimer) {
      clearInterval(authState.staffPollTimer);
      authState.staffPollTimer = null;
    }
    if (authState.staffSettingsTimer) {
      clearTimeout(authState.staffSettingsTimer);
      authState.staffSettingsTimer = null;
    }
    authState.staffRealtimeConnected = false;
    const filterExpr = staffRow.id
      ? 'id=eq.' + staffRow.id
      : 'email=eq.' + normalizeEmail(staffRow.email);
    const staffOwnerId = String(staffRow.salon_owner_id || '').trim();
    const staffSalonId = String(staffRow.salon_id || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
    const staffEmpId = String(staffRow.employee_id || staffRow.staff_id || '').trim();

    const applyRealtimeStaffManagerState = function (nextMgr) {
      const prevMgr = Boolean(
        authState.staffAccess &&
        (authState.staffAccess.is_manager === true || String(authState.staffAccess.role || '').trim().toLowerCase() === 'manager')
      );
      if (authState.staffAccess) {
        authState.staffAccess.is_manager = Boolean(nextMgr);
        authState.staffAccess.role = nextMgr ? 'manager' : 'staff';
      }
      const uid = authState.session && authState.session.user ? authState.session.user.id : '';
      if (uid && authState.staffAccess) {
        const sa = authState.staffAccess;
        writeRoleCache(uid, {
          role: 'staff',
          staffDataLoaded: readRoleCacheFlag(uid),
          staffAccess: {
            email: sa.email || '',
            salon_owner_id: sa.salon_owner_id || '',
            salon_id: sa.salon_id || DEFAULT_SALON_ID,
            employee_id: sa.employee_id || '',
            employee_name: sa.employee_name || sa.staff_name || '',
            is_manager: Boolean(nextMgr),
            code_version: Number(sa.code_version) || 1
          }
        });
      }
      if (nextMgr !== prevMgr) {
        if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
        loadStaffStateFromServer();
      }
    };

    let channel = client
      .channel('staff-access-' + (staffRow.id || normalizeEmail(staffRow.email)))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'staff_access', filter: filterExpr },
        function (payload) {
          const updated = payload && payload.new ? payload.new : null;
          if (!updated) return;
          const serverVer = Number(updated.code_version) || 0;
          if (authState.initialCodeVersion > 0 && serverVer > authState.initialCodeVersion) {
            handleStaffCodeVersionChanged();
            return;
          }
          const nextMgr = Boolean(
            updated.is_manager === true || String(updated.role || '').trim().toLowerCase() === 'manager'
          );
          applyRealtimeStaffManagerState(nextMgr);
        }
      );

    if (staffOwnerId) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance_logs', filter: 'salon_owner_id=eq.' + staffOwnerId },
        function (payload) {
          const row = (payload && (payload.new || payload.old)) || null;
          if (row && row.salon_id && row.salon_id !== staffSalonId) return;
          if (typeof authState.onAttendanceChanged === 'function') {
            authState.onAttendanceChanged(payload);
          }
        }
      );

      const scheduleStaffSettingsReload = function () {
        if (authState.mode !== 'staff') return;
        clearTimeout(authState.staffSettingsTimer);
        authState.staffSettingsTimer = setTimeout(function () {
          loadStaffStateFromServer();
        }, 250);
      };

      authState.staffSettingsChannel = client
        .channel('salon-settings-' + staffOwnerId + '-' + staffSalonId)
        .on('broadcast', { event: 'settings_updated' }, function () {
          scheduleStaffSettingsReload();
        })
        .on('broadcast', { event: 'staff_role_updated' }, function (msg) {
          const pl = msg && msg.payload ? msg.payload : null;
          if (!pl) return;
          if (pl.employeeId && staffEmpId && String(pl.employeeId) !== staffEmpId) return;
          applyRealtimeStaffManagerState(Boolean(pl.isManager === true));
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'user_settings', filter: 'user_id=eq.' + staffOwnerId },
          function (payload) {
            const row = (payload && (payload.new || payload.old)) || null;
            if (row && (row.salon_id || DEFAULT_SALON_ID) !== staffSalonId) return;
            scheduleStaffSettingsReload();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'daily_records', filter: 'user_id=eq.' + staffOwnerId },
          function (payload) {
            const row = (payload && (payload.new || payload.old)) || null;
            if (row && (row.salon_id || DEFAULT_SALON_ID) !== staffSalonId) return;
            const isMgrLive = Boolean(
              authState.staffAccess &&
              (authState.staffAccess.is_manager === true || String(authState.staffAccess.role || '').trim().toLowerCase() === 'manager')
            );
            if (
              isMgrLive &&
              row &&
              row.work_date === utils.todayISO() &&
              (authState.managerSaveInFlight || Date.now() - (authState.lastManagerSaveTs || 0) < 2500)
            ) {
              return;
            }
            scheduleStaffSettingsReload();
          }
        )
        .on('broadcast', { event: 'manager_daily_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.workDate || !pl.data) return;
        const incomingTs = Number(pl.ts) || 0;
        const prevTs = (authState.lastBroadcastTsByDate && authState.lastBroadcastTsByDate[pl.workDate]) || 0;
        if (incomingTs && prevTs && incomingTs < prevTs) return;
        if (incomingTs && authState.lastManagerSaveTs && incomingTs <= authState.lastManagerSaveTs) return;
        if (incomingTs) authState.lastBroadcastTsByDate[pl.workDate] = incomingTs;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          applyDayPayloadToState(st, pl.workDate, pl.data);
          authState.lastSyncedDatesJson[pl.workDate] = JSON.stringify(pl.data);
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .on('broadcast', { event: 'manager_tip_updated' }, function (msg) {
        const pl = msg && msg.payload ? msg.payload : null;
        if (!pl || !pl.empTipPayments) return;
        const st = getStateFn ? getStateFn() : storage.loadState();
        authState.applyingRemote = true;
        try {
          st.empTipPayments = pl.empTipPayments;
          storage.saveStateRaw(st);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(st);
          }
        } finally {
          authState.applyingRemote = false;
        }
      })
      .subscribe(function (status) {
        authState.staffRealtimeConnected = status === 'SUBSCRIBED';
      });

      authState.staffPollTimer = setInterval(function () {
        if (authState.mode !== 'staff') return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (authState.staffRealtimeConnected && Date.now() - (authState.lastStaffSyncAt || 0) < 60000) return;
        loadStaffStateFromServer();
      }, 20000);
    }

    authState.staffChannel = channel.subscribe();
  }

  // ---- Verified-role cache (used ONLY when the server cannot be reached to re-verify the role) ----
  const ROLE_CACHE_KEY = 'so_luong_verified_role_v1';

  function writeRoleCache(uid, data) {
    try {
      localStorage.setItem(
        ROLE_CACHE_KEY,
        JSON.stringify(Object.assign({ uid: uid, ts: Date.now() }, data || {}))
      );
    } catch (e) { /* ignore */ }
  }

  function readRoleCache(uid) {
    try {
      const raw = localStorage.getItem(ROLE_CACHE_KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && o.uid && o.uid === uid ? o : null;
    } catch (e) {
      return null;
    }
  }

  function readRoleCacheFlag(uid) {
    const c = readRoleCache(uid);
    return Boolean(c && c.role === 'staff' && c.staffDataLoaded === true && getDataOwnerUserId() === uid);
  }

  // Role could not be verified online (network/RLS/server error). Never guess, never sign out, never open
  // the owner UI for an unverified account: reuse the last role verified for THIS user id, else stay gated.
  function applyUnverifiedFallback(session, email) {
    const uid = session && session.user ? session.user.id : '';
    const cached = uid ? readRoleCache(uid) : null;
    // Local payroll data may be reused offline ONLY if it was stored for THIS user id (data-owner marker)
    // AND a verified role for this same user id exists and matches.
    const dataOwner = getDataOwnerUserId();
    const dataMatchesUser = Boolean(uid) && dataOwner === uid;
    authState.offlineFallback = true;
    authState.profile = null;
    authState.isAdmin = false;

    if (
      dataMatchesUser &&
      cached &&
      cached.role === 'staff' &&
      cached.staffDataLoaded === true &&
      cached.staffAccess &&
      cached.staffAccess.employee_id
    ) {
      authState.mode = 'staff';
      authState.staffAccess = cached.staffAccess;
      authState.activeSalonId = cached.staffAccess.salon_id || DEFAULT_SALON_ID;
      authState.initialCodeVersion = Number(cached.staffAccess.code_version) || 1;
      authState.forcedLogoutMessage = '';
    } else if (dataMatchesUser && cached && cached.role === 'owner') {
      authState.mode = 'owner';
      authState.profile = { id: uid, email: email || '', is_approved: true, role: 'user' };
      authState.adminView = 'salon';
      authState.activeSalonId = DEFAULT_SALON_ID;
      authState.adminSalons = [];
      authState.forcedLogoutMessage = '';
    } else {
      // Cannot prove the local cache belongs to this user + role: LOCK. Never render old data.
      // Wipe it when it clearly belongs to someone else, or when a staff account has no staff-specific cache.
      if ((dataOwner && dataOwner !== uid) || (cached && cached.role === 'staff')) {
        clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: uid });
      }
      authState.mode = 'anonymous';
      authState.forcedLogoutMessage =
        'Không thể xác thực quyền truy cập (mất kết nối hoặc lỗi máy chủ). Hãy bật mạng — ứng dụng sẽ tự thử lại.';
    }
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
  }

  async function formatEdgeFunctionError(fnName, err) {
    const errObj = err || {};
    const errName = String(errObj.name || '');
    const rawMsg = String(errObj.message || errObj || 'Lỗi gọi Edge Function.');
    let status = 0;
    let detailMsg = '';
    let detailReason = '';

    try {
      const ctx = errObj.context;
      if (ctx && typeof ctx.status === 'number') {
        status = ctx.status;
      }
      if (ctx && typeof ctx.clone === 'function') {
        const cloned = ctx.clone();
        const text = await cloned.text();
        if (text) {
          try {
            const parsed = JSON.parse(text);
            detailMsg = String((parsed && (parsed.error || parsed.message)) || text);
            detailReason = String((parsed && parsed.reason) || '');
          } catch (e) {
            detailMsg = text;
          }
        }
      }
    } catch (e) { /* ignore context read error */ }

    console.error('[EdgeFunction:' + fnName + ']', {
      functionName: fnName,
      errorName: errName,
      status: status || null,
      reason: detailReason || null,
      message: rawMsg,
      detail: detailMsg || null
    });

    const isNotDeployedOrBlocked =
      status === 404 ||
      errName === 'FunctionsRelayError' ||
      /Failed to send a request to the Edge Function/i.test(rawMsg);

    if (isNotDeployedOrBlocked) {
      return (
        'Không kết nối được Edge Function "' +
        fnName +
        '"' +
        (status ? ' (HTTP ' + status + ')' : '') +
        '. Có thể hàm chưa được deploy hoặc bị chặn CORS. Chạy lệnh: supabase functions deploy ' +
        fnName
      );
    }

    if (detailMsg) {
      return (status ? '[HTTP ' + status + '] ' : '') + detailMsg;
    }
    return (status ? '[HTTP ' + status + '] ' : '') + rawMsg;
  }

  async function saveStaffMascot(mascot) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_mascot',
          mascot: String(mascot || '').trim().toLowerCase()
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không lưu được linh thú.' };
      }
      if (!('mascot' in data)) {
        return {
          ok: false,
          error: 'Edge Function staff-payroll-data trên Supabase chưa được deploy bản mới (chưa lưu mascot vào DB).'
        };
      }
      return { ok: true, mascot: data.mascot || '' };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  async function saveStaffPhone(phone) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    const cleanPhone = String(phone || '').trim().slice(0, 30);
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_phone',
          phone: cleanPhone
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không lưu được số điện thoại.' };
      }
      return { ok: true, phone: data.phone !== undefined ? data.phone : cleanPhone };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  async function saveStaffRealName(realName) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    const cleanRealName = String(realName || '').trim().slice(0, 80);
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_real_name',
          realName: cleanRealName
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không lưu được tên thật.' };
      }
      if (!('realName' in data)) {
        return {
          ok: false,
          error: 'Edge Function staff-payroll-data trên Supabase chưa được deploy bản mới (chưa lưu tên thật vào DB).'
        };
      }
      return { ok: true, realName: data.realName !== undefined ? data.realName : cleanRealName };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  async function saveStaffServiceOrder(serviceOrder) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    const cleanOrder = Array.isArray(serviceOrder)
      ? serviceOrder.map(function (x) { return String(x || '').trim(); }).filter(Boolean)
      : [];
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_service_order',
          serviceOrder: cleanOrder
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không lưu được thứ tự dịch vụ.' };
      }
      return { ok: true, serviceOrder: Array.isArray(data.serviceOrder) ? data.serviceOrder : cleanOrder };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  async function saveStaffAvatar(avatarUrl) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    const cleanUrl = String(avatarUrl || '').trim();
    if (!cleanUrl || /^data:/i.test(cleanUrl)) {
      return { ok: false, error: 'URL ảnh đại diện không hợp lệ.' };
    }
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_avatar',
          avatarUrl: cleanUrl
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không lưu được ảnh đại diện.' };
      }
      return { ok: true, avatarUrl: data.avatarUrl || cleanUrl };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  async function uploadStaffAvatar(blob, empId) {
    try {
      const client = getClient();
      const ownerId = getEffectiveOwnerId();
      const targetEmpId = String(empId || authState.staffEmployeeId || '').trim();
      if (!client || !ownerId || !targetEmpId) {
        return { ok: false, error: 'Chưa xác định được tài khoản nhân viên để tải ảnh lên.' };
      }
      if (!blob || !(blob instanceof Blob)) {
        return { ok: false, error: 'Dữ liệu ảnh không hợp lệ.' };
      }
      const filePath = ownerId + '/' + targetEmpId + '.webp';
      const upRes = await client.storage
        .from('avatars')
        .upload(filePath, blob, {
          upsert: true,
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      if (upRes && upRes.error) {
        return { ok: false, error: upRes.error.message || 'Lỗi upload ảnh lên Supabase Storage.' };
      }
      const pubRes = client.storage.from('avatars').getPublicUrl(filePath);
      const baseUrl = pubRes && pubRes.data && pubRes.data.publicUrl ? String(pubRes.data.publicUrl).trim() : '';
      if (!baseUrl) {
        return { ok: false, error: 'Không lấy được Public URL từ Supabase Storage.' };
      }
      const finalUrl = baseUrl + (baseUrl.indexOf('?') === -1 ? '?t=' : '&t=') + Date.now();
      if (authState.mode === 'staff') {
        const saveRes = await saveStaffAvatar(finalUrl);
        if (!saveRes || !saveRes.ok) {
          return { ok: false, error: (saveRes && saveRes.error) || 'Đã tải ảnh lên nhưng chưa lưu được URL.' };
        }
      }
      authState.ownerStaffAvatarByEmpId = authState.ownerStaffAvatarByEmpId || {};
      authState.ownerStaffAvatarByEmpId[targetEmpId] = finalUrl;
      return { ok: true, avatarUrl: finalUrl, path: filePath };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi tải ảnh đại diện.' };
    }
  }

  async function saveStaffDayEntry(dayRecord) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    if (!dayRecord || !dayRecord.date) {
      return { ok: false, error: 'Thiếu ngày ghi sổ.' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = 'Đang mất kết nối mạng.';
      enqueuePendingSyncItem({
        salonId: (authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID,
        type: 'staff_day',
        workDate: dayRecord.date,
        payload: dayRecord,
        lastError: offlineMsg
      });
      return { ok: true, queued: true, error: offlineMsg };
    }
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'save_staff_day',
          workDate: dayRecord.date,
          staffDayEntry: dayRecord
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        enqueuePendingSyncItem({
          salonId: (authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID,
          type: 'staff_day',
          workDate: dayRecord.date,
          payload: dayRecord,
          lastError: msg
        });
        return { ok: true, queued: true, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        const serverErr = (data && data.error) || 'Không lưu được sổ ngày.';
        console.error('[EdgeFunction:' + fnName + '] Invalid payload:', data);
        return { ok: false, error: serverErr };
      }
      return { ok: true, payload: data.payload || null };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      enqueuePendingSyncItem({
        salonId: (authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID,
        type: 'staff_day',
        workDate: dayRecord.date,
        payload: dayRecord,
        lastError: msg
      });
      return { ok: true, queued: true, error: msg };
    }
  }

  async function requestUnlockStaffDay(workDate) {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') {
      return { ok: false, error: 'Chế độ offline hoặc không phải tài khoản nhân viên.' };
    }
    const dISO = String(workDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dISO)) {
      return { ok: false, error: 'Ngày yêu cầu mở khóa không hợp lệ.' };
    }
    try {
      const res = await client.functions.invoke(fnName, {
        body: {
          action: 'request_unlock_staff_day',
          workDate: dISO
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        return { ok: false, error: msg };
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        return { ok: false, error: (data && data.error) || 'Không gửi được yêu cầu mở khóa.' };
      }
      const hasUnlockPayload = Boolean(
        data.payload &&
          Array.isArray(data.payload.staffDayEntries) &&
          data.payload.staffDayEntries.some(function (x) {
            return x && (x.unlockRequested === true || x.unlock_requested === true);
          })
      );
      if (!hasUnlockPayload) {
        return {
          ok: false,
          error:
            'Edge Function staff-payroll-data trên Supabase chưa được deploy bản mới (chưa lưu unlockRequested). Vui lòng deploy lại staff-payroll-data trên Supabase Dashboard.'
        };
      }
      recordDailyAuditLog({
        date: dISO,
        action: 'STAFF_UNLOCK_REQUEST',
        entityType: 'staffUnlockRequest',
        employeeId: (authState.staffAccess && authState.staffAccess.employee_id) || '',
        employeeName: (authState.staffAccess && (authState.staffAccess.employee_name || authState.staffAccess.staff_name)) || '',
        description: 'Yêu cầu hoàn tác chốt sổ / sửa lại sổ ngày ' + utils.formatDateVN(dISO)
      });
      return { ok: true, payload: data.payload };
    } catch (err) {
      const msg = await formatEdgeFunctionError(fnName, err);
      return { ok: false, error: msg };
    }
  }

  function sanitizeEmployeeForManager(emp, ownEmpId) {
    if (!emp || typeof emp !== 'object') return emp;
    const eId = emp.id !== undefined && emp.id !== null ? String(emp.id) : '';
    if (ownEmpId && eId === String(ownEmpId)) return emp;
    const safe = {};
    ['id', 'name', 'isHidden', 'periodStart', 'periodEnd', 'createdAt', 'updatedAt', 'mascot', 'avatar', 'avatarUrl', 'avatar_url'].forEach(function (k) {
      if (k in emp && emp[k] !== undefined) safe[k] = emp[k];
    });
    return safe;
  }

  function sanitizeManagerSettingsPayload(rawSettings, ownEmpId) {
    if (!rawSettings || typeof rawSettings !== 'object') return {};
    const safe = Object.assign({}, rawSettings);
    delete safe.salonExpenses;
    delete safe.closedPeriods;
    delete safe.periodSupports;
    if (safe.settings && typeof safe.settings === 'object') {
      safe.settings = Object.assign({}, safe.settings);
      delete safe.settings.kiosk_pin;
      delete safe.settings.kiosk_pin_reset;
      delete safe.settings.kiosk_recovery_code;
      delete safe.settings.geminiApiKey;
    }
    if (Array.isArray(safe.employees)) {
      safe.employees = safe.employees.map(function (emp) {
        return sanitizeEmployeeForManager(emp, ownEmpId);
      });
    }
    return safe;
  }

  // Staff data: fetched ONLY through the `staff-payroll-data` Edge Function, which returns just this
  // employee's own records. There is intentionally NO fallback to direct table reads.
  function hydrateManagerDailyState(targetState, employeesList, todayKey, todayRecord, monthEntries, recentStaffDayEntries) {
    if (!targetState || typeof targetState !== 'object') return;
    const dKey = normalizeWorkDateKey(todayKey) || utils.todayISO();
    const ownEmpId = String((authState.staffAccess && authState.staffAccess.employee_id) || '');
    if (Array.isArray(employeesList) && employeesList.length) {
      targetState.employees = employeesList.map(function (emp) {
        return sanitizeEmployeeForManager(emp, ownEmpId);
      });
    }
    if (Array.isArray(monthEntries) && monthEntries.length) {
      const seenIds = {};
      const merged = [];
      monthEntries.concat(targetState.dailyEntries || []).forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        const normEmpId = item.employeeId !== undefined && item.employeeId !== null ? String(item.employeeId) : '';
        const normalizedItem = normEmpId ? Object.assign({}, item, { employeeId: normEmpId }) : item;
        const k = normalizedItem.id || (normEmpId + '|' + (normalizedItem.date || ''));
        if (seenIds[k]) return;
        seenIds[k] = true;
        merged.push(normalizedItem);
      });
      targetState.dailyEntries = merged;
    }
    if (Array.isArray(recentStaffDayEntries) && recentStaffDayEntries.length) {
      const seenStaffKeys = {};
      const mergedStaff = [];
      recentStaffDayEntries.concat(targetState.staffDayEntries || []).forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        const normEmpId = item.employeeId !== undefined && item.employeeId !== null ? String(item.employeeId) : '';
        const itemDate = normalizeWorkDateKey(item.date) || String(item.date || '').trim();
        const normalizedItem = Object.assign(
          {},
          item,
          normEmpId ? { employeeId: normEmpId } : {},
          itemDate ? { date: itemDate } : {}
        );
        const k = (normEmpId + '|' + itemDate) || normalizedItem.id || '';
        if (!k || seenStaffKeys[k]) return;
        seenStaffKeys[k] = true;
        mergedStaff.push(normalizedItem);
      });
      targetState.staffDayEntries = mergedStaff;
    }
    if (todayRecord && typeof todayRecord === 'object') {
      const normalizedRecord = Object.assign({}, todayRecord);
      if (Array.isArray(normalizedRecord.dailyEntries)) {
        normalizedRecord.dailyEntries = normalizedRecord.dailyEntries.map(function (item) {
          if (!item || typeof item !== 'object') return item;
          return item.employeeId !== undefined && item.employeeId !== null
            ? Object.assign({}, item, { employeeId: String(item.employeeId) })
            : item;
        });
      }
      applyDayPayloadToState(targetState, dKey, normalizedRecord);
      try {
        const empIds = new Set(
          (Array.isArray(targetState.employees) ? targetState.employees : [])
            .map(function (e) { return e && e.id !== undefined && e.id !== null ? String(e.id) : ''; })
            .filter(Boolean)
        );
        const unmatched = (Array.isArray(normalizedRecord.dailyEntries) ? normalizedRecord.dailyEntries : [])
          .filter(function (item) { return item && item.employeeId && !empIds.has(String(item.employeeId)); })
          .map(function (item) { return item.employeeId; });
        if (unmatched.length) {
          console.warn('[hydrateManagerDailyState] Unmatched employeeIds:', unmatched, 'recordKeys:', Object.keys(todayRecord), 'employees:', Array.from(empIds));
        }
      } catch (logErr) { /* ignore */ }
    }
    authState.lastSyncedDatesJson[dKey] = JSON.stringify(extractDayPayload(targetState, dKey));
  }

  async function loadStaffStateFromServer() {
    if (authState.staffLoadInFlight) {
      return authState.staffLoadInFlight;
    }
    const runPromise = (async function () {
    const fnName = 'staff-payroll-data';
    const client = getClient();
    if (!client || authState.mode !== 'staff') return false;
    const uid = authState.session && authState.session.user ? authState.session.user.id : '';
    const startMgrSaveSeq = authState.managerSaveSeq || 0;
    try {
      const res = await client.functions.invoke(fnName, { body: {} });
      if (res.error) {
        const msg = await formatEdgeFunctionError(fnName, res.error);
        throw new Error(msg);
      }
      const data = res.data;
      if (!data || data.error || data.ok !== true) {
        throw new Error((data && data.error) || 'Phản hồi không hợp lệ từ máy chủ.');
      }

      const base =
        typeof storage.createDefaultState === 'function'
          ? storage.createDefaultState()
          : storage.loadState();
      if (data.settings) applySettingsPayloadToState(base, data.settings);
      const staffSalonId =
        (data.access && data.access.salon_id) ||
        (authState.staffAccess && authState.staffAccess.salon_id) ||
        authState.activeSalonId ||
        DEFAULT_SALON_ID;
      const serverSalonName = String(
        data.salonName ||
          (base.settings && (base.settings.salonName || base.settings.appName || base.settings.name)) ||
          ''
      ).trim();
      if (serverSalonName && serverSalonName !== 'Sổ Lương') {
        base.settings = base.settings || {};
        base.settings.appName = serverSalonName;
        base.settings.salonName = serverSalonName;
        setCachedSalonName(staffSalonId, serverSalonName);
      }
      const staffEmpId =
        (data.access && data.access.employee_id) ||
        (authState.staffAccess && authState.staffAccess.employee_id) ||
        '';
      const matchedServerEmp = Array.isArray(base.employees)
        ? base.employees.find(function (e) { return e && String(e.id || '') === String(staffEmpId || ''); })
        : null;
      const latestEmpName = String(
        (matchedServerEmp && matchedServerEmp.name) ||
          (data.access && (data.access.employee_name || data.access.staff_name)) ||
          ''
      ).trim();
      if (matchedServerEmp && !String(matchedServerEmp.name || '').trim() && latestEmpName) {
        matchedServerEmp.name = latestEmpName;
      }
      if (matchedServerEmp) {
        const accessAvatar = String((data.access && data.access.avatar_url) || '').trim();
        const empAvatar = String(matchedServerEmp.avatarUrl || matchedServerEmp.avatar_url || accessAvatar || '').trim();
        if (empAvatar && !/^data:/i.test(empAvatar)) {
          matchedServerEmp.avatarUrl = empAvatar;
          matchedServerEmp.avatar_url = empAvatar;
          authState.ownerStaffAvatarByEmpId = authState.ownerStaffAvatarByEmpId || {};
          authState.ownerStaffAvatarByEmpId[matchedServerEmp.id] = empAvatar;
        }
        try {
          const rawMascotCache = localStorage.getItem('so_luong_staff_mascots_cache_v1');
          const mascotCache = rawMascotCache ? JSON.parse(rawMascotCache) : null;
          const serverMascot = String(matchedServerEmp.mascot || '').trim().toLowerCase();
          if (serverMascot) {
            if (mascotCache && typeof mascotCache === 'object') {
              mascotCache[matchedServerEmp.id] = serverMascot;
              localStorage.setItem('so_luong_staff_mascots_cache_v1', JSON.stringify(mascotCache));
            }
          } else if (mascotCache && typeof mascotCache === 'object' && typeof mascotCache[matchedServerEmp.id] === 'string') {
            matchedServerEmp.mascot = mascotCache[matchedServerEmp.id];
          }
        } catch (e) { /* ignore */ }
      }
      if (authState.staffAccess && latestEmpName) {
        authState.staffAccess.employee_name = latestEmpName;
        authState.staffAccess.staff_name = latestEmpName;
      }
      if (authState.staffAccess) {
        if (data.access && 'is_manager' in data.access) {
          authState.staffAccess.is_manager = Boolean(data.access.is_manager === true);
          authState.staffAccess.role = authState.staffAccess.is_manager ? 'manager' : 'staff';
        } else {
          try {
            const mgrRes = await client
              .from('staff_access')
              .select('is_manager, role')
              .eq('email', normalizeEmail(authState.staffAccess.email))
              .maybeSingle();
            if (mgrRes && !mgrRes.error && mgrRes.data) {
              const dbMgr = Boolean(
                mgrRes.data.is_manager === true || String(mgrRes.data.role || '').trim().toLowerCase() === 'manager'
              );
              authState.staffAccess.is_manager = dbMgr;
              authState.staffAccess.role = dbMgr ? 'manager' : 'staff';
            }
          } catch (e) { /* ignore */ }
        }
      }
      const isMgr = Boolean(
        (data.access && data.access.is_manager === true) ||
        (authState.staffAccess && authState.staffAccess.is_manager === true)
      );
      base.dailyEntries = [];
      base.bonuses = [];
      base.penalties = [];
      base.advances = [];
      base.zus = [];
      base.ratings = [];
      base.salonClosedDays = [];
      base.salonClosedOverrides = {};
      base.salonDailyFinance = {};
    base.salonDailyExpenses = {};
    base.salonDayNotes = {};
      base.salonCashCollections = isMgr && data.settings && data.settings.salonCashCollections && typeof data.settings.salonCashCollections === 'object'
        ? data.settings.salonCashCollections
        : {};
      (Array.isArray(data.days) ? data.days : []).forEach(function (d) {
        if (d && d.work_date && d.payload) applyDayPayloadToState(base, d.work_date, d.payload);
      });

      if (isMgr) {
        try {
          const todayKey = utils.todayISO();
          const ownerIdMgr = (authState.staffAccess && authState.staffAccess.salon_owner_id) || '';
          const ownEmpIdMgr = String((authState.staffAccess && authState.staffAccess.employee_id) || '');
          const snapRes = await client.rpc('get_manager_salon_snapshot', { p_today: todayKey });
          let mgrEmployees = null;
          let mgrTodayData = null;
          let mgrMonthEntries = null;
          let mgrRecentStaffDays = null;

          if (snapRes && !snapRes.error && snapRes.data && snapRes.data.ok === true) {
            const snap = snapRes.data;
            if (snap.settings && typeof snap.settings === 'object') {
              const safeSnapSettings = sanitizeManagerSettingsPayload(snap.settings, ownEmpIdMgr);
              applySettingsPayloadToState(base, safeSnapSettings);
              if (safeSnapSettings.salonCashCollections && typeof safeSnapSettings.salonCashCollections === 'object') {
                base.salonCashCollections = safeSnapSettings.salonCashCollections;
              }
              if (Array.isArray(safeSnapSettings.employees) && safeSnapSettings.employees.length) {
                mgrEmployees = safeSnapSettings.employees;
              }
            }
            mgrMonthEntries = Array.isArray(snap.month_entries) ? snap.month_entries : null;
            mgrRecentStaffDays = Array.isArray(snap.recent_staff_day_entries) ? snap.recent_staff_day_entries : null;
            mgrTodayData = snap.today_data && typeof snap.today_data === 'object' ? snap.today_data : null;
          } else {
            const drRes = await client
              .from('daily_records')
              .select('*')
              .eq('user_id', ownerIdMgr)
              .eq('salon_id', staffSalonId)
              .eq('work_date', todayKey)
              .maybeSingle();
            if (drRes && !drRes.error && drRes.data) {
              mgrTodayData = getRowJson(drRes.data, ['data', 'record_data', 'payload']);
            }
          }

          if (!mgrTodayData && ownerIdMgr) {
            try {
              const directTodayRes = await client
                .from('daily_records')
                .select('*')
                .eq('user_id', ownerIdMgr)
                .eq('salon_id', staffSalonId)
                .eq('work_date', todayKey)
                .maybeSingle();
              if (directTodayRes && !directTodayRes.error && directTodayRes.data) {
                mgrTodayData = getRowJson(directTodayRes.data, ['data', 'record_data', 'payload']);
              }
            } catch (e) { /* ignore */ }
          }

          base.salonExpenses = {};
          base.closedPeriods = Array.isArray(base.closedPeriods)
            ? base.closedPeriods.filter(function (cp) { return cp && String(cp.employeeId || '') === ownEmpIdMgr; })
            : [];
          hydrateManagerDailyState(base, mgrEmployees || base.employees, todayKey, mgrTodayData, mgrMonthEntries, mgrRecentStaffDays);
        } catch (mgrErr) { /* ignore fallback error */ }
      }

      if (isMgr && (authState.managerSaveInFlight || (Date.now() - (authState.lastManagerSaveTs || 0) < 4000) || (authState.managerSaveSeq || 0) !== startMgrSaveSeq)) {
        const todayKeyGuard = utils.todayISO();
        const localCur = storage.loadState();
        if (localCur) {
          applyDayPayloadToState(base, todayKeyGuard, extractDayPayload(localCur, todayKeyGuard));
        }
      }

      authState.applyingRemote = true;
      try {
        storage.saveStateRaw(base);
      } finally {
        authState.applyingRemote = false;
      }
      if (uid) setDataOwnerUserId(uid);
      if (uid && authState.staffAccess) {
        const sa = authState.staffAccess;
        writeRoleCache(uid, {
          role: 'staff',
          staffDataLoaded: true,
          staffAccess: {
            email: sa.email || '',
            salon_owner_id: sa.salon_owner_id || '',
            salon_id: sa.salon_id || DEFAULT_SALON_ID,
            employee_id: sa.employee_id || '',
            employee_name: sa.employee_name || sa.staff_name || '',
            is_manager: Boolean(sa.is_manager === true),
            code_version: Number(sa.code_version) || 1
          }
        });
      }      if (typeof authState.onStateReplaced === 'function') authState.onStateReplaced(base);
      authState.lastStaffSyncAt = Date.now();
      return true;
    } catch (err) {
      console.error('loadStaffStateFromServer error:', err);
      return false;
    } finally {
      authState.staffLoadInFlight = null;
    }
    })();
    authState.staffLoadInFlight = runPromise;
    return runPromise;
  }

  async function verifyStaffCodeVersionOnResume() {
    if (authState.mode !== 'staff' || !authState.staffAccess) return;
    const client = getClient();
    if (!client) return;
    try {
      let res = await client
        .from('staff_access')
        .select('code_version, is_manager, role')
        .eq('email', normalizeEmail(authState.staffAccess.email))
        .maybeSingle();
      if (res && res.error && /is_manager|role/i.test(res.error.message || '')) {
        res = await client
          .from('staff_access')
          .select('code_version')
          .eq('email', normalizeEmail(authState.staffAccess.email))
          .maybeSingle();
      }
      if (res && res.data) {
        const serverVer = Number(res.data.code_version) || 0;
        if (authState.initialCodeVersion > 0 && serverVer > authState.initialCodeVersion) {
          await handleStaffCodeVersionChanged();
          return;
        }
        if ('is_manager' in res.data || 'role' in res.data) {
          const nextMgr = Boolean(
            res.data.is_manager === true || String(res.data.role || '').trim().toLowerCase() === 'manager'
          );
          const prevMgr = Boolean(
            authState.staffAccess &&
            (authState.staffAccess.is_manager === true || String(authState.staffAccess.role || '').trim().toLowerCase() === 'manager')
          );
          if (nextMgr !== prevMgr) {
            authState.staffAccess.is_manager = nextMgr;
            authState.staffAccess.role = nextMgr ? 'manager' : 'staff';
            if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
          }
        }
      }
    } catch (e) {
      // ignore transient network error
    }
    if (authState.mode === 'staff') {
      loadStaffStateFromServer();
    }
  }

  async function resolveAuthenticatedSession(session, getStateFn) {
    const client = getClient();
    cleanupRealtime();
    authState.session = session;
    authState.profile = null;
    authState.staffAccess = null;
    authState.isAdmin = false;
    authState.isMultiSalonOwner = false;
    authState.isTrial = false;
    authState.trialStartedAt = '';
    authState.trialEndsAt = '';
    authState.accountStatus = 'anonymous';
    authState.salonLimit = 1;
    authState.inspectingOwner = null;
    authState.salonNetIncomes = {};
    authState.errorMessage = '';
    authState.offlineFallback = false;

    if (!client || !session || !session.user) {
      if (getActiveSalonOwnerId() || getLastActiveUserId() || getDataOwnerUserId()) {
        clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true });
      }
      authState.mode = 'anonymous';
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return;
    }

    const currentUid = session.user.id;
    const prevOwnerId = getActiveSalonOwnerId();
    const prevUid = getLastActiveUserId();
    const dataOwnerUid = getDataOwnerUserId();
    if (
      prevOwnerId !== currentUid ||
      (prevUid && prevUid !== currentUid) ||
      (dataOwnerUid && dataOwnerUid !== currentUid)
    ) {
      clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: currentUid });
    }
    setActiveSalonOwnerId(currentUid);
    setLastActiveUserId(currentUid);

    const email = normalizeEmail(session.user.email);
    const metaLoginCode = String(
      (session.user.user_metadata && session.user.user_metadata.login_code) ||
      (session.user.app_metadata && session.user.app_metadata.login_code) ||
      ''
    ).replace(/\s+/g, '').toUpperCase();
    // 1. Check staff role. Authorization comes ONLY from the server-controlled `staff_access` table.
    //    user_metadata is user-editable and is never used to grant access.
    try {
      let staffRes = await client
        .from('staff_access')
        .select('*')
        .ilike('email', email)
        .maybeSingle();

      if (!staffRes.error && !staffRes.data && metaLoginCode) {
        staffRes = await client
          .from('staff_access')
          .select('*')
          .eq('login_code', metaLoginCode)
          .eq('is_active', true)
          .is('deleted_at', null)
          .maybeSingle();
      }

      if (staffRes && staffRes.error) {
        // Network / RLS / server failure: role could not be verified. Do NOT sign out, do NOT open owner UI.
        console.error('staff_access query error:', staffRes.error);
        applyUnverifiedFallback(session, email);
        return;
      }

      const staffRow = staffRes && staffRes.data ? staffRes.data : null;

      if (staffRow) {
        const staffSalonId = staffRow.salon_id || DEFAULT_SALON_ID;

        const isMgrRow = Boolean(
          staffRow.is_manager === true || String(staffRow.role || '').trim().toLowerCase() === 'manager'
        );
        staffRow.is_manager = isMgrRow;
        staffRow.role = isMgrRow ? 'manager' : 'staff';
        authState.mode = 'staff';
        authState.activeSalonId = staffSalonId;
        authState.staffAccess = staffRow;
        authState.initialCodeVersion = Number(staffRow.code_version) || 1;
        authState.forcedLogoutMessage = '';
        authState.offlineFallback = false;
        // Local data that is not provably this staff member's own (staff-payroll-data) cache is discarded.
        // This also wipes any leftover owner data / role cache from a previous account on this device.
        if (getDataOwnerUserId() !== currentUid) {
          clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: currentUid });
        }
        writeRoleCache(currentUid, {
          role: 'staff',
          staffDataLoaded: readRoleCacheFlag(currentUid),
          staffAccess: {
            email: email,
            salon_owner_id: staffRow.salon_owner_id || '',
            salon_id: staffSalonId,
            employee_id: staffRow.employee_id || '',
            is_manager: isMgrRow,
            code_version: Number(staffRow.code_version) || 1
          }
        });

        // Staff receive ONLY their own data, filtered server-side (Edge Function). No direct table reads,
        // no owner-data realtime subscription.
        await loadStaffStateFromServer();
        subscribeStaffAccessRealtime(staffRow);
        if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
        return;
      }
    } catch (err) {
      console.error('staff_access lookup exception:', err);
      applyUnverifiedFallback(session, email);
      return;
    }

    // 2. If this auth user was provisioned as staff but has no staff_access row,
    //    their access was revoked/deleted — NEVER look up or upsert into `profiles` (owner/pending).
    const metaRole = String(
      (session.user.user_metadata && session.user.user_metadata.role) || ''
    ).trim().toLowerCase();
    if (metaRole === 'staff') {
      try {
        await client.auth.signOut();
      } catch (signOutErr) { /* ignore */ }
      authState.profile = null;
      authState.isAdmin = false;
      authState.mode = 'anonymous';
      authState.forcedLogoutMessage = 'Tài khoản nhân viên này đã bị xóa hoặc thu hồi quyền truy cập.';
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return;
    }

    // 3. Otherwise check profiles (by id first, then fallback by email)
    try {
      let profRes = await client
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profRes && profRes.error) {
        console.error('profiles query by id error:', profRes.error);
      }

      let profile = profRes && profRes.data ? profRes.data : null;

      // Query failure (offline / RLS / server) is NOT "no profile": never fall through to pending/owner on guesswork.
      if (!profile && profRes && profRes.error) {
        applyUnverifiedFallback(session, email);
        return;
      }

      if (!profile && email) {
        const emailProfRes = await client
          .from('profiles')
          .select('*')
          .eq('email', email)
          .maybeSingle();

        if (emailProfRes && emailProfRes.error) {
          console.error('profiles query by email fallback error:', emailProfRes.error);
        }
        if (emailProfRes && emailProfRes.data) {
          profile = emailProfRes.data;
        } else if (profRes && profRes.error) {
          authState.errorMessage = profRes.error.message || 'Lỗi truy vấn bảng profiles.';
        }
      }

      if (!profile && !(profRes && profRes.error)) {
        const fullName =
          (session.user.user_metadata &&
            (session.user.user_metadata.full_name || session.user.user_metadata.name)) ||
          '';
        const nowIso = new Date().toISOString();
        const trialEndIso = new Date(Date.now() + TRIAL_DURATION_MS).toISOString();
        let insRes = await client.from('profiles').upsert({
          id: session.user.id,
          email: email,
          full_name: fullName,
          trial_started_at: nowIso,
          trial_ends_at: trialEndIso
        }, { onConflict: 'id' });
        if (insRes && insRes.error && /trial_/i.test(insRes.error.message || '')) {
          insRes = await client.from('profiles').upsert({
            id: session.user.id,
            email: email,
            full_name: fullName
          }, { onConflict: 'id' });
        }
        if (insRes && insRes.error) {
          console.error('profiles upsert error:', insRes.error);
        }
        const reRes = await client.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
        if (reRes && reRes.error) {
          console.error('profiles re-fetch error:', reRes.error);
        }
        profile = (reRes && reRes.data) || {
          id: session.user.id,
          email: email,
          is_approved: false,
          role: 'user',
          trial_started_at: nowIso,
          trial_ends_at: trialEndIso
        };
      }

      authState.profile = profile;
      const isPrimaryAdmin = email === PRIMARY_ADMIN_EMAIL;
      const isLocked = !isPrimaryAdmin && Boolean(profile && profile.is_locked === true);
      authState.isAdmin = !isLocked && Boolean(
        (profile && isAdminRole(profile.role)) || isPrimaryAdmin
      );
      const trialInfo = computeTrialInfo(profile, session.user.id);
      if (
        profile &&
        !authState.isAdmin &&
        !isLocked &&
        profile.is_approved !== true &&
        (!profile.trial_started_at || !profile.trial_ends_at) &&
        trialInfo.trialStartedAt &&
        trialInfo.trialEndsAt
      ) {
        profile.trial_started_at = profile.trial_started_at || trialInfo.trialStartedAt;
        profile.trial_ends_at = profile.trial_ends_at || trialInfo.trialEndsAt;
        try {
          await client
            .from('profiles')
            .update({
              trial_started_at: profile.trial_started_at,
              trial_ends_at: profile.trial_ends_at
            })
            .eq('id', session.user.id);
        } catch (e) { /* ignore */ }
      }
      authState.trialStartedAt = trialInfo.trialStartedAt;
      authState.trialEndsAt = trialInfo.trialEndsAt;
      authState.isTrial = !authState.isAdmin && !isLocked && Boolean(profile && profile.is_approved !== true) && trialInfo.isTrial;
      authState.salonLimit = authState.isAdmin
        ? MAX_ADMIN_SALONS
        : authState.isTrial
          ? 1
          : Math.max(1, Math.min(MAX_ADMIN_SALONS, Math.trunc(Number(profile && profile.salon_limit) || 1)));
      authState.isMultiSalonOwner = !authState.isAdmin && !authState.isTrial && authState.salonLimit >= 2;
      authState.forcedLogoutMessage = '';

      if (isLocked) {
        await forceSignOutWithMessage('Tài khoản của bạn đang bị tạm khóa.');
        return;
      }

      if (!authState.isAdmin && (!profile || (Boolean(profile.is_approved) !== true && !authState.isTrial))) {
        await forceSignOutWithMessage('Thời gian dùng thử đã kết thúc. Vui lòng chờ kích hoạt hoặc liên hệ quản trị viên.');
        return;
      }

      authState.mode = 'owner';
      authState.accountStatus = authState.isTrial ? 'trial' : 'active';
      authState.profileSessionVersion =
        profile && profile.session_version !== undefined && profile.session_version !== null
          ? Number(profile.session_version)
          : null;
      authState.wasApprovedOwner = Boolean(profile && profile.is_approved === true);
      if (!isPrimaryAdmin) {
        subscribeOwnerProfileRealtime(session.user.id);
      }

      if (authState.isAdmin) {
        if (isPrimaryAdmin) {
          authState.sharedAdminOwnerId = session.user.id;
        } else {
          try {
            const primRes = await client
              .from('profiles')
              .select('id')
              .ilike('email', PRIMARY_ADMIN_EMAIL)
              .limit(1);
            const primRow = primRes && !primRes.error && Array.isArray(primRes.data) && primRes.data.length > 0
              ? primRes.data[0]
              : null;
            authState.sharedAdminOwnerId = (primRow && primRow.id) || session.user.id;
          } catch (e) {
            authState.sharedAdminOwnerId = session.user.id;
          }
        }
        const sharedAdminId = getAdminSalonOwnerId();
        await loadAdminSalons(sharedAdminId);
        const shouldGoDashboard = Boolean(authState.forceLandingOnLogin);
        authState.forceLandingOnLogin = false;
        const savedInspect = shouldGoDashboard ? null : loadInspectSession(session.user.id);
        if (shouldGoDashboard) {
          clearInspectSession(session.user.id);
        }
        if (savedInspect && savedInspect.ownerId) {
          await Promise.all([
            loadAdminProfiles(),
            inspectOwnerSalon(
              savedInspect.ownerId,
              savedInspect.ownerEmail,
              savedInspect.salonId,
              savedInspect.salonName,
              {
                openDirectSalon: !savedInspect.isMultiSalon || Boolean(savedInspect.salonId),
                preservedUnlocked: Boolean(savedInspect.unlocked)
              }
            )
          ]);
          return;
        }
        const savedSalonId = shouldGoDashboard ? '' : getActiveSalonId();
        const validSaved = savedSalonId
          ? (authState.adminSalons || []).find(function (s) { return s && s.id === savedSalonId; })
          : null;
        if (validSaved) {
          await openAdminSalon(validSaved.id, getStateFn);
        } else {
          setActiveSalonId('');
          setSavedAdminView('dashboard');
          authState.activeSalonId = '';
          authState.adminView = 'dashboard';
          authState.adminLoading = true;
          authState.salonNetIncomesLoading = true;
          clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: currentUid });
          if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);

          Promise.all([
            loadAdminProfiles().then(function () {
              if (authState.isAdmin && authState.adminView === 'dashboard' && typeof authState.onAuthChanged === 'function') {
                authState.onAuthChanged(authState);
              }
            }),
            loadSalonNetIncomes(sharedAdminId, authState.adminSalons).then(function () {
              if (authState.isAdmin && authState.adminView === 'dashboard' && typeof authState.onAuthChanged === 'function') {
                authState.onAuthChanged(authState);
              }
            })
          ]).catch(function (err) {
            console.error('Admin dashboard parallel load error:', err);
          });
        }
        return;
      }

      if (authState.isMultiSalonOwner) {
        await loadOwnerDashboardSalons(session.user.id, authState.salonLimit);
        const shouldGoDashboard = Boolean(authState.forceLandingOnLogin);
        authState.forceLandingOnLogin = false;
        const savedSalonId = shouldGoDashboard ? '' : getActiveSalonId();
        const validSaved = savedSalonId
          ? (authState.adminSalons || []).find(function (s) { return s && s.id === savedSalonId; })
          : null;
        if (validSaved) {
          await openAdminSalon(validSaved.id, getStateFn);
        } else {
          setActiveSalonId('');
          setSavedAdminView('dashboard');
          authState.activeSalonId = '';
          authState.adminView = 'dashboard';
          clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: currentUid });
          await loadSalonNetIncomes(session.user.id, authState.adminSalons);
          if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
        }
        return;
      }
      authState.forceLandingOnLogin = false;

      authState.activeSalonId = DEFAULT_SALON_ID;
      writeRoleCache(currentUid, { role: 'owner' });
      authState.adminView = 'salon';
      setSavedAdminView('salon');
      authState.adminSalons = [];
      setActiveSalonId(DEFAULT_SALON_ID);

      await loadOwnerStaffAccounts();
      const curState = getStateFn ? getStateFn() : storage.loadState();
      try {
        const cloudRes = await fetchCloudStateForOwner(session.user.id, curState, DEFAULT_SALON_ID);
        authState.cloudLoadFailed = false;
        if (!cloudRes.hasCloudData) {
          // Initialise a fresh salon ONLY when the queries succeeded AND confirmed there is no cloud data at all.
          // Nothing is deleted here: there is no cloud record to remove.

          const cleanState =
            typeof storage.createDefaultState === 'function'
              ? storage.createDefaultState()
              : storage.loadState();
          cleanState.meta = cleanState.meta || {};
          cleanState.meta.cleanResetVersion = CLEAN_RESET_VERSION;
          if (
            cloudRes.state &&
            cloudRes.state.settings &&
            cloudRes.state.settings.appName &&
            cloudRes.state.settings.appName !== 'Salon của tôi'
          ) {
            cleanState.settings.appName = cloudRes.state.settings.appName;
          }

          const cleanSettingsPayload = extractSettingsPayload(cleanState);
          const initRes = await upsertUserSettings(client, session.user.id, cleanSettingsPayload, DEFAULT_SALON_ID);
          if (!initRes.error) {
            authState.lastSyncedDatesJson = {};
            authState.lastSyncedSettingsJson = JSON.stringify(cleanSettingsPayload);
          } else {
            notifySyncError('khởi tạo cài đặt', initRes.error);
          }
          markCloudMigratedForUser(session.user.id);
          setDataOwnerUserId(session.user.id);
          authState.applyingRemote = true;
          try {
            storage.saveStateRaw(cleanState);
            if (typeof authState.onStateReplaced === 'function') {
              authState.onStateReplaced(cleanState);
            }
          } finally {
            authState.applyingRemote = false;
          }
        } else if (cloudRes.hasCloudData) {
          if (cloudRes.state && cloudRes.state.settings && cloudRes.state.settings.appName) {
            setCachedSalonName(DEFAULT_SALON_ID, cloudRes.state.settings.appName);
          }
          markCloudMigratedForUser(session.user.id);
          setDataOwnerUserId(session.user.id);
          authState.applyingRemote = true;
          try {
            storage.saveStateRaw(cloudRes.state);
            if (typeof authState.onStateReplaced === 'function') {
              authState.onStateReplaced(cloudRes.state);
            }
          } finally {
            authState.applyingRemote = false;
          }
        }
      } catch (cloudErr) {
        console.error('owner fetchCloudStateForOwner error:', cloudErr);
        // Keep local data untouched and block uploads until a successful cloud load.
        authState.cloudLoadFailed = true;
        notifySyncError('tải dữ liệu', cloudErr);
      }
      subscribeOwnerDataRealtime(session.user.id, getStateFn, DEFAULT_SALON_ID);
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    } catch (err) {
      console.error('profiles lookup exception:', err);
      authState.mode = 'pending';
      authState.errorMessage = err && err.message ? err.message : 'Không thể xác thực hồ sơ.';
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    }
  }

  async function signInWithGoogle() {
    const client = getClient();
    if (!client) return { error: 'Supabase SDK chưa sẵn sàng.' };
    authState.forcedLogoutMessage = '';
    authState.forceLandingOnLogin = true;
    try {
      sessionStorage.setItem('so_luong_fresh_login_pending', '1');
    } catch (e) { /* ignore */ }
    const res = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    return res;
  }

  async function signInOwnerWithPassword(email, password) {
    const client = getClient();
    if (!client) return { error: { message: 'Supabase SDK chưa sẵn sàng.' } };
    authState.forcedLogoutMessage = '';
    authState.forceLandingOnLogin = true;
    return client.auth.signInWithPassword({
      email: normalizeEmail(email),
      password: String(password || '')
    });
  }

  async function signUpOwnerWithPassword(email, password) {
    const client = getClient();
    if (!client) return { error: { message: 'Supabase SDK chưa sẵn sàng.' } };
    authState.forcedLogoutMessage = '';
    authState.forceLandingOnLogin = true;
    return client.auth.signUp({
      email: normalizeEmail(email),
      password: String(password || ''),
      options: {
        emailRedirectTo: window.location.origin
      }
    });
  }

  async function signInStaffWithCode(emailOrLoginCode, code6Digits) {
    const client = getClient();
    if (!client) return { error: { message: 'Supabase SDK chưa sẵn sàng.' } };
    authState.forcedLogoutMessage = '';
    const rawIdentifier = String(emailOrLoginCode || '').replace(/\s+/g, '').toUpperCase();

    // 10-letter (A-Z) single-code login flow (also supports legacy 10-digit until rotated)
    if ((/^[A-Z]{10}$/.test(rawIdentifier) || /^\d{10}$/.test(rawIdentifier)) && rawIdentifier.indexOf('@') === -1) {
      try {
        const anonKey = App.supabaseConfig && App.supabaseConfig.SUPABASE_ANON_KEY ? App.supabaseConfig.SUPABASE_ANON_KEY : '';
        const invokeOpts = {
          body: { loginCode: rawIdentifier }
        };
        if (anonKey) {
          invokeOpts.headers = {
            Authorization: 'Bearer ' + anonKey,
            apikey: anonKey
          };
        }
        const fnRes = await client.functions.invoke('staff-code-login', invokeOpts);
        if (fnRes && fnRes.error) {
          const msg = await formatEdgeFunctionError('staff-code-login', fnRes.error);
          console.warn('[StaffLogin] staff-code-login failed', {
            codeLength: rawIdentifier.length,
            codePrefix: rawIdentifier.slice(0, 2) + '***',
            error: msg
          });
          return { error: { message: msg || 'Mã đăng nhập không đúng hoặc đã bị vô hiệu hóa.' } };
        }
        const data = fnRes && fnRes.data ? fnRes.data : {};
        if (data.error) {
          console.warn('[StaffLogin] staff-code-login returned error', {
            reason: data.reason || null,
            error: data.error
          });
          return { error: { message: data.error, reason: data.reason || '' } };
        }
        if (!data.session || !data.session.access_token || !data.session.refresh_token) {
          return { error: { message: 'Không nhận được phiên đăng nhập hợp lệ từ máy chủ.' } };
        }
        const sessRes = await client.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token
        });
        if (sessRes && sessRes.error) {
          return { error: sessRes.error };
        }
        return { data: sessRes ? sessRes.data : data, error: null };
      } catch (err) {
        return { error: { message: (err && err.message) || 'Lỗi đăng nhập bằng mã 10 chữ cái.' } };
      }
    }

    // Legacy email + 6-digit password flow
    return client.auth.signInWithPassword({
      email: normalizeEmail(rawIdentifier),
      password: String(code6Digits || '').trim()
    });
  }

  async function saveUserGeminiConfig(apiKey, model, currentState) {
    try {
      if (isReadOnlyInspect()) return { ok: false, error: 'Đang ở chế độ Chỉ xem.' };
      const cleanKey = String(apiKey || '').trim();
      const cleanModel = String(model || 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';
      if (currentState) {
        currentState.settings = currentState.settings || {};
        currentState.settings.geminiApiKey = cleanKey;
        currentState.settings.geminiModel = cleanModel;
      }
      if (cleanKey && typeof storage.saveAIConfig === 'function') {
        storage.saveAIConfig({ apiKey: cleanKey, model: cleanModel });
      } else if (!cleanKey && typeof storage.clearAIConfig === 'function') {
        storage.clearAIConfig();
      }
      if (authState.mode === 'owner') {
        authState.pendingSettings = true;
        if (currentState) {
          await flushPendingSync(currentState);
        }
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'Lỗi lưu Gemini API Key.' };
    }
  }

  async function syncRenamedSalonName(salonId, newName, currentState) {
    try {
      const sid = String(salonId || getEffectiveSalonId() || DEFAULT_SALON_ID);
      const cleanName = String(newName || '').trim() || 'Salon của tôi';
      setCachedSalonName(sid, cleanName);
      if (Array.isArray(authState.adminSalons)) {
        authState.adminSalons.forEach(function (s) {
          if (s && s.id === sid) s.name = cleanName;
        });
      }
      if (authState.inspectingOwner) {
        if (authState.inspectingOwner.salonId === sid) {
          authState.inspectingOwner.salonName = cleanName;
        }
        if (Array.isArray(authState.inspectingOwner.salons)) {
          authState.inspectingOwner.salons.forEach(function (s) {
            if (s && s.id === sid) s.name = cleanName;
          });
        }
      }
      if (currentState && currentState.settings && typeof currentState.settings.salonLogo === 'string') {
        const curLogo = currentState.settings.salonLogo.trim();
        authState.salonLogosById = authState.salonLogosById || {};
        authState.salonLogosById[sid] = isValidSalonLogoUrl(curLogo) ? curLogo : '';
      }
      if (authState.mode === 'owner' && !isReadOnlyInspect()) {
        if ((authState.isAdmin || authState.isMultiSalonOwner) && Array.isArray(authState.adminSalons)) {
          const ownerId = getEffectiveOwnerId();
          if (ownerId) {
            try { await saveAdminSalons(ownerId, authState.adminSalons); } catch (e) { /* ignore */ }
          }
        }
        authState.pendingSettings = true;
        if (currentState) {
          await flushPendingSync(currentState);
        }
      }
    } catch (e) { /* ignore */ }
  }

  async function saveAdminSalons(adminId, salons) {
    if (isReadOnlyInspect()) return { ok: false, error: 'Đang ở chế độ Chỉ xem.' };
    const client = getClient();
    if (!client || !adminId) return { ok: false, error: 'Thiếu thông tin Admin.' };
    const normalized = (Array.isArray(salons) ? salons : [])
      .slice(0, MAX_ADMIN_SALONS)
      .map(function (s, idx) {
        return {
          id: String(s.id || DEFAULT_SALON_ID),
          name: String(s.name || 'Salon của tôi').trim() || 'Salon của tôi',
          order: idx
        };
      });
    authState.adminSalons = normalized;
    normalized.forEach(function (s) {
      if (s && s.id && s.name && s.name !== 'Salon của tôi') {
        setCachedSalonName(s.id, s.name);
      }
    });
    const res = await upsertUserSettings(
      client,
      adminId,
      {
        salons: normalized,
        cleanResetVersion: CLEAN_RESET_VERSION,
        updatedAt: new Date().toISOString()
      },
      ADMIN_SALONS_META_ID
    );
    if (res && res.error) {
      return { ok: false, error: res.error.message };
    }
    return { ok: true, salons: normalized };
  }

  async function initializeCleanAdminSalons(adminId) {
    const client = getClient();
    const initialList = DEFAULT_ADMIN_SALONS.map(function (s) {
      return { id: s.id, name: s.name, order: s.order };
    });

    if (client && adminId) {
      const delDailyRes = await client
        .from('daily_records')
        .delete()
        .eq('user_id', adminId);
      if (delDailyRes && delDailyRes.error) {
        console.error('admin clean reset delete daily_records error:', delDailyRes.error);
      }

      const delSettingsRes = await client
        .from('user_settings')
        .delete()
        .eq('user_id', adminId);
      if (delSettingsRes && delSettingsRes.error) {
        console.error('admin clean reset delete user_settings error:', delSettingsRes.error);
      }

      try {
        localStorage.removeItem(SALON_NAME_CACHE_KEY);
      } catch (e) { /* ignore */ }
      setActiveSalonId('');

      for (let i = 0; i < initialList.length; i++) {
        const s = initialList[i];
        const blankState =
          typeof storage.createDefaultState === 'function'
            ? storage.createDefaultState()
            : storage.loadState();
        blankState.settings = blankState.settings || {};
        blankState.settings.appName = s.name;
        blankState.meta = blankState.meta || {};
        blankState.meta.cleanResetVersion = CLEAN_RESET_VERSION;
        const sRes = await upsertUserSettings(
          client,
          adminId,
          extractSettingsPayload(blankState),
          s.id
        );
        if (sRes && sRes.error) {
          console.error('admin clean reset init salon ' + s.id + ' error:', sRes.error);
        }
      }

      await saveAdminSalons(adminId, initialList);
    } else {
      authState.adminSalons = initialList;
    }

    return authState.adminSalons;
  }

  async function loadAdminSalons(adminId) {
    const client = getClient();
    if (!client || !adminId) return [];
    try {
      const [metaRes, allSettingsRes] = await Promise.all([
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', adminId)
          .eq('salon_id', ADMIN_SALONS_META_ID)
          .order('updated_at', { ascending: false })
          .limit(1),
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', adminId)
          .neq('salon_id', ADMIN_SALONS_META_ID)
          .order('updated_at', { ascending: false })
      ]);

      const nameBySid = {};
      if (allSettingsRes && !allSettingsRes.error && Array.isArray(allSettingsRes.data)) {
        allSettingsRes.data.forEach(function (r) {
          try {
            if (!r) return;
            const rSid = r.salon_id || DEFAULT_SALON_ID;
            if (nameBySid[rSid]) return;
            const rPayload = getRowJson(r, ['data', 'settings_data', 'settings', 'payload']);
            const sObj = rPayload && rPayload.settings && typeof rPayload.settings === 'object' ? rPayload.settings : rPayload;
            const nm = sObj ? String(sObj.appName || sObj.name || '').trim() : '';
            if (nm && nm !== 'Sổ Lương') {
              nameBySid[rSid] = nm;
            }
          } catch (e) { /* ignore */ }
        });
      }

      const metaRow =
        metaRes && Array.isArray(metaRes.data) && metaRes.data.length > 0
          ? metaRes.data[0]
          : null;
      const metaPayload = metaRow
        ? getRowJson(metaRow, ['data', 'settings_data', 'settings', 'payload'])
        : null;

      if (
        metaPayload &&
        metaPayload.cleanResetVersion === CLEAN_RESET_VERSION &&
        Array.isArray(metaPayload.salons)
      ) {
        const list = metaPayload.salons
          .slice()
          .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); })
          .slice(0, MAX_ADMIN_SALONS)
          .map(function (s, idx) {
            const sid = String(s.id || DEFAULT_SALON_ID);
            const settingsName = nameBySid[sid] || '';
            const metaName = String(s.name || '').trim();
            const picked =
              (settingsName && settingsName !== 'Salon của tôi' ? settingsName : '') ||
              (metaName && metaName !== 'Sổ Lương' ? metaName : '') ||
              settingsName ||
              'Salon của tôi';
            return {
              id: sid,
              name: picked,
              order: idx
            };
          });
        authState.adminSalons = list;
        list.forEach(function (s) {
          if (s && s.id && s.name && s.name !== 'Salon của tôi') {
            setCachedSalonName(s.id, s.name);
          }
        });
        return list;
      }

      // First-time clean initialization: wipe legacy sample data and create 4 clean salons: 1, 2, 3, 4
      return await initializeCleanAdminSalons(adminId);
    } catch (err) {
      console.error('loadAdminSalons error:', err);
      if (!Array.isArray(authState.adminSalons) || !authState.adminSalons.length) {
        authState.adminSalons = DEFAULT_ADMIN_SALONS.map(function (s) {
          return { id: s.id, name: s.name, order: s.order };
        });
      }
      return authState.adminSalons;
    }
  }

  async function loadOwnerDashboardSalons(ownerId, salonLimit) {
    const client = getClient();
    const limit = Math.max(1, Math.min(MAX_ADMIN_SALONS, Math.trunc(Number(salonLimit) || 1)));
    if (!client || !ownerId) return [];
    try {
      const [metaRes, allSettingsRes] = await Promise.all([
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', ownerId)
          .eq('salon_id', ADMIN_SALONS_META_ID)
          .order('updated_at', { ascending: false })
          .limit(1),
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', ownerId)
          .neq('salon_id', ADMIN_SALONS_META_ID)
          .order('updated_at', { ascending: false })
      ]);

      const nameBySid = {};
      if (allSettingsRes && !allSettingsRes.error && Array.isArray(allSettingsRes.data)) {
        allSettingsRes.data.forEach(function (r) {
          try {
            if (!r) return;
            const rSid = r.salon_id || DEFAULT_SALON_ID;
            if (nameBySid[rSid]) return;
            const rPayload = getRowJson(r, ['data', 'settings_data', 'settings', 'payload']);
            const sObj = rPayload && rPayload.settings && typeof rPayload.settings === 'object' ? rPayload.settings : rPayload;
            const nm = sObj ? String(sObj.appName || sObj.name || '').trim() : '';
            if (nm && nm !== 'Sổ Lương') {
              nameBySid[rSid] = nm;
            }
          } catch (e) { /* ignore */ }
        });
      }

      const metaRow =
        metaRes && Array.isArray(metaRes.data) && metaRes.data.length > 0
          ? metaRes.data[0]
          : null;
      const metaPayload = metaRow
        ? getRowJson(metaRow, ['data', 'settings_data', 'settings', 'payload'])
        : null;

      let list = [];
      if (metaPayload && Array.isArray(metaPayload.salons) && metaPayload.salons.length > 0) {
        list = metaPayload.salons
          .slice()
          .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); })
          .slice(0, limit)
          .map(function (s, idx) {
            const sid = String(s.id || DEFAULT_SALON_ID);
            const settingsName = nameBySid[sid] || '';
            const metaName = String(s.name || '').trim();
            const picked = (settingsName && settingsName !== 'Salon của tôi' ? settingsName : '') ||
              (metaName && metaName !== 'Sổ Lương' ? metaName : '') ||
              settingsName ||
              ('Salon ' + (idx + 1));
            return {
              id: sid,
              name: picked,
              order: idx
            };
          });
      } else {
        const defaultName = nameBySid[DEFAULT_SALON_ID] || 'Salon 1';
        list = [{ id: DEFAULT_SALON_ID, name: defaultName, order: 0 }];
      }

      // Ensure list has up to `limit` slots if owner was granted more salons
      const existingIds = new Set(list.map(function (s) { return s.id; }));
      let nextNum = 2;
      while (list.length < limit) {
        while (existingIds.has('salon_' + nextNum)) nextNum++;
        const sid = 'salon_' + nextNum;
        existingIds.add(sid);
        list.push({ id: sid, name: 'Salon ' + (list.length + 1), order: list.length });
      }

      await saveAdminSalons(ownerId, list);
      return authState.adminSalons;
    } catch (err) {
      console.error('loadOwnerDashboardSalons error:', err);
      return authState.adminSalons || [];
    }
  }

  async function loadSalonNetIncomes(ownerId, salons) {
    const client = getClient();
    const list = Array.isArray(salons) ? salons : [];
    const result = {};
    list.forEach(function (s) {
      if (s && s.id) result[s.id] = 0;
    });
    if (!client || !ownerId || !list.length || !App.calc || typeof App.calc.calculateSalonMonthlySummary !== 'function') {
      authState.salonNetIncomes = result;
      return result;
    }

    authState.salonNetIncomesLoading = true;
    try {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const monthStr = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const startISO = year + '-' + monthStr + '-01';
      const endISO = year + '-' + monthStr + '-' + String(lastDay).padStart(2, '0');

      const [settingsRes, dailyRes] = await Promise.all([
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', ownerId)
          .order('updated_at', { ascending: false }),
        client
          .from('daily_records')
          .select('*')
          .eq('user_id', ownerId)
          .gte('work_date', startISO)
          .lte('work_date', endISO)
      ]);

      const settingsBySalon = {};
      if (settingsRes && !settingsRes.error && Array.isArray(settingsRes.data)) {
        settingsRes.data.forEach(function (row) {
          const sid = (row && row.salon_id) || DEFAULT_SALON_ID;
          if (sid === ADMIN_SALONS_META_ID || settingsBySalon[sid]) return;
          const payload = getRowJson(row, ['data', 'settings_data', 'settings', 'payload']);
          if (payload) settingsBySalon[sid] = payload;
        });
      }

      const dailyBySalon = {};
      if (dailyRes && !dailyRes.error && Array.isArray(dailyRes.data)) {
        dailyRes.data.forEach(function (row) {
          const sid = (row && row.salon_id) || DEFAULT_SALON_ID;
          const wDate = normalizeWorkDateKey(row && row.work_date);
          const payload = getRowJson(row, ['data', 'record_data', 'daily_data', 'payload']);
          if (!wDate || !payload) return;
          if (!dailyBySalon[sid]) dailyBySalon[sid] = [];
          dailyBySalon[sid].push({ date: wDate, payload: payload });
        });
      }

      list.forEach(function (s) {
        if (!s || !s.id) return;
        try {
          const payloadObj = settingsBySalon[s.id] || null;
          const rawSettingsObj =
            payloadObj && payloadObj.settings && typeof payloadObj.settings === 'object'
              ? payloadObj.settings
              : payloadObj;
          const logoStr = rawSettingsObj && typeof rawSettingsObj.salonLogo === 'string'
            ? rawSettingsObj.salonLogo.trim()
            : '';
          const cleanLogo = isValidSalonLogoUrl(logoStr) ? logoStr : '';
          authState.salonLogosById = authState.salonLogosById || {};
          authState.salonLogosById[s.id] = cleanLogo;
          if (cleanLogo) {
            try {
              const rawMap = localStorage.getItem('so_luong_salon_logos_cache_v1');
              const map = rawMap ? JSON.parse(rawMap) : {};
              map[s.id] = cleanLogo;
              localStorage.setItem('so_luong_salon_logos_cache_v1', JSON.stringify(map));
            } catch (e) { /* ignore */ }
          }
          const settingsName = rawSettingsObj ? String(rawSettingsObj.appName || rawSettingsObj.name || '').trim() : '';
          if (settingsName && settingsName !== 'Salon của tôi' && settingsName !== 'Sổ Lương') {
            s.name = settingsName;
            setCachedSalonName(s.id, settingsName);
          }

          const tempState = typeof storage.createDefaultState === 'function'
            ? storage.createDefaultState()
            : storage.loadState();
          if (settingsBySalon[s.id]) {
            applySettingsPayloadToState(tempState, settingsBySalon[s.id]);
          }
          (dailyBySalon[s.id] || []).forEach(function (rec) {
            applyDayPayloadToState(tempState, rec.date, rec.payload);
          });
          const summary = App.calc.calculateSalonMonthlySummary(year, month, tempState);
          const netVal = Math.trunc(Number(summary && summary.salonNetIncome) || 0);
          result[s.id] = Number.isFinite(netVal) ? netVal : 0;
        } catch (calcErr) {
          console.error('loadSalonNetIncomes calc error for', s.id, calcErr);
          result[s.id] = 0;
        }
      });
    } catch (err) {
      console.error('loadSalonNetIncomes error:', err);
    } finally {
      authState.salonNetIncomesLoading = false;
      authState.salonNetIncomes = result;
    }
    return result;
  }

  let inspectRequestSeq = 0;

  async function openAdminSalon(salonId, getStateFn, initialName) {
    if (authState.inspectingOwner && authState.inspectingOwner.ownerId) {
      return await inspectOwnerSalon(
        authState.inspectingOwner.ownerId,
        authState.inspectingOwner.ownerEmail,
        salonId,
        initialName,
        { openDirectSalon: true }
      );
    }
    inspectRequestSeq++;
    const client = getClient();
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!client || !adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền truy cập salon này.' };
    }
    authState.inspectingOwner = null;
    clearInspectSession(adminId);
    const sid = String(salonId || DEFAULT_SALON_ID);
    const salonMeta = (authState.adminSalons || []).find(function (s) { return s && s.id === sid; });
    if (!salonMeta) {
      return { ok: false, error: 'Không tìm thấy ô salon này.' };
    }

    const resolvedInitialName = String(
      initialName ||
      (salonMeta && salonMeta.name) ||
      getCachedSalonName(sid) ||
      ''
    ).trim();

    if (authState.activeSalonId && authState.activeSalonId !== sid && typeof getStateFn === 'function') {
      try { await flushPendingSync(getStateFn()); } catch (e) { /* ignore */ }
    }
    cleanupRealtime();

    authState.activeSalonId = sid;
    authState.adminView = 'salon';
    setActiveSalonId(sid);
    setSavedAdminView('salon');
    clearLocalAccountData({
      resetInMemoryState: true,
      nextOwnerId: adminId,
      nextSalonId: sid,
      nextSalonName: resolvedInitialName
    });

    await loadOwnerStaffAccounts();

    const curState = typeof storage.createDefaultState === 'function'
      ? storage.createDefaultState()
      : storage.loadState();
    if (resolvedInitialName && curState && curState.settings) {
      curState.settings.appName = resolvedInitialName;
    }
    try {
      const cloudRes = await fetchCloudStateForOwner(adminId, curState, sid);
      authState.cloudLoadFailed = false;
      if (!cloudRes.hasSettingsRow) {
        const blankOrMerged = cloudRes.hasCloudData
          ? cloudRes.state
          : (typeof storage.createDefaultState === 'function'
              ? storage.createDefaultState()
              : storage.loadState());
        blankOrMerged.settings = blankOrMerged.settings || {};
        blankOrMerged.settings.appName = resolvedInitialName || 'Salon của tôi';
        setCachedSalonName(sid, blankOrMerged.settings.appName);
        const emptySettingsPayload = extractSettingsPayload(blankOrMerged);
        const initRes = await upsertUserSettings(client, adminId, emptySettingsPayload, sid);
        if (!initRes.error) {
          authState.lastSyncedSettingsJson = JSON.stringify(emptySettingsPayload);
        }
        markCloudMigratedForUser(adminId);
        setDataOwnerUserId(adminId);
        authState.applyingRemote = true;
        try {
          storage.saveStateRaw(blankOrMerged);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(blankOrMerged);
          }
        } finally {
          authState.applyingRemote = false;
        }
      } else {
        if (cloudRes.state && cloudRes.state.settings && cloudRes.state.settings.appName) {
          salonMeta.name = cloudRes.state.settings.appName;
          setCachedSalonName(sid, cloudRes.state.settings.appName);
        } else if (resolvedInitialName && cloudRes.state && cloudRes.state.settings) {
          cloudRes.state.settings.appName = resolvedInitialName;
        }
        markCloudMigratedForUser(adminId);
        setDataOwnerUserId(adminId);
        authState.applyingRemote = true;
        try {
          storage.saveStateRaw(cloudRes.state);
          if (typeof authState.onStateReplaced === 'function') {
            authState.onStateReplaced(cloudRes.state);
          }
        } finally {
          authState.applyingRemote = false;
        }
      }
    } catch (cloudErr) {
      console.error('openAdminSalon fetchCloudStateForOwner error:', cloudErr);
      authState.cloudLoadFailed = true;
    }

    subscribeOwnerDataRealtime(adminId, getStateFn, sid);
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    return { ok: true, salonId: sid };
  }

  function resolveSalonDisplayName(opts) {
    try {
      const o = opts || {};
      const clean = function (val) {
        const s = val === undefined || val === null ? '' : String(val).trim();
        return s && s !== 'Sổ Lương' ? s : '';
      };
      const settingsObj = o.salonSettings && typeof o.salonSettings === 'object' ? o.salonSettings : null;
      const settingsName = o.hasSettingsRow !== false && settingsObj
        ? clean(settingsObj.name || settingsObj.appName)
        : '';
      let salonName = '';
      if (Array.isArray(o.salons) && o.salonId) {
        const matched = o.salons.find(function (s) { return s && s.id === o.salonId; });
        salonName = clean(matched && matched.name);
      }
      if (!salonName) {
        salonName = clean(o.salonName);
      }
      if (settingsName && settingsName !== 'Salon của tôi') {
        return settingsName;
      }
      if (salonName && salonName !== 'Salon của tôi') {
        return salonName;
      }
      return settingsName || salonName || 'Salon của tôi';
    } catch (e) {
      return 'Salon của tôi';
    }
  }

  async function inspectOwnerSalon(ownerId, ownerEmail, salonId, salonName, opts) {
    const client = getClient();
    const adminId = authState.session && authState.session.user ? authState.session.user.id : '';
    if (!client || !adminId || !authState.isAdmin) {
      return { ok: false, error: 'Chỉ Super Admin mới có quyền xem salon.' };
    }
    if (!ownerId) {
      return { ok: false, error: 'Thiếu thông tin chủ salon.' };
    }

    const reqId = ++inspectRequestSeq;
    cleanupRealtime();
    const o = opts || {};

    // Determine owner's salonLimit & salons list (always fetch fresh profile + meta from DB for ownerId)
    let targetProfile = (authState.adminProfiles || []).find(function (p) { return p && p.id === ownerId; }) || null;
    let ownerSalons = [];
    try {
      const [freshProfRes, freshMetaRes, freshAllSettingsRes] = await Promise.all([
        client
          .from('profiles')
          .select('id, email, full_name, salon_limit, is_approved, is_locked')
          .eq('id', ownerId)
          .maybeSingle(),
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', ownerId)
          .eq('salon_id', ADMIN_SALONS_META_ID)
          .order('updated_at', { ascending: false })
          .limit(1),
        client
          .from('user_settings')
          .select('*')
          .eq('user_id', ownerId)
          .neq('salon_id', ADMIN_SALONS_META_ID)
      ]);
      if (reqId !== inspectRequestSeq) return { ok: false, aborted: true };
      if (freshProfRes && !freshProfRes.error && freshProfRes.data) {
        targetProfile = freshProfRes.data;
      }
      const freshNameBySid = {};
      if (freshAllSettingsRes && !freshAllSettingsRes.error && Array.isArray(freshAllSettingsRes.data)) {
        freshAllSettingsRes.data.forEach(function (r) {
          try {
            if (!r) return;
            const rSid = r.salon_id || DEFAULT_SALON_ID;
            const rPayload = getRowJson(r, ['data', 'settings_data', 'settings', 'payload']);
            const sObj = rPayload && rPayload.settings && typeof rPayload.settings === 'object' ? rPayload.settings : rPayload;
            const nm = sObj ? String(sObj.appName || sObj.name || '').trim() : '';
            if (nm && nm !== 'Sổ Lương') {
              freshNameBySid[rSid] = nm;
            }
          } catch (e) { /* ignore */ }
        });
      }
      const freshMetaRow =
        freshMetaRes && !freshMetaRes.error && Array.isArray(freshMetaRes.data) && freshMetaRes.data.length > 0
          ? freshMetaRes.data[0]
          : null;
      const freshMetaPayload = freshMetaRow
        ? getRowJson(freshMetaRow, ['data', 'settings_data', 'settings', 'payload'])
        : null;
      if (freshMetaPayload && Array.isArray(freshMetaPayload.salons) && freshMetaPayload.salons.length > 0) {
        ownerSalons = freshMetaPayload.salons
          .slice()
          .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); })
          .slice(0, MAX_ADMIN_SALONS)
          .map(function (s) {
            const sid = String((s && s.id) || DEFAULT_SALON_ID);
            const sName = freshNameBySid[sid] || '';
            const rawName = String((s && s.name) || '').trim();
            const picked = (sName && sName !== 'Salon của tôi' ? sName : '') ||
              (rawName && rawName !== 'Sổ Lương' ? rawName : '') ||
              sName ||
              'Salon của tôi';
            return {
              id: sid,
              name: picked
            };
          });
      }
    } catch (e) { /* ignore and fallback to ownerSalonMetaMap */ }
    if (reqId !== inspectRequestSeq) return { ok: false, aborted: true };
    const effectiveOwnerEmail = String((targetProfile && targetProfile.email) || ownerEmail || '').trim();
    const ownerLimit = Math.max(1, Math.min(MAX_ADMIN_SALONS, Math.trunc(Number(targetProfile && targetProfile.salon_limit) || 1)));
    if (!ownerSalons.length) {
      const metaInfo = (authState.ownerSalonMetaMap && authState.ownerSalonMetaMap[ownerId]) || null;
      ownerSalons = metaInfo && Array.isArray(metaInfo.salons) && metaInfo.salons.length
        ? metaInfo.salons.slice(0, MAX_ADMIN_SALONS)
        : [{ id: DEFAULT_SALON_ID, name: salonName || 'Salon của tôi' }];
    }
    const isMulti = ownerLimit >= 2 || ownerSalons.length >= 2;

    if (isMulti && !o.openDirectSalon) {
      // Open straight into the multi-salon owner's dashboard in stealth mode
      const prevUnlockedDash =
        o.preservedUnlocked !== undefined
          ? Boolean(o.preservedUnlocked)
          : Boolean(authState.inspectingOwner && authState.inspectingOwner.ownerId === ownerId && authState.inspectingOwner.unlocked);
      authState.inspectingOwner = {
        ownerId: ownerId,
        ownerEmail: effectiveOwnerEmail,
        salonId: '',
        salonName: '',
        salons: ownerSalons,
        salonLimit: ownerLimit,
        isMultiSalon: true,
        readOnly: !prevUnlockedDash,
        unlocked: prevUnlockedDash
      };
      authState.adminSalons = ownerSalons.map(function (s, idx) {
        return { id: String(s.id || DEFAULT_SALON_ID), name: String(s.name || 'Salon của tôi'), order: idx };
      });
      authState.activeSalonId = '';
      authState.adminView = 'dashboard';
      setActiveSalonId('');
      setSavedAdminView('dashboard');
      clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: adminId, clearSalonNames: true });
      saveInspectSession(adminId, authState.inspectingOwner);
      await loadSalonNetIncomes(ownerId, authState.adminSalons);
      if (reqId !== inspectRequestSeq) return { ok: false, aborted: true };
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return { ok: true, view: 'dashboard' };
    }

    const requestedSid = String(salonId || '').trim();
    const hasRequestedInSalons = Boolean(
      requestedSid && ownerSalons.some(function (s) { return s && s.id === requestedSid; })
    );
    const sid = hasRequestedInSalons
      ? requestedSid
      : String((ownerSalons[0] && ownerSalons[0].id) || requestedSid || DEFAULT_SALON_ID);
    const resolvedName = resolveSalonDisplayName({
      salonId: sid,
      salons: ownerSalons,
      salonName: salonName,
      hasSettingsRow: false
    });

    const prevUnlocked =
      o.preservedUnlocked !== undefined
        ? Boolean(o.preservedUnlocked)
        : Boolean(authState.inspectingOwner && authState.inspectingOwner.ownerId === ownerId && authState.inspectingOwner.unlocked);
    authState.inspectingOwner = {
      ownerId: ownerId,
      ownerEmail: effectiveOwnerEmail,
      salonId: sid,
      salonName: resolvedName,
      salons: ownerSalons,
      salonLimit: ownerLimit,
      isMultiSalon: isMulti,
      readOnly: !prevUnlocked,
      unlocked: prevUnlocked
    };
    authState.activeSalonId = sid;
    authState.adminView = 'salon';
    setActiveSalonId('');
    setSavedAdminView('dashboard');

    clearLocalAccountData({
      resetInMemoryState: true,
      nextOwnerId: adminId,
      clearSalonNames: true
    });
    authState.lastSyncedDatesJson = {};
    authState.lastSyncedSettingsJson = '';

    const curState = typeof storage.createDefaultState === 'function'
      ? storage.createDefaultState()
      : storage.loadState();
    if (curState && curState.settings) {
      curState.settings.appName = resolvedName;
    }

    try {
      authState.inspectDiagnostic = '';
      const cloudRes = await fetchCloudStateForOwner(ownerId, curState, sid, {
        byUserIdOnly: !isMulti
      });
      if (reqId !== inspectRequestSeq) return { ok: false, aborted: true };
      authState.cloudLoadFailed = false;
      if (!cloudRes || !cloudRes.hasCloudData) {
        authState.inspectDiagnostic =
          'Chưa có dữ liệu trên cloud cho tài khoản ' +
          (effectiveOwnerEmail || ownerId) +
          ' (user_id: ' + ownerId + ').';
      }
      const loadedState = cloudRes && cloudRes.state ? cloudRes.state : curState;
      const finalName = resolveSalonDisplayName({
        salonId: sid,
        salonSettings: loadedState && loadedState.settings ? loadedState.settings : null,
        hasSettingsRow: Boolean(cloudRes && cloudRes.hasSettingsRow),
        salons: ownerSalons,
        salonName: salonName
      });
      if (loadedState && loadedState.settings) {
        loadedState.settings.appName = finalName;
      }
      if (authState.inspectingOwner) {
        authState.inspectingOwner.salonName = finalName;
      }
      setCachedSalonName(sid, finalName);
      saveInspectSession(adminId, authState.inspectingOwner);
      authState.applyingRemote = true;
      try {
        storage.saveStateRaw(loadedState);
        if (typeof authState.onStateReplaced === 'function') {
          authState.onStateReplaced(loadedState);
        }
      } finally {
        authState.applyingRemote = false;
      }
    } catch (err) {
      console.error('inspectOwnerSalon fetch error:', err);
      authState.cloudLoadFailed = true;
      authState.inspectDiagnostic =
        'Lỗi truy vấn dữ liệu salon (' + sid + '): ' +
        (err && err.message ? err.message : 'Lỗi không xác định');
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return { ok: false, error: err && err.message ? err.message : 'Không thể tải dữ liệu salon.' };
    }

    // Stealth mode: do NOT call subscribeOwnerDataRealtime (zero presence / zero trace)
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    return { ok: true, view: 'salon' };
  }

  function unlockInspectEdit(pin) {
    if (!authState.isAdmin || !authState.inspectingOwner) {
      return { ok: false, error: 'Không ở chế độ xem salon.' };
    }
    const cleaned = String(pin || '').replace(/\s+/g, '').trim();
    if (cleaned !== INSPECT_EDIT_PIN) {
      return { ok: false, error: 'Mã số xác thực không đúng.' };
    }
    authState.inspectingOwner.readOnly = false;
    authState.inspectingOwner.unlocked = true;
    const adminId = authState.session && authState.session.user ? authState.session.user.id : '';
    if (adminId) saveInspectSession(adminId, authState.inspectingOwner);
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    return { ok: true };
  }

  async function exitInspectToSuperAdmin(getStateFn) {
    inspectRequestSeq++;
    const adminId = getAdminSalonOwnerId();
    if (!authState.isAdmin) return;
    if (authState.activeSalonId && !isReadOnlyInspect() && typeof getStateFn === 'function') {
      try { await flushPendingSync(getStateFn()); } catch (e) { /* ignore */ }
    }
    cleanupRealtime();
    authState.inspectingOwner = null;
    authState.inspectDiagnostic = '';
    clearInspectSession(adminId);
    setActiveSalonId('');
    setSavedAdminView('dashboard');
    authState.activeSalonId = '';
    authState.adminView = 'dashboard';
    clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: adminId });
    if (adminId) {
      await loadAdminSalons(adminId);
      await loadAdminProfiles();
      await loadSalonNetIncomes(adminId, authState.adminSalons);
    }
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
  }

  async function exitAdminSalon(getStateFn) {
    inspectRequestSeq++;
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!authState.isAdmin && !authState.isMultiSalonOwner) return;
    if (authState.activeSalonId && !isReadOnlyInspect() && typeof getStateFn === 'function') {
      try { await flushPendingSync(getStateFn()); } catch (e) { /* ignore */ }
    }
    cleanupRealtime();
    if (authState.inspectingOwner && authState.inspectingOwner.isMultiSalon && authState.activeSalonId) {
      // Return to inspected owner's multi-salon dashboard
      authState.inspectingOwner.salonId = '';
      authState.inspectingOwner.salonName = '';
      authState.activeSalonId = '';
      authState.adminView = 'dashboard';
      clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: adminId });
      saveInspectSession(adminId, authState.inspectingOwner);
      await loadSalonNetIncomes(authState.inspectingOwner.ownerId, authState.adminSalons);
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return;
    }
    authState.inspectingOwner = null;
    clearInspectSession(adminId);
    setActiveSalonId('');
    setSavedAdminView('dashboard');
    authState.activeSalonId = '';
    authState.adminView = 'dashboard';
    clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: adminId });
    if (adminId) {
      if (authState.isAdmin) {
        await loadAdminSalons(adminId);
        await loadAdminProfiles();
      } else {
        await loadOwnerDashboardSalons(adminId, authState.salonLimit);
      }
      await loadSalonNetIncomes(adminId, authState.adminSalons);
    }
    if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
  }

  async function createAdminSalon(name) {
    const client = getClient();
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!client || !adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền tạo salon.' };
    }
    const maxAllowed = authState.isAdmin ? MAX_ADMIN_SALONS : authState.salonLimit;
    const current = Array.isArray(authState.adminSalons) ? authState.adminSalons.slice() : [];
    if (current.length >= maxAllowed) {
      return { ok: false, error: 'Đã đạt giới hạn tối đa ' + maxAllowed + ' salon.' };
    }
    const existingIds = new Set(current.map(function (s) { return s && s.id; }));
    let num = 2;
    while (existingIds.has('salon_' + num)) num++;
    const newId = 'salon_' + num;
    const salonName = String(name || '').trim() || ('Salon ' + (current.length + 1));

    const blankState = typeof storage.createDefaultState === 'function'
      ? storage.createDefaultState()
      : storage.loadState();
    blankState.settings = blankState.settings || {};
    blankState.settings.appName = salonName;
    const sRes = await upsertUserSettings(client, adminId, extractSettingsPayload(blankState), newId);
    if (sRes && sRes.error) {
      return { ok: false, error: sRes.error.message };
    }

    current.push({ id: newId, name: salonName, order: current.length });
    const saveRes = await saveAdminSalons(adminId, current);
    if (!saveRes.ok) return saveRes;
    return { ok: true, salon: current[current.length - 1] };
  }

  async function renameAdminSalon(salonId, newName) {
    const client = getClient();
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!client || !adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền đổi tên salon.' };
    }
    const trimmed = String(newName || '').trim();
    if (!trimmed) return { ok: false, error: 'Tên salon không được để trống.' };

    const current = Array.isArray(authState.adminSalons) ? authState.adminSalons.slice() : [];
    const target = current.find(function (s) { return s && s.id === salonId; });
    if (!target) return { ok: false, error: 'Không tìm thấy salon.' };
    target.name = trimmed;

    const saveRes = await saveAdminSalons(adminId, current);
    if (!saveRes.ok) return saveRes;

    try {
      const settingsRes = await client
        .from('user_settings')
        .select('*')
        .eq('user_id', adminId)
        .eq('salon_id', salonId)
        .maybeSingle();
      const existingPayload = settingsRes && settingsRes.data
        ? getRowJson(settingsRes.data, ['data', 'settings_data', 'settings', 'payload'])
        : null;
      const base = typeof storage.createDefaultState === 'function'
        ? storage.createDefaultState()
        : storage.loadState();
      if (existingPayload) applySettingsPayloadToState(base, existingPayload);
      base.settings = base.settings || {};
      base.settings.appName = trimmed;
      await upsertUserSettings(client, adminId, extractSettingsPayload(base), salonId);
    } catch (e) {
      console.error('renameAdminSalon sync settings error:', e);
    }
    return { ok: true };
  }

  async function moveAdminSalon(salonId, direction) {
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền.' };
    }
    const current = Array.isArray(authState.adminSalons) ? authState.adminSalons.slice() : [];
    const idx = current.findIndex(function (s) { return s && s.id === salonId; });
    if (idx === -1) return { ok: false, error: 'Không tìm thấy salon.' };
    const nextIdx = idx + (direction < 0 ? -1 : 1);
    if (nextIdx < 0 || nextIdx >= current.length) return { ok: true };
    const tmp = current[idx];
    current[idx] = current[nextIdx];
    current[nextIdx] = tmp;
    return saveAdminSalons(adminId, current);
  }

  async function swapAdminSalons(fromId, toId) {
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền.' };
    }
    if (!fromId || !toId || fromId === toId) return { ok: true };
    const current = Array.isArray(authState.adminSalons) ? authState.adminSalons.slice() : [];
    const fromIdx = current.findIndex(function (s) { return s && s.id === fromId; });
    const toIdx = current.findIndex(function (s) { return s && s.id === toId; });
    if (fromIdx === -1 || toIdx === -1) return { ok: false, error: 'Không tìm thấy salon.' };
    const tmp = current[fromIdx];
    current[fromIdx] = current[toIdx];
    current[toIdx] = tmp;
    return saveAdminSalons(adminId, current);
  }

  async function deleteAdminSalon(salonId) {
    const client = getClient();
    const adminId = authState.isAdmin
      ? getAdminSalonOwnerId()
      : (authState.session && authState.session.user ? authState.session.user.id : '');
    if (!client || !adminId || (!authState.isAdmin && !authState.isMultiSalonOwner)) {
      return { ok: false, error: 'Không có quyền xóa salon.' };
    }
    const current = Array.isArray(authState.adminSalons) ? authState.adminSalons.slice() : [];
    const next = current.filter(function (s) { return s && s.id !== salonId; });
    try {
      await client.from('daily_records').delete().eq('user_id', adminId).eq('salon_id', salonId);
      await client.from('user_settings').delete().eq('user_id', adminId).eq('salon_id', salonId);
      await client.from('staff_access').delete().eq('salon_owner_id', adminId).eq('salon_id', salonId);
    } catch (delErr) {
      console.error('deleteAdminSalon cleanup error:', delErr);
    }
    const saveRes = await saveAdminSalons(adminId, next);
    if (authState.activeSalonId === salonId) {
      setActiveSalonId('');
      authState.activeSalonId = '';
      authState.adminView = 'dashboard';
      clearLocalAccountData({ resetInMemoryState: true, nextOwnerId: adminId });
    }
    return saveRes;
  }

  async function signOut() {
    authState.manualSignOut = true;
    const client = getClient();
    const prevUid = authState.session && authState.session.user ? authState.session.user.id : '';
    cleanupRealtime();
    cleanupProfileRealtime();
    clearInspectSession(prevUid);
    authState.mode = 'anonymous';
    authState.session = null;
    authState.profile = null;
    authState.staffAccess = null;
    authState.isAdmin = false;
    authState.isMultiSalonOwner = false;
    authState.isTrial = false;
    authState.trialStartedAt = '';
    authState.trialEndsAt = '';
    authState.accountStatus = 'anonymous';
    authState.salonLimit = 1;
    authState.adminView = 'salon';
    authState.activeSalonId = DEFAULT_SALON_ID;
    authState.adminSalons = [];
    authState.salonNetIncomes = {};
    authState.ownerSalonMetaMap = {};
    authState.inspectingOwner = null;
    clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true, clearSavedCreds: false });
    if (storage && typeof storage.clearAIConfig === 'function') {
      storage.clearAIConfig();
    }
    if (client) {
      try { await client.auth.signOut(); } catch (e) { /* ignore */ }
    }
    // Even if the network call failed, make sure no session token / role cache / payroll data stays on the device.
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (
          /^sb-.*-auth-token/i.test(k) ||
          /^supabase\.auth\./i.test(k) ||
          k === ROLE_CACHE_KEY
        ) {
          localStorage.removeItem(k);
        }
      });
    } catch (e) { /* ignore */ }
    authState.offlineFallback = false;
    authState.cloudLoadFailed = false;
    if (typeof authState.onAuthChanged === 'function') {
      authState.onAuthChanged(authState);
    }
  }

  async function deleteSalonLogo(salonId, excludeExt) {
    try {
      if (isReadOnlyInspect()) {
        return { ok: false, error: 'Đang ở chế độ Chỉ xem.' };
      }
      const client = getClient();
      const userId = getEffectiveOwnerId();
      const sid = String(salonId || getEffectiveSalonId() || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
      if (!client || !userId || authState.mode !== 'owner') {
        return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ salon.' };
      }
      const skipExt = String(excludeExt || '').trim().toLowerCase();
      const paths = ['png', 'jpg', 'jpeg', 'webp']
        .filter(function (e) { return e !== skipExt; })
        .map(function (e) { return userId + '/' + sid + '.' + e; });
      if (paths.length) {
        await client.storage.from('salon-logos').remove(paths);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Không thể xóa logo cũ trên Storage.' };
    }
  }

  async function uploadSalonLogo(salonId, dataUrl) {
    try {
      if (isReadOnlyInspect()) {
        return { ok: false, error: 'Đang ở chế độ Chỉ xem.' };
      }
      const client = getClient();
      const userId = getEffectiveOwnerId();
      const sid = String(salonId || getEffectiveSalonId() || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
      if (!client || !userId || authState.mode !== 'owner') {
        return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ salon.' };
      }
      const raw = String(dataUrl || '').trim();
      if (raw.indexOf('data:image/') !== 0) {
        return { ok: false, error: 'Định dạng ảnh không hợp lệ.' };
      }
      const mimeMatch = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!mimeMatch) {
        return { ok: false, error: 'Không giải mã được dữ liệu ảnh base64.' };
      }
      const mimeType = mimeMatch[1].toLowerCase();
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'webp';
      const binStr = atob(mimeMatch[2]);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const filePath = userId + '/' + sid + '.' + ext;

      const upRes = await client.storage
        .from('salon-logos')
        .upload(filePath, blob, {
          upsert: true,
          contentType: mimeType,
          cacheControl: '3600'
        });
      if (upRes && upRes.error) {
        return { ok: false, error: upRes.error.message || 'Lỗi upload lên Supabase Storage (salon-logos).' };
      }
      await deleteSalonLogo(sid, ext);
      const pubRes = client.storage.from('salon-logos').getPublicUrl(filePath);
      const baseUrl = pubRes && pubRes.data && pubRes.data.publicUrl ? String(pubRes.data.publicUrl).trim() : '';
      if (!baseUrl) {
        return { ok: false, error: 'Không lấy được Public URL từ Supabase Storage.' };
      }
      const finalUrl = baseUrl + (baseUrl.indexOf('?') === -1 ? '?t=' : '&t=') + Date.now();
      return { ok: true, url: finalUrl, path: filePath };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi upload logo lên Supabase Storage.' };
    }
  }

  async function saveUserSettingsNow(st) {
    try {
      if (isReadOnlyInspect()) {
        return { ok: false, error: 'Đang ở chế độ Chỉ xem. Nhấn "Chỉnh sửa" và nhập mã xác thực để lưu.' };
      }
      const client = getClient();
      const userId = getEffectiveOwnerId();
      const salonId = getEffectiveSalonId();
      if (!client || !userId || authState.mode !== 'owner') {
        return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ salon.' };
      }
      if (!salonId) {
        return { ok: false, error: 'Chưa xác định được salon_id hiện tại.' };
      }
      const settingsPayload = extractSettingsPayload(st || {});
      const res = await upsertUserSettings(client, userId, settingsPayload, salonId);
      if (res && res.error) {
        return { ok: false, error: res.error.message || 'Lỗi RLS/DB khi lưu cài đặt lên Supabase.' };
      }
      authState.pendingSettings = false;
      authState.lastSyncedSettingsJson = JSON.stringify(settingsPayload);
      if (settingsPayload && settingsPayload.settings && typeof settingsPayload.settings.salonLogo === 'string') {
        const savedLogo = settingsPayload.settings.salonLogo.trim();
        authState.salonLogosById = authState.salonLogosById || {};
        authState.salonLogosById[salonId] = isValidSalonLogoUrl(savedLogo) ? savedLogo : '';
      }
      if (st && Array.isArray(st.employees)) {
        syncStaffAccessEmployeeNames(st.employees);
      }
      try {
        const bc = client.channel('salon-settings-' + userId + '-' + salonId);
        bc.subscribe(function (status) {
          if (status === 'SUBSCRIBED') {
            bc.send({
              type: 'broadcast',
              event: 'settings_updated',
              payload: { salonId: salonId, ts: Date.now() }
            }).finally(function () {
              setTimeout(function () {
                try { client.removeChannel(bc); } catch (e) { /* ignore */ }
              }, 400);
            });
          }
        });
      } catch (e) { /* ignore */ }
      return { ok: true };
    } catch (err) {
      console.error('saveUserSettingsNow error:', err);
      return { ok: false, error: (err && err.message) || 'Lỗi lưu cài đặt lên Supabase.' };
    }
  }

  async function fetchCurrentSalonKioskConfig() {
    try {
      const client = getClient();
      const userId = getEffectiveOwnerId();
      const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
      if (!client || !userId || authState.mode !== 'owner') {
        return { ok: false, error: 'Chưa đăng nhập tài khoản Chủ salon.' };
      }
      const res = await client
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (res && res.error) {
        return { ok: false, error: res.error.message || 'Lỗi tải cấu hình Kiosk.' };
      }
      const row = res && Array.isArray(res.data) && res.data[0] ? res.data[0] : null;
      const raw = getRowJson(row, ['data', 'settings_data', 'settings', 'payload']) || {};
      const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
      return {
        ok: true,
        salonId: salonId,
        kiosk_pin: /^\d{6}$/.test(String(s.kiosk_pin || '').trim()) ? String(s.kiosk_pin).trim() : '',
        kiosk_pin_reset: Boolean(s.kiosk_pin_reset),
        kiosk_recovery_code: String(s.kiosk_recovery_code || '').trim().toUpperCase()
      };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi kết nối.' };
    }
  }

  async function getManagerKioskStatus() {
    const client = getClient();
    if (!client || authState.mode !== 'staff' || !authState.staffAccess || !authState.staffAccess.is_manager) {
      return { ok: false, error: 'Không có quyền Quản lý.' };
    }
    try {
      const res = await client.rpc('get_manager_kiosk_status');
      if (res && res.error) {
        return {
          ok: false,
          missingRpc: /get_manager_kiosk_status|PGRST202|42883|schema cache/i.test(String(res.error.message || res.error.code || '')),
          error: res.error.message || 'Lỗi kiểm tra trạng thái Kiosk.'
        };
      }
      if (!res || !res.data || res.data.ok !== true) {
        return { ok: false, error: (res && res.data && res.data.error) || 'Không kiểm tra được trạng thái Kiosk.' };
      }
      return { ok: true, has_pin: Boolean(res.data.has_pin === true) };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi kết nối.' };
    }
  }

  async function verifyManagerKioskPin(pin) {
    const client = getClient();
    if (!client || authState.mode !== 'staff' || !authState.staffAccess || !authState.staffAccess.is_manager) {
      return { ok: false, error: 'Không có quyền Quản lý.' };
    }
    const cleanPin = String(pin || '').trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return { ok: true, valid: false };
    }
    try {
      const res = await client.rpc('verify_manager_kiosk_pin', { p_pin: cleanPin });
      if (res && res.error) {
        return {
          ok: false,
          missingRpc: /verify_manager_kiosk_pin|PGRST202|42883|schema cache/i.test(String(res.error.message || res.error.code || '')),
          error: res.error.message || 'Lỗi xác thực mật khẩu Kiosk.'
        };
      }
      if (!res || !res.data || res.data.ok !== true) {
        return { ok: false, error: (res && res.data && res.data.error) || 'Không xác thực được mật khẩu Kiosk.' };
      }
      return { ok: true, valid: Boolean(res.data.valid === true) };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi kết nối.' };
    }
  }

  async function saveCurrentSalonKioskConfig(patch, currentState) {
    try {
      const st = currentState || (storage && typeof storage.loadState === 'function' ? storage.loadState() : null);
      if (!st) return { ok: false, error: 'Không tìm thấy dữ liệu cài đặt.' };
      st.settings = st.settings || {};
      const p = patch || {};
      if ('kiosk_pin' in p) st.settings.kiosk_pin = String(p.kiosk_pin || '').trim();
      if ('kiosk_pin_reset' in p) st.settings.kiosk_pin_reset = Boolean(p.kiosk_pin_reset);
      if ('kiosk_recovery_code' in p) st.settings.kiosk_recovery_code = String(p.kiosk_recovery_code || '').trim().toUpperCase();
      authState.applyingRemote = true;
      try {
        storage.saveStateRaw(st);
      } finally {
        authState.applyingRemote = false;
      }
      const saveRes = await saveUserSettingsNow(st);
      if (!saveRes || !saveRes.ok) {
        return { ok: false, error: (saveRes && saveRes.error) || 'Không lưu được cấu hình Kiosk lên Supabase.' };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi lưu cấu hình Kiosk.' };
    }
  }

  async function recordAttendanceLog(entry) {
    const client = getClient();
    if (!client) return { ok: false, error: 'Supabase SDK chưa sẵn sàng.' };
    try {
      const e = entry || {};
      const isStaff = authState.mode === 'staff' && authState.staffAccess;
      const ownerId = isStaff
        ? String(authState.staffAccess.salon_owner_id || '')
        : getEffectiveOwnerId();
      const salonId = isStaff
        ? String(authState.staffAccess.salon_id || DEFAULT_SALON_ID)
        : (getEffectiveSalonId() || DEFAULT_SALON_ID);
      const staffEmail = isStaff
        ? normalizeEmail(authState.staffAccess.email || authState.staffAccess.staff_email || (authState.session && authState.session.user && authState.session.user.email))
        : normalizeEmail(e.staffEmail);
      const empId = String(
        e.employeeId ||
        (isStaff && (authState.staffAccess.employee_id || authState.staffAccess.staff_id)) ||
        ''
      );
      if (!ownerId || !empId) {
        return { ok: false, error: 'Thiếu thông tin chủ salon hoặc mã nhân viên.' };
      }

      const baseRow = {
        salon_owner_id: ownerId,
        salon_id: salonId,
        employee_id: empId,
        employee_name: String(e.employeeName || 'Nhân viên'),
        staff_email: staffEmail,
        type: e.type === 'out' ? 'out' : 'in',
        work_date: String(e.dateISO || utils.todayISO()),
        time_text: String(e.timeText || ''),
        qr_token: String(e.qrToken || '')
      };
      const extendedRow = Object.assign({}, baseRow, {
        quote_category: String(e.quoteCategory || ''),
        quote_key: String(e.quoteKey || ''),
        quote_text: String(e.quoteText || ''),
        daily_record_type: String(e.dailyRecordType || ''),
        daily_record_text: String(e.dailyRecordText || '')
      });

      let res = await client
        .from('attendance_logs')
        .insert(extendedRow)
        .select('*')
        .maybeSingle();

      if (res && res.error && /column|schema cache/i.test(String(res.error.message || ''))) {
        res = await client
          .from('attendance_logs')
          .insert(baseRow)
          .select('*')
          .maybeSingle();
      }

      if (res && res.error) {
        console.error('recordAttendanceLog insert error:', res.error);
        return { ok: false, error: res.error.message || 'Không thể lưu chấm công lên Supabase.' };
      }

      const saved = (res && res.data) || extendedRow;
      const normalized = {
        id: saved.id || ('att_' + Date.now()),
        employeeId: saved.employee_id,
        employeeName: saved.employee_name || 'Nhân viên',
        staffEmail: saved.staff_email || staffEmail,
        type: saved.type === 'out' ? 'out' : 'in',
        dateISO: saved.work_date,
        dateText: utils.formatDateVN(saved.work_date),
        timeText: saved.time_text || '',
        salonId: saved.salon_id || salonId,
        quoteCategory: saved.quote_category || String(e.quoteCategory || ''),
        quoteKey: saved.quote_key || String(e.quoteKey || ''),
        quoteText: saved.quote_text || String(e.quoteText || ''),
        dailyRecordType: saved.daily_record_type || String(e.dailyRecordType || ''),
        dailyRecordText: saved.daily_record_text || String(e.dailyRecordText || ''),
        createdAt: saved.created_at || new Date().toISOString()
      };
      authState.attendanceLogs = [normalized].concat(
        (Array.isArray(authState.attendanceLogs) ? authState.attendanceLogs : []).filter(function (x) {
          return x && x.id !== normalized.id;
        })
      );
      return { ok: true, log: normalized };
    } catch (err) {
      console.error('recordAttendanceLog exception:', err);
      return { ok: false, error: (err && err.message) || 'Lỗi lưu chấm công.' };
    }
  }

  async function loadAttendanceLogs(opts) {
    const client = getClient();
    if (!client) return { ok: false, error: 'Supabase SDK chưa sẵn sàng.', logs: [] };
    try {
      const o = opts || {};
      const isStaff = authState.mode === 'staff' && authState.staffAccess;
      const ownerId = isStaff
        ? String(authState.staffAccess.salon_owner_id || '')
        : getEffectiveOwnerId();
      const salonId = isStaff
        ? String(authState.staffAccess.salon_id || DEFAULT_SALON_ID)
        : (getEffectiveSalonId() || DEFAULT_SALON_ID);
      if (!ownerId) return { ok: false, error: 'Chưa xác định chủ salon.', logs: [] };

      let query = client
        .from('attendance_logs')
        .select('*')
        .eq('salon_owner_id', ownerId)
        .eq('salon_id', salonId);

      const scopedEmpId = !isStaff && o.employeeId ? String(o.employeeId).trim() : '';
      if (isStaff) {
        const empId = String(authState.staffAccess.employee_id || authState.staffAccess.staff_id || '');
        if (empId) query = query.eq('employee_id', empId);
      } else if (scopedEmpId) {
        query = query.eq('employee_id', scopedEmpId);
      } else if (o.dateISO) {
        query = query.eq('work_date', String(o.dateISO));
      }

      const res = await query
        .order('created_at', { ascending: false })
        .limit(50);

      if (res && res.error) {
        console.error('loadAttendanceLogs error:', res.error);
        return { ok: false, error: res.error.message || 'Lỗi tải dữ liệu chấm công.', logs: [] };
      }

      const mapped = (Array.isArray(res && res.data) ? res.data : []).map(function (r) {
        return {
          id: r.id,
          employeeId: r.employee_id,
          employeeName: r.employee_name || 'Nhân viên',
          staffEmail: r.staff_email || '',
          type: r.type === 'out' ? 'out' : 'in',
          dateISO: r.work_date,
          dateText: utils.formatDateVN(r.work_date),
          timeText: r.time_text || '',
          salonId: r.salon_id || salonId,
          quoteCategory: r.quote_category || '',
          quoteKey: r.quote_key || '',
          quoteText: r.quote_text || '',
          dailyRecordType: r.daily_record_type || '',
          dailyRecordText: r.daily_record_text || '',
          createdAt: r.created_at || ''
        };
      });
      if (scopedEmpId) {
        authState.ownerSelfAttendanceLogs = mapped;
      } else {
        authState.attendanceLogs = mapped;
      }
      return { ok: true, logs: mapped };
    } catch (err) {
      console.error('loadAttendanceLogs exception:', err);
      return { ok: false, error: (err && err.message) || 'Lỗi tải dữ liệu chấm công.', logs: [] };
    }
  }

  async function cancelTodayAttendanceLogs(empId, dateISO) {
    const client = getClient();
    const targetDate = String(dateISO || utils.todayISO());
    const isStaff = authState.mode === 'staff' && authState.staffAccess;
    const ownerId = isStaff
      ? String(authState.staffAccess.salon_owner_id || '')
      : getEffectiveOwnerId();
    const salonId = isStaff
      ? String(authState.staffAccess.salon_id || DEFAULT_SALON_ID)
      : (getEffectiveSalonId() || DEFAULT_SALON_ID);
    const targetEmpId = String(
      empId ||
      (isStaff ? (authState.staffAccess.employee_id || authState.staffAccess.staff_id || '') : '')
    ).trim();

    if (client && ownerId && targetEmpId) {
      try {
        let res = await client.rpc('cancel_today_attendance_logs', {
          p_salon_owner_id: ownerId,
          p_salon_id: salonId,
          p_employee_id: targetEmpId,
          p_work_date: targetDate
        });
        if (res && res.error && /cancel_today_attendance_logs|PGRST202|42883/i.test(res.error.message || res.error.code || '')) {
          res = await client
            .from('attendance_logs')
            .delete()
            .eq('salon_owner_id', ownerId)
            .eq('salon_id', salonId)
            .eq('employee_id', targetEmpId)
            .eq('work_date', targetDate);
        }
        if (res && res.error) {
          console.error('cancelTodayAttendanceLogs delete error:', res.error);
          return { ok: false, error: res.error.message || 'Không thể xóa chấm công trên Supabase.' };
        }
      } catch (err) {
        console.error('cancelTodayAttendanceLogs exception:', err);
        return { ok: false, error: (err && err.message) || 'Lỗi xóa chấm công.' };
      }
    }

    authState.attendanceLogs = (Array.isArray(authState.attendanceLogs) ? authState.attendanceLogs : []).filter(function (x) {
      if (!x) return false;
      const sameDate = String(x.dateISO || '') === targetDate;
      const sameEmp = !targetEmpId || String(x.employeeId || '') === targetEmpId;
      return !(sameDate && sameEmp);
    });
    return { ok: true };
  }

  async function loadSalonDailyAttendanceQuotes(dateISO) {
    const client = getClient();
    const targetDate = String(dateISO || utils.todayISO());
    const fallbackRows = (Array.isArray(authState.attendanceLogs) ? authState.attendanceLogs : [])
      .filter(function (x) { return x && x.dateISO === targetDate; })
      .map(function (x) {
        return {
          employee_id: x.employeeId || '',
          type: x.type || 'in',
          time_text: x.timeText || '',
          quote_key: x.quoteKey || '',
          daily_record_type: x.dailyRecordType || '',
          created_at: x.createdAt || ''
        };
      });
    if (!client) return { ok: false, rows: fallbackRows };
    try {
      const isStaff = authState.mode === 'staff' && authState.staffAccess;
      const ownerId = isStaff
        ? String(authState.staffAccess.salon_owner_id || '')
        : getEffectiveOwnerId();
      const salonId = isStaff
        ? String(authState.staffAccess.salon_id || DEFAULT_SALON_ID)
        : (getEffectiveSalonId() || DEFAULT_SALON_ID);
      if (!ownerId) return { ok: false, rows: fallbackRows };

      const res = await client.rpc('get_salon_daily_attendance_quotes', {
        p_salon_owner_id: ownerId,
        p_salon_id: salonId,
        p_work_date: targetDate
      });
      if (res && res.error) {
        return { ok: false, rows: fallbackRows };
      }
      const rows = Array.isArray(res && res.data) ? res.data : fallbackRows;
      return { ok: true, rows: rows };
    } catch (e) {
      return { ok: false, rows: fallbackRows };
    }
  }

  async function loadOwnerStaffAccounts() {
    const client = getClient();
    const ownerId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
    if (!client || !ownerId || authState.mode !== 'owner') {
      authState.ownerStaffByEmpId = {};
      authState.ownerStaffCodeByEmpId = {};
      authState.ownerStaffAvatarByEmpId = {};
      authState.ownerManagerByEmpId = {};
      authState.ownerAllStaffEmails = new Set();
      authState.ownerStaffList = [];
      return [];
    }
    try {
      let res = await client
        .from('staff_access')
        .select('id, employee_id, staff_id, email, staff_email, login_code, avatar_url, is_active, deleted_at, salon_id, salon_owner_id, is_manager, role, updated_at')
        .eq('salon_owner_id', ownerId)
        .order('updated_at', { ascending: false });
      if (res && res.error && /login_code|avatar_url|is_active|deleted_at|is_manager|role/i.test(res.error.message || '')) {
        res = await client
          .from('staff_access')
          .select('id, employee_id, staff_id, email, staff_email, salon_id, salon_owner_id, updated_at')
          .eq('salon_owner_id', ownerId)
          .order('updated_at', { ascending: false });
      }
      const map = {};
      const codeMap = {};
      const avatarMap = {};
      const mgrMap = {};
      const allEmailSet = new Set();
      const list = [];
      if (res && !res.error && Array.isArray(res.data)) {
        res.data.forEach(function (row) {
          if (!row) return;
          if (row.is_active === false || row.deleted_at) return;
          const em = normalizeEmail(row.email || row.staff_email);
          const rawCode = String(row.login_code || '').replace(/\s+/g, '').toUpperCase();
          const lCode = (/^[A-Z]{10}$/.test(rawCode) || /^\d{10}$/.test(rawCode)) ? rawCode : '';
          const rawAvatar = String(row.avatar_url || '').trim();
          const safeAvatar = (rawAvatar && !/^data:/i.test(rawAvatar) && /^https?:\/\//i.test(rawAvatar)) ? rawAvatar : '';
          if (!em && !lCode) return;
          if (em) allEmailSet.add(em);
          const rowSid = row.salon_id || DEFAULT_SALON_ID;
          if (rowSid !== salonId) return;
          const empId = row.employee_id || row.staff_id || '';
          const isMgr = Boolean(
            row.is_manager === true || String(row.role || '').trim().toLowerCase() === 'manager'
          );
          if (empId) {
            if (em) map[empId] = em;
            if (lCode) codeMap[empId] = lCode;
            if (safeAvatar) avatarMap[empId] = safeAvatar;
            mgrMap[empId] = isMgr;
          }
          list.push({
            id: row.id,
            employee_id: empId,
            email: em,
            staff_email: normalizeEmail(row.staff_email || row.email),
            login_code: lCode,
            avatar_url: safeAvatar,
            salon_id: rowSid,
            salon_owner_id: row.salon_owner_id || ownerId,
            is_manager: isMgr,
            role: isMgr ? 'manager' : 'staff',
            updated_at: row.updated_at || ''
          });
        });
      }
      authState.ownerStaffByEmpId = map;
      authState.ownerStaffCodeByEmpId = codeMap;
      authState.ownerStaffAvatarByEmpId = avatarMap;
      authState.ownerManagerByEmpId = mgrMap;
      authState.ownerAllStaffEmails = allEmailSet;
      authState.ownerStaffList = list;
      return list;
    } catch (err) {
      console.error('loadOwnerStaffAccounts error:', err);
      return authState.ownerStaffList || [];
    }
  }

  async function loadAdminProfiles() {
    const client = getClient();
    if (!client || !authState.isAdmin) return [];
    authState.adminLoading = true;
    try {
      if (!authState.orphanedStaffCleaned) {
        authState.orphanedStaffCleaned = true;
        client.functions
          .invoke('manage-staff-auth', {
            body: { action: 'cleanup_orphaned_staff' }
          })
          .then(function (cleanupRes) {
            if (cleanupRes && cleanupRes.error) {
              return formatEdgeFunctionError('manage-staff-auth', cleanupRes.error);
            }
          })
          .catch(function () { /* ignore if Edge Function not yet redeployed */ });
      }

      const results = await Promise.all([
        client
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        client
          .from('staff_access')
          .select('*')
          .order('updated_at', { ascending: false }),
        client
          .from('user_settings')
          .select('*')
      ]);
      const res = results[0];
      const staffRes = results[1];
      const settingsRes = results[2];
      const staffEmailSet = new Set();
      const staffEmployeePairs = new Set();
      const ownerById = {};
      const ownerSalonMeta = {};

      if (settingsRes && !settingsRes.error && Array.isArray(settingsRes.data)) {
        const metaRowsByOwner = {};
        const salonRowsByOwner = {};
        settingsRes.data.forEach(function (row) {
          try {
            if (!row || !row.user_id) return;
            const uid = row.user_id;
            const sid = row.salon_id || DEFAULT_SALON_ID;
            const payload = getRowJson(row, ['data', 'settings_data', 'settings', 'payload']);
            if (sid === ADMIN_SALONS_META_ID) {
              if (payload && Array.isArray(payload.salons)) {
                metaRowsByOwner[uid] = payload.salons;
              }
              return;
            }
            const settingsObj =
              payload && payload.settings && typeof payload.settings === 'object'
                ? payload.settings
                : payload;
            const extractedName = settingsObj
              ? String(settingsObj.appName || settingsObj.name || '').trim()
              : '';
            const extractedInfo = {
              salonStreet: settingsObj ? String(settingsObj.salonStreet || '').trim() : '',
              salonHouseNumber: settingsObj ? String(settingsObj.salonHouseNumber || '').trim() : '',
              salonPostalCode: settingsObj ? String(settingsObj.salonPostalCode || '').trim() : '',
              salonCity: settingsObj ? String(settingsObj.salonCity || '').trim() : '',
              salonPostalCity: settingsObj ? String(settingsObj.salonPostalCity || '').trim() : '',
              salonEmail: settingsObj ? String(settingsObj.salonEmail || '').trim() : '',
              salonPhone: settingsObj ? String(settingsObj.salonPhone || '').trim() : ''
            };
            if (!salonRowsByOwner[uid]) salonRowsByOwner[uid] = [];
            const existingIdx = salonRowsByOwner[uid].findIndex(function (x) { return x.id === sid; });
            const createdTs = Date.parse(String(row.created_at || row.updated_at || '')) || 0;
            if (existingIdx === -1) {
              salonRowsByOwner[uid].push(
                Object.assign(
                  {
                    id: sid,
                    name: extractedName && extractedName !== 'Sổ Lương' ? extractedName : '',
                    createdTs: createdTs
                  },
                  extractedInfo
                )
              );
            } else {
              if (extractedName && extractedName !== 'Sổ Lương' && extractedName !== 'Salon của tôi') {
                salonRowsByOwner[uid][existingIdx].name = extractedName;
              }
              Object.keys(extractedInfo).forEach(function (k) {
                if (extractedInfo[k]) salonRowsByOwner[uid][existingIdx][k] = extractedInfo[k];
              });
            }
          } catch (e) { /* ignore malformed row */ }
        });
        Object.keys(Object.assign({}, metaRowsByOwner, salonRowsByOwner)).forEach(function (uid) {
          const metaList = Array.isArray(metaRowsByOwner[uid]) ? metaRowsByOwner[uid].slice() : [];
          const rowList = Array.isArray(salonRowsByOwner[uid]) ? salonRowsByOwner[uid].slice() : [];
          const rowBySid = {};
          rowList.forEach(function (r) {
            if (r && r.id) rowBySid[r.id] = r;
          });
          if (metaList.length > 0) {
            metaList.sort(function (a, b) {
              return (Number(a && a.order) || 0) - (Number(b && b.order) || 0);
            });
            ownerSalonMeta[uid] = {
              salons: metaList.map(function (s) {
                const sid = String((s && s.id) || DEFAULT_SALON_ID);
                const rInfo = rowBySid[sid] || {};
                const settingsNm = rInfo.name || '';
                const metaNm = String((s && s.name) || '').trim();
                const picked = (settingsNm && settingsNm !== 'Salon của tôi' ? settingsNm : '') ||
                  (metaNm && metaNm !== 'Sổ Lương' ? metaNm : '') ||
                  settingsNm ||
                  'Salon của tôi';
                return {
                  id: sid,
                  name: picked,
                  salonStreet: rInfo.salonStreet || '',
                  salonHouseNumber: rInfo.salonHouseNumber || '',
                  salonPostalCode: rInfo.salonPostalCode || '',
                  salonCity: rInfo.salonCity || '',
                  salonPostalCity: rInfo.salonPostalCity || '',
                  salonEmail: rInfo.salonEmail || '',
                  salonPhone: rInfo.salonPhone || ''
                };
              }),
              count: metaList.length
            };
          } else if (rowList.length > 0) {
            rowList.sort(function (a, b) {
              if (a.id === DEFAULT_SALON_ID && b.id !== DEFAULT_SALON_ID) return -1;
              if (b.id === DEFAULT_SALON_ID && a.id !== DEFAULT_SALON_ID) return 1;
              return (a.createdTs || 0) - (b.createdTs || 0);
            });
            ownerSalonMeta[uid] = {
              salons: rowList.map(function (r) {
                return {
                  id: r.id,
                  name: r.name || 'Salon của tôi',
                  salonStreet: r.salonStreet || '',
                  salonHouseNumber: r.salonHouseNumber || '',
                  salonPostalCode: r.salonPostalCode || '',
                  salonCity: r.salonCity || '',
                  salonPostalCity: r.salonPostalCity || '',
                  salonEmail: r.salonEmail || '',
                  salonPhone: r.salonPhone || ''
                };
              }),
              count: rowList.length
            };
          }
        });
      }
      authState.ownerSalonMetaMap = ownerSalonMeta;

      if (!res.error && Array.isArray(res.data)) {
        res.data.forEach(function (p) {
          if (p && p.id) {
            ownerById[p.id] = {
              email: p.email || '',
              fullName: p.full_name || ''
            };
          }
        });
      }

      const adminId = authState.session && authState.session.user ? authState.session.user.id : '';
      const adminSalonMap = {};
      (authState.adminSalons || []).forEach(function (s) {
        if (s && s.id) adminSalonMap[s.id] = s.name || s.id;
      });

      if (staffRes && !staffRes.error && Array.isArray(staffRes.data)) {
        authState.adminStaffAccounts = staffRes.data.map(function (row) {
          const em1 = normalizeEmail(row && row.email);
          const em2 = normalizeEmail(row && row.staff_email);
          const em = em1 || em2;
          const empId = String((row && (row.employee_id || row.staff_id)) || '').trim();
          if (em1) staffEmailSet.add(em1);
          if (em2) staffEmailSet.add(em2);
          if (em1 && empId) staffEmployeePairs.add(em1 + '|' + empId);
          if (em2 && empId) staffEmployeePairs.add(em2 + '|' + empId);
          const ownerInfo = (row && row.salon_owner_id && ownerById[row.salon_owner_id]) || null;
          const sid = (row && row.salon_id) || DEFAULT_SALON_ID;
          const salonLabel =
            row && row.salon_owner_id === adminId && adminSalonMap[sid]
              ? adminSalonMap[sid] + ' (' + sid + ')'
              : sid;
          return {
            id: row.id,
            email: em,
            staff_email: em2 || em1,
            employee_id: empId,
            salon_owner_id: row.salon_owner_id || '',
            salon_id: sid,
            ownerEmail: ownerInfo ? ownerInfo.email : '',
            salonLabel: salonLabel,
            updated_at: row.updated_at || ''
          };
        });
      } else {
        if (staffRes && staffRes.error) {
          console.warn('loadAdminProfiles staff_access query warning:', staffRes.error);
        }
        authState.adminStaffAccounts = [];
      }
      authState.adminStaffEmailSet = staffEmailSet;
      authState.adminStaffEmployeePairs = staffEmployeePairs;

      if (!res.error && Array.isArray(res.data)) {
        authState.adminProfiles = res.data.filter(function (p) {
          if (!p) return false;
          const roleLower = String(p.role || '').trim().toLowerCase();
          if (roleLower === 'staff') return false;
          const uMetaRole = String(
            (p.user_metadata && p.user_metadata.role) ||
              (p.raw_user_meta_data && p.raw_user_meta_data.role) ||
              ''
          ).trim().toLowerCase();
          if (uMetaRole === 'staff') return false;
          const em = normalizeEmail(p.email);
          if (em && staffEmailSet.has(em)) return false;
          return true;
        });
      }
      authState.adminProfilesLoadedAt = Date.now();
      return authState.adminProfiles;
    } finally {
      authState.adminLoading = false;
    }
  }

  function getSuperAdminProfiles() {
    return (Array.isArray(authState.adminProfiles) ? authState.adminProfiles : []).filter(function (p) {
      if (!p) return false;
      const roleLower = String(p.role || '').trim().toLowerCase();
      const em = normalizeEmail(p.email);
      return isAdminRole(roleLower) || em === PRIMARY_ADMIN_EMAIL;
    });
  }

  async function setProfileApproved(profileId, approved) {
    const client = getClient();
    if (!client || !authState.isAdmin) return { ok: false, error: 'Không có quyền Super Admin.' };
    const target = (authState.adminProfiles || []).find(function (p) { return p && p.id === profileId; });
    const nextVersion = Math.max(1, Math.trunc(Number(target && target.session_version) || 1) + 1);
    const patch = approved
      ? { is_approved: true, is_locked: false, activated_at: new Date().toISOString() }
      : {
          is_approved: false,
          is_locked: true,
          activated_at: null,
          revoked_at: new Date().toISOString(),
          session_version: nextVersion
        };
    let res = await client
      .from('profiles')
      .update(patch)
      .eq('id', profileId);
    if (res.error && /is_locked|activated_at|revoked_at|session_version/i.test(res.error.message || '')) {
      res = await client
        .from('profiles')
        .update(approved ? { is_approved: true, is_locked: false } : { is_approved: false, is_locked: true })
        .eq('id', profileId);
      if (res.error && /is_locked/i.test(res.error.message || '')) {
        res = await client
          .from('profiles')
          .update({ is_approved: Boolean(approved) })
          .eq('id', profileId);
      }
    }
    if (res.error) return { ok: false, error: res.error.message };
    if (!approved && profileId) {
      try {
        const bc = client.channel('account-security-' + profileId);
        bc.subscribe(function (status) {
          if (status === 'SUBSCRIBED') {
            bc.send({
              type: 'broadcast',
              event: 'force_logout',
              payload: { locked: true, reason: 'Tài khoản của bạn đang bị tạm khóa.' }
            }).finally(function () {
              setTimeout(function () {
                try { client.removeChannel(bc); } catch (e) { /* ignore */ }
              }, 400);
            });
          }
        });
      } catch (e) { /* ignore */ }
    }
    await loadAdminProfiles();
    return { ok: true };
  }

  async function setProfileLocked(profileId, locked) {
    const client = getClient();
    if (!client || !authState.isAdmin) return { ok: false, error: 'Không có quyền Super Admin.' };
    const target = (authState.adminProfiles || []).find(function (p) { return p && p.id === profileId; });
    if (target && normalizeEmail(target.email) === PRIMARY_ADMIN_EMAIL) {
      return { ok: false, error: 'Không thể khóa tài khoản Super Admin gốc.' };
    }
    const nextVersion = Math.max(1, Math.trunc(Number(target && target.session_version) || 1) + 1);
    const patch = locked
      ? { is_locked: true, revoked_at: new Date().toISOString(), session_version: nextVersion }
      : { is_locked: false };
    let res = await client
      .from('profiles')
      .update(patch)
      .eq('id', profileId);
    if (res.error && /revoked_at|session_version/i.test(res.error.message || '')) {
      res = await client
        .from('profiles')
        .update({ is_locked: Boolean(locked) })
        .eq('id', profileId);
    }
    if (res.error) return { ok: false, error: res.error.message };
    if (locked && profileId) {
      try {
        const bc = client.channel('account-security-' + profileId);
        bc.subscribe(function (status) {
          if (status === 'SUBSCRIBED') {
            bc.send({
              type: 'broadcast',
              event: 'force_logout',
              payload: { locked: true, reason: 'Tài khoản của bạn đang bị tạm khóa.' }
            }).finally(function () {
              setTimeout(function () {
                try { client.removeChannel(bc); } catch (e) { /* ignore */ }
              }, 400);
            });
          }
        });
      } catch (e) { /* ignore */ }
    }
    await loadAdminProfiles();
    return { ok: true };
  }

  async function setProfileSalonLimit(profileId, limit) {
    const client = getClient();
    if (!client || !authState.isAdmin) return { ok: false, error: 'Không có quyền Super Admin.' };
    const nextLimit = Math.max(1, Math.min(MAX_ADMIN_SALONS, Math.trunc(Number(limit) || 1)));
    const res = await client
      .from('profiles')
      .update({ salon_limit: nextLimit })
      .eq('id', profileId);
    if (res.error) return { ok: false, error: res.error.message };
    await loadAdminProfiles();
    return { ok: true, salonLimit: nextLimit };
  }

  async function setProfileRole(profileId, nextRole) {
    const client = getClient();
    if (!client || !authState.isAdmin) return { ok: false, error: 'Không có quyền Super Admin.' };
    const target = (authState.adminProfiles || []).find(function (p) { return p && p.id === profileId; });
    if (target && normalizeEmail(target.email) === PRIMARY_ADMIN_EMAIL && !isAdminRole(nextRole)) {
      return { ok: false, error: 'Không thể hạ quyền tài khoản Super Admin gốc.' };
    }
    const roleVal = isAdminRole(nextRole) ? 'super_admin' : 'user';
    if (isAdminRole(roleVal)) {
      const currentAdmins = getSuperAdminProfiles();
      const alreadyAdmin = currentAdmins.some(function (p) { return p && p.id === profileId; });
      if (!alreadyAdmin && currentAdmins.length >= MAX_SUPER_ADMINS) {
        return { ok: false, error: 'Đã đạt giới hạn tối đa 5 tài khoản Super Admin.' };
      }
    }
    const patch = isAdminRole(roleVal)
      ? { role: 'super_admin', is_approved: true, is_locked: false }
      : { role: 'user' };
    let res = await client
      .from('profiles')
      .update(patch)
      .eq('id', profileId);
    if (res.error && /check|constraint|enum|role/i.test(res.error.message || '') && roleVal === 'super_admin') {
      res = await client
        .from('profiles')
        .update({ role: 'admin', is_approved: true, is_locked: false })
        .eq('id', profileId);
    }
    if (res.error && /is_locked/i.test(res.error.message || '')) {
      res = await client
        .from('profiles')
        .update(isAdminRole(roleVal) ? { role: roleVal, is_approved: true } : { role: 'user' })
        .eq('id', profileId);
    }
    if (res.error) return { ok: false, error: res.error.message };
    await loadAdminProfiles();
    return { ok: true };
  }

  async function deleteAdminUser(userId, email) {
    const client = getClient();
    if (!client || !authState.isAdmin) return { ok: false, error: 'Không có quyền Admin.' };
    const normEmail = normalizeEmail(email);
    if (normEmail === PRIMARY_ADMIN_EMAIL) {
      return { ok: false, error: 'Không thể xóa tài khoản Admin chính.' };
    }
    if (!userId && !normEmail) {
      return { ok: false, error: 'Thiếu thông tin tài khoản cần xóa.' };
    }
    try {
      let edgeErrMsg = '';
      try {
        const fnRes = await client.functions.invoke('manage-staff-auth', {
          body: {
            action: 'delete_user',
            userId: userId,
            email: normEmail || email || ''
          }
        });
        if (fnRes && fnRes.error) {
          edgeErrMsg = await formatEdgeFunctionError('manage-staff-auth', fnRes.error);
        } else if (fnRes && fnRes.data && fnRes.data.error) {
          edgeErrMsg = fnRes.data.error || '';
        }
      } catch (e) {
        edgeErrMsg = e && e.message ? e.message : '';
      }

      if (userId) {
        try { await client.from('daily_records').delete().eq('user_id', userId); } catch (e) { /* ignore */ }
        try { await client.from('user_settings').delete().eq('user_id', userId); } catch (e) { /* ignore */ }
        try { await client.from('staff_access').delete().eq('salon_owner_id', userId); } catch (e) { /* ignore */ }
      }
      if (normEmail) {
        try { await client.from('staff_access').delete().ilike('email', normEmail); } catch (e) { /* ignore */ }
      }

      let profileDelErr = null;
      if (userId) {
        const pDel = await client.from('profiles').delete().eq('id', userId);
        if (pDel && pDel.error) profileDelErr = pDel.error;
      }
      if (normEmail) {
        const pEmailDel = await client.from('profiles').delete().ilike('email', normEmail);
        if (!profileDelErr && pEmailDel && pEmailDel.error) profileDelErr = pEmailDel.error;
      }

      try {
        if (userId) localStorage.removeItem(TRIAL_META_PREFIX + userId);
      } catch (e) { /* ignore */ }

      if (profileDelErr && edgeErrMsg) {
        return { ok: false, error: profileDelErr.message || edgeErrMsg };
      }

      await loadAdminProfiles();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  async function deleteStaffAccount(target) {
    const client = getClient();
    const ownerId = authState.session && authState.session.user ? authState.session.user.id : '';
    if (!client || !ownerId || (authState.mode !== 'owner' && !authState.isAdmin)) {
      return { ok: false, error: 'Chỉ Chủ tiệm đang đăng nhập mới có thể xóa tài khoản nhân viên.' };
    }
    const opts = typeof target === 'object' && target !== null ? target : { email: target };
    const rowId = String(opts.id || opts.rowId || '').trim();
    const normEmail = normalizeEmail(opts.email || opts.staffEmail || '');
    const targetSalonId = String(opts.salonId || opts.salon_id || getEffectiveSalonId() || DEFAULT_SALON_ID).trim();
    const targetOwnerId = String(opts.salonOwnerId || opts.salon_owner_id || ownerId).trim();

    if (!rowId && (!normEmail || normEmail.indexOf('@') === -1)) {
      return { ok: false, error: 'Thiếu ID bản ghi hoặc email nhân viên hợp lệ để xóa.' };
    }
    try {
      // 1. Try safe SQL RPC first (enforces Owner/Admin protection, cleans staff_access + profiles + auth.users)
      let rpcHandled = false;
      let rpcWarning = '';
      try {
        const rpcRes = await client.rpc('delete_unused_staff_account_safe', {
          p_staff_access_id: rowId || null,
          p_email: normEmail || null,
          p_employee_id: String(opts.employeeId || opts.empId || '').trim() || null,
          p_keep_staff_access: Boolean(opts.keepStaffAccess)
        });
        if (!rpcRes.error && rpcRes.data) {
          if (rpcRes.data.ok === false) {
            return { ok: false, error: rpcRes.data.error || 'Không thể xóa tài khoản này.' };
          }
          if (rpcRes.data.ok === true) {
            rpcHandled = true;
            if (rpcRes.data.warning) rpcWarning = rpcRes.data.warning;
          }
        }
      } catch (rpcErr) { /* fallback if migration not yet run */ }

      // 2. Fallback/reinforce via Edge Function & direct staff_access delete
      if (!rpcHandled && normEmail && normEmail.indexOf('@') !== -1) {
        try {
          const delRes = await client.functions.invoke('manage-staff-auth', {
            body: {
              action: 'delete',
              email: normEmail,
              salonId: targetSalonId,
              salonOwnerId: targetOwnerId
            }
          });
          if (delRes && delRes.error) {
            await formatEdgeFunctionError('manage-staff-auth', delRes.error);
          }
        } catch (fnErr) { /* ignore if Edge Function not yet redeployed */ }
      }

      // 3. Delete staff_access row(s) if not already handled by RPC
      let delRes = null;
      if (!rpcHandled) {
        if (rowId) {
          delRes = await client
            .from('staff_access')
            .delete()
            .eq('id', rowId);
        } else {
          let q = client.from('staff_access').delete();
          if (targetOwnerId) {
            q = q.eq('salon_owner_id', targetOwnerId);
          }
          if (targetSalonId) {
            q = q.eq('salon_id', targetSalonId);
          }
          q = q.or('email.eq."' + normEmail + '",staff_email.eq."' + normEmail + '"');
          delRes = await q;
        }
        if (delRes && delRes.error) {
          return {
            ok: false,
            error: 'Lỗi Supabase khi xóa staff_access: ' + (delRes.error.message || delRes.error.code || 'Không xác định')
          };
        }
      }

      // 3. If admin, also clean up any orphaned unapproved profiles row for this deleted staff email
      //    Fetch matching rows first (handles NULL role & mixed-case email), mark role='staff' (UPDATE RLS),
      //    and attempt DELETE (if DELETE RLS is enabled).
      if (authState.isAdmin && normEmail && normEmail.indexOf('@') !== -1) {
        try {
          const profMatch = await client
            .from('profiles')
            .select('id, email, role, is_approved')
            .ilike('email', normEmail);
          if (profMatch && Array.isArray(profMatch.data)) {
            for (let i = 0; i < profMatch.data.length; i++) {
              const p = profMatch.data[i];
              if (!p || !p.id) continue;
              const pRole = String(p.role || '').trim().toLowerCase();
              if (isAdminRole(pRole) || p.is_approved === true) continue;
              await client
                .from('profiles')
                .update({ role: 'staff', is_approved: false })
                .eq('id', p.id);
              await client
                .from('profiles')
                .delete()
                .eq('id', p.id);
            }
          }
        } catch (profErr) { /* ignore */ }
      }

      Object.keys(authState.ownerStaffByEmpId || {}).forEach(function (empIdKey) {
        if (normEmail && normalizeEmail(authState.ownerStaffByEmpId[empIdKey]) === normEmail) {
          delete authState.ownerStaffByEmpId[empIdKey];
        }
      });
      authState.ownerStaffList = (authState.ownerStaffList || []).filter(function (row) {
        if (!row) return false;
        if (rowId && String(row.id || '') === rowId) return false;
        if (normEmail && normalizeEmail(row.email || row.staff_email) === normEmail) return false;
        return true;
      });
      if (Array.isArray(authState.adminStaffAccounts)) {
        authState.adminStaffAccounts = authState.adminStaffAccounts.filter(function (row) {
          if (!row) return false;
          if (rowId && String(row.id || '') === rowId) return false;
          if (normEmail && normalizeEmail(row.email || row.staff_email) === normEmail) return false;
          return true;
        });
      }
      if (Array.isArray(authState.adminProfiles) && normEmail) {
        authState.adminProfiles = authState.adminProfiles.filter(function (p) {
          if (!p) return false;
          if (normalizeEmail(p.email) === normEmail && !p.is_approved && !isAdminRole(p.role)) {
            return false;
          }
          return true;
        });
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  async function checkStaffEmailDuplicate(rawEmail, currentEmpId) {
    const email = normalizeEmail(rawEmail);
    const empId = String(currentEmpId || '').trim();
    if (!email || email.indexOf('@') === -1) {
      return { available: false, error: 'Email nhân viên không hợp lệ.' };
    }
    const ownerEmail = normalizeEmail(
      (authState.session && authState.session.user && authState.session.user.email) ||
      (authState.profile && authState.profile.email) || ''
    );
    if (email === PRIMARY_ADMIN_EMAIL || (ownerEmail && email === ownerEmail)) {
      return { available: false, error: 'Email này đã được sử dụng cho tài khoản khác.' };
    }
    // Check other employees in current salon (ownerStaffList)
    const conflictLocal = (authState.ownerStaffList || []).some(function (row) {
      return row && normalizeEmail(row.email || row.staff_email) === email && String(row.employee_id || '') !== empId;
    });
    if (conflictLocal) {
      return { available: false, error: 'Email này đã được sử dụng cho tài khoản khác.' };
    }
    // Check all salons of this owner (if email belongs to another salon of same owner, it's in ownerAllStaffEmails and NOT in current empId)
    const currentEmpEmail = normalizeEmail((authState.ownerStaffByEmpId && authState.ownerStaffByEmpId[empId]) || '');
    if (authState.ownerAllStaffEmails && authState.ownerAllStaffEmails.has(email) && email !== currentEmpEmail) {
      return { available: false, error: 'Email này đã được sử dụng cho tài khoản khác.' };
    }
    // Check adminProfiles / adminStaffAccounts if loaded
    if (Array.isArray(authState.adminProfiles) && authState.adminProfiles.some(function (p) {
      return p && normalizeEmail(p.email) === email;
    })) {
      return { available: false, error: 'Email này đã được sử dụng cho tài khoản khác.' };
    }
    const client = getClient();
    const ownerId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
    if (client && ownerId) {
      try {
        const rpcRes = await client.rpc('check_email_available_for_staff', {
          p_email: email,
          p_salon_owner_id: ownerId,
          p_salon_id: salonId,
          p_employee_id: empId
        });
        if (rpcRes && !rpcRes.error && rpcRes.data && rpcRes.data.available === false) {
          return { available: false, error: rpcRes.data.reason || 'Email này đã được sử dụng cho tài khoản khác.' };
        }
      } catch (e) { /* ignore if RPC not yet deployed */ }
    }
    return { available: true, error: '' };
  }

  async function setStaffManagerRole(empId, isManager) {
    const client = getClient();
    const ownerId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
    const targetEmpId = String(empId || '').trim();
    if (!client || !ownerId || authState.mode !== 'owner') {
      return { ok: false, error: 'Chỉ Chủ salon đang đăng nhập mới có thể phân quyền Quản lý.' };
    }
    if (!targetEmpId) {
      return { ok: false, error: 'Thiếu ID nhân viên.' };
    }
    const nextMgr = Boolean(isManager);
    try {
      let res = await client
        .from('staff_access')
        .update({
          is_manager: nextMgr,
          role: nextMgr ? 'manager' : 'staff',
          updated_at: new Date().toISOString()
        })
        .eq('salon_owner_id', ownerId)
        .eq('salon_id', salonId)
        .eq('employee_id', targetEmpId)
        .select('id, is_manager, role');
      if (res && !res.error && (!Array.isArray(res.data) || res.data.length === 0) && salonId === DEFAULT_SALON_ID) {
        res = await client
          .from('staff_access')
          .update({
            is_manager: nextMgr,
            role: nextMgr ? 'manager' : 'staff',
            updated_at: new Date().toISOString()
          })
          .eq('salon_owner_id', ownerId)
          .eq('employee_id', targetEmpId)
          .select('id, is_manager, role');
      }
      if (res && res.error) {
        return { ok: false, error: res.error.message || 'Không thể cập nhật quyền Quản lý.' };
      }
      authState.ownerManagerByEmpId = authState.ownerManagerByEmpId || {};
      authState.ownerManagerByEmpId[targetEmpId] = nextMgr;
      await loadOwnerStaffAccounts();
      try {
        const bc = client.channel('salon-settings-' + ownerId + '-' + salonId);
        bc.subscribe(function (status) {
          if (status === 'SUBSCRIBED') {
            bc.send({
              type: 'broadcast',
              event: 'staff_role_updated',
              payload: { employeeId: targetEmpId, isManager: nextMgr, ts: Date.now() }
            }).finally(function () {
              setTimeout(function () {
                try { client.removeChannel(bc); } catch (e) { /* ignore */ }
              }, 400);
            });
          }
        });
      } catch (e) { /* ignore */ }
      return { ok: true, isManager: nextMgr };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi cập nhật quyền Quản lý.' };
    }
  }

  function buildAuditSummaryText(logEntry) {
    if (!logEntry) return '';
    const desc = String(logEntry.description || logEntry.reason || '').trim();
    const oldV = logEntry.oldValue;
    const newV = logEntry.newValue;
    if (
      oldV &&
      newV &&
      typeof oldV === 'object' &&
      typeof newV === 'object' &&
      oldV.revenue !== undefined &&
      newV.revenue !== undefined &&
      oldV.revenue !== newV.revenue
    ) {
      const empNm = logEntry.employeeName ? logEntry.employeeName + ': ' : '';
      const oldRev = Math.trunc(Number(oldV.revenue) || 0);
      const newRev = Math.trunc(Number(newV.revenue) || 0);
      const cashPart = newV.cash !== undefined ? Math.trunc(Number(newV.cash) || 0) : null;
      const cardPart = newV.card !== undefined ? Math.trunc(Number(newV.card) || 0) : null;
      const splitTxt =
        cashPart !== null && cardPart !== null
          ? ' (TM ' + utils.formatPLN(cashPart, false) + ', Thẻ ' + utils.formatPLN(cardPart, false) + ')'
          : '';
      return 'Sửa DT ' + empNm + utils.formatPLN(oldRev, false) + ' -> ' + utils.formatPLN(newRev, false) + splitTxt;
    }
    return desc || (String(logEntry.action || 'EDIT') + ' ' + String(logEntry.employeeName || '')).trim();
  }

  async function recordDailyAuditLog(logEntry) {
    try {
      const client = getClient();
      if (!client || !logEntry || !/^\d{4}-\d{2}-\d{2}$/.test(String(logEntry.date || ''))) return;
      if (isReadOnlyInspect()) return;

      const isStaffMode = authState.mode === 'staff' && authState.staffAccess;
      const ownerId = isStaffMode
        ? String(authState.staffAccess.salon_owner_id || '').trim()
        : getEffectiveOwnerId();
      const salonId = isStaffMode
        ? String(authState.staffAccess.salon_id || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID
        : (getEffectiveSalonId() || DEFAULT_SALON_ID);
      if (!ownerId) return;

      const isMgr = Boolean(
        isStaffMode &&
        (authState.staffAccess.is_manager === true || String(authState.staffAccess.role || '').trim().toLowerCase() === 'manager')
      );
      const actorRole = authState.isAdmin
        ? 'super_admin'
        : isStaffMode
          ? (isMgr ? 'manager' : 'staff')
          : 'owner';
      const actorEmail = normalizeEmail(
        (authState.session && authState.session.user && authState.session.user.email) ||
        (isStaffMode && authState.staffAccess.email) || ''
      );
      const actorName = isStaffMode
        ? String(authState.staffAccess.employee_name || authState.staffAccess.staff_name || logEntry.employeeName || '').trim()
        : String((authState.profile && authState.profile.full_name) || '').trim();

      const actionType = String(logEntry.action || logEntry.entityType || 'EDIT').trim();
      const summaryText = buildAuditSummaryText(logEntry);

      await client.from('daily_audit_logs').insert({
        owner_user_id: ownerId,
        salon_id: salonId,
        work_date: String(logEntry.date),
        actor_role: actorRole,
        actor_email: actorEmail,
        actor_name: actorName,
        action_type: actionType,
        summary_text: summaryText,
        summary_json: {
          entityType: logEntry.entityType || '',
          employeeName: logEntry.employeeName || '',
          affected_employees: logEntry.employeeId
            ? [{ id: String(logEntry.employeeId), name: String(logEntry.employeeName || '') }]
            : [],
          before: logEntry.oldValue !== undefined ? logEntry.oldValue : null,
          after: logEntry.newValue !== undefined ? logEntry.newValue : null,
          oldValue: logEntry.oldValue !== undefined ? logEntry.oldValue : null,
          newValue: logEntry.newValue !== undefined ? logEntry.newValue : null
        }
      });
    } catch (e) {
      // ignore if daily_audit_logs migration hasn't been run yet
    }
  }

  async function loadDailyAuditLogsForDate(workDate) {
    const client = getClient();
    const ownerId = getEffectiveOwnerId();
    const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
    const dISO = String(workDate || '').trim();
    if (!client || !ownerId || !/^\d{4}-\d{2}-\d{2}$/.test(dISO)) {
      return { ok: false, logs: [] };
    }
    try {
      const res = await client
        .from('daily_audit_logs')
        .select('*')
        .eq('owner_user_id', ownerId)
        .eq('salon_id', salonId)
        .eq('work_date', dISO)
        .order('created_at', { ascending: false })
        .limit(100);
      if (res && res.error) {
        return { ok: false, error: res.error.message || 'Lỗi tải lịch sử.', logs: [] };
      }
      return { ok: true, logs: Array.isArray(res && res.data) ? res.data : [] };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi tải lịch sử.', logs: [] };
    }
  }

  async function saveManagerTipPayments(empTipPayments) {
    const client = getClient();
    if (!client || authState.mode !== 'staff' || !authState.staffAccess || !authState.staffAccess.is_manager) {
      return { ok: false, error: 'Không có quyền Quản lý.' };
    }
    try {
      const res = await client.rpc('save_manager_tip_payments', {
        p_emp_tip_payments: empTipPayments || {}
      });
      if (res && res.error) {
        const msg = res.error.message || 'Lỗi lưu Trả tip.';
        console.error('saveManagerTipPayments error:', res.error);
        utils.showToast('❌ Lỗi lưu Trả tip: ' + msg, 'error', 6000);
        return { ok: false, error: msg };
      }
      if (res && res.data && res.data.ok === false) {
        utils.showToast('❌ ' + (res.data.error || 'Không có quyền lưu Trả tip.'), 'error', 6000);
        return { ok: false, error: res.data.error };
      }
      authState.lastSyncedManagerTipsJson = JSON.stringify(empTipPayments || {});
      try {
        const ownerId = String((authState.staffAccess && authState.staffAccess.salon_owner_id) || '').trim();
        const salonId = String((authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
        if (ownerId) {
          const bc = client.channel('salon-sync-' + ownerId + '-' + salonId);
          bc.subscribe(function (status) {
            if (status === 'SUBSCRIBED') {
              bc.send({
                type: 'broadcast',
                event: 'manager_tip_updated',
                payload: { empTipPayments: empTipPayments || {}, ts: Date.now() }
              }).finally(function () {
                setTimeout(function () {
                  try { client.removeChannel(bc); } catch (e) { /* ignore */ }
                }, 400);
              });
            }
          });
        }
      } catch (e) { /* ignore */ }
      return { ok: true };
    } catch (err) {
      const exMsg = (err && err.message) || 'Lỗi lưu Trả tip.';
      console.error('saveManagerTipPayments exception:', err);
      enqueuePendingSyncItem({
        salonId: (authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID,
        type: 'manager_tip',
        workDate: '',
        payload: empTipPayments || {},
        lastError: exMsg
      });
      utils.showToast('❌ Lỗi lưu Trả tip: ' + exMsg, 'error', 6000);
      return { ok: false, error: exMsg };
    }
  }

  async function saveManagerTodayDaily(workDate, dayPayload, saveSeq) {
    const client = getClient();
    if (!client || authState.mode !== 'staff' || !authState.staffAccess || !authState.staffAccess.is_manager) {
      return { ok: false, error: 'Không có quyền Quản lý.' };
    }
    const targetDate = String(workDate || utils.todayISO());
    if (targetDate !== utils.todayISO()) {
      return { ok: false, error: 'Quản lý chỉ được chỉnh sửa dữ liệu trong ngày hiện tại.' };
    }
    const activeSeq = saveSeq !== undefined ? saveSeq : (authState.managerSaveSeq || 0);
    const affectedEmpIds = consumePendingAffectedEmployees(targetDate);
    authState.managerSaveInFlight = true;
    authState.lastManagerSaveTs = Date.now();
    authState.lastSavedAtByDate[targetDate] = Date.now();
    try {
      let rpcRes = await client.rpc('save_manager_today_daily', {
        p_work_date: targetDate,
        p_payload: dayPayload || {},
        p_affected_employee_ids: affectedEmpIds.length ? affectedEmpIds : null
      });
      if (rpcRes && rpcRes.error && /save_manager_today_daily|PGRST202/i.test(rpcRes.error.message || rpcRes.error.code || '')) {
        rpcRes = await client.rpc('save_manager_today_daily', {
          p_work_date: targetDate,
          p_payload: dayPayload || {}
        });
      }
      if (rpcRes && !rpcRes.error && rpcRes.data && rpcRes.data.ok === true) {
        const savedTs = Date.now();
        const authoritativeData =
          rpcRes.data.data && typeof rpcRes.data.data === 'object'
            ? rpcRes.data.data
            : (dayPayload || {});
        authState.lastSavedAtByDate[targetDate] = savedTs;
        authState.lastManagerSaveTs = savedTs;
        authState.lastSyncedDatesJson[targetDate] = JSON.stringify(authoritativeData);
        if (rpcRes.data.data && typeof rpcRes.data.data === 'object') {
          try {
            const curSt = storage.loadState();
            if (curSt) {
              authState.applyingRemote = true;
              try {
                hydrateManagerDailyState(curSt, curSt.employees, targetDate, authoritativeData, null);
                storage.saveStateRaw(curSt);
                if (typeof authState.onStateReplaced === 'function') {
                  authState.onStateReplaced(curSt);
                }
              } finally {
                authState.applyingRemote = false;
              }
            }
          } catch (applyErr) { /* ignore */ }
        }
        try {
          const ownerId = String((authState.staffAccess && authState.staffAccess.salon_owner_id) || '').trim();
          const salonId = String((authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
          if (ownerId) {
            const bc = client.channel('salon-sync-' + ownerId + '-' + salonId);
            bc.subscribe(function (status) {
              if (status === 'SUBSCRIBED') {
                bc.send({
                  type: 'broadcast',
                  event: 'manager_daily_updated',
                  payload: { workDate: targetDate, data: authoritativeData, ts: savedTs, seq: activeSeq }
                }).finally(function () {
                  setTimeout(function () {
                    try { client.removeChannel(bc); } catch (e) { /* ignore */ }
                  }, 400);
                });
              }
            });
          }
        } catch (e) { /* ignore */ }
        return { ok: true };
      }
      if (rpcRes && rpcRes.error && !/save_manager_today_daily|PGRST202|42883/i.test(rpcRes.error.message || rpcRes.error.code || '')) {
        const rpcErrMsg = rpcRes.error.message || 'Lỗi RLS/DB khi lưu dữ liệu Quản lý.';
        console.error('saveManagerTodayDaily RPC error:', rpcRes.error);
        utils.showToast('❌ Không lưu được dữ liệu: ' + rpcErrMsg, 'error', 6000);
        return { ok: false, error: rpcErrMsg };
      }
      if (rpcRes && rpcRes.data && rpcRes.data.ok === false) {
        const dataErrMsg = rpcRes.data.error || 'Không có quyền lưu dữ liệu.';
        console.error('saveManagerTodayDaily denied:', dataErrMsg);
        utils.showToast('❌ ' + dataErrMsg, 'error', 6000);
        return { ok: false, error: dataErrMsg };
      }

      const res = await client.functions.invoke('staff-payroll-data', {
        body: {
          action: 'manager_save_today_daily',
          workDate: targetDate,
          payload: dayPayload || {}
        }
      });
      if (res.error) {
        const msg = await formatEdgeFunctionError('staff-payroll-data', res.error);
        console.error('saveManagerTodayDaily Edge Function error:', msg);
        utils.showToast('❌ Lỗi lưu dữ liệu: ' + msg, 'error', 6000);
        return { ok: false, error: msg };
      }
      if (!res.data || res.data.ok !== true) {
        const errMsg = (res.data && res.data.error) || 'Lỗi lưu dữ liệu ngày.';
        console.error('saveManagerTodayDaily invalid response:', errMsg);
        utils.showToast('❌ Lỗi lưu dữ liệu: ' + errMsg, 'error', 6000);
        return { ok: false, error: errMsg };
      }
      // If Edge Function is older version (didn't return payload), try direct RLS upsert as fallback
      if (!res.data.payload) {
        const ownerId = String((authState.staffAccess && authState.staffAccess.salon_owner_id) || '').trim();
        const salonId = String((authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
        if (ownerId) {
          const directRes = await client
            .from('daily_records')
            .upsert(
              {
                user_id: ownerId,
                salon_id: salonId,
                work_date: targetDate,
                data: dayPayload || {},
                updated_at: new Date().toISOString()
              },
              { onConflict: 'user_id,salon_id,work_date' }
            );
          if (directRes && directRes.error) {
            const dErrMsg = directRes.error.message || 'Lỗi RLS khi lưu dữ liệu ngày.';
            console.error('saveManagerTodayDaily direct upsert error:', directRes.error);
            utils.showToast('❌ Lỗi lưu dữ liệu: ' + dErrMsg, 'error', 6000);
            return { ok: false, error: dErrMsg };
          }
        }
      }
      authState.lastSyncedDatesJson[targetDate] = JSON.stringify(dayPayload || {});
      return { ok: true, payload: res.data.payload };
    } catch (err) {
      const exMsg = (err && err.message) || 'Lỗi lưu dữ liệu ngày.';
      console.error('saveManagerTodayDaily exception:', err);
      enqueuePendingSyncItem({
        salonId: (authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID,
        type: 'manager_daily',
        workDate: targetDate,
        payload: dayPayload || {},
        affectedEmpIds: affectedEmpIds,
        lastError: exMsg
      });
      utils.showToast('❌ Lỗi lưu dữ liệu: ' + exMsg, 'error', 6000);
      return { ok: false, error: exMsg };
    } finally {
      authState.managerSaveInFlight = false;
    }
  }

  async function undoManagerStaffCloseDay(employeeId, workDate) {
    const client = getClient();
    if (!client || authState.mode !== 'staff' || !authState.staffAccess || !authState.staffAccess.is_manager) {
      return { ok: false, error: 'Không có quyền Quản lý.' };
    }
    const empId = String(employeeId || '').trim();
    const targetDate = String(workDate || '').trim();
    if (!empId || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      return { ok: false, error: 'Thiếu thông tin nhân viên hoặc ngày cần hoàn tác.' };
    }
    try {
      const rpcRes = await client.rpc('undo_manager_staff_close_day', {
        p_employee_id: empId,
        p_work_date: targetDate
      });
      let authoritativeData = null;
      if (rpcRes && rpcRes.error) {
        const errText = String(rpcRes.error.message || rpcRes.error.code || '');
        if (/undo_manager_staff_close_day|PGRST202|42883|schema cache/i.test(errText)) {
          // Safe fallback: try Edge Function first
          let fallbackDone = false;
          try {
            const efRes = await client.functions.invoke('staff-payroll-data', {
              body: {
                action: 'manager_undo_staff_close_day',
                employeeId: empId,
                workDate: targetDate
              }
            });
            if (efRes && !efRes.error && efRes.data && efRes.data.ok === true) {
              authoritativeData =
                efRes.data.payload && typeof efRes.data.payload === 'object' ? efRes.data.payload : null;
              fallbackDone = true;
            } else if (efRes && efRes.data && efRes.data.ok === false && efRes.data.error) {
              return { ok: false, error: efRes.data.error };
            }
          } catch (efErr) { /* ignore and try today fallback */ }

          // Second fallback: if undoing today's close, use saveManagerTodayDaily
          if (!fallbackDone && targetDate === utils.todayISO()) {
            const localSt = storage.loadState();
            if (localSt) {
              const todayPayload = extractDayPayload(localSt, targetDate);
              todayPayload.staffDayEntries = (Array.isArray(todayPayload.staffDayEntries) ? todayPayload.staffDayEntries : []).map(function (x) {
                if (x && String(x.employeeId || '') === empId && String(x.date || '') === targetDate) {
                  return Object.assign({}, x, {
                    isClosed: false,
                    closedAt: '',
                    unlockRequested: false,
                    unlockRequestedAt: '',
                    reopenedFromClose: true
                  });
                }
                return x;
              });
              markPendingAffectedEmployee(targetDate, empId);
              const todaySaveRes = await saveManagerTodayDaily(targetDate, todayPayload);
              if (todaySaveRes && todaySaveRes.ok) {
                fallbackDone = true;
              } else if (todaySaveRes && todaySaveRes.error) {
                return { ok: false, error: todaySaveRes.error };
              }
            }
          }

          if (!fallbackDone) {
            return {
              ok: false,
              error: 'Supabase chưa có hàm undo_manager_staff_close_day. Vui lòng chạy migration supabase/migrations/20261223_manager_security_and_close_history.sql trong Supabase SQL Editor.'
            };
          }
        } else {
          return { ok: false, error: rpcRes.error.message || 'Không thể hoàn tác chốt sổ.' };
        }
      } else if (!rpcRes || !rpcRes.data || rpcRes.data.ok !== true) {
        return {
          ok: false,
          error: (rpcRes && rpcRes.data && rpcRes.data.error) || 'Không thể hoàn tác chốt sổ.'
        };
      } else {
        authoritativeData =
          rpcRes.data.data && typeof rpcRes.data.data === 'object' ? rpcRes.data.data : null;
      }
      const savedTs = Date.now();
      authState.lastSavedAtByDate[targetDate] = savedTs;
      authState.lastManagerSaveTs = savedTs;
      if (authoritativeData) {
        authState.lastSyncedDatesJson[targetDate] = JSON.stringify(authoritativeData);
      }
      try {
        const curSt = storage.loadState();
        if (curSt) {
          authState.applyingRemote = true;
          try {
            if (!Array.isArray(curSt.staffDayEntries)) curSt.staffDayEntries = [];
            curSt.staffDayEntries.forEach(function (x) {
              if (x && String(x.employeeId || '') === empId && String(x.date || '') === targetDate) {
                x.isClosed = false;
                x.closedAt = '';
                x.unlockRequested = false;
                x.unlockRequestedAt = '';
                x.reopenedFromClose = true;
              }
            });
            storage.saveStateRaw(curSt);
            if (typeof authState.onStateReplaced === 'function') {
              authState.onStateReplaced(curSt);
            }
          } finally {
            authState.applyingRemote = false;
          }
        }
      } catch (applyErr) { /* ignore */ }
      try {
        const ownerId = String((authState.staffAccess && authState.staffAccess.salon_owner_id) || '').trim();
        const salonId = String((authState.staffAccess && authState.staffAccess.salon_id) || DEFAULT_SALON_ID).trim() || DEFAULT_SALON_ID;
        if (ownerId && authoritativeData) {
          const bc = client.channel('salon-sync-' + ownerId + '-' + salonId);
          bc.subscribe(function (status) {
            if (status === 'SUBSCRIBED') {
              bc.send({
                type: 'broadcast',
                event: 'manager_daily_updated',
                payload: { workDate: targetDate, data: authoritativeData, ts: savedTs }
              }).finally(function () {
                setTimeout(function () {
                  try { client.removeChannel(bc); } catch (e) { /* ignore */ }
                }, 400);
              });
            }
          });
        }
      } catch (e) { /* ignore */ }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err && err.message) || 'Lỗi hoàn tác chốt sổ.' };
    }
  }

  async function provisionStaffAccess(emp, newCodeOrOpts) {
    const client = getClient();
    const ownerId = authState.session && authState.session.user ? authState.session.user.id : '';
    if (!client || !ownerId || authState.mode !== 'owner') {
      return { ok: false, error: 'Chỉ Chủ tiệm đang đăng nhập mới có thể cấp mã nhân viên.' };
    }
    const opts = typeof newCodeOrOpts === 'object' && newCodeOrOpts !== null
      ? newCodeOrOpts
      : { code: newCodeOrOpts };
    const rawLoginCode = String(opts.loginCode || opts.code || '').replace(/\s+/g, '').toUpperCase();
    const is10Digit = /^[A-Z]{10}$/.test(rawLoginCode) || /^\d{10}$/.test(rawLoginCode);
    const is6Digit = /^\d{6}$/.test(rawLoginCode);
    if (!is10Digit && !is6Digit) {
      return { ok: false, error: 'Nhập 10 chữ cái (A-Z, không có số).' };
    }

    const rawEmpEmail = normalizeEmail(emp.email);
    const isInternalEmail = !rawEmpEmail || /@staff\.local$/i.test(rawEmpEmail);
    const email = is10Digit
      ? (isInternalEmail ? (rawLoginCode.toLowerCase() + '@staff.local') : rawEmpEmail)
      : rawEmpEmail;

    if (!email || email.indexOf('@') === -1) {
      return { ok: false, error: 'Email nhân viên không hợp lệ.' };
    }

    const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
    try {
      const existingRes = await client
        .from('staff_access')
        .select('*')
        .eq('salon_owner_id', ownerId)
        .eq('salon_id', salonId)
        .eq('employee_id', emp.id)
        .maybeSingle();

      const oldCodeFromDb = existingRes && existingRes.data ? String(existingRes.data.login_code || '').replace(/\s+/g, '').toUpperCase() : '';
      const oldCodeFromEmp = String(emp.loginCode || emp.accessCode || '').replace(/\s+/g, '').toUpperCase();
      const oldEmailFromDb = existingRes && existingRes.data ? normalizeEmail(existingRes.data.email || '') : '';
      const oldEmailsToRevoke = new Set();
      if (is10Digit) {
        [oldCodeFromDb, oldCodeFromEmp].forEach(function (c) {
          if ((/^[A-Z]{10}$/.test(c) || /^\d{10}$/.test(c)) && c !== rawLoginCode) {
            oldEmailsToRevoke.add(c.toLowerCase() + '@staff.local');
          }
        });
        if (oldEmailFromDb && oldEmailFromDb !== email && /@staff\.local$/i.test(oldEmailFromDb)) {
          oldEmailsToRevoke.add(oldEmailFromDb);
        }
        if (rawEmpEmail && rawEmpEmail !== email && /@staff\.local$/i.test(rawEmpEmail)) {
          oldEmailsToRevoke.add(rawEmpEmail);
        }
      }

      const fnBody = {
        email: email,
        employeeId: emp.id,
        employeeName: emp.name,
        salonOwnerId: ownerId,
        salonId: salonId
      };
      if (is10Digit) {
        fnBody.loginCode = rawLoginCode;
      } else {
        fnBody.password = rawLoginCode;
      }
      const fnRes = await client.functions.invoke('manage-staff-auth', {
        body: fnBody
      });
      if (fnRes.error) {
        const detailedMsg = await formatEdgeFunctionError('manage-staff-auth', fnRes.error);
        return { ok: false, error: detailedMsg || 'Lỗi Edge Function manage-staff-auth' };
      }

      const nextVersion =
        existingRes && existingRes.data
          ? (Number(existingRes.data.code_version) || 1) + 1
          : Math.max(1, (Number(emp.codeVersion) || 0) + 1);

      const upsertPayload = {
        salon_owner_id: ownerId,
        salon_id: salonId,
        employee_id: emp.id,
        email: email,
        code_version: nextVersion,
        updated_at: new Date().toISOString()
      };
      if (is10Digit) {
        upsertPayload.login_code = rawLoginCode;
        upsertPayload.is_active = true;
        upsertPayload.deleted_at = null;
      }
      if (existingRes && existingRes.data && emp.name) {
        if ('employee_name' in existingRes.data) upsertPayload.employee_name = String(emp.name).trim();
        if ('staff_name' in existingRes.data) upsertPayload.staff_name = String(emp.name).trim();
      }

      const saRes = existingRes && existingRes.data && existingRes.data.id
        ? await client.from('staff_access').update(upsertPayload).eq('id', existingRes.data.id)
        : await client.from('staff_access').upsert(upsertPayload, { onConflict: 'email' });

      if (saRes.error) {
        return { ok: false, error: saRes.error.message };
      }

      // Auto-revoke old 10-digit code auth account(s) on server so old code can never log in
      if (oldEmailsToRevoke.size > 0) {
        const revokeList = Array.from(oldEmailsToRevoke);
        for (let rIdx = 0; rIdx < revokeList.length; rIdx++) {
          const oldEm = revokeList[rIdx];
          if (!oldEm || oldEm === email) continue;
          try {
            await deleteStaffAccount({
              email: oldEm,
              salonId: salonId,
              salonOwnerId: ownerId,
              keepStaffAccess: true
            });
          } catch (revokeErr) { /* best-effort */ }
        }
      }

      authState.ownerStaffByEmpId = authState.ownerStaffByEmpId || {};
      authState.ownerStaffByEmpId[emp.id] = email;
      if (is10Digit) {
        authState.ownerStaffCodeByEmpId = authState.ownerStaffCodeByEmpId || {};
        authState.ownerStaffCodeByEmpId[emp.id] = rawLoginCode;
      }
      await loadOwnerStaffAccounts();
      return {
        ok: true,
        codeVersion: nextVersion,
        email: email,
        code: rawLoginCode,
        loginCode: is10Digit ? rawLoginCode : ''
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  async function syncStaffAccessEmployeeNames(employees) {
    try {
      const client = getClient();
      const ownerId = getEffectiveOwnerId();
      const salonId = getEffectiveSalonId() || DEFAULT_SALON_ID;
      if (!client || !ownerId || authState.mode !== 'owner' || isReadOnlyInspect()) return;
      const list = Array.isArray(employees) ? employees : [];
      if (!list.length) return;
      const res = await client
        .from('staff_access')
        .select('*')
        .eq('salon_owner_id', ownerId)
        .eq('salon_id', salonId);
      if (!res || res.error || !Array.isArray(res.data) || !res.data.length) return;
      for (let i = 0; i < res.data.length; i++) {
        const row = res.data[i];
        if (!row || !row.id) continue;
        const empId = String(row.employee_id || '');
        const emp = list.find(function (e) { return e && String(e.id || '') === empId; });
        const nextName = emp && emp.name ? String(emp.name).trim() : '';
        if (!nextName) continue;
        const patch = {};
        let changed = false;
        if ('employee_name' in row && String(row.employee_name || '').trim() !== nextName) {
          patch.employee_name = nextName;
          changed = true;
        }
        if ('staff_name' in row && String(row.staff_name || '').trim() !== nextName) {
          patch.staff_name = nextName;
          changed = true;
        }
        if (changed) {
          patch.updated_at = new Date().toISOString();
          await client.from('staff_access').update(patch).eq('id', row.id);
        }
      }
    } catch (e) {
      // ignore if staff_access has no name column or transient network error
    }
  }

  async function init(options) {
    const opts = options || {};
    authState.onStateReplaced = opts.onStateReplaced || null;
    authState.onAuthChanged = opts.onAuthChanged || null;
    authState.onAttendanceChanged = opts.onAttendanceChanged || null;
    authState.onPendingQueueChanged = opts.onPendingQueueChanged || null;
    const getStateFn = opts.getState || null;

    if (typeof window !== 'undefined' && !window.__soLuongPendingQueueListenersBound) {
      window.__soLuongPendingQueueListenersBound = true;
      window.addEventListener('online', function () {
        flushPendingSyncQueue({ auto: true });
      });
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') {
            flushPendingSyncQueue({ auto: true });
          }
        });
      }
    }

    const client = getClient();
    if (!client) {
      authState.initialized = true;
      authState.mode = 'offline';
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
      return;
    }

    try {
      const sessRes = await client.auth.getSession();
      const session = sessRes && sessRes.data ? sessRes.data.session : null;
      authState.initialized = true;
      await resolveAuthenticatedSession(session, getStateFn);
      flushPendingSyncQueue({ auto: true });
    } catch (err) {
      console.error('Supabase init getSession error:', err);
      authState.initialized = true;
      authState.mode = 'anonymous';
      if (typeof authState.onAuthChanged === 'function') authState.onAuthChanged(authState);
    }

    client.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_OUT') {
        if (authState.manualSignOut) {
          authState.manualSignOut = false;
          if (getActiveSalonOwnerId() || getLastActiveUserId() || getDataOwnerUserId()) {
            clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true });
          }
          resolveAuthenticatedSession(session, getStateFn);
          return;
        }
        // Guard against transient SIGNED_OUT during offline blips, tab resume, or multi-tab token refresh.
        setTimeout(async function () {
          if (authState.manualSignOut) return;
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          try {
            const recheck = await client.auth.getSession();
            const liveSess = recheck && recheck.data ? recheck.data.session : null;
            if (liveSess && liveSess.user) {
              authState.session = liveSess;
              return;
            }
          } catch (e) {
            return;
          }
          if (getActiveSalonOwnerId() || getLastActiveUserId() || getDataOwnerUserId()) {
            clearLocalAccountData({ clearLastUid: true, resetInMemoryState: true });
          }
          resolveAuthenticatedSession(null, getStateFn);
        }, 250);
        return;
      }
      if (event === 'TOKEN_REFRESHED') {
        if (!session || !session.user) return;
        const curUid = authState.session && authState.session.user ? authState.session.user.id : '';
        const nextUid = session.user.id || '';
        if (curUid && nextUid && curUid === nextUid && authState.mode !== 'anonymous') {
          authState.session = session;
          return;
        }
        resolveAuthenticatedSession(session, getStateFn);
        return;
      }
      if (event === 'SIGNED_IN') {
        authState.manualSignOut = false;
        const curUid = authState.session && authState.session.user ? authState.session.user.id : '';
        const nextUid = session && session.user ? session.user.id : '';
        if (curUid && nextUid && curUid === nextUid && (authState.mode === 'owner' || authState.mode === 'staff')) {
          authState.session = session;
          return;
        }
        resolveAuthenticatedSession(session, getStateFn);
      }
    });

    const scheduleResumeBackgroundSync = function () {
      if (authState.mode !== 'owner' && authState.mode !== 'staff') return;
      clearTimeout(authState.resumeSyncTimer);
      authState.resumeSyncTimer = setTimeout(function () {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (authState.mode === 'staff') {
          verifyStaffCodeVersionOnResume();
          loadStaffStateFromServer();
        } else if (authState.mode === 'owner' && !authState.cloudLoadFailed && !authState.inspectingOwner) {
          if (authState.pendingSettings || (authState.pendingDates && authState.pendingDates.size > 0)) {
            flushPendingSync(authState.latestStateToSync || (getStateFn ? getStateFn() : null));
          } else {
            refreshOwnerStateSilently(getStateFn);
          }
        }
      }, 350);
    };

    if (typeof window !== 'undefined' && !window.__soLuongRealtimeFallbackBound) {
      window.__soLuongRealtimeFallbackBound = true;
      window.addEventListener('online', async function () {
        // Connection is back: push offline edits first, then re-verify or silently sync.
        if (authState.offlineFallback || authState.cloudLoadFailed) {
          try {
            if (authState.mode === 'owner' && !authState.cloudLoadFailed) {
              await flushPendingSync(authState.latestStateToSync || (getStateFn ? getStateFn() : null));
            }
          } catch (e) { /* ignore */ }
          try {
            await resolveAuthenticatedSession(authState.session, getStateFn);
          } catch (e) {
            console.error('online re-verify error:', e);
          }
          return;
        }
        scheduleResumeBackgroundSync();
      });

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') {
            scheduleResumeBackgroundSync();
          } else if (document.visibilityState === 'hidden') {
            if (authState.pendingSettings || authState.pendingDates.size > 0) {
              clearTimeout(authState.syncTimer);
              flushPendingSync(authState.latestStateToSync || (getStateFn ? getStateFn() : null));
            }
          }
        });
      }

      window.addEventListener('pagehide', function () {
        if (authState.pendingSettings || authState.pendingDates.size > 0) {
          clearTimeout(authState.syncTimer);
          flushPendingSync(authState.latestStateToSync || (getStateFn ? getStateFn() : null));
        }
      });
    }
  }

  async function createBackupTransferCode(fromOwnerUserId, toEmail, hours) {
    const client = getClient();
    if (!client) return { ok: false, error: 'Chưa kết nối Supabase.' };
    if (!authState.isAdmin) {
      return { ok: false, error: 'Chỉ Admin hệ thống mới có quyền tạo mã chuyển giao.' };
    }
    const cleanFrom = String(fromOwnerUserId || '').trim();
    const cleanEmail = String(toEmail || '').trim().toLowerCase();
    const cleanHours = Number.isFinite(Number(hours)) ? Math.max(1, Math.min(168, Math.trunc(Number(hours)))) : 24;
    if (!cleanFrom) return { ok: false, error: 'Vui lòng chọn hoặc nhập UUID tài khoản nguồn.' };
    if (!cleanEmail || cleanEmail.indexOf('@') === -1) return { ok: false, error: 'Email đích không hợp lệ.' };

    const res = await client.rpc('create_backup_transfer_code', {
      p_from_owner_user_id: cleanFrom,
      p_to_email: cleanEmail,
      p_hours: cleanHours
    });
    if (res.error) {
      return { ok: false, error: res.error.message || 'Lỗi tạo mã chuyển giao.' };
    }
    const data = res.data;
    if (!data || data.ok !== true) {
      return { ok: false, error: (data && data.error) || 'Không thể tạo mã chuyển giao.' };
    }
    return data;
  }

  async function createBackupTransferCodeByEmail(fromEmail, toEmail, hours) {
    const client = getClient();
    if (!client) return { ok: false, error: 'Chưa kết nối Supabase.' };
    if (!authState.isAdmin) {
      return { ok: false, error: 'Chỉ Admin hệ thống mới có quyền tạo mã chuyển giao.' };
    }
    const cleanFromEmail = String(fromEmail || '').trim().toLowerCase();
    const cleanToEmail = String(toEmail || '').trim().toLowerCase();
    const cleanHours = Number.isFinite(Number(hours)) ? Math.max(1, Math.min(168, Math.trunc(Number(hours)))) : 24;
    if (!cleanFromEmail || cleanFromEmail.indexOf('@') === -1) {
      return { ok: false, error: 'Email cũ (tài khoản nguồn) không hợp lệ.' };
    }
    if (!cleanToEmail || cleanToEmail.indexOf('@') === -1) {
      return { ok: false, error: 'Email mới (tài khoản nhận) không hợp lệ.' };
    }

    const res = await client.rpc('create_backup_transfer_code_by_email', {
      p_from_email: cleanFromEmail,
      p_to_email: cleanToEmail,
      p_hours: cleanHours
    });
    if (res.error) {
      return { ok: false, error: res.error.message || 'Lỗi tạo mã chuyển giao.' };
    }
    const data = res.data;
    if (!data || data.ok !== true) {
      return { ok: false, error: (data && data.error) || 'Không thể tạo mã chuyển giao.' };
    }
    return data;
  }

  async function verifyBackupTransferCode(code, fromOwnerUserId) {
    const client = getClient();
    if (!client) return { ok: false, error: 'Chưa kết nối Supabase.' };
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanFrom = String(fromOwnerUserId || '').trim();
    if (!cleanCode) return { ok: false, error: 'Vui lòng nhập mã xác nhận chuyển giao.' };
    if (!cleanFrom) {
      return { ok: false, error: 'File sao lưu thiếu mã định danh tài khoản gốc (backupOwnerUserId).' };
    }
    const res = await client.rpc('verify_and_consume_backup_transfer_code', {
      p_code: cleanCode,
      p_from_owner_user_id: cleanFrom
    });
    if (res.error) {
      return { ok: false, error: res.error.message || 'Lỗi xác thực mã chuyển giao.' };
    }
    const data = res.data;
    if (!data || data.ok !== true) {
      return { ok: false, error: (data && data.error) || 'Mã xác nhận không hợp lệ.' };
    }
    return data;
  }

  App.supabaseSync = {
    authState: authState,
    init: init,
    signInWithGoogle: signInWithGoogle,
    signInOwnerWithPassword: signInOwnerWithPassword,
    signUpOwnerWithPassword: signUpOwnerWithPassword,
    signInStaffWithCode: signInStaffWithCode,
    signOut: signOut,
    refreshAuthStatus: async function (getStateFn) {
      const client = getClient();
      if (!client) return resolveAuthenticatedSession(authState.session, getStateFn);
      try {
        const sessRes = await client.auth.getSession();
        const freshSession = sessRes && sessRes.data ? sessRes.data.session : authState.session;
        return await resolveAuthenticatedSession(freshSession, getStateFn);
      } catch (err) {
        console.error('refreshAuthStatus getSession error:', err);
        return resolveAuthenticatedSession(authState.session, getStateFn);
      }
    },
    scheduleSyncFromLocalSave: scheduleSyncFromLocalSave,
    flushPendingSync: flushPendingSync,
    resetCurrentSalonData: resetCurrentSalonData,
    pushLocalStateToCloud: pushLocalStateToCloud,
    hasLocalBusinessData: hasLocalBusinessData,
    isCloudMigratedForUser: isCloudMigratedForUser,
    loadAdminProfiles: loadAdminProfiles,
    loadOwnerStaffAccounts: loadOwnerStaffAccounts,
    loadAdminSalons: loadAdminSalons,
    loadOwnerDashboardSalons: loadOwnerDashboardSalons,
    loadSalonNetIncomes: loadSalonNetIncomes,
    openAdminSalon: openAdminSalon,
    inspectOwnerSalon: inspectOwnerSalon,
    unlockInspectEdit: unlockInspectEdit,
    exitInspectToSuperAdmin: exitInspectToSuperAdmin,
    isReadOnlyInspect: isReadOnlyInspect,
    getInspectFlags: getInspectFlags,
    computeTrialInfo: computeTrialInfo,
    enforceTrialExpired: enforceTrialExpired,
    checkOwnerLockStatus: checkOwnerLockStatus,
    saveStaffDayEntry: saveStaffDayEntry,
    saveStaffMascot: saveStaffMascot,
    saveStaffPhone: saveStaffPhone,
    saveStaffRealName: saveStaffRealName,
    saveStaffServiceOrder: saveStaffServiceOrder,
    saveStaffAvatar: saveStaffAvatar,
    uploadStaffAvatar: uploadStaffAvatar,
    requestUnlockStaffDay: requestUnlockStaffDay,
    exitAdminSalon: exitAdminSalon,
    createAdminSalon: createAdminSalon,
    renameAdminSalon: renameAdminSalon,
    moveAdminSalon: moveAdminSalon,
    swapAdminSalons: swapAdminSalons,
    deleteAdminSalon: deleteAdminSalon,
    setProfileApproved: setProfileApproved,
    setProfileLocked: setProfileLocked,
    setProfileSalonLimit: setProfileSalonLimit,
    setProfileRole: setProfileRole,
    getSuperAdminProfiles: getSuperAdminProfiles,
    deleteAdminUser: deleteAdminUser,
    provisionStaffAccess: provisionStaffAccess,
    checkStaffEmailDuplicate: checkStaffEmailDuplicate,
    setStaffManagerRole: setStaffManagerRole,
    extractDayPayload: extractDayPayload,
    saveManagerTodayDaily: saveManagerTodayDaily,
    undoManagerStaffCloseDay: undoManagerStaffCloseDay,
    getPendingQueueSummary: getPendingQueueSummary,
    flushPendingSyncQueue: flushPendingSyncQueue,
    markPendingAffectedEmployee: markPendingAffectedEmployee,
    syncStaffAccessEmployeeNames: syncStaffAccessEmployeeNames,
    deleteStaffAccount: deleteStaffAccount,
    getCachedSalonName: getCachedSalonName,
    setCachedSalonName: setCachedSalonName,
    syncRenamedSalonName: syncRenamedSalonName,
    saveUserGeminiConfig: saveUserGeminiConfig,
    uploadSalonLogo: uploadSalonLogo,
    deleteSalonLogo: deleteSalonLogo,
    saveUserSettingsNow: saveUserSettingsNow,
    fetchCurrentSalonKioskConfig: fetchCurrentSalonKioskConfig,
    getManagerKioskStatus: getManagerKioskStatus,
    verifyManagerKioskPin: verifyManagerKioskPin,
    saveCurrentSalonKioskConfig: saveCurrentSalonKioskConfig,
    recordAttendanceLog: recordAttendanceLog,
    loadAttendanceLogs: loadAttendanceLogs,
    cancelTodayAttendanceLogs: cancelTodayAttendanceLogs,
    loadSalonDailyAttendanceQuotes: loadSalonDailyAttendanceQuotes,
    recordDailyAuditLog: recordDailyAuditLog,
    loadDailyAuditLogsForDate: loadDailyAuditLogsForDate,
    generate6DigitCode: generate6DigitCode,
    generate10DigitCode: generate10DigitCode,
    generateUniqueStaffCode10: generateUniqueStaffCode10,
    createBackupTransferCode: createBackupTransferCode,
    createBackupTransferCodeByEmail: createBackupTransferCodeByEmail,
    verifyBackupTransferCode: verifyBackupTransferCode
  };
})(typeof window !== 'undefined' ? window : globalThis);
