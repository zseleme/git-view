export type RefKind = 'branch' | 'remote' | 'tag' | 'head';

export interface GitRef {
  name: string;
  fullName: string;
  oid: string;
  type: RefKind;
  remote?: string;
  ahead?: number;
  behind?: number;
}

export interface GitAuthor {
  name: string;
  email: string;
  timestamp: number; // unix seconds
}

export interface GitCommit {
  oid: string;
  message: string;
  subject: string;
  body: string;
  author: GitAuthor;
  parents: string[];
  refs: GitRef[];
}

export type FileChangeStatus = 'A' | 'M' | 'D' | 'R';

export interface ChangedFile {
  path: string;
  oldPath?: string;
  status: FileChangeStatus;
}

export interface StashEntry {
  index: number;
  oid: string;
  message: string;
  timestamp: number;
  authorName: string;
}

export interface ReflogEntry {
  index: number;
  oldOid: string;
  newOid: string;
  message: string;
  timestamp: number;
  committerName: string;
}

export interface RepoSummary {
  name: string;
  currentBranch: string | null;
  headOid: string | null;
  branches: GitRef[];
  remotes: GitRef[];
  tags: GitRef[];
  stashes: StashEntry[];
  reflog: ReflogEntry[];
  commits: GitCommit[];
  hasMoreCommits: boolean;
}

export interface RecentRepo {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  lastOpened: number;
}
