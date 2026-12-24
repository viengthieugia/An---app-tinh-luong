// Supabase Edge Function: staff-code-login
// Authenticates a staff member using only their active 10-letter (A-Z) login_code (with legacy 10-digit compatibility).
// Maps login_code -> staff_access -> internal Supabase Auth user (without exposing/requiring password).
// Deploy with "Verify JWT" OFF (staff is not signed in yet).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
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
};

// deno-lint-ignore no-explicit-any
async function findAuthUserByEmail(adminClient: any, email: string): Promise<AuthUser | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;
  const { data: prof } = await adminClient
    .from('profiles')
    .select('id')
    .ilike('email', target)
    .maybeSingle();
  if (prof?.id) {
    const { data, error } = await adminClient.auth.admin.getUserById(prof.id);
    if (!error && data?.user && (data.user.email ?? '').toLowerCase() === target) {
      return data.user as AuthUser;
    }
  }
  const perPage = 1000;
  for (let page = 1; page <= 1000; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = (data?.users ?? []) as AuthUser[];
    const hit = users.find((u) => (u.email ?? '').toLowerCase() === target);
    if (hit) return hit;
    if (users.length < perPage) break;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCors(req);
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return reply(500, {
        error: 'Missing Supabase server env vars',
        reason: 'missing_server_env'
      });
    }

    const body = await req.json().catch(() => ({}));
    const loginCode = String(body?.loginCode ?? '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{10}$/.test(loginCode) && !/^\d{10}$/.test(loginCode)) {
      return reply(400, {
        error: 'Mã đăng nhập phải gồm đúng 10 chữ cái (A-Z).',
        reason: 'invalid_code_format'
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: matchedRows, error: accessErr } = await adminClient
      .from('staff_access')
      .select('*')
      .ilike('login_code', loginCode)
      .order('updated_at', { ascending: false })
      .limit(10);

    if (accessErr) throw accessErr;

    const rows = Array.isArray(matchedRows) ? matchedRows : [];
    if (rows.length === 0) {
      console.warn('[staff-code-login] code_not_found', {
        codeLength: loginCode.length,
        codePrefix: loginCode.slice(0, 2) + '***'
      });
      return reply(401, {
        error: 'Mã đăng nhập không đúng hoặc chưa được cấp trên hệ thống.',
        reason: 'code_not_found'
      });
    }

    const accessRow = rows.find((r) => r && r.is_active !== false && !r.deleted_at) ?? null;
    if (!accessRow) {
      const latest = rows[0];
      const isDeleted = Boolean(latest?.deleted_at);
      const reason = isDeleted ? 'code_deleted' : 'code_disabled';
      console.warn('[staff-code-login] inactive_code', {
        reason,
        isActive: latest?.is_active ?? null,
        hasDeletedAt: isDeleted
      });
      return reply(401, {
        error: isDeleted
          ? 'Mã đăng nhập đã bị xóa hoặc đã được cấp mã mới.'
          : 'Mã đăng nhập đã bị vô hiệu hóa.',
        reason
      });
    }

    const ownerId = String(accessRow.salon_owner_id ?? accessRow.owner_id ?? '').trim();
    const empId = String(accessRow.employee_id ?? accessRow.staff_id ?? '').trim();
    const salonId = String(accessRow.salon_id ?? 'default').trim() || 'default';
    const empName = String(accessRow.employee_name ?? accessRow.staff_name ?? '').trim();

    if (!ownerId || !empId) {
      return reply(403, { error: 'Tài khoản chưa được gán nhân viên hoặc Chủ salon.' });
    }

    let authEmail = String(accessRow.email ?? accessRow.staff_email ?? '').trim().toLowerCase();
    if (!authEmail || !authEmail.includes('@')) {
      authEmail = `${loginCode.toLowerCase()}@staff.local`;
      await adminClient
        .from('staff_access')
        .update({ email: authEmail, updated_at: new Date().toISOString() })
        .eq('id', accessRow.id);
    }

    let authUser: AuthUser | null = null;
    if (accessRow.user_id) {
      const { data: byUid } = await adminClient.auth.admin.getUserById(String(accessRow.user_id));
      if (byUid?.user) {
        authUser = byUid.user as AuthUser;
        if (authUser.email) authEmail = authUser.email.toLowerCase();
      }
    }
    if (!authUser) {
      authUser = await findAuthUserByEmail(adminClient, authEmail);
    }

    const staffMeta = {
      role: 'staff',
      employee_id: empId,
      employee_name: empName,
      salon_owner_id: ownerId,
      salon_id: salonId,
      login_code: loginCode
    };

    if (!authUser) {
      const internalPassword = `${crypto.randomUUID()}!Aa1`;
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: authEmail,
        password: internalPassword,
        email_confirm: true,
        user_metadata: staffMeta,
        app_metadata: staffMeta
      });
      if (createErr) throw createErr;
      authUser = created.user as AuthUser;
    }

    if (authUser?.id) {
      const { data: staffProf } = await adminClient
        .from('profiles')
        .select('id, role, is_approved')
        .eq('id', authUser.id)
        .maybeSingle();
      const profRole = String(staffProf?.role ?? '').trim().toLowerCase();
      if (staffProf?.id) {
        if (profRole !== 'admin' && staffProf?.is_approved !== true) {
          await adminClient
            .from('profiles')
            .update({ role: 'staff', is_approved: false, is_locked: false })
            .eq('id', authUser.id);
        }
      } else {
        await adminClient
          .from('profiles')
          .upsert(
            { id: authUser.id, email: authEmail, role: 'staff', is_approved: false, is_locked: false },
            { onConflict: 'id' }
          );
      }
    }

    // Generate a magiclink token and exchange it server-side for a real session
    // without touching any legacy user's 6-digit password.
    const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email: authEmail
    });
    if (linkErr) throw linkErr;

    const hashedToken = linkData?.properties?.hashed_token ?? '';
    if (!hashedToken) {
      return reply(500, { error: 'Không thể tạo phiên đăng nhập cho nhân viên.' });
    }

    const anonClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: verifyData, error: verifyErr } = await anonClient.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink'
    });
    if (verifyErr || !verifyData?.session) {
      console.warn('[staff-code-login] otp_verify_failed', {
        message: verifyErr?.message || 'no_session'
      });
      return reply(401, {
        error: verifyErr?.message || 'Không thể xác thực phiên đăng nhập.',
        reason: 'otp_verify_failed'
      });
    }

    return reply(200, {
      ok: true,
      session: verifyData.session,
      email: authEmail
    });
  } catch (err) {
    return reply(500, { error: err instanceof Error ? err.message : String(err) });
  }
});
