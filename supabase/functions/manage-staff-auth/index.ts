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
    const action = String(body?.action ?? 'provision').trim().toLowerCase();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const targetUserId = String(body?.userId ?? '').trim();
    const password = String(body?.password ?? '').trim();
    const employeeId = String(body?.employeeId ?? '').trim();
    const employeeName = String(body?.employeeName ?? '').trim();
    const salonId = String(body?.salonId ?? 'default').trim() || 'default';
    const salonOwnerId = userData.user.id;

    if (action !== 'delete_user' && action !== 'cleanup_orphaned_staff' && (!email || !email.includes('@'))) {
      return new Response(JSON.stringify({ error: 'Email nhân viên không hợp lệ' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    if (action === 'provision' && !/^\d{6}$/.test(password)) {
      return new Response(JSON.stringify({ error: 'Mã kích hoạt phải gồm đúng 6 chữ số' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Verify caller is approved owner or admin
    const { data: ownerProfile } = await adminClient
      .from('profiles')
      .select('is_approved, role')
      .eq('id', salonOwnerId)
      .maybeSingle();

    const isCallerAdmin =
      String(ownerProfile?.role ?? '').trim().toLowerCase() === 'admin' ||
      (userData.user.email ?? '').toLowerCase() === 'viengthieugia@gmail.com';
    if (!ownerProfile || (ownerProfile.is_approved !== true && !isCallerAdmin)) {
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

    const allUsers = listData?.users ?? [];
    const existingUser = allUsers.find(
      (u) => (targetUserId && u.id === targetUserId) || (email && (u.email ?? '').toLowerCase() === email)
    );

    if (action === 'cleanup_orphaned_staff') {
      if (!isCallerAdmin) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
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
        const metaRole = String((u.user_metadata as Record<string, unknown>)?.role ?? '').trim().toLowerCase();
        const uEmail = (u.email ?? '').trim().toLowerCase();
        if (metaRole !== 'staff' || !uEmail || activeStaffEmails.has(uEmail)) continue;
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
      return new Response(
        JSON.stringify({ ok: true, cleaned }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'delete_user') {
      if (!isCallerAdmin) {
        return new Response(JSON.stringify({ error: 'Chỉ Admin mới có quyền xóa tài khoản.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      if (existingUser) {
        if ((existingUser.email ?? '').toLowerCase() === 'viengthieugia@gmail.com') {
          return new Response(JSON.stringify({ error: 'Không thể xóa tài khoản Admin chính.' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        await adminClient.from('profiles').delete().eq('id', existingUser.id);
        const { error: delErr } = await adminClient.auth.admin.deleteUser(existingUser.id);
        if (delErr) throw delErr;
      } else if (targetUserId) {
        await adminClient.from('profiles').delete().eq('id', targetUserId);
      }
      return new Response(
        JSON.stringify({ ok: true, deleted: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'delete') {
      if (existingUser) {
        const meta = (existingUser.user_metadata ?? {}) as Record<string, unknown>;
        const metaRole = String(meta.role ?? '').trim().toLowerCase();
        const metaOwnerId = String(meta.salon_owner_id ?? '').trim();
        const { data: targetProfile } = await adminClient
          .from('profiles')
          .select('id, role, is_approved')
          .eq('id', existingUser.id)
          .maybeSingle();
        const targetProfRole = String(targetProfile?.role ?? '').trim().toLowerCase();
        const isStaffAccount =
          metaRole === 'staff' ||
          targetProfRole === 'staff' ||
          (Boolean(metaOwnerId) && metaOwnerId === salonOwnerId) ||
          (isCallerAdmin && targetProfRole !== 'admin' && targetProfile?.is_approved !== true);

        if (isStaffAccount && targetProfRole !== 'admin') {
          await adminClient.from('profiles').delete().eq('id', existingUser.id);
          const { error: delUserErr } = await adminClient.auth.admin.deleteUser(existingUser.id);
          if (delUserErr) throw delUserErr;
        }
      }
      return new Response(
        JSON.stringify({ ok: true, deleted: true, email }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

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

    // Ensure any trigger-created profiles row is marked as role='staff' (never owner/pending)
    if (staffUserId) {
      await adminClient
        .from('profiles')
        .update({ role: 'staff', is_approved: false })
        .eq('id', staffUserId)
        .neq('role', 'admin');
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
