import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Columns2,
  Columns3,
  Copy,
  CreditCard,
  Heading2,
  HelpCircle,
  Image as ImageIcon,
  LayoutTemplate,
  Minus,
  Monitor,
  MousePointerClick,
  MoveVertical,
  Pilcrow,
  Plus,
  Quote,
  RectangleHorizontal,
  Save,
  Smartphone,
  Sparkles,
  StickyNote,
  Tablet,
  Trash2,
} from 'lucide-react';
import type {
  MediaRecord,
  PostRecord,
  PostStatus,
  QbColumn,
  QbSection,
  QbWidget,
  QbWidgetType,
} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';
import {QbSectionRenderer, safeBuilderUrl} from '../QbSectionRenderer.tsx';

interface ElementorBuilderProps {
  initialPostId?: number | null;
  onNavigate?: (tab: string) => void;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createDefaultWidget(type: QbWidgetType, lang: 'fa' | 'en', mediaList: MediaRecord[]): QbWidget {
  const id = uid('w');
  switch (type) {
    case 'heading':
      return {
        id,
        type,
        data: {title: lang === 'fa' ? 'تیتر بخش جدید' : 'New Section Headline', level: 2},
        style: {align: 'start', padding: 'none', radius: 'none'},
      };
    case 'text':
      return {
        id,
        type,
        data: {
          text:
            lang === 'fa'
              ? 'این متن نمونه برای معرفی محصول یا توضیح ایده اصلی شما در صفحه است.'
              : 'Add concise, clear editorial copy to introduce your idea or product.',
        },
        style: {align: 'start', padding: 'none', radius: 'none'},
      };
    case 'image':
      return {
        id,
        type,
        data: {
          url: mediaList[0]?.url ?? '/src/assets/images/post_minimal_studio_1795902719808.jpg',
          caption: lang === 'fa' ? 'توضیح تصویر' : 'Image caption',
        },
        style: {align: 'start', padding: 'none', radius: 'md'},
      };
    case 'button':
      return {
        id,
        type,
        data: {
          label: lang === 'fa' ? 'شروع کنید' : 'Get Started',
          url: '#top',
          buttonVariant: 'solid',
        },
        style: {align: 'start', padding: 'none', radius: 'md'},
      };
    case 'hero':
      return {
        id,
        type,
        data: {
          title: lang === 'fa' ? 'تیتر اصلی صفحه فرود' : 'Craft Pages Visually',
          subtitle:
            lang === 'fa'
              ? 'زیرعنوان توضیحی کوتاه برای معرفی پیام کلیدی این صفحه.'
              : 'Concise subtitle introducing the core proposition of your page.',
          label: lang === 'fa' ? 'مشاهده بیشتر' : 'Learn More',
          url: '#top',
        },
        style: {align: 'center', padding: 'none', radius: 'lg'},
      };
    case 'feature':
      return {
        id,
        type,
        data: {
          title: lang === 'fa' ? 'ویژگی کلیدی' : 'Core Capability',
          text:
            lang === 'fa'
              ? 'توضیح کوتاه درباره مزیت این ویژگی برای کاربران.'
              : 'Short explanation of how this capability benefits readers.',
        },
        style: {align: 'start', padding: 'none', radius: 'md'},
      };
    case 'stat':
      return {
        id,
        type,
        data: {
          value: '99.9%',
          label: lang === 'fa' ? 'پایداری سرویس' : 'Uptime Reliability',
        },
        style: {align: 'start', padding: 'none', radius: 'md'},
      };
    case 'pricing':
      return {
        id,
        type,
        data: {
          title: lang === 'fa' ? 'پلن حرفه‌ای' : 'Pro Plan',
          price: lang === 'fa' ? '۲۹۰ هزار' : '$29',
          period: lang === 'fa' ? 'ماهانه' : 'mo',
          features:
            lang === 'fa'
              ? 'طراحی نامحدود صفحه|خروجی و نصب افزونه|پشتیبانی اختصاصی'
              : 'Unlimited Visual Pages|Theme & Plugin Studio|Priority Support',
          label: lang === 'fa' ? 'انتخاب پلن' : 'Choose Plan',
          url: '#top',
          highlight: true,
        },
        style: {align: 'start', padding: 'none', radius: 'lg'},
      };
    case 'testimonial':
      return {
        id,
        type,
        data: {
          text:
            lang === 'fa'
              ? 'کار با صفحه‌ساز قلم‌ساز سرعت انتشار صفحات فرود ما را چند برابر کرد.'
              : 'QalamBuilder cut our landing page launch time down to minutes.',
          author: lang === 'fa' ? 'سارا بهرامی' : 'Sara Bahrami',
          role: lang === 'fa' ? 'مدیر محصول' : 'Product Lead',
        },
        style: {align: 'start', padding: 'none', radius: 'md'},
      };
    case 'faq':
      return {
        id,
        type,
        data: {
          title: lang === 'fa' ? 'سوال متداول چیست؟' : 'How does visual editing work?',
          text:
            lang === 'fa'
              ? 'پاسخ کامل و شفاف به سوال بازدیدکننده در این بخش قرار می‌گیرد.'
              : 'Changes appear instantly on the canvas and render cleanly on your live site.',
        },
      };
    case 'callout':
      return {
        id,
        type,
        data: {
          title: lang === 'fa' ? 'نکته مهم' : 'Key Highlight',
          text:
            lang === 'fa'
              ? 'پیام ویژه یا راهنمای سریع برای توجه بیشتر خواننده.'
              : 'Important note or takeaway highlighted for readers.',
        },
      };
    case 'spacer':
      return {id, type, data: {height: 32}};
    case 'divider':
    default:
      return {id, type: 'divider', data: {}};
  }
}

function createSection(colCount: 1 | 2 | 3): QbSection {
  const columns: QbColumn[] = Array.from({length: colCount}).map(() => ({
    id: uid('col'),
    widgets: [],
  }));
  return {
    id: uid('sec'),
    columns,
    settings: {
      paddingY: 'md',
      gap: 'md',
      boxed: true,
      border: false,
    },
  };
}

export function sectionsToShortcodeMarkdown(sections: QbSection[]): string {
  const esc = (s?: string) => (s ?? '').replace(/"/g, "'").replace(/\n+/g, ' ').trim();
  return sections
    .map((sec) =>
      sec.columns
        .flatMap((col) =>
          col.widgets.map((w) => {
            switch (w.type) {
              case 'heading':
                return `${w.data.level === 3 ? '###' : '##'} ${w.data.title ?? ''}`;
              case 'text':
                return w.data.text ?? '';
              case 'image': {
                const u = safeBuilderUrl(w.data.url);
                return u !== '#' ? `![${(w.data.caption ?? 'image').replace(/[\[\]]/g, '')}](${u})` : '';
              }
              case 'button':
                return `[qb_button label="${esc(w.data.label)}" url="${esc(safeBuilderUrl(w.data.url))}" style="${w.data.buttonVariant ?? 'solid'}" /]`;
              case 'hero':
                return `[qb_hero title="${esc(w.data.title)}" subtitle="${esc(w.data.subtitle)}" btn="${esc(w.data.label)}" url="${esc(safeBuilderUrl(w.data.url))}" /]`;
              case 'feature':
                return `[qb_feature title="${esc(w.data.title)}" desc="${esc(w.data.text)}" /]`;
              case 'stat':
                return `[stat value="${esc(w.data.value)}" label="${esc(w.data.label)}" /]`;
              case 'pricing':
                return `[qb_pricing plan="${esc(w.data.title)}" price="${esc(w.data.price)}" period="${esc(w.data.period)}" features="${esc(w.data.features)}" btn="${esc(w.data.label)}" url="${esc(safeBuilderUrl(w.data.url))}" /]`;
              case 'testimonial':
                return `[quote author="${esc(w.data.author)}"]${w.data.text ?? ''}[/quote]`;
              case 'faq':
                return `[qb_faq q="${esc(w.data.title)}" a="${esc(w.data.text)}" /]`;
              case 'callout':
                return `[callout title="${esc(w.data.title)}"]${w.data.text ?? ''}[/callout]`;
              case 'spacer':
                return `[qb_spacer height="${w.data.height ?? 32}" /]`;
              case 'divider':
                return '---';
              default:
                return '';
            }
          })
        )
        .filter(Boolean)
        .join('\n\n')
    )
    .filter(Boolean)
    .join('\n\n');
}

export function ElementorBuilder({initialPostId, onNavigate}: ElementorBuilderProps) {
  const {lang, t, site, apiFetch, refreshSite, showToast} = useCms();

  const isBuilderPluginActive = useMemo(
    () => (site?.activePlugins ?? []).some((p) => p.slug === 'qalam-builder'),
    [site?.activePlugins]
  );

  const [entries, setEntries] = useState<PostRecord[]>([]);
  const [mediaList, setMediaList] = useState<MediaRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialPostId ?? null);
  const [canvasLang, setCanvasLang] = useState<'fa' | 'en'>(lang);
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [panelTab, setPanelTab] = useState<'elements' | 'inspector'>('elements');
  const [inspectorTab, setInspectorTab] = useState<'content' | 'style'>('content');
  const [sectionsFa, setSectionsFa] = useState<QbSection[]>([]);
  const [sectionsEn, setSectionsEn] = useState<QbSection[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [selectedColId, setSelectedColId] = useState<string | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitleFa, setNewTitleFa] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');

  const loadData = useCallback(async () => {
    const [pRes, mRes] = await Promise.all([
      apiFetch<{posts: PostRecord[]}>('/api/admin/posts?type=all&status=all'),
      apiFetch<{media: MediaRecord[]}>('/api/admin/media'),
    ]);
    setEntries(pRes.posts);
    setMediaList(mRes.media);

    const target =
      (initialPostId ? pRes.posts.find((p) => p.id === initialPostId) : null) ??
      pRes.posts.find((p) => p.slug === 'qalambuilder-showcase') ??
      pRes.posts[0] ??
      null;

    if (target) {
      setSelectedId(target.id);
      setSectionsFa(
        target.meta?.elementor_fa?.length ? target.meta.elementor_fa : [createSection(1)]
      );
      setSectionsEn(
        target.meta?.elementor_en?.length ? target.meta.elementor_en : [createSection(1)]
      );
    }
  }, [apiFetch, initialPostId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currentEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId]
  );

  const activeSections = canvasLang === 'fa' ? sectionsFa : sectionsEn;
  const setActiveSections = useCallback(
    (updater: QbSection[] | ((prev: QbSection[]) => QbSection[])) => {
      if (canvasLang === 'fa') {
        setSectionsFa(updater);
      } else {
        setSectionsEn(updater);
      }
    },
    [canvasLang]
  );

  const handleSelectEntry = (id: number) => {
    const found = entries.find((e) => e.id === id);
    if (!found) return;
    setSelectedId(found.id);
    setSectionsFa(found.meta?.elementor_fa?.length ? found.meta.elementor_fa : [createSection(1)]);
    setSectionsEn(found.meta?.elementor_en?.length ? found.meta.elementor_en : [createSection(1)]);
    setSelectedSectionId(null);
    setSelectedColId(null);
    setSelectedWidgetId(null);
  };

  const handleCreateNewLanding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleFa.trim() && !newTitleEn.trim()) return;
    const starterSec = createSection(1);
    starterSec.columns[0].widgets.push(createDefaultWidget('hero', canvasLang, mediaList));
    const res = await apiFetch<{post: PostRecord}>('/api/admin/posts', {
      method: 'POST',
      body: JSON.stringify({
        type: 'page',
        title_fa: newTitleFa.trim() || newTitleEn.trim(),
        title_en: newTitleEn.trim() || newTitleFa.trim(),
        content_fa: sectionsToShortcodeMarkdown([starterSec]),
        content_en: sectionsToShortcodeMarkdown([starterSec]),
        status: 'draft',
        meta: {elementor_fa: [starterSec], elementor_en: [starterSec]},
      }),
    });
    setCreatingNew(false);
    setNewTitleFa('');
    setNewTitleEn('');
    await refreshSite();
    setEntries((prev) => [res.post, ...prev]);
    handleSelectEntry(res.post.id);
    showToast(t.save, 'success');
  };

  const handleSave = async (status: PostStatus) => {
    if (!currentEntry) return;
    setSaving(true);
    try {
      const nextContentFa = sectionsFa.some((s) => s.columns.some((c) => c.widgets.length > 0))
        ? sectionsToShortcodeMarkdown(sectionsFa)
        : currentEntry.content_fa;
      const nextContentEn = sectionsEn.some((s) => s.columns.some((c) => c.widgets.length > 0))
        ? sectionsToShortcodeMarkdown(sectionsEn)
        : currentEntry.content_en;

      const res = await apiFetch<{post: PostRecord}>(`/api/admin/posts/${currentEntry.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          type: currentEntry.type,
          slug: currentEntry.slug,
          title_fa: currentEntry.title_fa,
          title_en: currentEntry.title_en,
          excerpt_fa: currentEntry.excerpt_fa,
          excerpt_en: currentEntry.excerpt_en,
          content_fa: nextContentFa,
          content_en: nextContentEn,
          status,
          featured_image: currentEntry.featured_image,
          meta: {
            ...(currentEntry.meta ?? {}),
            elementor_fa: sectionsFa,
            elementor_en: sectionsEn,
          },
        }),
      });
      setEntries((prev) => prev.map((item) => (item.id === res.post.id ? res.post : item)));
      await refreshSite();
      showToast(t.save, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addSection = (cols: 1 | 2 | 3) => {
    const sec = createSection(cols);
    setActiveSections((prev) => [...prev, sec]);
    setSelectedSectionId(sec.id);
    setSelectedColId(sec.columns[0].id);
    setSelectedWidgetId(null);
  };

  const addWidgetToTarget = (type: QbWidgetType, secId?: string, colId?: string) => {
    const w = createDefaultWidget(type, canvasLang, mediaList);
    setActiveSections((prev) => {
      if (prev.length === 0) {
        const fresh = createSection(1);
        fresh.columns[0].widgets.push(w);
        setSelectedSectionId(fresh.id);
        setSelectedColId(fresh.columns[0].id);
        setSelectedWidgetId(w.id);
        return [fresh];
      }
      const targetSecId = secId ?? selectedSectionId ?? prev[prev.length - 1].id;
      return prev.map((sec) => {
        if (sec.id !== targetSecId) return sec;
        const targetColId = colId ?? selectedColId ?? sec.columns[0].id;
        return {
          ...sec,
          columns: sec.columns.map((c) =>
            c.id === targetColId ? {...c, widgets: [...c.widgets, w]} : c
          ),
        };
      });
    });
    setSelectedWidgetId(w.id);
    setPanelTab('inspector');
    setInspectorTab('content');
  };

  const insertPresetTemplate = (preset: 'landing' | 'pricing' | 'faq') => {
    const blocks: QbSection[] = [];
    if (preset === 'landing') {
      const s1 = createSection(1);
      s1.columns[0].widgets.push(createDefaultWidget('hero', canvasLang, mediaList));
      const s2 = createSection(3);
      s2.columns.forEach((c) => c.widgets.push(createDefaultWidget('feature', canvasLang, mediaList)));
      blocks.push(s1, s2);
    } else if (preset === 'pricing') {
      const s = createSection(2);
      s.columns[0].widgets.push({
        ...createDefaultWidget('pricing', canvasLang, mediaList),
        data: {
          title: canvasLang === 'fa' ? 'پایه' : 'Standard',
          price: canvasLang === 'fa' ? 'رایگان' : 'Free',
          period: canvasLang === 'fa' ? 'همیشگی' : 'forever',
          features: canvasLang === 'fa' ? 'امکانات پایه|دسترسی عمومی' : 'Core Features|Public Access',
          label: canvasLang === 'fa' ? 'شروع' : 'Start',
          url: '#top',
          highlight: false,
        },
      });
      s.columns[1].widgets.push(createDefaultWidget('pricing', canvasLang, mediaList));
      blocks.push(s);
    } else {
      const s = createSection(2);
      s.columns[0].widgets.push(createDefaultWidget('testimonial', canvasLang, mediaList));
      s.columns[1].widgets.push(createDefaultWidget('faq', canvasLang, mediaList));
      s.columns[1].widgets.push(createDefaultWidget('faq', canvasLang, mediaList));
      blocks.push(s);
    }
    setActiveSections((prev) => [...prev, ...blocks]);
    setShowTemplates(false);
  };

  const selectedSection = useMemo(
    () => activeSections.find((s) => s.id === selectedSectionId) ?? null,
    [activeSections, selectedSectionId]
  );

  const selectedWidget = useMemo(() => {
    for (const s of activeSections) {
      for (const c of s.columns) {
        const found = c.widgets.find((w) => w.id === selectedWidgetId);
        if (found) return found;
      }
    }
    return null;
  }, [activeSections, selectedWidgetId]);

  const updateSelectedWidget = (patch: Partial<QbWidget>) => {
    if (!selectedWidgetId) return;
    setActiveSections((prev) =>
      prev.map((sec) => ({
        ...sec,
        columns: sec.columns.map((col) => ({
          ...col,
          widgets: col.widgets.map((w) => (w.id === selectedWidgetId ? {...w, ...patch} : w)),
        })),
      }))
    );
  };

  const updateSelectedSection = (patch: Partial<QbSection['settings']>) => {
    if (!selectedSectionId) return;
    setActiveSections((prev) =>
      prev.map((sec) =>
        sec.id === selectedSectionId ? {...sec, settings: {...sec.settings, ...patch}} : sec
      )
    );
  };

  const changeSectionColumns = (count: 1 | 2 | 3) => {
    if (!selectedSectionId) return;
    setActiveSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== selectedSectionId) return sec;
        const cols = [...sec.columns];
        while (cols.length < count) {
          cols.push({id: uid('col'), widgets: []});
        }
        if (cols.length > count) {
          const overflow = cols.slice(count).flatMap((c) => c.widgets);
          cols.length = count;
          cols[count - 1] = {...cols[count - 1], widgets: [...cols[count - 1].widgets, ...overflow]};
        }
        return {...sec, columns: cols};
      })
    );
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    setActiveSections((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicateSection = (index: number) => {
    setActiveSections((prev) => {
      const copy = [...prev];
      const cloned: QbSection = JSON.parse(JSON.stringify(copy[index]));
      cloned.id = uid('sec');
      cloned.columns = cloned.columns.map((c) => ({
        id: uid('col'),
        widgets: c.widgets.map((w) => ({...w, id: uid('w')})),
      }));
      copy.splice(index + 1, 0, cloned);
      return copy;
    });
  };

  const deleteSection = (id: string) => {
    setActiveSections((prev) => prev.filter((s) => s.id !== id));
    if (selectedSectionId === id) {
      setSelectedSectionId(null);
      setSelectedWidgetId(null);
    }
  };

  const moveWidget = (secId: string, colId: string, wIdx: number, delta: -1 | 1) => {
    setActiveSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== secId) return sec;
        return {
          ...sec,
          columns: sec.columns.map((col) => {
            if (col.id !== colId) return col;
            const target = wIdx + delta;
            if (target < 0 || target >= col.widgets.length) return col;
            const copy = [...col.widgets];
            const [item] = copy.splice(wIdx, 1);
            copy.splice(target, 0, item);
            return {...col, widgets: copy};
          }),
        };
      })
    );
  };

  const deleteWidget = (secId: string, colId: string, wId: string) => {
    setActiveSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== secId) return sec;
        return {
          ...sec,
          columns: sec.columns.map((col) =>
            col.id === colId ? {...col, widgets: col.widgets.filter((w) => w.id !== wId)} : col
          ),
        };
      })
    );
    if (selectedWidgetId === wId) setSelectedWidgetId(null);
  };

  const paletteItems: Array<{type: QbWidgetType; label: string; icon: typeof Heading2}> = [
    {type: 'hero', label: 'Hero Banner', icon: Sparkles},
    {type: 'heading', label: t.blockHeading, icon: Heading2},
    {type: 'text', label: t.blockParagraph, icon: Pilcrow},
    {type: 'image', label: t.blockImage, icon: ImageIcon},
    {type: 'button', label: 'CTA Button', icon: MousePointerClick},
    {type: 'feature', label: 'Feature Card', icon: RectangleHorizontal},
    {type: 'stat', label: t.blockStats, icon: BarChart3},
    {type: 'pricing', label: 'Pricing Card', icon: CreditCard},
    {type: 'testimonial', label: t.blockQuote, icon: Quote},
    {type: 'faq', label: 'FAQ Accordion', icon: HelpCircle},
    {type: 'callout', label: t.blockCallout, icon: StickyNote},
    {type: 'spacer', label: 'Spacer', icon: MoveVertical},
    {type: 'divider', label: t.blockDivider, icon: Minus},
  ];

  if (!isBuilderPluginActive) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto space-y-4">
        <h2 className="text-base font-bold text-slate-900">{t.navBuilder}</h2>
        <p className="text-sm text-slate-600 leading-relaxed">{t.qbPluginDisabled}</p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('plugins')}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md cursor-pointer"
          >
            {t.qbGoPlugins}
          </button>
        )}
      </div>
    );
  }

  const themeConfig = site?.activeTheme?.config ?? {
    accentColor: '#9A3412',
    backgroundColor: '#FBF9F5',
    surfaceColor: '#F4EFE6',
    textColor: '#1C1917',
  };

  const canvasWidthClass =
    device === 'mobile' ? 'max-w-[390px]' : device === 'tablet' ? 'max-w-[768px]' : 'max-w-full';

  return (
    <div className="space-y-4">
      {/* Elementor Top Editor Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedId ?? ''}
            onChange={(e) => handleSelectEntry(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white max-w-[230px]"
          >
            {entries.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.type}] {lang === 'fa' ? item.title_fa : item.title_en}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCreatingNew((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.qbNewLanding}</span>
          </button>

          <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setCanvasLang('fa')}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                canvasLang === 'fa' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              فارسی
            </button>
            <button
              type="button"
              onClick={() => setCanvasLang('en')}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                canvasLang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              EN
            </button>
          </div>

          <div className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`p-1.5 rounded cursor-pointer ${
                device === 'desktop' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="Desktop"
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDevice('tablet')}
              className={`p-1.5 rounded cursor-pointer ${
                device === 'tablet' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="Tablet"
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`p-1.5 rounded cursor-pointer ${
                device === 'mobile' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="Mobile"
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>{t.qbTemplates}</span>
          </button>
          <button
            type="button"
            disabled={saving || !currentEntry}
            onClick={() => void handleSave('draft')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
          >
            {t.saveDraft}
          </button>
          <button
            type="button"
            disabled={saving || !currentEntry}
            onClick={() => void handleSave('publish')}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t.publish}</span>
          </button>
        </div>
      </div>

      {creatingNew && (
        <form
          onSubmit={handleCreateNewLanding}
          className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">{t.titleFa}</label>
            <input
              type="text"
              required
              value={newTitleFa}
              onChange={(e) => setNewTitleFa(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded border border-slate-200"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">{t.titleEn}</label>
            <input
              type="text"
              dir="ltr"
              value={newTitleEn}
              onChange={(e) => setNewTitleEn(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded border border-slate-200"
            />
          </div>
          <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded cursor-pointer">
            {t.save}
          </button>
        </form>
      )}

      {showTemplates && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => insertPresetTemplate('landing')}
            className="p-3.5 text-start border border-slate-200 rounded-lg hover:border-slate-900 cursor-pointer"
          >
            <div className="text-xs font-bold text-slate-900">Hero + 3-Column Features</div>
            <div className="text-[11px] text-slate-500 mt-1">Banner CTA followed by 3 balanced feature cards</div>
          </button>
          <button
            type="button"
            onClick={() => insertPresetTemplate('pricing')}
            className="p-3.5 text-start border border-slate-200 rounded-lg hover:border-slate-900 cursor-pointer"
          >
            <div className="text-xs font-bold text-slate-900">2-Column Pricing Matrix</div>
            <div className="text-[11px] text-slate-500 mt-1">Side-by-side plan cards with highlighted tier</div>
          </button>
          <button
            type="button"
            onClick={() => insertPresetTemplate('faq')}
            className="p-3.5 text-start border border-slate-200 rounded-lg hover:border-slate-900 cursor-pointer"
          >
            <div className="text-xs font-bold text-slate-900">Testimonial + FAQ Split</div>
            <div className="text-[11px] text-slate-500 mt-1">Quote card paired with interactive FAQ accordions</div>
          </button>
        </div>
      )}

      {/* Elementor Main Workspace: Panel + Live WYSIWYG Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Elementor Panel */}
        <div className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setPanelTab('elements')}
              className={`py-2.5 text-xs font-semibold cursor-pointer ${
                panelTab === 'elements' ? 'bg-white text-slate-900 border-b-2 border-slate-900' : 'text-slate-500'
              }`}
            >
              {t.qbElements}
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('inspector')}
              className={`py-2.5 text-xs font-semibold cursor-pointer ${
                panelTab === 'inspector' ? 'bg-white text-slate-900 border-b-2 border-slate-900' : 'text-slate-500'
              }`}
            >
              {t.qbInspector}
            </button>
          </div>

          {panelTab === 'elements' ? (
            <div className="p-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {paletteItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-qb-widget', item.type);
                      }}
                      onClick={() => addWidgetToTarget(item.type)}
                      className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-slate-50 text-slate-700 cursor-grab active:cursor-grabbing transition-colors"
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px] font-medium text-center leading-tight">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {selectedWidget ? (
                <>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold font-code uppercase text-slate-800">
                      {selectedWidget.type}
                    </span>
                    <div className="inline-flex p-0.5 rounded bg-slate-100 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setInspectorTab('content')}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                          inspectorTab === 'content' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {t.qbContentTab}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectorTab('style')}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                          inspectorTab === 'style' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {t.qbStyleTab}
                      </button>
                    </div>
                  </div>

                  {inspectorTab === 'content' ? (
                    <div className="space-y-3 text-xs">
                      {selectedWidget.type === 'heading' && (
                        <>
                          <select
                            value={selectedWidget.data.level ?? 2}
                            onChange={(e) =>
                              updateSelectedWidget({
                                data: {...selectedWidget.data, level: Number(e.target.value) as 1 | 2 | 3},
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          >
                            <option value={1}>H1</option>
                            <option value={2}>H2</option>
                            <option value={3}>H3</option>
                          </select>
                          <input
                            type="text"
                            value={selectedWidget.data.title ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, title: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                        </>
                      )}

                      {selectedWidget.type === 'text' && (
                        <textarea
                          rows={4}
                          value={selectedWidget.data.text ?? ''}
                          onChange={(e) =>
                            updateSelectedWidget({data: {...selectedWidget.data, text: e.target.value}})
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                        />
                      )}

                      {selectedWidget.type === 'image' && (
                        <>
                          <select
                            value={selectedWidget.data.url ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, url: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          >
                            {mediaList.map((m) => (
                              <option key={m.id} value={m.url}>
                                {m.filename}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Caption"
                            value={selectedWidget.data.caption ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, caption: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                        </>
                      )}

                      {selectedWidget.type === 'button' && (
                        <>
                          <input
                            type="text"
                            placeholder="Label"
                            value={selectedWidget.data.label ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, label: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="https://..."
                            value={selectedWidget.data.url ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, url: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 font-code rounded border border-slate-200"
                          />
                          <select
                            value={selectedWidget.data.buttonVariant ?? 'solid'}
                            onChange={(e) =>
                              updateSelectedWidget({
                                data: {
                                  ...selectedWidget.data,
                                  buttonVariant: e.target.value === 'outline' ? 'outline' : 'solid',
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          >
                            <option value="solid">Solid</option>
                            <option value="outline">Outline</option>
                          </select>
                        </>
                      )}

                      {selectedWidget.type === 'hero' && (
                        <>
                          <input
                            type="text"
                            placeholder="Headline"
                            value={selectedWidget.data.title ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, title: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <textarea
                            rows={3}
                            placeholder="Subtitle"
                            value={selectedWidget.data.subtitle ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, subtitle: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="CTA Label"
                            value={selectedWidget.data.label ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, label: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="CTA URL"
                            value={selectedWidget.data.url ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, url: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 font-code rounded border border-slate-200"
                          />
                        </>
                      )}

                      {(selectedWidget.type === 'feature' ||
                        selectedWidget.type === 'faq' ||
                        selectedWidget.type === 'callout') && (
                        <>
                          <input
                            type="text"
                            placeholder="Title / Question"
                            value={selectedWidget.data.title ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, title: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <textarea
                            rows={3}
                            placeholder="Description / Answer"
                            value={selectedWidget.data.text ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, text: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                        </>
                      )}

                      {selectedWidget.type === 'stat' && (
                        <>
                          <input
                            type="text"
                            placeholder="Value"
                            value={selectedWidget.data.value ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, value: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 font-bold rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="Label"
                            value={selectedWidget.data.label ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, label: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                        </>
                      )}

                      {selectedWidget.type === 'pricing' && (
                        <>
                          <input
                            type="text"
                            placeholder="Plan Name"
                            value={selectedWidget.data.title ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, title: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="Price"
                              value={selectedWidget.data.price ?? ''}
                              onChange={(e) =>
                                updateSelectedWidget({data: {...selectedWidget.data, price: e.target.value}})
                              }
                              className="px-2.5 py-1.5 rounded border border-slate-200"
                            />
                            <input
                              type="text"
                              placeholder="Period"
                              value={selectedWidget.data.period ?? ''}
                              onChange={(e) =>
                                updateSelectedWidget({data: {...selectedWidget.data, period: e.target.value}})
                              }
                              className="px-2.5 py-1.5 rounded border border-slate-200"
                            />
                          </div>
                          <textarea
                            rows={2}
                            placeholder="Feature 1|Feature 2|Feature 3"
                            value={selectedWidget.data.features ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, features: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="Button Label"
                            value={selectedWidget.data.label ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, label: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedWidget.data.highlight)}
                              onChange={(e) =>
                                updateSelectedWidget({data: {...selectedWidget.data, highlight: e.target.checked}})
                              }
                            />
                            <span>Highlight Tier</span>
                          </label>
                        </>
                      )}

                      {selectedWidget.type === 'testimonial' && (
                        <>
                          <textarea
                            rows={3}
                            placeholder="Quote"
                            value={selectedWidget.data.text ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, text: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="Author"
                            value={selectedWidget.data.author ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, author: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="Role"
                            value={selectedWidget.data.role ?? ''}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, role: e.target.value}})
                            }
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                          />
                        </>
                      )}

                      {selectedWidget.type === 'spacer' && (
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Height ({selectedWidget.data.height ?? 32}px)
                          </label>
                          <input
                            type="range"
                            min={8}
                            max={160}
                            value={selectedWidget.data.height ?? 32}
                            onChange={(e) =>
                              updateSelectedWidget({data: {...selectedWidget.data, height: Number(e.target.value)}})
                            }
                            className="w-full"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">{t.qbAlign}</label>
                        <div className="grid grid-cols-3 gap-1">
                          {(['start', 'center', 'end'] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() =>
                                updateSelectedWidget({style: {...(selectedWidget.style ?? {}), align: al}})
                              }
                              className={`py-1.5 flex items-center justify-center rounded border cursor-pointer ${
                                (selectedWidget.style?.align ?? 'start') === al
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'border-slate-200 text-slate-600'
                              }`}
                            >
                              {al === 'start' ? (
                                <AlignRight className="w-3.5 h-3.5" />
                              ) : al === 'center' ? (
                                <AlignCenter className="w-3.5 h-3.5" />
                              ) : (
                                <AlignLeft className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">{t.qbTextColor}</label>
                          <input
                            type="color"
                            value={selectedWidget.style?.color || themeConfig.textColor}
                            onChange={(e) =>
                              updateSelectedWidget({style: {...(selectedWidget.style ?? {}), color: e.target.value}})
                            }
                            className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">{t.qbBgColor}</label>
                          <input
                            type="color"
                            value={selectedWidget.style?.bgColor || '#ffffff'}
                            onChange={(e) =>
                              updateSelectedWidget({style: {...(selectedWidget.style ?? {}), bgColor: e.target.value}})
                            }
                            className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">{t.qbPadding}</label>
                        <select
                          value={selectedWidget.style?.padding ?? 'none'}
                          onChange={(e) =>
                            updateSelectedWidget({
                              style: {
                                ...(selectedWidget.style ?? {}),
                                padding: e.target.value as 'none' | 'sm' | 'md' | 'lg',
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                        >
                          <option value="none">None</option>
                          <option value="sm">Small</option>
                          <option value="md">Medium</option>
                          <option value="lg">Large</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">{t.qbRadius}</label>
                        <select
                          value={selectedWidget.style?.radius ?? 'md'}
                          onChange={(e) =>
                            updateSelectedWidget({
                              style: {
                                ...(selectedWidget.style ?? {}),
                                radius: e.target.value as 'none' | 'md' | 'lg',
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                        >
                          <option value="none">None</option>
                          <option value="md">Medium</option>
                          <option value="lg">Large</option>
                        </select>
                      </div>
                    </div>
                  )}
                </>
              ) : selectedSection ? (
                <div className="space-y-3 text-xs">
                  <div className="font-bold text-slate-800 pb-2 border-b border-slate-100">{t.qbSectionSettings}</div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">{t.qbColumns}</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([1, 2, 3] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => changeSectionColumns(cnt)}
                          className={`py-1.5 rounded border font-semibold cursor-pointer ${
                            selectedSection.columns.length === cnt
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">{t.qbBgColor}</label>
                    <input
                      type="color"
                      value={selectedSection.settings.bgColor || themeConfig.backgroundColor}
                      onChange={(e) => updateSelectedSection({bgColor: e.target.value})}
                      className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">{t.qbPadding}</label>
                    <select
                      value={selectedSection.settings.paddingY ?? 'md'}
                      onChange={(e) =>
                        updateSelectedSection({paddingY: e.target.value as 'sm' | 'md' | 'lg'})
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200"
                    >
                      <option value="sm">Compact</option>
                      <option value="md">Normal</option>
                      <option value="lg">Spacious</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedSection.settings.border)}
                      onChange={(e) => updateSelectedSection({border: e.target.checked})}
                    />
                    <span>Show Border</span>
                  </label>
                </div>
              ) : (
                <p className="text-xs text-slate-500 leading-relaxed py-6 text-center">{t.qbSelectHint}</p>
              )}
            </div>
          )}
        </div>

        {/* Center Live WYSIWYG Canvas */}
        <div className="lg:col-span-8 xl:col-span-9 flex justify-center">
          <div
            dir={canvasLang === 'fa' ? 'rtl' : 'ltr'}
            className={`w-full ${canvasWidthClass} transition-all duration-200 rounded-xl border border-slate-200 p-4 sm:p-6 min-h-[540px] space-y-6`}
            style={{
              backgroundColor: themeConfig.backgroundColor,
              color: themeConfig.textColor,
            }}
            onClick={() => {
              setSelectedWidgetId(null);
            }}
          >
            <QbSectionRenderer
              sections={activeSections}
              accentColor={themeConfig.accentColor}
              surfaceColor={themeConfig.surfaceColor}
              textColor={themeConfig.textColor}
              editable
              selectedSectionId={selectedSectionId}
              selectedWidgetId={selectedWidgetId}
              emptyColLabel={t.qbEmptyCol}
              onSelectSection={(secId) => {
                setSelectedSectionId(secId);
                setSelectedWidgetId(null);
                setPanelTab('inspector');
              }}
              onSelectWidget={(secId, colId, wId) => {
                setSelectedSectionId(secId);
                setSelectedColId(colId);
                setSelectedWidgetId(wId);
                setPanelTab('inspector');
                setInspectorTab('content');
              }}
              onDropWidget={(secId, colId, wType) => {
                setSelectedSectionId(secId);
                setSelectedColId(colId);
                addWidgetToTarget(wType, secId, colId);
              }}
              renderSectionActions={(sec, secIdx) => (
                <div
                  className="mb-2 flex items-center justify-between text-[11px] text-slate-500 bg-white/90 border border-slate-200 rounded px-2.5 py-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-code">
                    Section ({sec.columns.length} col)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={secIdx === 0}
                      onClick={() => moveSection(secIdx, -1)}
                      className="p-1 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={secIdx === activeSections.length - 1}
                      onClick={() => moveSection(secIdx, 1)}
                      className="p-1 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateSection(secIdx)}
                      className="p-1 hover:text-slate-900 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSection(sec.id)}
                      className="p-1 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
              renderWidgetActions={(sec, col, widget, wIdx) => (
                <div
                  className="hidden group-hover:flex items-center gap-0.5 absolute top-1.5 end-1.5 z-10 bg-slate-900 text-white rounded px-1.5 py-0.5 shadow-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={wIdx === 0}
                    onClick={() => moveWidget(sec.id, col.id, wIdx, -1)}
                    className="p-0.5 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={wIdx === col.widgets.length - 1}
                    onClick={() => moveWidget(sec.id, col.id, wIdx, 1)}
                    className="p-0.5 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteWidget(sec.id, col.id, widget.id)}
                    className="p-0.5 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            />

            {/* Add Section Picker */}
            <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-white/70 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium text-slate-600">{t.qbAddSection}:</span>
              <button
                type="button"
                onClick={() => addSection(1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-900 rounded-md cursor-pointer"
              >
                <RectangleHorizontal className="w-3.5 h-3.5" />
                <span>1 Col</span>
              </button>
              <button
                type="button"
                onClick={() => addSection(2)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-900 rounded-md cursor-pointer"
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>2 Cols</span>
              </button>
              <button
                type="button"
                onClick={() => addSection(3)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-slate-900 rounded-md cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>3 Cols</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
