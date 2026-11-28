import type { Placement } from './puzzle';

export type MyResult = { value: number; kg: number; pct: number; rank: number };
export type LeaderRow = { username: string; value: number };

export type InitResponse = {
  type: 'init';
  postId: string;
  username: string;
  day: string;
  played: MyResult | null;
  streak: number;
  best: number;
  players: number;
  avgPct: number;
  top: LeaderRow[];
};

export type SubmitRequest = { day: string; placement: Placement };

export type SubmitResponse = {
  type: 'submit';
  result: MyResult;
  streak: number;
  players: number;
  avgPct: number;
  top: LeaderRow[];
};

export type ErrorResponse = { status: 'error'; message: string };
