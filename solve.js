// solve.js — a fast drop-in for makefun-diff 1.0.0.
//
// Same answers, less work. The reference walks its edit search with a fresh
// heap object per step; this module does the same search over flat integer
// arrays instead: every distinct line is interned to one small id, the greedy
// search keeps its furthest-reach table in Int32Arrays, and the walk back
// replays the search's own choices (a deletion wins a tie, a step past either
// text's end is never a candidate, equal runs are always followed to their
// end), so the script it returns is the reference's script, line for line.
//
// Kinds of run: 0 = a kept line, 1 = a deleted line, 2 = an inserted line.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

/** Cut a text into its lines, each keeping its "\n" except a last bare line. */
function splitLines(text) {
  const lines = [];
  let start = 0;
  for (;;) {
    const cut = text.indexOf('\n', start);
    if (cut === -1) break;
    lines.push(text.slice(start, cut + 1));
    start = cut + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

/** Map each line to the id its text shares with the other text's equal lines. */
function internInto(lines, table) {
  const ids = new Int32Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let id = table.get(line);
    if (id === undefined) {
      id = table.size;
      table.set(line, id);
    }
    ids[i] = id;
  }
  return ids;
}

/**
 * The merged runs of the shortest edit script turning a into b, both trimmed
 * middles as id arrays. The forward pass is the reference's greedy search:
 * for each depth d and each diagonal k it keeps the furthest x reached, takes
 * the deletion when a deletion and an insertion land on the same x, refuses a
 * step past either end, and follows every equal run to its end. The trace of
 * one V row per depth is kept so the walk back can replay those choices.
 */
function middleRuns(a, b) {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m === 0 ? [] : [{ kind: 2, count: m }];
  if (m === 0) return [{ kind: 1, count: n }];

  const maxD = n + m;
  const off = maxD + 1;
  const width = 2 * maxD + 3;
  let prev = new Int32Array(width).fill(-1);
  let cur = new Int32Array(width).fill(-1);
  const trace = [];

  // Depth 0: the opening equal run.
  let x = 0;
  while (x < n && x < m && a[x] === b[x]) x++;
  prev[off] = x;
  trace.push(prev.slice(off, off + 1));
  if (x >= n && x >= m) return [{ kind: 0, count: x }];

  let foundD = -1;
  let foundK = 0;
  outer: for (let d = 1; d <= maxD; d++) {
    // Only the window this depth writes can hold stale values from the
    // buffer's earlier use; the rest is -1 from creation, as the search needs.
    cur.fill(-1, off - d, off + d + 1);
    for (let k = -d; k <= d; k += 2) {
      const xp = prev[off + k - 1];
      const xq = prev[off + k + 1];
      const delOk = xp >= 0 && xp < n;
      const insOk = xq >= 0 && xq - k <= m;
      if (!delOk && !insOk) continue;
      const xDel = delOk ? xp + 1 : -1;
      const xIns = insOk ? xq : -1;
      let xx = xDel >= xIns ? xDel : xIns;
      let yy = xx - k;
      while (xx < n && yy < m && a[xx] === b[yy]) {
        xx++;
        yy++;
      }
      cur[off + k] = xx;
      if (xx >= n && yy >= m) {
        foundD = d;
        foundK = k;
        break outer;
      }
    }
    trace.push(cur.slice(off - d, off + d + 1));
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  if (foundD < 0) throw new Error('diff-speed: the search ended without reaching both ends');

  // Walk back from (n, m), replaying the forward pass's choices depth by depth.
  const at = (row, dd, k) => {
    const j = k + dd;
    return j < 0 || j >= row.length ? -1 : row[j];
  };
  const steps = [];
  let xx = n;
  let yy = m;
  let kk = foundK;
  for (let d = foundD; d >= 1; d--) {
    const row = trace[d - 1];
    const xp = at(row, d - 1, kk - 1);
    const xq = at(row, d - 1, kk + 1);
    const delOk = xp >= 0 && xp < n;
    const insOk = xq >= 0 && xq - kk <= m;
    const xDel = delOk ? xp + 1 : -1;
    const xIns = insOk ? xq : -1;
    if (xDel >= xIns) {
      while (xx > xp + 1) {
        steps.push(0);
        xx--;
        yy--;
      }
      steps.push(1);
      xx--;
      kk--;
    } else {
      while (xx > xq) {
        steps.push(0);
        xx--;
        yy--;
      }
      steps.push(2);
      yy--;
      kk++;
    }
  }
  while (xx > 0) {
    steps.push(0);
    xx--;
    yy--;
  }

  const runs = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const kind = steps[i];
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.count++;
    else runs.push({ kind, count: 1 });
  }
  return runs;
}

/** One patch line: its op, the line, and a "%" line when the line had no "\n". */
function emitLine(op, line) {
  return line.charCodeAt(line.length - 1) === 10 ? op + line : op + line + '\n%\n';
}

/** The reference's patch of the two texts, from their lines and their ids. */
function buildPatch(aLines, bLines, aIds, bIds) {
  const n = aLines.length;
  const m = bLines.length;
  let prefix = 0;
  while (prefix < n && prefix < m && aIds[prefix] === bIds[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && aIds[n - 1 - suffix] === bIds[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: 0, count: prefix });
  for (const r of middleRuns(aIds.subarray(prefix, n - suffix), bIds.subarray(prefix, m - suffix))) runs.push(r);
  if (suffix > 0) runs.push({ kind: 0, count: suffix });

  // Each change run: consecutive deletions and insertions between kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === 0) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === 1) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // Hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(emitLine('=', aLines[at]));
      for (let i = 0; i < c.dels; i++) out.push(emitLine('-', aLines[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(emitLine('+', bLines[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(emitLine('=', aLines[at]));
  }
  return out.join('');
}

/** makefun-diff 1.0.0's answer for one case's input { old, new }. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('diff-speed: the input is { old, new }, two strings');
  }
  const aLines = splitLines(input.old);
  const bLines = splitLines(input.new);
  const table = new Map();
  const aIds = internInto(aLines, table);
  const bIds = internInto(bLines, table);
  return buildPatch(aLines, bLines, aIds, bIds);
}
