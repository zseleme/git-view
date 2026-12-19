import { useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  FolderGit2,
  GitBranch,
  History,
  Tag,
} from 'lucide-react';
import type { GitRef, RepoSummary } from '../types/git';

export type SidebarView = 'history' | 'reflog';

interface SidebarProps {
  width: number;
  repo: RepoSummary | null;
  activeView: SidebarView;
  selectedRef: string | null;
  onSelectView: (view: SidebarView) => void;
  onSelectRef: (refOid: string | null, refName: string | null) => void;
  onSelectStash: (oid: string) => void;
  statusText: string;
}

export function Sidebar({
  width,
  repo,
  activeView,
  selectedRef,
  onSelectView,
  onSelectRef,
  onSelectStash,
  statusText,
}: SidebarProps) {
  const [myHistoryOpen, setMyHistoryOpen] = useState(true);
  const [allBranchesOpen, setAllBranchesOpen] = useState(false);
  const [stashesOpen, setStashesOpen] = useState(false);
  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>({});

  const toggleBranchExpand = (name: string) => {
    setExpandedBranches((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const renderAheadBehind = (b: GitRef) => {
    const parts: string[] = [];
    if (b.ahead && b.ahead > 0) parts.push(`+${b.ahead}`);
    if (b.behind && b.behind > 0) parts.push(`-${b.behind}`);
    if (parts.length === 0) return null;
    return (
      <span className="ml-auto text-[11px] font-mono text-[#9d9da0] shrink-0">
        {parts.join(' ')}
      </span>
    );
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#1e1e1f] flex flex-col select-none text-[12px]"
    >
      {/* Top mode switcher like Fork: Local Files / History */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-[#2d2d30] bg-[#252526]">
        <button
          type="button"
          onClick={() => {
            onSelectView('history');
            onSelectRef(null, null);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'history'
              ? 'bg-[#37373d] text-white'
              : 'text-[#9d9da0] hover:text-white hover:bg-[#2a2d2e]'
          }`}
        >
          <History className="w-3.5 h-3.5 text-[#4ea1ff]" />
          History
        </button>
        <button
          type="button"
          onClick={() => onSelectView('reflog')}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'reflog'
              ? 'bg-[#37373d] text-white'
              : 'text-[#9d9da0] hover:text-white hover:bg-[#2a2d2e]'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-[#e69f45]" />
          Reflog
        </button>
      </div>

      {/* Scrollable tree */}
      <div className="flex-1 overflow-y-auto py-1">
        {!repo ? (
          <div className="p-3 text-[#7a7a7e] text-[11px] leading-relaxed">
            Nenhum repositório aberto. Clique em <strong>+</strong> ou em{' '}
            <strong>Abrir Repositório</strong>.
          </div>
        ) : (
          <>
            {/* My History */}
            <div>
              <button
                type="button"
                onClick={() => setMyHistoryOpen(!myHistoryOpen)}
                className="w-full flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#b8b8bc] hover:bg-[#2a2d2e] cursor-pointer"
              >
                {myHistoryOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#858585]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#858585]" />
                )}
                <span>My History</span>
              </button>

              {myHistoryOpen && (
                <div className="mt-0.5">
                  {repo.branches.map((b) => {
                    const isCurrent = repo.currentBranch === b.name;
                    const isSelected = selectedRef === b.fullName;
                    const hasOrigin = repo.remotes.some((r) => r.name === `origin/${b.name}`);
                    const isExpanded = expandedBranches[b.name] ?? isCurrent;

                    return (
                      <div key={b.fullName}>
                        <div
                          className={`group flex items-center gap-1 pl-3 pr-2 py-1 cursor-pointer ${
                            isSelected
                              ? 'bg-[#094771] text-white'
                              : 'hover:bg-[#2a2d2e] text-[#cccccc]'
                          }`}
                          onClick={() => {
                            onSelectView('history');
                            onSelectRef(b.oid, b.fullName);
                          }}
                        >
                          {hasOrigin ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleBranchExpand(b.name);
                              }}
                              className="p-0.5 hover:bg-[#3c3c3e] rounded"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3 h-3 text-[#858585]" />
                              ) : (
                                <ChevronRight className="w-3 h-3 text-[#858585]" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4" />
                          )}
                          <GitBranch
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isCurrent ? 'text-[#4ea1ff]' : 'text-[#858585]'
                            }`}
                          />
                          <span
                            className={`truncate ${
                              isCurrent ? 'font-semibold text-white' : ''
                            }`}
                          >
                            {b.name}
                          </span>
                          {renderAheadBehind(b)}
                        </div>

                        {hasOrigin && isExpanded && (
                          <div
                            onClick={() => {
                              const remoteRef = repo.remotes.find(
                                (r) => r.name === `origin/${b.name}`,
                              );
                              if (remoteRef) {
                                onSelectView('history');
                                onSelectRef(remoteRef.oid, remoteRef.fullName);
                              }
                            }}
                            className={`flex items-center gap-1.5 pl-9 pr-2 py-0.5 cursor-pointer text-[11px] ${
                              selectedRef === `refs/remotes/origin/${b.name}`
                                ? 'bg-[#094771] text-white'
                                : 'text-[#9d9da0] hover:bg-[#2a2d2e]'
                            }`}
                          >
                            <Cloud className="w-3 h-3 text-[#858585] shrink-0" />
                            <span className="truncate">origin</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* All Branches + Tags */}
            <div className="mt-2 border-t border-[#2d2d30] pt-1">
              <button
                type="button"
                onClick={() => setAllBranchesOpen(!allBranchesOpen)}
                className="w-full flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#b8b8bc] hover:bg-[#2a2d2e] cursor-pointer"
              >
                {allBranchesOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#858585]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#858585]" />
                )}
                <span>All Branches + Tags</span>
                <span className="ml-auto text-[10px] text-[#7a7a7e]">
                  {repo.branches.length + repo.remotes.length + repo.tags.length}
                </span>
              </button>

              {allBranchesOpen && (
                <div className="pl-3 space-y-0.5">
                  <div className="px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#7a7a7e]">
                    Remotes
                  </div>
                  {repo.remotes.map((r) => (
                    <div
                      key={r.fullName}
                      onClick={() => {
                        onSelectView('history');
                        onSelectRef(r.oid, r.fullName);
                      }}
                      className={`flex items-center gap-1.5 px-2 py-0.5 rounded cursor-pointer truncate ${
                        selectedRef === r.fullName
                          ? 'bg-[#094771] text-white'
                          : 'text-[#b8b8bc] hover:bg-[#2a2d2e]'
                      }`}
                    >
                      <Cloud className="w-3 h-3 text-[#858585] shrink-0" />
                      <span className="truncate">{r.name}</span>
                    </div>
                  ))}

                  {repo.tags.length > 0 && (
                    <>
                      <div className="px-2 pt-1 py-0.5 text-[10px] uppercase tracking-wider text-[#7a7a7e]">
                        Tags
                      </div>
                      {repo.tags.map((t) => (
                        <div
                          key={t.fullName}
                          onClick={() => {
                            onSelectView('history');
                            onSelectRef(t.oid, t.fullName);
                          }}
                          className={`flex items-center gap-1.5 px-2 py-0.5 rounded cursor-pointer truncate ${
                            selectedRef === t.fullName
                              ? 'bg-[#094771] text-white'
                              : 'text-[#b8b8bc] hover:bg-[#2a2d2e]'
                          }`}
                        >
                          <Tag className="w-3 h-3 text-[#e69f45] shrink-0" />
                          <span className="truncate">{t.name}</span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Stashes */}
            <div className="mt-1 border-t border-[#2d2d30] pt-1">
              <button
                type="button"
                onClick={() => setStashesOpen(!stashesOpen)}
                className="w-full flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#b8b8bc] hover:bg-[#2a2d2e] cursor-pointer"
              >
                {stashesOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#858585]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#858585]" />
                )}
                <span>Stashes</span>
                {repo.stashes.length > 0 && (
                  <span className="ml-auto text-[10px] text-[#7a7a7e]">
                    {repo.stashes.length}
                  </span>
                )}
              </button>

              {stashesOpen && (
                <div className="pl-4 pr-2 space-y-0.5">
                  {repo.stashes.length === 0 ? (
                    <div className="py-1 text-[11px] text-[#6d6d70]">Nenhum stash</div>
                  ) : (
                    repo.stashes.map((s) => (
                      <div
                        key={`${s.oid}-${s.index}`}
                        onClick={() => onSelectStash(s.oid)}
                        className="flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-[#2a2d2e] cursor-pointer text-[#cccccc] truncate"
                        title={s.message}
                      >
                        <Archive className="w-3 h-3 text-[#c586c0] shrink-0" />
                        <span className="truncate">{s.message}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Reflog shortcut */}
            <div className="mt-1 border-t border-[#2d2d30] pt-1">
              <button
                type="button"
                onClick={() => onSelectView('reflog')}
                className={`w-full flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  activeView === 'reflog'
                    ? 'bg-[#094771] text-white'
                    : 'text-[#b8b8bc] hover:bg-[#2a2d2e]'
                }`}
              >
                <FolderGit2 className="w-3.5 h-3.5 text-[#858585]" />
                <span>Reflog</span>
                <span className="ml-auto text-[10px] text-[#7a7a7e]">
                  {repo.reflog.length}
                </span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Bottom Ready status */}
      <div className="px-2.5 py-1 border-t border-[#2d2d30] bg-[#1b1b1c] flex items-center gap-1.5 text-[11px] text-[#9d9da0]">
        <span className="w-2 h-2 rounded-full bg-[#4ec9b0] inline-block shrink-0" />
        <span className="truncate">{statusText}</span>
      </div>
    </aside>
  );
}
