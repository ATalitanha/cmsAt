import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import dotenv from 'dotenv';
import {createServer as createViteServer} from 'vite';
import {
  createAuthMiddleware,
  hashPassword,
  isEnvPasscodeActive,
  signAuthToken,
  verifyEnvPasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  ALLOWED_IMAGE_EXTS,
  UPLOADS_DIR,
  deletePackageDir,
  exportPackageToBundle,
  exportPackageToZipBuffer,
  isValidSlug,
  listPackageFiles,
  parseZipUpload,
  resolveSafeChildPath,
  writePackageFile,
} from './server/content-fs.ts';
import {
  getCategories,
  getComments,
  getMedia,
  getMenus,
  getPlugins,
  getPostBySlug,
  getPosts,
  getSiteOptions,
  getThemes,
  getWidgets,
  initDatabase,
  safeParseJson,
} from './server/db.ts';
import {CmsPluginRuntime, compileTypeScriptSnippet} from './server/plugin-engine.ts';
import type {
  LangCode,
  PackageBundle,
  PluginManifest,
  ThemeConfig,
  ThemeManifest,
  UserRecord,
} from './server/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const db = initDatabase();
const runtime = new CmsPluginRuntime();
runtime.reload(db);

const {resolveUserFromReq, requireAuth, requireAdmin} = createAuthMiddleware(db);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024},
});

function sanitizeSlugInput(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (isValidSlug(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '4mb'}));

  // ==================== AUTH ROUTES ====================
  app.get('/api/auth/status', (req, res) => {
    const adminCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as {cnt: number}).cnt;
    const user = resolveUserFromReq(req);
    res.json({
      claimed: adminCount > 0 || isEnvPasscodeActive(),
      envPasscodeActive: isEnvPasscodeActive(),
      user,
    });
  });

  app.post('/api/auth/claim', (req, res) => {
    if (isEnvPasscodeActive()) {
      res.status(409).json({error: 'Admin passcode is configured via environment secret'});
      return;
    }
    const adminCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as {cnt: number}).cnt;
    if (adminCount > 0) {
      res.status(409).json({error: 'Admin account has already been claimed'});
      return;
    }

    const {username, display_name, email, password} = req.body as {
      username?: string;
      display_name?: string;
      email?: string;
      password?: string;
    };

    const cleanUser = (username ?? 'admin').trim().toLowerCase();
    const cleanPass = (password ?? '').trim();
    if (!/^[a-z0-9_-]{3,30}$/.test(cleanUser)) {
      res.status(400).json({error: 'Username must be 3-30 alphanumeric characters'});
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({error: 'Password must be at least 6 characters'});
      return;
    }

    const now = new Date().toISOString();
    const hash = hashPassword(cleanPass);
    const info = db
      .prepare(
        'INSERT INTO users (username, display_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(
        cleanUser,
        (display_name ?? 'مدیر سایت').trim() || cleanUser,
        (email ?? 'admin@qalampress.local').trim(),
        hash,
        'admin',
        now
      );

    const user: UserRecord = {
      id: Number(info.lastInsertRowid),
      username: cleanUser,
      display_name: (display_name ?? 'مدیر سایت').trim() || cleanUser,
      email: (email ?? 'admin@qalampress.local').trim(),
      role: 'admin',
      created_at: now,
    };
    const token = signAuthToken({userId: user.id, username: user.username, role: user.role});
    res.json({token, user});
  });

  app.post('/api/auth/login', (req, res) => {
    const {username, password} = req.body as {username?: string; password?: string};
    const cleanPass = (password ?? '').trim();
    const cleanUser = (username ?? '').trim().toLowerCase();

    if (!cleanPass) {
      res.status(400).json({error: 'Password is required'});
      return;
    }

    if (isEnvPasscodeActive() && verifyEnvPasscode(cleanPass)) {
      const envUser: UserRecord = {
        id: 0,
        username: 'env-admin',
        display_name: 'Administrator',
        email: 'admin@qalampress.local',
        role: 'admin',
        created_at: new Date().toISOString(),
      };
      const token = signAuthToken({userId: 0, username: envUser.username, role: 'admin'});
      res.json({token, user: envUser});
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
      .get(cleanUser, cleanUser) as (UserRecord & {password_hash: string}) | undefined;

    if (!row || !verifyPassword(cleanPass, row.password_hash)) {
      res.status(401).json({error: 'Invalid credentials'});
      return;
    }

    const user: UserRecord = {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      email: row.email,
      role: row.role,
      created_at: row.created_at,
    };
    const token = signAuthToken({userId: user.id, username: user.username, role: user.role});
    res.json({token, user});
  });

  // ==================== PUBLIC SITE ROUTES ====================
  app.get('/api/site', (_req, res) => {
    const options = getSiteOptions(db);
    const themes = getThemes(db);
    const activeTheme = themes.find((t) => t.active) ?? themes[0] ?? null;
    const pages = getPosts(db, {type: 'page', status: 'publish'});
    const categories = getCategories(db);
    const menus = getMenus(db);
    const widgets = getWidgets(db);
    const plugins = getPlugins(db).filter((p) => p.active);
    const snapshot = runtime.getSnapshot();

    res.json({
      options,
      activeTheme,
      themeCss: runtime.getActiveThemeCss(),
      pages: pages.map((p) => ({
        id: p.id,
        slug: p.slug,
        title_fa: p.title_fa,
        title_en: p.title_en,
      })),
      categories,
      menus,
      widgets,
      activePlugins: plugins.map((p) => ({
        slug: p.slug,
        name_fa: p.name_fa,
        name_en: p.name_en,
        version: p.version,
      })),
      headInjections: snapshot.headInjections,
      footerInjections: snapshot.footerInjections,
      shortcodes: snapshot.shortcodes,
      pluginWidgets: snapshot.widgets,
    });
  });

  app.get('/api/posts', (req, res) => {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const type = req.query.type === 'page' ? 'page' : 'post';

    const posts = getPosts(db, {type, status: 'publish', categorySlug, search}).map((p) => {
      const faRendered = runtime.renderContent(p.content_fa, 'fa');
      const enRendered = runtime.renderContent(p.content_en, 'en');
      return {
        ...p,
        reading_minutes_fa: faRendered.readingMinutes,
        reading_minutes_en: enRendered.readingMinutes,
      };
    });

    res.json({posts});
  });

  app.get('/api/posts/:slug', (req, res) => {
    const post = getPostBySlug(db, req.params.slug);
    if (!post || post.status !== 'publish') {
      res.status(404).json({error: 'Post not found'});
      return;
    }
    const faRendered = runtime.renderContent(post.content_fa, 'fa');
    const enRendered = runtime.renderContent(post.content_en, 'en');
    const comments = getComments(db, post.id);

    runtime.doAction('afterPostRender', {postId: post.id, slug: post.slug});

    res.json({
      post: {
        ...post,
        rendered_html_fa: faRendered.html,
        rendered_html_en: enRendered.html,
        reading_minutes_fa: faRendered.readingMinutes,
        reading_minutes_en: enRendered.readingMinutes,
      },
      comments,
    });
  });

  app.post('/api/posts/:slug/comments', (req, res) => {
    const options = getSiteOptions(db);
    if (!options.allow_comments) {
      res.status(403).json({error: 'Comments are disabled'});
      return;
    }
    const post = getPostBySlug(db, req.params.slug);
    if (!post || post.status !== 'publish') {
      res.status(404).json({error: 'Post not found'});
      return;
    }

    const {author_name, author_email, content} = req.body as {
      author_name?: string;
      author_email?: string;
      content?: string;
    };

    const name = (author_name ?? '').trim();
    const body = (content ?? '').trim();
    if (name.length < 2 || body.length < 2) {
      res.status(400).json({error: 'Name and comment text are required'});
      return;
    }

    const now = new Date().toISOString();
    const info = db
      .prepare(
        'INSERT INTO comments (post_id, author_name, author_email, content, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(post.id, name.slice(0, 80), (author_email ?? '').trim().slice(0, 120), body.slice(0, 2000), 'approved', now);

    res.status(201).json({
      comment: {
        id: Number(info.lastInsertRowid),
        post_id: post.id,
        author_name: name.slice(0, 80),
        author_email: (author_email ?? '').trim().slice(0, 120),
        content: body.slice(0, 2000),
        status: 'approved',
        created_at: now,
      },
    });
  });

  app.get('/api/uploads/:filename', (req, res) => {
    try {
      const target = resolveSafeChildPath(UPLOADS_DIR, req.params.filename);
      if (!fs.existsSync(target)) {
        res.status(404).json({error: 'File not found'});
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(target);
    } catch {
      res.status(400).json({error: 'Invalid filename'});
    }
  });

  // ==================== ADMIN DASHBOARD & CONTENT ====================
  app.get('/api/admin/dashboard', requireAuth, (_req, res) => {
    const allPosts = getPosts(db, {type: 'all', status: 'all'});
    const postsCount = allPosts.filter((p) => p.type === 'post').length;
    const pagesCount = allPosts.filter((p) => p.type === 'page').length;
    const publishedCount = allPosts.filter((p) => p.status === 'publish').length;
    const categories = getCategories(db);
    const themes = getThemes(db);
    const plugins = getPlugins(db);
    const media = getMedia(db);
    const comments = getComments(db);
    const snapshot = runtime.getSnapshot();

    res.json({
      stats: {
        posts: postsCount,
        pages: pagesCount,
        published: publishedCount,
        categories: categories.length,
        themes: themes.length,
        activePlugins: plugins.filter((p) => p.active).length,
        totalPlugins: plugins.length,
        media: media.length,
        comments: comments.length,
      },
      recentPosts: allPosts.slice(0, 6),
      snapshot,
    });
  });

  app.get('/api/admin/posts', requireAuth, (req, res) => {
    const type = req.query.type === 'page' ? 'page' : req.query.type === 'post' ? 'post' : 'all';
    const status = req.query.status === 'publish' ? 'publish' : req.query.status === 'draft' ? 'draft' : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const posts = getPosts(db, {type, status, search});
    res.json({posts});
  });

  app.post('/api/admin/posts', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body as {
      type?: 'post' | 'page';
      slug?: string;
      title_fa?: string;
      title_en?: string;
      excerpt_fa?: string;
      excerpt_en?: string;
      content_fa?: string;
      content_en?: string;
      status?: 'publish' | 'draft';
      featured_image?: string;
      categoryIds?: number[];
      meta?: Record<string, unknown>;
    };

    const titleFa = (body.title_fa ?? '').trim();
    const titleEn = (body.title_en ?? '').trim();
    if (!titleFa && !titleEn) {
      res.status(400).json({error: 'At least one title (Persian or English) is required'});
      return;
    }

    let slug = sanitizeSlugInput(body.slug || titleEn || titleFa, body.type === 'page' ? 'page' : 'post');
    const existingSlug = db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug) as {id: number} | undefined;
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const now = new Date().toISOString();
    runtime.doAction('beforePostSave', {slug, type: body.type ?? 'post'});

    const info = db
      .prepare(
        `INSERT INTO posts (type, slug, title_fa, title_en, excerpt_fa, excerpt_en, content_fa, content_en, status, featured_image, author_id, author_name, meta_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        body.type === 'page' ? 'page' : 'post',
        slug,
        titleFa || titleEn,
        titleEn || titleFa,
        (body.excerpt_fa ?? '').trim(),
        (body.excerpt_en ?? '').trim(),
        body.content_fa ?? '',
        body.content_en ?? '',
        body.status === 'draft' ? 'draft' : 'publish',
        /^\s*(javascript|vbscript|data):/i.test(body.featured_image ?? '') ? '' : (body.featured_image ?? '').trim(),
        req.authUser?.id ?? 1,
        req.authUser?.display_name ?? 'Administrator',
        JSON.stringify(body.meta ?? {}),
        now,
        now
      );

    const postId = Number(info.lastInsertRowid);
    if (Array.isArray(body.categoryIds)) {
      const insertCat = db.prepare('INSERT OR IGNORE INTO post_categories (post_id, category_id) VALUES (?, ?)');
      for (const cid of body.categoryIds) {
        if (Number.isInteger(cid)) insertCat.run(postId, cid);
      }
    }

    runtime.doAction('afterPostSave', {postId, slug});
    const created = getPostBySlug(db, slug);
    res.status(201).json({post: created});
  });

  app.put('/api/admin/posts/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({error: 'Invalid post ID'});
      return;
    }
    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as {id: number; slug: string} | undefined;
    if (!existing) {
      res.status(404).json({error: 'Post not found'});
      return;
    }

    const body = req.body as {
      type?: 'post' | 'page';
      slug?: string;
      title_fa?: string;
      title_en?: string;
      excerpt_fa?: string;
      excerpt_en?: string;
      content_fa?: string;
      content_en?: string;
      status?: 'publish' | 'draft';
      featured_image?: string;
      categoryIds?: number[];
      meta?: Record<string, unknown>;
    };

    const nextSlug = body.slug ? sanitizeSlugInput(body.slug, 'post') : existing.slug;
    const conflict = db.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').get(nextSlug, id);
    if (conflict) {
      res.status(409).json({error: 'Slug already exists'});
      return;
    }

    const now = new Date().toISOString();
    runtime.doAction('beforePostSave', {postId: id, slug: nextSlug});

    db.prepare(
      `UPDATE posts
       SET type = ?, slug = ?, title_fa = ?, title_en = ?, excerpt_fa = ?, excerpt_en = ?, content_fa = ?, content_en = ?, status = ?, featured_image = ?, meta_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      body.type === 'page' ? 'page' : 'post',
      nextSlug,
      (body.title_fa ?? '').trim(),
      (body.title_en ?? '').trim(),
      (body.excerpt_fa ?? '').trim(),
      (body.excerpt_en ?? '').trim(),
      body.content_fa ?? '',
      body.content_en ?? '',
      body.status === 'draft' ? 'draft' : 'publish',
      /^\s*(javascript|vbscript|data):/i.test(body.featured_image ?? '') ? '' : (body.featured_image ?? '').trim(),
      JSON.stringify(body.meta ?? {}),
      now,
      id
    );

    if (Array.isArray(body.categoryIds)) {
      db.prepare('DELETE FROM post_categories WHERE post_id = ?').run(id);
      const insertCat = db.prepare('INSERT OR IGNORE INTO post_categories (post_id, category_id) VALUES (?, ?)');
      for (const cid of body.categoryIds) {
        if (Number.isInteger(cid)) insertCat.run(id, cid);
      }
    }

    runtime.doAction('afterPostSave', {postId: id, slug: nextSlug});
    res.json({post: getPostBySlug(db, nextSlug)});
  });

  app.delete('/api/admin/posts/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({error: 'Invalid post ID'});
      return;
    }
    db.prepare('DELETE FROM posts WHERE id = ?').run(id);
    res.json({ok: true});
  });

  // ==================== CATEGORIES & COMMENTS ====================
  app.get('/api/admin/categories', requireAuth, (_req, res) => {
    res.json({categories: getCategories(db)});
  });

  app.post('/api/admin/categories', requireAuth, (req, res) => {
    const {slug, name_fa, name_en, description_fa, description_en} = req.body as {
      slug?: string;
      name_fa?: string;
      name_en?: string;
      description_fa?: string;
      description_en?: string;
    };
    const cleanNameFa = (name_fa ?? '').trim();
    const cleanNameEn = (name_en ?? '').trim();
    if (!cleanNameFa && !cleanNameEn) {
      res.status(400).json({error: 'Category name is required'});
      return;
    }
    const cleanSlug = sanitizeSlugInput(slug || cleanNameEn || cleanNameFa, 'cat');
    try {
      const info = db
        .prepare(
          'INSERT INTO categories (slug, name_fa, name_en, description_fa, description_en) VALUES (?, ?, ?, ?, ?)'
        )
        .run(
          cleanSlug,
          cleanNameFa || cleanNameEn,
          cleanNameEn || cleanNameFa,
          (description_fa ?? '').trim(),
          (description_en ?? '').trim()
        );
      res.status(201).json({id: Number(info.lastInsertRowid), categories: getCategories(db)});
    } catch {
      res.status(409).json({error: 'Category slug already exists'});
    }
  });

  app.delete('/api/admin/categories/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({error: 'Invalid category ID'});
      return;
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ok: true});
  });

  app.get('/api/admin/comments', requireAuth, (_req, res) => {
    res.json({comments: getComments(db)});
  });

  app.patch('/api/admin/comments/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status === 'pending' ? 'pending' : 'approved';
    db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(status, id);
    res.json({ok: true});
  });

  app.delete('/api/admin/comments/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM comments WHERE id = ?').run(id);
    res.json({ok: true});
  });

  // ==================== MEDIA LIBRARY ====================
  app.get('/api/admin/media', requireAuth, (_req, res) => {
    res.json({media: getMedia(db)});
  });

  app.post('/api/admin/media/upload', requireAuth, uploadMemory.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({error: 'No image file provided'});
      return;
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      res.status(400).json({error: 'Unsupported image file format'});
      return;
    }
    const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const target = resolveSafeChildPath(UPLOADS_DIR, safeName);
    fs.writeFileSync(target, req.file.buffer);

    const now = new Date().toISOString();
    const url = `/api/uploads/${safeName}`;
    const info = db
      .prepare(
        'INSERT INTO media (filename, url, mime_type, size_bytes, alt_fa, alt_en, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        req.file.originalname.slice(0, 120),
        url,
        req.file.mimetype,
        req.file.size,
        (req.body?.alt_fa ?? req.file.originalname).slice(0, 160),
        (req.body?.alt_en ?? req.file.originalname).slice(0, 160),
        now
      );

    res.status(201).json({
      item: {
        id: Number(info.lastInsertRowid),
        filename: req.file.originalname.slice(0, 120),
        url,
        mime_type: req.file.mimetype,
        size_bytes: req.file.size,
        alt_fa: (req.body?.alt_fa ?? req.file.originalname).slice(0, 160),
        alt_en: (req.body?.alt_en ?? req.file.originalname).slice(0, 160),
        created_at: now,
      },
    });
  });

  app.delete('/api/admin/media/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM media WHERE id = ?').get(id) as {url: string} | undefined;
    if (row && row.url.startsWith('/api/uploads/')) {
      const fname = row.url.replace('/api/uploads/', '');
      try {
        const target = resolveSafeChildPath(UPLOADS_DIR, fname);
        if (fs.existsSync(target)) fs.unlinkSync(target);
      } catch {
        // Ignore invalid path
      }
    }
    db.prepare('DELETE FROM media WHERE id = ?').run(id);
    res.json({ok: true});
  });

  // ==================== THEMES MANAGEMENT ====================
  app.get('/api/admin/themes', requireAuth, (_req, res) => {
    res.json({themes: getThemes(db)});
  });

  app.post('/api/admin/themes/:slug/activate', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const exists = db.prepare('SELECT slug FROM themes WHERE slug = ?').get(slug);
    if (!exists) {
      res.status(404).json({error: 'Theme not found'});
      return;
    }
    db.prepare('UPDATE themes SET active = 0').run();
    db.prepare('UPDATE themes SET active = 1 WHERE slug = ?').run(slug);
    db.prepare("INSERT OR REPLACE INTO options (key, value) VALUES ('active_theme', ?)").run(slug);
    runtime.reload(db);
    res.json({themes: getThemes(db)});
  });

  app.put('/api/admin/themes/:slug/config', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const row = db.prepare('SELECT config_json FROM themes WHERE slug = ?').get(slug) as
      | {config_json: string}
      | undefined;
    if (!row) {
      res.status(404).json({error: 'Theme not found'});
      return;
    }
    const prev = safeParseJson<ThemeConfig>(row.config_json, {
      accentColor: '#9A3412',
      backgroundColor: '#FBF9F5',
      surfaceColor: '#F4EFE6',
      textColor: '#1C1917',
      layoutVariant: 'broadsheet',
      showHero: true,
      showReadingTime: true,
    });
    const next: ThemeConfig = {
      ...prev,
      ...(req.body as Partial<ThemeConfig>),
    };
    db.prepare('UPDATE themes SET config_json = ? WHERE slug = ?').run(JSON.stringify(next), slug);
    runtime.reload(db);
    res.json({themes: getThemes(db)});
  });

  app.post('/api/admin/themes/create', requireAdmin, (req, res) => {
    const {slug, name_fa, name_en, description_fa, description_en, layoutVariant} = req.body as {
      slug?: string;
      name_fa?: string;
      name_en?: string;
      description_fa?: string;
      description_en?: string;
      layoutVariant?: 'broadsheet' | 'minimal-grid' | 'journal';
    };

    const cleanSlug = sanitizeSlugInput(slug || name_en || 'custom-theme', 'theme');
    const existing = db.prepare('SELECT slug FROM themes WHERE slug = ?').get(cleanSlug);
    if (existing) {
      res.status(409).json({error: 'Theme slug already exists'});
      return;
    }

    const defaultConfig: ThemeConfig = {
      accentColor: '#1E3A8A',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F1F5F9',
      textColor: '#0F172A',
      layoutVariant: layoutVariant ?? 'journal',
      showHero: true,
      showReadingTime: true,
    };

    const manifest: ThemeManifest = {
      slug: cleanSlug,
      name_fa: (name_fa ?? '').trim() || cleanSlug,
      name_en: (name_en ?? '').trim() || cleanSlug,
      version: '1.0.0',
      author: 'Custom Developer',
      description_fa: (description_fa ?? 'قالب سفارشی توسعه‌یافته در استودیو قلم‌پرس').trim(),
      description_en: (description_en ?? 'Custom theme built in QalamPress Developer Studio.').trim(),
      entry: 'theme.ts',
      styles: 'styles.css',
      defaultConfig,
    };

    writePackageFile('theme', cleanSlug, 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile(
      'theme',
      cleanSlug,
      'theme.ts',
      `// ${manifest.name_en} — TypeScript Theme Entry\nexport const theme = {\n  slug: '${cleanSlug}',\n  setup(cms: any) {\n    cms.addFilter('excerptLength', () => 145);\n  }\n};\n`
    );
    writePackageFile(
      'theme',
      cleanSlug,
      'styles.css',
      `/* Custom styles for ${cleanSlug} */\n.theme-${cleanSlug}-accent {\n  color: ${defaultConfig.accentColor};\n}\n`
    );

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO themes (slug, name_fa, name_en, version, author, description_fa, description_en, active, config_json, installed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      manifest.slug,
      manifest.name_fa,
      manifest.name_en,
      manifest.version,
      manifest.author,
      manifest.description_fa,
      manifest.description_en,
      JSON.stringify(defaultConfig),
      now
    );

    res.status(201).json({themes: getThemes(db), slug: cleanSlug});
  });

  app.post('/api/admin/themes/import', requireAdmin, uploadMemory.single('package'), (req, res) => {
    try {
      let manifestRaw: Record<string, unknown>;
      let files: Record<string, string>;

      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext === '.zip') {
          const parsed = parseZipUpload(req.file.buffer);
          manifestRaw = parsed.manifest;
          files = parsed.files;
        } else {
          const json = JSON.parse(req.file.buffer.toString('utf8')) as PackageBundle;
          manifestRaw = json.manifest as unknown as Record<string, unknown>;
          files = json.files;
        }
      } else if (req.body?.bundle) {
        const bundle = req.body.bundle as PackageBundle;
        manifestRaw = bundle.manifest as unknown as Record<string, unknown>;
        files = bundle.files;
      } else {
        res.status(400).json({error: 'No theme package (.zip or .json) provided'});
        return;
      }

      const rawSlug = String(manifestRaw?.slug ?? '');
      const cleanSlug = sanitizeSlugInput(rawSlug, 'imported-theme');
      const entryName = String(manifestRaw?.entry ?? 'theme.ts');
      if (files[entryName]) {
        const diag = compileTypeScriptSnippet(files[entryName], entryName);
        if (!diag.diagnostic.ok) {
          res.status(400).json({
            error: `TypeScript compile error in ${entryName}: ${diag.diagnostic.errors.map((e) => e.text).join('; ')}`,
          });
          return;
        }
      }

      const manifest: ThemeManifest = {
        slug: cleanSlug,
        name_fa: String(manifestRaw.name_fa ?? manifestRaw.name_en ?? cleanSlug),
        name_en: String(manifestRaw.name_en ?? manifestRaw.name_fa ?? cleanSlug),
        version: String(manifestRaw.version ?? '1.0.0'),
        author: String(manifestRaw.author ?? 'Community'),
        description_fa: String(manifestRaw.description_fa ?? ''),
        description_en: String(manifestRaw.description_en ?? ''),
        entry: entryName,
        styles: String(manifestRaw.styles ?? 'styles.css'),
        defaultConfig: (manifestRaw.defaultConfig as ThemeConfig) ?? {
          accentColor: '#1E3A8A',
          backgroundColor: '#FFFFFF',
          surfaceColor: '#F8FAFC',
          textColor: '#0F172A',
          layoutVariant: 'minimal-grid',
          showHero: true,
          showReadingTime: true,
        },
      };

      files['manifest.json'] = JSON.stringify(manifest, null, 2);
      for (const [relPath, content] of Object.entries(files)) {
        writePackageFile('theme', cleanSlug, relPath, content);
      }

      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR REPLACE INTO themes (slug, name_fa, name_en, version, author, description_fa, description_en, active, config_json, installed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT active FROM themes WHERE slug = ?), 0), ?, ?)`
      ).run(
        cleanSlug,
        manifest.name_fa,
        manifest.name_en,
        manifest.version,
        manifest.author,
        manifest.description_fa,
        manifest.description_en,
        cleanSlug,
        JSON.stringify(manifest.defaultConfig),
        now
      );

      runtime.reload(db);
      res.status(201).json({themes: getThemes(db), slug: cleanSlug});
    } catch (err: unknown) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to import theme package'});
    }
  });

  app.get('/api/admin/themes/:slug/export', requireAuth, (req, res) => {
    try {
      const format = req.query.format === 'json' ? 'json' : 'zip';
      const slug = req.params.slug;
      if (format === 'json') {
        const bundle = exportPackageToBundle('theme', slug);
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-theme.json"`);
        res.json(bundle);
      } else {
        const buf = exportPackageToZipBuffer('theme', slug);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-theme.zip"`);
        res.send(buf);
      }
    } catch (err: unknown) {
      res.status(404).json({error: err instanceof Error ? err.message : 'Export failed'});
    }
  });

  app.delete('/api/admin/themes/:slug', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const row = db.prepare('SELECT active FROM themes WHERE slug = ?').get(slug) as {active: number} | undefined;
    if (!row) {
      res.status(404).json({error: 'Theme not found'});
      return;
    }
    if (row.active === 1) {
      res.status(400).json({error: 'Cannot delete the currently active theme'});
      return;
    }
    db.prepare('DELETE FROM themes WHERE slug = ?').run(slug);
    deletePackageDir('theme', slug);
    res.json({themes: getThemes(db)});
  });

  // ==================== PLUGINS MANAGEMENT ====================
  app.get('/api/admin/plugins', requireAuth, (_req, res) => {
    const plugins = getPlugins(db).map((p) => ({
      ...p,
      compileError: runtime.getPluginError(p.slug),
    }));
    res.json({plugins, snapshot: runtime.getSnapshot()});
  });

  app.post('/api/admin/plugins/:slug/toggle', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const row = db.prepare('SELECT active FROM plugins WHERE slug = ?').get(slug) as {active: number} | undefined;
    if (!row) {
      res.status(404).json({error: 'Plugin not found'});
      return;
    }
    const nextActive = row.active === 1 ? 0 : 1;
    db.prepare('UPDATE plugins SET active = ? WHERE slug = ?').run(nextActive, slug);
    runtime.reload(db);
    const plugins = getPlugins(db).map((p) => ({
      ...p,
      compileError: runtime.getPluginError(p.slug),
    }));
    res.json({plugins, snapshot: runtime.getSnapshot()});
  });

  app.put('/api/admin/plugins/:slug/settings', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    const row = db.prepare('SELECT slug FROM plugins WHERE slug = ?').get(slug);
    if (!row) {
      res.status(404).json({error: 'Plugin not found'});
      return;
    }
    db.prepare('UPDATE plugins SET settings_json = ? WHERE slug = ?').run(JSON.stringify(req.body ?? {}), slug);
    runtime.reload(db);
    const plugins = getPlugins(db).map((p) => ({
      ...p,
      compileError: runtime.getPluginError(p.slug),
    }));
    res.json({plugins, snapshot: runtime.getSnapshot()});
  });

  app.post('/api/admin/plugins/create', requireAdmin, (req, res) => {
    const {slug, name_fa, name_en, description_fa, description_en} = req.body as {
      slug?: string;
      name_fa?: string;
      name_en?: string;
      description_fa?: string;
      description_en?: string;
    };
    const cleanSlug = sanitizeSlugInput(slug || name_en || 'custom-plugin', 'plugin');
    const existing = db.prepare('SELECT slug FROM plugins WHERE slug = ?').get(cleanSlug);
    if (existing) {
      res.status(409).json({error: 'Plugin slug already exists'});
      return;
    }

    const manifest: PluginManifest = {
      slug: cleanSlug,
      name_fa: (name_fa ?? '').trim() || cleanSlug,
      name_en: (name_en ?? '').trim() || cleanSlug,
      version: '1.0.0',
      author: 'Custom Developer',
      description_fa: (description_fa ?? 'افزونه تایپ‌اسکریپت سفارشی').trim(),
      description_en: (description_en ?? 'Custom TypeScript plugin built in QalamPress Studio.').trim(),
      entry: 'index.ts',
      settingsSchema: [
        {
          key: 'badgeText',
          label_fa: 'متن نشان انتهای مقاله',
          label_en: 'Post Footer Note',
          type: 'text',
          defaultValue: 'Published via QalamPress',
        },
      ],
    };

    const starterTs = `// ${manifest.name_en} — QalamPress TypeScript Plugin
export default function register(cms: any) {
  const note = String(cms.settings.badgeText || 'Published via QalamPress');

  // Add a custom shortcode: [note]text[/note]
  cms.registerShortcode('note', (_attrs: Record<string, string>, inner: string) => {
    return '<div class="cms-callout"><div class="cms-callout-title">' + cms.escapeHtml(note) + '</div><div>' + cms.escapeHtml(inner) + '</div></div>';
  }, 'Render a custom note box');

  // Register a Dashboard Widget
  cms.registerAdminWidget({
    id: '${cleanSlug}-widget',
    title_fa: '${manifest.name_fa}',
    title_en: '${manifest.name_en}',
    summary_fa: 'افزونه اختصاصی شما با موفقیت کامپایل و فعال شده است.',
    summary_en: 'Your custom TypeScript plugin compiled and loaded cleanly.',
    metricValue: 'Active',
    metricLabel_fa: 'وضعیت اجرا',
    metricLabel_en: 'Runtime State'
  });
}
`;

    writePackageFile('plugin', cleanSlug, 'manifest.json', JSON.stringify(manifest, null, 2));
    writePackageFile('plugin', cleanSlug, 'index.ts', starterTs);

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO plugins (slug, name_fa, name_en, version, author, description_fa, description_en, active, settings_json, settings_schema_json, installed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      manifest.slug,
      manifest.name_fa,
      manifest.name_en,
      manifest.version,
      manifest.author,
      manifest.description_fa,
      manifest.description_en,
      JSON.stringify({badgeText: 'Published via QalamPress'}),
      JSON.stringify(manifest.settingsSchema ?? []),
      now
    );

    runtime.reload(db);
    const plugins = getPlugins(db).map((p) => ({
      ...p,
      compileError: runtime.getPluginError(p.slug),
    }));
    res.status(201).json({plugins, slug: cleanSlug, snapshot: runtime.getSnapshot()});
  });

  app.post('/api/admin/plugins/import', requireAdmin, uploadMemory.single('package'), (req, res) => {
    try {
      let manifestRaw: Record<string, unknown>;
      let files: Record<string, string>;

      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext === '.zip') {
          const parsed = parseZipUpload(req.file.buffer);
          manifestRaw = parsed.manifest;
          files = parsed.files;
        } else {
          const json = JSON.parse(req.file.buffer.toString('utf8')) as PackageBundle;
          manifestRaw = json.manifest as unknown as Record<string, unknown>;
          files = json.files;
        }
      } else if (req.body?.bundle) {
        const bundle = req.body.bundle as PackageBundle;
        manifestRaw = bundle.manifest as unknown as Record<string, unknown>;
        files = bundle.files;
      } else {
        res.status(400).json({error: 'No plugin package (.zip or .json) provided'});
        return;
      }

      const rawSlug = String(manifestRaw?.slug ?? '');
      const cleanSlug = sanitizeSlugInput(rawSlug, 'imported-plugin');
      const entryName = String(manifestRaw?.entry ?? 'index.ts');
      if (!files[entryName]) {
        res.status(400).json({error: `Plugin entry file "${entryName}" not found in bundle`});
        return;
      }

      const diag = compileTypeScriptSnippet(files[entryName], entryName);
      if (!diag.diagnostic.ok) {
        res.status(400).json({
          error: `TypeScript compile error in ${entryName}: ${diag.diagnostic.errors.map((e) => e.text).join('; ')}`,
        });
        return;
      }

      const schema = Array.isArray(manifestRaw.settingsSchema) ? manifestRaw.settingsSchema : [];
      const defaultSettings: Record<string, unknown> = {};
      for (const field of schema as Array<{key: string; defaultValue: unknown}>) {
        if (field?.key) defaultSettings[field.key] = field.defaultValue;
      }

      const manifest: PluginManifest = {
        slug: cleanSlug,
        name_fa: String(manifestRaw.name_fa ?? manifestRaw.name_en ?? cleanSlug),
        name_en: String(manifestRaw.name_en ?? manifestRaw.name_fa ?? cleanSlug),
        version: String(manifestRaw.version ?? '1.0.0'),
        author: String(manifestRaw.author ?? 'Community'),
        description_fa: String(manifestRaw.description_fa ?? ''),
        description_en: String(manifestRaw.description_en ?? ''),
        entry: entryName,
        settingsSchema: schema as PluginManifest['settingsSchema'],
      };

      files['manifest.json'] = JSON.stringify(manifest, null, 2);
      for (const [relPath, content] of Object.entries(files)) {
        writePackageFile('plugin', cleanSlug, relPath, content);
      }

      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR REPLACE INTO plugins (slug, name_fa, name_en, version, author, description_fa, description_en, active, settings_json, settings_schema_json, installed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(
        cleanSlug,
        manifest.name_fa,
        manifest.name_en,
        manifest.version,
        manifest.author,
        manifest.description_fa,
        manifest.description_en,
        JSON.stringify(defaultSettings),
        JSON.stringify(schema),
        now
      );

      runtime.reload(db);
      const plugins = getPlugins(db).map((p) => ({
        ...p,
        compileError: runtime.getPluginError(p.slug),
      }));
      res.status(201).json({plugins, slug: cleanSlug, snapshot: runtime.getSnapshot()});
    } catch (err: unknown) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to import plugin package'});
    }
  });

  app.get('/api/admin/plugins/:slug/export', requireAuth, (req, res) => {
    try {
      const format = req.query.format === 'json' ? 'json' : 'zip';
      const slug = req.params.slug;
      if (format === 'json') {
        const bundle = exportPackageToBundle('plugin', slug);
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-plugin.json"`);
        res.json(bundle);
      } else {
        const buf = exportPackageToZipBuffer('plugin', slug);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-plugin.zip"`);
        res.send(buf);
      }
    } catch (err: unknown) {
      res.status(404).json({error: err instanceof Error ? err.message : 'Export failed'});
    }
  });

  app.delete('/api/admin/plugins/:slug', requireAdmin, (req, res) => {
    const slug = req.params.slug;
    db.prepare('DELETE FROM plugins WHERE slug = ?').run(slug);
    deletePackageDir('plugin', slug);
    runtime.reload(db);
    const plugins = getPlugins(db).map((p) => ({
      ...p,
      compileError: runtime.getPluginError(p.slug),
    }));
    res.json({plugins, snapshot: runtime.getSnapshot()});
  });

  // ==================== DEVELOPER STUDIO IDE ====================
  app.get('/api/admin/studio/:kind/:slug/files', requireAdmin, (req, res) => {
    const kind = req.params.kind === 'theme' ? 'theme' : 'plugin';
    const slug = req.params.slug;
    try {
      const files = listPackageFiles(kind, slug);
      res.json({files, snapshot: runtime.getSnapshot()});
    } catch (err: unknown) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to read package files'});
    }
  });

  app.put('/api/admin/studio/:kind/:slug/file', requireAdmin, (req, res) => {
    const kind = req.params.kind === 'theme' ? 'theme' : 'plugin';
    const slug = req.params.slug;
    const {filePath, content} = req.body as {filePath?: string; content?: string};

    if (!filePath || typeof content !== 'string') {
      res.status(400).json({error: 'filePath and content are required'});
      return;
    }

    try {
      let diagnostic = {ok: true, errors: [] as Array<{text: string; line?: number; column?: number}>, compiledBytes: 0};

      if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
        const compiled = compileTypeScriptSnippet(content, filePath);
        diagnostic = {
          ok: compiled.diagnostic.ok,
          errors: compiled.diagnostic.errors,
          compiledBytes: compiled.diagnostic.compiledBytes ?? 0,
        };
        if (!compiled.diagnostic.ok) {
          res.status(422).json({diagnostic, files: listPackageFiles(kind, slug), snapshot: runtime.getSnapshot()});
          return;
        }
      } else if (filePath === 'manifest.json') {
        const parsed = JSON.parse(content) as Record<string, unknown>;
        if (kind === 'theme') {
          db.prepare(
            'UPDATE themes SET name_fa = ?, name_en = ?, version = ?, author = ?, description_fa = ?, description_en = ? WHERE slug = ?'
          ).run(
            String(parsed.name_fa ?? slug),
            String(parsed.name_en ?? slug),
            String(parsed.version ?? '1.0.0'),
            String(parsed.author ?? ''),
            String(parsed.description_fa ?? ''),
            String(parsed.description_en ?? ''),
            slug
          );
        } else {
          db.prepare(
            'UPDATE plugins SET name_fa = ?, name_en = ?, version = ?, author = ?, description_fa = ?, description_en = ?, settings_schema_json = ? WHERE slug = ?'
          ).run(
            String(parsed.name_fa ?? slug),
            String(parsed.name_en ?? slug),
            String(parsed.version ?? '1.0.0'),
            String(parsed.author ?? ''),
            String(parsed.description_fa ?? ''),
            String(parsed.description_en ?? ''),
            JSON.stringify(Array.isArray(parsed.settingsSchema) ? parsed.settingsSchema : []),
            slug
          );
        }
      }

      writePackageFile(kind, slug, filePath, content);
      runtime.reload(db);

      res.json({
        diagnostic,
        files: listPackageFiles(kind, slug),
        snapshot: runtime.getSnapshot(),
      });
    } catch (err: unknown) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Failed to save file'});
    }
  });

  app.post('/api/admin/studio/logs/clear', requireAdmin, (_req, res) => {
    runtime.clearLogs();
    res.json({snapshot: runtime.getSnapshot()});
  });

  // ==================== MENUS & THEME WIDGETS ====================
  app.get('/api/admin/menus', requireAuth, (_req, res) => {
    res.json({menus: getMenus(db)});
  });

  app.post('/api/admin/menus', requireAdmin, (req, res) => {
    const {location, label_fa, label_en, link_type, target} = req.body as {
      location?: 'header' | 'footer';
      label_fa?: string;
      label_en?: string;
      link_type?: 'home' | 'page' | 'category' | 'custom';
      target?: string;
    };
    const loc = location === 'footer' ? 'footer' : 'header';
    const lType = link_type === 'home' || link_type === 'page' || link_type === 'category' ? link_type : 'custom';
    const cleanTarget = (target ?? '').trim();
    if (lType === 'custom' && !/^(https?:\/\/|\/[^/])/i.test(cleanTarget)) {
      res.status(400).json({error: 'Custom URL must start with http://, https://, or /'});
      return;
    }
    const fa = (label_fa ?? '').trim() || (label_en ?? '').trim();
    const en = (label_en ?? '').trim() || fa;
    if (!fa) {
      res.status(400).json({error: 'Menu label is required'});
      return;
    }
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM menus WHERE location = ?').get(loc) as {m: number}
    ).m;
    db.prepare(
      'INSERT INTO menus (location, label_fa, label_en, link_type, target, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(loc, fa, en, lType, cleanTarget, maxOrder + 1);
    res.status(201).json({menus: getMenus(db)});
  });

  app.put('/api/admin/menus/reorder', requireAdmin, (req, res) => {
    const {orderedIds} = req.body as {orderedIds?: number[]};
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({error: 'orderedIds array required'});
      return;
    }
    const update = db.prepare('UPDATE menus SET sort_order = ? WHERE id = ?');
    orderedIds.forEach((id, index) => {
      if (Number.isInteger(id)) update.run(index + 1, id);
    });
    res.json({menus: getMenus(db)});
  });

  app.delete('/api/admin/menus/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (Number.isInteger(id)) {
      db.prepare('DELETE FROM menus WHERE id = ?').run(id);
    }
    res.json({menus: getMenus(db)});
  });

  app.get('/api/admin/widgets', requireAuth, (_req, res) => {
    res.json({widgets: getWidgets(db), snapshot: runtime.getSnapshot()});
  });

  app.post('/api/admin/widgets', requireAdmin, (req, res) => {
    const {area, widget_type, title_fa, title_en, config} = req.body as {
      area?: 'sidebar' | 'footer';
      widget_type?: 'search' | 'recent_posts' | 'categories' | 'custom_text' | 'plugin_widget';
      title_fa?: string;
      title_en?: string;
      config?: Record<string, unknown>;
    };
    const cleanArea = area === 'footer' ? 'footer' : 'sidebar';
    const allowedTypes = new Set(['search', 'recent_posts', 'categories', 'custom_text', 'plugin_widget']);
    const cleanType = allowedTypes.has(widget_type ?? '') ? widget_type! : 'custom_text';
    const fa = (title_fa ?? '').trim() || (title_en ?? '').trim() || cleanType;
    const en = (title_en ?? '').trim() || fa;
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM widgets WHERE area = ?').get(cleanArea) as {m: number}
    ).m;
    db.prepare(
      'INSERT INTO widgets (area, widget_type, title_fa, title_en, config_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(cleanArea, cleanType, fa, en, JSON.stringify(config ?? {}), maxOrder + 1);
    res.status(201).json({widgets: getWidgets(db)});
  });

  app.put('/api/admin/widgets/reorder', requireAdmin, (req, res) => {
    const {orderedIds} = req.body as {orderedIds?: number[]};
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({error: 'orderedIds array required'});
      return;
    }
    const update = db.prepare('UPDATE widgets SET sort_order = ? WHERE id = ?');
    orderedIds.forEach((id, index) => {
      if (Number.isInteger(id)) update.run(index + 1, id);
    });
    res.json({widgets: getWidgets(db)});
  });

  app.put('/api/admin/widgets/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const {title_fa, title_en, config} = req.body as {
      title_fa?: string;
      title_en?: string;
      config?: Record<string, unknown>;
    };
    if (!Number.isInteger(id)) {
      res.status(400).json({error: 'Invalid widget ID'});
      return;
    }
    db.prepare('UPDATE widgets SET title_fa = ?, title_en = ?, config_json = ? WHERE id = ?').run(
      (title_fa ?? '').trim(),
      (title_en ?? '').trim(),
      JSON.stringify(config ?? {}),
      id
    );
    res.json({widgets: getWidgets(db)});
  });

  app.delete('/api/admin/widgets/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (Number.isInteger(id)) {
      db.prepare('DELETE FROM widgets WHERE id = ?').run(id);
    }
    res.json({widgets: getWidgets(db)});
  });

  // ==================== SETTINGS & USERS ====================
  app.get('/api/admin/settings', requireAuth, (_req, res) => {
    res.json({options: getSiteOptions(db)});
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const allowedKeys = [
      'site_title_fa',
      'site_title_en',
      'site_tagline_fa',
      'site_tagline_en',
      'default_lang',
      'posts_per_page',
      'allow_comments',
    ];
    const upsert = db.prepare('INSERT OR REPLACE INTO options (key, value) VALUES (?, ?)');
    for (const k of allowedKeys) {
      if (body[k] !== undefined) {
        upsert.run(k, String(body[k]));
      }
    }
    res.json({options: getSiteOptions(db)});
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = db
      .prepare('SELECT id, username, display_name, email, role, created_at FROM users ORDER BY id ASC')
      .all() as UserRecord[];
    res.json({users});
  });

  app.post('/api/admin/users', requireAdmin, (req, res) => {
    const {username, display_name, email, password, role} = req.body as {
      username?: string;
      display_name?: string;
      email?: string;
      password?: string;
      role?: 'admin' | 'editor' | 'author';
    };
    const cleanUser = (username ?? '').trim().toLowerCase();
    const cleanPass = (password ?? '').trim();
    if (!/^[a-z0-9_-]{3,30}$/.test(cleanUser) || cleanPass.length < 6) {
      res.status(400).json({error: 'Valid username (3+ chars) and password (6+ chars) required'});
      return;
    }
    try {
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO users (username, display_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        cleanUser,
        (display_name ?? cleanUser).trim(),
        (email ?? `${cleanUser}@qalampress.local`).trim(),
        hashPassword(cleanPass),
        role === 'editor' || role === 'author' ? role : 'admin',
        now
      );
      const users = db
        .prepare('SELECT id, username, display_name, email, role, created_at FROM users ORDER BY id ASC')
        .all() as UserRecord[];
      res.status(201).json({users});
    } catch {
      res.status(409).json({error: 'Username already exists'});
    }
  });

  app.patch('/api/admin/users/:id/password', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const {password} = req.body as {password?: string};
    const cleanPass = (password ?? '').trim();
    if (!Number.isInteger(id) || cleanPass.length < 6) {
      res.status(400).json({error: 'Valid user ID and password (6+ chars) required'});
      return;
    }
    const exists = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!exists) {
      res.status(404).json({error: 'User not found'});
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(cleanPass), id);
    res.json({ok: true});
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (req.authUser?.id === id) {
      res.status(400).json({error: 'Cannot delete the currently logged-in user'});
      return;
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    const users = db
      .prepare('SELECT id, username, display_name, email, role, created_at FROM users ORDER BY id ASC')
      .all() as UserRecord[];
    res.json({users});
  });

  // ==================== VITE / STATIC SERVING ====================
  if (!isProduction) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QalamPress CMS running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QalamPress server:', err);
  process.exit(1);
});
