import { invoke } from '@tauri-apps/api/core';
import type { ChangedFile, GitCommit, RepoSummary } from '../types/git';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface RecentDesktopRepo {
  path: string;
  name: string;
  lastOpened: number;
}

const DESKTOP_RECENTS_KEY = 'gv_desktop_recents';

export function listDesktopRecents(): RecentDesktopRepo[] {
  try {
    const raw = localStorage.getItem(DESKTOP_RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentDesktopRepo[];
    return parsed.sort((a, b) => b.lastOpened - a.lastOpened).slice(0, 12);
  } catch {
    return [];
  }
}

export function saveDesktopRecent(path: string, name: string): RecentDesktopRepo[] {
  const existing = listDesktopRecents().filter((r) => r.path !== path);
  const next = [{ path, name, lastOpened: Date.now() }, ...existing].slice(0, 12);
  localStorage.setItem(DESKTOP_RECENTS_KEY, JSON.stringify(next));
  return next;
}

export function removeDesktopRecent(path: string): RecentDesktopRepo[] {
  const next = listDesktopRecents().filter((r) => r.path !== path);
  localStorage.setItem(DESKTOP_RECENTS_KEY, JSON.stringify(next));
  return next;
}

export class TauriGitRepo {
  public readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  async loadSummary(maxCommits = 400): Promise<RepoSummary> {
    return invoke<RepoSummary>('load_repo_summary', {
      repoPath: this.path,
      maxCommits,
    });
  }

  async readCommitByOid(oid: string): Promise<GitCommit | null> {
    try {
      return await invoke<GitCommit>('get_commit_details', {
        repoPath: this.path,
        oid,
      });
    } catch {
      return null;
    }
  }

  async getChangedFiles(commit: GitCommit): Promise<ChangedFile[]> {
    return invoke<ChangedFile[]>('get_changed_files', {
      repoPath: this.path,
      oid: commit.oid,
    });
  }

  async getFileDiffTexts(
    commit: GitCommit,
    filePath: string,
  ): Promise<{ oldText: string; newText: string }> {
    return invoke<{ oldText: string; newText: string }>('get_file_diff_texts', {
      repoPath: this.path,
      oid: commit.oid,
      filePath,
    });
  }

  async createBranch(name: string, startOid?: string, checkout = true): Promise<void> {
    await invoke('git_create_branch', {
      repoPath: this.path,
      name: name.trim(),
      startOid: startOid ?? null,
      checkout,
    });
  }

  async createTag(name: string, targetOid: string, message?: string): Promise<void> {
    await invoke('git_create_tag', {
      repoPath: this.path,
      name: name.trim(),
      targetOid,
      message: message ?? null,
    });
  }

  async checkoutBranch(branchName: string): Promise<void> {
    await invoke('git_checkout', {
      repoPath: this.path,
      branchName,
    });
  }

  async mergeBranch(branchName: string): Promise<void> {
    await invoke('git_merge', {
      repoPath: this.path,
      branchName,
    });
  }

  async pullNative(): Promise<string> {
    return invoke<string>('git_pull', { repoPath: this.path });
  }

  async pushNative(): Promise<string> {
    return invoke<string>('git_push', { repoPath: this.path });
  }

  async rebaseNative(onto: string): Promise<string> {
    return invoke<string>('git_rebase', { repoPath: this.path, onto });
  }

  async cherryPickNative(oid: string): Promise<string> {
    return invoke<string>('git_cherry_pick', { repoPath: this.path, oid });
  }

  async revertNative(oid: string): Promise<string> {
    return invoke<string>('git_revert', { repoPath: this.path, oid });
  }
}
