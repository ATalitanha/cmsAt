import {useState} from 'react';
import {
  Code2,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  ListTree,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  Puzzle,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {useCms} from '../context/CmsContext.tsx';
import {DashboardView} from './admin/DashboardView.tsx';
import {DeveloperStudio} from './admin/DeveloperStudio.tsx';
import {ElementorBuilder} from './admin/ElementorBuilder.tsx';
import {MediaLibrary} from './admin/MediaLibrary.tsx';
import {MenusManager} from './admin/MenusManager.tsx';
import {PluginsManager} from './admin/PluginsManager.tsx';
import {PostsManager} from './admin/PostsManager.tsx';
import {SettingsView} from './admin/SettingsView.tsx';
import {ThemesManager} from './admin/ThemesManager.tsx';
import {WidgetsManager} from './admin/WidgetsManager.tsx';

interface AdminLayoutProps {
  onViewSite: () => void;
}

type AdminTab =
  | 'dashboard'
  | 'posts'
  | 'pages'
  | 'builder'
  | 'categories'
  | 'media'
  | 'menus'
  | 'widgets'
  | 'themes'
  | 'plugins'
  | 'studio'
  | 'comments'
  | 'settings';

export function AdminLayout({onViewSite}: AdminLayoutProps) {
  const {lang, setLang, t, user, logout} = useCms();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [studioTarget, setStudioTarget] = useState<{kind: 'theme' | 'plugin'; slug: string} | null>(null);
  const [builderPostId, setBuilderPostId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{id: AdminTab; label: string; icon: typeof LayoutDashboard}> = [
    {id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard},
    {id: 'posts', label: t.navPosts, icon: FileText},
    {id: 'pages', label: t.navPages, icon: Layers},
    {id: 'builder', label: t.navBuilder, icon: Sparkles},
    {id: 'categories', label: t.navCategories, icon: FolderOpen},
    {id: 'media', label: t.navMedia, icon: ImageIcon},
    {id: 'menus', label: t.navMenus, icon: ListTree},
    {id: 'widgets', label: t.navWidgets, icon: LayoutGrid},
    {id: 'themes', label: t.navThemes, icon: Palette},
    {id: 'plugins', label: t.navPlugins, icon: Puzzle},
    {id: 'studio', label: t.navStudio, icon: Code2},
    {id: 'comments', label: t.navComments, icon: MessageSquare},
    {id: 'settings', label: t.navSettings, icon: Settings},
  ];

  const activeNav = navItems.find((n) => n.id === activeTab);

  const openInStudio = (kind: 'theme' | 'plugin', slug: string) => {
    setStudioTarget({kind, slug});
    setActiveTab('studio');
  };

  const openInBuilder = (postId: number) => {
    setBuilderPostId(postId);
    setActiveTab('builder');
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-e border-slate-200 w-64">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <span className="text-base font-bold text-slate-900 tracking-tight font-editorial-display">{t.brand}</span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{user?.display_name}</div>
            <div className="text-[11px] font-code text-slate-500 truncate">@{user?.username}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="p-1.5 text-slate-400 hover:text-slate-900 rounded cursor-pointer"
            title={t.signOut}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{SidebarContent}</div>
          <div className="flex-1 bg-black/30" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{t.adminPanel}</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{activeNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center p-0.5 rounded-md border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setLang('fa')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  lang === 'fa' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                فارسی
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onViewSite}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t.backToSite}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && <DashboardView onNavigate={(tab) => setActiveTab(tab as AdminTab)} />}
          {activeTab === 'posts' && <PostsManager mode="post" onOpenBuilder={openInBuilder} />}
          {activeTab === 'pages' && <PostsManager mode="page" onOpenBuilder={openInBuilder} />}
          {activeTab === 'builder' && (
            <ElementorBuilder initialPostId={builderPostId} onNavigate={(tab) => setActiveTab(tab as AdminTab)} />
          )}
          {activeTab === 'categories' && <SettingsView section="categories" />}
          {activeTab === 'media' && <MediaLibrary />}
          {activeTab === 'menus' && <MenusManager />}
          {activeTab === 'widgets' && <WidgetsManager />}
          {activeTab === 'themes' && <ThemesManager onOpenInStudio={(kind, slug) => openInStudio(kind, slug)} />}
          {activeTab === 'plugins' && <PluginsManager onOpenInStudio={(kind, slug) => openInStudio(kind, slug)} />}
          {activeTab === 'studio' && <DeveloperStudio initialTarget={studioTarget} />}
          {activeTab === 'comments' && <SettingsView section="comments" />}
          {activeTab === 'settings' && <SettingsView section="settings" />}
        </main>
      </div>
    </div>
  );
}
