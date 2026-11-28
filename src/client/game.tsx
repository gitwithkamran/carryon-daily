import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import type { InitResponse, SubmitResponse, ErrorResponse, LeaderRow, MyResult } from '../shared/api';
import { check, dayKey, getPuzzle, rotated, shareText, type Placement } from '../shared/puzzle';

const COLORS = ['#f4a259', '#5b8e7d', '#bc4b51', '#8cb369', '#4f6d7a', '#e07a5f', '#81b29a', '#f2cc8f', '#3d5a80', '#c08497', '#98c1d9', '#ee964b'];

type Phase = 'loading' | 'play' | 'done';

export const App = () => {
  const puzzle = useMemo(() => getPuzzle(dayKey()), []);
  const [phase, setPhase] = useState<Phase>('loading');
  const [placement, setPlacement] = useState<Placement>({});
  const [selected, setSelected] = useState<number | null>(null);
  const [rot, setRot] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [result, setResult] = useState<MyResult | null>(null);
  const [streak, setStreak] = useState(0);
  const [players, setPlayers] = useState(0);
  const [avgPct, setAvgPct] = useState(0);
  const [top, setTop] = useState<LeaderRow[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/init');
        const data = (await res.json()) as InitResponse;
        setStreak(data.streak);
        setPlayers(data.players);
        setAvgPct(data.avgPct);
        setTop(data.top);
        if (data.played) {
          setResult(data.played);
          setPhase('done');
        } else setPhase('play');
      } catch {
        setPhase('play');
      }
    })();
  }, []);

  const state = check(puzzle, placement);
  const grid = state.ok ? state.grid : null;
  const kg = Math.round(Object.keys(placement).reduce((s, id) => s + puzzle.items[Number(id)]!.kg, 0) * 10) / 10;
  const value = Object.keys(placement).reduce((s, id) => s + puzzle.items[Number(id)]!.value, 0);
  const over = kg > puzzle.limit;

  const ghost = useMemo(() => {
    if (selected === null || !hover) return null;
    const cells = rotated(puzzle.items[selected]!.cells, rot).map(([cx, cy]) => [hover.x + cx, hover.y + cy] as const);
    const trial = check(puzzle, { ...placement, [selected]: { x: hover.x, y: hover.y, rot } });
    return { cells, ok: trial.ok };
  }, [selected, hover, rot, placement, puzzle]);

  const place = (x: number, y: number) => {
    if (phase !== 'play') return;
    const occupant = grid?.[y]?.[x] ?? -1;
    if (selected === null) {
      if (occupant >= 0) {
        const next = { ...placement };
        delete next[occupant];
        setPlacement(next);
        setSelected(occupant);
      }
      return;
    }
    const trial: Placement = { ...placement, [selected]: { x, y, rot } };
    const res = check(puzzle, trial);
    if (!res.ok && !res.reason.startsWith('Too heavy')) {
      showToast(res.reason);
      return;
    }
    setPlacement(trial);
    setSelected(null);
    setRot(0);
  };

  const submit = async () => {
    if (!state.ok) {
      showToast(state.reason);
      return;
    }
    if (!placement['0']) {
      showToast('You forgot your passport! 🛂');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day: puzzle.key, placement }),
      });
      const data = (await res.json()) as SubmitResponse | ErrorResponse;
      if ('status' in data) {
        showToast(data.message);
        return;
      }
      setResult(data.result);
      setStreak(data.streak);
      setPlayers(data.players);
      setAvgPct(data.avgPct);
      setTop(data.top);
      setPhase('done');
    } finally {
      setBusy(false);
    }
  };

  const copyShare = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(shareText(puzzle, result.value, result.kg, streak));
      showToast('Result copied. Paste it in the comments! 💬');
    } catch {
      showToast('Could not copy. Long-press to copy instead.');
    }
  };

  if (phase === 'loading') {
    return <div className="flex min-h-screen items-center justify-center bg-[#fdf6ec] text-[#3d405b]">Unzipping today’s suitcase…</div>;
  }

  if (phase === 'done' && result) {
    const n = Math.round(result.pct / 10);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdf6ec] p-4 text-[#3d405b]">
        <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-lg">
          <p className="text-xs uppercase tracking-widest text-[#bc4b51]">Carry-On #{puzzle.number} · {puzzle.trip.city}</p>
          <h1 className="mt-1 text-3xl font-extrabold">{result.pct === 100 ? 'Perfect pack! 🏆' : result.pct >= 80 ? 'Great packing! ✈️' : 'Bag closed! 🧳'}</h1>
          <p className="mt-3 text-2xl tracking-tight">{'🟩'.repeat(n)}{'⬜'.repeat(10 - n)}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="Score" value={`${result.value}/${puzzle.best}`} />
            <Stat label="Weight" value={`${result.kg} kg`} />
            <Stat label="Streak" value={`🔥 ${streak}`} />
          </div>
          <p className="mt-3 text-sm">#{result.rank || '–'} of {players} travellers today · average {avgPct}%</p>
          {top.length > 0 && (
            <ol className="mt-3 space-y-1 text-sm">
              {top.map((r, i) => (
                <li key={r.username} className="flex justify-between rounded-lg bg-[#fdf6ec] px-3 py-1">
                  <span>{['🥇', '🥈', '🥉', '4.', '5.'][i]} u/{r.username}</span>
                  <span className="font-semibold">{r.value} pts</span>
                </li>
              ))}
            </ol>
          )}
          <button className="mt-4 w-full rounded-full bg-[#bc4b51] py-3 font-bold text-white" onClick={() => void copyShare()}>
            Copy result for the comments
          </button>
          <p className="mt-2 text-center text-xs opacity-70">A new trip lands every day at 00:00 UTC. Come back to keep your streak!</p>
        </div>
      </div>
    );
  }

  const tray = puzzle.items.filter((it) => placement[it.id] === undefined);
  const cellSize = 'min(15vw, 58px)';

  return (
    <div className="flex min-h-screen flex-col items-center gap-3 bg-[#fdf6ec] p-3 text-[#3d405b] select-none">
      <header className="w-full max-w-md text-center">
        <p className="text-xs uppercase tracking-widest text-[#bc4b51]">Carry-On #{puzzle.number}</p>
        <h1 className="text-xl font-extrabold">{puzzle.trip.season} · {puzzle.trip.city}</h1>
        <p className="text-sm opacity-80">{puzzle.trip.tip}</p>
      </header>

      <div className="flex w-full max-w-md items-center gap-2 text-sm">
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#e8dcc8]">
          <div className={`h-full ${over ? 'bg-[#bc4b51]' : 'bg-[#5b8e7d]'}`} style={{ width: `${Math.min(100, (kg / puzzle.limit) * 100)}%` }} />
        </div>
        <span className={`w-20 text-right font-semibold ${over ? 'text-[#bc4b51]' : ''}`}>{kg}/{puzzle.limit} kg</span>
        <span className="w-16 text-right font-bold">{value} pts</span>
      </div>

      <div
        className="grid rounded-2xl border-4 border-[#3d405b] bg-[#3d405b] p-1 shadow-xl"
        style={{ gridTemplateColumns: `repeat(${puzzle.w}, ${cellSize})`, gap: 3 }}
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: puzzle.h * puzzle.w }, (_, i) => {
          const x = i % puzzle.w;
          const y = Math.floor(i / puzzle.w);
          const occ = grid?.[y]?.[x] ?? -1;
          const isGhost = ghost?.cells.some(([gx, gy]) => gx === x && gy === y);
          const anchor = occ >= 0 && placement[occ]?.x === x && placement[occ]?.y === y;
          return (
            <button
              key={i}
              aria-label={`Row ${y + 1} column ${x + 1}`}
              className="flex items-center justify-center rounded-md text-2xl transition-colors"
              style={{
                width: cellSize,
                height: cellSize,
                background: occ >= 0 ? COLORS[occ % COLORS.length] : isGhost ? (ghost?.ok ? '#8cb36988' : '#bc4b5188') : '#f7efe2',
              }}
              onMouseEnter={() => setHover({ x, y })}
              onClick={() => place(x, y)}
            >
              {anchor ? puzzle.items[occ]!.emoji : ''}
            </button>
          );
        })}
      </div>

      <div className="flex w-full max-w-md items-center justify-between text-xs opacity-80">
        <span>{selected === null ? 'Tap an item, then tap the suitcase. Tap a packed item to take it out.' : `Placing ${puzzle.items[selected]!.emoji} ${puzzle.items[selected]!.name}`}</span>
        {selected !== null && (
          <button className="ml-2 rounded-full bg-[#3d405b] px-3 py-1 font-bold text-white" onClick={() => setRot((r) => (r + 1) % 4)}>
            ⟳ Rotate
          </button>
        )}
      </div>

      <div className="grid w-full max-w-md grid-cols-3 gap-2">
        {tray.map((it) => (
          <button
            key={it.id}
            onClick={() => {
              setSelected(selected === it.id ? null : it.id);
              setRot(0);
            }}
            className={`rounded-xl border-2 p-2 text-left text-xs transition ${selected === it.id ? 'border-[#bc4b51] bg-white shadow' : 'border-transparent bg-white/70'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xl">{it.emoji}</span>
              <MiniShape cells={it.cells} color={COLORS[it.id % COLORS.length]!} />
            </div>
            <div className="mt-1 font-semibold">{it.name}{it.essential ? ' *' : ''}</div>
            <div>
              {it.kg} kg ·{' '}
              <span className={it.tag === 'boost' ? 'font-bold text-[#5b8e7d]' : it.tag === 'cut' ? 'text-[#bc4b51] line-through' : ''}>
                {it.value} pts
              </span>
              {it.tag === 'boost' ? ' ⬆' : ''}
            </div>
          </button>
        ))}
      </div>

      <button
        disabled={busy || over}
        className="mb-4 w-full max-w-md rounded-full bg-[#bc4b51] py-3 text-lg font-bold text-white disabled:opacity-50"
        onClick={() => void submit()}
      >
        {over ? 'Too heavy to close!' : busy ? 'Closing…' : 'Zip it & fly ✈️'}
      </button>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-[#fdf6ec] p-2">
    <div className="text-[10px] uppercase opacity-60">{label}</div>
    <div className="font-bold">{value}</div>
  </div>
);

const MiniShape = ({ cells, color }: { cells: [number, number][]; color: string }) => {
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  return (
    <div className="grid gap-[1px]" style={{ gridTemplateColumns: `repeat(${w}, 7px)` }}>
      {Array.from({ length: w * h }, (_, i) => {
        const on = cells.some(([x, y]) => x === i % w && y === Math.floor(i / w));
        return <span key={i} style={{ width: 7, height: 7, background: on ? color : 'transparent', borderRadius: 1 }} />;
      })}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
