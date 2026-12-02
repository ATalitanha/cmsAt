import Database from 'better-sqlite3';
import path from 'node:path';
import {CONTENT_ROOT, ensureContentDirs, listPackageFiles, seedStarterPackageFiles} from './content-fs.ts';
import type {
  CategoryRecord,
  CommentRecord,
  MediaRecord,
  MenuItemRecord,
  PluginManifest,
  PluginRecord,
  PostMeta,
  PostRecord,
  SiteOptions,
  ThemeConfig,
  ThemeManifest,
  ThemeRecord,
  WidgetRecord,
} from './types.ts';

export function initDatabase(): Database.Database {
  ensureContentDirs();
  seedStarterPackageFiles();

  const dbPath = path.join(CONTENT_ROOT, 'qalampress.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS options (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name_fa TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_fa TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'post',
      slug TEXT UNIQUE NOT NULL,
      title_fa TEXT NOT NULL,
      title_en TEXT NOT NULL,
      excerpt_fa TEXT NOT NULL DEFAULT '',
      excerpt_en TEXT NOT NULL DEFAULT '',
      content_fa TEXT NOT NULL DEFAULT '',
      content_en TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'publish',
      featured_image TEXT NOT NULL DEFAULT '',
      author_id INTEGER NOT NULL DEFAULT 1,
      author_name TEXT NOT NULL DEFAULT 'QalamPress Editorial',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_categories (
      post_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      PRIMARY KEY (post_id, category_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      author_name TEXT NOT NULL,
      author_email TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      alt_fa TEXT NOT NULL DEFAULT '',
      alt_en TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS themes (
      slug TEXT PRIMARY KEY,
      name_fa TEXT NOT NULL,
      name_en TEXT NOT NULL,
      version TEXT NOT NULL,
      author TEXT NOT NULL,
      description_fa TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL,
      installed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plugins (
      slug TEXT PRIMARY KEY,
      name_fa TEXT NOT NULL,
      name_en TEXT NOT NULL,
      version TEXT NOT NULL,
      author TEXT NOT NULL,
      description_fa TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 0,
      settings_json TEXT NOT NULL DEFAULT '{}',
      settings_schema_json TEXT NOT NULL DEFAULT '[]',
      installed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location TEXT NOT NULL DEFAULT 'header',
      label_fa TEXT NOT NULL,
      label_en TEXT NOT NULL,
      link_type TEXT NOT NULL DEFAULT 'page',
      target TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS widgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      area TEXT NOT NULL DEFAULT 'sidebar',
      widget_type TEXT NOT NULL,
      title_fa TEXT NOT NULL,
      title_en TEXT NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database): void {
  const now = new Date().toISOString();

  // Options
  const existingOpt = db.prepare('SELECT COUNT(*) as cnt FROM options').get() as {cnt: number};
  if (existingOpt.cnt === 0) {
    const insertOpt = db.prepare('INSERT OR IGNORE INTO options (key, value) VALUES (?, ?)');
    const defaults: Record<string, string> = {
      site_title_fa: 'نشریه قلم‌پرس',
      site_title_en: 'QalamPress Journal',
      site_tagline_fa: 'معماری نشر مدرن، مهندسی تایپ‌اسکریپت و طراحی سیستم‌های محتوا',
      site_tagline_en: 'Modern publishing architecture, TypeScript engineering, and editorial craft.',
      default_lang: 'fa',
      posts_per_page: '10',
      active_theme: 'editorial-broadsheet',
      allow_comments: 'true',
    };
    for (const [k, v] of Object.entries(defaults)) {
      insertOpt.run(k, v);
    }
  }

  // Sync starter themes from filesystem if table empty
  const themeCount = db.prepare('SELECT COUNT(*) as cnt FROM themes').get() as {cnt: number};
  if (themeCount.cnt === 0) {
    const insertTheme = db.prepare(`
      INSERT INTO themes (slug, name_fa, name_en, version, author, description_fa, description_en, active, config_json, installed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const slug of ['editorial-broadsheet', 'minimal-studio']) {
      const files = listPackageFiles('theme', slug);
      if (files['manifest.json']) {
        const m = JSON.parse(files['manifest.json']) as ThemeManifest;
        insertTheme.run(
          m.slug,
          m.name_fa,
          m.name_en,
          m.version,
          m.author,
          m.description_fa,
          m.description_en,
          slug === 'editorial-broadsheet' ? 1 : 0,
          JSON.stringify(m.defaultConfig),
          now
        );
      }
    }
  }

  // Sync starter plugins from filesystem (idempotent so newly bundled plugins install cleanly)
  const insertPlugin = db.prepare(`
    INSERT OR IGNORE INTO plugins (slug, name_fa, name_en, version, author, description_fa, description_en, active, settings_json, settings_schema_json, installed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const slug of ['reading-time-toc', 'shortcode-pack', 'seo-opengraph-meta', 'qalam-builder']) {
    const files = listPackageFiles('plugin', slug);
    if (files['manifest.json']) {
      const m = JSON.parse(files['manifest.json']) as PluginManifest;
      const defaults: Record<string, unknown> = {};
      for (const field of m.settingsSchema ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      insertPlugin.run(
        m.slug,
        m.name_fa,
        m.name_en,
        m.version,
        m.author,
        m.description_fa,
        m.description_en,
        1,
        JSON.stringify(defaults),
        JSON.stringify(m.settingsSchema ?? []),
        now
      );
    }
  }

  // Categories
  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as {cnt: number};
  if (catCount.cnt === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (slug, name_fa, name_en, description_fa, description_en) VALUES (?, ?, ?, ?, ?)'
    );
    insertCat.run('architecture', 'معماری نرم‌افزار', 'Architecture', 'الگوهای طراحی و ساختارهای ماژولار', 'Modular systems & software patterns');
    insertCat.run('typography', 'تایپوگرافی و نشر', 'Typography', 'هنر حروف‌چینی و صفحه‌آرایی دیجیتال', 'Digital typesetting & editorial layout');
    insertCat.run('plugins', 'افزونه‌نویسی', 'Plugins & Hooks', 'توسعه قلاب‌ها و اکستنشن‌های تایپ‌اسکریپت', 'TypeScript hooks, filters & extensions');
  }

  // Media
  const mediaCount = db.prepare('SELECT COUNT(*) as cnt FROM media').get() as {cnt: number};
  if (mediaCount.cnt === 0) {
    const insertMedia = db.prepare(
      'INSERT INTO media (filename, url, mime_type, size_bytes, alt_fa, alt_en, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertMedia.run(
      'hero_editorial_desk.jpg',
      '/src/assets/images/hero_editorial_desk_1795902718141.jpg',
      'image/jpeg',
      245000,
      'میز تحریر مینیمال و دفترچه نشر',
      'Minimalist sunlit publishing desk',
      now
    );
    insertMedia.run(
      'post_modular_architecture.jpg',
      '/src/assets/images/post_modular_architecture_1795902717533.jpg',
      'image/jpeg',
      210000,
      'بلوک‌های ماژولار معماری سیستم',
      'Modular aluminum and walnut architectural blocks',
      now
    );
    insertMedia.run(
      'post_typography_press.jpg',
      '/src/assets/images/post_typography_press_1795902718748.jpg',
      'image/jpeg',
      228000,
      'حروف سربی چاپ و طراحی شبکه صفحه',
      'Vintage metal letterpress type and grid sketches',
      now
    );
    insertMedia.run(
      'post_minimal_studio.jpg',
      '/src/assets/images/post_minimal_studio_1795902719808.jpg',
      'image/jpeg',
      215000,
      'فضای استودیو طراحی مدرن و آرام',
      'Calm sunlit minimalist design studio',
      now
    );
  }

  // Starter Posts & Pages
  const postCount = db.prepare('SELECT COUNT(*) as cnt FROM posts').get() as {cnt: number};
  if (postCount.cnt === 0) {
    const insertPost = db.prepare(`
      INSERT INTO posts (type, slug, title_fa, title_en, excerpt_fa, excerpt_en, content_fa, content_en, status, featured_image, author_id, author_name, meta_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPostCat = db.prepare('INSERT OR IGNORE INTO post_categories (post_id, category_id) VALUES (?, ?)');

    const p1 = insertPost.run(
      'post',
      'typescript-hook-architecture',
      'معماری قلاب‌ها و فیلترها در سیستم‌های مدیریت محتوای تایپ‌اسکریپت',
      'Hook & Filter Architecture in TypeScript Content Systems',
      'چگونه الگوی کلاسیک Action و Filter در وردپرس را می‌توان با ایمنی تایپ و کامپایل زنده در تایپ‌اسکریپت بازآفرینی کرد.',
      'How classic WordPress Actions and Filters can be reimagined with strict TypeScript compilation and isolated runtime execution.',
      `سیستم‌های مدیریت محتوای موفق، قدرت خود را نه فقط از هسته اولیه، بلکه از قابلیت گسترش‌پذیری توسط قالب‌ها و افزونه‌ها می‌گیرند. در **قلم‌پرس**، هر افزونه می‌تواند بدون دست‌کاری کد هسته، به نقاط کلیدی چرخه حیات محتوا متصل شود.

## جداسازی هسته از افزونه‌ها

وقتی یک نوشته ذخیره یا رندر می‌شود، هسته سیستم داده‌ها را از رجیستری قلاب‌ها (` + '`HookRegistry`' + `) عبور می‌دهد. این الگو دو نوع قلاب اصلی را ارائه می‌دهد:

- **Action Hooks**: برای اجرای عملیات جانبی مانند تزریق متاتگ به هدر یا ثبت ویجت در پیشخوان.
- **Filter Hooks**: برای تغییر و غنی‌سازی داده‌ها، مانند محاسبه زمان مطالعه یا افزودن فهرست مطالب.

[callout title="نکته معماری"]این نوشته هم‌اکنون توسط افزونه‌های فعال «زمان مطالعه» و «بسته کدهای کوتاه» پردازش شده است. می‌توانید سورس کد آن‌ها را در استودیو توسعه ویرایش کنید.[/callout]

## اجرای ایمن و کامپایل زنده

در استودیوی داخلی قلم‌پرس، کدهای تایپ‌اسکریپت بلافاصله با کامپایلر ` + '`esbuild`' + ` بررسی و به جاوااسکریپت استاندارد تبدیل می‌شوند تا هر خطای نگارشی پیش از اجرا شناسایی شود.

[quote author="تیم مهندسی قلم‌پرس"]نرم‌افزار خوب تنها ابزار نوشتن نیست؛ بستری است که به نویسنده و توسعه‌دهنده اجازه می‌دهد زبان مشترک خودشان را بسازند.[/quote]

## جمع‌بندی

با ترکیب SQLite برای پایداری داده‌ها و فایل‌سیستم محلی برای نگهداری سورس قالب‌ها و افزونه‌ها، این سیستم هم ساده است و هم آماده توسعه حرفه‌ای.`,
      `Successful content management systems derive their longevity not from a monolithic core, but from an expressive extension model. In **QalamPress**, every plugin attaches to lifecycle events without modifying core files.

## Decoupling Core from Extensions

Whenever an article is rendered or saved, the core passes the payload through a central \`HookRegistry\`. This pattern exposes two primary primitives:

- **Action Hooks**: Trigger side effects such as injecting head tags or registering dashboard widgets.
- **Filter Hooks**: Transform content streams—for example, computing reading time or prepending a table of contents.

[callout title="Architecture Note"]This article is actively processed by the Reading Time & Shortcode Pack plugins. Open the Developer Studio in Admin to inspect or modify their TypeScript source live.[/callout]

## Live Compilation & Isolated Execution

Inside the built-in Developer Studio, every save runs \`esbuild\` compilation diagnostics in milliseconds, catching syntax issues before reloading the active plugin inside a constrained runtime context.

[quote author="QalamPress Engineering"]Great publishing software is not merely a text editor; it is a shared workshop where writers and engineers extend the canvas together.[/quote]

## Looking Ahead

Combining local SQLite persistence with filesystem-backed TypeScript themes and plugins keeps deployment predictable while offering complete creative freedom.`,
      'publish',
      '/src/assets/images/hero_editorial_desk_1795902718141.jpg',
      1,
      'آرش کیانی · Arash Kiani',
      JSON.stringify({seo_title: 'معماری قلاب‌ها در قلم‌پرس', seo_description: 'بررسی معماری Hook و Filter در تایپ‌اسکریپت'}),
      now,
      now
    );
    insertPostCat.run(p1.lastInsertRowid, 1);
    insertPostCat.run(p1.lastInsertRowid, 3);

    const p2 = insertPost.run(
      'post',
      'bilingual-editorial-typography',
      'اصول تایپوگرافی دو زبانه و چیدمان راست‌چین در نشریات دیجیتال',
      'Bilingual Typography & RTL Editorial Layout Principles',
      'بررسی ریتم عمودی، طول خط استاندارد ۶۵ تا ۷۵ کاراکتر و هم‌زیستی حروف فارسی و لاتین در صفحه‌آرایی وب.',
      'Exploring vertical rhythm, 65–75 character reading measures, and harmonious Persian-Latin typographic pairing on the web.',
      `صفحه‌آرایی یک نشریه دیجیتال دو زبانه فراتر از برعکس کردن جهت صفحه (` + '`dir="rtl"`' + `) است. تناسب ارتفاع خط، وزن قلم و فاصله‌گذاری متادیتا در زبان فارسی و انگلیسی نیازمند دقت مهندسی است.

## طول خط و تنفس بصری

در ستون‌های طولانی مقاله، عرض متن باید در محدوده ۶۵ تا ۷۵ کاراکتر مهار شود تا چشم خواننده هنگام بازگشت به ابتدای خط بعدی دچار خستگی نشود.

## تقارن در متادیتا و جداول

در رابط‌های کاربری حرفه‌ای، از قرار دادن برچسب‌ها و تاریخ‌ها در کپسول‌های رنگی شلوغ پرهیز می‌کنیم و به‌جای آن از متن ساده با جداکننده‌های تایپوگرافیک (` + '`·`' + `) بهره می‌بریم.

[callout title="تجربه قالب‌های دوگانه"]از بخش قالب‌ها در پیشخوان می‌توانید قالب سایت را بین «نشریه کلاسیک» و «استودیو مینیمال» تغییر دهید و تفاوت چیدمان را بلافاصله ببینید.[/callout]`,
      `Designing a bilingual digital publication requires far more than flipping \`dir="rtl"\`. Line height, optical weight, and metadata spacing behave differently across Persian and Latin scripts.

## Reading Measure & Breathing Room

Long-form columns should remain constrained between 65 and 75 characters per line so the reader's eye tracks naturally from line to line without fatigue.

## Restraint in Metadata

Rather than wrapping every category, date, and read-time estimate in noisy colored pill boxes, clean editorial systems rely on quiet inline typography separated by subtle interpuncts (\`·\`).

[callout title="Switch Themes Live"]Visit the Themes panel in Admin to switch between Editorial Broadsheet and Minimal Studio or customize palette tokens in real time.[/callout]`,
      'publish',
      '/src/assets/images/post_typography_press_1795902718748.jpg',
      1,
      'سارا بهرامی · Sara Bahrami',
      JSON.stringify({seo_title: 'تایپوگرافی دو زبانه', seo_description: 'اصول طراحی تایپوگرافی فارسی و انگلیسی'}),
      new Date(Date.now() - 86400000).toISOString(),
      new Date(Date.now() - 86400000).toISOString()
    );
    insertPostCat.run(p2.lastInsertRowid, 2);

    const p3 = insertPost.run(
      'post',
      'modular-theme-packaging',
      'استاندارد بسته‌بندی و انتشار قالب‌ها و افزونه‌ها با ZIP و JSON',
      'Packaging & Distributing Themes and Plugins as ZIP & JSON Bundles',
      'آشنایی با ساختار manifest.json و نحوه ساخت، خروجی گرفتن و نصب بسته‌های اختصاصی در استودیو قلم‌پرس.',
      'Understanding manifest.json schemas and exporting or installing portable theme and plugin packages.',
      `هر قالب و افزونه در قلم‌پرس یک پکیج مستقل در فایل‌سیستم سرور است که با فایل ` + '`manifest.json`' + ` معرفی می‌شود.

## ساختار یک بسته استاندارد

هر بسته شامل سه بخش اصلی است:
1. **manifest.json**: مشخصات نام دو زبانه، نسخه، نویسنده و تنظیمات پیش‌فرض.
2. **فایل ورودی تایپ‌اسکریپت (` + '`index.ts`' + ` یا ` + '`theme.ts`' + `)**: منطق قلاب‌ها، فیلترها و شورت‌کدها.
3. **استایل‌های اختصاصی (` + '`styles.css`' + `)**: قوانین ظاهری قالب.

## نصب و خروجی گرفتن آنی

می‌توانید هر قالب یا افزونه را با یک کلیک به‌صورت فایل ` + '`ZIP`' + ` یا ` + '`JSON`' + ` دانلود کنید و در نصب دیگری آپلود نمایید.`,
      `Every theme and plugin in QalamPress lives as a self-contained directory on the server filesystem anchored by a \`manifest.json\` descriptor.

## Anatomy of a Package

Each bundle contains three core components:
1. **manifest.json**: Bilingual names, semantic version, author attribution, and default settings schema.
2. **TypeScript Entry (\`index.ts\` or \`theme.ts\`)**: Hook registrations, content filters, and shortcode handlers.
3. **Optional Stylesheet (\`styles.css\`)**: Theme-level CSS tokens and editorial classes.

## One-Click Export & Import

Export any installed plugin or theme as a portable \`.zip\` archive or \`.json\` bundle, edit it locally or inside the built-in IDE, and re-install seamlessly.`,
      'publish',
      '/src/assets/images/post_modular_architecture_1795902717533.jpg',
      1,
      'آرش کیانی · Arash Kiani',
      JSON.stringify({}),
      new Date(Date.now() - 172800000).toISOString(),
      new Date(Date.now() - 172800000).toISOString()
    );
    insertPostCat.run(p3.lastInsertRowid, 1);
    insertPostCat.run(p3.lastInsertRowid, 3);

    // Starter Pages (type = 'page')
    insertPost.run(
      'page',
      'about',
      'درباره قلم‌پرس',
      'About QalamPress',
      'آشنایی با ماموریت و معماری سیستم مدیریت محتوای قلم‌پرس',
      'Learn about QalamPress architecture and design philosophy',
      `قلم‌پرس یک سیستم مدیریت محتوای الهام‌گرفته از وردپرس است که با تایپ‌اسکریپت، React و SQLite ساخته شده تا تجربه‌ای سریع، دو زبانه و توسعه‌پذیر برای نویسندگان و برنامه‌نویسان فراهم کند.

## چرا قلم‌پرس؟

- پشتیبانی بومی از راست‌چین فارسی و چپ‌چین انگلیسی
- سیستم کامل نصب، ویرایش و توسعه قالب‌ها و افزونه‌ها با تایپ‌اسکریپت
- ذخیره‌سازی پایدار در دیتابیس SQLite بدون پیچیدگی‌های راه‌اندازی`,
      `QalamPress is a WordPress-inspired Content Management System crafted with TypeScript, React, and SQLite to offer a fast, bilingual, extensible publishing platform.

## Why QalamPress?

- Native RTL Persian and LTR English editorial support
- Complete Theme & Plugin installation, customization, and live TypeScript IDE
- Reliable local SQLite and filesystem persistence with zero external dependencies`,
      'publish',
      '/src/assets/images/post_minimal_studio_1795902719808.jpg',
      1,
      'QalamPress Editorial',
      JSON.stringify({}),
      now,
      now
    );

    insertPost.run(
      'page',
      'developer-docs',
      'مستندات توسعه‌دهندگان',
      'Developer Guide',
      'راهنمای سریع نوشتن افزونه و قالب با تایپ‌اسکریپت',
      'Quick reference for authoring TypeScript plugins and themes',
      `در استودیوی توسعه قلم‌پرس، تابع ` + '`register(cms)`' + ` دسترسی مستقیم به ابزارهای زیر را به شما می‌دهد:

## API افزونه‌نویسی

- ` + '`cms.addFilter(hook, fn)`' + `: تغییر خروجی HTML مقاله یا زمان مطالعه
- ` + '`cms.registerShortcode(tag, fn)`' + `: ثبت شورت‌کدهای جدید در متن مقالات
- ` + '`cms.registerAdminWidget(widget)`' + `: افزودن کارت اطلاعاتی به داشبورد مدیریت
- ` + '`cms.injectHead(html)`' + `: افزودن متاتگ به هدر سایت عمومی`,
      `Inside the QalamPress Developer Studio, your plugin entry exports a \`register(cms)\` function with access to clean WordPress-style hooks:

## Plugin SDK Reference

- \`cms.addFilter(hook, fn)\`: Transform rendered article HTML or reading-time metrics
- \`cms.registerShortcode(tag, fn)\`: Register custom shortcodes inside posts and pages
- \`cms.registerAdminWidget(widget)\`: Surface custom metric cards inside the Admin Dashboard
- \`cms.injectHead(html)\`: Inject structured metadata tags into the public site head`,
      'publish',
      '',
      1,
      'QalamPress Engineering',
      JSON.stringify({}),
      now,
      now
    );

    // Seed one sample comment
    db.prepare(
      'INSERT INTO comments (post_id, author_name, author_email, content, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      p1.lastInsertRowid,
      'مریم نوری',
      'maryam@example.com',
      'ساختار قلاب‌ها و ویرایشگر تایپ‌اسکریپت داخلی بسیار تمیز و کاربردی طراحی شده است.',
      'approved',
      now
    );
  }

  // Seed QalamBuilder (Elementor-style) Showcase Page idempotently
  const showcaseExists = db.prepare('SELECT id FROM posts WHERE slug = ?').get('qalambuilder-showcase');
  if (!showcaseExists) {
    const showcaseFa = [
      {
        id: 'sec-hero',
        columns: [
          {
            id: 'col-hero-1',
            widgets: [
              {
                id: 'w-hero-1',
                type: 'hero',
                data: {
                  title: 'طراحی بصری صفحات با افزونه قلم‌ساز',
                  subtitle: 'صفحه‌های فرود، جداول تعرفه، ستون‌های ریسپانسیو و بخش‌های تعاملی را بدون نوشتن کد بچینید و هم‌زمان ویرایش کنید.',
                  label: 'شروع ویرایش در پیشخوان',
                  url: '#top',
                },
                style: {align: 'center', padding: 'lg', radius: 'lg'},
              },
            ],
          },
        ],
        settings: {paddingY: 'md', gap: 'md', boxed: true},
      },
      {
        id: 'sec-features',
        columns: [
          {
            id: 'col-f-1',
            widgets: [
              {
                id: 'w-f-1',
                type: 'feature',
                data: {
                  title: 'چیدمان چندستونه زنده',
                  text: 'ساختار ۱، ۲ و ۳ ستونه با قابلیت کشیدن و رها کردن المان‌ها و تنظیم فاصله عمودی و عرض کانتینر.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-f-2',
            widgets: [
              {
                id: 'w-f-2',
                type: 'feature',
                data: {
                  title: 'پیش‌نمایش دسکتاپ تا موبایل',
                  text: 'تغییر نمای آنی بین دسکتاپ، تبلت و موبایل همراه با پشتیبانی کامل از راست‌چین فارسی و چپ‌چین انگلیسی.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-f-3',
            widgets: [
              {
                id: 'w-f-3',
                type: 'feature',
                data: {
                  title: 'مبتنی بر افزونه تایپ‌اسکریپت',
                  text: 'کدهای کوتاه اختصاصی در هسته افزونه qalam-builder ثبت شده و در استودیو کدنویسی قابل توسعه هستند.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
        ],
        settings: {paddingY: 'sm', gap: 'md', boxed: true},
      },
      {
        id: 'sec-pricing',
        columns: [
          {
            id: 'col-p-1',
            widgets: [
              {
                id: 'w-p-1',
                type: 'pricing',
                data: {
                  title: 'نسخه پایه',
                  price: 'رایگان',
                  period: 'همیشگی',
                  features: 'صفحه‌ساز بلوکی|منوساز هدر و فوتر|کامپایل تایپ‌اسکریپت',
                  label: 'انتخاب پلن',
                  url: '#top',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-p-2',
            widgets: [
              {
                id: 'w-p-2',
                type: 'pricing',
                data: {
                  title: 'استودیو حرفه‌ای',
                  price: '۲۹۰ هزار',
                  period: 'ماهانه',
                  features: 'تمام امکانات قلم‌ساز|قالب‌های آماده صفحه فرود|پشتیبانی اختصاصی افزونه',
                  label: 'شروع طراحی',
                  url: '#top',
                  highlight: true,
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
        ],
        settings: {paddingY: 'md', gap: 'md', boxed: true},
      },
      {
        id: 'sec-faq',
        columns: [
          {
            id: 'col-faq-1',
            widgets: [
              {
                id: 'w-faq-1',
                type: 'faq',
                data: {
                  title: 'آیا قلم‌ساز به‌صورت یک افزونه واقعی کار می‌کند؟',
                  text: 'بله؛ با غیرفعال کردن افزونه qalam-builder از بخش افزونه‌ها، صفحه‌ساز بصری و شورت‌کدهای آن از سیستم کنار گذاشته می‌شوند.',
                },
              },
            ],
          },
        ],
        settings: {paddingY: 'sm', gap: 'md', boxed: true},
      },
    ];

    const showcaseEn = [
      {
        id: 'sec-hero-en',
        columns: [
          {
            id: 'col-hero-en-1',
            widgets: [
              {
                id: 'w-hero-en-1',
                type: 'hero',
                data: {
                  title: 'Visual Page Design with QalamBuilder',
                  subtitle: 'Compose multi-column landing pages, pricing tables, feature grids, and interactive FAQs visually without writing boilerplate.',
                  label: 'Explore Builder',
                  url: '#top',
                },
                style: {align: 'center', padding: 'lg', radius: 'lg'},
              },
            ],
          },
        ],
        settings: {paddingY: 'md', gap: 'md', boxed: true},
      },
      {
        id: 'sec-features-en',
        columns: [
          {
            id: 'col-f-en-1',
            widgets: [
              {
                id: 'w-f-en-1',
                type: 'feature',
                data: {
                  title: 'Live Multi-Column Grids',
                  text: 'Build 1, 2, or 3 column sections with drag-and-drop widgets and fine-tuned section spacing.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-f-en-2',
            widgets: [
              {
                id: 'w-f-en-2',
                type: 'feature',
                data: {
                  title: 'Responsive Device Preview',
                  text: 'Switch instantly between Desktop, Tablet, and Mobile viewports in both RTL and LTR modes.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-f-en-3',
            widgets: [
              {
                id: 'w-f-en-3',
                type: 'feature',
                data: {
                  title: 'Real TypeScript Plugin',
                  text: 'Powered by the qalam-builder plugin package—customize its shortcodes live inside Developer Studio.',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
        ],
        settings: {paddingY: 'sm', gap: 'md', boxed: true},
      },
      {
        id: 'sec-pricing-en',
        columns: [
          {
            id: 'col-p-en-1',
            widgets: [
              {
                id: 'w-p-en-1',
                type: 'pricing',
                data: {
                  title: 'Starter',
                  price: 'Free',
                  period: 'forever',
                  features: 'Block Page Builder|Header & Footer Menus|TypeScript Compiler',
                  label: 'Choose Starter',
                  url: '#top',
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
          {
            id: 'col-p-en-2',
            widgets: [
              {
                id: 'w-p-en-2',
                type: 'pricing',
                data: {
                  title: 'Pro Studio',
                  price: '$29',
                  period: 'month',
                  features: 'Full QalamBuilder Canvas|Ready Landing Templates|Priority Plugin Hooks',
                  label: 'Start Building',
                  url: '#top',
                  highlight: true,
                },
                style: {padding: 'md', radius: 'md'},
              },
            ],
          },
        ],
        settings: {paddingY: 'md', gap: 'md', boxed: true},
      },
    ];

    db.prepare(`
      INSERT INTO posts (type, slug, title_fa, title_en, excerpt_fa, excerpt_en, content_fa, content_en, status, featured_image, author_id, author_name, meta_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'page',
      'qalambuilder-showcase',
      'صفحه‌ساز بصری قلم‌ساز',
      'QalamBuilder Showcase',
      'نمونه صفحه فرود طراحی‌شده با افزونه صفحه‌ساز بصری قلم‌ساز (شبیه المنتور)',
      'Sample landing page designed visually with the QalamBuilder Elementor-style plugin',
      `[qb_hero title="طراحی بصری صفحات با افزونه قلم‌ساز" subtitle="صفحه‌های فرود، جداول تعرفه، ستون‌های ریسپانسیو و بخش‌های تعاملی را بدون نوشتن کد بچینید و هم‌زمان ویرایش کنید." btn="شروع ویرایش در پیشخوان" url="#top" /]\n\n[qb_feature title="چیدمان چندستونه زنده" desc="ساختار ۱، ۲ و ۳ ستونه با قابلیت کشیدن و رها کردن المان‌ها و تنظیم فاصله عمودی و عرض کانتینر." /]`,
      `[qb_hero title="Visual Page Design with QalamBuilder" subtitle="Compose multi-column landing pages, pricing tables, feature grids, and interactive FAQs visually without writing boilerplate." btn="Explore Builder" url="#top" /]\n\n[qb_feature title="Live Multi-Column Grids" desc="Build 1, 2, or 3 column sections with drag-and-drop widgets and fine-tuned section spacing." /]`,
      'publish',
      '',
      1,
      'QalamPress Studio',
      JSON.stringify({elementor_fa: showcaseFa, elementor_en: showcaseEn}),
      now,
      now
    );
  }

  // Seed Menus
  const menuCount = db.prepare('SELECT COUNT(*) as cnt FROM menus').get() as {cnt: number};
  if (menuCount.cnt === 0) {
    const insertMenu = db.prepare(
      'INSERT INTO menus (location, label_fa, label_en, link_type, target, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertMenu.run('header', 'صفحه نخست', 'Home', 'home', '', 1);
    insertMenu.run('header', 'صفحه‌ساز قلم‌ساز', 'QalamBuilder', 'page', 'qalambuilder-showcase', 2);
    insertMenu.run('header', 'درباره قلم‌پرس', 'About', 'page', 'about', 3);
    insertMenu.run('header', 'مستندات توسعه‌دهندگان', 'Developer Guide', 'page', 'developer-docs', 4);
    insertMenu.run('header', 'معماری نرم‌افزار', 'Architecture', 'category', 'architecture', 5);
    insertMenu.run('footer', 'درباره قلم‌پرس', 'About QalamPress', 'page', 'about', 1);
    insertMenu.run('footer', 'مستندات توسعه‌دهندگان', 'Developer Docs', 'page', 'developer-docs', 2);
  } else {
    const hasBuilderMenu = db
      .prepare('SELECT id FROM menus WHERE link_type = ? AND target = ?')
      .get('page', 'qalambuilder-showcase');
    if (!hasBuilderMenu) {
      db.prepare(
        'INSERT INTO menus (location, label_fa, label_en, link_type, target, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('header', 'صفحه‌ساز قلم‌ساز', 'QalamBuilder', 'page', 'qalambuilder-showcase', 5);
    }
  }

  // Seed Widgets
  const widgetCount = db.prepare('SELECT COUNT(*) as cnt FROM widgets').get() as {cnt: number};
  if (widgetCount.cnt === 0) {
    const insertWidget = db.prepare(
      'INSERT INTO widgets (area, widget_type, title_fa, title_en, config_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertWidget.run(
      'sidebar',
      'recent_posts',
      'تازه‌ترین نوشته‌ها',
      'Recent Dispatches',
      JSON.stringify({limit: 4}),
      1
    );
    insertWidget.run(
      'sidebar',
      'categories',
      'موضوعات و دسته‌بندی‌ها',
      'Topics',
      JSON.stringify({}),
      2
    );
    insertWidget.run(
      'sidebar',
      'custom_text',
      'یادداشت سردبیر',
      'Editorial Note',
      JSON.stringify({
        text_fa: 'تمامی مقالات و قالب‌های این نشریه از طریق موتور تایپ‌اسکریپت قلم‌پرس رندر می‌شوند.',
        text_en: 'All essays and layouts on this publication are rendered dynamically via QalamPress TypeScript themes.',
      }),
      3
    );
  }
}

export function getSiteOptions(db: Database.Database): SiteOptions {
  const rows = db.prepare('SELECT key, value FROM options').all() as Array<{key: string; value: string}>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    site_title_fa: map.get('site_title_fa') ?? 'نشریه قلم‌پرس',
    site_title_en: map.get('site_title_en') ?? 'QalamPress Journal',
    site_tagline_fa: map.get('site_tagline_fa') ?? '',
    site_tagline_en: map.get('site_tagline_en') ?? '',
    default_lang: (map.get('default_lang') === 'en' ? 'en' : 'fa'),
    posts_per_page: Number(map.get('posts_per_page') ?? 10) || 10,
    active_theme: map.get('active_theme') ?? 'editorial-broadsheet',
    allow_comments: map.get('allow_comments') !== 'false',
  };
}

export function getCategories(db: Database.Database): CategoryRecord[] {
  return db
    .prepare(
      `SELECT c.*, COUNT(pc.post_id) as post_count
       FROM categories c
       LEFT JOIN post_categories pc ON pc.category_id = c.id
       GROUP BY c.id
       ORDER BY c.id ASC`
    )
    .all() as CategoryRecord[];
}

export function getPosts(
  db: Database.Database,
  opts?: {type?: 'post' | 'page' | 'all'; status?: 'publish' | 'draft' | 'all'; categorySlug?: string; search?: string}
): PostRecord[] {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (opts?.type && opts.type !== 'all') {
    conditions.push('p.type = ?');
    params.push(opts.type);
  }
  if (opts?.status && opts.status !== 'all') {
    conditions.push('p.status = ?');
    params.push(opts.status);
  }
  if (opts?.search?.trim()) {
    const q = `%${opts.search.trim()}%`;
    conditions.push('(p.title_fa LIKE ? OR p.title_en LIKE ? OR p.excerpt_fa LIKE ? OR p.excerpt_en LIKE ?)');
    params.push(q, q, q, q);
  }
  if (opts?.categorySlug?.trim()) {
    conditions.push(
      'EXISTS (SELECT 1 FROM post_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.post_id = p.id AND c.slug = ?)'
    );
    params.push(opts.categorySlug.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM posts p ${whereClause} ORDER BY p.created_at DESC, p.id DESC`)
    .all(...params) as Array<
    Omit<PostRecord, 'meta' | 'categories'> & {meta_json: string}
  >;

  const catStmt = db.prepare(
    `SELECT c.* FROM categories c
     JOIN post_categories pc ON pc.category_id = c.id
     WHERE pc.post_id = ?`
  );

  return rows.map((row) => ({
    ...row,
    meta: safeParseJson<PostMeta>(row.meta_json, {}),
    categories: catStmt.all(row.id) as CategoryRecord[],
  }));
}

export function getPostBySlug(db: Database.Database, slug: string): PostRecord | null {
  const row = db.prepare('SELECT * FROM posts WHERE slug = ?').get(slug) as
    | (Omit<PostRecord, 'meta' | 'categories'> & {meta_json: string})
    | undefined;
  if (!row) return null;
  const categories = db
    .prepare(
      `SELECT c.* FROM categories c
       JOIN post_categories pc ON pc.category_id = c.id
       WHERE pc.post_id = ?`
    )
    .all(row.id) as CategoryRecord[];

  return {
    ...row,
    meta: safeParseJson<PostMeta>(row.meta_json, {}),
    categories,
  };
}

export function getThemes(db: Database.Database): ThemeRecord[] {
  const rows = db.prepare('SELECT * FROM themes ORDER BY active DESC, installed_at ASC').all() as Array<
    Omit<ThemeRecord, 'active' | 'config'> & {active: number; config_json: string}
  >;
  return rows.map((r) => ({
    slug: r.slug,
    name_fa: r.name_fa,
    name_en: r.name_en,
    version: r.version,
    author: r.author,
    description_fa: r.description_fa,
    description_en: r.description_en,
    active: r.active === 1,
    config: safeParseJson<ThemeConfig>(r.config_json, {
      accentColor: '#9A3412',
      backgroundColor: '#FBF9F5',
      surfaceColor: '#F4EFE6',
      textColor: '#1C1917',
      layoutVariant: 'broadsheet',
      showHero: true,
      showReadingTime: true,
    }),
    installed_at: r.installed_at,
  }));
}

export function getPlugins(db: Database.Database): PluginRecord[] {
  const rows = db.prepare('SELECT * FROM plugins ORDER BY installed_at ASC').all() as Array<
    Omit<PluginRecord, 'active' | 'settings' | 'settingsSchema'> & {
      active: number;
      settings_json: string;
      settings_schema_json: string;
    }
  >;
  return rows.map((r) => ({
    slug: r.slug,
    name_fa: r.name_fa,
    name_en: r.name_en,
    version: r.version,
    author: r.author,
    description_fa: r.description_fa,
    description_en: r.description_en,
    active: r.active === 1,
    settings: safeParseJson(r.settings_json, {}),
    settingsSchema: safeParseJson(r.settings_schema_json, []),
    installed_at: r.installed_at,
  }));
}

export function getMedia(db: Database.Database): MediaRecord[] {
  return db.prepare('SELECT * FROM media ORDER BY created_at DESC, id DESC').all() as MediaRecord[];
}

export function getComments(db: Database.Database, postId?: number): CommentRecord[] {
  if (typeof postId === 'number') {
    return db
      .prepare('SELECT * FROM comments WHERE post_id = ? AND status = ? ORDER BY created_at DESC')
      .all(postId, 'approved') as CommentRecord[];
  }
  return db
    .prepare(
      `SELECT cm.*, p.title_fa as post_title_fa, p.title_en as post_title_en
       FROM comments cm
       JOIN posts p ON p.id = cm.post_id
       ORDER BY cm.created_at DESC`
    )
    .all() as CommentRecord[];
}

export function getMenus(db: Database.Database): MenuItemRecord[] {
  return db
    .prepare('SELECT * FROM menus ORDER BY location ASC, sort_order ASC, id ASC')
    .all() as MenuItemRecord[];
}

export function getWidgets(db: Database.Database): WidgetRecord[] {
  const rows = db
    .prepare('SELECT * FROM widgets ORDER BY area ASC, sort_order ASC, id ASC')
    .all() as Array<Omit<WidgetRecord, 'config'> & {config_json: string}>;
  return rows.map((r) => ({
    id: r.id,
    area: r.area,
    widget_type: r.widget_type,
    title_fa: r.title_fa,
    title_en: r.title_en,
    config: safeParseJson(r.config_json, {}),
    sort_order: r.sort_order,
  }));
}

export function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
