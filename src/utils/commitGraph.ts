import type { GitCommit } from '../types/git';

export const GRAPH_COLORS = [
  '#4ea1ff', // blue (develop/main style)
  '#e69f45', // orange/amber
  '#4ec9b0', // teal/green
  '#c586c0', // purple
  '#f472b6', // pink
  '#60a5fa', // sky
  '#a3e635', // lime
];

export interface LaneSegment {
  fromLane: number;
  toLane: number;
  color: string;
}

export interface CommitGraphRow {
  commit: GitCommit;
  lane: number;
  color: string;
  /** Active lanes passing *above* the commit node (incoming from previous row) */
  incomingLanes: (string | null)[];
  /** Active lanes passing *below* the commit node (outgoing to next row) */
  outgoingLanes: (string | null)[];
  /** Connections from commit node / incoming lanes to outgoing lanes */
  segments: LaneSegment[];
  maxLaneCount: number;
}

export function buildCommitGraph(commits: GitCommit[]): CommitGraphRow[] {
  let activeLanes: (string | null)[] = [];
  const laneColors = new Map<number, string>();
  let colorSeq = 0;

  const getLaneColor = (laneIdx: number): string => {
    let c = laneColors.get(laneIdx);
    if (!c) {
      c = GRAPH_COLORS[colorSeq % GRAPH_COLORS.length];
      colorSeq++;
      laneColors.set(laneIdx, c);
    }
    return c;
  };

  const rows: CommitGraphRow[] = [];

  for (const commit of commits) {
    const incomingLanes = [...activeLanes];

    // Find all lanes waiting for this commit
    const matchingLanes: number[] = [];
    for (let i = 0; i < activeLanes.length; i++) {
      if (activeLanes[i] === commit.oid) {
        matchingLanes.push(i);
      }
    }

    let lane: number;
    if (matchingLanes.length > 0) {
      lane = matchingLanes[0];
    } else {
      // Allocate first free null slot or append
      const freeIdx = activeLanes.indexOf(null);
      if (freeIdx !== -1) {
        lane = freeIdx;
      } else {
        lane = activeLanes.length;
        activeLanes.push(commit.oid);
      }
    }

    const commitColor = getLaneColor(lane);
    const segments: LaneSegment[] = [];

    // Prepare next row's lanes
    const nextLanes = [...activeLanes];

    // Clear all duplicate lanes pointing to this commit (they merge into `lane`)
    for (const m of matchingLanes) {
      if (m !== lane) {
        nextLanes[m] = null;
      }
    }

    const [firstParent, ...otherParents] = commit.parents;

    if (firstParent) {
      // Check if another lane is already waiting for firstParent
      const existingFirstIdx = nextLanes.indexOf(firstParent);
      if (existingFirstIdx !== -1 && existingFirstIdx !== lane) {
        // Merge current lane into existing lane
        nextLanes[lane] = null;
        segments.push({
          fromLane: lane,
          toLane: existingFirstIdx,
          color: commitColor,
        });
      } else {
        nextLanes[lane] = firstParent;
        segments.push({
          fromLane: lane,
          toLane: lane,
          color: commitColor,
        });
      }
    } else {
      nextLanes[lane] = null;
    }

    // Handle secondary parents (merges)
    for (const parentOid of otherParents) {
      const existingIdx = nextLanes.indexOf(parentOid);
      if (existingIdx !== -1) {
        segments.push({
          fromLane: lane,
          toLane: existingIdx,
          color: getLaneColor(existingIdx),
        });
      } else {
        let newLane = nextLanes.indexOf(null);
        if (newLane === -1) {
          newLane = nextLanes.length;
          nextLanes.push(parentOid);
        } else {
          nextLanes[newLane] = parentOid;
        }
        const pColor = GRAPH_COLORS[(colorSeq++) % GRAPH_COLORS.length];
        laneColors.set(newLane, pColor);
        segments.push({
          fromLane: lane,
          toLane: newLane,
          color: pColor,
        });
      }
    }

    // Pass-through segments for all other active lanes
    for (let i = 0; i < activeLanes.length; i++) {
      if (i === lane) continue;
      if (matchingLanes.includes(i)) {
        // This lane merged into `lane` above/at this node
        segments.push({
          fromLane: i,
          toLane: lane,
          color: getLaneColor(i),
        });
      } else if (activeLanes[i] !== null && nextLanes[i] === activeLanes[i]) {
        segments.push({
          fromLane: i,
          toLane: i,
          color: getLaneColor(i),
        });
      }
    }

    // Trim trailing nulls
    while (nextLanes.length > 0 && nextLanes[nextLanes.length - 1] === null) {
      nextLanes.pop();
    }

    const maxLaneCount = Math.max(incomingLanes.length, nextLanes.length, lane + 1);

    rows.push({
      commit,
      lane,
      color: commitColor,
      incomingLanes,
      outgoingLanes: [...nextLanes],
      segments,
      maxLaneCount,
    });

    activeLanes = nextLanes;
  }

  return rows;
}
