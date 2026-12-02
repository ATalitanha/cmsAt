import React, {useCallback, useEffect, useState} from 'react';
import {Check, KeyRound, Plus, Trash2} from 'lucide-react';
import type {CategoryRecord, CommentRecord, SiteOptions, UserRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';
import {formatCmsDate} from '../../i18n/translations.ts';

interface SettingsViewProps {
  section: 'categories' | 'comments' | 'settings';
}

export function SettingsView({section}: SettingsViewProps) {
  const {lang, t, apiFetch, refreshSite, showToast} = useCms();

  // Options & Users
  const [options, setOptions] = useState<SiteOptions | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'editor' | 'author'>('editor');
  const [editingPassUserId, setEditingPassUserId] = useState<number | null>(null);
  const [updatedPassword, setUpdatedPassword] = useState('');

  // Categories
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [catSlug, setCatSlug] = useState('');
  const [catFa, setCatFa] = useState('');
  const [catEn, setCatEn] = useState('');

  // Comments
  const [comments, setComments] = useState<CommentRecord[]>([]);

  const load = useCallback(async () => {
    if (section === 'categories') {
      const res = await apiFetch<{categories: CategoryRecord[]}>('/api/admin/categories');
      setCategories(res.categories);
    } else if (section === 'comments') {
      const res = await apiFetch<{comments: CommentRecord[]}>('/api/admin/comments');
      setComments(res.comments);
    } else {
      const [sRes, uRes] = await Promise.all([
        apiFetch<{options: SiteOptions}>('/api/admin/settings'),
        apiFetch<{users: UserRecord[]}>('/api/admin/users').catch(() => ({users: [] as UserRecord[]})),
      ]);
      setOptions(sRes.options);
      setUsers(uRes.users);
    }
  }, [apiFetch, section]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!options) return;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(options),
      });
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{users: UserRecord[]}>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername,
          display_name: newDisplayName,
          password: newPassword,
          role: newRole,
        }),
      });
      setUsers(res.users);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      showToast(t.addUser, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to add user', 'error');
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      const res = await apiFetch<{users: UserRecord[]}>(`/api/admin/users/${id}`, {method: 'DELETE'});
      setUsers(res.users);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleUpdateUserPassword = async (id: number) => {
    try {
      await apiFetch(`/api/admin/users/${id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({password: updatedPassword}),
      });
      setEditingPassUserId(null);
      setUpdatedPassword('');
      showToast(t.passwordUpdated, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update password', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{categories: CategoryRecord[]}>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({slug: catSlug, name_fa: catFa, name_en: catEn}),
      });
      setCategories(res.categories);
      setCatSlug('');
      setCatFa('');
      setCatEn('');
      await refreshSite();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to create category', 'error');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    await apiFetch(`/api/admin/categories/${id}`, {method: 'DELETE'});
    setCategories((prev) => prev.filter((c) => c.id !== id));
    await refreshSite();
  };

  const handleToggleComment = async (c: CommentRecord) => {
    const next = c.status === 'approved' ? 'pending' : 'approved';
    await apiFetch(`/api/admin/comments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({status: next}),
    });
    setComments((prev) => prev.map((item) => (item.id === c.id ? {...item, status: next} : item)));
  };

  const handleDeleteComment = async (id: number) => {
    await apiFetch(`/api/admin/comments/${id}`, {method: 'DELETE'});
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  if (section === 'categories') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAddCategory} className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900">{t.navCategories}</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.packageNameFa}</label>
            <input
              type="text"
              required
              value={catFa}
              onChange={(e) => setCatFa(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.packageNameEn}</label>
            <input
              type="text"
              required
              dir="ltr"
              value={catEn}
              onChange={(e) => setCatEn(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.slug}</label>
            <input
              type="text"
              dir="ltr"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              className="w-full px-3 py-2 text-xs font-code rounded-md border border-slate-200"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.save}</span>
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {categories.map((cat) => (
            <div key={cat.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {lang === 'fa' ? cat.name_fa : cat.name_en}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  <span className="font-code">{cat.slug}</span> · {cat.post_count ?? 0} {t.totalPosts}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteCategory(cat.id)}
                className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'comments') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {comments.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">{t.emptyPosts}</div>
        ) : (
          comments.map((cm) => (
            <div key={cm.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-semibold text-slate-900">{cm.author_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{lang === 'fa' ? cm.post_title_fa : cm.post_title_en}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatCmsDate(cm.created_at, lang)}</span>
                </div>
                <p className="text-sm text-slate-700">{cm.content}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleComment(cm)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    cm.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{cm.status === 'approved' ? t.approved : t.pending}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteComment(cm.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* General Site Settings */}
      {options && (
        <form onSubmit={handleSaveSettings} className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">{t.siteSettings}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.siteTitleFa}</label>
              <input
                type="text"
                value={options.site_title_fa}
                onChange={(e) => setOptions({...options, site_title_fa: e.target.value})}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.siteTitleEn}</label>
              <input
                type="text"
                dir="ltr"
                value={options.site_title_en}
                onChange={(e) => setOptions({...options, site_title_en: e.target.value})}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.siteTaglineFa}</label>
            <input
              type="text"
              value={options.site_tagline_fa}
              onChange={(e) => setOptions({...options, site_tagline_fa: e.target.value})}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.siteTaglineEn}</label>
            <input
              type="text"
              dir="ltr"
              value={options.site_tagline_en}
              onChange={(e) => setOptions({...options, site_tagline_en: e.target.value})}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.defaultLang}</label>
              <select
                value={options.default_lang}
                onChange={(e) => setOptions({...options, default_lang: e.target.value === 'en' ? 'en' : 'fa'})}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200"
              >
                <option value="fa">فارسی (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={options.allow_comments}
                onChange={(e) => setOptions({...options, allow_comments: e.target.checked})}
              />
              <span>{t.allowComments}</span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      )}

      {/* Users & Roles */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">{t.usersManagement}</h2>

        <div className="divide-y divide-slate-100">
          {users.map((u) => (
            <div key={u.id} className="py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{u.display_name}</div>
                  <div className="text-[11px] font-code text-slate-500">
                    @{u.username} · {u.role}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPassUserId(editingPassUserId === u.id ? null : u.id);
                      setUpdatedPassword('');
                    }}
                    className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                    title={t.changePassword}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteUser(u.id)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {editingPassUserId === u.id && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="password"
                    dir="ltr"
                    minLength={6}
                    value={updatedPassword}
                    onChange={(e) => setUpdatedPassword(e.target.value)}
                    placeholder={t.newPasswordPlaceholder}
                    className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => void handleUpdateUserPassword(u.id)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded cursor-pointer"
                  >
                    {t.save}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddUser} className="pt-4 border-t border-slate-100 space-y-3">
          <div className="text-xs font-semibold text-slate-800">{t.addUser}</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              dir="ltr"
              placeholder={t.username}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200"
            />
            <input
              type="text"
              required
              placeholder={t.displayName}
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="password"
              required
              dir="ltr"
              minLength={6}
              placeholder={t.password}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'admin' | 'editor' | 'author')}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200"
            >
              <option value="admin">Admin</option>
              <option value="editor">Editor</option>
              <option value="author">Author</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            {t.addUser}
          </button>
        </form>
      </div>
    </div>
  );
}
