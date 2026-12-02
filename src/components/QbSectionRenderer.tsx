import React from 'react';
import {Check} from 'lucide-react';
import type {QbColumn, QbSection, QbWidget, QbWidgetType} from '../../server/types.ts';
import {EditorialImage} from './EditorialImage.tsx';

export function safeBuilderUrl(raw?: string): string {
  const u = (raw ?? '').trim();
  return /^(https?:\/\/|\/[^/]|#)/i.test(u) ? u : '#';
}

interface QbSectionRendererProps {
  sections: QbSection[];
  accentColor?: string;
  surfaceColor?: string;
  textColor?: string;
  editable?: boolean;
  selectedSectionId?: string | null;
  selectedWidgetId?: string | null;
  emptyColLabel?: string;
  onSelectSection?: (sectionId: string) => void;
  onSelectWidget?: (sectionId: string, colId: string, widgetId: string) => void;
  onDropWidget?: (sectionId: string, colId: string, widgetType: QbWidgetType) => void;
  renderSectionActions?: (section: QbSection, secIdx: number) => React.ReactNode;
  renderWidgetActions?: (section: QbSection, col: QbColumn, widget: QbWidget, wIdx: number) => React.ReactNode;
}

const PADDING_Y = {
  sm: 'py-4',
  md: 'py-8',
  lg: 'py-12',
} as const;

const WIDGET_PADDING = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-8',
} as const;

const WIDGET_RADIUS = {
  none: 'rounded-none',
  md: 'rounded-lg',
  lg: 'rounded-xl',
} as const;

const ALIGN_CLASS = {
  start: 'text-start',
  center: 'text-center',
  end: 'text-end',
} as const;

export function QbSectionRenderer({
  sections,
  accentColor = '#0F172A',
  surfaceColor = '#F8FAFC',
  textColor = '#0F172A',
  editable = false,
  selectedSectionId,
  selectedWidgetId,
  emptyColLabel = 'Drop widget here',
  onSelectSection,
  onSelectWidget,
  onDropWidget,
  renderSectionActions,
  renderWidgetActions,
}: QbSectionRendererProps) {
  return (
    <div className="space-y-4">
      {sections.map((section, secIdx) => {
        const colCount = section.columns.length;
        const gridCols =
          colCount === 3
            ? 'grid-cols-1 md:grid-cols-3'
            : colCount === 2
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1';
        const gapClass =
          section.settings.gap === 'lg' ? 'gap-8' : section.settings.gap === 'sm' ? 'gap-3' : 'gap-5';
        const padClass = PADDING_Y[section.settings.paddingY ?? 'md'];
        const isSelectedSection = editable && selectedSectionId === section.id && !selectedWidgetId;

        return (
          <section
            key={section.id}
            onClick={(e) => {
              if (!editable) return;
              e.stopPropagation();
              onSelectSection?.(section.id);
            }}
            className={`relative transition-all ${padClass} ${section.settings.boxed !== false ? 'px-5 sm:px-7' : 'px-2'} ${
              section.settings.border ? 'border' : ''
            } rounded-xl ${
              editable
                ? isSelectedSection
                  ? 'ring-2 ring-sky-600 border border-sky-200'
                  : 'border border-dashed border-slate-200 hover:border-sky-300'
                : ''
            }`}
            style={{
              backgroundColor: section.settings.bgColor || 'transparent',
              borderColor: section.settings.border ? 'rgba(15, 23, 42, 0.12)' : undefined,
            }}
          >
            {editable && renderSectionActions?.(section, secIdx)}

            <div className={`grid ${gridCols} ${gapClass} items-stretch`}>
              {section.columns.map((col) => (
                <div
                  key={col.id}
                  onDragOver={(e) => {
                    if (!editable) return;
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (!editable) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const wType = e.dataTransfer.getData('application/x-qb-widget') as QbWidgetType;
                    if (wType) {
                      onDropWidget?.(section.id, col.id, wType);
                    }
                  }}
                  className={`flex flex-col gap-4 ${
                    editable ? 'min-h-[76px] p-2 rounded-lg border border-dashed border-slate-200/90' : ''
                  }`}
                >
                  {col.widgets.length === 0 && editable && (
                    <div className="flex-1 flex items-center justify-center text-[11px] text-slate-400 py-6 text-center">
                      {emptyColLabel}
                    </div>
                  )}

                  {col.widgets.map((widget, wIdx) => {
                    const isSelectedWidget = editable && selectedWidgetId === widget.id;
                    const st = widget.style ?? {};
                    const align = ALIGN_CLASS[st.align ?? 'start'];
                    const pad = WIDGET_PADDING[st.padding ?? 'none'];
                    const rad = WIDGET_RADIUS[st.radius ?? 'md'];

                    return (
                      <div
                        key={widget.id}
                        onClick={(e) => {
                          if (!editable) return;
                          e.stopPropagation();
                          onSelectWidget?.(section.id, col.id, widget.id);
                        }}
                        className={`relative group ${pad} ${rad} ${align} transition-all ${
                          editable
                            ? isSelectedWidget
                              ? 'ring-2 ring-indigo-600 cursor-pointer'
                              : 'hover:ring-1 hover:ring-indigo-300 cursor-pointer'
                            : ''
                        }`}
                        style={{
                          backgroundColor: st.bgColor || undefined,
                          color: st.color || undefined,
                        }}
                      >
                        {editable && renderWidgetActions?.(section, col, widget, wIdx)}
                        <QbWidgetBody
                          widget={widget}
                          accentColor={accentColor}
                          surfaceColor={surfaceColor}
                          textColor={textColor}
                          editable={editable}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function QbWidgetBody({
  widget,
  accentColor,
  surfaceColor,
  textColor,
  editable,
}: {
  widget: QbWidget;
  accentColor: string;
  surfaceColor: string;
  textColor: string;
  editable: boolean;
}) {
  const {type, data, style} = widget;
  const align = style?.align ?? 'start';

  switch (type) {
    case 'heading': {
      const sizeClass =
        data.level === 1
          ? 'text-3xl sm:text-4xl font-bold font-editorial-display'
          : data.level === 3
            ? 'text-xl font-bold'
            : 'text-2xl font-bold font-editorial-display';
      return <div className={`${sizeClass} leading-tight`}>{data.title || 'Heading'}</div>;
    }

    case 'text':
      return <p className="text-sm sm:text-base leading-relaxed opacity-85 whitespace-pre-line">{data.text}</p>;

    case 'image':
      return (
        <figure className="space-y-2">
          <div className="overflow-hidden rounded-lg border" style={{borderColor: 'rgba(15, 23, 42, 0.1)'}}>
            <EditorialImage
              src={data.url || '/src/assets/images/post_minimal_studio_1795902719808.jpg'}
              alt={data.caption || 'Visual block'}
              className="w-full h-56 object-cover"
            />
          </div>
          {data.caption && <figcaption className="text-xs opacity-65">{data.caption}</figcaption>}
        </figure>
      );

    case 'button': {
      const isOutline = data.buttonVariant === 'outline';
      const justify = align === 'center' ? 'justify-center' : align === 'end' ? 'justify-end' : 'justify-start';
      return (
        <div className={`flex ${justify}`}>
          <a
            href={editable ? undefined : safeBuilderUrl(data.url)}
            onClick={(e) => {
              if (editable) e.preventDefault();
            }}
            target={!editable && /^https?:\/\//i.test(data.url ?? '') ? '_blank' : undefined}
            rel={!editable && /^https?:\/\//i.test(data.url ?? '') ? 'noopener noreferrer' : undefined}
            className={`inline-flex items-center px-5 py-2.5 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 ${
              isOutline ? 'border' : 'text-white'
            }`}
            style={
              isOutline
                ? {borderColor: style?.color || accentColor, color: style?.color || accentColor}
                : {backgroundColor: style?.bgColor || accentColor}
            }
          >
            {data.label || 'Button'}
          </a>
        </div>
      );
    }

    case 'hero':
      return (
        <div
          className="rounded-xl border p-8 sm:p-12 space-y-4"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: 'rgba(15, 23, 42, 0.1)',
          }}
        >
          <h2 className="text-2xl sm:text-4xl font-bold leading-tight font-editorial-display" style={{textWrap: 'balance'}}>
            {data.title || 'Hero Headline'}
          </h2>
          {data.subtitle && <p className="text-sm sm:text-base opacity-80 max-w-2xl mx-auto leading-relaxed">{data.subtitle}</p>}
          {data.label && (
            <div className="pt-2">
              <a
                href={editable ? undefined : safeBuilderUrl(data.url)}
                onClick={(e) => {
                  if (editable) e.preventDefault();
                }}
                className="inline-flex items-center px-5 py-2.5 text-xs font-semibold text-white rounded-lg"
                style={{backgroundColor: accentColor}}
              >
                {data.label}
              </a>
            </div>
          )}
        </div>
      );

    case 'feature':
      return (
        <div
          className="h-full rounded-lg border p-5 space-y-2"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: 'rgba(15, 23, 42, 0.1)',
          }}
        >
          <div className="text-base font-bold">{data.title || 'Feature Title'}</div>
          <p className="text-xs sm:text-sm opacity-75 leading-relaxed">{data.text}</p>
        </div>
      );

    case 'stat':
      return (
        <div
          className="rounded-lg border p-5"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: 'rgba(15, 23, 42, 0.1)',
          }}
        >
          <div className="text-2xl sm:text-3xl font-bold tabular-nums" style={{color: style?.color || accentColor}}>
            {data.value || '100%'}
          </div>
          <div className="text-xs opacity-70 mt-1">{data.label || 'Metric'}</div>
        </div>
      );

    case 'pricing': {
      const items = (data.features ?? '')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      return (
        <div
          className={`h-full rounded-xl border p-6 flex flex-col justify-between space-y-5 ${
            data.highlight ? 'ring-1' : ''
          }`}
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: data.highlight ? accentColor : 'rgba(15, 23, 42, 0.12)',
            color: style?.color || textColor,
          }}
        >
          <div className="space-y-4">
            <div className="text-sm font-bold opacity-90">{data.title || 'Plan'}</div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold tabular-nums">{data.price || '$0'}</span>
              {data.period && <span className="text-xs opacity-65">/ {data.period}</span>}
            </div>
            <ul className="space-y-2 text-xs opacity-80">
              {items.map((item, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 shrink-0" style={{color: accentColor}} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          {data.label && (
            <a
              href={editable ? undefined : safeBuilderUrl(data.url)}
              onClick={(e) => {
                if (editable) e.preventDefault();
              }}
              className="block w-full text-center px-4 py-2 text-xs font-semibold text-white rounded-lg"
              style={{backgroundColor: accentColor}}
            >
              {data.label}
            </a>
          )}
        </div>
      );
    }

    case 'testimonial':
      return (
        <blockquote
          className="rounded-lg border p-5 space-y-3"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: 'rgba(15, 23, 42, 0.1)',
          }}
        >
          <p className="text-sm leading-relaxed opacity-90">«{data.text}»</p>
          {(data.author || data.role) && (
            <footer className="text-xs opacity-65">
              <span className="font-semibold opacity-100">{data.author}</span>
              {data.role ? ` · ${data.role}` : ''}
            </footer>
          )}
        </blockquote>
      );

    case 'faq':
      return (
        <details
          className="rounded-lg border p-4"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: 'rgba(15, 23, 42, 0.1)',
          }}
        >
          <summary className="text-sm font-semibold cursor-pointer">{data.title || 'Question?'}</summary>
          <p className="text-xs sm:text-sm opacity-80 leading-relaxed mt-2.5">{data.text}</p>
        </details>
      );

    case 'callout':
      return (
        <div
          className="rounded-lg border p-4 space-y-1.5"
          style={{
            backgroundColor: style?.bgColor || surfaceColor,
            borderColor: accentColor,
          }}
        >
          {data.title && <div className="text-xs font-bold">{data.title}</div>}
          <p className="text-xs sm:text-sm opacity-85 leading-relaxed">{data.text}</p>
        </div>
      );

    case 'spacer':
      return <div style={{height: `${Math.min(160, Math.max(8, data.height ?? 32))}px`}} />;

    case 'divider':
      return <hr className="border-current opacity-15 my-2" />;

    default:
      return null;
  }
}
