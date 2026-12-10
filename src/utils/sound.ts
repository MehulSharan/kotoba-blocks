// src/utils/sound.ts — one sound vocabulary for the whole app (the audio
// twin of haptics.ts). All clips: Kenney "Interface Sounds" pack
// (kenney.nl), CC0 — no attribution required; credited in Settings anyway.
// (.mp3 — Metro's default asset list doesn't include .ogg; mp3 keeps this
// dependency-free with zero metro config.)
//
// Every call is fire-and-forget and can never crash the game. expo-audio
// has no preload API as of SDK 58, so a fresh createAudioPlayer per play
// would add double-digit-ms hitches to the payout replay — and a single
// player can't overlap itself when ticks fire every ~80ms. So each sound
// owns a small POOL, built lazily on first use and rotated round-robin.
// Rapid-fire sounds get deeper pools; the total stays under ~20 players.
// Respects the Settings toggle at call time, exactly like haptics.

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSettingsStore } from '@/store/settingsStore';

export type SoundName =
  | 'deal' // the tray is dealt (round start)
  | 'tap' // correct tap — pitch climbs with the combo (rate below)
  | 'fill' // review: MISSED IT — the card drops back into the deck (the
  //          soft thud that used to layer under tap; squishy there, but
  //          exactly right as a gentle re-file in review)
  | 'wrong' // wrong tap
  | 'tick' // payout: a block lands its chips · review: GOT IT — pitch
  //          climbs with the session combo, like the game's tap ladder
  | 'mult' // payout: a multiplier lands (louder + higher per tier)
  | 'total' // payout: the total lands
  | 'perfect' // payout: a PERFECT round · review: a word reaches box 5
  | 'heart' // a heart is lost
  | 'gameover' // the last heart is lost
  | 'ui' // share press — its first wiring (menu taps may join later)
  | 'flip'; // onboarding card advance

const FILES: Record<SoundName, number> = {
  deal: require('../../assets/audio/deal.mp3'),
  tap: require('../../assets/audio/tap.mp3'),
  fill: require('../../assets/audio/fill.mp3'),
  wrong: require('../../assets/audio/wrong.mp3'),
  tick: require('../../assets/audio/tick.mp3'),
  mult: require('../../assets/audio/mult.mp3'),
  total: require('../../assets/audio/total.mp3'),
  perfect: require('../../assets/audio/perfect.mp3'),
  heart: require('../../assets/audio/heart.mp3'),
  gameover: require('../../assets/audio/gameover.mp3'),
  ui: require('../../assets/audio/ui.mp3'),
  flip: require('../../assets/audio/flip.mp3'),
};

// Rapid sounds must overlap themselves → deeper pools.
const POOL_SIZE: Record<SoundName, number> = {
  tick: 4,
  tap: 3,
  fill: 2,
  wrong: 2,
  mult: 2,
  ui: 2,
  deal: 1,
  total: 1,
  perfect: 1,
  heart: 1,
  gameover: 1,
  flip: 1,
};

const pools = new Map<SoundName, AudioPlayer[]>();
const cursor = new Map<SoundName, number>();
let modeArmed = false;

/** Game audio should play even when the phone is silenced — and it must
 *  NEVER interrupt the player's own music: these are garnish sounds, not
 *  the meal. `mixWithOthers` is the whole point: on Android it skips the
 *  audio-focus request entirely (the unset default would grab transient
 *  focus and duck/pause whatever else is playing — the in-field report),
 *  and web's setAudioModeAsync is a no-op. One attempt, ever — if the
 *  platform refuses (exotic device), remember and never bother it again. */
function armAudioMode() {
  if (modeArmed) return;
  modeArmed = true;
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {
    /* audio mode is best-effort */
  });
}

/**
 * Play a sound effect. `volume` 0..1; `rate` 0.1..2 (pitch + speed —
 * Android supports the full range, web is browser-dependent). Both are
 * optional and safe on every platform.
 */
export function sound(name: SoundName, opts: { volume?: number; rate?: number } = {}) {
  if (!useSettingsStore.getState().sound) return;
  try {
    armAudioMode();
    let pool = pools.get(name);
    if (!pool || pool.length < POOL_SIZE[name]) {
      const p = pool ?? [];
      while (p.length < POOL_SIZE[name]) p.push(createAudioPlayer(FILES[name]));
      pools.set(name, p);
      pool = p;
    }
    const idx = (cursor.get(name) ?? 0) % pool.length;
    cursor.set(name, idx + 1);
    const player = pool[idx];
    player.volume = Math.max(0, Math.min(1, opts.volume ?? 1));
    if (opts.rate !== undefined) {
      player.playbackRate = Math.max(0.1, Math.min(2, opts.rate));
    }
    player.seekTo(0);
    player.play();
  } catch {
    // No audio here (no user gesture yet on web, silent-mode quirk,
    // headless test rig) — feedback must never take the game down.
  }
}

/** Hand the players back when the sound-heavy screen unmounts. Pools
 *  rebuild lazily wherever the next sound fires — no preload, no warmup. */
export function releaseSounds() {
  for (const pool of pools.values()) {
    for (const p of pool) {
      try {
        p.release();
      } catch {
        /* already gone */
      }
    }
  }
  pools.clear();
  cursor.clear();
}
