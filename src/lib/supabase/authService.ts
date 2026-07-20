import { getSupabase, isCloudConfigured } from './client';
import type { RoleId, User } from '../../types';

// ─── AUTH SERVICE (Phase 1) ────────────────────────────────────────────────────
// Thin wrapper around Supabase Auth. Every function is a no-op / throws a
// clear error in demo mode so callers can branch on isCloudConfigured() once
// at the UI layer instead of scattering checks everywhere.

export interface AuthProfile {
  authUserId: string;
  name: string;
  email: string;
  roleId: RoleId;
}

function requireClient() {
  const client = getSupabase();
  if (!client) throw new Error('Cloud mode is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return client;
}

export async function signUpWithEmail(email: string, password: string, name: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  if (error) throw error;
  return data;
}

export async function signInWithEmail(email: string, password: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle(redirectTo?: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo ?? window.location.origin },
  });
  if (error) throw error;
  return data;
}

export async function signInWithMagicLink(email: string, redirectTo?: string) {
  const client = requireClient();
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo ?? window.location.origin },
  });
  if (error) throw error;
}

export async function signOutCloud() {
  const client = getSupabase();
  if (!client) return;
  await client.auth.signOut();
}

/** Fetches the current session's profile row (public.profiles), if any. */
export async function fetchCurrentProfile(): Promise<User | null> {
  if (!isCloudConfigured()) return null;
  const client = requireClient();
  const { data: sessionData } = await client.auth.getSession();
  const authUser = sessionData.session?.user;
  if (!authUser) return null;

  const { data: profile, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .single();
  if (error || !profile) return null;

  return {
    id: profile.id,
    authUserId: profile.id,
    name: profile.full_name ?? authUser.email ?? 'User',
    email: profile.email ?? authUser.email ?? '',
    roleId: (profile.role ?? 'viewer') as RoleId,
    avatar: (profile.full_name ?? 'U').split(' ').map((p: string) => p[0]).join('').slice(0, 2).toUpperCase(),
    isActive: profile.is_active ?? true,
    joinedAt: profile.created_at ?? new Date().toISOString(),
    jobTitle: profile.job_title ?? undefined,
    department: profile.department ?? undefined,
    phone: profile.phone ?? undefined,
  };
}

/** Subscribes to Supabase auth state changes (sign-in/out/token refresh). */
export function onAuthStateChange(callback: (user: User | null) => void) {
  const client = getSupabase();
  if (!client) return () => {};
  // IMPORTANT: do not call other client.auth.* methods (getSession, getUser,
  // etc. — which fetchCurrentProfile() does) synchronously from inside this
  // callback. Supabase's client serializes auth operations behind an
  // internal lock; the *original* call that triggered this event (e.g. the
  // getSession() in the App.tsx mount effect) is still holding that lock
  // while this callback runs, so calling back into it here deadlocks
  // forever — no error, no timeout, just a permanently pending promise
  // (this is what was freezing the app on every load). Supabase's own docs
  // call this out explicitly; the fix is to defer with setTimeout(..., 0)
  // so this runs after the triggering call has released the lock.
  let cancelled = false;
  const { data: sub } = client.auth.onAuthStateChange(() => {
    setTimeout(async () => {
      if (cancelled) return;
      const profile = await fetchCurrentProfile();
      if (!cancelled) callback(profile);
    }, 0);
  });
  return () => { cancelled = true; sub.subscription.unsubscribe(); };
}
