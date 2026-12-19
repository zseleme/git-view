import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ChangedFile } from '../types/git';
import { computeSideBySideDiff, type DiffRow, type WordSpan } from '../utils/diffEngine';
import { detectLanguage, highlightLineHtml, splitFilePath } from '../utils/formatters';

interface DiffViewerProps {
  file: ChangedFile | null;
  oldText: string;
  newText: string;
  loading: boolean;
}

type DiffMode = 'side-by-side' | 'unified';

function CodeCell({
  text,
  spans,
  lang,
  variant,
  wordWrap,
}: {
  text?: string;
  spans?: WordSpan[];
  lang: string | null;
  variant: 'context' | 'add' | 'remove';
  wordWrap: boolean;
}) {
  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';

  if (text === undefined) {
    return <div className="flex-1 bg-[#1e1e1f]" />;
  }

  if (spans && spans.length > 0) {
    const highlightBg = variant === 'add' ? 'bg-[#2ea04355]' : 'bg-[#f8514955]';
    return (
      <div className={`flex-1 px-2 font-mono text-[12px] leading-[19px] ${wrapClass}`}>
        {spans.map((s, idx) =>
          s.changed ? (
            <span key={idx} className={`${highlightBg} rounded-[2px]`}>
              {s.text}
            </span>
          ) : (
            <span key={idx}>{s.text}</span>
          ),
        )}
      </div>
    );
  }

  if (variant === 'context') {
    const html = highlightLineHtml(text, lang);
    if (html !== null) {
      return (
        <div
          className={`flex-1 px-2 font-mono text-[12px] leading-[19px] hljs ${wrapClass}`}
          dangerouslySetInnerHTML={{ __html: html || '&nbsp;' }}
        />
      );
    }
  }

  return (
    <div className={`flex-1 px-2 font-mono text-[12px] leading-[19px] ${wrapClass}`}>
      {text || '\u00A0'}
    </div>
  );
}

export function DiffViewer({ file, oldText, newText, loading }: DiffViewerProps) {
  const [mode, setMode] = useState<DiffMode>('side-by-side');
  const [compact, setCompact] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [expandedChunks, setExpandedChunks] = useState<Record<string, boolean>>({});

  const computed = useMemo(() => {
    if (!file) return null;
    // Reset expanded chunks implicitly by keying on file+texts via useMemo
    return computeSideBySideDiff(oldText, newText, {
      ignoreWhitespace: ignoreWs,
      contextLines: compact ? 3 : 999999,
    });
  }, [file, oldText, newText, ignoreWs, compact]);

  const lang = useMemo(() => (file ? detectLanguage(file.path) : null), [file]);

  const toggleExpand = (id: string) => {
    setExpandedChunks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!file) {
    return (
      <div className="flex-1 bg-[#1b1b1c] flex items-center justify-center text-[12px] text-[#7a7a7e]">
        Selecione um arquivo alterado para visualizar o diff
      </div>
    );
  }

  const { fileName } = splitFilePath(file.path);

  const renderSideBySideRow = (row: DiffRow, key: string) => {
    const leftBg =
      row.type === 'remove' || row.type === 'modify'
        ? 'bg-[#4b1f24]/60'
        : row.type === 'add'
          ? 'bg-[#1e1e1f]'
          : '';
    const rightBg =
      row.type === 'add' || row.type === 'modify'
        ? 'bg-[#1e3d28]/70'
        : row.type === 'remove'
          ? 'bg-[#1e1e1f]'
          : '';

    return (
      <div key={key} className="flex border-b border-[#252526]/40 hover:bg-white/[0.02]">
        {/* Left side */}
        <div className={`w-1/2 flex border-r border-[#2d2d30] min-w-0 ${leftBg}`}>
          <span className="w-11 shrink-0 text-right pr-2 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70] bg-[#1e1e1f]/70 border-r border-[#2d2d30]/60">
            {row.leftLine ?? ''}
          </span>
          <CodeCell
            text={row.leftText}
            spans={row.leftSpans}
            lang={lang}
            variant={row.type === 'remove' || row.type === 'modify' ? 'remove' : 'context'}
            wordWrap={wordWrap}
          />
        </div>

        {/* Right side */}
        <div className={`w-1/2 flex min-w-0 ${rightBg}`}>
          <span className="w-11 shrink-0 text-right pr-2 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70] bg-[#1e1e1f]/70 border-r border-[#2d2d30]/60">
            {row.rightLine ?? ''}
          </span>
          <CodeCell
            text={row.rightText}
            spans={row.rightSpans}
            lang={lang}
            variant={row.type === 'add' || row.type === 'modify' ? 'add' : 'context'}
            wordWrap={wordWrap}
          />
        </div>
      </div>
    );
  };

  const renderUnifiedRow = (row: DiffRow, key: string) => {
    if (row.type === 'modify') {
      return (
        <div key={key}>
          <div className="flex bg-[#4b1f24]/60 border-b border-[#252526]/40">
            <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70]">
              {row.leftLine ?? ''}
            </span>
            <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70] border-r border-[#2d2d30]">
              {' '}
            </span>
            <span className="w-4 shrink-0 text-center font-mono text-[12px] leading-[19px] text-[#f14c4c]">
              -
            </span>
            <CodeCell
              text={row.leftText}
              spans={row.leftSpans}
              lang={lang}
              variant="remove"
              wordWrap={wordWrap}
            />
          </div>
          <div className="flex bg-[#1e3d28]/70 border-b border-[#252526]/40">
            <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70]">
              {' '}
            </span>
            <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70] border-r border-[#2d2d30]">
              {row.rightLine ?? ''}
            </span>
            <span className="w-4 shrink-0 text-center font-mono text-[12px] leading-[19px] text-[#4ec9b0]">
              +
            </span>
            <CodeCell
              text={row.rightText}
              spans={row.rightSpans}
              lang={lang}
              variant="add"
              wordWrap={wordWrap}
            />
          </div>
        </div>
      );
    }

    const bg =
      row.type === 'add'
        ? 'bg-[#1e3d28]/70'
        : row.type === 'remove'
          ? 'bg-[#4b1f24]/60'
          : '';
    const sign = row.type === 'add' ? '+' : row.type === 'remove' ? '-' : ' ';
    const signColor =
      row.type === 'add'
        ? 'text-[#4ec9b0]'
        : row.type === 'remove'
          ? 'text-[#f14c4c]'
          : 'text-[#6d6d70]';

    return (
      <div key={key} className={`flex border-b border-[#252526]/40 ${bg}`}>
        <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70]">
          {row.leftLine ?? ''}
        </span>
        <span className="w-10 shrink-0 text-right pr-1.5 select-none font-mono text-[11px] leading-[19px] text-[#6d6d70] border-r border-[#2d2d30]">
          {row.rightLine ?? ''}
        </span>
        <span className={`w-4 shrink-0 text-center font-mono text-[12px] leading-[19px] ${signColor}`}>
          {sign}
        </span>
        <CodeCell
          text={row.type === 'remove' ? row.leftText : row.rightText}
          lang={lang}
          variant={row.type === 'add' ? 'add' : row.type === 'remove' ? 'remove' : 'context'}
          wordWrap={wordWrap}
        />
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-[#1b1b1c] overflow-hidden min-h-0">
      {/* Diff toolbar */}
      <div className="h-7 px-3 border-b border-[#2d2d30] bg-[#252526] flex items-center justify-between text-[11px] shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-[#e0e0e0] truncate" title={file.path}>
            {fileName}
          </span>
          <span className="text-[#7a7a7e] truncate hidden sm:inline">{file.path}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {computed && (
            <span className="font-mono text-[11px] mr-2">
              <span className="text-[#4ec9b0]">+{computed.addedCount}</span>{' '}
              <span className="text-[#f14c4c]">-{computed.removedCount}</span>
            </span>
          )}

          <div className="flex items-center rounded border border-[#3c3c3e] overflow-hidden">
            <button
              type="button"
              onClick={() => setMode('unified')}
              className={`px-2 py-0.5 cursor-pointer ${
                mode === 'unified'
                  ? 'bg-[#37373d] text-white'
                  : 'text-[#9d9da0] hover:text-white'
              }`}
            >
              Unified
            </button>
            <button
              type="button"
              onClick={() => setMode('side-by-side')}
              className={`px-2 py-0.5 cursor-pointer border-l border-[#3c3c3e] ${
                mode === 'side-by-side'
                  ? 'bg-[#37373d] text-white'
                  : 'text-[#9d9da0] hover:text-white'
              }`}
            >
              Side by Side
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCompact(!compact)}
            className={`px-2 py-0.5 rounded border cursor-pointer ${
              compact
                ? 'bg-[#37373d] border-[#525256] text-white'
                : 'border-transparent text-[#9d9da0] hover:text-white'
            }`}
          >
            Compact
          </button>

          <button
            type="button"
            onClick={() => setWordWrap(!wordWrap)}
            className={`px-2 py-0.5 rounded border cursor-pointer ${
              wordWrap
                ? 'bg-[#37373d] border-[#525256] text-white'
                : 'border-transparent text-[#9d9da0] hover:text-white'
            }`}
          >
            Word-Wrap
          </button>

          <button
            type="button"
            onClick={() => setIgnoreWs(!ignoreWs)}
            className={`px-2 py-0.5 rounded border cursor-pointer ${
              ignoreWs
                ? 'bg-[#37373d] border-[#525256] text-white'
                : 'border-transparent text-[#9d9da0] hover:text-white'
            }`}
          >
            Ignore WS
          </button>
        </div>
      </div>

      {/* Diff body */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="p-4 text-[12px] text-[#858585]">Carregando diff...</div>
        ) : !computed || computed.chunks.length === 0 ? (
          <div className="p-4 text-[12px] text-[#7a7a7e]">Sem diferenças de texto neste arquivo.</div>
        ) : (
          <div className="min-w-full">
            {computed.chunks.map((chunk, cIdx) => {
              if (chunk.kind === 'collapsed' && !expandedChunks[chunk.id]) {
                return (
                  <button
                    key={chunk.id}
                    type="button"
                    onClick={() => toggleExpand(chunk.id)}
                    className="w-full py-0.5 bg-[#252526] hover:bg-[#2d2d30] border-y border-[#2d2d30] text-[11px] text-[#858585] hover:text-[#cccccc] flex items-center justify-center gap-2 cursor-pointer select-none"
                  >
                    <ChevronUp className="w-3 h-3" />
                    <span>{chunk.rows.length} lines hidden</span>
                    <span className="text-[#4ea1ff]">show</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>
                );
              }

              return chunk.rows.map((row, rIdx) =>
                mode === 'side-by-side'
                  ? renderSideBySideRow(row, `${cIdx}-${rIdx}`)
                  : renderUnifiedRow(row, `${cIdx}-${rIdx}`),
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
