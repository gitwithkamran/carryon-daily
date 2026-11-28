import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { dayKey, getPuzzle } from '../shared/puzzle';

const IATA: Record<string, string> = { Lisbon: 'LIS', Oslo: 'OSL', London: 'LHR', Marrakesh: 'RAK', Tokyo: 'HND', Valencia: 'VLC', Paris: 'CDG' };

export const Splash = () => {
  const p = getPuzzle(dayKey());
  const to = IATA[p.trip.city] ?? 'XXX';
  const from = to === 'VLC' ? 'MAD' : 'VLC';
  return (
    <div className="sky relative flex flex-col items-center justify-center gap-4 p-4 text-center">
      <span className="plane">✈️</span>
      <h1 className="text-4xl font-black text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.25)]">🧳 Carry-On</h1>
      <div className="pass w-full max-w-xs p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#e84f43]">Daily packing puzzle · #{p.number}</p>
        <div className="mt-2 flex items-center justify-center gap-3">
          <span className="code opacity-40">{from}</span>
          <span className="text-xl">✈︎</span>
          <span className="code">{to}</span>
        </div>
        <p className="mt-1 font-bold">{p.trip.season} in {p.trip.city}</p>
        <p className="mt-2 text-2xl">{p.items.slice(0, 6).map((i) => i.emoji).join(' ')}</p>
        <p className="mt-2 text-xs opacity-70">Fit the most useful things into a {p.limit} kg cabin bag. The same trip for everyone today.</p>
      </div>
      <button className="cta rounded-full px-10 py-3.5 text-lg font-black text-white" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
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
