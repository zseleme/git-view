import { useMemo, useState } from 'react';
import {
  Cloud,
  FolderGit2,
  History,
  Menu,
  Search,
  Tag,
  User,
  X,
} from 'lucide-react';
import type { GitRef, RepoSummary } from '../types/git';
import { formatGitDate } from '../utils/formatters';

export type SidebarView = 'history' | 'reflog';
type AccordionSection = 'my-history' | 'all-branches' | 'stashes' | 'reflog';

interface SidebarProps {
  width: number;
  repo: RepoSummary | null;
  activeView: SidebarView;
  selectedRef: string | null;
  onSelectView: (view: SidebarView) => void;
  onSelectRef: (refOid: string | null, refName: string | null) => void;
  onSelectStash: (oid: string) => void;
  onCheckoutBranch?: (branchName: string) => void;
  statusText: string;
}

const BRANCH_SWATCHES = [
  '#8faef7', // periwinkle / blue
  '#7cc49b', // sage green
  '#d7b56d', // warm gold
  '#c586c0', // purple
  '#e08972', // coral
  '#6bc4c4', // teal
  '#b5c97a', // olive
];

function getBranchSwatch(name: string): string {
  if (name === 'develop') return '#6da3f7';
  if (name === 'main' || name === 'master') return '#d49a6a';
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return BRANCH_SWATCHES[Math.abs(h) % BRANCH_SWATCHES.length];
}

interface BranchTreeGroup {
  prefix: string | null;
  items: { ref: GitRef; label: string }[];
}

function groupBranchesByPrefix(refs: GitRef[]): BranchTreeGroup[] {
  const rootItems: { ref: GitRef; label: string }[] = [];
  const folderMap = new Map<string, { ref: GitRef; label: string }[]>();

  for (const r of refs) {
    const slashIdx = r.name.indexOf('/');
    if (slashIdx === -1) {
      rootItems.push({ ref: r, label: r.name });
    } else {
      const prefix = r.name.slice(0, slashIdx + 1);
      const label = r.name.slice(slashIdx + 1);
      const list = folderMap.get(prefix) ?? [];
      list.push({ ref: r, label });
      folderMap.set(prefix, list);
    }
  }

  const groups: BranchTreeGroup[] = [];
  if (rootItems.length > 0) {
    groups.push({ prefix: null, items: rootItems });
  }
  const sortedPrefixes = Array.from(folderMap.keys()).sort((a, b) => a.localeCompare(b));
  for (const prefix of sortedPrefixes) {
    groups.push({
      prefix,
      items: folderMap.get(prefix)!.sort((a, b) => a.label.localeCompare(b.label)),
    });
  }
  return groups;
}

function formatReflogTime(unixSeconds: number): string {
  if (!unixSeconds) return '';
  const d = new Date(unixSeconds * 1000);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isSameDay) return time;

  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yest.getFullYear() &&
    d.getMonth() === yest.getMonth() &&
    d.getDate() === yest.getDate()
  ) {
    return `Yesterday ${time}`;
  }

  return `${formatGitDate(unixSeconds)}`;
}

export function Sidebar({
  width,
  repo,
  selectedRef,
  onSelectView,
  onSelectRef,
  onSelectStash,
  onCheckoutBranch,
  statusText,
}: SidebarProps) {
  const [openSection, setOpenSection] = useState<AccordionSection>('my-history');
  const [branchSearch, setBranchSearch] = useState('');
  const [expandedOriginFor, setExpandedOriginFor] = useState<Record<string, boolean>>({});
  const [selectedStashOid, setSelectedStashOid] = useState<string | null>(null);
  const [selectedReflogIdx, setSelectedReflogIdx] = useState<number | null>(null);

  const localGroups = useMemo(() => {
    if (!repo) return [];
    return groupBranchesByPrefix(repo.branches);
  }, [repo]);

  const filteredLocalGroups = useMemo(() => {
    if (!repo) return [];
    const q = branchSearch.trim().toLowerCase();
    const list = q
      ? repo.branches.filter((b) => b.name.toLowerCase().includes(q))
      : repo.branches;
    return groupBranchesByPrefix(list);
  }, [repo, branchSearch]);

  const remotesByHost = useMemo(() => {
    if (!repo) return [];
    const q = branchSearch.trim().toLowerCase();
    const map = new Map<string, GitRef[]>();
    for (const r of repo.remotes) {
      const host = r.remote || 'origin';
      const shortName = r.name.startsWith(`${host}/`) ? r.name.slice(host.length + 1) : r.name;
      if (q && !r.name.toLowerCase().includes(q)) continue;
      const list = map.get(host) ?? [];
      list.push({ ...r, name: shortName });
      map.set(host, list);
    }
    return Array.from(map.entries()).map(([host, refs]) => ({
      host,
      groups: groupBranchesByPrefix(refs),
    }));
  }, [repo, branchSearch]);

  const filteredTags = useMemo(() => {
    if (!repo) return [];
    const q = branchSearch.trim().toLowerCase();
    if (!q) return repo.tags;
    return repo.tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [repo, branchSearch]);

  const renderBranchItem = (
    item: { ref: GitRef; label: string },
    indented: boolean,
    showTrackingInfo: boolean,
  ) => {
    const b = item.ref;
    const isCurrent = repo?.currentBranch === b.name;
    const isSelected = selectedRef === b.fullName;
    const swatch = getBranchSwatch(b.name);
    const matchingRemote = repo?.remotes.find((r) => r.name === `origin/${b.name}`);
    const isAheadOrBehind = (b.ahead ?? 0) > 0 || (b.behind ?? 0) > 0;
    const isExpanded = expandedOriginFor[b.name] ?? isAheadOrBehind;

    return (
      <div key={b.fullName}>
        <div
          onClick={() => {
            onSelectView('history');
            onSelectRef(b.oid, b.fullName);
          }}
          onDoubleClick={() => {
            if (b.type === 'branch' && onCheckoutBranch && !isCurrent) {
              onCheckoutBranch(b.name);
            }
          }}
          title={b.type === 'branch' && !isCurrent ? 'Duplo clique para fazer checkout' : undefined}
          className={`group flex items-center gap-1.5 pr-2 py-[3px] cursor-pointer text-[12px] ${
            indented ? 'pl-4' : 'pl-2'
          } ${
            isSelected
              ? 'bg-[#3c3f41] text-white'
              : 'hover:bg-[#2a2d2e] text-[#cccccc]'
          }`}
        >
          {/* Sync status indicator (= / ±) */}
          {showTrackingInfo && (
            <span className="w-3 text-center font-mono text-[11px] shrink-0">
              {matchingRemote ? (
                isAheadOrBehind ? (
                  <span className="text-[#9d9da0]">±</span>
                ) : (
                  <span className="px-0.5 rounded-sm bg-[#2a62b8] text-white text-[9px]">=</span>
                )
              ) : (
                ''
              )}
            </span>
          )}

          {/* Color swatch */}
          <span
            style={{ backgroundColor: swatch }}
            className="w-3 h-3.5 rounded-[2px] shrink-0"
          />

          {/* Current branch arrow */}
          {isCurrent && <span className="text-[9px] text-white shrink-0">▶</span>}

          <span className={`truncate ${isCurrent ? 'font-semibold text-white' : ''}`}>
            {item.label}
          </span>

          {/* Right badge: +X-Y or ! */}
          {showTrackingInfo && (
            <span className="ml-auto shrink-0 flex items-center gap-1">
              {!matchingRemote ? (
                <span
                  className="w-3.5 h-3.5 rounded-[2px] bg-[#6e4646] text-[#e8a3a3] text-[10px] font-bold flex items-center justify-center"
                  title="Sem branch remota correspondente em origin"
                >
                  !
                </span>
              ) : isAheadOrBehind ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedOriginFor((prev) => ({
                      ...prev,
                      [b.name]: !isExpanded,
                    }));
                  }}
                  className="px-1 rounded bg-[#2d2d30] text-[#b8b8bc] font-mono text-[10px] hover:bg-[#3c3c3e] cursor-pointer"
                  title="Mostrar/ocultar origin"
                >
                  {b.ahead ? `+${b.ahead}` : ''}
                  {b.behind ? `-${b.behind}` : ''}
                </button>
              ) : null}
            </span>
          )}
        </div>

        {/* Origin sub-row when expanded */}
        {showTrackingInfo && matchingRemote && isExpanded && (
          <div
            onClick={() => {
              onSelectView('history');
              onSelectRef(matchingRemote.oid, matchingRemote.fullName);
            }}
            className={`flex items-center gap-1.5 pl-7 pr-2 py-[2px] cursor-pointer text-[11px] ${
              selectedRef === matchingRemote.fullName
                ? 'bg-[#3c3f41] text-white'
                : 'text-[#8e8e93] hover:bg-[#2a2d2e]'
            }`}
          >
            <span className="text-[#555558]">└</span>
            <Cloud className="w-3 h-3 text-[#d49a6a] shrink-0" />
            <span className="truncate">origin</span>
          </div>
        )}
      </div>
    );
  };

  const renderSectionHeader = (
    section: AccordionSection,
    label: string,
    count?: number,
  ) => {
    const isOpen = openSection === section;
    return (
      <button
        type="button"
        onClick={() => setOpenSection(section)}
        className={`w-full h-7 px-2.5 flex items-center justify-between text-[12px] border-y border-[#2d2d30] shrink-0 cursor-pointer ${
          isOpen
            ? 'bg-[#252526] text-[#e0e0e0] font-medium'
            : 'bg-[#1e1e1f] text-[#b8b8bc] hover:bg-[#252526]'
        }`}
      >
        <span className="truncate">
          {label}
          {count !== undefined && count > 0 && !isOpen ? ` (${count})` : ''}
        </span>
        {isOpen && <Menu className="w-3.5 h-3.5 text-[#858585]" />}
      </button>
    );
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#1e1e1f] flex flex-col select-none text-[12px] overflow-hidden"
    >
      {/* Top mode switcher like Fork: Local Files / History */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-[#2d2d30] bg-[#181819] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('history');
            onSelectRef(null, null);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-[#252526] text-white border-b-2 border-[#4ea1ff] cursor-pointer"
        >
          <History className="w-3.5 h-3.5 text-[#4ea1ff]" />
          History
        </button>
        <button
          type="button"
          onClick={() => {
            setOpenSection('reflog');
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium text-[#9d9da0] hover:text-white hover:bg-[#252526] cursor-pointer"
        >
          <FolderGit2 className="w-3.5 h-3.5 text-[#858585]" />
          Reflog
        </button>
      </div>

      {!repo ? (
        <div className="flex-1 p-3 text-[#7a7a7e] text-[11px] leading-relaxed">
          Nenhum repositório aberto. Clique em <strong>+</strong> ou em{' '}
          <strong>Abrir Repositório</strong>.
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* 1. My History */}
          {renderSectionHeader('my-history', 'My History')}
          {openSection === 'my-history' && (
            <div className="flex-1 overflow-y-auto py-1 min-h-0">
              {localGroups.map((group) => (
                <div key={group.prefix ?? '__root__'}>
                  {group.prefix && (
                    <div className="px-2 pt-1 pb-0.5 text-[11px] text-[#8e8e93] font-medium">
                      {group.prefix}
                    </div>
                  )}
                  {group.items.map((item) =>
                    renderBranchItem(item, Boolean(group.prefix), true),
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2. All Branches + Tags */}
          {renderSectionHeader(
            'all-branches',
            'All Branches + Tags',
            repo.branches.length + repo.remotes.length + repo.tags.length,
          )}
          {openSection === 'all-branches' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Search box */}
              <div className="p-1.5 border-b border-[#2d2d30] bg-[#1b1b1c] shrink-0">
                <div className="flex items-center gap-1.5 bg-[#141415] border border-[#3c3c3e] rounded px-2 py-0.5">
                  <Search className="w-3 h-3 text-[#858585] shrink-0" />
                  <input
                    type="text"
                    value={branchSearch}
                    onChange={(e) => setBranchSearch(e.target.value)}
                    placeholder="Filtrar branches e tags..."
                    className="bg-transparent text-[11px] text-[#e0e0e0] placeholder-[#6d6d70] focus:outline-none w-full"
                  />
                  {branchSearch && (
                    <button
                      type="button"
                      onClick={() => setBranchSearch('')}
                      className="text-[#858585] hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto py-1 min-h-0">
                {/* Local Branches */}
                <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#e0e0e0] bg-[#252526]/50">
                  <User className="w-3.5 h-3.5 text-[#9d9da0]" />
                  <span>Local Branches</span>
                </div>
                {filteredLocalGroups.map((group) => (
                  <div key={`all-local-${group.prefix ?? '__root__'}`}>
                    {group.prefix && (
                      <div className="px-2 pt-1 pb-0.5 text-[11px] text-[#8e8e93]">
                        {group.prefix}
                      </div>
                    )}
                    {group.items.map((item) =>
                      renderBranchItem(item, Boolean(group.prefix), false),
                    )}
                  </div>
                ))}

                {/* Remotes (origin, etc.) */}
                {remotesByHost.map(({ host, groups }) => (
                  <div key={host} className="mt-2">
                    <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#e0e0e0] bg-[#252526]/50">
                      <Cloud className="w-3.5 h-3.5 text-[#9d9da0]" />
                      <span>{host}</span>
                    </div>
                    {groups.map((group) => (
                      <div key={`${host}-${group.prefix ?? '__root__'}`}>
                        {group.prefix && (
                          <div className="px-2 pt-1 pb-0.5 text-[11px] text-[#8e8e93]">
                            {group.prefix}
                          </div>
                        )}
                        {group.items.map((item) =>
                          renderBranchItem(item, Boolean(group.prefix), false),
                        )}
                      </div>
                    ))}
                  </div>
                ))}

                {/* Tags */}
                {filteredTags.length > 0 && (
                  <div className="mt-2">
                    <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#e0e0e0] bg-[#252526]/50">
                      <Tag className="w-3.5 h-3.5 text-[#e69f45]" />
                      <span>Tags</span>
                    </div>
                    {filteredTags.map((t) => (
                      <div
                        key={t.fullName}
                        onClick={() => {
                          onSelectView('history');
                          onSelectRef(t.oid, t.fullName);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-[3px] cursor-pointer truncate ${
                          selectedRef === t.fullName
                            ? 'bg-[#3c3f41] text-white'
                            : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                        }`}
                      >
                        <Tag className="w-3 h-3 text-[#e69f45] shrink-0" />
                        <span className="truncate">{t.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Stashes */}
          {renderSectionHeader('stashes', 'Stashes', repo.stashes.length)}
          {openSection === 'stashes' && (
            <div className="flex-1 overflow-y-auto py-1 min-h-0">
              {repo.stashes.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-[#6d6d70]">Nenhum stash</div>
              ) : (
                repo.stashes.map((s) => {
                  const isSel = selectedStashOid === s.oid;
                  return (
                    <div
                      key={`${s.oid}-${s.index}`}
                      onClick={() => {
                        setSelectedStashOid(s.oid);
                        onSelectStash(s.oid);
                      }}
                      className={`px-2 py-1 cursor-pointer truncate text-[11.5px] ${
                        isSel
                          ? 'bg-[#3c3f41] text-white'
                          : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                      }`}
                      title={`${formatGitDate(s.timestamp)}: ${s.message}`}
                    >
                      <span className="text-[#8e8e93] mr-1">
                        {formatGitDate(s.timestamp)}:
                      </span>
                      <span>{s.message}</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 4. Reflog */}
          {renderSectionHeader('reflog', 'Reflog', repo.reflog.length)}
          {openSection === 'reflog' && (
            <div className="flex-1 overflow-y-auto py-1 min-h-0">
              {repo.reflog.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-[#6d6d70]">
                  Nenhuma entrada no Reflog
                </div>
              ) : (
                repo.reflog.map((entry) => {
                  const isSel = selectedReflogIdx === entry.index;
                  return (
                    <div
                      key={`${entry.index}-${entry.newOid}`}
                      onClick={() => {
                        setSelectedReflogIdx(entry.index);
                        onSelectStash(entry.newOid);
                      }}
                      className={`px-2 py-[3px] cursor-pointer truncate text-[11.5px] ${
                        isSel
                          ? 'bg-[#3c3f41] text-white'
                          : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                      }`}
                      title={`${formatReflogTime(entry.timestamp)} ${entry.message}`}
                    >
                      <span className="text-[#8e8e93] mr-1.5">
                        {formatReflogTime(entry.timestamp)}
                      </span>
                      <span>{entry.message}</span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom Ready status */}
      <div className="px-2.5 py-1 border-t border-[#2d2d30] bg-[#1b1b1c] flex items-center gap-1.5 text-[11px] text-[#9d9da0] shrink-0">
        <span className="w-2 h-2 rounded-full bg-[#4ec9b0] inline-block shrink-0" />
        <span className="truncate">{statusText}</span>
      </div>
    </aside>
  );
}
