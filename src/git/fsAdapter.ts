type FsError = Error & { code?: string };

function makeFsError(code: string, message: string): FsError {
  const err = new Error(message) as FsError;
  err.code = code;
  return err;
}

function normalizeParts(filepath: string): string[] {
  return filepath
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p !== '' && p !== '.');
}

interface StatResult {
  type: 'file' | 'dir';
  mode: number;
  size: number;
  ino: number;
  mtimeMs: number;
  ctimeMs: number;
  isFile: () => boolean;
  isDirectory: () => boolean;
  isSymbolicLink: () => boolean;
}

function createStat(kind: 'file' | 'dir', size = 0, mtimeMs = 0): StatResult {
  return {
    type: kind,
    mode: kind === 'dir' ? 0o40755 : 0o100644,
    size,
    ino: 0,
    mtimeMs,
    ctimeMs: mtimeMs,
    isFile: () => kind === 'file',
    isDirectory: () => kind === 'dir',
    isSymbolicLink: () => false,
  };
}

/**
 * Creates a read/write `fs.promises`-compatible adapter for isomorphic-git
 * backed by a browser FileSystemDirectoryHandle.
 */
export function createBrowserFs(rootHandle: FileSystemDirectoryHandle) {
  const dirCache = new Map<string, FileSystemDirectoryHandle>();
  dirCache.set('', rootHandle);

  async function resolveDir(
    parts: string[],
    create = false,
  ): Promise<FileSystemDirectoryHandle> {
    const key = parts.join('/');
    const cached = dirCache.get(key);
    if (cached) return cached;

    let current = rootHandle;
    let built = '';
    for (const part of parts) {
      built = built ? `${built}/${part}` : part;
      const hit = dirCache.get(built);
      if (hit) {
        current = hit;
      } else {
        try {
          current = await current.getDirectoryHandle(part, { create });
          dirCache.set(built, current);
        } catch (err) {
          const domErr = err as DOMException;
          if (domErr?.name === 'NotFoundError') {
            throw makeFsError('ENOENT', `ENOENT: no such directory '${built}'`);
          }
          if (domErr?.name === 'TypeMismatchError') {
            throw makeFsError('ENOTDIR', `ENOTDIR: not a directory '${built}'`);
          }
          throw err;
        }
      }
    }
    return current;
  }

  async function getHandle(
    filepath: string,
  ): Promise<
    | { kind: 'dir'; handle: FileSystemDirectoryHandle }
    | { kind: 'file'; handle: FileSystemFileHandle }
  > {
    const parts = normalizeParts(filepath);
    if (parts.length === 0) {
      return { kind: 'dir', handle: rootHandle };
    }
    const parentParts = parts.slice(0, -1);
    const name = parts[parts.length - 1];
    const parent = await resolveDir(parentParts);

    try {
      const fileHandle = await parent.getFileHandle(name);
      return { kind: 'file', handle: fileHandle };
    } catch (fileErr) {
      const domErr = fileErr as DOMException;
      if (domErr?.name === 'TypeMismatchError') {
        const dirHandle = await parent.getDirectoryHandle(name);
        dirCache.set(parts.join('/'), dirHandle);
        return { kind: 'dir', handle: dirHandle };
      }
      if (domErr?.name === 'NotFoundError') {
        throw makeFsError('ENOENT', `ENOENT: no such file or directory '${filepath}'`);
      }
      throw fileErr;
    }
  }

  const promises = {
    async readFile(
      filepath: string,
      options?: { encoding?: string } | string,
    ): Promise<Uint8Array | string> {
      const parts = normalizeParts(filepath);
      if (parts.length === 0) {
        throw makeFsError('EISDIR', `EISDIR: illegal operation on a directory '${filepath}'`);
      }
      const parent = await resolveDir(parts.slice(0, -1));
      const name = parts[parts.length - 1];
      let fileHandle: FileSystemFileHandle;
      try {
        fileHandle = await parent.getFileHandle(name);
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotFoundError') {
          throw makeFsError('ENOENT', `ENOENT: no such file '${filepath}'`);
        }
        if (domErr?.name === 'TypeMismatchError') {
          throw makeFsError('EISDIR', `EISDIR: illegal operation on a directory '${filepath}'`);
        }
        throw err;
      }

      const file = await fileHandle.getFile();
      const encoding = typeof options === 'string' ? options : options?.encoding;
      if (encoding === 'utf8' || encoding === 'utf-8') {
        return await file.text();
      }
      const buf = await file.arrayBuffer();
      return new Uint8Array(buf);
    },

    async writeFile(
      filepath: string,
      data: Uint8Array | string,
      _options?: unknown,
    ): Promise<void> {
      const parts = normalizeParts(filepath);
      if (parts.length === 0) {
        throw makeFsError('EISDIR', `EISDIR: illegal operation on a directory '${filepath}'`);
      }
      const parent = await resolveDir(parts.slice(0, -1), true);
      const name = parts[parts.length - 1];
      const fileHandle = await parent.getFileHandle(name, { create: true });
      const writable = await fileHandle.createWritable();
      try {
        if (typeof data === 'string') {
          await writable.write(data);
        } else {
          // Copy into a clean ArrayBuffer-backed Uint8Array for FileSystemWritableFileStream
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          await writable.write(copy);
        }
      } finally {
        await writable.close();
      }
    },

    async unlink(filepath: string): Promise<void> {
      const parts = normalizeParts(filepath);
      if (parts.length === 0) return;
      const parent = await resolveDir(parts.slice(0, -1));
      const name = parts[parts.length - 1];
      try {
        await parent.removeEntry(name);
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotFoundError') {
          throw makeFsError('ENOENT', `ENOENT: no such file '${filepath}'`);
        }
        throw err;
      }
    },

    async mkdir(filepath: string, options?: { recursive?: boolean }): Promise<void> {
      const parts = normalizeParts(filepath);
      if (parts.length === 0) return;
      if (options?.recursive) {
        await resolveDir(parts, true);
        return;
      }
      const parent = await resolveDir(parts.slice(0, -1));
      const name = parts[parts.length - 1];
      try {
        const dir = await parent.getDirectoryHandle(name, { create: true });
        dirCache.set(parts.join('/'), dir);
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotFoundError') {
          throw makeFsError('ENOENT', `ENOENT: no such directory '${filepath}'`);
        }
        throw err;
      }
    },

    async rmdir(filepath: string): Promise<void> {
      const parts = normalizeParts(filepath);
      if (parts.length === 0) return;
      const parent = await resolveDir(parts.slice(0, -1));
      const name = parts[parts.length - 1];
      try {
        await parent.removeEntry(name, { recursive: true });
        const prefix = parts.join('/');
        for (const k of dirCache.keys()) {
          if (k === prefix || k.startsWith(`${prefix}/`)) {
            dirCache.delete(k);
          }
        }
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotFoundError') {
          throw makeFsError('ENOENT', `ENOENT: no such directory '${filepath}'`);
        }
        throw err;
      }
    },

    async readdir(filepath: string): Promise<string[]> {
      const parts = normalizeParts(filepath);
      const dir = await resolveDir(parts);
      const entries: string[] = [];
      for await (const key of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
        entries.push(key);
      }
      return entries;
    },

    async stat(filepath: string): Promise<StatResult> {
      const res = await getHandle(filepath);
      if (res.kind === 'dir') {
        return createStat('dir');
      }
      const file = await res.handle.getFile();
      return createStat('file', file.size, file.lastModified);
    },

    async lstat(filepath: string): Promise<StatResult> {
      return promises.stat(filepath);
    },

    async readlink(): Promise<string> {
      throw makeFsError('EINVAL', 'Symlinks are not supported in browser File System Access API');
    },

    async symlink(): Promise<void> {
      throw makeFsError('EINVAL', 'Symlinks are not supported in browser File System Access API');
    },
  };

  return { promises };
}
