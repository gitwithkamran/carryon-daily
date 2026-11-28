import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  ErrorResponse,
  InitResponse,
  LeaderRow,
  MyResult,
  SubmitRequest,
  SubmitResponse,
} from '../../shared/api';
import { check, dayKey, getPuzzle, pctOf } from '../../shared/puzzle';

export const api = new Hono();

// Redis keys (per subreddit install)
const kResult = (day: string, user: string) => `result:${day}:${user}`;
const kBoard = (day: string) => `board:${day}`;
const kPctSum = (day: string) => `pctsum:${day}`;
const kStreak = (user: string) => `streak:${user}`;
const kLast = (user: string) => `last:${user}`;

function yesterday(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return dayKey(d);
}

async function dayStats(day: string) {
  const [players, pctSum, topRaw] = await Promise.all([
    redis.zCard(kBoard(day)),
    redis.get(kPctSum(day)),
    redis.zRange(kBoard(day), 0, 4, { by: 'rank', reverse: true }),
  ]);
  const top: LeaderRow[] = topRaw.map((r) => ({ username: r.member, value: r.score }));
  const avgPct = players ? Math.round(Number(pctSum ?? 0) / players) : 0;
  return { players, avgPct, top };
}

async function currentStreak(user: string, day: string) {
  const [streak, last] = await Promise.all([redis.get(kStreak(user)), redis.get(kLast(user))]);
  if (!last) return 0;
  if (last === day || last === yesterday(day)) return Number(streak ?? 0);
  return 0;
}

api.get('/init', async (c) => {
  const { postId } = context;
  if (!postId) return c.json<ErrorResponse>({ status: 'error', message: 'postId missing' }, 400);
  const day = dayKey();
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const puzzle = getPuzzle(day);
  const [raw, streak, stats] = await Promise.all([
    redis.get(kResult(day, username)),
    currentStreak(username, day),
    dayStats(day),
  ]);
  let played: MyResult | null = null;
  if (raw) {
    const r = JSON.parse(raw) as { value: number; kg: number };
    const rank = await redis.zRank(kBoard(day), username);
    played = {
      value: r.value,
      kg: r.kg,
      pct: pctOf(puzzle, r.value),
      rank: rank === undefined ? 0 : stats.players - rank,
    };
  }
  return c.json<InitResponse>({
    type: 'init',
    postId,
    username,
    day,
    played,
    streak,
    best: puzzle.best,
    ...stats,
  });
});

api.post('/submit', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<ErrorResponse>({ status: 'error', message: 'Log in to Reddit to save your score' }, 401);
  const body = await c.req.json<SubmitRequest>();
  const day = dayKey();
  if (body.day !== day) return c.json<ErrorResponse>({ status: 'error', message: 'A new trip has started. Reload for today’s suitcase.' }, 409);
  const puzzle = getPuzzle(day);
  const res = check(puzzle, body.placement ?? {});
  if (!res.ok) return c.json<ErrorResponse>({ status: 'error', message: res.reason }, 400);

  // One official attempt per player per day (first submission counts).
  const already = await redis.get(kResult(day, username));
  if (!already) {
    const pct = pctOf(puzzle, res.value);
    await Promise.all([
      redis.set(kResult(day, username), JSON.stringify({ value: res.value, kg: res.kg }), {
        expiration: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      }),
      redis.zAdd(kBoard(day), { member: username, score: res.value }),
      redis.incrBy(kPctSum(day), pct),
    ]);
    const prev = await currentStreak(username, day);
    const last = await redis.get(kLast(username));
    const streak = last === day ? prev : prev + 1;
    await Promise.all([redis.set(kStreak(username), String(streak)), redis.set(kLast(username), day)]);
  }
  const saved = JSON.parse((await redis.get(kResult(day, username)))!) as { value: number; kg: number };
  const [stats, rank, streak] = await Promise.all([
    dayStats(day),
    redis.zRank(kBoard(day), username),
    currentStreak(username, day),
  ]);
  return c.json<SubmitResponse>({
    type: 'submit',
    result: {
      value: saved.value,
      kg: saved.kg,
      pct: pctOf(puzzle, saved.value),
      rank: rank === undefined ? 0 : stats.players - rank,
    },
    streak,
    ...stats,
  });
});
