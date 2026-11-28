import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Trash2, Upload} from 'lucide-react';
import type {MediaRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';
import {formatCmsDate} from '../../i18n/translations.ts';

export function MediaLibrary() {
  const {lang, t, apiFetch, showToast} = useCms();
  const [media, setMedia] = useState<MediaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{media: MediaRecord[]}>('/api/admin/media');
      setMedia(res.media);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiFetch('/api/admin/media/upload', {method: 'POST', body: fd});
      showToast(t.save, 'success');
      await load();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/media/${id}`, {method: 'DELETE'});
      setMedia((prev) => prev.filter((m) => m.id !== id));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-4">
        <div className="text-sm font-semibold text-slate-900">
          {t.navMedia} ({media.length})
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.uploadImage}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">{t.loading}</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {media.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <img
                src={item.url}
                alt={lang === 'fa' ? item.alt_fa : item.alt_en}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover bg-slate-100"
              />
              <div className="p-3.5 flex items-center justify-between gap-2 border-t border-slate-100">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">{item.filename}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {Math.round(item.size_bytes / 1024)} KB · {formatCmsDate(item.created_at, lang)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                  title={t.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
