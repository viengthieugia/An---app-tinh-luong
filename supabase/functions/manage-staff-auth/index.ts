// Supabase Edge Function: manage-staff-auth
// Deploy via Supabase Dashboard -> Edge Functions -> Create a new function: manage-staff-auth
// Uses SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY automatically injected in Supabase Edge Functions runtime.
//
// REQUIRED SECRET (Dashboard -> Edge Functions -> Secrets):
//   ALLOWED_ORIGINS = https://<your-site>.netlify.app,https://<custom-domain>
// Browsers from origins not in this list (plus localhost dev origins) are rejected by CORS.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ADMIN_EMAIL = 'viengthieugia@gmail.com';
const DEV_ORIGINS = [
  'http://localhost:8888',
  'http://localhost:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500'
];
const VALID_ACTIONS = ['provision', 'delete', 'delete_user', 'cleanup_orphaned_staff'];
const TRIAL_DURATION_MS = 24 * 60 * 60 * 1000;

function parseUtcMs(val: unknown): number {
  const s = String(val ?? '').trim();
  if (!s) return NaN;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const iso = s.includes(' ') && !s.includes('T') ? s.replace(' ', 'T') : s;
  return Date.parse(hasTz ? iso : `${iso}Z`);
}

const PROD_ORIGINS = [
  'https://so-luong-vtg.netlify.app'
];

function isAllowedOrigin(origin: string, fromEnv: string[]): boolean {
  if (!origin) return false;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin)) return true;
  if (PROD_ORIGINS.includes(cleanOrigin)) return true;
  if (fromEnv.length === 0) return true;
  return fromEnv.includes(cleanOrigin);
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

type AuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
};

// Find an auth user without being limited to the first 1000 users.
async function findAuthUser(
  // deno-lint-ignore no-explicit-any
  adminClient: any,
  userId: string,
  email: string
): Promise<AuthUser | null> {
  if (userId) {
    const { data, error } = await adminClient.auth.admin.getUserById(userId);
    if (!error && data?.user) return data.user as AuthUser;
  }
  if (!email) return null;

  // Fast path: profiles table (trigger-created for every auth user)
  const { data: prof } = await adminClient
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (prof?.id) {
    const { data, error } = await adminClient.auth.admin.getUserById(prof.id);
    if (!error && data?.user && (data.user.email ?? '').toLowerCase() === email) {
      return data.user as AuthUser;
    }
  }

  // Fallback: paginate through every page of auth users.
  const perPage = 1000;
  for (let page = 1; page <= 1000; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = (data?.users ?? []) as AuthUser[];
    const hit = users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (hit) return hit;
    if (users.length < perPage) break;
  }
  return null;
}

// deno-lint-ignore no-explicit-any
async function listAllAuthUsers(adminClient: any): Promise<AuthUser[]> {
  const all: AuthUser[] = [];
  const perPage = 1000;
  for (let page = 1; page <= 1000; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = (data?.users ?? []) as AuthUser[];
    all.push(...users);
    if (users.length < perPage) break;
  }
  return all;
}

// Decide whether `callerId` may reset/delete the auth user `target`.
// Never allows touching owner/admin/approved accounts or the caller itself.
async function checkCanManageStaff(
  // deno-lint-ignore no-explicit-any
  adminClient: any,
  target: AuthUser,
  callerId: string,
  allowAdminOverride: boolean
): Promise<{ ok: boolean; error?: string }> {
  const targetEmail = (target.email ?? '').toLowerCase();
  if (target.id === callerId) {
    return { ok: false, error: 'Không thể thao tác trên chính tài khoản của bạn.' };
  }
  if (targetEmail === ADMIN_EMAIL) {
    return { ok: false, error: 'Không thể thao tác trên tài khoản Admin.' };
  }

  const { data: prof } = await adminClient
    .from('profiles')
    .select('role, is_approved')
    .eq('id', target.id)
    .maybeSingle();
  const profRole = String(prof?.role ?? '').trim().toLowerCase();
  if (profRole === 'admin' || prof?.is_approved === true) {
    return { ok: false, error: 'Tài khoản này là Chủ tiệm/Admin, không thể thao tác.' };
  }

  if (allowAdminOverride) return { ok: true };

  // Ownership must come from the server-controlled staff_access table when it exists.
  const rows: Array<Record<string, unknown>> = [];
  const byEmail = await adminClient
    .from('staff_access')
    .select('salon_owner_id')
    .eq('email', targetEmail);
  if (byEmail.data) rows.push(...byEmail.data);
  const byStaffEmail = await adminClient
    .from('staff_access')
    .select('salon_owner_id')
    .eq('staff_email', targetEmail);
  if (byStaffEmail.data) rows.push(...byStaffEmail.data);

  if (rows.length > 0) {
    const allMine = rows.every((r) => String(r.salon_owner_id ?? '') === callerId);
    return allMine
      ? { ok: true }
      : { ok: false, error: 'Tài khoản này thuộc chủ tiệm khác.' };
  }

  // Orphan staff account (staff_access row already removed): only the recorded owner may touch it.
  const appMeta = (target.app_metadata ?? {}) as Record<string, unknown>;
  const userMeta = (target.user_metadata ?? {}) as Record<string, unknown>;
  const recordedOwner = String(appMeta.salon_owner_id ?? userMeta.salon_owner_id ?? '').trim();
  const recordedRole = String(appMeta.role ?? userMeta.role ?? '').trim().toLowerCase();
  if (recordedRole === 'staff' && recordedOwner === callerId) return { ok: true };

  return { ok: false, error: 'Email này đã được dùng cho một tài khoản không thuộc tiệm của bạn.' };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCors(req);
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return reply(500, { error: 'Missing Supabase server env vars' });
    }

    // Verify caller JWT (must be an approved salon owner)
    const authHeader = req.headers.get('Authorization') ?? '';
    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData?.user) {
      return reply(401, { error: 'Unauthorized' });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const body = await req.json();
    const action = String(body?.action ?? 'provision').trim().toLowerCase();
    const loginCode = String(body?.loginCode ?? '').replace(/\s+/g, '').toUpperCase();
    const rawEmail = String(body?.email ?? '').trim().toLowerCase();
    const email = rawEmail || (/^[A-Z]{10}$/.test(loginCode) ? `${loginCode}@staff.local` : '');
    const targetUserId = String(body?.userId ?? '').trim();
    const rawPassword = String(body?.password ?? '').trim();
    const employeeId = String(body?.employeeId ?? '').trim();
    const employeeName = String(body?.employeeName ?? '').trim();
    const salonId = String(body?.salonId ?? 'default').trim() || 'default';
    const salonOwnerId = userData.user.id;

    if (!VALID_ACTIONS.includes(action)) {
      return reply(400, { error: 'Hành động không hợp lệ' });
    }
    if (action !== 'delete_user' && action !== 'cleanup_orphaned_staff' && (!email || !email.includes('@'))) {
      return reply(400, { error: 'Email hoặc mã đăng nhập 10 chữ cái (A-Z) nhân viên không hợp lệ' });
    }
    if (action === 'provision') {
      const has10Code = /^[A-Z]{10}$/.test(loginCode) || /^\d{10}$/.test(loginCode);
      const has6Pass = /^\d{6}$/.test(rawPassword);
      if (!has10Code && !has6Pass) {
        return reply(400, { error: 'Nhập 10 chữ cái (A-Z, không có số)' });
      }
    }
    const password = rawPassword || `${crypto.randomUUID()}!Aa1`;

    // Verify caller is approved owner, active trial owner, or admin (and not locked)
    let ownerProfile: Record<string, unknown> | null = null;
    const { data: profFull, error: profFullErr } = await adminClient
      .from('profiles')
      .select('is_approved, role, is_locked, trial_started_at, trial_ends_at, created_at')
      .eq('id', salonOwnerId)
      .maybeSingle();

    if (profFullErr) {
      const { data: profBasic } = await adminClient
        .from('profiles')
        .select('is_approved, role, is_locked, created_at')
        .eq('id', salonOwnerId)
        .maybeSingle();
      ownerProfile = (profBasic as Record<string, unknown> | null) ?? null;
    } else {
      ownerProfile = (profFull as Record<string, unknown> | null) ?? null;
    }

    const ownerRole = String(ownerProfile?.role ?? '').trim().toLowerCase();
    const isCallerAdmin =
      (ownerProfile?.is_locked !== true) &&
      (ownerRole === 'admin' ||
        ownerRole === 'super_admin' ||
        (userData.user.email ?? '').toLowerCase() === ADMIN_EMAIL);

    if (ownerProfile?.is_locked === true) {
      return reply(403, { error: 'Tài khoản Chủ tiệm đang bị khóa.', reason: 'owner_locked' });
    }

    let trialEndsMs = parseUtcMs(ownerProfile?.trial_ends_at);
    if (!Number.isFinite(trialEndsMs)) {
      const startMs = parseUtcMs(
        ownerProfile?.trial_started_at ?? ownerProfile?.created_at ?? userData.user.created_at
      );
      if (Number.isFinite(startMs)) {
        trialEndsMs = startMs + TRIAL_DURATION_MS;
      }
    }

    const isCallerTrialActive = Boolean(
      ownerProfile?.is_locked !== true &&
      Number.isFinite(trialEndsMs) &&
      Date.now() < trialEndsMs
    );

    if (isCallerTrialActive && ownerProfile && !ownerProfile.trial_ends_at) {
      const startMs = parseUtcMs(
        ownerProfile.trial_started_at ?? ownerProfile.created_at ?? userData.user.created_at
      );
      const startIso = new Date(Number.isFinite(startMs) ? startMs : Date.now()).toISOString();
      const endIso = new Date(trialEndsMs).toISOString();
      try {
        await adminClient
          .from('profiles')
          .update({ trial_started_at: startIso, trial_ends_at: endIso })
          .eq('id', salonOwnerId);
      } catch (_e) { /* ignore if trial columns do not exist */ }
    }

    if (ownerProfile?.is_approved !== true && !isCallerTrialActive && !isCallerAdmin) {
      if (Number.isFinite(trialEndsMs) && Date.now() >= trialEndsMs) {
        return reply(403, {
          error: 'Thời gian dùng thử đã kết thúc. Vui lòng liên hệ quản trị viên để kích hoạt tài khoản.',
          reason: 'trial_expired'
        });
      }
      return reply(403, {
        error: 'Tài khoản Chủ tiệm chưa được kích hoạt hoặc đang bị khóa.',
        reason: 'owner_not_approved'
      });
    }

    if (action === 'cleanup_orphaned_staff') {
      if (!isCallerAdmin) return reply(403, { error: 'Forbidden' });
      const allUsers = await listAllAuthUsers(adminClient);
      const { data: activeStaffRows } = await adminClient
        .from('staff_access')
        .select('email, staff_email');
      const activeStaffEmails = new Set<string>();
      (activeStaffRows ?? []).forEach((r: Record<string, unknown>) => {
        const e1 = String(r?.email ?? '').trim().toLowerCase();
        const e2 = String(r?.staff_email ?? '').trim().toLowerCase();
        if (e1) activeStaffEmails.add(e1);
        if (e2) activeStaffEmails.add(e2);
      });

      let cleaned = 0;
      for (const u of allUsers) {
        const metaRole = String(
          ((u.app_metadata as Record<string, unknown>)?.role ??
            (u.user_metadata as Record<string, unknown>)?.role) ?? ''
        ).trim().toLowerCase();
        const uEmail = (u.email ?? '').trim().toLowerCase();
        if (!uEmail || uEmail === ADMIN_EMAIL) continue;
        if (activeStaffEmails.has(uEmail)) {
          const { data: activeProf } = await adminClient
            .from('profiles')
            .select('id, role, is_approved')
            .eq('id', u.id)
            .maybeSingle();
          const activeRole = String(activeProf?.role ?? '').trim().toLowerCase();
          if (activeProf?.id && activeRole !== 'admin' && activeProf?.is_approved !== true && activeRole !== 'staff') {
            await adminClient
              .from('profiles')
              .update({ role: 'staff', is_approved: false })
              .eq('id', u.id);
          }
          continue;
        }
        if (metaRole !== 'staff') continue;
        const { data: prof } = await adminClient
          .from('profiles')
          .select('id, role, is_approved')
          .eq('id', u.id)
          .maybeSingle();
        const profRole = String(prof?.role ?? '').trim().toLowerCase();
        if (profRole === 'admin' || prof?.is_approved === true) continue;
        if (prof?.id) {
          await adminClient.from('profiles').delete().eq('id', u.id);
        }
        await adminClient.auth.admin.deleteUser(u.id);
        cleaned++;
      }
      return reply(200, { ok: true, cleaned });
    }

    const existingUser = await findAuthUser(adminClient, targetUserId, email);

    if (action === 'delete_user') {
      if (!isCallerAdmin) {
        return reply(403, { error: 'Chỉ Super Admin mới có quyền xóa tài khoản.' });
      }
      if (existingUser) {
        if ((existingUser.email ?? '').toLowerCase() === ADMIN_EMAIL || existingUser.id === salonOwnerId) {
          return reply(400, { error: 'Không thể xóa tài khoản Super Admin gốc hoặc chính bạn.' });
        }
        await adminClient.from('staff_access').delete().eq('salon_owner_id', existingUser.id);
        await adminClient.from('daily_records').delete().eq('user_id', existingUser.id);
        await adminClient.from('user_settings').delete().eq('user_id', existingUser.id);
        await adminClient.from('profiles').delete().eq('id', existingUser.id);
        const { error: delErr } = await adminClient.auth.admin.deleteUser(existingUser.id);
        if (delErr) throw delErr;
      } else if (targetUserId && targetUserId !== salonOwnerId) {
        await adminClient.from('staff_access').delete().eq('salon_owner_id', targetUserId);
        await adminClient.from('daily_records').delete().eq('user_id', targetUserId);
        await adminClient.from('user_settings').delete().eq('user_id', targetUserId);
        await adminClient.from('profiles').delete().eq('id', targetUserId);
      }
      return reply(200, { ok: true, deleted: true });
    }

    if (action === 'delete') {
      if (existingUser) {
        const check = await checkCanManageStaff(adminClient, existingUser, salonOwnerId, isCallerAdmin);
        if (!check.ok) {
          return reply(403, { error: check.error ?? 'Không có quyền xóa tài khoản này.' });
        }
        await adminClient.from('profiles').delete().eq('id', existingUser.id);
        const { error: delUserErr } = await adminClient.auth.admin.deleteUser(existingUser.id);
        if (delUserErr) throw delUserErr;
      }
      return reply(200, { ok: true, deleted: true, email });
    }

    // action === 'provision'
    const { data: ownerProfConflict } = await adminClient
      .from('profiles')
      .select('id, role, is_approved')
      .ilike('email', email)
      .limit(5);
    if (Array.isArray(ownerProfConflict) && ownerProfConflict.some((p: Record<string, unknown>) => {
      const r = String(p?.role ?? '').trim().toLowerCase();
      return p?.is_approved === true || r === 'admin' || r === 'super_admin' || String(p?.id ?? '') === salonOwnerId;
    })) {
      return reply(409, { error: 'Email này đã được sử dụng cho tài khoản khác.' });
    }

    const { data: staffDupRows } = await adminClient
      .from('staff_access')
      .select('id, salon_owner_id, salon_id, employee_id, staff_id, email, staff_email')
      .or(`email.ilike.${email},staff_email.ilike.${email}`);
    if (Array.isArray(staffDupRows) && staffDupRows.some((r: Record<string, unknown>) => {
      const rOwner = String(r?.salon_owner_id ?? '').trim();
      const rSalon = String(r?.salon_id ?? 'default').trim() || 'default';
      const rEmp = String(r?.employee_id ?? r?.staff_id ?? '').trim();
      return !(rOwner === salonOwnerId && rSalon === salonId && rEmp === employeeId);
    })) {
      return reply(409, { error: 'Email này đã được sử dụng cho tài khoản khác.' });
    }

    if (/^[A-Z]{10}$/.test(loginCode)) {
      const { data: codeDupRows } = await adminClient
        .from('staff_access')
        .select('id, salon_owner_id, salon_id, employee_id, staff_id')
        .eq('login_code', loginCode)
        .eq('is_active', true)
        .is('deleted_at', null);
      if (Array.isArray(codeDupRows) && codeDupRows.some((r: Record<string, unknown>) => {
        const rOwner = String(r?.salon_owner_id ?? '').trim();
        const rSalon = String(r?.salon_id ?? 'default').trim() || 'default';
        const rEmp = String(r?.employee_id ?? r?.staff_id ?? '').trim();
        return !(rOwner === salonOwnerId && rSalon === salonId && rEmp === employeeId);
      })) {
        return reply(409, { error: 'Mã đăng nhập 10 chữ cái này đã được cấp cho nhân viên khác.' });
      }
    }

    // If rotating 10-digit code for an existing employee whose auth user used an older @staff.local email,
    // locate their current auth user via staff_access so we update their email in-place instead of creating duplicates.
    let targetAuthUser = existingUser;
    if (!targetAuthUser && employeeId) {
      const { data: curSa } = await adminClient
        .from('staff_access')
        .select('email, staff_email')
        .eq('salon_owner_id', salonOwnerId)
        .eq('salon_id', salonId)
        .eq('employee_id', employeeId)
        .maybeSingle();
      const prevEmail = String(curSa?.email ?? curSa?.staff_email ?? '').trim().toLowerCase();
      if (prevEmail && prevEmail !== email) {
        targetAuthUser = await findAuthUser(adminClient, '', prevEmail);
      }
    }

    const staffMeta: Record<string, unknown> = {
      role: 'staff',
      employee_id: employeeId,
      employee_name: employeeName,
      salon_owner_id: salonOwnerId,
      salon_id: salonId
    };
    if (/^[A-Z]{10}$/.test(loginCode)) {
      staffMeta.login_code = loginCode;
    }
    let staffUserId = '';
    if (targetAuthUser) {
      const check = await checkCanManageStaff(adminClient, targetAuthUser, salonOwnerId, false);
      if (!check.ok) {
        return reply(403, { error: check.error ?? 'Không có quyền cấp mã cho tài khoản này.' });
      }
      const updatePayload: Record<string, unknown> = {
        email_confirm: true,
        user_metadata: staffMeta,
        app_metadata: staffMeta
      };
      if (rawPassword) {
        updatePayload.password = rawPassword;
      }
      const curAuthEmail = (targetAuthUser.email ?? '').trim().toLowerCase();
      if (email && curAuthEmail.endsWith('@staff.local') && curAuthEmail !== email) {
        updatePayload.email = email;
      }
      const { data: updated, error: updErr } = await adminClient.auth.admin.updateUserById(
        targetAuthUser.id,
        updatePayload
      );
      if (updErr) throw updErr;
      staffUserId = updated.user.id;
    } else {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: staffMeta,
        app_metadata: staffMeta
      });
      if (createErr) throw createErr;
      staffUserId = created.user.id;
    }

    // Ensure any trigger-created (or missing) profiles row is marked as role='staff' (never role='user' / pending owner)
    if (staffUserId) {
      const { data: staffProf } = await adminClient
        .from('profiles')
        .select('id, role, is_approved')
        .eq('id', staffUserId)
        .maybeSingle();
      const staffProfRole = String(staffProf?.role ?? '').trim().toLowerCase();
      if (staffProf?.id) {
        if (staffProfRole !== 'admin' && staffProf?.is_approved !== true) {
          await adminClient
            .from('profiles')
            .update({ role: 'staff', is_approved: false, is_locked: false })
            .eq('id', staffUserId);
        }
      } else {
        await adminClient
          .from('profiles')
          .upsert(
            { id: staffUserId, email, role: 'staff', is_approved: false, is_locked: false },
            { onConflict: 'id' }
          );
      }
    }

    return reply(200, { ok: true, userId: staffUserId, email, employeeId, loginCode: loginCode || undefined });
  } catch (err) {
    return reply(500, { error: err instanceof Error ? err.message : String(err) });
  }
});
