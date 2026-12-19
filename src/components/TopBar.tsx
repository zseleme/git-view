import { FolderOpen, Plus, RefreshCw, X } from 'lucide-react';
import type { RecentRepo } from '../types/git';
import type { ModalKind } from './ActionModals';

export interface OpenTab {
  id: string;
  name: string;
}

interface TopBarProps {
  tabs: OpenTab[];
  activeTabId: string | null;
  recentRepos: RecentRepo[];
  loading: boolean;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onOpenNewRepo: () => void;
  onOpenRecent: (repo: RecentRepo) => void;
  onRefresh: () => void;
  onAction: (kind: Exclude<ModalKind, null> | 'cherry-pick' | 'revert') => void;
  isDesktop?: boolean;
}

function PullIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <ellipse cx="12" cy="10" rx="6" ry="2.2" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M6 10v4c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-4" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M6 14v4c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-4" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M12 2v8m0 0l-3-3m3 3l3-3" stroke="#4ea1ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PushIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <ellipse cx="12" cy="10" rx="6" ry="2.2" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M6 10v4c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-4" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M6 14v4c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-4" stroke="#9d9da0" strokeWidth="1.4" />
      <path d="M12 10V2m0 0l-3 3m3-3l3 3" stroke="#e69f45" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AddBranchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M8 4v14" stroke="#9d9da0" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8 12l8-7" stroke="#9d9da0" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="12" r="2.2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.5" />
      <path d="M16 12v6M13 15h6" stroke="#4ec94e" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function AddTagIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M4 11V5.5A1.5 1.5 0 015.5 4H11l7.5 7.5a1.5 1.5 0 010 2.1L13.6 18.5a1.5 1.5 0 01-2.1 0L4 11z"
        stroke="#b8b8bc"
        strokeWidth="1.4"
      />
      <circle cx="8" cy="8" r="1.2" fill="#b8b8bc" />
      <path d="M16 13v6M13 16h6" stroke="#4ec94e" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MergeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M7 7v11M17 14v4M8.5 7.5l7 5.5" stroke="#b8b8bc" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="7" cy="6" r="2.5" fill="#1e1e1f" stroke="#4ea1ff" strokeWidth="2" />
      <circle cx="17" cy="13" r="2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.5" />
    </svg>
  );
}

function RebaseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M7 6v12M17 9v9" stroke="#b8b8bc" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M9.5 6.5l5 2M9.5 12l5 2" stroke="#b8b8bc" strokeWidth="1.4" strokeDasharray="2 2" />
      <circle cx="7" cy="6" r="2.2" fill="#1e1e1f" stroke="#4ea1ff" strokeWidth="1.8" />
      <circle cx="7" cy="12" r="2.2" fill="#1e1e1f" stroke="#4ea1ff" strokeWidth="1.8" />
      <circle cx="17" cy="9" r="2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.4" />
      <circle cx="17" cy="14" r="2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.4" />
    </svg>
  );
}

function CherryPickIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M7 7v11M17 11v7" stroke="#b8b8bc" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M9 7.5l6 4.5" stroke="#b8b8bc" strokeWidth="1.4" strokeDasharray="2 2" />
      <circle cx="7" cy="6" r="2.5" fill="#1e1e1f" stroke="#4ea1ff" strokeWidth="2" />
      <circle cx="17" cy="13" r="2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.5" />
    </svg>
  );
}

function RevertIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M8 7v11" stroke="#b8b8bc" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="6" r="2.5" fill="#1e1e1f" stroke="#4ea1ff" strokeWidth="2" />
      <circle cx="8" cy="14" r="2" fill="#1e1e1f" stroke="#d4d4d4" strokeWidth="1.5" />
      <path d="M14 12l4 4m0-4l-4 4" stroke="#b8b8bc" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const LOCAL_AGENT_TITLE = 'Requer agente local (não suportado nativamente no navegador)';

export function TopBar({
  tabs,
  activeTabId,
  loading,
  onSelectTab,
  onCloseTab,
  onOpenNewRepo,
  onRefresh,
  onAction,
  isDesktop = false,
}: TopBarProps) {
  return (
    <header className="select-none shrink-0">
      {/* Window / Tab bar */}
      <div className="h-8 bg-[#181819] border-b border-[#2d2d30] flex items-center px-2 gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`group flex items-center gap-2 px-3 h-7 rounded-t text-[12px] cursor-pointer border-t border-x ${
                isActive
                  ? 'bg-[#252526] text-white border-[#3c3c3e]'
                  : 'bg-[#1e1e1f] text-[#8e8e93] border-transparent hover:text-[#cccccc]'
              }`}
            >
              <span className="truncate max-w-[140px]">{tab.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="opacity-60 hover:opacity-100 hover:bg-[#3c3c3e] rounded p-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onOpenNewRepo}
          className="p-1.5 rounded text-[#8e8e93] hover:text-white hover:bg-[#2a2d2e] cursor-pointer"
          title="Abrir repositório local"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Action toolbar */}
      <div className="h-12 bg-[#1e1e1f] border-b border-[#2d2d30] flex items-center px-3 gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={onOpenNewRepo}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white cursor-pointer shrink-0"
          title="Selecionar pasta de repositório Git no computador"
        >
          <FolderOpen className="w-5 h-5 text-[#4ea1ff]" />
          <span className="text-[10px] mt-0.5">Abrir</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={!activeTabId || loading}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
          title="Recarregar repositório do disco"
        >
          <RefreshCw className={`w-5 h-5 text-[#4ec9b0] ${loading ? 'animate-spin' : ''}`} />
          <span className="text-[10px] mt-0.5">Atualizar</span>
        </button>

        <div className="h-7 w-px bg-[#2d2d30] mx-1.5 shrink-0" />

        {/* Pull / Push */}
        <button
          type="button"
          disabled={!activeTabId || loading}
          onClick={() => onAction('pull')}
          title="Pull via HTTPS + Token"
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <PullIcon />
          <span className="text-[10px] mt-0.5">Pull v</span>
        </button>

        <button
          type="button"
          disabled={!activeTabId || loading}
          onClick={() => onAction('push')}
          title="Push via HTTPS + Token"
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <PushIcon />
          <span className="text-[10px] mt-0.5">Push</span>
        </button>

        <div className="h-7 w-px bg-[#2d2d30] mx-1.5 shrink-0" />

        {/* Add Branch / Add Tag */}
        <button
          type="button"
          disabled={!activeTabId || loading}
          onClick={() => onAction('add-branch')}
          title="Criar nova branch no repositório local"
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <AddBranchIcon />
          <span className="text-[10px] mt-0.5">Add Branch</span>
        </button>

        <button
          type="button"
          disabled={!activeTabId || loading}
          onClick={() => onAction('add-tag')}
          title="Criar nova tag no commit selecionado"
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <AddTagIcon />
          <span className="text-[10px] mt-0.5">Add Tag</span>
        </button>

        <div className="h-7 w-px bg-[#2d2d30] mx-1.5 shrink-0" />

        {/* Merge / Rebase / Cherry-Pick / Revert */}
        <button
          type="button"
          disabled={!activeTabId || loading}
          onClick={() => onAction('merge')}
          title="Mesclar outra branch na branch atual"
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <MergeIcon />
          <span className="text-[10px] mt-0.5">Merge</span>
        </button>

        <button
          type="button"
          disabled={!activeTabId || loading || !isDesktop}
          onClick={() => onAction('rebase')}
          title={isDesktop ? 'Fazer rebase da branch atual' : LOCAL_AGENT_TITLE}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <RebaseIcon />
          <span className="text-[10px] mt-0.5">Rebase</span>
        </button>

        <button
          type="button"
          disabled={!activeTabId || loading || !isDesktop}
          onClick={() => onAction('cherry-pick')}
          title={isDesktop ? 'Cherry-pick do commit selecionado' : LOCAL_AGENT_TITLE}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <CherryPickIcon />
          <span className="text-[10px] mt-0.5">Cherry-Pick</span>
        </button>

        <button
          type="button"
          disabled={!activeTabId || loading || !isDesktop}
          onClick={() => onAction('revert')}
          title={isDesktop ? 'Reverter o commit selecionado' : LOCAL_AGENT_TITLE}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#2a2d2e] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
        >
          <RevertIcon />
          <span className="text-[10px] mt-0.5">Revert</span>
        </button>
      </div>
    </header>
  );
}
