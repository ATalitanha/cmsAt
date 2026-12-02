import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import type {
  AdminWidget,
  CategoryRecord,
  LangCode,
  MenuItemRecord,
  SiteOptions,
  ThemeRecord,
  UserRecord,
  WidgetRecord,
} from '../../server/types.ts';
import {translations} from '../i18n/translations.ts';

export interface SiteBootstrap {
  options: SiteOptions;
  activeTheme: ThemeRecord | null;
  themeCss: string;
  pages: Array<{id: number; slug: string; title_fa: string; title_en: string}>;
  categories: CategoryRecord[];
  menus: MenuItemRecord[];
  widgets: WidgetRecord[];
  activePlugins: Array<{slug: string; name_fa: string; name_en: string; version: string}>;
  headInjections: Array<{pluginSlug: string; html: string}>;
  footerInjections: Array<{pluginSlug: string; html: string}>;
  shortcodes: Array<{tag: string; pluginSlug: string; description?: string}>;
  pluginWidgets?: AdminWidget[];
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface CmsContextValue {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  t: (typeof translations)['fa'] | (typeof translations)['en'];
  site: SiteBootstrap | null;
  refreshSite: () => Promise<void>;
  token: string | null;
  user: UserRecord | null;
  claimed: boolean;
  envPasscodeActive: boolean;
  authChecked: boolean;
  setAuthSession: (token: string, user: UserRecord) => void;
  logout: () => void;
  refreshAuthStatus: () => Promise<void>;
  apiFetch: <T>(url: string, init?: RequestInit) => Promise<T>;
  toast: ToastMessage | null;
  showToast: (text: string, type?: 'success' | 'error') => void;
}

const CmsContext = createContext<CmsContextValue | null>(null);

export function CmsProvider({children}: {children: React.ReactNode}) {
  const [lang, setLangState] = useState<LangCode>('fa');
  const [site, setSite] = useState<SiteBootstrap | null>(null);
  // Bearer token held strictly in React state memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserRecord | null>(null);
  const [claimed, setClaimed] = useState<boolean>(true);
  const [envPasscodeActive, setEnvPasscodeActive] = useState<boolean>(false);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const setLang = useCallback((nextLang: LangCode) => {
    setLangState(nextLang);
    document.documentElement.lang = nextLang;
    document.documentElement.dir = nextLang === 'fa' ? 'rtl' : 'ltr';
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  }, [lang]);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({id, type, text});
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3800);
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers ?? {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...init,
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as {error?: string})?.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const refreshSite = useCallback(async () => {
    const res = await fetch('/api/site');
    if (res.ok) {
      const data = (await res.json()) as SiteBootstrap;
      setSite(data);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/auth/status', {headers});
      if (res.ok) {
        const data = (await res.json()) as {
          claimed: boolean;
          envPasscodeActive: boolean;
          user: UserRecord | null;
        };
        setClaimed(data.claimed);
        setEnvPasscodeActive(data.envPasscodeActive);
        if (data.user) {
          setUser(data.user);
        }
      }
    } finally {
      setAuthChecked(true);
    }
  }, [token]);

  useEffect(() => {
    void refreshSite();
    void refreshAuthStatus();
  }, [refreshSite, refreshAuthStatus]);

  useEffect(() => {
    if (site?.options?.default_lang) {
      setLang(site.options.default_lang);
    }
    // Only sync default_lang on initial site load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site?.options?.default_lang]);

  const setAuthSession = useCallback((nextToken: string, nextUser: UserRecord) => {
    setToken(nextToken);
    setUser(nextUser);
    setClaimed(true);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return (
    <CmsContext.Provider
      value={{
        lang,
        setLang,
        t: translations[lang],
        site,
        refreshSite,
        token,
        user,
        claimed,
        envPasscodeActive,
        authChecked,
        setAuthSession,
        logout,
        refreshAuthStatus,
        apiFetch,
        toast,
        showToast,
      }}
    >
      {children}
    </CmsContext.Provider>
  );
}

export function useCms(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (!ctx) throw new Error('useCms must be used within CmsProvider');
  return ctx;
}
