import { useMemo, useState } from 'react';
import { Filter, GitCommitHorizontal, Search, X } from 'lucide-react';
import type { GitCommit, GitRef, ReflogEntry } from '../types/git';
import type { CommitGraphRow } from '../utils/commitGraph';
import { formatGitDate, getAvatarColor, getInitials } from '../utils/formatters';
import type { SidebarView } from './Sidebar';

interface CommitGraphListProps {
  rows: CommitGraphRow[];
  selectedOid: string | null;
  currentBranch: string | null;
  selectedRefName: string | null;
  activeView: SidebarView;
  reflog: ReflogEntry[];
  hasMoreCommits: boolean;
  loadingMore: boolean;
  onSelectCommit: (commit: GitCommit) => void;
  onSelectReflogOid: (oid: string) => void;
  onClearRefFilter: () => void;
  onLoadMore: () => void;
}

const ROW_HEIGHT = 24;
const LANE_WIDTH = 14;

function RefBadge({ r, isCurrentBranch }: { r: GitRef; isCurrentBranch: boolean }) {
  if (r.type === 'branch') {
    const isMain = r.name === 'main' || r.name === 'master';
    const bg = isMain
      ? 'bg-[#b37426] text-white border-[#d6913a]'
      : 'bg-[#2a62b8] text-white border-[#4ea1ff]';
    return (
      <span
        className={`inline-flex items-center gap-1 px-1.5 py-0 text-[10px] font-medium rounded-sm border leading-[16px] shrink-0 ${bg}`}
      >
        {isCurrentBranch && <span className="text-[9px]">▶</span>}
        {r.name}
      </span>
    );
  }
  if (r.type === 'remote') {
    return (
      <span className="inline-flex items-center px-1.5 py-0 text-[10px] font-medium rounded-sm border border-[#3a4f7a] bg-[#22324f] text-[#9ec5ff] leading-[16px] shrink-0">
        {r.name}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0 text-[10px] font-medium rounded-sm border border-[#6b5c2e] bg-[#3d351b] text-[#f2d06b] leading-[16px] shrink-0">
      🏷 {r.name}
    </span>
  );
}

export function CommitGraphList({
  rows,
  selectedOid,
  currentBranch,
  selectedRefName,
  activeView,
  reflog,
  hasMoreCommits,
  loadingMore,
  onSelectCommit,
  onSelectReflogOid,
  onClearRefFilter,
  onLoadMore,
}: CommitGraphListProps) {
  const [search, setSearch] = useState('');

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.commit.subject.toLowerCase().includes(q) ||
        r.commit.author.name.toLowerCase().includes(q) ||
        r.commit.oid.toLowerCase().startsWith(q),
    );
  }, [rows, search]);

  const maxLanes = useMemo(() => {
    let max = 2;
    for (const r of filteredRows) {
      if (r.maxLaneCount > max) max = r.maxLaneCount;
    }
    return Math.min(max, 12);
  }, [filteredRows]);

  const graphWidth = Math.max(44, maxLanes * LANE_WIDTH + 14);

  if (activeView === 'reflog') {
    return (
      <div className="flex-1 flex flex-col bg-[#1b1b1c] min-w-0 overflow-hidden">
        <div className="h-8 px-3 border-b border-[#2d2d30] bg-[#252526] flex items-center justify-between text-[12px]">
          <span className="font-medium text-[#e0e0e0]">Reflog (HEAD)</span>
          <span className="text-[11px] text-[#858585]">{reflog.length} entradas</span>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[#252526]">
          {reflog.length === 0 ? (
            <div className="p-4 text-[12px] text-[#7a7a7e]">
              Nenhuma entrada encontrada em .git/logs/HEAD.
            </div>
          ) : (
            reflog.map((entry) => (
              <div
                key={`${entry.index}-${entry.newOid}`}
                onClick={() => onSelectReflogOid(entry.newOid)}
                className={`flex items-center gap-3 px-3 py-1.5 text-[12px] cursor-pointer ${
                  selectedOid === entry.newOid
                    ? 'bg-[#264f78] text-white'
                    : 'hover:bg-[#2a2d2e] text-[#cccccc]'
                }`}
              >
                <span className="font-mono text-[11px] text-[#4ea1ff] w-16 shrink-0">
                  {entry.newOid.slice(0, 7)}
                </span>
                <span className="truncate flex-1">{entry.message}</span>
                <span className="text-[11px] text-[#858585] shrink-0">
                  {entry.committerName}
                </span>
                <span className="font-mono text-[11px] text-[#858585] shrink-0">
                  {formatGitDate(entry.timestamp)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1b1b1c] min-w-0 overflow-hidden">
      {/* Header bar */}
      <div className="h-8 px-2.5 border-b border-[#2d2d30] bg-[#252526] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] font-medium text-[#cccccc] truncate">
            {selectedRefName ? selectedRefName.replace(/^refs\/(heads|remotes|tags)\//, '') : 'All my branches'}
          </span>
          {selectedRefName && (
            <button
              type="button"
              onClick={onClearRefFilter}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded bg-[#37373d] hover:bg-[#45454c] text-[#cccccc] cursor-pointer"
              title="Mostrar todas as branches"
            >
              <X className="w-3 h-3" />
              Limpar filtro
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 bg-[#1b1b1c] border border-[#3c3c3e] rounded px-2 py-0.5 w-52">
          <Search className="w-3 h-3 text-[#858585] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar commits..."
            className="bg-transparent text-[11px] text-[#e0e0e0] placeholder-[#6d6d70] focus:outline-none w-full"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-[#858585] hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <Filter className="w-3 h-3 text-[#858585] shrink-0" />
        </div>
      </div>

      {/* Commit rows */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-[#7a7a7e] flex flex-col items-center gap-2">
            <GitCommitHorizontal className="w-6 h-6 text-[#555558]" />
            <span>Nenhum commit encontrado.</span>
          </div>
        ) : (
          <div>
            {filteredRows.map((row) => {
              const { commit, lane, color, segments } = row;
              const isSelected = selectedOid === commit.oid;
              const initials = getInitials(commit.author.name);
              const avatarBg = getAvatarColor(commit.author.name);
              const cy = ROW_HEIGHT / 2;

              return (
                <div
                  key={commit.oid}
                  onClick={() => onSelectCommit(commit)}
                  style={{ height: ROW_HEIGHT }}
                  className={`flex items-center pr-2.5 cursor-pointer text-[12px] select-none transition-colors ${
                    isSelected
                      ? 'bg-[#2b2d5c] text-white'
                      : 'hover:bg-[#252528] text-[#cccccc]'
                  }`}
                >
                  {/* SVG Graph column */}
                  {!search && (
                    <svg
                      width={graphWidth}
                      height={ROW_HEIGHT}
                      className="shrink-0 block"
                    >
                      {/* Top incoming vertical lines */}
                      {row.incomingLanes.map((oid, idx) => {
                        if (!oid || idx >= maxLanes) return null;
                        const x = idx * LANE_WIDTH + 10;
                        return (
                          <line
                            key={`in-${idx}`}
                            x1={x}
                            y1={0}
                            x2={x}
                            y2={cy}
                            stroke={
                              idx === lane
                                ? color
                                : row.segments.find((s) => s.fromLane === idx)?.color ?? '#4ea1ff'
                            }
                            strokeWidth={1.6}
                          />
                        );
                      })}

                      {/* Bottom outgoing segments */}
                      {segments.map((seg, sIdx) => {
                        if (seg.fromLane >= maxLanes || seg.toLane >= maxLanes) return null;
                        const x1 = seg.fromLane * LANE_WIDTH + 10;
                        const x2 = seg.toLane * LANE_WIDTH + 10;
                        if (x1 === x2) {
                          return (
                            <line
                              key={`seg-${sIdx}`}
                              x1={x1}
                              y1={cy}
                              x2={x2}
                              y2={ROW_HEIGHT}
                              stroke={seg.color}
                              strokeWidth={1.6}
                            />
                          );
                        }
                        const d = `M ${x1} ${cy} C ${x1} ${ROW_HEIGHT - 2}, ${x2} ${cy + 2}, ${x2} ${ROW_HEIGHT}`;
                        return (
                          <path
                            key={`seg-${sIdx}`}
                            d={d}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={1.6}
                          />
                        );
                      })}

                      {/* Commit node circle */}
                      <circle
                        cx={lane * LANE_WIDTH + 10}
                        cy={cy}
                        r={commit.parents.length > 1 ? 3.5 : 4}
                        fill={commit.parents.length > 1 ? '#1b1b1c' : color}
                        stroke={color}
                        strokeWidth={1.8}
                      />
                    </svg>
                  )}

                  {/* Ref badges + commit subject */}
                  <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
                    {commit.refs.map((r) => (
                      <RefBadge
                        key={r.fullName}
                        r={r}
                        isCurrentBranch={r.type === 'branch' && r.name === currentBranch}
                      />
                    ))}
                    <span className="truncate font-normal">{commit.subject || '(sem mensagem)'}</span>
                  </div>

                  {/* Author initials + timestamp */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      style={{ backgroundColor: avatarBg }}
                      className="w-4 h-4 rounded-sm text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                      title={`${commit.author.name} <${commit.author.email}>`}
                    >
                      {initials}
                    </span>
                    <span className="font-mono text-[11px] text-[#8e8e93] w-[108px] text-right">
                      {formatGitDate(commit.author.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })}

            {hasMoreCommits && !search && (
              <div className="p-2 flex justify-center border-t border-[#2d2d30]">
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={loadingMore}
                  className="px-3 py-1 text-[11px] rounded bg-[#2d2d30] hover:bg-[#3c3c3e] text-[#cccccc] disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore ? 'Carregando...' : 'Carregar mais commits'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
