import {useCallback, useEffect, useState} from 'react';
import {Edit3, Image as ImageIcon, Plus, Search, Sparkles, Trash2, X} from 'lucide-react';
import type {CategoryRecord, ContentBlock, MediaRecord, PostRecord, PostStatus, PostType} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';
import {formatCmsDate} from '../../i18n/translations.ts';
import {BlockEditor, blocksToMarkdown, markdownToBlocks} from './BlockEditor.tsx';

interface PostsManagerProps {
  mode: PostType;
  onOpenBuilder?: (postId: number) => void;
}

export function PostsManager({mode, onOpenBuilder}: PostsManagerProps) {
  const {lang, t, apiFetch, showToast, site} = useCms();
  const hasBuilderPlugin = (site?.activePlugins ?? []).some((p) => p.slug === 'qalam-builder');
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [mediaList, setMediaList] = useState<MediaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PostStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Editor state
  const [editing, setEditing] = useState<Partial<PostRecord> | null>(null);
  const [selectedCatIds, setSelectedCatIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [editorLangTab, setEditorLangTab] = useState<'fa' | 'en'>(lang);
  const [editorMode, setEditorMode] = useState<'blocks' | 'markdown'>('blocks');
  const [blocksFa, setBlocksFa] = useState<ContentBlock[]>([]);
  const [blocksEn, setBlocksEn] = useState<ContentBlock[]>([]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({type: mode, status: statusFilter});
      if (search.trim()) params.set('search', search.trim());
      const [pRes, cRes, mRes] = await Promise.all([
        apiFetch<{posts: PostRecord[]}>(`/api/admin/posts?${params.toString()}`),
        apiFetch<{categories: CategoryRecord[]}>('/api/admin/categories'),
        apiFetch<{media: MediaRecord[]}>('/api/admin/media'),
      ]);
      setPosts(pRes.posts);
      setCategories(cRes.categories);
      setMediaList(mRes.media);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, mode, statusFilter, search]);

  useEffect(() => {
    setEditing(null);
    void loadPosts();
  }, [loadPosts]);

  const startNew = () => {
    setEditorLangTab(lang);
    setEditorMode('blocks');
    setSelectedCatIds(categories[0] ? [categories[0].id] : []);
    const starterBlockFa: ContentBlock[] = [{id: 'blk-fa-1', type: 'paragraph', text: ''}];
    const starterBlockEn: ContentBlock[] = [{id: 'blk-en-1', type: 'paragraph', text: ''}];
    setBlocksFa(starterBlockFa);
    setBlocksEn(starterBlockEn);
    setEditing({
      type: mode,
      slug: '',
      title_fa: '',
      title_en: '',
      excerpt_fa: '',
      excerpt_en: '',
      content_fa: '',
      content_en: '',
      status: 'publish',
      featured_image: '',
      meta: {seo_title: '', seo_description: '', blocks_fa: starterBlockFa, blocks_en: starterBlockEn},
    });
  };

  const startEdit = (post: PostRecord) => {
    setEditorLangTab(lang);
    setSelectedCatIds(post.categories.map((c) => c.id));
    const parsedFa = post.meta?.blocks_fa?.length ? post.meta.blocks_fa : markdownToBlocks(post.content_fa ?? '');
    const parsedEn = post.meta?.blocks_en?.length ? post.meta.blocks_en : markdownToBlocks(post.content_en ?? '');
    setBlocksFa(parsedFa);
    setBlocksEn(parsedEn);
    setEditing({...post, meta: post.meta ?? {}});
  };

  const handleSave = async (targetStatus?: PostStatus) => {
    if (!editing) return;
    setSaving(true);
    try {
      const finalContentFa =
        editorMode === 'blocks' ? blocksToMarkdown(blocksFa) : (editing.content_fa ?? '');
      const finalContentEn =
        editorMode === 'blocks' ? blocksToMarkdown(blocksEn) : (editing.content_en ?? '');

      const payload = {
        type: mode,
        slug: editing.slug,
        title_fa: editing.title_fa,
        title_en: editing.title_en,
        excerpt_fa: editing.excerpt_fa,
        excerpt_en: editing.excerpt_en,
        content_fa: finalContentFa,
        content_en: finalContentEn,
        status: targetStatus ?? editing.status ?? 'publish',
        featured_image: editing.featured_image ?? '',
        categoryIds: selectedCatIds,
        meta: {
          ...(editing.meta ?? {}),
          blocks_fa: editorMode === 'blocks' ? blocksFa : markdownToBlocks(finalContentFa),
          blocks_en: editorMode === 'blocks' ? blocksEn : markdownToBlocks(finalContentEn),
        },
      };

      if (editing.id) {
        await apiFetch(`/api/admin/posts/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/posts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      showToast(t.save, 'success');
      setEditing(null);
      await loadPosts();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/posts/${id}`, {method: 'DELETE'});
      setConfirmDeleteId(null);
      await loadPosts();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const insertShortcodeSnippet = (tag: string) => {
    if (!editing) return;
    const snippet =
      tag === 'callout'
        ? '\n\n[callout title="نکته"]متن خود را اینجا بنویسید[/callout]\n\n'
        : tag === 'quote'
          ? '\n\n[quote author="نویسنده"]متن نقل‌قول[/quote]\n\n'
          : tag === 'stat'
            ? '\n\n[stat value="100%" label="شاخص" /]\n\n'
            : `\n\n[${tag}]...[/${tag}]\n\n`;

    if (editorLangTab === 'fa') {
      setEditing({...editing, content_fa: `${editing.content_fa ?? ''}${snippet}`});
    } else {
      setEditing({...editing, content_en: `${editing.content_en ?? ''}${snippet}`});
    }
  };

  if (editing) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
            >
              {t.cancel}
            </button>
            <span className="text-sm font-semibold text-slate-900">
              {editing.id ? t.edit : mode === 'page' ? t.newPage : t.newPost}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {editing.id && hasBuilderPlugin && onOpenBuilder && (
              <button
                type="button"
                onClick={() => onOpenBuilder(editing.id!)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.editWithBuilder}</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('draft')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
            >
              {t.saveDraft}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('publish')}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
            >
              {t.publish}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Bilingual Content Editor */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditorLangTab('fa')}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                      editorLangTab === 'fa' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    فارسی (RTL)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorLangTab('en')}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                      editorLangTab === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    English (LTR)
                  </button>
                </div>

                <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setBlocksFa(markdownToBlocks(editing.content_fa ?? ''));
                      setBlocksEn(markdownToBlocks(editing.content_en ?? ''));
                      setEditorMode('blocks');
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                      editorMode === 'blocks' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t.blockMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing({
                        ...editing,
                        content_fa: blocksToMarkdown(blocksFa),
                        content_en: blocksToMarkdown(blocksEn),
                      });
                      setEditorMode('markdown');
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                      editorMode === 'markdown' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t.markdownMode}
                  </button>
                </div>
              </div>

              {editorMode === 'markdown' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">{t.insertShortcode}:</span>
                  {(site?.shortcodes ?? []).map((sc) => (
                    <button
                      key={sc.tag}
                      type="button"
                      onClick={() => insertShortcodeSnippet(sc.tag)}
                      className="px-2 py-1 text-[11px] font-code bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                      title={sc.description ?? sc.tag}
                    >
                      [{sc.tag}]
                    </button>
                  ))}
                </div>
              )}
            </div>

            {editorLangTab === 'fa' ? (
              <div className="space-y-4" dir="rtl">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.titleFa}</label>
                  <input
                    type="text"
                    value={editing.title_fa ?? ''}
                    onChange={(e) => setEditing({...editing, title_fa: e.target.value})}
                    className="w-full px-3.5 py-2.5 text-base font-semibold rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.excerptFa}</label>
                  <textarea
                    rows={2}
                    value={editing.excerpt_fa ?? ''}
                    onChange={(e) => setEditing({...editing, excerpt_fa: e.target.value})}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {editorMode === 'blocks' ? t.blockMode : t.contentFa}
                  </label>
                  {editorMode === 'blocks' ? (
                    <BlockEditor
                      blocks={blocksFa}
                      onChange={(next) => {
                        setBlocksFa(next);
                        setEditing({...editing, content_fa: blocksToMarkdown(next)});
                      }}
                      dir="rtl"
                      mediaList={mediaList}
                    />
                  ) : (
                    <textarea
                      rows={14}
                      value={editing.content_fa ?? ''}
                      onChange={(e) => setEditing({...editing, content_fa: e.target.value})}
                      className="w-full px-3.5 py-3 text-sm leading-relaxed rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4" dir="ltr">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.titleEn}</label>
                  <input
                    type="text"
                    value={editing.title_en ?? ''}
                    onChange={(e) => setEditing({...editing, title_en: e.target.value})}
                    className="w-full px-3.5 py-2.5 text-base font-semibold rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">{t.excerptEn}</label>
                  <textarea
                    rows={2}
                    value={editing.excerpt_en ?? ''}
                    onChange={(e) => setEditing({...editing, excerpt_en: e.target.value})}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {editorMode === 'blocks' ? t.blockMode : t.contentEn}
                  </label>
                  {editorMode === 'blocks' ? (
                    <BlockEditor
                      blocks={blocksEn}
                      onChange={(next) => {
                        setBlocksEn(next);
                        setEditing({...editing, content_en: blocksToMarkdown(next)});
                      }}
                      dir="ltr"
                      mediaList={mediaList}
                    />
                  ) : (
                    <textarea
                      rows={14}
                      value={editing.content_en ?? ''}
                      onChange={(e) => setEditing({...editing, content_en: e.target.value})}
                      className="w-full px-3.5 py-3 text-sm leading-relaxed rounded-lg border border-slate-200 focus:outline-none focus:border-slate-900"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Meta Sidebar */}
          <div className="lg:col-span-4 space-y-5">
            <div className="p-4 rounded-lg border border-slate-200 space-y-3">
              <label className="block text-xs font-semibold text-slate-800">{t.slug}</label>
              <input
                type="text"
                dir="ltr"
                value={editing.slug ?? ''}
                onChange={(e) => setEditing({...editing, slug: e.target.value})}
                placeholder="my-article-slug"
                className="w-full px-3 py-2 text-xs font-code rounded-md border border-slate-200 focus:outline-none focus:border-slate-900"
              />
            </div>

            {mode === 'post' && (
              <div className="p-4 rounded-lg border border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">{t.categories}</div>
                <div className="space-y-1.5">
                  {categories.map((cat) => {
                    const checked = selectedCatIds.includes(cat.id);
                    return (
                      <label key={cat.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedCatIds((prev) =>
                              checked ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                            )
                          }
                          className="rounded border-slate-300"
                        />
                        <span>{lang === 'fa' ? cat.name_fa : cat.name_en}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-4 rounded-lg border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">{t.featuredImage}</span>
                <button
                  type="button"
                  onClick={() => setShowMediaPicker(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{t.chooseFromMedia}</span>
                </button>
              </div>
              <input
                type="text"
                dir="ltr"
                value={editing.featured_image ?? ''}
                onChange={(e) => setEditing({...editing, featured_image: e.target.value})}
                placeholder="/src/assets/images/..."
                className="w-full px-3 py-1.5 text-xs font-code rounded-md border border-slate-200"
              />
              {editing.featured_image && (
                <img
                  src={editing.featured_image}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover rounded-md border border-slate-200"
                />
              )}
            </div>

            <div className="p-4 rounded-lg border border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-800">{t.seoMeta}</div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{t.seoTitle}</label>
                <input
                  type="text"
                  value={editing.meta?.seo_title ?? ''}
                  onChange={(e) =>
                    setEditing({...editing, meta: {...(editing.meta ?? {}), seo_title: e.target.value}})
                  }
                  className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{t.seoDesc}</label>
                <textarea
                  rows={2}
                  value={editing.meta?.seo_description ?? ''}
                  onChange={(e) =>
                    setEditing({...editing, meta: {...(editing.meta ?? {}), seo_description: e.target.value}})
                  }
                  className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Media Picker Modal */}
        {showMediaPicker && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">{t.chooseFromMedia}</h3>
                <button
                  type="button"
                  onClick={() => setShowMediaPicker(false)}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
                {mediaList.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setEditing({...editing, featured_image: m.url});
                      setShowMediaPicker(false);
                    }}
                    className="text-start border border-slate-200 rounded-lg overflow-hidden hover:border-slate-900 cursor-pointer"
                  >
                    <img src={m.url} alt={m.filename} referrerPolicy="no-referrer" className="w-full h-28 object-cover" />
                    <div className="p-2 text-[11px] text-slate-600 truncate">{m.filename}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="ps-8 pe-3 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-slate-900 w-52"
            />
          </div>

          <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
            {(['all', 'publish', 'draft'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {st === 'all' ? t.allStatuses : st === 'publish' ? t.published : t.draft}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{mode === 'page' ? t.newPage : t.newPost}</span>
        </button>
      </div>

      {/* Table */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">{t.loading}</div>
      ) : posts.length === 0 ? (
        <div className="p-12 text-center space-y-3">
          <p className="text-sm text-slate-500">{t.emptyPosts}</p>
          <button
            type="button"
            onClick={startNew}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            {mode === 'page' ? t.newPage : t.newPost}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {posts.map((post) => (
            <div key={post.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => startEdit(post)}
                  className="text-sm font-semibold text-slate-900 hover:underline text-start truncate block cursor-pointer"
                >
                  {lang === 'fa' ? post.title_fa : post.title_en}
                </button>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                  <span className={post.status === 'publish' ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                    {post.status === 'publish' ? t.published : t.draft}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-code text-[11px]">/{post.slug}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatCmsDate(post.updated_at, lang)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {hasBuilderPlugin && onOpenBuilder && (
                  <button
                    type="button"
                    onClick={() => onOpenBuilder(post.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded cursor-pointer"
                    title={t.editWithBuilder}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{t.editWithBuilder}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startEdit(post)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  title={t.edit}
                >
                  <Edit3 className="w-4 h-4" />
                </button>

                {confirmDeleteId === post.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDelete(post.id)}
                      className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded cursor-pointer"
                    >
                      {t.confirmDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 text-[11px] text-slate-600 bg-slate-100 rounded cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(post.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                    title={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
