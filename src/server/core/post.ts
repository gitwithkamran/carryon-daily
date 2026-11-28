import { reddit } from '@devvit/web/server';
import { dayKey, getPuzzle } from '../../shared/puzzle';

export const createPost = async () => {
  const p = getPuzzle(dayKey());
  return await reddit.submitCustomPost({
    title: `🧳 Carry-On #${p.number}: ${p.trip.season} in ${p.trip.city}. Can you pack the perfect cabin bag?`,
  });
};
