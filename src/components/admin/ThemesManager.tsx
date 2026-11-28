import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Check, Code2, Download, Plus, Sliders, Trash2, Upload, X} from 'lucide-react';
import type {ThemeConfig, ThemeRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

interface ThemesManagerProps {
  onOpenInStudio: (kind: 'theme', slug: string) => void;
}

export function ThemesManager({onOpenInStudio}: ThemesManagerProps) {
  const {lang, t, apiFetch, token, refreshSite, showToast} = useCms();
  const [themes, setThemes] = useState<ThemeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [customizing, setCustomizing] = useState<ThemeRecord | null>(null);
  const [draftConfig, setDraftConfig] = useState<ThemeConfig | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newNameFa, setNewNameFa] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newLayout, setNewLayout] = useState<'broadsheet' | 'minimal-grid' | 'journal'>('journal');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{themes: ThemeRecord[]}>('/api/admin/themes');
      setThemes(res.themes);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleActivate = async (slug: string) => {
    try {
      const res = await apiFetch<{themes: ThemeRecord[]}>(`/api/admin/themes/${encodeURIComponent(slug)}/activate`, {
        method: 'POST',
      });
      setThemes(res.themes);
      await refreshSite();
      showToast(t.activate, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Activation failed', 'error');
    }
  };

  const handleSaveConfig = async () => {
    if (!customizing || !draftConfig) return;
    try {
      const res = await apiFetch<{themes: ThemeRecord[]}>(
        `/api/admin/themes/${encodeURIComponent(customizing.slug)}/config`,
        {
          method: 'PUT',
          body: JSON.stringify(draftConfig),
        }
      );
      setThemes(res.themes);
      setCustomizing(null);
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{themes: ThemeRecord[]; slug: string}>('/api/admin/themes/create', {
        method: 'POST',
        body: JSON.stringify({
          slug: newSlug,
          name_fa: newNameFa,
          name_en: newNameEn,
          layoutVariant: newLayout,
        }),
      });
      setThemes(res.themes);
      setShowCreateModal(false);
      setNewSlug('');
      setNewNameFa('');
      setNewNameEn('');
      showToast(t.createTheme, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Create failed', 'error');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('package', file);
      const res = await apiFetch<{themes: ThemeRecord[]}>('/api/admin/themes/import', {
        method: 'POST',
        body: fd,
      });
      setThemes(res.themes);
      await refreshSite();
      showToast(t.importPackage, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = async (slug: string, format: 'zip' | 'json') => {
    try {
      const res = await fetch(`/api/admin/themes/${encodeURIComponent(slug)}/export?format=${format}`, {
        headers: token ? {Authorization: `Bearer ${token}`} : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-theme.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleDelete = async (slug: string) => {
    try {
      const res = await apiFetch<{themes: ThemeRecord[]}>(`/api/admin/themes/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      setThemes(res.themes);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-slate-900">
          {t.navThemes} ({themes.length})
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".zip,.json" onChange={handleImport} className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.importPackage}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.createTheme}</span>
          </button>
        </div>
      </div>

      {/* Themes Grid */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">{t.loading}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {themes.map((theme) => (
            <div
              key={theme.slug}
              className={`bg-white rounded-lg border overflow-hidden flex flex-col justify-between ${
                theme.active ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div>
                {/* Live Mini Palette & Layout Preview */}
                <div
                  className="h-32 p-5 border-b border-slate-200 flex flex-col justify-between"
                  style={{backgroundColor: theme.config.backgroundColor, color: theme.config.textColor}}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold font-editorial-display">
                      {lang === 'fa' ? theme.name_fa : theme.name_en}
                    </span>
                    <span className="text-[11px] font-code opacity-60">v{theme.version}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-16 rounded-sm"
                      style={{backgroundColor: theme.config.accentColor}}
                    />
                    <span
                      className="h-2.5 w-24 rounded-sm opacity-25"
                      style={{backgroundColor: theme.config.textColor}}
                    />
                  </div>
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h3 className="text-base font-bold text-slate-900">
                      {lang === 'fa' ? theme.name_fa : theme.name_en}
                    </h3>
                    {theme.active && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        {t.active}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mb-3">
                    {theme.author} · <span className="font-code">{theme.slug}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'fa' ? theme.description_fa : theme.description_en}
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!theme.active && (
                    <button
                      type="button"
                      onClick={() => void handleActivate(theme.slug)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                    >
                      {t.activate}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizing(theme);
                      setDraftConfig({...theme.config});
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{t.customize}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInStudio('theme', theme.slug)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{t.openInStudio}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleExport(theme.slug, 'zip')}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    title={t.exportZip}
                  >
                    <Download className="w-3 h-3" />
                    <span>ZIP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport(theme.slug, 'json')}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    title={t.exportJson}
                  >
                    <span>JSON</span>
                  </button>
                  {!theme.active && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(theme.slug)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      title={t.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Theme Customizer Modal */}
      {customizing && draftConfig && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {t.themeCustomizer}: {lang === 'fa' ? customizing.name_fa : customizing.name_en}
              </h3>
              <button
                type="button"
                onClick={() => setCustomizing(null)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.accentColor}</label>
                <input
                  type="color"
                  value={draftConfig.accentColor}
                  onChange={(e) => setDraftConfig({...draftConfig, accentColor: e.target.value})}
                  className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.backgroundColor}</label>
                <input
                  type="color"
                  value={draftConfig.backgroundColor}
                  onChange={(e) => setDraftConfig({...draftConfig, backgroundColor: e.target.value})}
                  className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.surfaceColor}</label>
                <input
                  type="color"
                  value={draftConfig.surfaceColor}
                  onChange={(e) => setDraftConfig({...draftConfig, surfaceColor: e.target.value})}
                  className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.textColor}</label>
                <input
                  type="color"
                  value={draftConfig.textColor}
                  onChange={(e) => setDraftConfig({...draftConfig, textColor: e.target.value})}
                  className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.layoutVariant}</label>
              <select
                value={draftConfig.layoutVariant}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    layoutVariant: e.target.value as ThemeConfig['layoutVariant'],
                  })
                }
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                <option value="broadsheet">Broadsheet (3-Tier Editorial)</option>
                <option value="minimal-grid">Minimal Grid</option>
                <option value="journal">Single-Column Journal</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.showHero}
                  onChange={(e) => setDraftConfig({...draftConfig, showHero: e.target.checked})}
                />
                <span>{t.showHero}</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.showReadingTime}
                  onChange={(e) => setDraftConfig({...draftConfig, showReadingTime: e.target.checked})}
                />
                <span>{t.showReadingTime}</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCustomizing(null)}
                className="px-3.5 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveConfig()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Theme Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.createTheme}</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.packageSlug}</label>
              <input
                type="text"
                required
                dir="ltr"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="nordic-press"
                className="w-full px-3 py-2 text-xs font-code rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.packageNameFa}</label>
              <input
                type="text"
                required
                value={newNameFa}
                onChange={(e) => setNewNameFa(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.packageNameEn}</label>
              <input
                type="text"
                required
                dir="ltr"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.layoutVariant}</label>
              <select
                value={newLayout}
                onChange={(e) => setNewLayout(e.target.value as 'broadsheet' | 'minimal-grid' | 'journal')}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                <option value="broadsheet">Broadsheet</option>
                <option value="minimal-grid">Minimal Grid</option>
                <option value="journal">Journal</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3 py-2 text-xs text-slate-600 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
