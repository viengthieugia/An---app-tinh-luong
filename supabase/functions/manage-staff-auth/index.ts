// Supabase Edge Function: manage-staff-auth
// Deploy via Supabase Dashboard -> Edge Functions -> Create a new function: manage-staff-auth
// Uses SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY automatically injected in Supabase Edge Functions runtime.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase server env vars' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Verify caller JWT (must be an approved salon owner)
    const authHeader = req.headers.get('Authorization') ?? '';
    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const body = await req.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '').trim();
    const employeeId = String(body?.employeeId ?? '').trim();
    const employeeName = String(body?.employeeName ?? '').trim();
    const salonId = String(body?.salonId ?? 'default').trim() || 'default';
    const salonOwnerId = userData.user.id;

    if (!email || !email.includes('@')) {
      return new Response(JSON.stringify({ error: 'Email nhân viên không hợp lệ' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    if (!/^\d{6}$/.test(password)) {
      return new Response(JSON.stringify({ error: 'Mã kích hoạt phải gồm đúng 6 chữ số' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Verify caller is approved owner
    const { data: ownerProfile } = await adminClient
      .from('profiles')
      .select('is_approved')
      .eq('id', salonOwnerId)
      .maybeSingle();

    if (!ownerProfile || ownerProfile.is_approved !== true) {
      return new Response(JSON.stringify({ error: 'Tài khoản Chủ tiệm chưa được kích hoạt' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Find existing auth user by email
    const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
      page: 1,
      perPage: 1000
    });
    if (listErr) throw listErr;

    const existingUser = (listData?.users ?? []).find(
      (u) => (u.email ?? '').toLowerCase() === email
    );

    let staffUserId = '';
    if (existingUser) {
      const { data: updated, error: updErr } = await adminClient.auth.admin.updateUserById(
        existingUser.id,
        {
          password,
          email_confirm: true,
          user_metadata: {
            role: 'staff',
            employee_id: employeeId,
            employee_name: employeeName,
            salon_owner_id: salonOwnerId,
            salon_id: salonId
          }
        }
      );
      if (updErr) throw updErr;
      staffUserId = updated.user.id;
    } else {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          role: 'staff',
          employee_id: employeeId,
          employee_name: employeeName,
          salon_owner_id: salonOwnerId,
          salon_id: salonId
        }
      });
      if (createErr) throw createErr;
      staffUserId = created.user.id;
    }

    return new Response(
      JSON.stringify({ ok: true, userId: staffUserId, email, employeeId }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
