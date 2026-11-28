import {useCallback, useEffect, useState} from 'react';
import {Code2, FileText, Layers, Palette, Puzzle} from 'lucide-react';
import type {HookRegistrySnapshot, PostRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';
import {formatCmsDate} from '../../i18n/translations.ts';

interface DashboardData {
  stats: {
    posts: number;
    pages: number;
    published: number;
    categories: number;
    themes: number;
    activePlugins: number;
    totalPlugins: number;
    media: number;
    comments: number;
  };
  recentPosts: PostRecord[];
  snapshot: HookRegistrySnapshot;
}

interface DashboardViewProps {
  onNavigate: (tab: string) => void;
}

export function DashboardView({onNavigate}: DashboardViewProps) {
  const {lang, t, apiFetch} = useCms();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardData>('/api/admin/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200/70 rounded-lg" />
          ))}
        </div>
        <div className="h-64 bg-slate-200/70 rounded-lg" />
      </div>
    );
  }

  const statItems = [
    {label: t.totalPosts, value: data.stats.posts, icon: FileText, tab: 'posts'},
    {label: t.totalPages, value: data.stats.pages, icon: Layers, tab: 'pages'},
    {
      label: t.activePluginsCount,
      value: `${data.stats.activePlugins}/${data.stats.totalPlugins}`,
      icon: Puzzle,
      tab: 'plugins',
    },
    {label: t.installedThemes, value: data.stats.themes, icon: Palette, tab: 'themes'},
  ];

  return (
    <div className="space-y-8">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="text-start bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500 mb-3">
                <span className="text-xs font-medium">{item.label}</span>
                <Icon className="w-4 h-4" />
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">{item.value}</div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Recent Content & Plugin Admin Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t.recentContent}</h2>
            <button
              type="button"
              onClick={() => onNavigate('posts')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {t.navPosts}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentPosts.map((post) => (
              <div key={post.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {lang === 'fa' ? post.title_fa : post.title_en}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span>{post.type === 'page' ? t.navPages : t.navPosts}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.status === 'publish' ? t.published : t.draft}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatCmsDate(post.updated_at, lang)}</span>
                  </div>
                </div>
                <span className="text-xs font-code text-slate-400 shrink-0 hidden sm:inline">/{post.slug}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Plugin-Registered Admin Widgets */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">{t.pluginWidgets}</h2>
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{t.navStudio}</span>
              </button>
            </div>

            {data.snapshot.widgets.length === 0 ? (
              <p className="text-xs text-slate-500">{t.emptyPosts}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.snapshot.widgets.map((w) => (
                  <div key={w.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <div className="text-sm font-medium text-slate-900">
                        {lang === 'fa' ? w.title_fa : w.title_en}
                      </div>
                      {w.metricValue && (
                        <span className="text-xs font-code text-slate-700 tabular-nums">{w.metricValue}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {lang === 'fa' ? w.summary_fa : w.summary_en}
                    </p>
                    <div className="text-[11px] font-code text-slate-400 mt-1">{w.pluginSlug}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registered Hooks & Shortcodes Summary */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">{t.registeredHooks}</h2>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-slate-50 rounded-md border border-slate-100">
                <div className="text-lg font-bold text-slate-900 tabular-nums">{data.snapshot.filters.length}</div>
                <div className="text-[11px] text-slate-500">Filters</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-md border border-slate-100">
                <div className="text-lg font-bold text-slate-900 tabular-nums">{data.snapshot.shortcodes.length}</div>
                <div className="text-[11px] text-slate-500">Shortcodes</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-md border border-slate-100">
                <div className="text-lg font-bold text-slate-900 tabular-nums">
                  {data.snapshot.headInjections.length}
                </div>
                <div className="text-[11px] text-slate-500">Head Tags</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
