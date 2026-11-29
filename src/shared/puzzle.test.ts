// Unit tests for the daily puzzle (run: npm run test:unit). No Reddit needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPuzzle, check, rotated, pctOf, shareText, solveExact, type Puzzle, type Cell } from './puzzle.ts';

const days = (n: number, from = Date.UTC(2026, 11, 1)) => Array.from({ length: n }, (_, i) => new Date(from + i * 86400000).toISOString().slice(0, 10));

// Exact optimum: enumerate all 2^12 item subsets within weight and cell budget, best value first, and test whether
// the subset physically packs (backtracking over the first empty cell, every rotation). The game solver tries only
// the first fitting position per item, so it can under-report the best score.
function variantsOf(cells: Cell[]): Cell[][] {
  const seen = new Set<string>(); const out: Cell[][] = [];
  for (let r = 0; r < 4; r++) { const c = rotated(cells, r); const k = JSON.stringify([...c].sort()); if (!seen.has(k)) { seen.add(k); out.push(c); } }
  return out;
}
function packs(p: Puzzle, shapes: Cell[][][]): boolean {
  const grid = Array.from({ length: p.h }, () => Array<boolean>(p.w).fill(false));
  const used = shapes.map(() => false);
  const free = p.w * p.h - shapes.reduce((s, v) => s + v[0]!.length, 0);
  const go = (skips: number): boolean => {
    if (used.every(Boolean)) return true;
    let cx = -1, cy = -1;
    outer: for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (!grid[y]![x]) { cx = x; cy = y; break outer; }
    if (cx < 0) return false;
    for (let i = 0; i < shapes.length; i++) if (!used[i]) for (const v of shapes[i]!) {
      // anchor the shape's first cell (top-most, then left-most) on the first empty cell
      const [ax, ay] = [...v].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]!;
      const ok = v.every(([x, y]) => { const X = cx + x - ax, Y = cy + y - ay; return X >= 0 && Y >= 0 && X < p.w && Y < p.h && !grid[Y]![X]; });
      if (!ok) continue;
      for (const [x, y] of v) grid[cy + y - ay]![cx + x - ax] = true; used[i] = true;
      if (go(skips)) return true;
      for (const [x, y] of v) grid[cy + y - ay]![cx + x - ax] = false; used[i] = false;
    }
    if (skips < free) { grid[cy]![cx] = true; const r = go(skips + 1); grid[cy]![cx] = false; return r; } // leave this cell empty
    return false;
  };
  return go(0);
}
function exactBest(p: Puzzle): number {
  const n = p.items.length; const cands: { v: number; mask: number }[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    let kg = 0, v = 0, cells = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { kg += p.items[i]!.kg; v += p.items[i]!.value; cells += p.items[i]!.cells.length; }
    if (Math.round(kg * 10) / 10 <= p.limit && cells <= p.w * p.h) cands.push({ v, mask });
  }
  cands.sort((a, b) => b.v - a.v);
  for (const c of cands) {
    const shapes = p.items.filter((_, i) => c.mask & (1 << i)).map((it) => variantsOf(it.cells));
    if (packs(p, shapes)) return c.v;
  }
  return 0;
}

test('deterministic per UTC day, numbered from 28 Nov 2026', () => {
  assert.deepEqual(getPuzzle('2026-12-08'), getPuzzle('2026-12-08'));
  assert.equal(getPuzzle('2026-11-28').number, 1);
  assert.equal(getPuzzle('2026-12-08').number, 11);
  assert.notDeepEqual(getPuzzle('2026-12-08').items.map((i) => i.name), getPuzzle('2026-12-09').items.map((i) => i.name));
});

test('every puzzle contains the passport and 12 items', () => {
  for (const k of days(60)) { const p = getPuzzle(k); assert.equal(p.items.length, 12, k); assert.ok(p.items.some((i) => i.essential && i.name === 'Passport'), k); }
});

test('check rejects out-of-bounds, overlap and overweight placements', () => {
  const p = getPuzzle('2026-12-08');
  const bar = p.items.find((i) => i.cells.length >= 2)!;
  assert.equal(check(p, { [bar.id]: { x: p.w - 1, y: 0, rot: 0 } }).ok, bar.cells.some(([x]) => x > 0) ? false : true);
  const a = p.items[0]!, b = p.items[1]!;
  assert.equal(check(p, { [a.id]: { x: 0, y: 0, rot: 0 }, [b.id]: { x: 0, y: 0, rot: 0 } }).ok, false);
  const heavy: Puzzle = { ...p, limit: 0.05 };
  assert.equal(check(heavy, { [a.id]: { x: 0, y: 0, rot: 0 } }).ok, false);
});

test('shown "best" equals the exact optimum (next 21 days)', () => {
  const beaten: string[] = [];
  for (const k of days(21)) {
    const p = getPuzzle(k); const ex = exactBest(p);
    if (ex !== p.best) beaten.push(`${k}: game best ${p.best}, exact best ${ex}`);
  }
  assert.deepEqual(beaten, []);
});

test('percentage and share text are bounded', () => {
  const p = getPuzzle('2026-12-08');
  assert.equal(pctOf(p, p.best), 100); assert.equal(pctOf(p, p.best * 2), 100); assert.equal(pctOf(p, 0), 0);
  assert.match(shareText(p, p.best, 6.2, 3), /100%/);
});

test('a full year: the best score is proved by a legal packing, and generation stays fast', () => {
  let slowest = 0;
  for (const k of days(365, Date.UTC(2026, 10, 28))) {
    const t0 = performance.now(); const p = getPuzzle(k); slowest = Math.max(slowest, performance.now() - t0);
    const r = check(p, solveExact(p).placement);
    assert.ok(r.ok, `${k}: proof placement is illegal`);
    if (r.ok) assert.equal(r.value, p.best, k);
    assert.ok(p.items[0]!.essential, k);
  }
  assert.ok(slowest < 500, `slowest puzzle ${Math.round(slowest)} ms`);
});
