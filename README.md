# Kotoba Blocks 🧱

A Japanese sentence-building puzzle game. Study a real Japanese sentence as word blocks, then rebuild it by tapping the blocks in order — under a clock, with hearts, combos and Balatro-style payout theatre. Built with Expo (React Native), targeting Android first.

**v0.3.0**

## The loop

- **PLAY** — three difficulty doors (ゆっくり / ふつう / いそぐ: more score, fewer hearts, faster clocks; N4 sentences mix in as difficulty allows). 10 rounds per run: study untimed (you press READY), then build against the clock. Wrong taps cost time and file the word into your **Notes**.
- **Tutorial** — first open walks you through three guided solves (glow-assisted → hint button → solo). Replayable any time from Home or Settings.
- **Collection** — every sentence in the 35,070-sentence bank. Discovered sentences (solved ones) show their English and open into the proper block order; the rest are locked silhouettes. 13 milestone badges.
- **Recall (おもいだす)** — a quiz mode on your discovered sentences: pick which of 3 block orders rebuilds the English prompt. Same scoring economy, no clock.
- **Notes (SRS)** — wrong taps auto-save the word with its sentence; a Leitner-box review (0/1/2/4/7/15 days) drills them.
- **Share** — the run summary renders as a shareable card (PNG on device, download on web).

## Stack

Expo SDK 58 · React Native 0.88 · React 19 · expo-router · zustand (persisted via AsyncStorage) · Reanimated 4 · TypeScript.

## Setup

```bash
npm install
npx expo start          # dev server (Expo Go works for the JS-only features)
npx tsc --noEmit        # typecheck
```

The sentence data lives in `src/assets/data/sentences.{n5,n4}.json` (35,070 real Tatoeba sentences, CC BY 2.0 FR attribution in Settings).

## Development

`scripts/` holds the data pipeline and the verification rigs:

- **Data pipeline** — `bank-fix.js` (romaji/gloss repair pass), `bank-ship.js` (emits the shipped asset from the masters in `scripts/banks-fixed/`), `bank-qc.js --strict` (7 hard quality gates), `bank-dup-sim.js` (proves every sentence completable), `sd-deal.js` (offline deal predictor).
- **Rigs** — `test-fixed-stage.sh`, `test-sweep-{a,b,c}.sh`, `test-share.sh`, `test-android-frames.sh`, `test-features.sh` (~680 runtime checks total). They build/serve the web export (`rm -rf dist && npx expo export --platform web`), drive it with real pointer events and assert geometry, behavior, persistence and the new features. Run one:

```bash
bash scripts/test-fixed-stage.sh
```

Rigs assume the repo layout (paths are repo-relative). Screenshots/probes are written next to the scripts (gitignored).

## Conventions (see `AGENTS.md` too)

- Every tunable number lives in `src/game/balance.ts`. Pure game logic in `src/game/` (no React); screens are feel.
- Never-starve wrap rows; visibility flips are styling-only; the bank never moves under a tap.
- New behavior gets a rig check.

## Data license

Sentences: [Tatoeba Project](https://tatoeba.org) (CC BY 2.0 FR). Vocabulary list: elzup/jlpt-word-list (MIT). Full credits ship in Settings.
