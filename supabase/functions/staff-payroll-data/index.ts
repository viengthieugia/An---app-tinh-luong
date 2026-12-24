// Supabase Edge Function: staff-payroll-data
// Returns ONLY the calling staff member's own payroll data (never the whole salon).
//
// The staff member is identified exclusively through the server-controlled `staff_access` row that
// matches the authenticated JWT email. user_metadata is never trusted.
//
// Deploy: Dashboard -> Edge Functions -> staff-payroll-data (keep "Verify JWT" ON).
// REQUIRED SECRET: ALLOWED_ORIGINS = https://<your-site>.netlify.app,https://<custom-domain>
//
// IMPORTANT: for this to be effective, staff users must NOT be able to SELECT directly from
// `user_settings` / `daily_records` (see RLS notes in the hand-over report).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEV_ORIGINS = [
  'http://localhost:8888',
  'http://localhost:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500'
];

function isAllowedOrigin(origin: string, fromEnv: string[]): boolean {
  if (!origin) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (fromEnv.length === 0) return true;
  return fromEnv.includes(origin.replace(/\/+$/, ''));
}

function buildCors(req: Request): Record<string, string> {
  const fromEnv = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin'
  };
  const origin = (req.headers.get('Origin') ?? '').trim();
  if (origin && isAllowedOrigin(origin, fromEnv)) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else if (fromEnv.length === 0) {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

type Json = Record<string, unknown>;

function rowJson(row: Json | null, keys: string[]): Json | null {
  if (!row) return null;
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && typeof v === 'object') return v as Json;
  }
  return null;
}

const mine = (empId: string) => (x: unknown) =>
  Boolean(x) && typeof x === 'object' && String((x as Json).employeeId ?? '') === empId;

function sanitizeEmployeeForManager(emp: unknown, ownEmpId: string): unknown {
  if (!emp || typeof emp !== 'object') return emp;
  const e = emp as Json;
  if (ownEmpId && String(e.id ?? '') === ownEmpId) return e;
  const safe: Json = {};
  const allowedKeys = [
    'id',
    'name',
    'realName',
    'isHidden',
    'periodStart',
    'periodEnd',
    'createdAt',
    'updatedAt',
    'mascot',
    'avatar',
    'avatarUrl',
    'avatar_url'
  ];
  for (const k of allowedKeys) {
    if (k in e && e[k] !== undefined) safe[k] = e[k];
  }
  return safe;
}

function filterSettingsPayload(p: Json, empId: string, isManager = false): Json {
  const employees = Array.isArray(p.employees)
    ? (isManager
        ? p.employees.map((e) => sanitizeEmployeeForManager(e, empId))
        : p.employees.filter(mine(empId)))
    : [];

  const tips: Json = {};
  const srcTips = (p.empTipPayments && typeof p.empTipPayments === 'object' ? p.empTipPayments : {}) as Json;
  for (const ym of Object.keys(srcTips)) {
    const arr = srcTips[ym];
    if (Array.isArray(arr)) tips[ym] = isManager ? arr : arr.filter(mine(empId));
  }

  const periodSupports: Json = {};
  const srcSupports = (p.periodSupports && typeof p.periodSupports === 'object' ? p.periodSupports : {}) as Json;
  for (const k of Object.keys(srcSupports)) {
    if (k.startsWith(empId + '__')) {
      periodSupports[k] = srcSupports[k];
    }
  }

  const rawSettings = (p.settings && typeof p.settings === 'object' ? { ...(p.settings as Json) } : {}) as Json;
  delete rawSettings.kiosk_pin;
  delete rawSettings.kiosk_pin_reset;
  delete rawSettings.kiosk_recovery_code;
  delete rawSettings.geminiApiKey;

  return {
    settings: rawSettings,
    employees,
    empTipPayments: tips,
    periodSupports,
    salonExpenses: {}, // salon finance: never sent to staff
    salonCashCollections: isManager && p.salonCashCollections && typeof p.salonCashCollections === 'object'
      ? (p.salonCashCollections as Json)
      : {},
    closedPeriods: Array.isArray(p.closedPeriods) ? p.closedPeriods.filter(mine(empId)) : [],
    cleanResetVersion: p.cleanResetVersion ?? ''
  };
}

// employee.id in employees[] is `id`, not `employeeId`
function filterEmployees(p: Json, empId: string, isManager = false): Json {
  const out = filterSettingsPayload({ ...p, employees: [] }, empId, isManager);
  out.employees = Array.isArray(p.employees)
    ? (isManager
        ? p.employees
        : p.employees.filter((e) => e && typeof e === 'object' && String((e as Json).id ?? '') === empId))
    : [];
  return out;
}

function getTodayWarsawISO(): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function filterManagerTodayPayload(p: Json): Json {
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    dailyEntries: arr(p.dailyEntries),
    staffDayEntries: arr(p.staffDayEntries),
    bonuses: arr(p.bonuses),
    penalties: arr(p.penalties),
    advances: arr(p.advances),
    zus: arr(p.zus),
    ratings: arr(p.ratings),
    isSalonClosed: Boolean(p.isSalonClosed),
    salonClosedOverrides: Array.isArray(p.salonClosedOverrides) ? p.salonClosedOverrides : null,
    salonDailyFinance: null,
    salonCashCollections: p.salonCashCollections && typeof p.salonCashCollections === 'object'
      ? (p.salonCashCollections as Json)
      : null
  };
}

function filterDayPayload(p: Json, empId: string): Json {
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter(mine(empId)) : []);
  const overrides = Array.isArray(p.salonClosedOverrides)
    ? p.salonClosedOverrides.filter((x) => x === empId || mine(empId)(x))
    : null;
  return {
    dailyEntries: arr(p.dailyEntries),
    staffDayEntries: arr(p.staffDayEntries),
    bonuses: arr(p.bonuses),
    penalties: arr(p.penalties),
    advances: arr(p.advances),
    zus: arr(p.zus),
    ratings: arr(p.ratings),
    isSalonClosed: Boolean(p.isSalonClosed),
    salonClosedOverrides: overrides && overrides.length ? overrides : null,
    salonDailyFinance: null, // salon finance: never sent to staff
    salonCashCollections: null // salon finance: never sent to staff
  };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCors(req);
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) return reply(500, { error: 'Missing Supabase server env vars' });

    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    const userId = String(userData?.user?.id ?? '').trim();
    const email = (userData?.user?.email ?? '').trim().toLowerCase();
    if (userErr || !userData?.user || !email) {
      return reply(401, { error: 'Unauthorized', reason: 'invalid_or_missing_jwt' });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Server-controlled authorization record (case-insensitive email/staff_email, plus user_id fallback)
    let access: Json | null = null;
    const byEmail = await adminClient
      .from('staff_access')
      .select('*')
      .ilike('email', email)
      .limit(1);
    if (byEmail.data && byEmail.data[0]) access = byEmail.data[0] as Json;
    if (!access) {
      const byStaff = await adminClient
        .from('staff_access')
        .select('*')
        .ilike('staff_email', email)
        .limit(1);
      if (byStaff.data && byStaff.data[0]) access = byStaff.data[0] as Json;
    }
    if (!access && userId) {
      const byUid = await adminClient
        .from('staff_access')
        .select('*')
        .eq('user_id', userId)
        .limit(1);
      if (!byUid.error && byUid.data && byUid.data[0]) access = byUid.data[0] as Json;
    }
    if (!access) {
      console.warn('[staff-payroll-data] 403 staff_access_not_found', { userId, email });
      return reply(403, {
        error: 'Không có quyền truy cập bảng lương nhân viên.',
        reason: 'staff_access_not_found'
      });
    }
    if (access.is_active === false || access.deleted_at) {
      return reply(403, {
        error: 'Mã đăng nhập nhân viên đã bị vô hiệu hóa.',
        reason: 'staff_access_inactive'
      });
    }

    const ownerId = String(access.salon_owner_id ?? access.owner_id ?? '').trim();
    const empId = String(access.employee_id ?? access.staff_id ?? '').trim();
    const salonId = String(access.salon_id ?? 'default').trim() || 'default';
    const isManager = Boolean(
      access.is_manager === true || String(access.role ?? '').trim().toLowerCase() === 'manager'
    );
    const todayWarsaw = getTodayWarsawISO();
    if (!ownerId || !empId) {
      console.warn('[staff-payroll-data] 403 staff_access_missing_owner_or_employee', {
        userId,
        email,
        ownerId,
        empId
      });
      return reply(403, {
        error: 'Tài khoản chưa được gán nhân viên hoặc Chủ salon.',
        reason: 'staff_access_missing_owner_or_employee'
      });
    }

    let reqBody: Json = {};
    try {
      reqBody = (await req.json()) as Json;
    } catch {
      reqBody = {};
    }
    const reqAction = String(reqBody?.action ?? '').trim().toLowerCase();

    if (reqAction === 'save_staff_mascot') {
      const VALID_MASCOTS = new Set(['', 'ty', 'suu', 'dan', 'mao', 'thin', 'ti', 'ngo', 'mui', 'than', 'dau', 'tuat', 'hoi']);
      const mascot = String(reqBody?.mascot ?? '').trim().toLowerCase();
      if (!VALID_MASCOTS.has(mascot)) {
        return reply(400, { error: 'Linh thú không hợp lệ.' });
      }
      const settingsRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (settingsRes.error) throw settingsRes.error;
      const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
      const existingData = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']) ?? {};
      const empArr = Array.isArray(existingData.employees) ? (existingData.employees as Json[]) : [];
      const nextEmployees = empArr.map((e) => {
        if (e && typeof e === 'object' && String(e.id ?? '') === empId) {
          return { ...e, mascot };
        }
        return e;
      });
      const nextData: Json = { ...existingData, employees: nextEmployees };
      const colName = settingsRow && 'settings_data' in settingsRow && !('data' in settingsRow) ? 'settings_data' : 'data';
      const nowIso = new Date().toISOString();
      if (settingsRow) {
        const updObj: Json = { updated_at: nowIso };
        updObj[colName] = nextData;
        const updRes = await adminClient
          .from('user_settings')
          .update(updObj)
          .eq('user_id', ownerId)
          .eq('salon_id', salonId);
        if (updRes.error) throw updRes.error;
      } else {
        const insObj: Json = { user_id: ownerId, salon_id: salonId, updated_at: nowIso };
        insObj[colName] = nextData;
        const insRes = await adminClient.from('user_settings').insert(insObj);
        if (insRes.error) throw insRes.error;
      }
      return reply(200, { ok: true, employeeId: empId, mascot });
    }

    if (reqAction === 'save_staff_phone') {
      const phone = String(reqBody?.phone ?? '').trim().slice(0, 30);
      const settingsRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (settingsRes.error) throw settingsRes.error;
      const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
      const existingData = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']) ?? {};
      const empArr = Array.isArray(existingData.employees) ? (existingData.employees as Json[]) : [];
      const nextEmployees = empArr.map((e) => {
        if (e && typeof e === 'object' && String(e.id ?? '') === empId) {
          return { ...e, phone };
        }
        return e;
      });
      const nextData: Json = { ...existingData, employees: nextEmployees };
      const colName = settingsRow && 'settings_data' in settingsRow && !('data' in settingsRow) ? 'settings_data' : 'data';
      const nowIso = new Date().toISOString();
      if (settingsRow) {
        const updObj: Json = { updated_at: nowIso };
        updObj[colName] = nextData;
        const updRes = await adminClient
          .from('user_settings')
          .update(updObj)
          .eq('user_id', ownerId)
          .eq('salon_id', salonId);
        if (updRes.error) throw updRes.error;
      } else {
        const insObj: Json = { user_id: ownerId, salon_id: salonId, updated_at: nowIso };
        insObj[colName] = nextData;
        const insRes = await adminClient.from('user_settings').insert(insObj);
        if (insRes.error) throw insRes.error;
      }
      return reply(200, { ok: true, employeeId: empId, phone });
    }

    if (reqAction === 'save_staff_real_name') {
      const realName = String(reqBody?.realName ?? '').trim().slice(0, 80);
      const settingsRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (settingsRes.error) throw settingsRes.error;
      const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
      const existingData = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']) ?? {};
      const empArr = Array.isArray(existingData.employees) ? (existingData.employees as Json[]) : [];
      const nextEmployees = empArr.map((e) => {
        if (e && typeof e === 'object' && String(e.id ?? '') === empId) {
          return { ...e, realName };
        }
        return e;
      });
      const nextData: Json = { ...existingData, employees: nextEmployees };
      const colName = settingsRow && 'settings_data' in settingsRow && !('data' in settingsRow) ? 'settings_data' : 'data';
      const nowIso = new Date().toISOString();
      if (settingsRow) {
        const updObj: Json = { updated_at: nowIso };
        updObj[colName] = nextData;
        const updRes = await adminClient
          .from('user_settings')
          .update(updObj)
          .eq('user_id', ownerId)
          .eq('salon_id', salonId);
        if (updRes.error) throw updRes.error;
      } else {
        const insObj: Json = { user_id: ownerId, salon_id: salonId, updated_at: nowIso };
        insObj[colName] = nextData;
        const insRes = await adminClient.from('user_settings').insert(insObj);
        if (insRes.error) throw insRes.error;
      }
      return reply(200, { ok: true, employeeId: empId, realName });
    }

    if (reqAction === 'save_staff_service_order') {
      const rawOrder = Array.isArray(reqBody?.serviceOrder) ? reqBody.serviceOrder : [];
      const serviceOrder = rawOrder
        .map((x) => String(x ?? '').trim())
        .filter((x) => x.length > 0 && x.length <= 80)
        .slice(0, 200);
      const settingsRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (settingsRes.error) throw settingsRes.error;
      const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
      const existingData = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']) ?? {};
      const empArr = Array.isArray(existingData.employees) ? (existingData.employees as Json[]) : [];
      const nextEmployees = empArr.map((e) => {
        if (e && typeof e === 'object' && String(e.id ?? '') === empId) {
          return { ...e, serviceOrder };
        }
        return e;
      });
      const nextData: Json = { ...existingData, employees: nextEmployees };
      const colName = settingsRow && 'settings_data' in settingsRow && !('data' in settingsRow) ? 'settings_data' : 'data';
      const nowIso = new Date().toISOString();
      if (settingsRow) {
        const updObj: Json = { updated_at: nowIso };
        updObj[colName] = nextData;
        const updRes = await adminClient
          .from('user_settings')
          .update(updObj)
          .eq('user_id', ownerId)
          .eq('salon_id', salonId);
        if (updRes.error) throw updRes.error;
      } else {
        const insObj: Json = { user_id: ownerId, salon_id: salonId, updated_at: nowIso };
        insObj[colName] = nextData;
        const insRes = await adminClient.from('user_settings').insert(insObj);
        if (insRes.error) throw insRes.error;
      }
      return reply(200, { ok: true, employeeId: empId, serviceOrder });
    }

    if (reqAction === 'save_staff_avatar') {
      const rawUrl = String(reqBody?.avatarUrl ?? reqBody?.avatar_url ?? '').trim();
      if (!rawUrl || rawUrl.length > 1000 || /^data:/i.test(rawUrl) || !/^https?:\/\/.+\/storage\/v1\/object\/public\/avatars\//i.test(rawUrl)) {
        return reply(400, { error: 'URL ảnh đại diện không hợp lệ.' });
      }
      const nowIso = new Date().toISOString();
      if (access.id) {
        await adminClient
          .from('staff_access')
          .update({ avatar_url: rawUrl, updated_at: nowIso })
          .eq('id', access.id);
      }
      const settingsRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (settingsRes.error) throw settingsRes.error;
      const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
      const existingData = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']) ?? {};
      const empArr = Array.isArray(existingData.employees) ? (existingData.employees as Json[]) : [];
      const nextEmployees = empArr.map((e) => {
        if (e && typeof e === 'object' && String(e.id ?? '') === empId) {
          return { ...e, avatarUrl: rawUrl, avatar_url: rawUrl };
        }
        return e;
      });
      const nextData: Json = { ...existingData, employees: nextEmployees };
      const colName = settingsRow && 'settings_data' in settingsRow && !('data' in settingsRow) ? 'settings_data' : 'data';
      if (settingsRow) {
        const updObj: Json = { updated_at: nowIso };
        updObj[colName] = nextData;
        const updRes = await adminClient
          .from('user_settings')
          .update(updObj)
          .eq('user_id', ownerId)
          .eq('salon_id', salonId);
        if (updRes.error) throw updRes.error;
      } else {
        const insObj: Json = { user_id: ownerId, salon_id: salonId, updated_at: nowIso };
        insObj[colName] = nextData;
        const insRes = await adminClient.from('user_settings').insert(insObj);
        if (insRes.error) throw insRes.error;
      }
      return reply(200, { ok: true, employeeId: empId, avatarUrl: rawUrl });
    }

    if (reqAction === 'manager_save_today_daily') {
      if (!isManager) {
        return reply(403, { error: 'Bạn không có quyền Quản lý.' });
      }
      const workDate = String(reqBody?.workDate ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate) || workDate !== todayWarsaw) {
        return reply(403, { error: 'Quản lý chỉ được chỉnh sửa dữ liệu trong ngày hiện tại.' });
      }
      const incoming = (reqBody?.payload && typeof reqBody.payload === 'object' ? reqBody.payload : {}) as Json;
      const settingsCheckRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      const settingsCheckRow = (settingsCheckRes.data && settingsCheckRes.data[0]) || null;
      const settingsRaw = rowJson(settingsCheckRow as Json | null, ['data', 'settings_data', 'settings', 'payload']);
      const closedPeriods = Array.isArray(settingsRaw?.closedPeriods) ? (settingsRaw?.closedPeriods as Json[]) : [];
      const affectedIds = new Set<string>();
      for (const k of ['dailyEntries', 'staffDayEntries', 'bonuses', 'penalties', 'advances', 'zus', 'ratings']) {
        const arr = incoming[k];
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (item && typeof item === 'object' && (item as Json).employeeId) {
              affectedIds.add(String((item as Json).employeeId));
            }
          }
        }
      }
      const isPeriodLocked = closedPeriods.some((p) => {
        if (!p || !affectedIds.has(String(p.employeeId ?? ''))) return false;
        const st = String(p.status ?? '');
        if (st !== 'locked' && st !== 'paid') return false;
        const sDate = String(p.startDate ?? '');
        const eDate = String(p.endDate ?? '');
        return Boolean(sDate && eDate && workDate >= sDate && workDate <= eDate);
      });
      if (isPeriodLocked) {
        return reply(403, {
          error: 'Ngày này nằm trong kỳ lương đã chốt của nhân viên, không thể lưu hoặc ghi đè.'
        });
      }
      const dayRes = await adminClient
        .from('daily_records')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .eq('work_date', workDate)
        .maybeSingle();
      if (dayRes.error) throw dayRes.error;
      const existingRow = (dayRes.data ?? null) as Json | null;
      const existingPayload = rowJson(existingRow, ['data', 'record_data', 'payload']) ?? {};
      const nextPayload: Json = {
        ...existingPayload,
        dailyEntries: Array.isArray(incoming.dailyEntries) ? incoming.dailyEntries : (existingPayload.dailyEntries ?? []),
        staffDayEntries: Array.isArray(incoming.staffDayEntries) ? incoming.staffDayEntries : (existingPayload.staffDayEntries ?? []),
        bonuses: Array.isArray(incoming.bonuses) ? incoming.bonuses : (existingPayload.bonuses ?? []),
        penalties: Array.isArray(incoming.penalties) ? incoming.penalties : (existingPayload.penalties ?? []),
        advances: Array.isArray(incoming.advances) ? incoming.advances : (existingPayload.advances ?? []),
        zus: Array.isArray(incoming.zus) ? incoming.zus : (existingPayload.zus ?? []),
        ratings: Array.isArray(incoming.ratings) ? incoming.ratings : (existingPayload.ratings ?? []),
        isSalonClosed: typeof incoming.isSalonClosed === 'boolean' ? incoming.isSalonClosed : Boolean(existingPayload.isSalonClosed),
        salonClosedOverrides: incoming.salonClosedOverrides !== undefined ? incoming.salonClosedOverrides : (existingPayload.salonClosedOverrides ?? null),
        salonDailyFinance: incoming.salonDailyFinance !== undefined ? incoming.salonDailyFinance : (existingPayload.salonDailyFinance ?? null),
        salonDailyExpenses: Array.isArray(incoming.salonDailyExpenses) ? incoming.salonDailyExpenses : (existingPayload.salonDailyExpenses ?? null)
      };
      const upsertRes = await adminClient
        .from('daily_records')
        .upsert(
          {
            user_id: ownerId,
            salon_id: salonId,
            work_date: workDate,
            data: nextPayload,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,salon_id,work_date' }
        );
      if (upsertRes.error) throw upsertRes.error;
      return reply(200, { ok: true, workDate, payload: filterManagerTodayPayload(nextPayload) });
    }

    if (reqAction === 'manager_undo_staff_close_day') {
      if (!isManager) {
        return reply(403, { error: 'Bạn không có quyền Quản lý.' });
      }
      const targetEmpId = String(reqBody?.employeeId ?? '').trim();
      const workDate = String(reqBody?.workDate ?? '').trim();
      if (!targetEmpId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
        return reply(400, { error: 'Thiếu thông tin nhân viên hoặc ngày cần hoàn tác.' });
      }
      const todayDt = new Date(todayWarsaw + 'T00:00:00Z');
      const minDt = new Date(todayDt.getTime() - 6 * 86400000);
      const minDateStr = minDt.toISOString().slice(0, 10);
      if (workDate < minDateStr || workDate > todayWarsaw) {
        return reply(403, { error: 'Quản lý chỉ được hoàn tác chốt sổ trong phạm vi 7 ngày gần nhất.' });
      }

      const settingsCheckRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      const settingsCheckRow = (settingsCheckRes.data && settingsCheckRes.data[0]) || null;
      const settingsRaw = rowJson(settingsCheckRow as Json | null, ['data', 'settings_data', 'settings', 'payload']);
      const closedPeriods = Array.isArray(settingsRaw?.closedPeriods) ? (settingsRaw?.closedPeriods as Json[]) : [];
      const isPeriodLocked = closedPeriods.some((p) => {
        if (!p || String(p.employeeId ?? '') !== targetEmpId) return false;
        const st = String(p.status ?? '');
        if (st !== 'locked' && st !== 'paid') return false;
        const sDate = String(p.startDate ?? '');
        const eDate = String(p.endDate ?? '');
        return Boolean(sDate && eDate && workDate >= sDate && workDate <= eDate);
      });
      if (isPeriodLocked) {
        return reply(403, {
          error: 'Ngày này nằm trong kỳ lương đã chốt của nhân viên, không thể hoàn tác.'
        });
      }

      const dayRes = await adminClient
        .from('daily_records')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .eq('work_date', workDate)
        .maybeSingle();
      if (dayRes.error) throw dayRes.error;
      const existingRow = (dayRes.data ?? null) as Json | null;
      const existingPayload = rowJson(existingRow, ['data', 'record_data', 'payload']) ?? {};
      const existingStaffArr = Array.isArray(existingPayload.staffDayEntries)
        ? (existingPayload.staffDayEntries as Json[])
        : [];
      const targetRec = existingStaffArr.find((x) => x && String(x.employeeId ?? '') === targetEmpId);
      if (!targetRec) {
        return reply(404, { error: 'Không tìm thấy bản ghi chốt sổ của nhân viên trong ngày này.' });
      }
      const nextStaffDayEntries = existingStaffArr.map((x) => {
        if (!x || String(x.employeeId ?? '') !== targetEmpId) return x;
        const xItems = Array.isArray(x.items) ? (x.items as Json[]) : [];
        let snapCash = 0;
        let snapCard = 0;
        let snapTip = 0;
        for (const it of xItems) {
          if (!it) continue;
          const a = Math.max(0, Math.trunc(Number(it.amount) || 0));
          const t = Math.max(0, Math.trunc(Number(it.tip) || 0));
          if (String(it.paymentMethod ?? 'cash') === 'card') snapCard += a;
          else snapCash += a;
          snapTip += t;
        }
        return {
          ...x,
          previousCloseSnapshot: {
            closedAt: String(x.closedAt ?? ''),
            itemCount: xItems.length,
            totalCash: snapCash,
            totalCard: snapCard,
            totalRevenue: snapCash + snapCard,
            totalTip: snapTip,
            advanceAmount: Math.max(0, Math.trunc(Number(x.advanceAmount) || 0))
          },
          closeCount: Math.max(1, Math.trunc(Number(x.closeCount) || 1)),
          isClosed: false,
          closedAt: '',
          unlockRequested: false,
          unlockRequestedAt: '',
          reopenedFromClose: true
        };
      });
      const nextPayload: Json = {
        ...existingPayload,
        staffDayEntries: nextStaffDayEntries
      };
      const upsertRes = await adminClient
        .from('daily_records')
        .upsert(
          {
            user_id: ownerId,
            salon_id: salonId,
            work_date: workDate,
            data: nextPayload,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,salon_id,work_date' }
        );
      if (upsertRes.error) throw upsertRes.error;
      return reply(200, { ok: true, workDate, payload: filterManagerTodayPayload(nextPayload) });
    }

    if (reqAction === 'request_unlock_staff_day') {
      const workDate = String(reqBody?.workDate ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
        return reply(400, { error: 'Ngày yêu cầu mở khóa không hợp lệ.' });
      }
      const dayRes = await adminClient
        .from('daily_records')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .eq('work_date', workDate)
        .maybeSingle();
      if (dayRes.error) throw dayRes.error;
      const existingRow = (dayRes.data ?? null) as Json | null;
      const existingPayload = rowJson(existingRow, ['data', 'record_data', 'payload']) ?? {};
      const existingStaffArr = Array.isArray(existingPayload.staffDayEntries)
        ? (existingPayload.staffDayEntries as Json[])
        : [];
      const prevMine = existingStaffArr.find((x) => x && String(x.employeeId ?? '') === empId);
      if (!prevMine || prevMine.isClosed !== true) {
        return reply(400, { error: 'Ngày này chưa chốt sổ.' });
      }
      const updatedMine: Json = {
        ...prevMine,
        unlockRequested: true,
        unlockRequestedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const nextStaffDayEntries = existingStaffArr
        .filter((x) => !(x && String(x.employeeId ?? '') === empId))
        .concat([updatedMine]);
      const nextPayload: Json = {
        ...existingPayload,
        staffDayEntries: nextStaffDayEntries
      };
      const upsertRes = await adminClient
        .from('daily_records')
        .upsert(
          {
            user_id: ownerId,
            salon_id: salonId,
            work_date: workDate,
            data: nextPayload,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,salon_id,work_date' }
        );
      if (upsertRes.error) throw upsertRes.error;
      return reply(200, {
        ok: true,
        workDate,
        payload: filterDayPayload(nextPayload, empId)
      });
    }

    if (reqAction === 'save_staff_day') {
      const workDate = String(reqBody?.workDate ?? '').trim();
      const rawEntry = (reqBody?.staffDayEntry && typeof reqBody.staffDayEntry === 'object'
        ? reqBody.staffDayEntry
        : null) as Json | null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate) || !rawEntry) {
        return reply(400, { error: 'Dữ liệu ngày ghi sổ không hợp lệ.' });
      }

      // Check locked/paid payroll period
      const settingsCheckRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .order('updated_at', { ascending: false })
        .limit(1);
      const settingsCheckRow = (settingsCheckRes.data && settingsCheckRes.data[0]) || null;
      const settingsRaw = rowJson(settingsCheckRow as Json | null, ['data', 'settings_data', 'settings', 'payload']);
      const closedPeriods = Array.isArray(settingsRaw?.closedPeriods) ? (settingsRaw?.closedPeriods as Json[]) : [];
      const isPeriodLocked = closedPeriods.some((p) => {
        if (!p || String(p.employeeId ?? '') !== empId) return false;
        const st = String(p.status ?? '');
        if (st !== 'locked' && st !== 'paid') return false;
        const sDate = String(p.startDate ?? '');
        const eDate = String(p.endDate ?? '');
        return Boolean(sDate && eDate && workDate >= sDate && workDate <= eDate);
      });
      if (isPeriodLocked) {
        return reply(403, {
          error: 'Kỳ lương chứa ngày này đã được chốt, không thể chỉnh sửa.',
          reason: 'payroll_period_locked'
        });
      }

      const dayRes = await adminClient
        .from('daily_records')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', salonId)
        .eq('work_date', workDate)
        .maybeSingle();
      if (dayRes.error) throw dayRes.error;

      const existingRow = (dayRes.data ?? null) as Json | null;
      const existingPayload = rowJson(existingRow, ['data', 'record_data', 'payload']) ?? {};
      const existingStaffArr = Array.isArray(existingPayload.staffDayEntries)
        ? (existingPayload.staffDayEntries as Json[])
        : [];
      const prevMine = existingStaffArr.find((x) => x && String(x.employeeId ?? '') === empId);
      if (prevMine && prevMine.isClosed === true) {
        return reply(403, {
          error: 'Sổ ngày này đã chốt. Liên hệ Chủ salon để mở khóa.',
          reason: 'staff_day_closed'
        });
      }

      const rawItems = Array.isArray(rawEntry.items) ? (rawEntry.items as Json[]) : [];
      const sanitizedItems = rawItems.map((it) => {
        const amt = Math.max(0, Math.trunc(Number(it?.amount) || 0));
        const tipVal = Math.max(0, Math.trunc(Number(it?.tip) || 0));
        const pm = String(it?.paymentMethod ?? 'cash') === 'card' ? 'card' : 'cash';
        const tipPm = String(it?.tipPaymentMethod ?? 'cash') === 'card' ? 'card' : 'cash';
        const customerType = String(it?.customerType ?? '').trim();
        const customerNote = String(it?.customerNote ?? '').trim();
        const hist = Array.isArray(it?.editHistory) ? (it.editHistory as Json[]).slice(0, 10) : [];
        return {
          id: String(it?.id ?? ''),
          service: String(it?.service ?? '').trim(),
          amount: amt,
          paymentMethod: pm,
          customerType,
          customerNote,
          tip: tipVal,
          tipPaymentMethod: tipPm,
          createdAt: String(it?.createdAt ?? ''),
          editCount: Math.min(10, Math.max(0, Math.trunc(Number(it?.editCount) || hist.length))),
          maxEdits: 10,
          editHistory: hist,
          ...(it?.savedByRole ? { savedByRole: String(it.savedByRole) } : {}),
          ...(it?.savedByName ? { savedByName: String(it.savedByName) } : {}),
          ...(it?.addedByManager === true ? { addedByManager: true } : {})
        };
      });

      let totalCash = 0;
      let totalCard = 0;
      let totalTip = 0;
      for (const it of sanitizedItems) {
        if (it.paymentMethod === 'card') totalCard += it.amount;
        else totalCash += it.amount;
        totalTip += it.tip;
      }
      const totalRevenue = totalCash + totalCard;
      const advanceAmount = Math.max(0, Math.trunc(Number(rawEntry.advanceAmount) || 0));
      const advanceTime = String(rawEntry.advanceTime ?? '');
      const noteText = String(rawEntry.note ?? '').trim();
      const isClosed = rawEntry.isClosed === true;
      const closedAt = isClosed ? String(rawEntry.closedAt ?? new Date().toISOString()) : '';

      const nextStaffRecord: Json = {
        id: String(rawEntry.id ?? `sde_${empId}_${workDate}`),
        employeeId: empId,
        date: workDate,
        items: sanitizedItems,
        advanceAmount,
        advanceTime,
        note: noteText,
        isClosed,
        closedAt,
        unlockRequested: isClosed ? Boolean(prevMine?.unlockRequested) : false,
        reopenedFromClose: isClosed ? false : Boolean(prevMine?.reopenedFromClose || rawEntry.reopenedFromClose),
        previousCloseSnapshot: rawEntry.previousCloseSnapshot ?? prevMine?.previousCloseSnapshot ?? null,
        closeCount: Math.max(
          Math.trunc(Number(rawEntry.closeCount) || 0),
          Math.trunc(Number(prevMine?.closeCount) || 0)
        ),
        updatedAt: new Date().toISOString()
      };

      const nextStaffDayEntries = existingStaffArr
        .filter((x) => !(x && String(x.employeeId ?? '') === empId))
        .concat([nextStaffRecord]);

      const existingDailyArr = Array.isArray(existingPayload.dailyEntries)
        ? (existingPayload.dailyEntries as Json[])
        : [];
      const prevDaily = existingDailyArr.find((x) => x && String(x.employeeId ?? '') === empId);
      const nextDailyEntry: Json = {
        ...(prevDaily ?? {}),
        id: String(prevDaily?.id ?? `ent_${empId}_${workDate}`),
        employeeId: empId,
        date: workDate,
        cash: totalCash,
        card: totalCard,
        revenue: totalRevenue,
        tip: totalTip,
        isOffDay: false
      };
      const nextDailyEntries = existingDailyArr
        .filter((x) => !(x && String(x.employeeId ?? '') === empId))
        .concat([nextDailyEntry]);

      const existingAdvArr = Array.isArray(existingPayload.advances)
        ? (existingPayload.advances as Json[])
        : [];
      const otherAdvs = existingAdvArr.filter(
        (x) => !(x && String(x.employeeId ?? '') === empId && x.staffLogAdvance === true)
      );
      const nextAdvances =
        advanceAmount > 0
          ? otherAdvs.concat([
              {
                id: `adv_staff_${empId}_${workDate}`,
                employeeId: empId,
                date: workDate,
                amount: advanceAmount,
                reason: 'Nhân viên ghi ứng trong ngày' + (advanceTime ? ` (${advanceTime})` : ''),
                note: '',
                staffLogAdvance: true
              }
            ])
          : otherAdvs;

      const nextPayload: Json = {
        ...existingPayload,
        staffDayEntries: nextStaffDayEntries,
        dailyEntries: nextDailyEntries,
        advances: nextAdvances
      };

      const upsertRes = await adminClient
        .from('daily_records')
        .upsert(
          {
            user_id: ownerId,
            salon_id: salonId,
            work_date: workDate,
            data: nextPayload,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,salon_id,work_date' }
        );
      if (upsertRes.error) throw upsertRes.error;

      return reply(200, {
        ok: true,
        workDate,
        payload: filterDayPayload(nextPayload, empId)
      });
    }

    const settingsRes = await adminClient
      .from('user_settings')
      .select('*')
      .eq('user_id', ownerId)
      .eq('salon_id', salonId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (settingsRes.error) throw settingsRes.error;

    const dailyRes = await adminClient
      .from('daily_records')
      .select('*')
      .eq('user_id', ownerId)
      .eq('salon_id', salonId)
      .order('work_date', { ascending: true });
    if (dailyRes.error) throw dailyRes.error;

    const settingsRow = (settingsRes.data && settingsRes.data[0]) || null;
    const sRaw = rowJson(settingsRow as Json | null, ['data', 'settings_data', 'settings', 'payload']);
    const settings = sRaw ? filterEmployees(sRaw, empId, isManager) : null;

    // Resolve authoritative salon name from owner's settings or __admin_salons__ metadata
    const rawSettingsObj = (settings && typeof settings.settings === 'object' && settings.settings !== null
      ? (settings.settings as Json)
      : {}) as Json;
    let resolvedSalonName = String(
      rawSettingsObj.salonName ?? rawSettingsObj.appName ?? rawSettingsObj.name ?? ''
    ).trim();
    if (!resolvedSalonName || resolvedSalonName === 'Salon của tôi' || resolvedSalonName === 'Sổ Lương') {
      const salonsMetaRes = await adminClient
        .from('user_settings')
        .select('*')
        .eq('user_id', ownerId)
        .eq('salon_id', '__admin_salons__')
        .order('updated_at', { ascending: false })
        .limit(1);
      const salonsMetaRow = (salonsMetaRes.data && salonsMetaRes.data[0]) || null;
      const salonsMetaJson = rowJson(salonsMetaRow as Json | null, ['data', 'settings_data', 'settings', 'payload']);
      const salonsArr = Array.isArray(salonsMetaJson?.salons) ? (salonsMetaJson?.salons as Json[]) : [];
      const matchedSalon = salonsArr.find((s) => s && String(s.id ?? '') === salonId);
      const metaName = String(matchedSalon?.name ?? '').trim();
      if (metaName && metaName !== 'Sổ Lương') {
        resolvedSalonName = metaName;
      }
    }
    if (settings && resolvedSalonName) {
      const nextSettingsObj: Json = { ...rawSettingsObj, appName: resolvedSalonName, salonName: resolvedSalonName };
      settings.settings = nextSettingsObj;
    }

    // Prioritize latest employee name from owner's employees[] list matching employee_id
    const matchedEmp = Array.isArray(settings?.employees)
      ? ((settings?.employees as Json[]).find((e) => e && String(e.id ?? '') === empId) ?? null)
      : null;
    const resolvedEmployeeName = String(
      matchedEmp?.name ?? access.employee_name ?? access.staff_name ?? ''
    ).trim();

    const days: Array<{ work_date: string; payload: Json }> = [];
    for (const row of (dailyRes.data ?? []) as Json[]) {
      const workDate = String(row.work_date ?? '');
      if (!workDate) continue;
      const raw = rowJson(row, ['data', 'record_data', 'payload']);
      if (raw) {
        days.push({
          work_date: workDate,
          payload: isManager && workDate === todayWarsaw ? filterManagerTodayPayload(raw) : filterDayPayload(raw, empId)
        });
      }
    }

    return reply(200, {
      ok: true,
      hasSettingsRow: Boolean(settingsRow),
      salonName: resolvedSalonName,
      settings,
      days,
      access: {
        email,
        salon_owner_id: ownerId,
        salon_id: salonId,
        employee_id: empId,
        employee_name: resolvedEmployeeName,
        avatar_url: String(access.avatar_url ?? '').trim(),
        is_manager: isManager,
        code_version: Number(access.code_version) || 1
      }
    });
  } catch (err) {
    return reply(500, { error: err instanceof Error ? err.message : String(err) });
  }
});
