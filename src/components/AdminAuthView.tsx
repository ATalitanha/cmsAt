import React, {useState} from 'react';
import {ArrowLeft, ArrowRight, Lock} from 'lucide-react';
import type {UserRecord} from '../../server/types.ts';
import {useCms} from '../context/CmsContext.tsx';

interface AdminAuthViewProps {
  onBackToSite: () => void;
}

export function AdminAuthView({onBackToSite}: AdminAuthViewProps) {
  const {lang, setLang, t, claimed, envPasscodeActive, setAuthSession, showToast} = useCms();

  const [username, setUsername] = useState('admin');
  const [displayName, setDisplayName] = useState(lang === 'fa' ? 'مدیر قلم‌پرس' : 'QalamPress Admin');
  const [email, setEmail] = useState('admin@qalampress.local');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const BackArrow = lang === 'fa' ? ArrowRight : ArrowLeft;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const endpoint = claimed ? '/api/auth/login' : '/api/auth/claim';
      const payload = claimed
        ? {username: envPasscodeActive ? 'env-admin' : username, password}
        : {username, display_name: displayName, email, password};

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {token?: string; user?: UserRecord; error?: string};
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Authentication failed');
      }
      setAuthSession(data.token, data.user);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Authentication error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between p-6">
      <div className="max-w-md w-full mx-auto flex items-center justify-between pt-4">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <BackArrow className="w-3.5 h-3.5" />
          <span>{t.backToSite}</span>
        </button>

        <div className="flex items-center p-0.5 rounded-md border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setLang('fa')}
            className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
              lang === 'fa' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            فارسی
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
              lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{claimed ? t.loginTitle : t.claimTitle}</h1>
          </div>
        </div>

        {!claimed && <p className="text-xs text-slate-600 leading-relaxed mb-6">{t.claimSubtitle}</p>}
        {claimed && envPasscodeActive && (
          <p className="text-xs text-slate-600 leading-relaxed mb-6">{t.envPasscodeHint}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!envPasscodeActive && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.username}</label>
              <input
                type="text"
                required
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
              />
            </div>
          )}

          {!claimed && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.displayName}</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.email}</label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.password}</label>
            <input
              type="password"
              required
              dir="ltr"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {claimed ? t.signIn : t.createAdmin}
          </button>
        </form>
      </div>

      <div className="text-center text-xs text-slate-400 pb-2">{t.brand}</div>
    </div>
  );
}
