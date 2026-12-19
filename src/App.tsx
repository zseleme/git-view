import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { FolderGit2, FolderOpen, Trash2 } from 'lucide-react';
import { ActionModals, type ModalKind } from './components/ActionModals';
import { CommitDetails } from './components/CommitDetails';
import { CommitGraphList } from './components/CommitGraphList';
import { DiffViewer } from './components/DiffViewer';
import { Sidebar, type SidebarView } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { GitRepoReader, sshToHttpsUrl } from './git/gitReader';
import { listRecentRepos, removeRecentRepo, saveRecentRepo } from './git/recentRepos';
import {
  isTauriRuntime,
  listDesktopRecents,
  removeDesktopRecent,
  saveDesktopRecent,
  TauriGitRepo,
  type RecentDesktopRepo,
} from './git/tauriRepo';
import type { ChangedFile, GitCommit, RecentRepo, RepoSummary } from './types/git';
import { buildCommitGraph } from './utils/commitGraph';

type AnyGitReader = GitRepoReader | TauriGitRepo;

interface RepoSession {
  id: string;
  name: string;
  handle?: FileSystemDirectoryHandle;
  desktopPath?: string;
  reader: AnyGitReader;
  summary: RepoSummary;
  maxCommits: number;
}

export default function App() {
  const isDesktop = isTauriRuntime();
  const [sessions, setSessions] = useState<RepoSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [recentRepos, setRecentRepos] = useState<RecentRepo[]>([]);
  const [desktopRecents, setDesktopRecents] = useState<RecentDesktopRepo[]>([]);
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<SidebarView>('history');
  const [selectedRefOid, setSelectedRefOid] = useState<string | null>(null);
  const [selectedRefName, setSelectedRefName] = useState<string | null>(null);

  const [selectedCommit, setSelectedCommit] = useState<GitCommit | null>(null);
  const [changedFiles, setChangedFiles] = useState<ChangedFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [selectedFile, setSelectedFile] = useState<ChangedFile | null>(null);
  const [diffTexts, setDiffTexts] = useState<{ oldText: string; newText: string }>({
    oldText: '',
    newText: '',
  });
  const [loadingDiff, setLoadingDiff] = useState(false);

  const [modalKind, setModalKind] = useState<ModalKind>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [defaultHttpsUrl, setDefaultHttpsUrl] = useState('');

  // Resizable panel dimensions (persisted in localStorage)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('gv_sidebarWidth'));
    return saved >= 150 && saved <= 500 ? saved : 230;
  });
  const [detailsWidth, setDetailsWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('gv_detailsWidth'));
    return saved >= 240 && saved <= 800 ? saved : 420;
  });
  const [diffHeightPct, setDiffHeightPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem('gv_diffHeightPct'));
    return saved >= 15 && saved <= 80 ? saved : 42;
  });
  const dragModeRef = useRef<'sidebar' | 'details' | 'diff' | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) ?? null,
    [sessions, activeId],
  );

  useEffect(() => {
    if (isDesktop) {
      setDesktopRecents(listDesktopRecents());
    } else {
      listRecentRepos()
        .then(setRecentRepos)
        .catch(() => {});
    }
  }, [isDesktop]);

  const handleSelectCommit = useCallback(
    async (commit: GitCommit, readerOverride?: AnyGitReader) => {
      const reader = readerOverride ?? activeSession?.reader;
      if (!reader) return;

      setSelectedCommit(commit);
      setSelectedFile(null);
      setDiffTexts({ oldText: '', newText: '' });
      setLoadingFiles(true);

      try {
        const files = await reader.getChangedFiles(commit);
        setChangedFiles(files);
        if (files.length > 0) {
          setSelectedFile(files[0]);
          setLoadingDiff(true);
          const texts = await reader.getFileDiffTexts(commit, files[0].path);
          setDiffTexts(texts);
          setLoadingDiff(false);
        }
      } catch (err) {
        console.error(err);
        setChangedFiles([]);
      } finally {
        setLoadingFiles(false);
      }
    },
    [activeSession],
  );

  const openDirectoryHandle = useCallback(
    async (handle: FileSystemDirectoryHandle, existingId?: string) => {
      setErrorMsg(null);
      setLoadingRepo(true);
      try {
        // Request read permission if needed (for recent repos from IndexedDB)
        const permHandle = handle as unknown as {
          queryPermission(desc: { mode: string }): Promise<PermissionState>;
          requestPermission(desc: { mode: string }): Promise<PermissionState>;
        };
        if ((await permHandle.queryPermission({ mode: 'read' })) !== 'granted') {
          const res = await permHandle.requestPermission({ mode: 'read' });
          if (res !== 'granted') {
            throw new Error('Permissão de leitura negada para a pasta.');
          }
        }

        const reader = new GitRepoReader(handle);
        const summary = await reader.loadSummary(400);
        const id = existingId ?? `${handle.name}-${Date.now()}`;

        const session: RepoSession = {
          id,
          name: handle.name,
          handle,
          reader,
          summary,
          maxCommits: 400,
        };

        setSessions((prev) => {
          const filtered = prev.filter((s) => s.id !== id);
          return [...filtered, session];
        });
        setActiveId(id);
        setActiveView('history');
        setSelectedRefOid(null);
        setSelectedRefName(null);

        await saveRecentRepo({
          id,
          name: handle.name,
          handle,
          lastOpened: Date.now(),
        });
        setRecentRepos(await listRecentRepos());

        if (summary.commits.length > 0) {
          await handleSelectCommit(summary.commits[0], reader);
        } else {
          setSelectedCommit(null);
          setChangedFiles([]);
          setSelectedFile(null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao abrir repositório.');
      } finally {
        setLoadingRepo(false);
      }
    },
    [handleSelectCommit],
  );

  const openDesktopPath = useCallback(
    async (repoPath: string, existingId?: string) => {
      setErrorMsg(null);
      setLoadingRepo(true);
      try {
        const reader = new TauriGitRepo(repoPath);
        const summary = await reader.loadSummary(400);
        const id = existingId ?? repoPath;

        const session: RepoSession = {
          id,
          name: summary.name,
          desktopPath: repoPath,
          reader,
          summary,
          maxCommits: 400,
        };

        setSessions((prev) => {
          const filtered = prev.filter((s) => s.id !== id);
          return [...filtered, session];
        });
        setActiveId(id);
        setActiveView('history');
        setSelectedRefOid(null);
        setSelectedRefName(null);

        setDesktopRecents(saveDesktopRecent(repoPath, summary.name));

        if (summary.commits.length > 0) {
          await handleSelectCommit(summary.commits[0], reader);
        } else {
          setSelectedCommit(null);
          setChangedFiles([]);
          setSelectedFile(null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingRepo(false);
      }
    },
    [handleSelectCommit],
  );

  const handleOpenPicker = async () => {
    if (isDesktop) {
      try {
        const selected = await openDialog({
          directory: true,
          multiple: false,
          title: 'Selecionar repositório Git',
        });
        if (typeof selected === 'string' && selected) {
          await openDesktopPath(selected);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> })
      .showDirectoryPicker;
    if (!picker) {
      setErrorMsg(
        'Seu navegador não suporta a File System Access API. Use Google Chrome ou Microsoft Edge.',
      );
      return;
    }
    try {
      const handle = await picker();
      await openDirectoryHandle(handle);
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível abrir a pasta.');
      }
    }
  };

  const handleRefresh = async () => {
    if (!activeSession) return;
    if (activeSession.desktopPath) {
      await openDesktopPath(activeSession.desktopPath, activeSession.id);
    } else if (activeSession.handle) {
      await openDirectoryHandle(activeSession.handle, activeSession.id);
    }
  };

  const ensureWritePermission = async (handle?: FileSystemDirectoryHandle) => {
    if (!handle) return;
    const permHandle = handle as unknown as {
      queryPermission(desc: { mode: string }): Promise<PermissionState>;
      requestPermission(desc: { mode: string }): Promise<PermissionState>;
    };
    if ((await permHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      const res = await permHandle.requestPermission({ mode: 'readwrite' });
      if (res !== 'granted') {
        throw new Error('Permissão de escrita (readwrite) negada pelo navegador.');
      }
    }
  };

  const runWriteAction = async (fn: () => Promise<void>) => {
    if (!activeSession) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await ensureWritePermission(activeSession.handle);
      await fn();
      setModalKind(null);
      await handleRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('cors') || msg.toLowerCase().includes('failed to fetch')) {
        setActionError(
          `${msg}\n\nDica: O servidor Git (GitLab/GitHub) pode estar bloqueando requisições diretas do navegador por CORS nos endpoints .git/info/refs.`,
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenActionModal = async (
    kind: Exclude<ModalKind, null> | 'cherry-pick' | 'revert',
  ) => {
    if (!activeSession) return;
    setActionError(null);

    if (activeSession.reader instanceof TauriGitRepo) {
      const tauriRepo = activeSession.reader;
      if (kind === 'pull') {
        setLoadingRepo(true);
        try {
          await tauriRepo.pullNative();
          await handleRefresh();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        } finally {
          setLoadingRepo(false);
        }
        return;
      }
      if (kind === 'push') {
        setLoadingRepo(true);
        try {
          await tauriRepo.pushNative();
          await handleRefresh();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        } finally {
          setLoadingRepo(false);
        }
        return;
      }
      if (kind === 'cherry-pick') {
        if (!selectedCommit) return;
        setLoadingRepo(true);
        try {
          await tauriRepo.cherryPickNative(selectedCommit.oid);
          await handleRefresh();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        } finally {
          setLoadingRepo(false);
        }
        return;
      }
      if (kind === 'revert') {
        if (!selectedCommit) return;
        setLoadingRepo(true);
        try {
          await tauriRepo.revertNative(selectedCommit.oid);
          await handleRefresh();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        } finally {
          setLoadingRepo(false);
        }
        return;
      }
    }

    if (kind === 'cherry-pick' || kind === 'revert') return;

    if ((kind === 'pull' || kind === 'push') && activeSession.reader instanceof GitRepoReader) {
      const rawUrl = await activeSession.reader.getOriginUrl();
      setDefaultHttpsUrl(sshToHttpsUrl(rawUrl));
    }
    setModalKind(kind);
  };

  const handleCheckoutBranch = async (branchName: string) => {
    if (!activeSession) return;
    setErrorMsg(null);
    try {
      await ensureWritePermission(activeSession.handle);
      await activeSession.reader.checkoutBranch(branchName);
      await handleRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleLoadMore = async () => {
    if (!activeSession || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextLimit = activeSession.maxCommits + 400;
      const summary = await activeSession.reader.loadSummary(nextLimit);
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...s, summary, maxCommits: nextLimit } : s,
        ),
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSelectFile = async (file: ChangedFile) => {
    if (!activeSession || !selectedCommit) return;
    setSelectedFile(file);
    setLoadingDiff(true);
    try {
      const texts = await activeSession.reader.getFileDiffTexts(selectedCommit, file.path);
      setDiffTexts(texts);
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleSelectOid = async (oid: string) => {
    if (!activeSession) return;
    const found =
      activeSession.summary.commits.find((c) => c.oid === oid) ??
      (await activeSession.reader.readCommitByOid(oid));
    if (found) {
      setActiveView('history');
      await handleSelectCommit(found);
    }
  };

  // Filter commits by selected branch/ref if one is chosen in sidebar
  const visibleCommits = useMemo(() => {
    if (!activeSession) return [];
    const all = activeSession.summary.commits;
    if (!selectedRefOid) return all;

    // Collect reachable OIDs from selectedRefOid among loaded commits
    const byOid = new Map<string, GitCommit>();
    for (const c of all) byOid.set(c.oid, c);

    const reachable = new Set<string>();
    const queue = [selectedRefOid];
    while (queue.length > 0) {
      const oid = queue.shift()!;
      if (reachable.has(oid)) continue;
      const c = byOid.get(oid);
      if (!c) continue;
      reachable.add(oid);
      for (const p of c.parents) {
        if (!reachable.has(p)) queue.push(p);
      }
    }
    return all.filter((c) => reachable.has(c.oid));
  }, [activeSession, selectedRefOid]);

  const graphRows = useMemo(() => buildCommitGraph(visibleCommits), [visibleCommits]);

  // Panel splitter drag handlers
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const mode = dragModeRef.current;
      if (!mode) return;
      if (mode === 'sidebar') {
        const next = Math.max(150, Math.min(480, e.clientX));
        setSidebarWidth(next);
        localStorage.setItem('gv_sidebarWidth', String(Math.round(next)));
      } else if (mode === 'details') {
        const maxW = Math.max(300, window.innerWidth - sidebarWidth - 220);
        const next = Math.max(240, Math.min(maxW, window.innerWidth - e.clientX));
        setDetailsWidth(next);
        localStorage.setItem('gv_detailsWidth', String(Math.round(next)));
      } else if (mode === 'diff') {
        const pct = ((window.innerHeight - e.clientY) / window.innerHeight) * 100;
        const next = Math.max(15, Math.min(80, pct));
        setDiffHeightPct(next);
        localStorage.setItem('gv_diffHeightPct', String(Math.round(next)));
      }
    };
    const onMouseUp = () => {
      if (dragModeRef.current) {
        dragModeRef.current = null;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [sidebarWidth]);

  const startDrag = (mode: 'sidebar' | 'details' | 'diff') => {
    dragModeRef.current = mode;
    document.body.style.cursor = mode === 'diff' ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const handleCloseTab = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeId === id) {
        setActiveId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#1b1b1c] text-[#cccccc] overflow-hidden">
      <TopBar
        tabs={sessions.map((s) => ({ id: s.id, name: s.name }))}
        activeTabId={activeId}
        recentRepos={recentRepos}
        loading={loadingRepo}
        isDesktop={isDesktop}
        onSelectTab={(id) => {
          setActiveId(id);
          const s = sessions.find((x) => x.id === id);
          if (s && s.summary.commits[0]) {
            handleSelectCommit(s.summary.commits[0], s.reader);
          }
        }}
        onCloseTab={handleCloseTab}
        onOpenNewRepo={handleOpenPicker}
        onOpenRecent={(r) => openDirectoryHandle(r.handle, r.id)}
        onRefresh={handleRefresh}
        onAction={handleOpenActionModal}
      />

      {errorMsg && (
        <div className="px-3 py-1.5 bg-[#5a1d1d] border-b border-[#be1100] text-[12px] text-white flex items-center justify-between">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {!activeSession ? (
        /* Welcome / Empty State */
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#252526] border border-[#3c3c3e] rounded-lg p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded bg-[#2a62b8]/20 border border-[#4ea1ff]/40 flex items-center justify-center">
                <FolderGit2 className="w-5 h-5 text-[#4ea1ff]" />
              </div>
              <div>
                <h1 className="text-[15px] font-semibold text-white">Git Viewer</h1>
                <p className="text-[12px] text-[#9d9da0]">
                  {isDesktop
                    ? 'Aplicativo desktop nativo com Git do sistema'
                    : 'Leitura local no navegador via File System Access API'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenPicker}
              disabled={loadingRepo}
              className="w-full py-2.5 px-4 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4" />
              {loadingRepo ? 'Carregando repositório...' : 'Abrir Repositório Local'}
            </button>

            {isDesktop && desktopRecents.length > 0 && (
              <div className="mt-5">
                <div className="text-[11px] uppercase tracking-wider text-[#858585] mb-2">
                  Recentes
                </div>
                <div className="space-y-1">
                  {desktopRecents.map((repo) => (
                    <div
                      key={repo.path}
                      onClick={() => openDesktopPath(repo.path)}
                      className="group flex items-center justify-between px-2.5 py-1.5 rounded bg-[#1e1e1f] hover:bg-[#2a2d2e] border border-[#2d2d30] cursor-pointer text-[12px]"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <FolderGit2 className="w-3.5 h-3.5 text-[#4ea1ff] shrink-0" />
                        <div className="truncate">
                          <div className="text-[#e0e0e0] truncate">{repo.name}</div>
                          <div className="text-[10px] text-[#7a7a7e] truncate">{repo.path}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDesktopRecents(removeDesktopRecent(repo.path));
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[#858585] hover:text-[#f14c4c] p-0.5 cursor-pointer"
                        title="Remover dos recentes"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!isDesktop && recentRepos.length > 0 && (
              <div className="mt-5">
                <div className="text-[11px] uppercase tracking-wider text-[#858585] mb-2">
                  Recentes
                </div>
                <div className="space-y-1">
                  {recentRepos.map((repo) => (
                    <div
                      key={repo.id}
                      onClick={() => openDirectoryHandle(repo.handle, repo.id)}
                      className="group flex items-center justify-between px-2.5 py-1.5 rounded bg-[#1e1e1f] hover:bg-[#2a2d2e] border border-[#2d2d30] cursor-pointer text-[12px]"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <FolderGit2 className="w-3.5 h-3.5 text-[#4ea1ff] shrink-0" />
                        <span className="truncate text-[#e0e0e0]">{repo.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await removeRecentRepo(repo.id);
                          setRecentRepos(await listRecentRepos());
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[#858585] hover:text-[#f14c4c] p-0.5 cursor-pointer"
                        title="Remover dos recentes"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Main Fork-style Workspace */
        <div className="flex-1 flex overflow-hidden min-h-0">
          <Sidebar
            width={sidebarWidth}
            repo={activeSession.summary}
            activeView={activeView}
            selectedRef={selectedRefName}
            onSelectView={setActiveView}
            onSelectRef={(oid, name) => {
              setSelectedRefOid(oid);
              setSelectedRefName(name);
            }}
            onSelectStash={handleSelectOid}
            onCheckoutBranch={handleCheckoutBranch}
            statusText={loadingRepo ? 'Carregando...' : 'Ready'}
          />

          {/* Resizable vertical splitter: Sidebar <-> Main */}
          <div
            onMouseDown={() => startDrag('sidebar')}
            className="w-1 bg-[#2d2d30] hover:bg-[#4ea1ff] cursor-col-resize shrink-0 transition-colors"
            title="Arraste para redimensionar a barra lateral"
          />

          {/* Right main area: top (graph + details) and bottom (diff viewer) */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Top half */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
              <CommitGraphList
                rows={graphRows}
                selectedOid={selectedCommit?.oid ?? null}
                currentBranch={activeSession.summary.currentBranch}
                selectedRefName={selectedRefName}
                activeView={activeView}
                reflog={activeSession.summary.reflog}
                hasMoreCommits={activeSession.summary.hasMoreCommits}
                loadingMore={loadingMore}
                onSelectCommit={(c) => handleSelectCommit(c)}
                onSelectReflogOid={handleSelectOid}
                onClearRefFilter={() => {
                  setSelectedRefOid(null);
                  setSelectedRefName(null);
                }}
                onLoadMore={handleLoadMore}
              />

              {/* Resizable vertical splitter: Graph <-> Commit Details */}
              <div
                onMouseDown={() => startDrag('details')}
                className="w-1 bg-[#2d2d30] hover:bg-[#4ea1ff] cursor-col-resize shrink-0 transition-colors"
                title="Arraste para redimensionar os detalhes do commit"
              />

              <CommitDetails
                width={detailsWidth}
                commit={selectedCommit}
                changedFiles={changedFiles}
                loadingFiles={loadingFiles}
                selectedFile={selectedFile}
                onSelectFile={handleSelectFile}
              />
            </div>

            {/* Resizable horizontal splitter */}
            <div
              onMouseDown={() => startDrag('diff')}
              className="h-1 bg-[#2d2d30] hover:bg-[#4ea1ff] cursor-row-resize shrink-0 transition-colors"
              title="Arraste para redimensionar o painel de diff"
            />

            {/* Bottom half: Diff viewer */}
            <div style={{ height: `${diffHeightPct}%` }} className="flex flex-col shrink-0 min-h-0">
              <DiffViewer
                file={selectedFile}
                oldText={diffTexts.oldText}
                newText={diffTexts.newText}
                loading={loadingDiff}
              />
            </div>
          </div>
        </div>
      )}

      {activeSession && (
        <ActionModals
          kind={modalKind}
          currentBranch={activeSession.summary.currentBranch}
          selectedCommit={selectedCommit}
          branches={activeSession.summary.branches}
          remotes={activeSession.summary.remotes}
          defaultHttpsUrl={defaultHttpsUrl}
          busy={actionBusy}
          error={actionError}
          onClose={() => setModalKind(null)}
          onAddBranch={(name, startOid, checkout) =>
            runWriteAction(() => activeSession.reader.createBranch(name, startOid, checkout))
          }
          onAddTag={(name, targetOid, message) =>
            runWriteAction(() => activeSession.reader.createTag(name, targetOid, message))
          }
          onMerge={(theirs) =>
            runWriteAction(async () => {
              if (activeSession.reader instanceof TauriGitRepo) {
                await activeSession.reader.mergeBranch(theirs);
              } else {
                const ours = activeSession.summary.currentBranch;
                if (!ours) throw new Error('Nenhuma branch atual (HEAD detached).');
                await activeSession.reader.mergeBranch(ours, theirs);
              }
            })
          }
          onRebase={(onto) =>
            runWriteAction(async () => {
              if (activeSession.reader instanceof TauriGitRepo) {
                await activeSession.reader.rebaseNative(onto);
              }
            })
          }
          onPull={(url, username, token) =>
            runWriteAction(async () => {
              if (activeSession.reader instanceof GitRepoReader) {
                await activeSession.reader.pullHttps(url, username, token);
              }
            })
          }
          onPush={(url, username, token) =>
            runWriteAction(async () => {
              if (activeSession.reader instanceof GitRepoReader) {
                await activeSession.reader.pushHttps(
                  url,
                  username,
                  token,
                  activeSession.summary.currentBranch ?? undefined,
                );
              }
            })
          }
        />
      )}
    </div>
  );
}
