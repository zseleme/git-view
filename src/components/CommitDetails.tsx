import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FileDiff, FileMinus, FilePlus, Filter, Search, X } from 'lucide-react';
import type { ChangedFile, GitCommit } from '../types/git';
import { formatGitDate, getAvatarColor, getInitials, splitFilePath } from '../utils/formatters';

interface CommitDetailsProps {
  width: number;
  commit: GitCommit | null;
  changedFiles: ChangedFile[];
  loadingFiles: boolean;
  selectedFile: ChangedFile | null;
  onSelectFile: (file: ChangedFile) => void;
}

function FileStatusIcon({ status }: { status: ChangedFile['status'] }) {
  if (status === 'A') {
    return <FilePlus className="w-3.5 h-3.5 text-[#4ec9b0] shrink-0" />;
  }
  if (status === 'D') {
    return <FileMinus className="w-3.5 h-3.5 text-[#f14c4c] shrink-0" />;
  }
  return <FileDiff className="w-3.5 h-3.5 text-[#e69f45] shrink-0" />;
}

export function CommitDetails({
  width,
  commit,
  changedFiles,
  loadingFiles,
  selectedFile,
  onSelectFile,
}: CommitDetailsProps) {
  const [fileFilter, setFileFilter] = useState('');
  const [copied, setCopied] = useState(false);
  const [messageHeightPct, setMessageHeightPct] = useState(48);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingSplitRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const pct = ((e.clientY - rect.top) / rect.height) * 100;
      setMessageHeightPct(Math.max(18, Math.min(82, pct)));
    };
    const onMouseUp = () => {
      draggingSplitRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const filteredFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return changedFiles;
    return changedFiles.filter((f) => f.path.toLowerCase().includes(q));
  }, [changedFiles, fileFilter]);

  if (!commit) {
    return (
      <div
        style={{ width }}
        className="shrink-0 bg-[#1e1e1f] flex items-center justify-center text-[12px] text-[#7a7a7e]"
      >
        Selecione um commit para ver os detalhes
      </div>
    );
  }

  const initials = getInitials(commit.author.name);
  const avatarBg = getAvatarColor(commit.author.name);

  const handleCopyHash = () => {
    navigator.clipboard.writeText(commit.oid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      ref={containerRef}
      style={{ width }}
      className="shrink-0 bg-[#1e1e1f] flex flex-col overflow-hidden select-none"
    >
      {/* Commit header + message */}
      <div
        style={{ height: `${messageHeightPct}%` }}
        className="p-3 overflow-y-auto shrink-0 select-text"
      >
        <div className="flex items-start gap-3">
          <div
            style={{ backgroundColor: avatarBg }}
            className="w-10 h-10 rounded-sm text-[15px] font-bold text-white flex items-center justify-center shrink-0"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1 text-[12px]">
            <div className="flex items-center gap-1.5 text-[#cccccc]">
              <span>Commit</span>
              <button
                type="button"
                onClick={handleCopyHash}
                className="font-mono text-[#4ea1ff] hover:underline flex items-center gap-1 cursor-pointer"
                title={`Copiar hash completo: ${commit.oid}`}
              >
                {commit.oid.slice(0, 8)}
                {copied ? (
                  <Check className="w-3 h-3 text-[#4ec9b0]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-60" />
                )}
              </button>
            </div>
            <div className="text-[#9d9da0] text-[11px] mt-0.5">
              by <span className="text-[#e0e0e0] underline decoration-[#555]">{commit.author.name}</span>,{' '}
              <span className="font-mono">{formatGitDate(commit.author.timestamp)}</span>
            </div>
          </div>
        </div>

        <div className="mt-3 text-[12px] leading-relaxed">
          <div className="font-semibold text-white">{commit.subject}</div>
          {commit.body && (
            <pre className="mt-2 whitespace-pre-wrap font-sans text-[11.5px] text-[#cccccc] leading-relaxed">
              {commit.body}
            </pre>
          )}
        </div>
      </div>

      {/* Resizable divider between commit message and changed files */}
      <div
        onMouseDown={() => {
          draggingSplitRef.current = true;
        }}
        className="h-1 bg-[#2d2d30] hover:bg-[#4ea1ff] cursor-row-resize shrink-0 transition-colors"
      />

      {/* Changed files header */}
      <div className="px-3 py-1.5 border-b border-[#2d2d30] bg-[#252526] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-semibold text-[#cccccc]">
          Changed files ({changedFiles.length})
        </span>
        <div className="flex items-center gap-1 bg-[#1b1b1c] border border-[#3c3c3e] rounded px-1.5 py-0.5 w-36">
          <Search className="w-3 h-3 text-[#858585] shrink-0" />
          <input
            type="text"
            value={fileFilter}
            onChange={(e) => setFileFilter(e.target.value)}
            placeholder="Filtrar..."
            className="bg-transparent text-[11px] text-[#e0e0e0] placeholder-[#6d6d70] focus:outline-none w-full"
          />
          {fileFilter ? (
            <button
              type="button"
              onClick={() => setFileFilter('')}
              className="text-[#858585] hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          ) : (
            <Filter className="w-3 h-3 text-[#858585] shrink-0" />
          )}
        </div>
      </div>

      {/* Changed files list */}
      <div className="flex-1 overflow-y-auto py-1">
        {loadingFiles ? (
          <div className="p-3 text-[11px] text-[#858585]">Carregando arquivos alterados...</div>
        ) : filteredFiles.length === 0 ? (
          <div className="p-3 text-[11px] text-[#7a7a7e]">Nenhum arquivo alterado.</div>
        ) : (
          filteredFiles.map((file) => {
            const { fileName, dirName } = splitFilePath(file.path);
            const isSelected = selectedFile?.path === file.path;
            return (
              <div
                key={file.path}
                onClick={() => onSelectFile(file)}
                className={`flex items-center gap-1.5 px-3 py-1 text-[12px] cursor-pointer ${
                  isSelected
                    ? 'bg-[#37373d] text-white'
                    : 'hover:bg-[#2a2d2e] text-[#cccccc]'
                }`}
                title={file.path}
              >
                <FileStatusIcon status={file.status} />
                <span className="truncate font-medium">{fileName}</span>
                {dirName && (
                  <span className="truncate text-[11px] text-[#7a7a7e]">({dirName})</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
