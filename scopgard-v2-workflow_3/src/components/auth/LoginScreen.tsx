import React, { useState } from 'react';
import { isCloudConfigured } from '../../lib/supabase/client';
import { signInWithEmail, signUpWithEmail, signInWithGoogle, signInWithMagicLink } from '../../lib/supabase/authService';

type CloudMode = 'password' | 'magic_link' | 'signup';

const CloudAuthPanel: React.FC = () => {
  const [mode, setMode] = useState<CloudMode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [status, setStatus] = useState<{ kind: 'error' | 'success'; msg: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setLoading(true); setStatus(null);
    try {
      await fn();
    } catch (err) {
      setStatus({ kind: 'error', msg: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    if (mode === 'password') {
      run(async () => { await signInWithEmail(email, password); });
    } else if (mode === 'signup') {
      run(async () => {
        await signUpWithEmail(email, password, name);
        setStatus({ kind: 'success', msg: 'Account created — check your inbox to confirm your email, then sign in.' });
      });
    } else {
      run(async () => {
        await signInWithMagicLink(email);
        setStatus({ kind: 'success', msg: 'Magic link sent — check your inbox.' });
      });
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100 bg-gray-50">
        <p className="text-sm font-semibold text-gray-700">Sign in to your organization</p>
        <p className="text-xs text-gray-400 mt-0.5">Cloud mode — Supabase Auth</p>
      </div>

      <div className="p-5 space-y-4">
        <button
          onClick={() => run(async () => { await signInWithGoogle(); })}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700 disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.85A11 11 0 0012 23z"/><path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 010-4.19V7.06H2.18a11 11 0 000 9.87z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 00-9.82 6.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"/></svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-2"><div className="h-px bg-gray-100 flex-1" /><span className="text-xs text-gray-300">or</span><div className="h-px bg-gray-100 flex-1" /></div>

        <div className="flex gap-1.5 text-xs">
          {(['password', 'magic_link', 'signup'] as CloudMode[]).map(m => (
            <button key={m} onClick={() => { setMode(m); setStatus(null); }}
              className={`px-2.5 py-1 rounded-full font-medium border ${mode === m ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200'}`}>
              {m === 'password' ? 'Password' : m === 'magic_link' ? 'Magic link' : 'Create account'}
            </button>
          ))}
        </div>

        {mode === 'signup' && (
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Full name"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
        )}
        <input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="you@company.com"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
        {mode !== 'magic_link' && (
          <input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Password"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500" />
        )}

        {status && (
          <p className={`text-xs ${status.kind === 'error' ? 'text-red-600' : 'text-teal-700'}`}>{status.msg}</p>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading || !email || (mode !== 'magic_link' && !password)}
          className="w-full py-3 rounded-xl bg-navy-700 hover:bg-navy-800 text-white font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
        >
          {loading ? 'Please wait…' : mode === 'password' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Magic Link'}
        </button>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC = () => {
  const cloud = isCloudConfigured();

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 flex items-center justify-center p-4">
      <div className="absolute inset-0 opacity-5 pointer-events-none" style={{
        backgroundImage: 'repeating-linear-gradient(45deg,#fff 0,#fff 1px,transparent 0,transparent 50%)',
        backgroundSize: '20px 20px'
      }} />

      <div className="relative w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-lg mb-4 overflow-hidden">
            <img src="/logo-icon.png" alt="Scopgard" className="w-full h-full object-contain p-1.5" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Scopgard</h1>
          <p className="text-navy-300 text-sm mt-1 font-medium">EPC <span className="text-teal-400">v1.0</span></p>
        </div>

        <CloudAuthPanel />

        {!cloud && (
          <p className="text-center text-amber-300 text-xs mt-4 bg-amber-900/30 rounded-lg py-2 px-3">
            Cloud sign-in isn't configured on this deployment yet — set
            VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
          </p>
        )}

        <p className="text-center text-navy-500 text-xs mt-6">
          Avescor Limited · Port Harcourt, Nigeria · avescor.com.ng
        </p>
      </div>
    </div>
  );
};
