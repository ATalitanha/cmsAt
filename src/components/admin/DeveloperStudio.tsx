import React, {useCallback, useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Eye, EyeOff, FileCode2, Play, Plus, Terminal, Trash2} from 'lucide-react';
import type {CompileDiagnostic, HookRegistrySnapshot, PluginRecord, ThemeRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

interface DeveloperStudioProps {
  initialTarget?: {kind: 'theme' | 'plugin'; slug: string} | null;
}

export function DeveloperStudio({initialTarget}: DeveloperStudioProps) {
  const {lang, t, apiFetch, refreshSite, showToast} = useCms();

  const [themes, setThemes] = useState<ThemeRecord[]>([]);
  const [plugins, setPlugins] = useState<PluginRecord[]>([]);
  const [kind, setKind] = useState<'theme' | 'plugin'>(initialTarget?.kind ?? 'plugin');
  const [slug, setSlug] = useState<string>(initialTarget?.slug ?? 'reading-time-toc');
  const [files, setFiles] = useState<Record<string, string>>({});
  const [activeFile, setActiveFile] = useState<string>('index.ts');
  const [code, setCode] = useState<string>('');
  const [diagnostic, setDiagnostic] = useState<CompileDiagnostic | null>(null);
  const [snapshot, setSnapshot] = useState<HookRegistrySnapshot | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewTick, setPreviewTick] = useState(1);

  useEffect(() => {
    if (initialTarget) {
      setKind(initialTarget.kind);
      setSlug(initialTarget.slug);
    }
  }, [initialTarget]);

  const loadCatalog = useCallback(async () => {
    const [tRes, pRes] = await Promise.all([
      apiFetch<{themes: ThemeRecord[]}>('/api/admin/themes'),
      apiFetch<{plugins: PluginRecord[]; snapshot: HookRegistrySnapshot}>('/api/admin/plugins'),
    ]);
    setThemes(tRes.themes);
    setPlugins(pRes.plugins);
    setSnapshot(pRes.snapshot);
  }, [apiFetch]);

  const loadFiles = useCallback(async () => {
    if (!slug) return;
    try {
      const res = await apiFetch<{files: Record<string, string>; snapshot: HookRegistrySnapshot}>(
        `/api/admin/studio/${kind}/${encodeURIComponent(slug)}/files`
      );
      setFiles(res.files);
      setSnapshot(res.snapshot);
      const keys = Object.keys(res.files);
      const preferred =
        keys.find((k) => k === 'index.ts' || k === 'theme.ts') ?? keys[0] ?? 'manifest.json';
      setActiveFile(preferred);
      setCode(res.files[preferred] ?? '');
      setDiagnostic(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load files', 'error');
    }
  }, [apiFetch, kind, slug, showToast]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const selectFile = (fileName: string) => {
    setActiveFile(fileName);
    setCode(files[fileName] ?? '');
    setDiagnostic(null);
  };

  const saveActiveFile = useCallback(async () => {
    if (!slug || !activeFile) return;
    setCompiling(true);
    try {
      const data = await apiFetch<{
        diagnostic: CompileDiagnostic;
        files: Record<string, string>;
        snapshot: HookRegistrySnapshot;
      }>(`/api/admin/studio/${kind}/${encodeURIComponent(slug)}/file`, {
        method: 'PUT',
        body: JSON.stringify({filePath: activeFile, content: code}),
      });
      setDiagnostic(data.diagnostic);
      setFiles(data.files);
      setSnapshot(data.snapshot);
      setPreviewTick((n) => n + 1);
      await refreshSite();
      showToast(t.compileSuccess, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.compileError;
      setDiagnostic({ok: false, errors: [{text: msg}]});
      showToast(msg, 'error');
    } finally {
      setCompiling(false);
    }
  }, [slug, activeFile, apiFetch, kind, code, refreshSite, showToast, t.compileError, t.compileSuccess]);

  const handleClearConsole = async () => {
    try {
      const data = await apiFetch<{snapshot: HookRegistrySnapshot}>('/api/admin/studio/logs/clear', {
        method: 'POST',
      });
      setSnapshot(data.snapshot);
    } catch {
      // Ignore
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void saveActiveFile();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.substring(0, start) + '  ' + code.substring(end);
      setCode(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFileName.trim();
    if (!cleaned) return;
    try {
      const data = await apiFetch<{
        diagnostic: CompileDiagnostic;
        files: Record<string, string>;
        snapshot: HookRegistrySnapshot;
      }>(`/api/admin/studio/${kind}/${encodeURIComponent(slug)}/file`, {
        method: 'PUT',
        body: JSON.stringify({
          filePath: cleaned,
          content: cleaned.endsWith('.ts') ? '// New TypeScript module\nexport const helper = () => true;\n' : '',
        }),
      });
      setFiles(data.files);
      setActiveFile(cleaned);
      setCode(data.files[cleaned] ?? '');
      setNewFileName('');
      setShowNewFileInput(false);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to create file', 'error');
    }
  };

  const lineCount = Math.max(1, code.split('\n').length);

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setKind('plugin');
                if (plugins[0]) setSlug(plugins[0].slug);
              }}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                kind === 'plugin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.navPlugins}
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('theme');
                if (themes[0]) setSlug(themes[0].slug);
              }}
              className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                kind === 'theme' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.navThemes}
            </button>
          </div>

          <select
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white"
          >
            {kind === 'plugin'
              ? plugins.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {lang === 'fa' ? p.name_fa : p.name_en} ({p.slug})
                  </option>
                ))
              : themes.map((th) => (
                  <option key={th.slug} value={th.slug}>
                    {lang === 'fa' ? th.name_fa : th.name_en} ({th.slug})
                  </option>
                ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border cursor-pointer ${
              showPreview
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPreview ? t.hidePreview : t.livePreview}</span>
          </button>

          <button
            type="button"
            disabled={compiling}
            onClick={() => void saveActiveFile()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{compiling ? t.compiling : t.compileAndSave}</span>
          </button>
        </div>
      </div>

      {/* Main IDE + Optional Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: File Explorer */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-100">
            <span className="text-[11px] font-semibold text-slate-700 font-code truncate" dir="ltr">
              {kind}s/{slug}
            </span>
            <button
              type="button"
              onClick={() => setShowNewFileInput((v) => !v)}
              className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
              title={t.newFile}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {showNewFileInput && (
            <form onSubmit={handleCreateFile} className="flex gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="helpers.ts"
                className="flex-1 min-w-0 px-2 py-1 text-xs font-code border border-slate-200 rounded"
              />
              <button
                type="submit"
                className="px-2 py-1 text-xs font-semibold bg-slate-900 text-white rounded cursor-pointer"
              >
                +
              </button>
            </form>
          )}

          <div className="space-y-0.5" dir="ltr">
            {Object.keys(files).map((fname) => (
              <button
                key={fname}
                type="button"
                onClick={() => selectFile(fname)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-code rounded-md text-left cursor-pointer ${
                  activeFile === fname ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{fname}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Center: TypeScript Code Editor + Console */}
        <div className={`${showPreview ? 'lg:col-span-5' : 'lg:col-span-7'} space-y-4`}>
          <div className="flex flex-col bg-slate-950 text-slate-100 rounded-lg border border-slate-800 overflow-hidden">
            <div
              className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-code"
              dir="ltr"
            >
              <span>{activeFile}</span>
              <span className="text-slate-400">Ctrl/Cmd + S</span>
            </div>

            <div className="flex flex-1 min-h-[360px] max-h-[440px] overflow-auto font-code text-xs" dir="ltr">
              <div className="py-3 px-3 text-right select-none text-slate-600 bg-slate-900/50 border-r border-slate-800 tabular-nums leading-6">
                {Array.from({length: lineCount}).map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>

              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                className="flex-1 p-3 bg-transparent text-slate-100 focus:outline-none resize-none leading-6 font-code"
                rows={Math.max(15, lineCount)}
              />
            </div>

            {diagnostic && (
              <div
                className={`px-4 py-2.5 border-t text-xs font-code flex items-center gap-2 ${
                  diagnostic.ok
                    ? 'bg-emerald-950/60 border-emerald-900 text-emerald-300'
                    : 'bg-red-950/60 border-red-900 text-red-300'
                }`}
                dir="ltr"
              >
                {diagnostic.ok ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Compiled cleanly ({diagnostic.compiledBytes ?? 0} bytes JS)</span>
                  </>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{t.compileError}</span>
                    </div>
                    {diagnostic.errors.map((err, idx) => (
                      <div key={idx}>
                        {err.line ? `Line ${err.line}:${err.column ?? 0} — ` : ''}
                        {err.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Plugin Output Console */}
          <div className="bg-slate-950 text-slate-200 rounded-lg border border-slate-800 overflow-hidden">
            <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <Terminal className="w-3.5 h-3.5" />
                <span>{t.pluginConsole}</span>
                <span className="text-[11px] font-code text-slate-500 tabular-nums">
                  ({snapshot?.logs?.length ?? 0})
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleClearConsole()}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>{t.clearConsole}</span>
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto p-3 space-y-1 font-code text-[11px]" dir="ltr">
              {!snapshot?.logs || snapshot.logs.length === 0 ? (
                <div className="text-slate-500 py-2">{t.noConsoleLogs}</div>
              ) : (
                snapshot.logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 px-2 py-1 rounded ${
                      entry.level === 'error'
                        ? 'bg-red-950/50 text-red-300'
                        : entry.level === 'warn'
                          ? 'bg-amber-950/50 text-amber-300'
                          : 'text-slate-300'
                    }`}
                  >
                    <span className="text-slate-500 tabular-nums shrink-0">
                      {entry.timestamp.slice(11, 19)}
                    </span>
                    <span className="text-sky-400 shrink-0">[{entry.pluginSlug}]</span>
                    <span className="break-all">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Either Live Site Preview OR Hooks Inspector */}
        {showPreview ? (
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col min-h-[540px]">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">{t.livePreview}</span>
              <button
                type="button"
                onClick={() => setPreviewTick((n) => n + 1)}
                className="text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Reload
              </button>
            </div>
            <iframe
              key={previewTick}
              src={`/?preview=${previewTick}`}
              title="QalamPress Live Preview"
              className="w-full flex-1 border-0 min-h-[500px]"
            />
          </div>
        ) : (
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-900">{t.hooksInspector}</div>
              {snapshot && (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1">
                      Filters ({snapshot.filters.length})
                    </div>
                    <div className="space-y-1" dir="ltr">
                      {snapshot.filters.map((f, i) => (
                        <div key={i} className="font-code text-[11px] text-slate-700 bg-slate-50 px-2 py-1 rounded">
                          {f.hook} <span className="text-slate-400">({f.pluginSlug})</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1">
                      Shortcodes ({snapshot.shortcodes.length})
                    </div>
                    <div className="space-y-1" dir="ltr">
                      {snapshot.shortcodes.map((s) => (
                        <div key={s.tag} className="font-code text-[11px] text-slate-700 bg-slate-50 px-2 py-1 rounded">
                          [{s.tag}] <span className="text-slate-400">({s.pluginSlug})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900">{t.sdkCheatsheet}</div>
              <pre
                className="text-[11px] font-code text-slate-700 bg-slate-50 p-2.5 rounded overflow-x-auto leading-relaxed"
                dir="ltr"
              >
{`export default function register(cms: any) {
  console.log('Plugin loaded!');
  cms.addFilter('filterPostHtml', (html) => {
    return html;
  });
  cms.registerShortcode('tag', (attrs, inner) => {
    return '<div>' + cms.escapeHtml(inner) + '</div>';
  });
}`}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
