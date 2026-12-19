import { FolderOpen, GitPullRequest, Plus, RefreshCw, X } from 'lucide-react';
import type { RecentRepo } from '../types/git';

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
}

export function TopBar({
  tabs,
  activeTabId,
  loading,
  onSelectTab,
  onCloseTab,
  onOpenNewRepo,
  onRefresh,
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
      <div className="h-11 bg-[#252526] border-b border-[#2d2d30] flex items-center px-3 gap-2">
        <button
          type="button"
          onClick={onOpenNewRepo}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#323234] text-[#cccccc] hover:text-white cursor-pointer"
          title="Selecionar pasta de repositório Git no computador"
        >
          <FolderOpen className="w-4 h-4 text-[#4ea1ff]" />
          <span className="text-[10px] mt-0.5">Abrir</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={!activeTabId || loading}
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-[#323234] text-[#cccccc] hover:text-white disabled:opacity-40 cursor-pointer"
          title="Recarregar repositório do disco"
        >
          <RefreshCw className={`w-4 h-4 text-[#4ec9b0] ${loading ? 'animate-spin' : ''}`} />
          <span className="text-[10px] mt-0.5">Atualizar</span>
        </button>

        <div className="h-6 w-px bg-[#3c3c3e] mx-1" />

        <button
          type="button"
          disabled
          className="flex flex-col items-center justify-center px-2.5 py-1 rounded text-[#6d6d70] opacity-60 cursor-not-allowed"
          title="Modo somente leitura no navegador (Pull via agente local ou HTTPS será adicionado em etapa futura)"
        >
          <GitPullRequest className="w-4 h-4" />
          <span className="text-[10px] mt-0.5">Pull</span>
        </button>
      </div>
    </header>
  );
}
