import esbuild from 'esbuild';
import vm from 'node:vm';
import {marked} from 'marked';
import type Database from 'better-sqlite3';
import {listPackageFiles} from './content-fs.ts';
import {getPlugins, getSiteOptions, getThemes} from './db.ts';
import type {
  AdminWidget,
  CompileDiagnostic,
  HookRegistrySnapshot,
  LangCode,
  PluginLogEntry,
} from './types.ts';

type FilterFn = (value: unknown, context: Record<string, unknown>) => unknown;
type ActionFn = (context: Record<string, unknown>) => void;
type ShortcodeFn = (attrs: Record<string, string>, innerContent: string, context: Record<string, unknown>) => string;

interface RegisteredHook<T> {
  pluginSlug: string;
  priority: number;
  fn: T;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeRenderedHtml(html: string): string {
  // Remove dangerous tags completely
  let safe = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<(object|embed|form|input|textarea|button|style|link|meta)\b[^>]*>.*?<\/\1>/gi, '')
    .replace(/<(object|embed|form|input|textarea|button|style|link|meta)\b[^>]*\/?>/gi, '');

  // Strip inline event handlers (onclick=, onerror=, etc.)
  safe = safe.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize javascript:, vbscript:, data: URLs in quoted or unquoted href/src
  safe = safe.replace(
    /\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data)\s*:[^"']*\2/gi,
    '$1=$2#$2'
  );
  safe = safe.replace(
    /\b(href|src)\s*=\s*(?!["'])\s*(?:javascript|vbscript|data)\s*:[^\s>]*/gi,
    '$1="#"'
  );
  return safe;
}

export function compileTypeScriptSnippet(sourceCode: string, filename = 'index.ts'): {
  diagnostic: CompileDiagnostic;
  jsCode?: string;
} {
  try {
    const res = esbuild.transformSync(sourceCode, {
      loader: filename.endsWith('.tsx') ? 'tsx' : 'ts',
      format: 'cjs',
      target: 'es2022',
      sourcefile: filename,
    });
    return {
      diagnostic: {
        ok: true,
        errors: [],
        compiledBytes: Buffer.byteLength(res.code, 'utf8'),
      },
      jsCode: res.code,
    };
  } catch (err: unknown) {
    const e = err as {errors?: Array<{text: string; location?: {line?: number; column?: number}}>};
    const errors =
      Array.isArray(e?.errors) && e.errors.length > 0
        ? e.errors.map((item) => ({
            text: item.text,
            line: item.location?.line,
            column: item.location?.column,
          }))
        : [{text: err instanceof Error ? err.message : 'TypeScript compilation failed'}];
    return {
      diagnostic: {
        ok: false,
        errors,
      },
    };
  }
}

export class CmsPluginRuntime {
  private actions = new Map<string, Array<RegisteredHook<ActionFn>>>();
  private filters = new Map<string, Array<RegisteredHook<FilterFn>>>();
  private shortcodes = new Map<string, {pluginSlug: string; fn: ShortcodeFn; description?: string}>();
  private adminWidgets: AdminWidget[] = [];
  private headInjections: Array<{pluginSlug: string; html: string}> = [];
  private footerInjections: Array<{pluginSlug: string; html: string}> = [];
  private pluginErrors = new Map<string, string>();
  private activeThemeCss = '';
  private logs: PluginLogEntry[] = [];
  private logSeq = 1;

  private pushLog(pluginSlug: string, level: 'log' | 'warn' | 'error', args: unknown[]): void {
    const formatted = args
      .map((a) => {
        if (typeof a === 'string') return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ')
      .slice(0, 600);

    this.logs.push({
      id: this.logSeq++,
      timestamp: new Date().toISOString(),
      pluginSlug,
      level,
      message: formatted,
    });
    if (this.logs.length > 100) {
      this.logs = this.logs.slice(-100);
    }
  }

  public clearLogs(): void {
    this.logs = [];
  }

  public reload(db: Database.Database): void {
    this.actions.clear();
    this.filters.clear();
    this.shortcodes.clear();
    this.adminWidgets = [];
    this.headInjections = [];
    this.footerInjections = [];
    this.pluginErrors.clear();
    this.activeThemeCss = '';

    const themes = getThemes(db);
    const activeTheme = themes.find((t) => t.active) ?? themes[0];

    if (activeTheme) {
      const themeFiles = listPackageFiles('theme', activeTheme.slug);
      this.activeThemeCss = themeFiles['styles.css'] ?? '';
      const entryFile = themeFiles['theme.ts'] ?? themeFiles['index.ts'];
      if (entryFile) {
        this.executeModuleInSandbox(activeTheme.slug, entryFile, {}, db, true);
      }
    }

    const plugins = getPlugins(db);
    for (const plugin of plugins) {
      if (!plugin.active) continue;
      const files = listPackageFiles('plugin', plugin.slug);
      const entrySource = files['index.ts'] ?? files['index.tsx'] ?? files['main.ts'];
      if (!entrySource) {
        this.pluginErrors.set(plugin.slug, 'Missing entry file (index.ts)');
        this.pushLog(plugin.slug, 'error', ['Missing entry file (index.ts)']);
        continue;
      }
      this.executeModuleInSandbox(plugin.slug, entrySource, plugin.settings, db, false);
    }
  }

  private executeModuleInSandbox(
    slug: string,
    tsCode: string,
    settings: Record<string, unknown>,
    db: Database.Database,
    isTheme: boolean
  ): void {
    const compiled = compileTypeScriptSnippet(tsCode, isTheme ? 'theme.ts' : 'index.ts');
    if (!compiled.diagnostic.ok || !compiled.jsCode) {
      const msg = compiled.diagnostic.errors.map((e) => (e.line ? `Line ${e.line}: ${e.text}` : e.text)).join('; ');
      this.pluginErrors.set(slug, msg);
      return;
    }

    const cmsApi = {
      settings,
      escapeHtml,
      getOption: (key: string) => {
        const opts = getSiteOptions(db) as unknown as Record<string, unknown>;
        return opts[key];
      },
      addAction: (hook: string, fn: ActionFn, priority = 10) => {
        if (typeof fn !== 'function') return;
        const list = this.actions.get(hook) ?? [];
        list.push({pluginSlug: slug, priority, fn});
        list.sort((a, b) => a.priority - b.priority);
        this.actions.set(hook, list);
      },
      addFilter: (hook: string, fn: FilterFn, priority = 10) => {
        if (typeof fn !== 'function') return;
        const list = this.filters.get(hook) ?? [];
        list.push({pluginSlug: slug, priority, fn});
        list.sort((a, b) => a.priority - b.priority);
        this.filters.set(hook, list);
      },
      registerShortcode: (tag: string, fn: ShortcodeFn, description?: string) => {
        if (typeof fn !== 'function' || !/^[a-zA-Z0-9_-]+$/.test(tag)) return;
        this.shortcodes.set(tag, {pluginSlug: slug, fn, description});
      },
      registerAdminWidget: (widget: Omit<AdminWidget, 'pluginSlug'>) => {
        if (!widget || !widget.id) return;
        this.adminWidgets.push({
          ...widget,
          pluginSlug: slug,
        });
      },
      injectHead: (html: string) => {
        if (typeof html === 'string') {
          this.headInjections.push({pluginSlug: slug, html});
        }
      },
      injectFooter: (html: string) => {
        if (typeof html === 'string') {
          this.footerInjections.push({pluginSlug: slug, html});
        }
      },
    };

    try {
      const moduleObj: {exports: Record<string, unknown>} = {exports: {}};
      const sandbox = {
        module: moduleObj,
        exports: moduleObj.exports,
        console: {
          log: (...args: unknown[]) => this.pushLog(slug, 'log', args),
          warn: (...args: unknown[]) => this.pushLog(slug, 'warn', args),
          error: (...args: unknown[]) => this.pushLog(slug, 'error', args),
        },
        Math,
        Date,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        RegExp,
      };
      const context = vm.createContext(sandbox, {
        codeGeneration: {strings: false, wasm: false},
      });
      const script = new vm.Script(compiled.jsCode, {filename: `${slug}.cjs`});
      script.runInContext(context, {timeout: 250});

      const exported = moduleObj.exports;
      const registerFn =
        typeof exported.default === 'function'
          ? (exported.default as (cms: typeof cmsApi) => void)
          : typeof exported.register === 'function'
            ? (exported.register as (cms: typeof cmsApi) => void)
            : typeof (exported.theme as {setup?: (cms: typeof cmsApi) => void})?.setup === 'function'
              ? ((exported.theme as {setup: (cms: typeof cmsApi) => void}).setup)
              : null;

      if (registerFn) {
        registerFn(cmsApi);
        this.pushLog(slug, 'log', [`Initialized (${isTheme ? 'theme' : 'plugin'})`]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Runtime execution error';
      this.pluginErrors.set(slug, msg);
      this.pushLog(slug, 'error', [msg]);
    }
  }

  public applyFilters<T>(hook: string, initialValue: T, context: Record<string, unknown> = {}): T {
    const handlers = this.filters.get(hook);
    if (!handlers || handlers.length === 0) return initialValue;
    let value: unknown = initialValue;
    for (const h of handlers) {
      try {
        value = h.fn(value, context);
      } catch (err: unknown) {
        this.pluginErrors.set(h.pluginSlug, err instanceof Error ? err.message : 'Filter error');
      }
    }
    return value as T;
  }

  public doAction(hook: string, context: Record<string, unknown> = {}): void {
    const handlers = this.actions.get(hook);
    if (!handlers) return;
    for (const h of handlers) {
      try {
        h.fn(context);
      } catch (err: unknown) {
        this.pluginErrors.set(h.pluginSlug, err instanceof Error ? err.message : 'Action error');
      }
    }
  }

  public renderContent(markdownText: string, lang: LangCode): {html: string; readingMinutes: number} {
    const baseWords = markdownText.trim().split(/\s+/).filter(Boolean).length;
    const defaultMinutes = Math.max(1, Math.ceil(baseWords / 180));
    const readingMinutes = Number(
      this.applyFilters('postReadingMinutes', defaultMinutes, {rawText: markdownText, lang})
    ) || defaultMinutes;

    // 1. Expand shortcodes safely via placeholders before Markdown parsing
    const placeholders = new Map<string, string>();
    let idx = 0;

    const parseAttrs = (rawAttrs: string): Record<string, string> => {
      const attrs: Record<string, string> = {};
      const attrRe = /([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g;
      let m: RegExpExecArray | null;
      while ((m = attrRe.exec(rawAttrs)) !== null) {
        attrs[m[1]] = m[2];
      }
      return attrs;
    };

    // Block shortcodes: [tag attr="val"]inner[/tag]
    let withTokens = markdownText.replace(
      /\[([a-zA-Z0-9_-]+)([^\]]*)\]([\s\S]*?)\[\/\1\]/g,
      (full, tag: string, rawAttrs: string, inner: string) => {
        const sc = this.shortcodes.get(tag);
        if (!sc) return full;
        try {
          const out = sc.fn(parseAttrs(rawAttrs), inner, {lang});
          const token = `QALAM_SC_${idx++}_TOKEN`;
          placeholders.set(token, sanitizeRenderedHtml(String(out)));
          return `\n\n${token}\n\n`;
        } catch {
          return full;
        }
      }
    );

    // Self-closing shortcodes: [tag attr="val" /] or [tag attr="val"]
    withTokens = withTokens.replace(
      /\[([a-zA-Z0-9_-]+)([^\]]*?)\/?\]/g,
      (full, tag: string, rawAttrs: string) => {
        const sc = this.shortcodes.get(tag);
        if (!sc) return full;
        try {
          const out = sc.fn(parseAttrs(rawAttrs), '', {lang});
          const token = `QALAM_SC_${idx++}_TOKEN`;
          placeholders.set(token, sanitizeRenderedHtml(String(out)));
          return token;
        } catch {
          return full;
        }
      }
    );

    // 2. Convert Markdown to HTML
    let html = marked.parse(withTokens, {async: false}) as string;

    // 3. Re-inject rendered shortcodes
    for (const [token, fragment] of placeholders.entries()) {
      html = html.replace(new RegExp(`<p>\\s*${token}\\s*</p>`, 'g'), fragment);
      html = html.replace(new RegExp(token, 'g'), fragment);
    }

    // 4. Apply plugin content filters (e.g. Reading Time TOC injection)
    html = this.applyFilters('filterPostHtml', html, {lang, rawText: markdownText});

    // 5. Final XSS sanitization pass
    html = sanitizeRenderedHtml(html);

    return {html, readingMinutes};
  }

  public getActiveThemeCss(): string {
    return this.activeThemeCss;
  }

  public getPluginError(slug: string): string | null {
    return this.pluginErrors.get(slug) ?? null;
  }

  public getSnapshot(): HookRegistrySnapshot {
    const actions: HookRegistrySnapshot['actions'] = [];
    for (const [hook, list] of this.actions.entries()) {
      for (const item of list) {
        actions.push({hook, pluginSlug: item.pluginSlug, priority: item.priority});
      }
    }

    const filters: HookRegistrySnapshot['filters'] = [];
    for (const [hook, list] of this.filters.entries()) {
      for (const item of list) {
        filters.push({hook, pluginSlug: item.pluginSlug, priority: item.priority});
      }
    }

    const shortcodes: HookRegistrySnapshot['shortcodes'] = [];
    for (const [tag, entry] of this.shortcodes.entries()) {
      shortcodes.push({tag, pluginSlug: entry.pluginSlug, description: entry.description});
    }

    const pluginErrors: HookRegistrySnapshot['pluginErrors'] = [];
    for (const [pluginSlug, error] of this.pluginErrors.entries()) {
      pluginErrors.push({pluginSlug, error});
    }

    return {
      actions,
      filters,
      shortcodes,
      widgets: [...this.adminWidgets],
      headInjections: [...this.headInjections],
      footerInjections: [...this.footerInjections],
      pluginErrors,
      logs: [...this.logs].reverse(),
    };
  }
}
