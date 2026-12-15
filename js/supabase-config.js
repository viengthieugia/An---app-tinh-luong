(function (root) {
  'use strict';

  const App = (root.App = root.App || {});

  // Frontend public configuration only (never place service_role key here)
  const SUPABASE_URL = 'https://kisjqbedjjuoyxlltqsn.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_0xjrUNH0mxGH-2TLjMgCQg_TTsGrKci';

  let client = null;
  function getSupabaseClient() {
    if (client) return client;
    if (!root.supabase || typeof root.supabase.createClient !== 'function') {
      return null;
    }
    try {
      client = root.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    } catch (err) {
      console.error('Supabase createClient error:', err);
      return null;
    }
    return client;
  }

  App.supabaseConfig = {
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    getClient: getSupabaseClient
  };
})(typeof window !== 'undefined' ? window : globalThis);
