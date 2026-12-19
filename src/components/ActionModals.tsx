import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { GitCommit, GitRef } from '../types/git';

export type ModalKind = 'add-branch' | 'add-tag' | 'merge' | 'rebase' | 'pull' | 'push' | null;

interface ActionModalsProps {
  kind: ModalKind;
  currentBranch: string | null;
  selectedCommit: GitCommit | null;
  branches: GitRef[];
  remotes: GitRef[];
  defaultHttpsUrl: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onAddBranch: (name: string, startOid: string | undefined, checkout: boolean) => void;
  onAddTag: (name: string, targetOid: string, message: string) => void;
  onMerge: (theirs: string) => void;
  onRebase?: (onto: string) => void;
  onPull: (url: string, username: string, token: string) => void;
  onPush: (url: string, username: string, token: string) => void;
}

export function ActionModals({
  kind,
  currentBranch,
  selectedCommit,
  branches,
  remotes,
  defaultHttpsUrl,
  busy,
  error,
  onClose,
  onAddBranch,
  onAddTag,
  onMerge,
  onRebase,
  onPull,
  onPush,
}: ActionModalsProps) {
  const [branchName, setBranchName] = useState('');
  const [checkoutAfter, setCheckoutAfter] = useState(true);

  const [tagName, setTagName] = useState('');
  const [tagMessage, setTagMessage] = useState('');

  const [mergeSource, setMergeSource] = useState('');

  const [remoteUrl, setRemoteUrl] = useState('');
  const [username, setUsername] = useState(() => localStorage.getItem('gv_gitUser') || 'oauth2');
  const [token, setToken] = useState(() => localStorage.getItem('gv_gitToken') || '');

  useEffect(() => {
    if (!kind) return;
    setBranchName('');
    setCheckoutAfter(true);
    setTagName('');
    setTagMessage('');
    setRemoteUrl(defaultHttpsUrl);
    const otherBranches = branches
      .map((b) => b.name)
      .filter((n) => n !== currentBranch);
    const allMergeCandidates = [
      ...otherBranches,
      ...remotes.map((r) => r.name),
    ];
    setMergeSource(allMergeCandidates[0] ?? '');
  }, [kind, defaultHttpsUrl, branches, remotes, currentBranch]);

  if (!kind) return null;

  const targetCommitLabel = selectedCommit
    ? `${selectedCommit.oid.slice(0, 7)} — ${selectedCommit.subject}`
    : currentBranch || 'HEAD';

  const handleSaveCreds = (u: string, t: string) => {
    localStorage.setItem('gv_gitUser', u);
    localStorage.setItem('gv_gitToken', t);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#252526] border border-[#3c3c3e] rounded-md shadow-2xl overflow-hidden text-[12px]">
        {/* Header */}
        <div className="h-9 px-3 bg-[#1e1e1f] border-b border-[#2d2d30] flex items-center justify-between">
          <span className="font-semibold text-white">
            {kind === 'add-branch' && 'Criar Nova Branch'}
            {kind === 'add-tag' && 'Criar Nova Tag'}
            {kind === 'merge' && `Merge em "${currentBranch || 'HEAD'}"`}
            {kind === 'rebase' && `Rebase "${currentBranch || 'HEAD'}" em`}
            {kind === 'pull' && 'Pull (HTTPS + Token)'}
            {kind === 'push' && 'Push (HTTPS + Token)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#858585] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {error && (
            <div className="p-2 rounded bg-[#5a1d1d] border border-[#be1100] text-white text-[11px] whitespace-pre-wrap">
              {error}
            </div>
          )}

          {kind === 'add-branch' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!branchName.trim()) return;
                onAddBranch(branchName, selectedCommit?.oid, checkoutAfter);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[#9d9da0] mb-1">Commit base</label>
                <div className="px-2.5 py-1.5 rounded bg-[#1b1b1c] border border-[#3c3c3e] text-[#cccccc] truncate font-mono text-[11px]">
                  {targetCommitLabel}
                </div>
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">Nome da branch</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="ex: feat/minha-feature"
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <label className="flex items-center gap-2 text-[#cccccc] cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkoutAfter}
                  onChange={(e) => setCheckoutAfter(e.target.checked)}
                />
                <span>Fazer checkout após criar</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[#323234] hover:bg-[#3c3c3e] text-[#cccccc] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || !branchName.trim()}
                  className="px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Criando...' : 'Criar Branch'}
                </button>
              </div>
            </form>
          )}

          {kind === 'add-tag' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tagName.trim() || !selectedCommit) return;
                onAddTag(tagName, selectedCommit.oid, tagMessage);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[#9d9da0] mb-1">Commit alvo</label>
                <div className="px-2.5 py-1.5 rounded bg-[#1b1b1c] border border-[#3c3c3e] text-[#cccccc] truncate font-mono text-[11px]">
                  {targetCommitLabel}
                </div>
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">Nome da tag</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  placeholder="ex: v1.0.0"
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">Mensagem (opcional)</label>
                <textarea
                  rows={2}
                  value={tagMessage}
                  onChange={(e) => setTagMessage(e.target.value)}
                  placeholder="Se preenchido, cria uma annotated tag"
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[#323234] hover:bg-[#3c3c3e] text-[#cccccc] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || !tagName.trim() || !selectedCommit}
                  className="px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Criando...' : 'Criar Tag'}
                </button>
              </div>
            </form>
          )}

          {(kind === 'merge' || kind === 'rebase') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!mergeSource) return;
                if (kind === 'merge') onMerge(mergeSource);
                else onRebase?.(mergeSource);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[#9d9da0] mb-1">
                  {kind === 'merge' ? 'Mesclar' : 'Fazer rebase de'} (<strong className="text-white">{currentBranch}</strong>){kind === 'rebase' ? ' sobre:' : ' a partir de:'}
                </label>
                <select
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                >
                  {branches
                    .filter((b) => b.name !== currentBranch)
                    .map((b) => (
                      <option key={b.fullName} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  {remotes.map((r) => (
                    <option key={r.fullName} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[#323234] hover:bg-[#3c3c3e] text-[#cccccc] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || !mergeSource || !currentBranch}
                  className="px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? kind === 'merge'
                      ? 'Mesclando...'
                      : 'Aplicando Rebase...'
                    : kind === 'merge'
                      ? 'Executar Merge'
                      : 'Executar Rebase'}
                </button>
              </div>
            </form>
          )}

          {(kind === 'pull' || kind === 'push') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveCreds(username, token);
                if (kind === 'pull') onPull(remoteUrl, username, token);
                else onPush(remoteUrl, username, token);
              }}
              className="space-y-3"
            >
              <div className="p-2 rounded bg-[#1e1e1f] border border-[#2d2d30] text-[11px] text-[#9d9da0]">
                No navegador, o {kind === 'pull' ? 'Pull' : 'Push'} usa HTTPS + Token e exige que o servidor Git (ex: GitLab/GitHub) permita CORS nos endpoints Git.
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">URL HTTPS do repositório</label>
                <input
                  type="url"
                  required
                  value={remoteUrl}
                  onChange={(e) => setRemoteUrl(e.target.value)}
                  placeholder="https://gitlab.sefaz.al.gov.br/grupo/repo.git"
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">Usuário</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="oauth2 ou seu usuário"
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <div>
                <label className="block text-[#9d9da0] mb-1">Personal Access Token</label>
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="glpat-... ou ghp_..."
                  className="w-full px-2.5 py-1.5 rounded bg-[#141415] border border-[#3c3c3e] text-white focus:outline-none focus:border-[#4ea1ff]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[#323234] hover:bg-[#3c3c3e] text-[#cccccc] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || !remoteUrl.trim()}
                  className="px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? kind === 'pull'
                      ? 'Fazendo Pull...'
                      : 'Fazendo Push...'
                    : kind === 'pull'
                      ? 'Pull'
                      : 'Push'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
