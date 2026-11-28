# 🧳 Carry-On: the daily packing puzzle

**Every day, everyone on Reddit gets the same trip, the same 12 items and the same 7 kg cabin bag. Pack the most useful things you can.**

Built with Devvit Web (React + Hono + Redis) for Reddit's Game of the Day Hackathon.

## How to play

1. Today's trip appears, for example *"Winter city break in Oslo. It is −6 °C. Stay warm."*
2. Tap an item, rotate it if you need to, then tap the suitcase to place it. Tap a packed item to take it out again.
3. Watch the **weight meter**: the bag can't close above 7 kg.
4. The trip changes what matters. A swimsuit is worth **double** in Lisbon and almost nothing in Oslo. Don't forget your passport.
5. **Zip it & fly** to lock in your one official attempt for the day.

## The daily loop

- **The same puzzle for everyone**, generated from the UTC date, so comments become a place to compare strategies.
- **Calibrated difficulty:** a built-in exact solver calculates the perfect pack each day, and players see their **% of perfect**.
- **Result card:** score, weight, rank among today's travellers, community average, top-5 leaderboard and a **🔥 streak**.
- **Share in the comments:** an emoji result card (`🟩🟩🟩🟩🟩🟩🟩🟩⬜⬜ 82%`) copies with one tap.
- **No cheating:** every pack is checked again on the server before it's scored.

## Tech

- `src/shared/puzzle.ts`: seeded daily generator, shape rotation, validation and the branch-and-bound solver.
- `src/server/routes/api.ts`: `/api/init` and `/api/submit`, plus Redis for results, the daily leaderboard (sorted set), averages and streaks.
- `src/client/game.tsx`: the packing UI (React + Tailwind), with ghost preview, rotation and a live weight bar.
- `src/client/splash.tsx`: the lightweight inline feed card with today's trip.

## Development

```bash
npm install
npm run dev      # devvit playtest
npm run deploy   # type-check, lint, upload
```
