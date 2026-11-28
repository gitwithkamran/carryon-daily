import './index.css';

import { StrictMode, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import type { InitResponse, SubmitResponse, ErrorResponse, LeaderRow, MyResult } from '../shared/api';
import { check, dayKey, getPuzzle, rotated, shareText, type Placement, type Puzzle } from '../shared/puzzle';

const COLORS = ['#ff6b5b', '#2a9d8f', '#ffb347', '#6c63ff', '#e76f51', '#43aa8b', '#f9c74f', '#577590', '#f28482', '#90be6d', '#4cc9f0', '#b5838d'];
const IATA: Record<string, string> = { Lisbon: 'LIS', Oslo: 'OSL', London: 'LHR', Marrakesh: 'RAK', Tokyo: 'HND', Valencia: 'VLC', Paris: 'CDG' };

type Phase = 'loading' | 'play' | 'done';

const BoardingPass = ({ puzzle, children }: { puzzle: Puzzle; children?: ReactNode }) => {
  const to = IATA[puzzle.trip.city] ?? 'XXX';
  const from = to === 'VLC' ? 'MAD' : 'VLC';
  return (
    <div className="pass flex w-full max-w-md overflow-hidden">
      <div className="flex-1 p-3">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[#e84f43]">
          <span>Boarding pass</span>
          <span>Flight CO-{String(puzzle.number).padStart(3, '0')}</span>
        </div>
        <div className="mt-1 flex items-end gap-2">
          <span className="code opacity-40">{from}</span>
          <span className="pb-1 text-lg">✈︎</span>
          <span className="code">{to}</span>
          <span className="ml-auto text-right text-xs leading-tight">
            <b>{puzzle.trip.city}</b>
            <br />
            {puzzle.trip.season}
          </span>
        </div>
        <p className="mt-1 text-xs italic opacity-75">“{puzzle.trip.tip}”</p>
        {children}
      </div>
      <div className="pass-divider flex w-16 flex-col items-center justify-center gap-1 p-2 text-center text-[9px] font-bold uppercase leading-tight opacity-70">
        <span>Gate</span>
        <span className="text-lg">{(puzzle.number % 9) + 1}</span>
        <span>Bag</span>
        <span className="text-sm">{puzzle.limit}kg</span>
      </div>
    </div>
  );
};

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
  const fill = Math.min(100, (kg / puzzle.limit) * 100);

  const ghost = useMemo(() => {
    if (selected === null || !hover) return null;
    const cells = rotated(puzzle.items[selected]!.cells, rot).map(([cx, cy]) => [hover.x + cx, hover.y + cy] as const);
    const trial = check(puzzle, { ...placement, [selected]: { x: hover.x, y: hover.y, rot } });
    return { cells, ok: trial.ok || (!trial.ok && trial.reason.startsWith('Too heavy')) };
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
    return (
      <div className="sky flex items-center justify-center text-lg font-bold text-white">
        <span className="animate-bounce">🧳 Unzipping today’s suitcase…</span>
      </div>
    );
  }

  if (phase === 'done' && result) {
    const n = Math.round(result.pct / 10);
    const headline = result.pct === 100 ? 'Perfect pack!' : result.pct >= 85 ? 'Smooth flight!' : result.pct >= 60 ? 'Bag closed!' : 'Made the flight!';
    return (
      <div className="sky relative flex flex-col items-center justify-center gap-4 p-4">
        {result.pct >= 85 &&
          Array.from({ length: 18 }, (_, i) => (
            <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, animationDuration: `${2.5 + (i % 5) * 0.4}s`, animationDelay: `${(i % 6) * 0.15}s` }}>
              {['🎉', '✈️', '🧳', '⭐', '🌴', '🎊'][i % 6]}
            </span>
          ))}
        <div className="pass relative w-full max-w-sm p-5">
          <span className="stamp">BOARDED</span>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#e84f43]">Carry-On #{puzzle.number} · {puzzle.trip.city}</p>
          <h1 className="mt-1 text-3xl font-black">{headline}</h1>
          <div className="mt-4 flex items-center gap-4">
            <div className="ring shrink-0" style={{ background: `conic-gradient(#2a9d8f ${result.pct * 3.6}deg, #eadccb 0)` }}>
              <div>
                <span className="text-2xl font-black">{result.pct}%</span>
              </div>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-1 text-sm">
              <Stat label="Score" value={`${result.value} / ${puzzle.best} pts`} />
              <Stat label="Weight" value={`${result.kg} / ${puzzle.limit} kg`} />
              <Stat label="Streak" value={`🔥 ${streak} day${streak === 1 ? '' : 's'}`} />
            </div>
          </div>
          <p className="mt-3 text-center text-xl tracking-tight">{'🟩'.repeat(n)}{'⬜'.repeat(10 - n)}</p>
          <p className="mt-2 text-center text-sm">
            #{result.rank || '–'} of {players} travellers today · avg {avgPct}%
          </p>
          {top.length > 0 && (
            <ol className="mt-3 space-y-1 text-sm">
              {top.map((r, i) => (
                <li key={r.username} className="flex justify-between rounded-lg bg-[#f6ecdc] px-3 py-1.5">
                  <span>{['🥇', '🥈', '🥉', '4.', '5.'][i]} u/{r.username}</span>
                  <span className="font-bold">{r.value}</span>
                </li>
              ))}
            </ol>
          )}
          <button className="cta mt-5 w-full rounded-full py-3 font-black text-white" onClick={() => void copyShare()}>
            💬 Copy result for the comments
          </button>
          <p className="mt-3 text-center text-xs opacity-60">Next flight departs at 00:00 UTC. Keep your streak alive!</p>
        </div>
      </div>
    );
  }

  const tray = puzzle.items.filter((it) => placement[it.id] === undefined);
  const cell = 'min(15.5vw, 60px)';
  const same = (x: number, y: number, id: number) => (grid?.[y]?.[x] ?? -2) === id;

  return (
    <div className="sky relative flex flex-col items-center gap-3 p-3 pb-6 select-none">
      <span className="plane">✈️</span>
      <BoardingPass puzzle={puzzle} />

      <div className="scale-tag flex w-full max-w-md items-center gap-2 px-3 py-1.5 text-sm">
        <span>⚖️</span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#eadccb]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${fill}%`, background: over ? '#e84f43' : fill > 85 ? '#ffb347' : '#2a9d8f' }}
          />
        </div>
        <span className={`font-black ${over ? 'text-[#e84f43]' : ''}`}>
          {kg}/{puzzle.limit}kg
        </span>
        <span className="rounded-full bg-[#1f2a44] px-2 py-0.5 text-xs font-black text-white">{value} pts</span>
      </div>

      <div className="suitcase" onMouseLeave={() => setHover(null)}>
        <div className="stitch grid" style={{ gridTemplateColumns: `repeat(${puzzle.w}, ${cell})` }}>
          {Array.from({ length: puzzle.h * puzzle.w }, (_, i) => {
            const x = i % puzzle.w;
            const y = Math.floor(i / puzzle.w);
            const occ = grid?.[y]?.[x] ?? -1;
            const isGhost = ghost?.cells.some(([gx, gy]) => gx === x && gy === y);
            const anchor = occ >= 0 && placement[occ]?.x === x && placement[occ]?.y === y;
            const color = occ >= 0 ? COLORS[occ % COLORS.length]! : '';
            // Merge cells of the same item into one solid packing cube.
            const r = 9;
            const style =
              occ >= 0
                ? {
                    background: color,
                    left: same(x - 1, y, occ) ? -2 : 2,
                    right: same(x + 1, y, occ) ? -2 : 2,
                    top: same(x, y - 1, occ) ? -2 : 2,
                    bottom: same(x, y + 1, occ) ? -2 : 2,
                    borderTopLeftRadius: same(x - 1, y, occ) || same(x, y - 1, occ) ? 0 : r,
                    borderTopRightRadius: same(x + 1, y, occ) || same(x, y - 1, occ) ? 0 : r,
                    borderBottomLeftRadius: same(x - 1, y, occ) || same(x, y + 1, occ) ? 0 : r,
                    borderBottomRightRadius: same(x + 1, y, occ) || same(x, y + 1, occ) ? 0 : r,
                    boxShadow: `${same(x, y + 1, occ) ? '' : 'inset 0 -3px 0 rgba(0,0,0,0.18),'} ${same(x, y - 1, occ) ? '' : 'inset 0 2px 0 rgba(255,255,255,0.35),'} 0 0 0 0 transparent`,
                  }
                : undefined;
            return (
              <button
                key={i}
                aria-label={`Row ${y + 1} column ${x + 1}`}
                className="slot"
                style={{ width: cell, height: cell }}
                onMouseEnter={() => setHover({ x, y })}
                onClick={() => place(x, y)}
              >
                <div
                  className="slot-empty absolute inset-[2px]"
                  style={isGhost ? { background: ghost?.ok ? 'rgba(42,157,143,0.35)' : 'rgba(232,79,67,0.35)', boxShadow: 'none' } : undefined}
                />
                {occ >= 0 && (
                  <div className="cube" style={style}>
                    {anchor ? puzzle.items[occ]!.emoji : ''}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <div className="wheels">
          <span />
          <span />
        </div>
      </div>

      <div className="mt-2 flex w-full max-w-md items-center justify-between gap-2 text-xs font-semibold text-white drop-shadow">
        <span>
          {selected === null
            ? '👆 Pick an item, then tap the suitcase. Tap a packed item to take it out.'
            : `Placing ${puzzle.items[selected]!.emoji} ${puzzle.items[selected]!.name}: tap where it goes`}
        </span>
        {selected !== null && (
          <button className="shrink-0 rounded-full bg-white px-3 py-1.5 font-black text-[#1f2a44] shadow" onClick={() => setRot((r) => (r + 1) % 4)}>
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
            className={`tag text-xs ${selected === it.id ? 'on' : ''}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-2xl">{it.emoji}</span>
              <MiniShape cells={selected === it.id ? rotated(it.cells, rot) : it.cells} color={COLORS[it.id % COLORS.length]!} />
            </div>
            <div className="mt-1 truncate font-black">
              {it.name}
              {it.essential ? ' ★' : ''}
            </div>
            <div className="flex items-center justify-between">
              <span className="opacity-70">{it.kg} kg</span>
              <span
                className={`rounded-full px-1.5 font-black ${
                  it.tag === 'boost' ? 'bg-[#2a9d8f] text-white' : it.tag === 'cut' ? 'bg-[#eadccb] text-[#e84f43] line-through' : 'bg-[#f6ecdc]'
                }`}
              >
                {it.value}
                {it.tag === 'boost' ? '×2' : ''}
              </span>
            </div>
          </button>
        ))}
        {tray.length === 0 && <p className="col-span-3 text-center text-sm font-bold text-white">Everything is packed! ✨</p>}
      </div>

      <button disabled={busy || over} className="cta mt-1 w-full max-w-md rounded-full py-3.5 text-lg font-black text-white disabled:opacity-60" onClick={() => void submit()}>
        {over ? '🚫 Too heavy to zip!' : busy ? 'Zipping…' : 'Zip it & fly ✈️'}
      </button>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between rounded-lg bg-[#f6ecdc] px-3 py-1">
    <span className="text-[10px] font-bold uppercase opacity-60">{label}</span>
    <span className="font-black">{value}</span>
  </div>
);

const MiniShape = ({ cells, color }: { cells: [number, number][]; color: string }) => {
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  return (
    <div className="grid gap-[1.5px]" style={{ gridTemplateColumns: `repeat(${w}, 8px)` }}>
      {Array.from({ length: w * h }, (_, i) => {
        const on = cells.some(([x, y]) => x === i % w && y === Math.floor(i / w));
        return <span key={i} style={{ width: 8, height: 8, background: on ? color : 'transparent', borderRadius: 2 }} />;
      })}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
