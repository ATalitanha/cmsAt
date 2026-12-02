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

export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'image'
  | 'quote'
  | 'callout'
  | 'code'
  | 'divider'
  | 'stats';

export interface ContentBlock {
  id: string;
  type: BlockType;
  text?: string;
  level?: 2 | 3;
  title?: string;
  author?: string;
  url?: string;
  caption?: string;
  language?: string;
  stats?: Array<{value: string; label: string}>;
}

export type QbWidgetType =
  | 'heading'
  | 'text'
  | 'image'
  | 'button'
  | 'hero'
  | 'feature'
  | 'stat'
  | 'pricing'
  | 'testimonial'
  | 'faq'
  | 'callout'
  | 'spacer'
  | 'divider';

export interface QbWidgetStyle {
  align?: 'start' | 'center' | 'end';
  color?: string;
  bgColor?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  radius?: 'none' | 'md' | 'lg';
  fontSize?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface QbWidget {
  id: string;
  type: QbWidgetType;
  data: {
    title?: string;
    subtitle?: string;
    text?: string;
    level?: 1 | 2 | 3;
    url?: string;
    label?: string;
    caption?: string;
    icon?: string;
    value?: string;
    author?: string;
    role?: string;
    price?: string;
    period?: string;
    features?: string;
    highlight?: boolean;
    height?: number;
    buttonVariant?: 'solid' | 'outline';
  };
  style?: QbWidgetStyle;
}

export interface QbColumn {
  id: string;
  widgets: QbWidget[];
}

export interface QbSection {
  id: string;
  columns: QbColumn[];
  settings: {
    bgColor?: string;
    paddingY?: 'sm' | 'md' | 'lg';
    gap?: 'sm' | 'md' | 'lg';
    boxed?: boolean;
    border?: boolean;
  };
}

export interface PostMeta {
  seo_title?: string;
  seo_description?: string;
  reading_time_minutes?: number;
  blocks_fa?: ContentBlock[];
  blocks_en?: ContentBlock[];
  elementor_fa?: QbSection[];
  elementor_en?: QbSection[];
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

export interface MenuItemRecord {
  id: number;
  location: 'header' | 'footer';
  label_fa: string;
  label_en: string;
  link_type: 'home' | 'page' | 'category' | 'custom';
  target: string;
  sort_order: number;
}

export interface WidgetRecord {
  id: number;
  area: 'sidebar' | 'footer';
  widget_type: 'search' | 'recent_posts' | 'categories' | 'custom_text' | 'plugin_widget';
  title_fa: string;
  title_en: string;
  config: {
    text_fa?: string;
    text_en?: string;
    limit?: number;
    plugin_widget_id?: string;
  };
  sort_order: number;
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

export interface PluginLogEntry {
  id: number;
  timestamp: string;
  pluginSlug: string;
  level: 'log' | 'warn' | 'error';
  message: string;
}

export interface HookRegistrySnapshot {
  actions: Array<{hook: string; pluginSlug: string; priority: number}>;
  filters: Array<{hook: string; pluginSlug: string; priority: number}>;
  shortcodes: Array<{tag: string; pluginSlug: string; description?: string}>;
  widgets: AdminWidget[];
  headInjections: Array<{pluginSlug: string; html: string}>;
  footerInjections: Array<{pluginSlug: string; html: string}>;
  pluginErrors: Array<{pluginSlug: string; error: string}>;
  logs: PluginLogEntry[];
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
