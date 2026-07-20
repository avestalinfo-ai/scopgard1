import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// ─── SUPABASE CLIENT (Phase 1 — Cloud Core) ───────────────────────────────────
//
// Scopgard requires real Supabase auth (email/password, magic link, or
// Google) — there's no local/demo "click a team member" sign-in anymore.
//
//  DEMO / LOCAL MODE — VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY unset.
//     The login screen shows a "cloud sign-in isn't configured" notice and
//     sign-in is blocked. Project data still lives in IndexedDB/localStorage
//     once signed in some other way (e.g. a previously-cached session), but
//     there is no way to reach that state from a fresh, unconfigured deploy.
//
//  CLOUD MODE — both vars set (see .env.example). Real auth is enabled,
//     RBAC + multi-tenant org scoping is enforced server-side via RLS, and
//     project/HR data reads & writes to Postgres.
//
// isCloudConfigured() is the single flag the rest of the app checks before
// calling any Supabase API.

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

let _client: SupabaseClient | null = null;

/** Lazily-created singleton. Returns null in demo/local mode. */
export function getSupabase(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (!_client) {
    _client = createClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true, // needed for magic-link / OAuth redirect callback
      },
    });
  }
  return _client;
}
