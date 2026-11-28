import { Hono } from 'hono';
import { redis } from '@devvit/web/server';
import { createPost } from '../core/post';
import { dayKey } from '../../shared/puzzle';

export const scheduler = new Hono();

// Runs every day at 00:01 UTC: posts the new daily puzzle once per day.
scheduler.post('/daily-post', async (c) => {
  const day = dayKey();
  const key = `posted:${day}`;
  if (await redis.get(key)) return c.json({ status: 'skipped' }, 200);
  const post = await createPost();
  await redis.set(key, post.id);
  return c.json({ status: 'ok', postId: post.id }, 200);
});
