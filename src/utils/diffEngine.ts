import { diffLines, diffWordsWithSpace } from 'diff';

export interface WordSpan {
  text: string;
  changed: boolean;
}

export interface DiffRow {
  type: 'context' | 'add' | 'remove' | 'modify';
  hunkId?: number;
  hunkKind?: 'add' | 'remove' | 'modify';
  leftLine?: number;
  leftText?: string;
  leftSpans?: WordSpan[];
  rightLine?: number;
  rightText?: string;
  rightSpans?: WordSpan[];
}

export type DiffChunk =
  | { kind: 'rows'; rows: DiffRow[] }
  | { kind: 'collapsed'; id: string; rows: DiffRow[] };

export interface ComputedDiff {
  chunks: DiffChunk[];
  addedCount: number;
  removedCount: number;
}

export function computeSideBySideDiff(
  oldText: string,
  newText: string,
  options: { ignoreWhitespace?: boolean; contextLines?: number } = {},
): ComputedDiff {
  const { ignoreWhitespace = false, contextLines = 3 } = options;

  const parts = diffLines(oldText, newText, {
    ignoreWhitespace,
    newlineIsToken: false,
  });

  const allRows: DiffRow[] = [];
  let leftLine = 1;
  let rightLine = 1;
  let addedCount = 0;
  let removedCount = 0;
  let hunkSeq = 0;

  let i = 0;
  while (i < parts.length) {
    const part = parts[i];
    const lines = splitLinesClean(part.value);

    if (!part.added && !part.removed) {
      for (const line of lines) {
        allRows.push({
          type: 'context',
          leftLine: leftLine++,
          leftText: line,
          rightLine: rightLine++,
          rightText: line,
        });
      }
      i++;
      continue;
    }

    // Check if a removed block is immediately followed by an added block -> pair them side-by-side
    if (part.removed && i + 1 < parts.length && parts[i + 1].added) {
      const removedLines = lines;
      const addedLines = splitLinesClean(parts[i + 1].value);
      removedCount += removedLines.length;
      addedCount += addedLines.length;
      const hunkId = ++hunkSeq;

      const maxLen = Math.max(removedLines.length, addedLines.length);
      for (let k = 0; k < maxLen; k++) {
        const hasLeft = k < removedLines.length;
        const hasRight = k < addedLines.length;

        if (hasLeft && hasRight) {
          const wordDiff = diffWordsWithSpace(removedLines[k], addedLines[k]);
          const leftSpans: WordSpan[] = [];
          const rightSpans: WordSpan[] = [];
          for (const w of wordDiff) {
            if (w.removed) {
              leftSpans.push({ text: w.value, changed: true });
            } else if (w.added) {
              rightSpans.push({ text: w.value, changed: true });
            } else {
              leftSpans.push({ text: w.value, changed: false });
              rightSpans.push({ text: w.value, changed: false });
            }
          }
          allRows.push({
            type: 'modify',
            hunkId,
            hunkKind: 'modify',
            leftLine: leftLine++,
            leftText: removedLines[k],
            leftSpans,
            rightLine: rightLine++,
            rightText: addedLines[k],
            rightSpans,
          });
        } else if (hasLeft) {
          allRows.push({
            type: 'remove',
            hunkId,
            hunkKind: 'modify',
            leftLine: leftLine++,
            leftText: removedLines[k],
          });
        } else {
          allRows.push({
            type: 'add',
            hunkId,
            hunkKind: 'modify',
            rightLine: rightLine++,
            rightText: addedLines[k],
          });
        }
      }
      i += 2;
      continue;
    }

    if (part.removed) {
      removedCount += lines.length;
      const hunkId = ++hunkSeq;
      for (const line of lines) {
        allRows.push({
          type: 'remove',
          hunkId,
          hunkKind: 'remove',
          leftLine: leftLine++,
          leftText: line,
        });
      }
    } else if (part.added) {
      addedCount += lines.length;
      const hunkId = ++hunkSeq;
      for (const line of lines) {
        allRows.push({
          type: 'add',
          hunkId,
          hunkKind: 'add',
          rightLine: rightLine++,
          rightText: line,
        });
      }
    }
    i++;
  }

  // Collapse long unchanged context runs
  const chunks = collapseContextRows(allRows, contextLines);
  return { chunks, addedCount, removedCount };
}

function splitLinesClean(value: string): string[] {
  if (!value) return [];
  const lines = value.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function collapseContextRows(rows: DiffRow[], context: number): DiffChunk[] {
  if (rows.length === 0) return [];

  // Mark which rows are visible (within `context` of any non-context row)
  const visible = new Array<boolean>(rows.length).fill(false);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].type !== 'context') {
      const start = Math.max(0, i - context);
      const end = Math.min(rows.length - 1, i + context);
      for (let j = start; j <= end; j++) {
        visible[j] = true;
      }
    }
  }

  // If no changes at all, show first 20 lines and collapse the rest
  const hasAnyChange = rows.some((r) => r.type !== 'context');
  if (!hasAnyChange) {
    for (let i = 0; i < Math.min(20, rows.length); i++) {
      visible[i] = true;
    }
  }

  const chunks: DiffChunk[] = [];
  let idx = 0;
  let chunkCounter = 0;

  while (idx < rows.length) {
    const isVis = visible[idx];
    const group: DiffRow[] = [];
    while (idx < rows.length && visible[idx] === isVis) {
      group.push(rows[idx]);
      idx++;
    }

    if (isVis || group.length <= 3) {
      // Don't bother collapsing 1-3 lines
      const prev = chunks[chunks.length - 1];
      if (prev && prev.kind === 'rows') {
        prev.rows.push(...group);
      } else {
        chunks.push({ kind: 'rows', rows: group });
      }
    } else {
      chunks.push({
        kind: 'collapsed',
        id: `collapsed-${chunkCounter++}`,
        rows: group,
      });
    }
  }

  return chunks;
}
