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
  const origin = req.headers.get('Origin') ?? '';
  if (origin && [...fromEnv, ...DEV_ORIGINS].includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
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

function filterSettingsPayload(p: Json, empId: string): Json {
  const employees = Array.isArray(p.employees) ? p.employees.filter(mine(empId)) : [];

  const tips: Json = {};
  const srcTips = (p.empTipPayments && typeof p.empTipPayments === 'object' ? p.empTipPayments : {}) as Json;
  for (const ym of Object.keys(srcTips)) {
    const arr = srcTips[ym];
    if (Array.isArray(arr)) tips[ym] = arr.filter(mine(empId));
  }

  return {
    settings: p.settings ?? {},
    employees,
    empTipPayments: tips,
    salonExpenses: {}, // salon finance: never sent to staff
    salonCashCollections: {}, // salon finance: never sent to staff
    closedPeriods: Array.isArray(p.closedPeriods) ? p.closedPeriods.filter(mine(empId)) : [],
    cleanResetVersion: p.cleanResetVersion ?? ''
  };
}

// employee.id in employees[] is `id`, not `employeeId`
function filterEmployees(p: Json, empId: string): Json {
  const out = filterSettingsPayload({ ...p, employees: [] }, empId);
  out.employees = Array.isArray(p.employees)
    ? p.employees.filter((e) => e && typeof e === 'object' && String((e as Json).id ?? '') === empId)
    : [];
  return out;
}

function filterDayPayload(p: Json, empId: string): Json {
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter(mine(empId)) : []);
  const overrides = Array.isArray(p.salonClosedOverrides)
    ? p.salonClosedOverrides.filter((x) => x === empId || mine(empId)(x))
    : null;
  return {
    dailyEntries: arr(p.dailyEntries),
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

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) return reply(500, { error: 'Missing Supabase server env vars' });

    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    const email = (userData?.user?.email ?? '').trim().toLowerCase();
    if (userErr || !userData?.user || !email) return reply(401, { error: 'Unauthorized' });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Server-controlled authorization record
    let access: Json | null = null;
    const byEmail = await adminClient.from('staff_access').select('*').eq('email', email).maybeSingle();
    if (byEmail.data) access = byEmail.data as Json;
    if (!access) {
      const byStaff = await adminClient.from('staff_access').select('*').eq('staff_email', email).maybeSingle();
      if (byStaff.data) access = byStaff.data as Json;
    }
    if (!access) return reply(403, { error: 'Không có quyền truy cập bảng lương nhân viên.' });

    const ownerId = String(access.salon_owner_id ?? '');
    const empId = String(access.employee_id ?? '');
    const salonId = String(access.salon_id ?? 'default') || 'default';
    if (!ownerId || !empId) return reply(403, { error: 'Tài khoản chưa được gán nhân viên.' });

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
    const settings = sRaw ? filterEmployees(sRaw, empId) : null;

    const days: Array<{ work_date: string; payload: Json }> = [];
    for (const row of (dailyRes.data ?? []) as Json[]) {
      const workDate = String(row.work_date ?? '');
      if (!workDate) continue;
      const raw = rowJson(row, ['data', 'record_data', 'payload']);
      if (raw) days.push({ work_date: workDate, payload: filterDayPayload(raw, empId) });
    }

    return reply(200, {
      ok: true,
      hasSettingsRow: Boolean(settingsRow),
      settings,
      days,
      access: {
        email,
        salon_owner_id: ownerId,
        salon_id: salonId,
        employee_id: empId,
        code_version: Number(access.code_version) || 1
      }
    });
  } catch (err) {
    return reply(500, { error: err instanceof Error ? err.message : String(err) });
  }
});
