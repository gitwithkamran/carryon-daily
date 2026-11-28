import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { dayKey, getPuzzle } from '../shared/puzzle';

export const Splash = () => {
  const p = getPuzzle(dayKey());
  const preview = p.items.slice(0, 6).map((i) => i.emoji).join(' ');
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#fdf6ec] p-4 text-center text-[#3d405b]">
      <p className="text-xs uppercase tracking-widest text-[#bc4b51]">Daily packing puzzle · #{p.number}</p>
      <h1 className="text-3xl font-extrabold">🧳 Carry-On</h1>
      <p className="text-lg font-semibold">{p.trip.season} in {p.trip.city}</p>
      <p className="text-2xl">{preview} …</p>
      <p className="max-w-xs text-sm opacity-80">Fit the most useful things into a {p.limit} kg cabin bag. Same trip for everyone today.</p>
      <button
        className="mt-2 rounded-full bg-[#bc4b51] px-8 py-3 text-lg font-bold text-white shadow"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        Start packing
      </button>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
