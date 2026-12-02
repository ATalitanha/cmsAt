import React, {useCallback, useEffect, useState} from 'react';
import {ArrowDown, ArrowUp, Plus, Trash2} from 'lucide-react';
import type {HookRegistrySnapshot, WidgetRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

export function WidgetsManager() {
  const {lang, t, apiFetch, refreshSite, showToast} = useCms();
  const [widgets, setWidgets] = useState<WidgetRecord[]>([]);
  const [snapshot, setSnapshot] = useState<HookRegistrySnapshot | null>(null);
  const [area, setArea] = useState<'sidebar' | 'footer'>('sidebar');
  const [widgetType, setWidgetType] = useState<WidgetRecord['widget_type']>('recent_posts');
  const [titleFa, setTitleFa] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [textFa, setTextFa] = useState('');
  const [textEn, setTextEn] = useState('');
  const [limit, setLimit] = useState(4);
  const [pluginWidgetId, setPluginWidgetId] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{widgets: WidgetRecord[]; snapshot: HookRegistrySnapshot}>('/api/admin/widgets');
    setWidgets(res.widgets);
    setSnapshot(res.snapshot);
    if (res.snapshot.widgets[0]) {
      setPluginWidgetId(res.snapshot.widgets[0].id);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const areaItems = widgets.filter((w) => w.area === area);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{widgets: WidgetRecord[]}>('/api/admin/widgets', {
        method: 'POST',
        body: JSON.stringify({
          area,
          widget_type: widgetType,
          title_fa: titleFa,
          title_en: titleEn,
          config: {
            text_fa: textFa,
            text_en: textEn,
            limit,
            plugin_widget_id: pluginWidgetId,
          },
        }),
      });
      setWidgets(res.widgets);
      setTitleFa('');
      setTitleEn('');
      setTextFa('');
      setTextEn('');
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to add widget', 'error');
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= areaItems.length) return;
    const copy = [...areaItems];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    const res = await apiFetch<{widgets: WidgetRecord[]}>('/api/admin/widgets/reorder', {
      method: 'PUT',
      body: JSON.stringify({orderedIds: copy.map((w) => w.id)}),
    });
    setWidgets(res.widgets);
    await refreshSite();
  };

  const handleDelete = async (id: number) => {
    const res = await apiFetch<{widgets: WidgetRecord[]}>(`/api/admin/widgets/${id}`, {method: 'DELETE'});
    setWidgets(res.widgets);
    await refreshSite();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between">
        <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setArea('sidebar')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              area === 'sidebar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.sidebarArea}
          </button>
          <button
            type="button"
            onClick={() => setArea('footer')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              area === 'footer' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.footerArea}
          </button>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{areaItems.length} widgets</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAdd} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
          <h2 className="text-sm font-bold text-slate-900">{t.addWidget}</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.widgetType}</label>
            <select
              value={widgetType}
              onChange={(e) => setWidgetType(e.target.value as WidgetRecord['widget_type'])}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            >
              <option value="recent_posts">{t.widgetRecentPosts}</option>
              <option value="categories">{t.widgetCategories}</option>
              <option value="search">{t.widgetSearch}</option>
              <option value="custom_text">{t.widgetCustomText}</option>
              <option value="plugin_widget">{t.widgetPlugin}</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.titleFa}</label>
              <input
                type="text"
                required
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.titleEn}</label>
              <input
                type="text"
                required
                dir="ltr"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
          </div>

          {widgetType === 'recent_posts' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Count</label>
              <input
                type="number"
                min={1}
                max={10}
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-28 px-3 py-1.5 text-xs rounded-md border border-slate-200"
              />
            </div>
          )}

          {widgetType === 'custom_text' && (
            <div className="space-y-3">
              <textarea
                rows={2}
                placeholder={t.packageDescFa}
                value={textFa}
                onChange={(e) => setTextFa(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
              <textarea
                rows={2}
                dir="ltr"
                placeholder={t.packageDescEn}
                value={textEn}
                onChange={(e) => setTextEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
          )}

          {widgetType === 'plugin_widget' && (
            <div>
              <select
                value={pluginWidgetId}
                onChange={(e) => setPluginWidgetId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                {(snapshot?.widgets ?? []).map((pw) => (
                  <option key={pw.id} value={pw.id}>
                    {lang === 'fa' ? pw.title_fa : pw.title_en} ({pw.pluginSlug})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.addWidget}</span>
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {areaItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{t.emptyPosts}</div>
          ) : (
            areaItems.map((w, idx) => (
              <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {lang === 'fa' ? w.title_fa : w.title_en}
                  </div>
                  <div className="text-xs text-slate-500 font-code mt-0.5">{w.widget_type}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === areaItems.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(w.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
