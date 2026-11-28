export type LangCode = 'fa' | 'en';
export type PostType = 'post' | 'page';
export type PostStatus = 'publish' | 'draft';
export type UserRole = 'admin' | 'editor' | 'author';

export interface BilingualText {
  fa: string;
  en: string;
}

export interface SiteOptions {
  site_title_fa: string;
  site_title_en: string;
  site_tagline_fa: string;
  site_tagline_en: string;
  default_lang: LangCode;
  posts_per_page: number;
  active_theme: string;
  allow_comments: boolean;
}

export interface CategoryRecord {
  id: number;
  slug: string;
  name_fa: string;
  name_en: string;
  description_fa: string;
  description_en: string;
  post_count?: number;
}

export interface PostMeta {
  seo_title?: string;
  seo_description?: string;
  reading_time_minutes?: number;
  custom_fields?: Record<string, string>;
}

export interface PostRecord {
  id: number;
  type: PostType;
  slug: string;
  title_fa: string;
  title_en: string;
  excerpt_fa: string;
  excerpt_en: string;
  content_fa: string;
  content_en: string;
  status: PostStatus;
  featured_image: string;
  author_id: number;
  author_name?: string;
  meta: PostMeta;
  categories: CategoryRecord[];
  created_at: string;
  updated_at: string;
  // Computed on render via hooks
  rendered_html_fa?: string;
  rendered_html_en?: string;
  reading_minutes_fa?: number;
  reading_minutes_en?: number;
}

export interface CommentRecord {
  id: number;
  post_id: number;
  post_title_fa?: string;
  post_title_en?: string;
  author_name: string;
  author_email: string;
  content: string;
  status: 'approved' | 'pending';
  created_at: string;
}

export interface MediaRecord {
  id: number;
  filename: string;
  url: string;
  mime_type: string;
  size_bytes: number;
  alt_fa: string;
  alt_en: string;
  created_at: string;
}

export interface ThemeConfig {
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  layoutVariant: 'broadsheet' | 'minimal-grid' | 'journal';
  showHero: boolean;
  showReadingTime: boolean;
  customCss?: string;
}

export interface ThemeManifest {
  slug: string;
  name_fa: string;
  name_en: string;
  version: string;
  author: string;
  description_fa: string;
  description_en: string;
  entry: string;
  styles?: string;
  defaultConfig: ThemeConfig;
}

export interface ThemeRecord {
  slug: string;
  name_fa: string;
  name_en: string;
  version: string;
  author: string;
  description_fa: string;
  description_en: string;
  active: boolean;
  config: ThemeConfig;
  installed_at: string;
}

export interface PluginSettingField {
  key: string;
  label_fa: string;
  label_en: string;
  type: 'text' | 'boolean' | 'number' | 'select';
  options?: string[];
  defaultValue: string | boolean | number;
}

export interface PluginManifest {
  slug: string;
  name_fa: string;
  name_en: string;
  version: string;
  author: string;
  description_fa: string;
  description_en: string;
  entry: string;
  settingsSchema?: PluginSettingField[];
}

export interface PluginRecord {
  slug: string;
  name_fa: string;
  name_en: string;
  version: string;
  author: string;
  description_fa: string;
  description_en: string;
  active: boolean;
  settings: Record<string, string | boolean | number>;
  settingsSchema: PluginSettingField[];
  compileError?: string | null;
  installed_at: string;
}

export interface AdminWidget {
  id: string;
  pluginSlug: string;
  title_fa: string;
  title_en: string;
  summary_fa: string;
  summary_en: string;
  metricValue?: string;
  metricLabel_fa?: string;
  metricLabel_en?: string;
}

export interface HookRegistrySnapshot {
  actions: Array<{ hook: string; pluginSlug: string; priority: number }>;
  filters: Array<{ hook: string; pluginSlug: string; priority: number }>;
  shortcodes: Array<{ tag: string; pluginSlug: string; description?: string }>;
  widgets: AdminWidget[];
  headInjections: Array<{ pluginSlug: string; html: string }>;
  footerInjections: Array<{ pluginSlug: string; html: string }>;
  pluginErrors: Array<{ pluginSlug: string; error: string }>;
}

export interface UserRecord {
  id: number;
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface PackageBundle {
  kind: 'theme' | 'plugin';
  manifest: ThemeManifest | PluginManifest;
  files: Record<string, string>;
}

export interface CompileDiagnostic {
  ok: boolean;
  errors: Array<{
    text: string;
    line?: number;
    column?: number;
  }>;
  compiledBytes?: number;
}
