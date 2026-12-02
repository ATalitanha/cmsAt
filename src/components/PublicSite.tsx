import React, {useCallback, useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Search} from 'lucide-react';
import type {CommentRecord, PostRecord} from '../../server/types.ts';
import {useCms} from '../context/CmsContext.tsx';
import {formatCmsDate} from '../i18n/translations.ts';
import {EditorialImage} from './EditorialImage.tsx';
import {QbSectionRenderer} from './QbSectionRenderer.tsx';

interface PublicSiteProps {
  onOpenAdmin: () => void;
}

export function PublicSite({onOpenAdmin}: PublicSiteProps) {
  const {lang, setLang, t, site, showToast} = useCms();
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [activeEntry, setActiveEntry] = useState<PostRecord | null>(null);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [loadingEntry, setLoadingEntry] = useState(false);

  // Comment form state
  const [commentName, setCommentName] = useState('');
  const [commentEmail, setCommentEmail] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const themeConfig = site?.activeTheme?.config ?? {
    accentColor: '#9A3412',
    backgroundColor: '#FBF9F5',
    surfaceColor: '#F4EFE6',
    textColor: '#1C1917',
    layoutVariant: 'broadsheet' as const,
    showHero: true,
    showReadingTime: true,
  };

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'all') params.set('category', selectedCategory);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await fetch(`/api/posts?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {posts: PostRecord[]};
        setPosts(data.posts);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  const openEntry = useCallback(async (slug: string) => {
    setActiveSlug(slug);
    setLoadingEntry(true);
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(slug)}`);
      if (res.ok) {
        const data = (await res.json()) as {post: PostRecord; comments: CommentRecord[]};
        setActiveEntry(data.post);
        setComments(data.comments);
        window.scrollTo({top: 0, behavior: 'smooth'});
      }
    } finally {
      setLoadingEntry(false);
    }
  }, []);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlug || !commentName.trim() || !commentBody.trim()) return;
    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(activeSlug)}/comments`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          author_name: commentName.trim(),
          author_email: commentEmail.trim(),
          content: commentBody.trim(),
        }),
      });
      const data = (await res.json()) as {comment?: CommentRecord; error?: string};
      if (!res.ok) throw new Error(data.error || 'Failed to post comment');
      if (data.comment) {
        setComments((prev) => [data.comment!, ...prev]);
      }
      setCommentName('');
      setCommentEmail('');
      setCommentBody('');
      showToast(t.commentPosted, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const siteTitle = lang === 'fa' ? site?.options.site_title_fa ?? t.brand : site?.options.site_title_en ?? t.brand;
  const siteTagline = lang === 'fa' ? site?.options.site_tagline_fa ?? '' : site?.options.site_tagline_en ?? '';
  const BackArrow = lang === 'fa' ? ArrowRight : ArrowLeft;
  const safeThemeCss = (site?.themeCss ?? '').replace(/<\/style/gi, '');

  const leadPost = posts[0] ?? null;
  const secondaryPosts = posts.slice(1, 3);
  const archivePosts = posts.slice(3);

  const headerMenus = (site?.menus ?? []).filter((m) => m.location === 'header').slice(0, 5);
  const footerMenus = (site?.menus ?? []).filter((m) => m.location === 'footer');
  const sidebarWidgets = (site?.widgets ?? []).filter((w) => w.area === 'sidebar');
  const footerWidgets = (site?.widgets ?? []).filter((w) => w.area === 'footer');

  const handleMenuClick = (item: {link_type: string; target: string}) => {
    if (item.link_type === 'home') {
      setActiveSlug(null);
      setActiveEntry(null);
      setSelectedCategory('all');
    } else if (item.link_type === 'page') {
      void openEntry(item.target);
    } else if (item.link_type === 'category') {
      setActiveSlug(null);
      setActiveEntry(null);
      setSelectedCategory(item.target);
    }
  };

  return (
    <div
      className="min-h-screen transition-colors duration-200"
      style={{
        backgroundColor: themeConfig.backgroundColor,
        color: themeConfig.textColor,
      }}
    >
      {safeThemeCss && <style>{safeThemeCss}</style>}

      {/* Strict 3-Zone Top Bar Contract */}
      <header
        className="border-b sticky top-0 z-30 backdrop-blur-md"
        style={{
          borderColor: 'rgba(15, 23, 42, 0.1)',
          backgroundColor: `${themeConfig.backgroundColor}eb`,
        }}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveSlug(null);
              setActiveEntry(null);
            }}
            className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity font-editorial-display"
          >
            {siteTitle}
          </button>

          {/* Zone 2: Dynamic Menu Links (4-5 concise single-line links) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {headerMenus.map((item) =>
              item.link_type === 'custom' && /^https?:\/\//i.test(item.target) ? (
                <a
                  key={item.id}
                  href={item.target}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="whitespace-nowrap shrink-0 hover:underline underline-offset-4 opacity-80 hover:opacity-100"
                >
                  {lang === 'fa' ? item.label_fa : item.label_en}
                </a>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMenuClick(item)}
                  className="whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer opacity-85 hover:opacity-100"
                >
                  {lang === 'fa' ? item.label_fa : item.label_en}
                </button>
              )
            )}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              style={{backgroundColor: themeConfig.accentColor}}
            >
              {t.adminPanel}
            </button>
          </div>
        </div>
      </header>

      {/* Operational Utility & Editorial Filter Toolbar */}
      <div className="border-b" style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}>
        <div className="max-w-6xl mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveSlug(null);
                setActiveEntry(null);
                setSelectedCategory('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all' && !activeSlug ? 'text-white' : 'opacity-70 hover:opacity-100'
              }`}
              style={
                selectedCategory === 'all' && !activeSlug
                  ? {backgroundColor: themeConfig.accentColor}
                  : {backgroundColor: themeConfig.surfaceColor}
              }
            >
              {t.allCategories}
            </button>
            {(site?.categories ?? []).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveSlug(null);
                  setActiveEntry(null);
                  setSelectedCategory(cat.slug);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat.slug && !activeSlug ? 'text-white' : 'opacity-70 hover:opacity-100'
                }`}
                style={
                  selectedCategory === cat.slug && !activeSlug
                    ? {backgroundColor: themeConfig.accentColor}
                    : {backgroundColor: themeConfig.surfaceColor}
                }
              >
                {lang === 'fa' ? cat.name_fa : cat.name_en}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 opacity-50 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setActiveSlug(null);
                  setActiveEntry(null);
                  setSearchQuery(e.target.value);
                }}
                placeholder={t.searchPlaceholder}
                className="ps-8 pe-3 py-1.5 text-xs rounded-md border focus:outline-none w-44 sm:w-56"
                style={{
                  borderColor: 'rgba(15, 23, 42, 0.14)',
                  backgroundColor: 'rgba(255,255,255,0.6)',
                }}
              />
            </div>

            {/* Bilingual Switcher */}
            <div
              className="flex items-center p-0.5 rounded-md border"
              style={{borderColor: 'rgba(15, 23, 42, 0.12)', backgroundColor: themeConfig.surfaceColor}}
            >
              <button
                type="button"
                onClick={() => setLang('fa')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'fa' ? 'bg-white text-slate-900 shadow-xs' : 'opacity-65 hover:opacity-100'
                }`}
              >
                فارسی
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'opacity-65 hover:opacity-100'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Public Content */}
      <main className="max-w-6xl mx-auto px-6 py-10">
        {activeSlug ? (
          /* Single Post / Page Reader View with Optional Theme Sidebar Widgets */
          <div
            className={
              sidebarWidgets.length > 0
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-12 items-start'
                : 'max-w-2xl mx-auto'
            }
          >
          <article className={sidebarWidgets.length > 0 ? 'lg:col-span-8 max-w-2xl' : 'w-full'}>
            <button
              type="button"
              onClick={() => {
                setActiveSlug(null);
                setActiveEntry(null);
              }}
              className="inline-flex items-center gap-2 text-xs font-medium opacity-70 hover:opacity-100 mb-8 cursor-pointer"
            >
              <BackArrow className="w-3.5 h-3.5" />
              <span>{t.home}</span>
            </button>

            {loadingEntry || !activeEntry ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-8 bg-black/10 rounded w-3/4" />
                <div className="h-4 bg-black/10 rounded w-1/3" />
                <div className="h-64 bg-black/10 rounded" />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs opacity-65 mb-3">
                  {activeEntry.categories.map((c, idx) => (
                    <React.Fragment key={c.id}>
                      {idx > 0 && <span aria-hidden="true">/</span>}
                      <span>{lang === 'fa' ? c.name_fa : c.name_en}</span>
                    </React.Fragment>
                  ))}
                  {activeEntry.categories.length > 0 && <span aria-hidden="true">·</span>}
                  <span className="tabular-nums">{formatCmsDate(activeEntry.created_at, lang)}</span>
                  {themeConfig.showReadingTime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {lang === 'fa' ? activeEntry.reading_minutes_fa : activeEntry.reading_minutes_en} {t.minRead}
                      </span>
                    </>
                  )}
                </div>

                <h1
                  className="text-3xl sm:text-4xl font-bold leading-tight mb-4 font-editorial-display"
                  style={{textWrap: 'balance'}}
                >
                  {lang === 'fa' ? activeEntry.title_fa : activeEntry.title_en}
                </h1>

                <p className="text-sm opacity-70 mb-6">{activeEntry.author_name}</p>

                {activeEntry.featured_image && (
                  <div className="mb-8 overflow-hidden rounded-lg border" style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}>
                    <EditorialImage
                      src={activeEntry.featured_image}
                      alt={lang === 'fa' ? activeEntry.title_fa : activeEntry.title_en}
                      className="w-full h-72 sm:h-96 object-cover"
                    />
                  </div>
                )}

                {(() => {
                  const hasBuilderPlugin = (site?.activePlugins ?? []).some((p) => p.slug === 'qalam-builder');
                  const qbSections = lang === 'fa' ? activeEntry.meta?.elementor_fa : activeEntry.meta?.elementor_en;
                  const hasQbLayout =
                    hasBuilderPlugin &&
                    Array.isArray(qbSections) &&
                    qbSections.some((sec) => sec.columns.some((col) => col.widgets.length > 0));

                  if (hasQbLayout && qbSections) {
                    return (
                      <div className="pb-10 border-b" style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}>
                        <QbSectionRenderer
                          sections={qbSections}
                          accentColor={themeConfig.accentColor}
                          surfaceColor={themeConfig.surfaceColor}
                          textColor={themeConfig.textColor}
                        />
                      </div>
                    );
                  }

                  return (
                    <div
                      className="cms-prose pb-10 border-b"
                      style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}
                      dangerouslySetInnerHTML={{
                        __html:
                          (lang === 'fa' ? activeEntry.rendered_html_fa : activeEntry.rendered_html_en) ?? '',
                      }}
                    />
                  );
                })()}

                {/* Comments Section for Posts */}
                {activeEntry.type === 'post' && site?.options.allow_comments && (
                  <section className="pt-10">
                    <h2 className="text-xl font-bold mb-6">
                      {t.comments} ({comments.length})
                    </h2>

                    <form
                      onSubmit={handleSubmitComment}
                      className="p-5 rounded-lg border mb-8 space-y-4"
                      style={{
                        borderColor: 'rgba(15, 23, 42, 0.1)',
                        backgroundColor: themeConfig.surfaceColor,
                      }}
                    >
                      <div className="text-sm font-semibold">{t.leaveComment}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={commentName}
                          onChange={(e) => setCommentName(e.target.value)}
                          placeholder={t.yourName}
                          className="px-3 py-2 text-sm rounded-md border bg-white/80 focus:outline-none"
                          style={{borderColor: 'rgba(15, 23, 42, 0.14)'}}
                        />
                        <input
                          type="email"
                          value={commentEmail}
                          onChange={(e) => setCommentEmail(e.target.value)}
                          placeholder={t.yourEmail}
                          className="px-3 py-2 text-sm rounded-md border bg-white/80 focus:outline-none"
                          style={{borderColor: 'rgba(15, 23, 42, 0.14)'}}
                        />
                      </div>
                      <textarea
                        required
                        rows={3}
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        placeholder={t.yourComment}
                        className="w-full px-3 py-2 text-sm rounded-md border bg-white/80 focus:outline-none"
                        style={{borderColor: 'rgba(15, 23, 42, 0.14)'}}
                      />
                      <button
                        type="submit"
                        disabled={submittingComment}
                        className="px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-50"
                        style={{backgroundColor: themeConfig.accentColor}}
                      >
                        {t.submitComment}
                      </button>
                    </form>

                    <div className="space-y-4">
                      {comments.map((cm) => (
                        <div
                          key={cm.id}
                          className="py-4 border-b"
                          style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}
                        >
                          <div className="flex items-center gap-2 text-xs opacity-70 mb-1.5">
                            <span className="font-semibold opacity-100">{cm.author_name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatCmsDate(cm.created_at, lang)}</span>
                          </div>
                          <p className="text-sm leading-relaxed">{cm.content}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </article>

          {sidebarWidgets.length > 0 && (
            <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
              {sidebarWidgets.map((w) => (
                <div
                  key={w.id}
                  className="p-5 rounded-lg border"
                  style={{borderColor: 'rgba(15, 23, 42, 0.1)', backgroundColor: themeConfig.surfaceColor}}
                >
                  <h3 className="text-xs font-bold mb-3 opacity-90">{lang === 'fa' ? w.title_fa : w.title_en}</h3>
                  {w.widget_type === 'recent_posts' && (
                    <ul className="space-y-2.5 text-xs">
                      {posts.slice(0, w.config.limit ?? 4).map((rp) => (
                        <li key={rp.id}>
                          <button
                            type="button"
                            onClick={() => void openEntry(rp.slug)}
                            className="text-start hover:underline underline-offset-4 cursor-pointer font-medium"
                          >
                            {lang === 'fa' ? rp.title_fa : rp.title_en}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {w.widget_type === 'categories' && (
                    <div className="space-y-1.5 text-xs">
                      {(site?.categories ?? []).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setActiveSlug(null);
                            setActiveEntry(null);
                            setSelectedCategory(cat.slug);
                          }}
                          className="flex items-center justify-between w-full py-1 hover:underline cursor-pointer"
                        >
                          <span>{lang === 'fa' ? cat.name_fa : cat.name_en}</span>
                          <span className="tabular-nums opacity-60">{cat.post_count ?? 0}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {w.widget_type === 'search' && (
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setActiveSlug(null);
                        setActiveEntry(null);
                        setSearchQuery(e.target.value);
                      }}
                      placeholder={t.searchPlaceholder}
                      className="w-full px-3 py-1.5 text-xs rounded border bg-white/80 focus:outline-none"
                      style={{borderColor: 'rgba(15, 23, 42, 0.14)'}}
                    />
                  )}
                  {w.widget_type === 'custom_text' && (
                    <p className="text-xs opacity-75 leading-relaxed">
                      {lang === 'fa' ? w.config.text_fa : w.config.text_en}
                    </p>
                  )}
                  {w.widget_type === 'plugin_widget' && (() => {
                    const pw = (site?.pluginWidgets ?? []).find((x) => x.id === w.config.plugin_widget_id) ?? site?.pluginWidgets?.[0];
                    if (!pw) return null;
                    return (
                      <div className="space-y-1.5 text-xs">
                        <p className="opacity-75 leading-relaxed">{lang === 'fa' ? pw.summary_fa : pw.summary_en}</p>
                        {pw.metricValue && (
                          <div className="pt-1 font-semibold tabular-nums" style={{color: themeConfig.accentColor}}>
                            {pw.metricValue}{' '}
                            <span className="font-normal opacity-70">
                              {lang === 'fa' ? pw.metricLabel_fa : pw.metricLabel_en}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </aside>
          )}
          </div>
        ) : (
          /* Theme-Driven Public Front Page */
          <>
            {/* Editorial Masthead Intro */}
            {siteTagline && (
              <div className="pb-8 mb-8 border-b" style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}>
                <p className="text-base sm:text-lg opacity-75 max-w-2xl leading-relaxed">{siteTagline}</p>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
                <div className="lg:col-span-7 h-80 bg-black/10 rounded-lg" />
                <div className="lg:col-span-5 space-y-4 py-4">
                  <div className="h-8 bg-black/10 rounded w-4/5" />
                  <div className="h-4 bg-black/10 rounded w-full" />
                  <div className="h-4 bg-black/10 rounded w-2/3" />
                </div>
              </div>
            ) : posts.length === 0 ? (
              <div className="py-20 text-center opacity-70">{t.noPostsFound}</div>
            ) : (
              <div className="space-y-14">
                {/* Tier 1: Lead Story Hero (respecting layoutVariant & showHero) */}
                {themeConfig.showHero && leadPost && (
                  <section
                    className={`grid grid-cols-1 ${
                      themeConfig.layoutVariant === 'journal' ? 'lg:grid-cols-1 max-w-3xl mx-auto' : 'lg:grid-cols-12'
                    } gap-8 items-stretch pb-12 border-b`}
                    style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}
                  >
                    <div
                      className={themeConfig.layoutVariant === 'journal' ? '' : 'lg:col-span-7 overflow-hidden rounded-lg border'}
                      style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}
                    >
                      <button
                        type="button"
                        onClick={() => void openEntry(leadPost.slug)}
                        className="block w-full h-full cursor-pointer text-start"
                      >
                        <EditorialImage
                          src={leadPost.featured_image}
                          alt={lang === 'fa' ? leadPost.title_fa : leadPost.title_en}
                          className="w-full h-72 lg:h-full min-h-[280px] object-cover hover:scale-[1.01] transition-transform duration-300"
                        />
                      </button>
                    </div>

                    <div
                      className={`${
                        themeConfig.layoutVariant === 'journal' ? '' : 'lg:col-span-5'
                      } flex flex-col justify-between py-2`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs opacity-65 mb-3">
                          <span className="font-semibold" style={{color: themeConfig.accentColor}}>
                            {t.leadStory}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatCmsDate(leadPost.created_at, lang)}</span>
                          {themeConfig.showReadingTime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {lang === 'fa' ? leadPost.reading_minutes_fa : leadPost.reading_minutes_en} {t.minRead}
                              </span>
                            </>
                          )}
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-bold leading-snug mb-4 theme-broadsheet-lead-title font-editorial-display">
                          <button
                            type="button"
                            onClick={() => void openEntry(leadPost.slug)}
                            className="text-start hover:underline underline-offset-4 cursor-pointer"
                          >
                            {lang === 'fa' ? leadPost.title_fa : leadPost.title_en}
                          </button>
                        </h1>

                        <p className="text-sm sm:text-base opacity-75 leading-relaxed mb-6">
                          {lang === 'fa' ? leadPost.excerpt_fa : leadPost.excerpt_en}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t" style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}>
                        <span className="text-xs opacity-70">{leadPost.author_name}</span>
                        <button
                          type="button"
                          onClick={() => void openEntry(leadPost.slug)}
                          className="text-xs font-semibold hover:underline underline-offset-4 cursor-pointer"
                          style={{color: themeConfig.accentColor}}
                        >
                          {t.readArticle}
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                {/* Tier 2: Secondary Features Grid */}
                {(themeConfig.showHero ? secondaryPosts : posts).length > 0 && (
                  <section>
                    <h2 className="text-lg font-bold mb-6">{t.latestDispatches}</h2>
                    <div
                      className={`grid grid-cols-1 ${
                        themeConfig.layoutVariant === 'journal'
                          ? 'md:grid-cols-1 max-w-3xl'
                          : 'md:grid-cols-2 lg:grid-cols-2'
                      } gap-8`}
                    >
                      {(themeConfig.showHero ? secondaryPosts : posts).map((post) => (
                        <article
                          key={post.id}
                          className="theme-minimal-card flex flex-col justify-between rounded-lg border overflow-hidden"
                          style={{
                            borderColor: 'rgba(15, 23, 42, 0.1)',
                            backgroundColor: themeConfig.layoutVariant === 'minimal-grid' ? themeConfig.surfaceColor : 'transparent',
                          }}
                        >
                          <div>
                            {post.featured_image && (
                              <button
                                type="button"
                                onClick={() => void openEntry(post.slug)}
                                className="block w-full cursor-pointer"
                              >
                                <EditorialImage
                                  src={post.featured_image}
                                  alt={lang === 'fa' ? post.title_fa : post.title_en}
                                  className="w-full h-52 object-cover"
                                />
                              </button>
                            )}
                            <div className="p-6">
                              <div className="flex flex-wrap items-center gap-2 text-xs opacity-65 mb-2.5">
                                {post.categories[0] && (
                                  <>
                                    <span>{lang === 'fa' ? post.categories[0].name_fa : post.categories[0].name_en}</span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span className="tabular-nums">{formatCmsDate(post.created_at, lang)}</span>
                                {themeConfig.showReadingTime && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      {lang === 'fa' ? post.reading_minutes_fa : post.reading_minutes_en} {t.minRead}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="text-xl font-bold leading-snug mb-2.5 font-editorial-display">
                                <button
                                  type="button"
                                  onClick={() => void openEntry(post.slug)}
                                  className="text-start hover:underline underline-offset-4 cursor-pointer"
                                >
                                  {lang === 'fa' ? post.title_fa : post.title_en}
                                </button>
                              </h3>

                              <p className="text-sm opacity-75 leading-relaxed">
                                {lang === 'fa' ? post.excerpt_fa : post.excerpt_en}
                              </p>
                            </div>
                          </div>

                          <div
                            className="px-6 py-3.5 border-t flex items-center justify-between text-xs"
                            style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}
                          >
                            <span className="opacity-70">{post.author_name}</span>
                            <button
                              type="button"
                              onClick={() => void openEntry(post.slug)}
                              className="font-semibold hover:underline underline-offset-4 cursor-pointer"
                              style={{color: themeConfig.accentColor}}
                            >
                              {t.readArticle}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* Tier 3: Compact Archive Rows */}
                {themeConfig.showHero && archivePosts.length > 0 && (
                  <section className="pt-4">
                    <h2 className="text-lg font-bold mb-4">{t.archiveIndex}</h2>
                    <div className="divide-y border-y" style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}>
                      {archivePosts.map((post) => (
                        <div
                          key={post.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2 text-xs opacity-65 mb-1">
                              {post.categories[0] && (
                                <>
                                  <span>{lang === 'fa' ? post.categories[0].name_fa : post.categories[0].name_en}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="tabular-nums">{formatCmsDate(post.created_at, lang)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void openEntry(post.slug)}
                              className="text-base font-semibold hover:underline underline-offset-4 text-start cursor-pointer"
                            >
                              {lang === 'fa' ? post.title_fa : post.title_en}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void openEntry(post.slug)}
                            className="text-xs font-semibold shrink-0 cursor-pointer hover:underline"
                            style={{color: themeConfig.accentColor}}
                          >
                            {t.readArticle}
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Clean Editorial Footer with Optional Footer Widgets & Dynamic Menu */}
      <footer className="border-t mt-16" style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}>
        {footerWidgets.length > 0 && (
          <div className="max-w-6xl mx-auto px-6 py-8 border-b grid grid-cols-1 md:grid-cols-3 gap-6" style={{borderColor: 'rgba(15, 23, 42, 0.08)'}}>
            {footerWidgets.map((w) => (
              <div key={w.id} className="space-y-2">
                <h4 className="text-xs font-bold">{lang === 'fa' ? w.title_fa : w.title_en}</h4>
                {w.widget_type === 'custom_text' && (
                  <p className="text-xs opacity-70 leading-relaxed">
                    {lang === 'fa' ? w.config.text_fa : w.config.text_en}
                  </p>
                )}
                {w.widget_type === 'categories' && (
                  <div className="flex flex-wrap gap-3 text-xs opacity-75">
                    {(site?.categories ?? []).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveSlug(null);
                          setActiveEntry(null);
                          setSelectedCategory(cat.slug);
                        }}
                        className="hover:underline cursor-pointer"
                      >
                        {lang === 'fa' ? cat.name_fa : cat.name_en}
                      </button>
                    ))}
                  </div>
                )}
                {w.widget_type === 'recent_posts' && (
                  <ul className="space-y-1.5 text-xs opacity-75">
                    {posts.slice(0, w.config.limit ?? 3).map((rp) => (
                      <li key={rp.id}>
                        <button
                          type="button"
                          onClick={() => void openEntry(rp.slug)}
                          className="hover:underline text-start cursor-pointer"
                        >
                          {lang === 'fa' ? rp.title_fa : rp.title_en}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {w.widget_type === 'search' && (
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setActiveSlug(null);
                      setActiveEntry(null);
                      setSearchQuery(e.target.value);
                    }}
                    placeholder={t.searchPlaceholder}
                    className="w-full px-3 py-1.5 text-xs rounded border bg-white/80 focus:outline-none"
                    style={{borderColor: 'rgba(15, 23, 42, 0.14)'}}
                  />
                )}
                {w.widget_type === 'plugin_widget' && (() => {
                  const pw = (site?.pluginWidgets ?? []).find((x) => x.id === w.config.plugin_widget_id) ?? site?.pluginWidgets?.[0];
                  if (!pw) return null;
                  return (
                    <p className="text-xs opacity-75 leading-relaxed">
                      {lang === 'fa' ? pw.summary_fa : pw.summary_en}
                      {pw.metricValue ? ` · ${pw.metricValue}` : ''}
                    </p>
                  );
                })()}
              </div>
            ))}
          </div>
        )}

        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs opacity-70">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold opacity-100">{siteTitle}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t.poweredByTheme}: {lang === 'fa' ? site?.activeTheme?.name_fa : site?.activeTheme?.name_en}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {t.activePluginsLabel}: {site?.activePlugins.length ?? 0}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {footerMenus.map((item) =>
              item.link_type === 'custom' && /^https?:\/\//i.test(item.target) ? (
                <a
                  key={item.id}
                  href={item.target}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {lang === 'fa' ? item.label_fa : item.label_en}
                </a>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMenuClick(item)}
                  className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  {lang === 'fa' ? item.label_fa : item.label_en}
                </button>
              )
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
