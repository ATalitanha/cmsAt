import AdmZip from 'adm-zip';
import fs from 'node:fs';
import path from 'node:path';
import type {PackageBundle, PluginManifest, ThemeManifest} from './types.ts';

export const CONTENT_ROOT = path.resolve(process.cwd(), 'cms-content');
export const THEMES_DIR = path.resolve(CONTENT_ROOT, 'themes');
export const PLUGINS_DIR = path.resolve(CONTENT_ROOT, 'plugins');
export const UPLOADS_DIR = path.resolve(CONTENT_ROOT, 'uploads');

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,48}$/;
const ALLOWED_CODE_EXTS = new Set(['.ts', '.tsx', '.css', '.json', '.md', '.txt', '.svg']);
export const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg']);

export function ensureContentDirs(): void {
  fs.mkdirSync(CONTENT_ROOT, {recursive: true});
  fs.mkdirSync(THEMES_DIR, {recursive: true});
  fs.mkdirSync(PLUGINS_DIR, {recursive: true});
  fs.mkdirSync(UPLOADS_DIR, {recursive: true});
}

export function isValidSlug(slug: string): boolean {
  return SLUG_REGEX.test(slug);
}

export function resolveSafeChildPath(baseDir: string, relativePath: string): string {
  const cleaned = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0') || cleaned.split('/').some((seg) => seg === '..' || seg === '.')) {
    throw new Error('Invalid relative path');
  }
  const resolved = path.resolve(baseDir, cleaned);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path escapes allowed directory');
  }
  return resolved;
}

export function getPackageDir(kind: 'theme' | 'plugin', slug: string): string {
  if (!isValidSlug(slug)) {
    throw new Error(`Invalid ${kind} slug`);
  }
  const base = kind === 'theme' ? THEMES_DIR : PLUGINS_DIR;
  return resolveSafeChildPath(base, slug);
}

export function listPackageFiles(kind: 'theme' | 'plugin', slug: string): Record<string, string> {
  const pkgDir = getPackageDir(kind, slug);
  if (!fs.existsSync(pkgDir)) return {};
  const result: Record<string, string> = {};

  const walk = (dir: string, prefix: string) => {
    const entries = fs.readdirSync(dir, {withFileTypes: true});
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = resolveSafeChildPath(pkgDir, rel);
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (ALLOWED_CODE_EXTS.has(ext)) {
          result[rel] = fs.readFileSync(full, 'utf8');
        }
      }
    }
  };

  walk(pkgDir, '');
  return result;
}

export function writePackageFile(kind: 'theme' | 'plugin', slug: string, filePath: string, content: string): void {
  const ext = path.extname(filePath).toLowerCase();
  if (!ALLOWED_CODE_EXTS.has(ext)) {
    throw new Error(`File extension "${ext}" is not permitted in ${kind} packages`);
  }
  const pkgDir = getPackageDir(kind, slug);
  fs.mkdirSync(pkgDir, {recursive: true});
  const target = resolveSafeChildPath(pkgDir, filePath);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, content, 'utf8');
}

export function deletePackageDir(kind: 'theme' | 'plugin', slug: string): void {
  const pkgDir = getPackageDir(kind, slug);
  if (fs.existsSync(pkgDir)) {
    fs.rmSync(pkgDir, {recursive: true, force: true});
  }
}

export function exportPackageToZipBuffer(kind: 'theme' | 'plugin', slug: string): Buffer {
  const files = listPackageFiles(kind, slug);
  const zip = new AdmZip();
  for (const [relPath, content] of Object.entries(files)) {
    zip.addFile(relPath, Buffer.from(content, 'utf8'));
  }
  return zip.toBuffer();
}

export function exportPackageToBundle(kind: 'theme' | 'plugin', slug: string): PackageBundle {
  const files = listPackageFiles(kind, slug);
  const manifestRaw = files['manifest.json'];
  if (!manifestRaw) {
    throw new Error('Package is missing manifest.json');
  }
  const manifest = JSON.parse(manifestRaw) as ThemeManifest | PluginManifest;
  return {kind, manifest, files};
}

export function parseZipUpload(buffer: Buffer): {manifest: Record<string, unknown>; files: Record<string, string>} {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries();
  if (entries.length === 0 || entries.length > 60) {
    throw new Error('Archive must contain between 1 and 60 files');
  }

  // Detect optional single root folder inside ZIP (e.g. my-plugin/manifest.json)
  const fileEntries = entries.filter((e) => !e.isDirectory && !e.entryName.startsWith('__MACOSX'));
  let stripPrefix = '';
  const hasRootManifest = fileEntries.some((e) => e.entryName.replace(/\\/g, '/') === 'manifest.json');
  if (!hasRootManifest && fileEntries.length > 0) {
    const firstParts = fileEntries[0].entryName.replace(/\\/g, '/').split('/');
    if (firstParts.length > 1) {
      const candidatePrefix = `${firstParts[0]}/`;
      if (fileEntries.every((e) => e.entryName.replace(/\\/g, '/').startsWith(candidatePrefix))) {
        stripPrefix = candidatePrefix;
      }
    }
  }

  const files: Record<string, string> = {};
  let totalBytes = 0;
  for (const entry of fileEntries) {
    let rel = entry.entryName.replace(/\\/g, '/');
    if (stripPrefix && rel.startsWith(stripPrefix)) {
      rel = rel.slice(stripPrefix.length);
    }
    if (!rel || rel.includes('..') || rel.startsWith('/')) {
      throw new Error(`Unsafe archive entry: ${entry.entryName}`);
    }
    const ext = path.extname(rel).toLowerCase();
    if (!ALLOWED_CODE_EXTS.has(ext)) {
      continue;
    }
    const data = entry.getData();
    totalBytes += data.length;
    if (totalBytes > 2 * 1024 * 1024) {
      throw new Error('Package size exceeds 2MB limit');
    }
    files[rel] = data.toString('utf8');
  }

  if (!files['manifest.json']) {
    throw new Error('Archive is missing manifest.json');
  }

  const manifest = JSON.parse(files['manifest.json']) as Record<string, unknown>;
  return {manifest, files};
}

export function seedStarterPackageFiles(): void {
  ensureContentDirs();

  // Starter Theme 1: Editorial Broadsheet
  const broadsheetDir = getPackageDir('theme', 'editorial-broadsheet');
  if (!fs.existsSync(path.join(broadsheetDir, 'manifest.json'))) {
    const manifest: ThemeManifest = {
      slug: 'editorial-broadsheet',
      name_fa: 'نشریه کلاسیک (Broadsheet)',
      name_en: 'Editorial Broadsheet',
      version: '1.2.0',
      author: 'QalamPress Studio',
      description_fa: 'قالب مجله‌ای و آرشیوی با کاغذ گرم، تیترهای برجسته و ستون مطالعه استاندارد برای نشریات حرفه‌ای.',
      description_en: 'Archival warm-paper editorial theme with 3-tier front-page hierarchy and 70ch reading measure.',
      entry: 'theme.ts',
      styles: 'styles.css',
      defaultConfig: {
        accentColor: '#9A3412',
        backgroundColor: '#FBF9F5',
        surfaceColor: '#F4EFE6',
        textColor: '#1C1917',
        layoutVariant: 'broadsheet',
        showHero: true,
        showReadingTime: true,
      },
    };
    writePackageFile('theme', 'editorial-broadsheet', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'theme',
      'editorial-broadsheet',
      'theme.ts',
      `// QalamPress Theme Definition (TypeScript)
export const theme = {
  slug: 'editorial-broadsheet',
  supports: ['rtl', 'ltr', 'hero-lead', 'reading-progress'],
  setup(cms: any) {
    cms.addFilter('excerptLength', () => 160);
  }
};
`
    );
    writePackageFile(
      'theme',
      'editorial-broadsheet',
      'styles.css',
      `/* Editorial Broadsheet Theme Styles */
.theme-broadsheet-divider {
  border-color: rgba(28, 25, 23, 0.12);
}
.theme-broadsheet-lead-title {
  letter-spacing: -0.02em;
  text-wrap: balance;
}
`
    );
  }

  // Starter Theme 2: Minimal Studio
  const minimalDir = getPackageDir('theme', 'minimal-studio');
  if (!fs.existsSync(path.join(minimalDir, 'manifest.json'))) {
    const manifest: ThemeManifest = {
      slug: 'minimal-studio',
      name_fa: 'استودیو مینیمال',
      name_en: 'Minimal Studio',
      version: '1.0.4',
      author: 'QalamPress Studio',
      description_fa: 'چیدمان گالری معاصر با پس‌زمینه سفید خالص، کارت‌های شبکه‌ای منظم و کنتراست جوهر تیره.',
      description_en: 'Contemporary gallery theme with crisp pure white canvas, geometric grid cards, and deep ink contrast.',
      entry: 'theme.ts',
      styles: 'styles.css',
      defaultConfig: {
        accentColor: '#0F172A',
        backgroundColor: '#FFFFFF',
        surfaceColor: '#F8FAFC',
        textColor: '#0A0A0A',
        layoutVariant: 'minimal-grid',
        showHero: true,
        showReadingTime: true,
      },
    };
    writePackageFile('theme', 'minimal-studio', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'theme',
      'minimal-studio',
      'theme.ts',
      `// Minimal Studio Theme Definition (TypeScript)
export const theme = {
  slug: 'minimal-studio',
  supports: ['rtl', 'ltr', 'grid-layout', 'clean-cards'],
  setup(cms: any) {
    cms.addFilter('excerptLength', () => 130);
  }
};
`
    );
    writePackageFile(
      'theme',
      'minimal-studio',
      'styles.css',
      `/* Minimal Studio Theme Styles */
.theme-minimal-card {
  transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
.theme-minimal-card:hover {
  transform: translateY(-2px);
}
`
    );
  }

  // Starter Plugin 1: Reading Time & Table of Contents
  const readingDir = getPackageDir('plugin', 'reading-time-toc');
  if (!fs.existsSync(path.join(readingDir, 'manifest.json'))) {
    const manifest: PluginManifest = {
      slug: 'reading-time-toc',
      name_fa: 'زمان مطالعه و فهرست مطالب',
      name_en: 'Reading Time & TOC',
      version: '1.1.0',
      author: 'QalamPress Core',
      description_fa: 'محاسبه خودکار مدت زمان مطالعه بر اساس کلمات فارسی/انگلیسی و افزودن فهرست تیترها در ابتدای مقاله.',
      description_en: 'Calculates reading time from Persian/English word counts and injects a clean Table of Contents.',
      entry: 'index.ts',
      settingsSchema: [
        {
          key: 'wordsPerMinute',
          label_fa: 'سرعت مطالعه (کلمه در دقیقه)',
          label_en: 'Reading Speed (WPM)',
          type: 'number',
          defaultValue: 180,
        },
        {
          key: 'injectToc',
          label_fa: 'نمایش فهرست سرفصل‌ها در ابتدای مقاله',
          label_en: 'Inject Table of Contents',
          type: 'boolean',
          defaultValue: true,
        },
      ],
    };
    writePackageFile('plugin', 'reading-time-toc', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'plugin',
      'reading-time-toc',
      'index.ts',
      `// Reading Time & Table of Contents Plugin
export default function register(cms: any) {
  const wpm = Number(cms.settings.wordsPerMinute) || 180;
  const showToc = cms.settings.injectToc !== false;

  cms.addFilter('postReadingMinutes', (_val: number, ctx: { rawText: string }) => {
    const words = ctx.rawText.trim().split(/\\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / wpm));
  });

  cms.addFilter('filterPostHtml', (html: string, ctx: { lang: 'fa' | 'en'; rawText: string }) => {
    if (!showToc) return html;
    const headings: Array<{ id: string; text: string }> = [];
    let index = 0;
    const withAnchors = html.replace(/<h2([^>]*)>(.*?)<\\/h2>/gi, (_m, attrs, inner) => {
      index += 1;
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      const id = 'section-' + index;
      headings.push({ id, text: clean });
      return '<h2 id="' + id + '"' + attrs + '>' + inner + '</h2>';
    });

    if (headings.length < 2) return withAnchors;
    const title = ctx.lang === 'fa' ? 'فهرست مطالب' : 'Table of Contents';
    const items = headings
      .map((h) => '<li><a href="#' + h.id + '">' + cms.escapeHtml(h.text) + '</a></li>')
      .join('');
    const tocHtml = '<nav class="cms-toc"><div class="cms-toc-title">' + title + '</div><ul>' + items + '</ul></nav>';
    return tocHtml + withAnchors;
  });

  cms.registerAdminWidget({
    id: 'reading-speed-widget',
    title_fa: 'شاخص خوانایی مقالات',
    title_en: 'Editorial Readability',
    summary_fa: 'فهرست خودکار مطالب و محاسبه زمان مطالعه برای تمام مقالات فعال است.',
    summary_en: 'Automatic TOC & reading-time estimation is active across all posts.',
    metricValue: String(wpm) + ' WPM',
    metricLabel_fa: 'سرعت معیار',
    metricLabel_en: 'Baseline WPM'
  });
}
`
    );
  }

  // Starter Plugin 2: Shortcode Pack & Callouts
  const shortcodeDir = getPackageDir('plugin', 'shortcode-pack');
  if (!fs.existsSync(path.join(shortcodeDir, 'manifest.json'))) {
    const manifest: PluginManifest = {
      slug: 'shortcode-pack',
      name_fa: 'بسته کدهای کوتاه (Shortcodes)',
      name_en: 'Shortcode Pack & Callouts',
      version: '1.0.2',
      author: 'QalamPress Core',
      description_fa: 'پشتیبانی از کدهای کوتاه [callout]، [quote] و [stat] درون ویرایشگر نوشته‌ها و برگه‌ها.',
      description_en: 'Enables [callout], [quote], and [stat] shortcodes inside posts and pages.',
      entry: 'index.ts',
      settingsSchema: [
        {
          key: 'enableQuoteAttribution',
          label_fa: 'نمایش نام نویسنده در نقل‌قول‌ها',
          label_en: 'Show Author in Quotes',
          type: 'boolean',
          defaultValue: true,
        },
      ],
    };
    writePackageFile('plugin', 'shortcode-pack', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'plugin',
      'shortcode-pack',
      'index.ts',
      `// Shortcode Pack Plugin
export default function register(cms: any) {
  cms.registerShortcode('callout', (attrs: Record<string, string>, inner: string) => {
    const title = attrs.title ? '<div class="cms-callout-title">' + cms.escapeHtml(attrs.title) + '</div>' : '';
    return '<div class="cms-callout">' + title + '<div>' + cms.escapeHtml(inner.trim()) + '</div></div>';
  }, 'Render an editorial note box: [callout title="Note"]Text[/callout]');

  cms.registerShortcode('quote', (attrs: Record<string, string>, inner: string) => {
    const showAuthor = cms.settings.enableQuoteAttribution !== false;
    const author = showAuthor && attrs.author ? '<footer style="font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">— ' + cms.escapeHtml(attrs.author) + '</footer>' : '';
    return '<blockquote>' + cms.escapeHtml(inner.trim()) + author + '</blockquote>';
  }, 'Render a pull quote: [quote author="Name"]Text[/quote]');

  cms.registerShortcode('stat', (attrs: Record<string, string>) => {
    const value = cms.escapeHtml(attrs.value || '—');
    const label = cms.escapeHtml(attrs.label || '');
    return '<div class="cms-stat-card"><div class="cms-stat-value">' + value + '</div><div class="cms-stat-label">' + label + '</div></div>';
  }, 'Render a metric highlight: [stat value="99.9%" label="Uptime" /]');
}
`
    );
  }

  // Starter Plugin 3: SEO & OpenGraph Meta
  const seoDir = getPackageDir('plugin', 'seo-opengraph-meta');
  if (!fs.existsSync(path.join(seoDir, 'manifest.json'))) {
    const manifest: PluginManifest = {
      slug: 'seo-opengraph-meta',
      name_fa: 'سئو و متای شبکه‌های اجتماعی',
      name_en: 'SEO & OpenGraph Meta',
      version: '1.0.0',
      author: 'QalamPress Core',
      description_fa: 'افزودن متاتگ‌های ساختاریافته به بخش Head سایت و گزارش وضعیت سئوی نوشته‌ها در پیشخوان.',
      description_en: 'Injects structured meta tags into site head and surfaces SEO completeness in the dashboard.',
      entry: 'index.ts',
      settingsSchema: [
        {
          key: 'siteHandle',
          label_fa: 'شناسه توییتر / شبکه اجتماعی',
          label_en: 'Social Handle',
          type: 'text',
          defaultValue: '@qalampress',
        },
      ],
    };
    writePackageFile('plugin', 'seo-opengraph-meta', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'plugin',
      'seo-opengraph-meta',
      'index.ts',
      `// SEO & OpenGraph Meta Plugin
export default function register(cms: any) {
  const handle = String(cms.settings.siteHandle || '@qalampress');

  cms.injectHead('<meta name="generator" content="QalamPress TypeScript CMS" />');
  cms.injectHead('<meta name="twitter:site" content="' + cms.escapeHtml(handle) + '" />');

  cms.registerAdminWidget({
    id: 'seo-health-widget',
    title_fa: 'وضعیت سئو و متادیتا',
    title_en: 'SEO & OpenGraph Status',
    summary_fa: 'تگ‌های OpenGraph و متای توصیفی برای موتورهای جستجو در خروجی صفحات تزریق می‌شوند.',
    summary_en: 'OpenGraph and structured metadata tags are actively injected into rendered pages.',
    metricValue: handle,
    metricLabel_fa: 'شناسه متصل',
    metricLabel_en: 'Connected Handle'
  });
}
`
    );
  }

  // Starter Plugin 4: QalamBuilder Visual Page Builder (Elementor-style)
  const builderDir = getPackageDir('plugin', 'qalam-builder');
  if (!fs.existsSync(path.join(builderDir, 'manifest.json'))) {
    const manifest: PluginManifest = {
      slug: 'qalam-builder',
      name_fa: 'صفحه‌ساز بصری قلم‌ساز (شبیه المنتور)',
      name_en: 'QalamBuilder Visual Builder (Elementor)',
      version: '2.0.0',
      author: 'QalamPress Studio',
      description_fa: 'افزونه صفحه‌ساز بصری کشیدن و رها کردن با بخش‌ها، ستون‌های ریسپانسیو، قالب‌های آماده و ویجت‌های المنتوری.',
      description_en: 'Drag-and-drop visual section & column page builder plugin with live canvas, styling inspector, and pro widgets.',
      entry: 'index.ts',
      settingsSchema: [
        {
          key: 'containerWidth',
          label_fa: 'حداکثر عرض کانتینر صفحات',
          label_en: 'Default Container Width',
          type: 'select',
          options: ['960px', '1140px', '1280px'],
          defaultValue: '1140px',
        },
        {
          key: 'enableSectionAnimations',
          label_fa: 'فعال‌سازی انیمیشن‌های ظریف نمایش',
          label_en: 'Enable Subtle Reveal Transitions',
          type: 'boolean',
          defaultValue: true,
        },
      ],
    };
    writePackageFile('plugin', 'qalam-builder', 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'plugin',
      'qalam-builder',
      'index.ts',
      `// QalamBuilder (Elementor-style) Visual Page Builder Plugin
export default function register(cms: any) {
  const safeUrl = (raw: string) => {
    const u = String(raw || '').trim();
    return /^(https?:\\/\\/|\\/[^/]|#)/i.test(u) ? u : '#';
  };

  cms.registerShortcode('qb_hero', (attrs: Record<string, string>) => {
    const title = cms.escapeHtml(attrs.title || '');
    const subtitle = attrs.subtitle ? '<p class="qb-hero-sub">' + cms.escapeHtml(attrs.subtitle) + '</p>' : '';
    const btn = attrs.btn
      ? '<a class="qb-btn" href="' + cms.escapeHtml(safeUrl(attrs.url || '#')) + '">' + cms.escapeHtml(attrs.btn) + '</a>'
      : '';
    return '<div class="qb-hero"><h2>' + title + '</h2>' + subtitle + btn + '</div>';
  }, 'Render a visual hero banner: [qb_hero title="..." subtitle="..." btn="..." url="..." /]');

  cms.registerShortcode('qb_button', (attrs: Record<string, string>) => {
    const label = cms.escapeHtml(attrs.label || 'Click');
    const url = cms.escapeHtml(safeUrl(attrs.url || '#'));
    const variant = attrs.style === 'outline' ? 'qb-btn qb-btn-outline' : 'qb-btn';
    return '<p><a class="' + variant + '" href="' + url + '">' + label + '</a></p>';
  }, 'Render a CTA button: [qb_button label="Start" url="https://..." /]');

  cms.registerShortcode('qb_feature', (attrs: Record<string, string>) => {
    const title = cms.escapeHtml(attrs.title || '');
    const desc = cms.escapeHtml(attrs.desc || '');
    return '<div class="qb-feature"><div class="qb-feature-title">' + title + '</div><p class="qb-feature-desc">' + desc + '</p></div>';
  }, 'Render a feature card: [qb_feature title="..." desc="..." /]');

  cms.registerShortcode('qb_pricing', (attrs: Record<string, string>) => {
    const plan = cms.escapeHtml(attrs.plan || '');
    const price = cms.escapeHtml(attrs.price || '');
    const period = attrs.period ? '<span class="qb-price-period">/' + cms.escapeHtml(attrs.period) + '</span>' : '';
    const items = String(attrs.features || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((item) => '<li>' + cms.escapeHtml(item) + '</li>')
      .join('');
    const btn = attrs.btn
      ? '<a class="qb-btn" href="' + cms.escapeHtml(safeUrl(attrs.url || '#')) + '">' + cms.escapeHtml(attrs.btn) + '</a>'
      : '';
    return '<div class="qb-pricing"><div class="qb-pricing-plan">' + plan + '</div><div class="qb-pricing-price">' + price + period + '</div><ul>' + items + '</ul>' + btn + '</div>';
  }, 'Render a pricing plan card');

  cms.registerShortcode('qb_faq', (attrs: Record<string, string>) => {
    const q = cms.escapeHtml(attrs.q || '');
    const a = cms.escapeHtml(attrs.a || '');
    return '<details class="qb-faq"><summary>' + q + '</summary><div class="qb-faq-body">' + a + '</div></details>';
  }, 'Render an interactive FAQ accordion item');

  cms.registerShortcode('qb_spacer', (attrs: Record<string, string>) => {
    const h = Math.min(160, Math.max(8, Number(attrs.height) || 32));
    return '<div style="height:' + h + 'px"></div>';
  }, 'Render vertical spacing');

  cms.registerAdminWidget({
    id: 'qalam-builder-status',
    title_fa: 'صفحه‌ساز بصری قلم‌ساز',
    title_en: 'QalamBuilder Visual Studio',
    summary_fa: 'ویرایشگر بصری کشیدن و رها کردن المنتوری برای طراحی صفحات فرود و مقالات آماده استفاده است.',
    summary_en: 'Elementor-style section & column visual page builder is active and ready.',
    metricValue: String(cms.settings.containerWidth || '1140px'),
    metricLabel_fa: 'عرض کانتینر',
    metricLabel_en: 'Container Width'
  });

  console.log('QalamBuilder Visual Page Builder initialized (container: ' + (cms.settings.containerWidth || '1140px') + ')');
}
`
    );
  }
}
