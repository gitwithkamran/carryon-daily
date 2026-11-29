// Carry-On: the daily packing puzzle. Deterministic per UTC day, so every
// player on Reddit gets the same trip, items and suitcase.

export const GRID_W = 5;
export const GRID_H = 5;
export const WEIGHT_LIMIT = 7;

export type Cell = [number, number];
export type Item = {
  id: number;
  name: string;
  emoji: string;
  kg: number;
  value: number;
  cells: Cell[];
  essential: boolean;
  tag: 'boost' | 'cut' | 'normal';
};
export type Trip = { city: string; season: string; tip: string };
export type Puzzle = {
  key: string;
  number: number;
  trip: Trip;
  items: Item[];
  w: number;
  h: number;
  limit: number;
  best: number;
};
export type Placement = Record<string, { x: number; y: number; rot: number }>;
export type CheckResult =
  | { ok: true; kg: number; value: number; grid: number[][] }
  | { ok: false; reason: string };

const SHAPES: Record<string, Cell[]> = {
  dot: [[0, 0]],
  bar2: [[0, 0], [1, 0]],
  bar3: [[0, 0], [1, 0], [2, 0]],
  sq: [[0, 0], [1, 0], [0, 1], [1, 1]],
  L3: [[0, 0], [0, 1], [1, 1]],
  L4: [[0, 0], [0, 1], [0, 2], [1, 2]],
  T4: [[0, 0], [1, 0], [2, 0], [1, 1]],
  bar4: [[0, 0], [1, 0], [2, 0], [3, 0]],
  rect6: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
};

type Base = { name: string; emoji: string; shape: string; kg: number; value: number; essential?: boolean };
const ITEMS: Base[] = [
  { name: 'Passport', emoji: '🛂', shape: 'dot', kg: 0.1, value: 10, essential: true },
  { name: 'Charger', emoji: '🔌', shape: 'dot', kg: 0.2, value: 6 },
  { name: 'Sunglasses', emoji: '🕶️', shape: 'dot', kg: 0.1, value: 4 },
  { name: 'Toiletries', emoji: '🧴', shape: 'bar2', kg: 0.8, value: 7 },
  { name: 'Sneakers', emoji: '👟', shape: 'sq', kg: 1.2, value: 6 },
  { name: 'Jeans', emoji: '👖', shape: 'bar3', kg: 0.7, value: 5 },
  { name: 'T-shirts', emoji: '👕', shape: 'L3', kg: 0.6, value: 6 },
  { name: 'Jumper', emoji: '🧶', shape: 'L4', kg: 0.9, value: 5 },
  { name: 'Laptop', emoji: '💻', shape: 'rect6', kg: 1.8, value: 9 },
  { name: 'Book', emoji: '📚', shape: 'bar2', kg: 0.5, value: 3 },
  { name: 'Camera', emoji: '📷', shape: 'dot', kg: 0.6, value: 7 },
  { name: 'Swimsuit', emoji: '🩱', shape: 'dot', kg: 0.1, value: 4 },
  { name: 'Umbrella', emoji: '☂️', shape: 'bar4', kg: 0.4, value: 3 },
  { name: 'Snacks', emoji: '🥨', shape: 'bar2', kg: 0.6, value: 2 },
  { name: 'Hair dryer', emoji: '💨', shape: 'L3', kg: 0.7, value: 2 },
  { name: 'Coat', emoji: '🧥', shape: 'T4', kg: 1.5, value: 6 },
  { name: 'Gift', emoji: '🎁', shape: 'sq', kg: 1.0, value: 5 },
  { name: 'Headphones', emoji: '🎧', shape: 'dot', kg: 0.3, value: 5 },
];

const TRIPS: (Trip & { boost: string[]; cut: string[] })[] = [
  { city: 'Lisbon', season: 'Beach weekend', tip: 'Sun is shining, leave the heavy layers.', boost: ['Swimsuit', 'Sunglasses', 'Camera'], cut: ['Coat', 'Umbrella'] },
  { city: 'Oslo', season: 'Winter city break', tip: 'It is −6 °C. Stay warm.', boost: ['Coat', 'Jumper'], cut: ['Swimsuit', 'Sunglasses'] },
  { city: 'London', season: 'Business trip', tip: 'Meetings all day, and rain is likely.', boost: ['Laptop', 'Umbrella', 'Charger'], cut: ['Swimsuit'] },
  { city: 'Marrakesh', season: 'Desert adventure', tip: 'Lots of walking and photos.', boost: ['Camera', 'Sneakers', 'Sunglasses'], cut: ['Coat'] },
  { city: 'Tokyo', season: 'Long-haul flight', tip: '14 hours in the air. Comfort first.', boost: ['Headphones', 'Book', 'Snacks'], cut: [] },
  { city: 'Valencia', season: 'Family visit', tip: 'Grandma expects a present.', boost: ['Gift', 'Swimsuit'], cut: ['Coat'] },
  { city: 'Paris', season: 'Romantic weekend', tip: 'Capture every moment.', boost: ['Camera', 'Gift'], cut: ['Snacks'] },
];

const EPOCH = Date.UTC(2026, 10, 28); // puzzle #1 = 28 Nov 2026

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(str: string) {
  let h = 2166136261;
  for (const c of str) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function rotate(cells: Cell[]): Cell[] {
  const r = cells.map(([x, y]): Cell => [-y, x]);
  const minX = Math.min(...r.map((c) => c[0]));
  const minY = Math.min(...r.map((c) => c[1]));
  return r.map(([x, y]): Cell => [x - minX, y - minY]);
}

export function rotated(cells: Cell[], rot: number): Cell[] {
  let c = cells;
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) c = rotate(c);
  return c;
}

export function getPuzzle(key: string = dayKey()): Puzzle {
  const rand = rng(seedFrom(`carry-on:${key}`));
  const tripDef = TRIPS[Math.floor(rand() * TRIPS.length)]!;
  const pool = [...ITEMS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const picked = pool.filter((i) => !i.essential).slice(0, 11);
  picked.unshift(ITEMS.find((i) => i.essential)!);
  const items: Item[] = picked.map((it, idx) => {
    let value = it.value;
    let tag: Item['tag'] = 'normal';
    if (tripDef.boost.includes(it.name)) {
      value *= 2;
      tag = 'boost';
    }
    if (tripDef.cut.includes(it.name)) {
      value = 1;
      tag = 'cut';
    }
    return { id: idx, name: it.name, emoji: it.emoji, kg: it.kg, value, cells: SHAPES[it.shape]!, essential: !!it.essential, tag };
  });
  const number = Math.floor((Date.parse(`${key}T00:00:00Z`) - EPOCH) / 86400000) + 1;
  const puzzle: Puzzle = {
    key,
    number,
    trip: { city: tripDef.city, season: tripDef.season, tip: tripDef.tip },
    items,
    w: GRID_W,
    h: GRID_H,
    limit: WEIGHT_LIMIT,
    best: 0,
  };
  puzzle.best = solve(puzzle);
  return puzzle;
}

export function check(puzzle: Puzzle, placement: Placement): CheckResult {
  const grid = Array.from({ length: puzzle.h }, () => Array<number>(puzzle.w).fill(-1));
  let kg = 0;
  let value = 0;
  for (const [id, p] of Object.entries(placement)) {
    const item = puzzle.items[Number(id)];
    if (!item) return { ok: false, reason: 'Unknown item' };
    for (const [cx, cy] of rotated(item.cells, p.rot)) {
      const x = p.x + cx;
      const y = p.y + cy;
      if (x < 0 || y < 0 || x >= puzzle.w || y >= puzzle.h) return { ok: false, reason: `${item.name} sticks out of the suitcase` };
      const row = grid[y]!;
      if (row[x] !== -1) return { ok: false, reason: `${item.name} overlaps ${puzzle.items[row[x]!]!.name}` };
      row[x] = item.id;
    }
    kg += item.kg;
    value += item.value;
  }
  kg = Math.round(kg * 10) / 10;
  if (kg > puzzle.limit) return { ok: false, reason: `Too heavy: ${kg} kg (limit ${puzzle.limit} kg)` };
  return { ok: true, kg, value, grid };
}

function variantsOf(cells: Cell[]): { rot: number; cells: Cell[] }[] {
  const seen = new Set<string>();
  const out: { rot: number; cells: Cell[] }[] = [];
  for (let r = 0; r < 4; r++) {
    const c = rotated(cells, r);
    const k = JSON.stringify([...c].sort((a, b) => a[1] - b[1] || a[0] - b[0]));
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ rot: r, cells: c });
    }
  }
  return out;
}

// Can exactly these items be placed in the suitcase? Backtracking on the first empty cell (either an item's
// top-left cell covers it, or it stays empty). Returns a placement in the game's own format, or null.
function pack(puzzle: Puzzle, ids: number[]): Placement | null {
  const grid = Array.from({ length: puzzle.h }, () => Array<boolean>(puzzle.w).fill(false));
  const shapes = ids.map((id) => variantsOf(puzzle.items[id]!.cells));
  const used = ids.map(() => false);
  const placement: Placement = {};
  const spare = puzzle.w * puzzle.h - ids.reduce((s, id) => s + puzzle.items[id]!.cells.length, 0);
  const go = (skipped: number): boolean => {
    if (used.every(Boolean)) return true;
    let cx = -1;
    let cy = -1;
    for (let y = 0; y < puzzle.h && cx < 0; y++) {
      for (let x = 0; x < puzzle.w; x++) {
        if (!grid[y]![x]) {
          cx = x;
          cy = y;
          break;
        }
      }
    }
    if (cx < 0) return false;
    for (let i = 0; i < ids.length; i++) {
      if (used[i]) continue;
      for (const v of shapes[i]!) {
        const [ax, ay] = [...v.cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]!;
        const ox = cx - ax;
        const oy = cy - ay;
        const ok = v.cells.every(([x, y]) => {
          const X = ox + x;
          const Y = oy + y;
          return X >= 0 && Y >= 0 && X < puzzle.w && Y < puzzle.h && !grid[Y]![X];
        });
        if (!ok) continue;
        for (const [x, y] of v.cells) grid[oy + y]![ox + x] = true;
        used[i] = true;
        placement[String(ids[i])] = { x: ox, y: oy, rot: v.rot };
        if (go(skipped)) return true;
        for (const [x, y] of v.cells) grid[oy + y]![ox + x] = false;
        used[i] = false;
        delete placement[String(ids[i])];
      }
    }
    if (skipped < spare) {
      grid[cy]![cx] = true;
      const r = go(skipped + 1);
      grid[cy]![cx] = false;
      return r;
    }
    return false;
  };
  return go(0) ? placement : null;
}

// EXACT optimum (replaces a first-fit heuristic that could under-report the best score, e.g. 73 vs 76 on 2 Dec 2026):
// every item subset within the weight and space budget, highest value first, until one physically packs.
// 12 items -> at most 4,096 subsets; a few milliseconds per day. The returned placement proves the score.
export function solveExact(puzzle: Puzzle): { best: number; placement: Placement } {
  const n = puzzle.items.length;
  const cands: { v: number; ids: number[] }[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    let kg = 0;
    let v = 0;
    let cells = 0;
    const ids: number[] = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        const it = puzzle.items[i]!;
        kg += it.kg;
        v += it.value;
        cells += it.cells.length;
        ids.push(i);
      }
    }
    if (Math.round(kg * 10) / 10 <= puzzle.limit && cells <= puzzle.w * puzzle.h) cands.push({ v, ids });
  }
  cands.sort((a, b) => b.v - a.v);
  for (const c of cands) {
    const placement = pack(puzzle, c.ids);
    if (placement) return { best: c.v, placement };
  }
  return { best: 0, placement: {} };
}

function solve(puzzle: Puzzle): number {
  return solveExact(puzzle).best;
}

export function pctOf(puzzle: Puzzle, value: number) {
  return puzzle.best ? Math.min(100, Math.round((value / puzzle.best) * 100)) : 0;
}

export function shareText(puzzle: Puzzle, value: number, kg: number, streak: number) {
  const pct = pctOf(puzzle, value);
  const n = Math.round(pct / 10);
  return `🧳 Carry-On #${puzzle.number} · ${puzzle.trip.city}\n${'🟩'.repeat(n)}${'⬜'.repeat(10 - n)} ${pct}%\n${value}/${puzzle.best} pts · ${kg}/${puzzle.limit} kg · 🔥${streak}`;
}
