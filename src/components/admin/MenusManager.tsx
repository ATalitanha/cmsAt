import React, {useCallback, useEffect, useState} from 'react';
import {ArrowDown, ArrowUp, Plus, Trash2} from 'lucide-react';
import type {MenuItemRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

export function MenusManager() {
  const {lang, t, apiFetch, site, refreshSite, showToast} = useCms();
  const [menus, setMenus] = useState<MenuItemRecord[]>([]);
  const [location, setLocation] = useState<'header' | 'footer'>('header');
  const [labelFa, setLabelFa] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [linkType, setLinkType] = useState<'home' | 'page' | 'category' | 'custom'>('page');
  const [target, setTarget] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{menus: MenuItemRecord[]}>('/api/admin/menus');
    setMenus(res.menus);
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const locationItems = menus.filter((m) => m.location === location);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const resolvedTarget =
        linkType === 'home'
          ? ''
          : linkType === 'page'
            ? target || (site?.pages[0]?.slug ?? '')
            : linkType === 'category'
              ? target || (site?.categories[0]?.slug ?? '')
              : target;

      const res = await apiFetch<{menus: MenuItemRecord[]}>('/api/admin/menus', {
        method: 'POST',
        body: JSON.stringify({
          location,
          label_fa: labelFa,
          label_en: labelEn,
          link_type: linkType,
          target: resolvedTarget,
        }),
      });
      setMenus(res.menus);
      setLabelFa('');
      setLabelEn('');
      setTarget('');
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to add menu item', 'error');
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= locationItems.length) return;
    const copy = [...locationItems];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    const orderedIds = copy.map((m) => m.id);
    const res = await apiFetch<{menus: MenuItemRecord[]}>('/api/admin/menus/reorder', {
      method: 'PUT',
      body: JSON.stringify({orderedIds}),
    });
    setMenus(res.menus);
    await refreshSite();
  };

  const handleDelete = async (id: number) => {
    const res = await apiFetch<{menus: MenuItemRecord[]}>(`/api/admin/menus/${id}`, {method: 'DELETE'});
    setMenus(res.menus);
    await refreshSite();
  };

  return (
    <div className="space-y-6">
      {/* Location Segmented Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between">
        <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setLocation('header')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              location === 'header' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.headerMenu}
          </button>
          <button
            type="button"
            onClick={() => setLocation('footer')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              location === 'footer' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.footerMenu}
          </button>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{locationItems.length} items</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Menu Item Form */}
        <form onSubmit={handleAdd} className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
          <h2 className="text-sm font-bold text-slate-900">{t.addMenuItem}</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.linkType}</label>
            <select
              value={linkType}
              onChange={(e) => {
                const next = e.target.value as 'home' | 'page' | 'category' | 'custom';
                setLinkType(next);
                setTarget('');
              }}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            >
              <option value="page">{t.linkPage}</option>
              <option value="category">{t.linkCategory}</option>
              <option value="home">{t.linkHome}</option>
              <option value="custom">{t.linkCustom}</option>
            </select>
          </div>

          {linkType === 'page' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.navPages}</label>
              <select
                value={target || (site?.pages[0]?.slug ?? '')}
                onChange={(e) => {
                  const pg = site?.pages.find((p) => p.slug === e.target.value);
                  setTarget(e.target.value);
                  if (pg && !labelFa) setLabelFa(pg.title_fa);
                  if (pg && !labelEn) setLabelEn(pg.title_en);
                }}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                {(site?.pages ?? []).map((p) => (
                  <option key={p.id} value={p.slug}>
                    {lang === 'fa' ? p.title_fa : p.title_en}
                  </option>
                ))}
              </select>
            </div>
          )}

          {linkType === 'category' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.navCategories}</label>
              <select
                value={target || (site?.categories[0]?.slug ?? '')}
                onChange={(e) => {
                  const cat = site?.categories.find((c) => c.slug === e.target.value);
                  setTarget(e.target.value);
                  if (cat && !labelFa) setLabelFa(cat.name_fa);
                  if (cat && !labelEn) setLabelEn(cat.name_en);
                }}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                {(site?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.slug}>
                    {lang === 'fa' ? c.name_fa : c.name_en}
                  </option>
                ))}
              </select>
            </div>
          )}

          {linkType === 'custom' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">URL</label>
              <input
                type="url"
                required
                dir="ltr"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2 text-xs font-code rounded-md border border-slate-200"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.menuLabelFa}</label>
              <input
                type="text"
                required
                value={labelFa}
                onChange={(e) => setLabelFa(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.menuLabelEn}</label>
              <input
                type="text"
                required
                dir="ltr"
                value={labelEn}
                onChange={(e) => setLabelEn(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.addMenuItem}</span>
          </button>
        </form>

        {/* Menu Structure List */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {locationItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{t.emptyPosts}</div>
          ) : (
            locationItems.map((item, idx) => (
              <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {lang === 'fa' ? item.label_fa : item.label_en}
                  </div>
                  <div className="text-xs text-slate-500 font-code mt-0.5">
                    {item.link_type}
                    {item.target ? ` · /${item.target}` : ''}
                  </div>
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
                    disabled={idx === locationItems.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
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
