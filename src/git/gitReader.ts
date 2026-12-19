import git, { TREE } from 'isomorphic-git';
import http from 'isomorphic-git/http/web';
import { createBrowserFs } from './fsAdapter';
import type {
  ChangedFile,
  GitCommit,
  GitRef,
  ReflogEntry,
  RepoSummary,
  StashEntry,
} from '../types/git';

type BrowserFs = ReturnType<typeof createBrowserFs>;

export class GitRepoReader {
  private fs: BrowserFs;
  private dir = '/';
  private cache: object = {};
  private name: string;

  constructor(handle: FileSystemDirectoryHandle) {
    this.name = handle.name;
    this.fs = createBrowserFs(handle);
  }

  async verifyIsGitRepo(): Promise<void> {
    try {
      const stat = await this.fs.promises.stat('/.git');
      if (!stat.isDirectory()) {
        throw new Error('A pasta selecionada não contém um diretório .git válido.');
      }
    } catch {
      throw new Error(
        `A pasta "${this.name}" não é um repositório Git (pasta .git não encontrada).`,
      );
    }
  }

  async loadSummary(maxCommits = 400): Promise<RepoSummary> {
    await this.verifyIsGitRepo();

    const currentBranch = await git
      .currentBranch({ fs: this.fs, dir: this.dir, fullname: false })
      .catch(() => null);

    const headOid = await git
      .resolveRef({ fs: this.fs, dir: this.dir, ref: 'HEAD' })
      .catch(() => null);

    const localBranchNames = await git.listBranches({
      fs: this.fs,
      dir: this.dir,
    });

    const remoteNames = await git
      .listRemotes({ fs: this.fs, dir: this.dir })
      .then((r) => r.map((x) => x.remote))
      .catch(() => [] as string[]);

    const branches: GitRef[] = [];
    for (const name of localBranchNames) {
      const oid = await git
        .resolveRef({ fs: this.fs, dir: this.dir, ref: `refs/heads/${name}` })
        .catch(() => null);
      if (oid) {
        branches.push({
          name,
          fullName: `refs/heads/${name}`,
          oid,
          type: 'branch',
        });
      }
    }

    const remotes: GitRef[] = [];
    for (const remote of remoteNames) {
      const remoteBranches = await git
        .listBranches({ fs: this.fs, dir: this.dir, remote })
        .catch(() => [] as string[]);
      for (const rb of remoteBranches) {
        if (rb === 'HEAD') continue;
        const fullName = `refs/remotes/${remote}/${rb}`;
        const oid = await git
          .resolveRef({ fs: this.fs, dir: this.dir, ref: fullName })
          .catch(() => null);
        if (oid) {
          remotes.push({
            name: `${remote}/${rb}`,
            fullName,
            oid,
            type: 'remote',
            remote,
          });
        }
      }
    }

    const tagNames = await git
      .listTags({ fs: this.fs, dir: this.dir })
      .catch(() => [] as string[]);
    const tags: GitRef[] = [];
    for (const tagName of tagNames) {
      const oid = await git
        .resolveRef({ fs: this.fs, dir: this.dir, ref: `refs/tags/${tagName}` })
        .catch(() => null);
      if (oid) {
        // If annotated tag, peel to commit
        let targetOid = oid;
        try {
          const obj = await git.readObject({ fs: this.fs, dir: this.dir, oid, cache: this.cache });
          if (obj.type === 'tag') {
            const parsed = obj.object as { object?: string };
            if (parsed.object) targetOid = parsed.object;
          }
        } catch {
          // ignore
        }
        tags.push({
          name: tagName,
          fullName: `refs/tags/${tagName}`,
          oid: targetOid,
          type: 'tag',
        });
      }
    }

    // Build ref map by oid
    const refsByOid = new Map<string, GitRef[]>();
    const pushRef = (r: GitRef) => {
      const list = refsByOid.get(r.oid) ?? [];
      list.push(r);
      refsByOid.set(r.oid, list);
    };
    branches.forEach(pushRef);
    remotes.forEach(pushRef);
    tags.forEach(pushRef);

    // Collect starting OIDs from all branches, remotes, and HEAD
    const seedOids = new Set<string>();
    if (headOid) seedOids.add(headOid);
    branches.forEach((b) => seedOids.add(b.oid));
    remotes.forEach((r) => seedOids.add(r.oid));

    const { commits, hasMore } = await this.walkCommits(
      Array.from(seedOids),
      refsByOid,
      maxCommits,
    );

    // Calculate ahead/behind for local branches against matching origin/<branch>
    await this.computeAheadBehind(branches, remotes);

    const stashes = await this.readStashes();
    const reflog = await this.readReflog();

    return {
      name: this.name,
      currentBranch: currentBranch ?? null,
      headOid,
      branches,
      remotes,
      tags,
      stashes,
      reflog,
      commits,
      hasMoreCommits: hasMore,
    };
  }

  async readCommitByOid(oid: string): Promise<GitCommit | null> {
    return this.readCommitSafe(oid);
  }

  private async readCommitSafe(oid: string): Promise<GitCommit | null> {
    try {
      const res = await git.readCommit({
        fs: this.fs,
        dir: this.dir,
        oid,
        cache: this.cache,
      });
      const msg = res.commit.message ?? '';
      const firstNewline = msg.indexOf('\n');
      const subject = (firstNewline === -1 ? msg : msg.slice(0, firstNewline)).trim();
      const body = firstNewline === -1 ? '' : msg.slice(firstNewline + 1).trim();

      return {
        oid: res.oid,
        message: msg,
        subject,
        body,
        author: {
          name: res.commit.author.name,
          email: res.commit.author.email,
          timestamp: res.commit.author.timestamp,
        },
        parents: res.commit.parent ?? [],
        refs: [],
      };
    } catch {
      return null;
    }
  }

  private async walkCommits(
    seedOids: string[],
    refsByOid: Map<string, GitRef[]>,
    maxCommits: number,
  ): Promise<{ commits: GitCommit[]; hasMore: boolean }> {
    const visited = new Set<string>();
    const frontier = new Map<string, GitCommit>();

    await Promise.all(
      seedOids.map(async (oid) => {
        if (!visited.has(oid)) {
          const c = await this.readCommitSafe(oid);
          if (c) frontier.set(oid, c);
        }
      }),
    );

    const result: GitCommit[] = [];

    while (frontier.size > 0 && result.length < maxCommits) {
      // Pick the commit with the highest timestamp in frontier
      let bestOid = '';
      let bestCommit: GitCommit | null = null;
      for (const [oid, commit] of frontier) {
        if (!bestCommit || commit.author.timestamp > bestCommit.author.timestamp) {
          bestOid = oid;
          bestCommit = commit;
        }
      }
      if (!bestCommit) break;

      frontier.delete(bestOid);
      if (visited.has(bestOid)) continue;
      visited.add(bestOid);

      bestCommit.refs = refsByOid.get(bestOid) ?? [];
      result.push(bestCommit);

      // Enqueue parents
      for (const parentOid of bestCommit.parents) {
        if (!visited.has(parentOid) && !frontier.has(parentOid)) {
          const parentCommit = await this.readCommitSafe(parentOid);
          if (parentCommit) {
            frontier.set(parentOid, parentCommit);
          }
        }
      }
    }

    return {
      commits: result,
      hasMore: frontier.size > 0,
    };
  }

  private async collectAncestors(startOid: string, limit = 500): Promise<Set<string>> {
    const seen = new Set<string>();
    const queue: string[] = [startOid];
    while (queue.length > 0 && seen.size < limit) {
      const oid = queue.shift()!;
      if (seen.has(oid)) continue;
      seen.add(oid);
      const c = await this.readCommitSafe(oid);
      if (c) {
        for (const p of c.parents) {
          if (!seen.has(p)) queue.push(p);
        }
      }
    }
    return seen;
  }

  private async computeAheadBehind(branches: GitRef[], remotes: GitRef[]): Promise<void> {
    const remoteMap = new Map<string, GitRef>();
    for (const r of remotes) {
      remoteMap.set(r.name, r);
    }

    for (const branch of branches) {
      const tracking = remoteMap.get(`origin/${branch.name}`);
      if (!tracking) continue;
      if (branch.oid === tracking.oid) {
        branch.ahead = 0;
        branch.behind = 0;
        continue;
      }

      const [localAnc, remoteAnc] = await Promise.all([
        this.collectAncestors(branch.oid, 300),
        this.collectAncestors(tracking.oid, 300),
      ]);

      let ahead = 0;
      for (const oid of localAnc) {
        if (!remoteAnc.has(oid)) ahead++;
      }
      let behind = 0;
      for (const oid of remoteAnc) {
        if (!localAnc.has(oid)) behind++;
      }
      branch.ahead = ahead;
      branch.behind = behind;
    }
  }

  private parseReflogLines(text: string): ReflogEntry[] {
    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    const entries: ReflogEntry[] = [];
    // Lines are chronological; reverse for UI
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      const tabIdx = line.indexOf('\t');
      const header = tabIdx === -1 ? line : line.slice(0, tabIdx);
      const message = tabIdx === -1 ? '' : line.slice(tabIdx + 1).trim();

      // Format: <oldOid> <newOid> <name> <<email>> <timestamp> <tz>
      const match = header.match(
        /^([0-9a-f]{40})\s+([0-9a-f]{40})\s+(.+?)\s+<[^>]*>\s+(\d+)\s+[+-]\d{4}$/,
      );
      if (match) {
        entries.push({
          index: lines.length - 1 - i,
          oldOid: match[1],
          newOid: match[2],
          committerName: match[3],
          timestamp: Number(match[4]),
          message,
        });
      }
    }
    return entries;
  }

  private async readStashes(): Promise<StashEntry[]> {
    try {
      const raw = (await this.fs.promises.readFile('/.git/logs/refs/stash', 'utf8')) as string;
      const parsed = this.parseReflogLines(raw);
      return parsed.map((entry, idx) => ({
        index: idx,
        oid: entry.newOid,
        message: entry.message || `stash@{${idx}}`,
        timestamp: entry.timestamp,
        authorName: entry.committerName,
      }));
    } catch {
      return [];
    }
  }

  private async readReflog(): Promise<ReflogEntry[]> {
    try {
      const raw = (await this.fs.promises.readFile('/.git/logs/HEAD', 'utf8')) as string;
      return this.parseReflogLines(raw).slice(0, 200);
    } catch {
      return [];
    }
  }

  async getChangedFiles(commit: GitCommit): Promise<ChangedFile[]> {
    const parentOid = commit.parents[0] ?? null;
    const files: ChangedFile[] = [];

    if (!parentOid) {
      // Initial commit: list all blobs in commit tree
      await git.walk({
        fs: this.fs,
        dir: this.dir,
        cache: this.cache,
        trees: [TREE({ ref: commit.oid })],
        map: async (filepath, [entry]) => {
          if (filepath === '.' || !entry) return;
          const type = await entry.type();
          if (type === 'blob') {
            files.push({ path: filepath, status: 'A' });
          }
        },
      });
      return files.sort((a, b) => a.path.localeCompare(b.path));
    }

    await git.walk({
      fs: this.fs,
      dir: this.dir,
      cache: this.cache,
      trees: [TREE({ ref: parentOid }), TREE({ ref: commit.oid })],
      map: async (filepath, [A, B]) => {
        if (filepath === '.') return;
        const aType = A ? await A.type() : null;
        const bType = B ? await B.type() : null;

        if (aType === 'tree' || bType === 'tree') {
          // If both are trees with identical oid, skip subtree!
          if (A && B && (await A.oid()) === (await B.oid())) {
            return null;
          }
          return;
        }

        const aOid = A && aType === 'blob' ? await A.oid() : null;
        const bOid = B && bType === 'blob' ? await B.oid() : null;

        if (aOid === bOid) return;

        if (!aOid && bOid) {
          files.push({ path: filepath, status: 'A' });
        } else if (aOid && !bOid) {
          files.push({ path: filepath, status: 'D' });
        } else if (aOid && bOid) {
          files.push({ path: filepath, status: 'M' });
        }
      },
    });

    return files.sort((a, b) => a.path.localeCompare(b.path));
  }

  async readBlobText(oid: string, filepath: string): Promise<string> {
    try {
      const { blob } = await git.readBlob({
        fs: this.fs,
        dir: this.dir,
        oid,
        filepath,
        cache: this.cache,
      });
      // Detect binary by checking for null bytes in first 8KB
      const sample = blob.subarray(0, 8192);
      for (let i = 0; i < sample.length; i++) {
        if (sample[i] === 0) {
          return '[Arquivo binário]';
        }
      }
      return new TextDecoder('utf-8', { fatal: false }).decode(blob);
    } catch {
      return '';
    }
  }

  async getFileDiffTexts(
    commit: GitCommit,
    filepath: string,
  ): Promise<{ oldText: string; newText: string }> {
    const parentOid = commit.parents[0] ?? null;
    const [oldText, newText] = await Promise.all([
      parentOid ? this.readBlobText(parentOid, filepath) : Promise.resolve(''),
      this.readBlobText(commit.oid, filepath),
    ]);
    return { oldText, newText };
  }

  async getOriginUrl(): Promise<string | null> {
    try {
      const val = await git.getConfig({
        fs: this.fs,
        dir: this.dir,
        path: 'remote.origin.url',
      });
      return typeof val === 'string' ? val : null;
    } catch {
      return null;
    }
  }

  async getUserIdentity(): Promise<{ name: string; email: string }> {
    const name = await git
      .getConfig({ fs: this.fs, dir: this.dir, path: 'user.name' })
      .catch(() => null);
    const email = await git
      .getConfig({ fs: this.fs, dir: this.dir, path: 'user.email' })
      .catch(() => null);
    return {
      name: typeof name === 'string' && name ? name : 'Git Viewer User',
      email: typeof email === 'string' && email ? email : 'user@local',
    };
  }

  async createBranch(name: string, startOid?: string, checkout = true): Promise<void> {
    await git.branch({
      fs: this.fs,
      dir: this.dir,
      ref: name.trim(),
      object: startOid,
      checkout,
    });
  }

  async createTag(name: string, targetOid: string, message?: string): Promise<void> {
    const trimmedMsg = message?.trim();
    if (trimmedMsg) {
      const tagger = await this.getUserIdentity();
      await git.annotatedTag({
        fs: this.fs,
        dir: this.dir,
        ref: name.trim(),
        object: targetOid,
        message: trimmedMsg,
        tagger,
      });
    } else {
      await git.tag({
        fs: this.fs,
        dir: this.dir,
        ref: name.trim(),
        object: targetOid,
      });
    }
  }

  async checkoutBranch(branchName: string): Promise<void> {
    await git.checkout({
      fs: this.fs,
      dir: this.dir,
      ref: branchName,
    });
  }

  async mergeBranch(ours: string, theirs: string): Promise<void> {
    const author = await this.getUserIdentity();
    await git.merge({
      fs: this.fs,
      dir: this.dir,
      ours,
      theirs,
      author,
    });
  }

  async pullHttps(url: string, username: string, token: string): Promise<void> {
    const author = await this.getUserIdentity();
    await git.pull({
      fs: this.fs,
      http,
      dir: this.dir,
      url: url.trim(),
      singleBranch: true,
      author,
      onAuth: () => ({
        username: username.trim() || 'oauth2',
        password: token.trim(),
      }),
    });
  }

  async pushHttps(
    url: string,
    username: string,
    token: string,
    ref?: string,
  ): Promise<void> {
    await git.push({
      fs: this.fs,
      http,
      dir: this.dir,
      url: url.trim(),
      ref,
      onAuth: () => ({
        username: username.trim() || 'oauth2',
        password: token.trim(),
      }),
    });
  }
}

export function sshToHttpsUrl(remoteUrl: string | null): string {
  if (!remoteUrl) return '';
  if (remoteUrl.startsWith('http://') || remoteUrl.startsWith('https://')) {
    return remoteUrl;
  }
  // git@host:group/repo.git -> https://host/group/repo.git
  const scpMatch = remoteUrl.match(/^[^@]+@([^:]+):(.+)$/);
  if (scpMatch) {
    return `https://${scpMatch[1]}/${scpMatch[2]}`;
  }
  // ssh://git@host(:port)?/group/repo.git -> https://host/group/repo.git
  const sshMatch = remoteUrl.match(/^ssh:\/\/[^@]+@([^/:]+)(?::\d+)?\/(.+)$/);
  if (sshMatch) {
    return `https://${sshMatch[1]}/${sshMatch[2]}`;
  }
  return remoteUrl;
}
