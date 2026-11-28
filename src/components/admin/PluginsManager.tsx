import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AlertCircle, Code2, Download, Plus, Settings, Trash2, Upload, X} from 'lucide-react';
import type {PluginRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

interface PluginsManagerProps {
  onOpenInStudio: (kind: 'plugin', slug: string) => void;
}

export function PluginsManager({onOpenInStudio}: PluginsManagerProps) {
  const {lang, t, apiFetch, token, refreshSite, showToast} = useCms();
  const [plugins, setPlugins] = useState<PluginRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingSettings, setEditingSettings] = useState<PluginRecord | null>(null);
  const [draftSettings, setDraftSettings] = useState<Record<string, string | boolean | number>>({});
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newNameFa, setNewNameFa] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{plugins: PluginRecord[]}>('/api/admin/plugins');
      setPlugins(res.plugins);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggle = async (slug: string) => {
    try {
      const res = await apiFetch<{plugins: PluginRecord[]}>(`/api/admin/plugins/${encodeURIComponent(slug)}/toggle`, {
        method: 'POST',
      });
      setPlugins(res.plugins);
      await refreshSite();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Toggle failed', 'error');
    }
  };

  const handleSaveSettings = async () => {
    if (!editingSettings) return;
    try {
      const res = await apiFetch<{plugins: PluginRecord[]}>(
        `/api/admin/plugins/${encodeURIComponent(editingSettings.slug)}/settings`,
        {
          method: 'PUT',
          body: JSON.stringify(draftSettings),
        }
      );
      setPlugins(res.plugins);
      setEditingSettings(null);
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{plugins: PluginRecord[]; slug: string}>('/api/admin/plugins/create', {
        method: 'POST',
        body: JSON.stringify({
          slug: newSlug,
          name_fa: newNameFa,
          name_en: newNameEn,
        }),
      });
      setPlugins(res.plugins);
      setShowCreateModal(false);
      setNewSlug('');
      setNewNameFa('');
      setNewNameEn('');
      await refreshSite();
      showToast(t.createPlugin, 'success');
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
      const res = await apiFetch<{plugins: PluginRecord[]}>('/api/admin/plugins/import', {
        method: 'POST',
        body: fd,
      });
      setPlugins(res.plugins);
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
      const res = await fetch(`/api/admin/plugins/${encodeURIComponent(slug)}/export?format=${format}`, {
        headers: token ? {Authorization: `Bearer ${token}`} : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-plugin.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleDelete = async (slug: string) => {
    try {
      const res = await apiFetch<{plugins: PluginRecord[]}>(`/api/admin/plugins/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      setPlugins(res.plugins);
      await refreshSite();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-slate-900">
          {t.navPlugins} ({plugins.length})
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
            <span>{t.createPlugin}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">{t.loading}</div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {plugins.map((plugin) => (
            <div key={plugin.slug} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {lang === 'fa' ? plugin.name_fa : plugin.name_en}
                  </h3>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-xs font-code text-slate-500">v{plugin.version}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className={`text-xs font-medium ${plugin.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {plugin.active ? t.active : t.inactive}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'fa' ? plugin.description_fa : plugin.description_en}
                </p>
                <div className="text-[11px] font-code text-slate-400">
                  {plugin.author} · {plugin.slug}
                </div>
                {plugin.compileError && (
                  <div className="flex items-center gap-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-code">{plugin.compileError}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggle(plugin.slug)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    plugin.active
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {plugin.active ? t.inactive : t.activate}
                </button>

                {plugin.settingsSchema.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSettings(plugin);
                      setDraftSettings({...plugin.settings});
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{t.pluginSettings}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenInStudio('plugin', plugin.slug)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>{t.openInStudio}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExport(plugin.slug, 'zip')}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  title={t.exportZip}
                >
                  <Download className="w-3 h-3" />
                  <span>ZIP</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport(plugin.slug, 'json')}
                  className="px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  title={t.exportJson}
                >
                  JSON
                </button>

                <button
                  type="button"
                  onClick={() => void handleDelete(plugin.slug)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  title={t.delete}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Plugin Settings Modal */}
      {editingSettings && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {t.pluginSettings}: {lang === 'fa' ? editingSettings.name_fa : editingSettings.name_en}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSettings(null)}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {editingSettings.settingsSchema.map((field) => (
                <div key={field.key}>
                  {field.type === 'boolean' ? (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draftSettings[field.key])}
                        onChange={(e) => setDraftSettings({...draftSettings, [field.key]: e.target.checked})}
                      />
                      <span>{lang === 'fa' ? field.label_fa : field.label_en}</span>
                    </label>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {lang === 'fa' ? field.label_fa : field.label_en}
                      </label>
                      <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        value={String(draftSettings[field.key] ?? field.defaultValue ?? '')}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            [field.key]: field.type === 'number' ? Number(e.target.value) : e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingSettings(null)}
                className="px-3 py-2 text-xs text-slate-600 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Plugin Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.createPlugin}</h3>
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
                placeholder="reading-badges"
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
