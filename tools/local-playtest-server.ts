// Local playtest harness: serves the built client (dist/client) and implements /api/init and /api/submit with the
// REAL shared puzzle code (getPuzzle, check, pctOf, solveExact). Only Reddit auth and Redis are replaced by an
// in-memory store, so validation and scoring behave exactly as in production.
// Run: node --experimental-strip-types tools/local-playtest-server.ts   ->  http://127.0.0.1:5199/game.html
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { check, dayKey, getPuzzle, pctOf, solveExact } from '../src/shared/puzzle.ts';

const ROOT = join(import.meta.dirname, '..', 'dist', 'client');
const USER = 'local_tester';
const results = new Map<string, { value: number; kg: number }>();
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.map': 'application/json' };

function stats(day: string) {
  const vals = [...results.entries()].filter(([k]) => k.startsWith(day)).map(([, v]) => v.value);
  const p = getPuzzle(day);
  const top = [...results.entries()].filter(([k]) => k.startsWith(day))
    .map(([k, v]) => ({ username: k.split('|')[1], value: v.value })).sort((a, b) => b.value - a.value).slice(0, 5);
  return { players: vals.length, avgPct: vals.length ? Math.round(vals.reduce((s, v) => s + pctOf(p, v), 0) / vals.length) : 0, top };
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const json = (code: number, body: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const day = dayKey();
  if (url.pathname === '/api/init') {
    const p = getPuzzle(day); const r = results.get(`${day}|${USER}`);
    return json(200, { type: 'init', postId: 't3_local', username: USER, day, played: r ? { ...r, pct: pctOf(p, r.value), rank: 1 } : null,
      streak: r ? 1 : 0, best: p.best, ...stats(day) });
  }
  if (url.pathname === '/api/submit' && req.method === 'POST') {
    let body = ''; for await (const ch of req) body += ch;
    const { day: d, placement } = JSON.parse(body);
    if (d !== day) return json(409, { status: 'error', message: 'A new trip has started.' });
    const p = getPuzzle(day); const c = check(p, placement ?? {});
    if (!c.ok) return json(400, { status: 'error', message: c.reason });
    if (!results.has(`${day}|${USER}`)) results.set(`${day}|${USER}`, { value: c.value, kg: c.kg });
    const s = results.get(`${day}|${USER}`)!;
    return json(200, { type: 'submit', result: { ...s, pct: pctOf(p, s.value), rank: 1 }, streak: 1, ...stats(day) });
  }
  if (url.pathname === '/api/_best') {  // test-only: the exact optimum and its proof placement
    const p = getPuzzle(day); const e = solveExact(p); return json(200, { day, best: p.best, exact: e.best, placement: e.placement });
  }
  const f = join(ROOT, url.pathname === '/' ? 'game.html' : url.pathname);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(5199, '127.0.0.1', () => console.log('playtest server on http://127.0.0.1:5199/game.html  day', dayKey()));
