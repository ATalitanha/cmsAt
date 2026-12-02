import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Code,
  Copy,
  Heading2,
  Image as ImageIcon,
  MessageSquareQuote,
  Minus,
  Pilcrow,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type {BlockType, ContentBlock, MediaRecord} from '../../../server/types.ts';
import {useCms} from '../../context/CmsContext.tsx';

export function blocksToMarkdown(blocks: ContentBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading': {
          const prefix = b.level === 3 ? '###' : '##';
          return `${prefix} ${(b.text ?? '').trim()}`;
        }
        case 'paragraph':
          return (b.text ?? '').trim();
        case 'image': {
          const rawUrl = (b.url ?? '').trim();
          const safeUrl = /^(https?:\/\/|\/[^/])/i.test(rawUrl) ? rawUrl : '';
          return safeUrl ? `![${(b.caption ?? 'image').replace(/[\[\]]/g, '')}](${safeUrl})` : '';
        }
        case 'quote': {
          const author = (b.author ?? '').replace(/"/g, "'");
          return `[quote${author ? ` author="${author}"` : ''}]${(b.text ?? '').trim()}[/quote]`;
        }
        case 'callout': {
          const title = (b.title ?? '').replace(/"/g, "'");
          return `[callout${title ? ` title="${title}"` : ''}]${(b.text ?? '').trim()}[/callout]`;
        }
        case 'code':
          return `\`\`\`${b.language || 'ts'}\n${b.text ?? ''}\n\`\`\``;
        case 'divider':
          return '---';
        case 'stats': {
          const items = (b.stats ?? [])
            .map((s) => `[stat value="${s.value.replace(/"/g, "'")}" label="${s.label.replace(/"/g, "'")}" /]`)
            .join(' ');
          return items ? `<div class="cms-stat-grid">${items}</div>` : '';
        }
        default:
          return '';
      }
    })
    .filter(Boolean)
    .join('\n\n');
}

export function markdownToBlocks(md: string): ContentBlock[] {
  const trimmed = md.trim();
  if (!trimmed) {
    return [{id: `blk-${Date.now()}`, type: 'paragraph', text: ''}];
  }
  const chunks = trimmed.split(/\n{2,}/);
  return chunks.map((chunk, i) => {
    const id = `blk-${Date.now()}-${i}`;
    const c = chunk.trim();
    if (c.startsWith('### ')) {
      return {id, type: 'heading', level: 3, text: c.slice(4).trim()};
    }
    if (c.startsWith('## ')) {
      return {id, type: 'heading', level: 2, text: c.slice(3).trim()};
    }
    if (c === '---') {
      return {id, type: 'divider'};
    }
    if (c.startsWith('<div class="cms-stat-grid">') && c.endsWith('</div>')) {
      const stats: Array<{value: string; label: string}> = [];
      const statRe = /\[stat\s+value="([^"]*)"\s+label="([^"]*)"\s*\/?\]/g;
      let m: RegExpExecArray | null;
      while ((m = statRe.exec(c)) !== null) {
        stats.push({value: m[1], label: m[2]});
      }
      if (stats.length > 0) {
        return {id, type: 'stats', stats};
      }
    }
    const calloutMatch = c.match(/^\[callout(?:\s+title="([^"]*)")?\]([\s\S]*?)\[\/callout\]$/);
    if (calloutMatch) {
      return {id, type: 'callout', title: calloutMatch[1] ?? '', text: calloutMatch[2].trim()};
    }
    const quoteMatch = c.match(/^\[quote(?:\s+author="([^"]*)")?\]([\s\S]*?)\[\/quote\]$/);
    if (quoteMatch) {
      return {id, type: 'quote', author: quoteMatch[1] ?? '', text: quoteMatch[2].trim()};
    }
    const codeMatch = c.match(/^```([a-zA-Z0-9_-]*)\n([\s\S]*?)```$/);
    if (codeMatch) {
      return {id, type: 'code', language: codeMatch[1] || 'ts', text: codeMatch[2]};
    }
    const imgMatch = c.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      return {id, type: 'image', caption: imgMatch[1], url: imgMatch[2]};
    }
    return {id, type: 'paragraph', text: c};
  });
}

interface BlockEditorProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
  dir: 'rtl' | 'ltr';
  mediaList: MediaRecord[];
}

export function BlockEditor({blocks, onChange, dir, mediaList}: BlockEditorProps) {
  const {t} = useCms();

  const addBlock = (type: BlockType) => {
    const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let block: ContentBlock;
    switch (type) {
      case 'heading':
        block = {id, type: 'heading', level: 2, text: ''};
        break;
      case 'image':
        block = {id, type: 'image', url: mediaList[0]?.url ?? '', caption: ''};
        break;
      case 'quote':
        block = {id, type: 'quote', author: '', text: ''};
        break;
      case 'callout':
        block = {id, type: 'callout', title: '', text: ''};
        break;
      case 'code':
        block = {id, type: 'code', language: 'ts', text: '// TypeScript snippet\n'};
        break;
      case 'divider':
        block = {id, type: 'divider'};
        break;
      case 'stats':
        block = {
          id,
          type: 'stats',
          stats: [
            {value: '100%', label: 'Performance'},
            {value: '2ms', label: 'Compile'},
          ],
        };
        break;
      default:
        block = {id, type: 'paragraph', text: ''};
    }
    onChange([...blocks, block]);
  };

  const updateBlock = (id: string, patch: Partial<ContentBlock>) => {
    onChange(blocks.map((b) => (b.id === id ? {...b, ...patch} : b)));
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    onChange(copy);
  };

  const duplicateBlock = (index: number) => {
    const copy = [...blocks];
    const clone: ContentBlock = {
      ...JSON.parse(JSON.stringify(copy[index])),
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    copy.splice(index + 1, 0, clone);
    onChange(copy);
  };

  const removeBlock = (id: string) => {
    const next = blocks.filter((b) => b.id !== id);
    onChange(next.length > 0 ? next : [{id: `blk-${Date.now()}`, type: 'paragraph', text: ''}]);
  };

  const blockButtons: Array<{type: BlockType; label: string; icon: typeof Pilcrow}> = [
    {type: 'heading', label: t.blockHeading, icon: Heading2},
    {type: 'paragraph', label: t.blockParagraph, icon: Pilcrow},
    {type: 'image', label: t.blockImage, icon: ImageIcon},
    {type: 'callout', label: t.blockCallout, icon: StickyNote},
    {type: 'quote', label: t.blockQuote, icon: MessageSquareQuote},
    {type: 'code', label: t.blockCode, icon: Code},
    {type: 'stats', label: t.blockStats, icon: BarChart3},
    {type: 'divider', label: t.blockDivider, icon: Minus},
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-3" dir={dir}>
        {blocks.map((block, index) => (
          <div key={block.id} className="group border border-slate-200 rounded-lg bg-white p-3.5 space-y-2.5">
            {/* Block Controls Bar */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 text-[11px] text-slate-500">
              <span className="font-code uppercase">{block.type}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveBlock(index, -1)}
                  className="p-1 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                  title={t.moveUp}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === blocks.length - 1}
                  onClick={() => moveBlock(index, 1)}
                  className="p-1 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                  title={t.moveDown}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateBlock(index)}
                  className="p-1 hover:text-slate-900 cursor-pointer"
                  title={t.duplicate}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  className="p-1 hover:text-red-600 cursor-pointer"
                  title={t.delete}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Block Content Inputs */}
            {block.type === 'heading' && (
              <div className="flex items-center gap-2">
                <select
                  value={block.level ?? 2}
                  onChange={(e) => updateBlock(block.id, {level: Number(e.target.value) === 3 ? 3 : 2})}
                  className="px-2 py-1.5 text-xs font-code border border-slate-200 rounded bg-slate-50"
                >
                  <option value={2}>H2</option>
                  <option value={3}>H3</option>
                </select>
                <input
                  type="text"
                  value={block.text ?? ''}
                  onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                  placeholder={t.blockHeading}
                  className="flex-1 px-3 py-1.5 text-base font-bold rounded border border-slate-200 focus:outline-none focus:border-slate-900"
                />
              </div>
            )}

            {block.type === 'paragraph' && (
              <textarea
                rows={3}
                value={block.text ?? ''}
                onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                placeholder={t.blockParagraph}
                className="w-full px-3 py-2 text-sm leading-relaxed rounded border border-slate-200 focus:outline-none focus:border-slate-900"
              />
            )}

            {block.type === 'image' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={block.url ?? ''}
                    onChange={(e) => updateBlock(block.id, {url: e.target.value})}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200"
                  >
                    <option value="">{t.chooseFromMedia}</option>
                    {mediaList.map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.filename}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={block.caption ?? ''}
                    onChange={(e) => updateBlock(block.id, {caption: e.target.value})}
                    placeholder="Caption / Alt"
                    className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200"
                  />
                </div>
                {block.url && (
                  <img
                    src={block.url}
                    alt={block.caption ?? 'Block preview'}
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded border border-slate-200"
                  />
                )}
              </div>
            )}

            {block.type === 'callout' && (
              <div className="space-y-2 bg-slate-50 p-3 rounded border border-slate-200">
                <input
                  type="text"
                  value={block.title ?? ''}
                  onChange={(e) => updateBlock(block.id, {title: e.target.value})}
                  placeholder={t.blockCallout}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 bg-white"
                />
                <textarea
                  rows={2}
                  value={block.text ?? ''}
                  onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 bg-white"
                />
              </div>
            )}

            {block.type === 'quote' && (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={block.text ?? ''}
                  onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                  placeholder={t.blockQuote}
                  className="w-full px-3 py-2 text-sm rounded border border-slate-200"
                />
                <input
                  type="text"
                  value={block.author ?? ''}
                  onChange={(e) => updateBlock(block.id, {author: e.target.value})}
                  placeholder={t.yourName}
                  className="w-full px-3 py-1.5 text-xs rounded border border-slate-200"
                />
              </div>
            )}

            {block.type === 'code' && (
              <div className="space-y-2" dir="ltr">
                <input
                  type="text"
                  value={block.language ?? 'ts'}
                  onChange={(e) => updateBlock(block.id, {language: e.target.value})}
                  className="px-2.5 py-1 text-xs font-code rounded border border-slate-200 w-28"
                />
                <textarea
                  rows={4}
                  value={block.text ?? ''}
                  onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                  className="w-full px-3 py-2 text-xs font-code bg-slate-950 text-slate-100 rounded border border-slate-800"
                />
              </div>
            )}

            {block.type === 'stats' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(block.stats ?? []).map((st, sIdx) => (
                  <div key={sIdx} className="flex gap-2 p-2 bg-slate-50 rounded border border-slate-200">
                    <input
                      type="text"
                      value={st.value}
                      onChange={(e) => {
                        const next = [...(block.stats ?? [])];
                        next[sIdx] = {...st, value: e.target.value};
                        updateBlock(block.id, {stats: next});
                      }}
                      placeholder="100%"
                      className="w-20 px-2 py-1 text-xs font-bold rounded border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={st.label}
                      onChange={(e) => {
                        const next = [...(block.stats ?? [])];
                        next[sIdx] = {...st, label: e.target.value};
                        updateBlock(block.id, {stats: next});
                      }}
                      placeholder="Label"
                      className="flex-1 px-2 py-1 text-xs rounded border border-slate-200 bg-white"
                    />
                  </div>
                ))}
              </div>
            )}

            {block.type === 'divider' && <hr className="border-slate-200 my-2" />}
          </div>
        ))}
      </div>

      {/* Add Block Palette */}
      <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/70">
        <div className="text-[11px] font-medium text-slate-500 mb-2">{t.addBlock}</div>
        <div className="flex flex-wrap gap-1.5">
          {blockButtons.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.type}
                type="button"
                onClick={() => addBlock(btn.type)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-900 rounded-md cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
