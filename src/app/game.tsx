// src/app/game.tsx — THE GAME. One continuous play surface on a FIXED
// STAGE: the English prompt up top, the sentence skeleton dead center
// (taking most of the space), the word bank glued to the bottom. The bank
// is dealt once per round and then frozen — tapping a word hollows its
// cell in place (the empty block takes the space) while the word
// materializes inside its outline above — and the skeleton is a row of
// identical tiles (one shared width per sentence), so the outlines leak
// nothing about which word goes where. On small screens a long round can
// outgrow the stage: the skeleton keeps its full height and the bank's
// frame is bounded to what fits, its rows scrolling inside it (the study
// grid scrolls the same way) — every word stays reachable, and the bound
// holds from the deal, so the flip still moves nothing. Nothing under
// your thumb ever moves. Each round opens UNTIMED in study: the sentence
// sits as cards, the bank below is inert, and the clock bar waits — full, armed, not
// draining — until you press READY. That button is the whole gate, and
// it exists because the field playtest said so: a ticking study clock
// plus a hidden "first tap starts the timer" rule was the #1 source of
// first-run overwhelm, and a language app should let you READ first.
// READY arms the build clock, the cards flip into the skeleton, and the
// loop never waits again: land the last block and a Balatro-style payout
// replays the math — chips tick in block by block, then each multiplier
// lands, then the total ticks up into the HUD. After study, taps only
// ever skip ahead, never wait.
// Juice scales with magnitude (the JUICE table below): the same effects at
// every size — the dial just climbs as the numbers do — and every beat has
// a voice (utils/sound.ts, Kenney CC0): the combo climbs in pitch, the
// payout ticks accelerate, perfection gets its own fanfare. Loss has a
// pulse too — a dying heart punches, the clock throbs in its final
// quarter — and the tightest escapes (< 15% left) get the CLUTCH stamp.
// All the math lives in game/balance.ts + game/engine.ts. This file is feel.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeInDown,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Screen } from '@/components/Screen';
import { WordChip } from '@/components/WordChip';
import {
  BALANCE,
  DIFFICULTIES,
  runTierMult,
  type DifficultyKey,
} from '@/game/balance';
import {
  heartBonus,
  makeRound,
  scoreRound,
  type RoundPlan,
  type ScoreBreakdown,
} from '@/game/engine';
import { makeRunSeed, mulberry32 } from '@/game/rng';
import type { Block } from '@/game/types';
import { useMetaStore } from '@/store/metaStore';
import { useNotesStore } from '@/store/notesStore';
import { useDiscoveryStore } from '@/store/discoveryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { haptic, type HapticKind } from '@/utils/haptics';
import { releaseSounds, sound } from '@/utils/sound';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

type Phase = 'study' | 'build' | 'payout' | 'roundEnd';

interface RunTally {
  correctTaps: number;
  wrongTaps: number;
  perfectRounds: number;
  noteIds: string[]; // every distinct note touched (new or re-stumbled)
  newNoteIds: string[]; // notes that didn't exist before this tap
}

/** Everything the payout replay needs to walk through the round's math. */
interface PayoutState {
  bd: ScoreBreakdown;
  base: number; // run score before this round landed
  step: number; // 0..steps — how far the replay has played
  steps: number; // wordCount + visible multipliers
  wc: number; // blocks in the sentence
  mults: { label: string; v: number }[]; // multipliers worth showing (not ×1)
  clutchSecs: number | null; // finished under 15% of the clock — the CLUTCH stamp
}

/* ---- juice ---------------------------------------------------------------
 * Balatro's loudest lesson: magnitude should LOOK like magnitude. The
 * effects never change — pop, heat, weight, jolt — but the dial climbs
 * with the number. Pure presentation: the engine/balance math is untouched. */
interface JuiceTier {
  popAmp: number; // number-pop amplitude
  popInMs: number;
  popOutMs: number;
  holdMs: number; // extra hold on the final total (base 950ms)
  hud: string; // HUD score color — the run heats up as it grows
  total: string; // payout total color
  totalBig: boolean; // jackpot font bump on the final total
  chipsBg: string;
  chipsBorder: string;
  multBg: string;
  multBorder: string;
  lift: number; // plate elevation — big numbers carry weight
  shake: number; // payout-panel jolt in px (0 = none)
  beat: HapticKind; // when a multiplier lands
  land: HapticKind; // when the total lands
}

const JUICE: JuiceTier[] = [
  { popAmp: 1.14, popInMs: 80, popOutMs: 150, holdMs: 0, hud: colors.ink, total: colors.sunDeep, totalBig: false, chipsBg: colors.sun, chipsBorder: colors.sunDeep, multBg: colors.danger, multBorder: colors.dangerDeep, lift: 0, shake: 0, beat: 'light', land: 'success' },
  { popAmp: 1.2, popInMs: 85, popOutMs: 155, holdMs: 100, hud: colors.ink, total: colors.sunDeep, totalBig: false, chipsBg: colors.sunDeep, chipsBorder: colors.sunDeep, multBg: colors.dangerDeep, multBorder: colors.dangerDeep, lift: 3, shake: 0, beat: 'light', land: 'success' },
  { popAmp: 1.28, popInMs: 95, popOutMs: 165, holdMs: 200, hud: colors.sunDeep, total: colors.primary, totalBig: false, chipsBg: colors.sunDeep, chipsBorder: colors.primaryDeep, multBg: colors.dangerDeep, multBorder: colors.dangerDeep, lift: 5, shake: 5, beat: 'medium', land: 'heavy' },
  { popAmp: 1.36, popInMs: 105, popOutMs: 175, holdMs: 350, hud: colors.danger, total: colors.danger, totalBig: true, chipsBg: colors.sunDeep, chipsBorder: colors.dangerDeep, multBg: colors.dangerDeep, multBorder: colors.dangerDeep, lift: 8, shake: 8, beat: 'heavy', land: 'heavy' },
  { popAmp: 1.45, popInMs: 115, popOutMs: 190, holdMs: 500, hud: colors.dangerDeep, total: colors.dangerDeep, totalBig: true, chipsBg: colors.sunDeep, chipsBorder: colors.dangerDeep, multBg: colors.dangerDeep, multBorder: colors.dangerDeep, lift: 12, shake: 12, beat: 'heavy', land: 'heavy' },
];

/* One ladder per scale of number — a ×40 mult and a 4,000 score are both
 * "big". Each number is judged on the dial it lives on. */
const tierChips = (v: number) => (v >= 80 ? 3 : v >= 60 ? 2 : v >= 40 ? 1 : 0);
const tierMult = (v: number) => (v >= 30 ? 3 : v >= 10 ? 2 : v >= 4 ? 1 : 0);
const tierScore = (v: number) =>
  v >= 20000 ? 4 : v >= 5000 ? 3 : v >= 1000 ? 2 : v >= 200 ? 1 : 0;

/* Slot text size (WordChip s.surface = body + 3) — used by the uniform
 * tile-width estimate below. Keep in sync if the chip font changes. */
const SLOT_FONT = fontSizes.body + 3;

/** Scale-pop when `dep` changes (0 = never). Every number that lands
 *  bounces — bigger numbers bounce bigger. */
function usePop(dep: number, j: JuiceTier) {
  const sv = useSharedValue(1);
  useEffect(() => {
    if (dep === 0) return;
    sv.value = withSequence(
      withTiming(j.popAmp, { duration: j.popInMs }),
      withTiming(1, { duration: j.popOutMs }),
    );
  }, [dep, j, sv]);
  return useAnimatedStyle(() => ({ transform: [{ scale: sv.value }] }));
}

/** Lateral jolt when `dep` changes. The payout panel shakes, never the
 *  HUD — the ticking score is the anchor you read the chaos against. */
function useShake(dep: number, amp: number) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  useEffect(() => {
    if (dep === 0 || amp <= 0) return;
    tx.value = withSequence(
      withTiming(-amp, { duration: 40 }),
      withTiming(amp, { duration: 55 }),
      withTiming(-amp * 0.55, { duration: 45 }),
      withTiming(amp * 0.55, { duration: 45 }),
      withTiming(0, { duration: 40 }),
    );
    ty.value = withSequence(
      withTiming(amp * 0.4, { duration: 45 }),
      withTiming(-amp * 0.4, { duration: 55 }),
      withTiming(0, { duration: 45 }),
    );
  }, [dep, amp, tx, ty]);
  return useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }],
  }));
}

/** One heart in the HUD row. The glyph swap (❤️→🤍) is instant state —
 *  the DRAMA is a transform punch on the specific heart that died, so a
 *  lost life is felt in the HUD, not just heard. The last heart dies
 *  bigger and slower: it takes the whole run down with it. */
function HeartGlyph({
  alive,
  dyingKey,
  last,
}: {
  alive: boolean;
  dyingKey: number; // bumps exactly when THIS heart dies (0 = never)
  last: boolean; // the run ends on this heart
}) {
  const sv = useSharedValue(1);
  useEffect(() => {
    if (dyingKey === 0 || alive) return;
    sv.value = withSequence(
      withTiming(last ? 1.6 : 1.35, { duration: last ? 140 : 110 }),
      withTiming(last ? 0.55 : 0.7, { duration: last ? 210 : 150 }),
      withTiming(1, { duration: last ? 170 : 110 }),
    );
  }, [dyingKey, alive, last, sv]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: sv.value }] }));
  return (
    <Animated.View style={st}>
      <Text style={s.heart}>{alive ? '❤️' : '🤍'}</Text>
    </Animated.View>
  );
}

export default function GameScreen() {
  const raw = useLocalSearchParams<{ difficulty: string }>().difficulty;
  const key: DifficultyKey = DIFFICULTIES.includes(raw as DifficultyKey)
    ? (raw as DifficultyKey)
    : 'easy';
  const d = BALANCE.difficulties[key];

  const romajiOn = useSettingsStore((s) => s.romajiSubtext);
  // The first-run coach gate: false until the user finishes (or skips)
  // onboarding — and briefly false for returning players too, until the
  // persisted store rehydrates. Either way it flips to true exactly once,
  // and the deal effect below fires then and only then.
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const recordGame = useMetaStore((s) => s.recordGame);
  const addNote = useNotesStore((s) => s.addNote);
  const discover = useDiscoveryStore((s) => s.discover);

  // ---- run + round state -------------------------------------------------
  const [phase, setPhase] = useState<Phase>('study');
  const [plan, setPlan] = useState<RoundPlan | null>(null);
  const [round, setRound] = useState(1);
  const [hearts, setHearts] = useState(d.hearts);
  const [score, setScore] = useState(0);
  const [payout, setPayout] = useState<PayoutState | null>(null);
  const [roundFailed, setRoundFailed] = useState(false);
  const [placed, setPlaced] = useState<Block[]>([]);
  const [usedIdx, setUsedIdx] = useState<Set<number>>(new Set());
  const [combo, setCombo] = useState(0);
  const [wrongIdx, setWrongIdx] = useState(-1);
  const [shakeKey, setShakeKey] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0); // ms
  // Visible proof a note was filed: the wrong tap flashes a "saved" pill.
  // The save itself is synchronous (zustand set on every tap) — this is
  // the receipt, so "did it save?" never has to be a question.
  const [savedTip, setSavedTip] = useState<{ key: number; word: string } | null>(null);

  // ---- refs: the mutable truth timers and handlers read -------------------
  const randRef = useRef(mulberry32(makeRunSeed()));
  const usedIdsRef = useRef<Set<number>>(new Set());
  const perfectRef = useRef(0); // consecutive perfect rounds (tier ladder)
  const roundWrongRef = useRef(0); // wrong taps this round
  const tallyRef = useRef<RunTally>({
    correctTaps: 0,
    wrongTaps: 0,
    perfectRounds: 0,
    noteIds: [],
    newNoteIds: [],
  });
  const endAtRef = useRef(0); // wall-clock deadline of the current phase timer
  const phaseRef = useRef<Phase>('study');
  // Background fairness: while the app is out of focus, the REMAINING time
  // (not the deadline) is what's true. Snapshot on the way out, restore on
  // the way back in — see the AppState listener near the timer.
  const pausedLeftRef = useRef<number | null>(null);

  // ---- round lifecycle -----------------------------------------------------

  const startRound = (r: number) => {
    const p = makeRound({ round: r, difficulty: key, rand: randRef.current, excludeIds: usedIdsRef.current });
    usedIdsRef.current.add(p.sentence.id);
    roundWrongRef.current = 0;
    setPlan(p);
    setRound(r);
    setPlaced([]);
    setUsedIdx(new Set());
    setCombo(0);
    setPayout(null);
    setRoundFailed(false);
    setWrongIdx(-1);
    setSavedTip(null);
    phaseRef.current = 'study';
    setPhase('study');
    endAtRef.current = 0; // study is untimed — READY arms the clock
    setTimeLeft(0); // the bar renders full while study waits (see pct)
    pausedLeftRef.current = null; // no deadline — any pending pause is void
    // a low, soft ascending swell — a new hand arriving, not a fanfare
    sound('deal', { volume: 0.55 });
  };

  // The first deal waits for the onboarding gate — and, incidentally, for
  // settings hydration: hasOnboarded flips true once the persisted store
  // lands, which re-runs this effect exactly once for returning players.
  useEffect(() => {
    if (!hasOnboarded) return;
    startRound(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasOnboarded]);

  /** READY pressed: the study gate opens and the clock arms. Study is
   *  untimed on purpose — reading Japanese at your own pace is the point
   *  of the gate (the old "first tap starts the clock" flow was the #1
   *  first-run overwhelm in the field playtest). There is no auto path
   *  anymore: the button is the only way in. */
  const beginBuild = () => {
    if (phaseRef.current !== 'study' || !plan) return;
    phaseRef.current = 'build';
    setPhase('build');
    endAtRef.current = Date.now() + plan.buildSecs * 1000;
    setTimeLeft(plan.buildSecs * 1000);
    pausedLeftRef.current = null; // fresh clock — any pending pause is void
  };

  /** The one button in the loop. Its press is the page turning: reading
   *  is over, building begins — the same voice the onboarding cards use. */
  const onReady = () => {
    haptic('light');
    sound('flip', { volume: 0.7 });
    beginBuild();
  };

  const saveNote = (b: Block) => {
    if (!plan) return;
    const note = addNote(b, plan.sentence, plan.level);
    if (!tallyRef.current.noteIds.includes(note.id)) {
      tallyRef.current.noteIds.push(note.id);
    }
    // wrongCount 1 + rightCount 0 = this tap created the note; anything
    // else is a re-stumble of a note you already had (updated, not added).
    const isNew = note.wrongCount === 1 && note.rightCount === 0;
    if (isNew && !tallyRef.current.newNoteIds.includes(note.id)) {
      tallyRef.current.newNoteIds.push(note.id);
    }
    setSavedTip({ key: Date.now(), word: b.s });
  };

  // the receipt fades itself out; a rapid second wrong tap re-keys it
  useEffect(() => {
    if (!savedTip) return;
    const id = setTimeout(() => setSavedTip(null), 1200);
    return () => clearTimeout(id);
  }, [savedTip]);

  const completeRound = (wordCount: number, finalCombo: number) => {
    if (!plan) return;
    // The sentence is SOLVED — it enters the collection (and the recall
    // pool). Fire before the payout theatre so the ledger is committed
    // even if the player quits mid-replay.
    discover(plan.sentence.id);
    const secsRemaining = Math.max(0, (endAtRef.current - Date.now()) / 1000);
    const bd = scoreRound({
      wordCount,
      consecutiveCorrect: finalCombo,
      consecutivePerfect: perfectRef.current,
      buildSecs: plan.buildSecs,
      secsRemaining,
      difficulty: key,
    });
    if (roundWrongRef.current === 0) {
      perfectRef.current += 1;
      tallyRef.current.perfectRounds += 1;
    }
    const mults = [
      { label: 'combo', v: bd.comboMult },
      { label: 'tier', v: bd.tierMult },
      { label: 'speed', v: bd.speedMult },
      { label: d.romaji, v: bd.diffMult },
    ].filter((m) => m.v !== 1);
    // CLUTCH: finished with under 15% of the build clock left — too tight
    // for the engine to pay a speed bonus (that takes a full 25%), but
    // the tightest escapes are the best stories. The stamp tells it.
    const frac = plan.buildSecs > 0 ? secsRemaining / plan.buildSecs : 0;
    const clutchSecs = frac > 0 && frac < 0.15 ? secsRemaining : null;
    if (clutchSecs !== null) {
      haptic('medium');
      // the clutch voice: the biggest multiplier's landing, cracked up a
      // notch — you just banked the round with nothing to spare
      sound('mult', { volume: 1.0, rate: 1.35 });
    }
    // Commit the truth immediately (quit/results math stays simple); the
    // HUD replays it theatrically — payout.base + the running ticker.
    setPayout({
      bd,
      base: score,
      step: 0,
      steps: wordCount + mults.length,
      wc: wordCount,
      mults,
      clutchSecs,
    });
    setScore((s) => s + bd.total);
    phaseRef.current = 'payout';
    setPhase('payout');
  };

  const failRound = () => {
    if (!plan) return;
    // The block that stumped you goes straight into your notes.
    const target = plan.sentence.blocks[placed.length];
    if (target) saveNote(target);
    perfectRef.current = 0;
    setRoundFailed(true);
    setHearts((h) => h - 1);
    phaseRef.current = 'roundEnd';
    setPhase('roundEnd');
    haptic('error');
    // the LAST heart gets the descending sting instead of a thud
    sound(hearts <= 1 ? 'gameover' : 'heart', { volume: 0.85 });
  };

  const tapTray = (i: number, block: Block) => {
    if (!plan) return;
    pausedLeftRef.current = null; // a tap means we're live — void any pause
    // The READY gate: during study the bank is inert — study waits for
    // the button (see onReady). During payout/roundEnd the tray is just
    // the space holder under the panel; advance() owns those taps.
    if (phaseRef.current !== 'build') return;

    setWrongIdx(-1);
    const target = plan.sentence.blocks[placed.length];
    if (!target) return;

    if (block.s === target.s && block.r === target.r) {
      const nextPlaced = [...placed, block];
      const nextUsed = new Set(usedIdx);
      nextUsed.add(i);
      setPlaced(nextPlaced);
      setUsedIdx(nextUsed);
      setCombo((c) => c + 1);
      tallyRef.current.correctTaps += 1;
      // three dials climb together: the tick's pitch (sound below), the
      // combo line's color (warm at 5, hot at 8), and the haptic's weight
      // — light → medium → heavy on those same 5/8 thresholds
      haptic(combo >= 8 ? 'heavy' : combo >= 5 ? 'medium' : 'light');
      // The combo ladder is AUDIBLE: every correct tap plays the same
      // soft glass tick a touch higher — the run literally climbs in
      // pitch. One clean layer only: the low thud that used to sit under
      // this read as "squishy" in playtest, so it's gone.
      sound('tap', { volume: 0.65, rate: Math.min(1.6, 1 + combo * 0.06) });
      if (nextPlaced.length === plan.sentence.blocks.length) {
        completeRound(nextPlaced.length, combo + 1);
      }
    } else {
      tallyRef.current.wrongTaps += 1;
      roundWrongRef.current += 1;
      setCombo(0);
      setWrongIdx(i);
      setShakeKey((k) => k + 1);
      endAtRef.current -= BALANCE.wrongTapPenaltySec * 1000;
      haptic('error');
      sound('wrong', { volume: 0.8 });
      saveNote(target);
    }
  };

  // ---- the one true timer ---------------------------------------------------
  // A single 100ms interval per phase; the tick handler lives in a ref so
  // it always sees fresh state without re-arming the interval every render.

  const tickRef = useRef<() => void>(() => {});
  useEffect(() => {
    tickRef.current = () => {
      if (phaseRef.current === 'build') failRound();
    };
  });

  useEffect(() => {
    if (phase !== 'build') return; // study has no deadline to enforce
    const id = setInterval(() => {
      // Out of focus: frozen, not draining. The interval is the primary
      // OBSERVER of focus on platforms where AppState events lag — it
      // reads currentState live every tick and funnels through syncPause.
      syncPauseRef.current(AppState.currentState === 'active');
      if (AppState.currentState !== 'active') return;
      const left = Math.max(0, endAtRef.current - Date.now());
      setTimeLeft(left);
      if (left <= 0) tickRef.current();
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  // ---- background fairness ---------------------------------------------------
  // The deadline is wall-clock, but time spent OUTSIDE the app must not
  // count against you. The pause is OBSERVED twice, idempotently, and
  // both paths funnel through one syncPause(): the AppState listener (the
  // standard native signal — fires on Android/iOS even when JS timers are
  // suspended) and the timer interval itself (which reads currentState
  // live every tick — the belt to the listener's suspenders on platforms
  // where events lag). First observer out snapshots the remaining time;
  // first one back restores the deadline. Any clock reset (new round,
  // READY press) voids a pending snapshot so a stale one can never
  // corrupt a fresh deadline.
  const syncPauseRef = useRef((active: boolean) => {});
  useEffect(() => {
    syncPauseRef.current = (active: boolean) => {
      if (phaseRef.current !== 'build') {
        pausedLeftRef.current = null; // no deadline in play (study/payout/roundEnd)
        return;
      }
      if (active) {
        if (pausedLeftRef.current !== null) {
          endAtRef.current = Date.now() + pausedLeftRef.current;
          pausedLeftRef.current = null;
        }
      } else if (pausedLeftRef.current === null) {
        pausedLeftRef.current = Math.max(0, endAtRef.current - Date.now());
      }
    };
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) =>
      syncPauseRef.current(st === 'active'),
    );
    return () => sub.remove();
  }, []);

  // ---- run end ---------------------------------------------------------------

  const finishRun = () => {
    const bonus = heartBonus(score, hearts);
    const finalScore = score + bonus;
    const roundsDone = Math.max(0, round - 1); // a failed round doesn't count
    const prevBest = useMetaStore.getState().bestScore[key] ?? 0;
    recordGame(key, finalScore, roundsDone);
    const t = tallyRef.current;
    const taps = t.correctTaps + t.wrongTaps;
    router.replace({
      pathname: '/results',
      params: {
        score: String(finalScore),
        baseScore: String(score),
        bonus: String(bonus),
        hearts: String(hearts),
        rounds: String(roundsDone),
        difficulty: key,
        accuracy: String(taps > 0 ? Math.round((t.correctTaps / taps) * 100) : 100),
        perfect: String(t.perfectRounds),
        notes: String(t.newNoteIds.length), // NEW notes — re-stumbles refresh existing ones
        best: finalScore > prevBest && finalScore > 0 ? '1' : '0',
      },
    });
  };

  const nextRound = () => {
    if (hearts <= 0) {
      finishRun();
      return;
    }
    startRound(round + 1);
  };

  /** Tap during payout/round-end: first tap skips the replay to its final
   *  state, the next one (or the clock) moves on. Never a dead tap. */
  const advance = () => {
    if (phaseRef.current === 'payout' && payout) {
      if (payout.step < payout.steps) {
        setPayout({ ...payout, step: payout.steps });
        return;
      }
      nextRound();
      return;
    }
    if (phaseRef.current === 'roundEnd') nextRound();
  };

  const quit = () => {
    const completed =
      phase === 'payout' || (phase === 'roundEnd' && !roundFailed) ? round : round - 1;
    Alert.alert('Quit run?', 'Your score so far still counts toward your streak.', [
      { text: 'Keep playing', style: 'cancel' },
      {
        text: 'Quit',
        style: 'destructive',
        onPress: () => {
          if (completed > 0 || score > 0) recordGame(key, score, completed);
          router.back();
        },
      },
    ]);
  };

  // Hardware back = the ✕ quit. A run you've put taps into deserves the
  // confirm dialog; a round you haven't touched yet pops out freely. quit()
  // reads live state, so the Android subscription (armed once) routes
  // through a ref to always reach the fresh closure — same pattern as tickRef.
  const quitRef = useRef(quit);
  useEffect(() => {
    quitRef.current = quit;
  });

  // The sound pools live for the run; hand the players back when the
  // screen goes. They rebuild lazily wherever the next sound fires.
  useEffect(() => () => releaseSounds(), []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const t = tallyRef.current;
      if (t.correctTaps + t.wrongTaps === 0) return false; // nothing invested
      quitRef.current();
      return true; // the Alert owns the exit from here
    });
    return () => sub.remove();
  }, []);

  // ---- payout replay + auto-advance ------------------------------------------
  // The replay is a tempo instrument: blocks land in an accelerando (the
  // taller the stack, the faster they drop), multipliers land slower the
  // bigger they are, and the hold at the end stretches with the total.
  // Every step of the way, the HUD score ticks up in lockstep.

  useEffect(() => {
    if (phase === 'payout' && payout) {
      if (payout.step >= payout.steps) {
        const j = JUICE[tierScore(payout.bd.total)];
        haptic(j.land);
        // Perfection gets its own fanfare — the sound teaches the streak
        // before the badge ever does.
        sound(roundWrongRef.current === 0 ? 'perfect' : 'total', { volume: 0.9 });
        const id = setTimeout(nextRound, 950 + j.holdMs);
        return () => clearTimeout(id);
      }
      const isBlock = payout.step < payout.wc;
      if (isBlock) {
        // accelerando: 140ms at the first block, ~85ms by the last — the
        // ticks climb in pitch with the stack
        const id = setTimeout(() => {
          setPayout((p) => (p ? { ...p, step: p.step + 1 } : p));
          sound('tick', { volume: 0.5, rate: 1 + payout.step * 0.04 });
        }, Math.max(80, 140 - payout.step * 8));
        return () => clearTimeout(id);
      }
      const upto = payout.step - payout.wc; // index of the mult now landing
      const after = payout.mults
        .slice(0, upto + 1)
        .reduce((a, mm) => a * mm.v, 1); // the product once it lands
      const t = tierMult(after);
      const id = setTimeout(() => {
        setPayout((p) => (p ? { ...p, step: p.step + 1 } : p));
        haptic(JUICE[t].beat);
        // bigger multipliers land louder AND higher — the same tier ladder
        // the visuals and haptics climb
        sound('mult', { volume: 0.55 + t * 0.15, rate: 1 + t * 0.1 });
      }, 240 + t * 70);
      return () => clearTimeout(id);
    }
    if (phase === 'roundEnd') {
      const id = setTimeout(nextRound, hearts <= 0 ? 1800 : 1600);
      return () => clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, payout, hearts]);

  // ---- derived render values -------------------------------------------------

  const phaseSecs = plan ? plan.buildSecs : 0; // study has no clock (READY arms it)
  const pct =
    phase === 'study'
      ? 100 // armed and waiting — a full bar, honestly not draining
      : phaseSecs > 0
        ? Math.max(0, Math.min(100, (timeLeft / (phaseSecs * 1000)) * 100))
        : 0;
  const timerColor = pct > 50 ? colors.secondary : pct > 25 ? colors.sun : colors.danger;
  const tier = runTierMult(perfectRef.current);
  const gameOver = hearts <= 0;

  /* ---- the uniform tile width (zero-leak skeleton) ---------------------
   * Every outline in the skeleton is the SAME width, sized once to the
   * sentence's longest word — so an outline can't hint which word goes
   * where. It reveals nothing the tray doesn't already show (the words
   * are all visible in the bank). Width is estimated from glyph classes
   * (CJK advance ≈ the font size, Latin ≈ 0.7×) with generous padding —
   * a clipped glyph would be a worse bug than a generous tile, and the
   * chip's numberOfLines/font-fit guard is the backstop. Filled tiles
   * keep the exact same width (the word centers inside), so filling is
   * still a styling flip, never geometry. */
  const slotWidth = useMemo(() => {
    if (!plan) return undefined;
    const est = (t: string) => {
      let w = 0;
      for (const ch of t) w += /[\x20-\x7E]/.test(ch) ? SLOT_FONT * 0.7 : SLOT_FONT * 1.12;
      return w;
    };
    const maxW = Math.max(...plan.sentence.blocks.map((b) => est(b.s)));
    // + tile horizontal padding (2×sm — tiles run tighter than tray chips)
    // + borders (2×2) + 2px grace; floor 60 keeps one-tile skeletons from
    // looking lost, ceiling 240 is a pathological-data guard. Slimmer
    // tiles = more sentences fit one row, wraps split 2+2 not 2+1.
    return Math.max(60, Math.min(240, Math.ceil(maxW + 2 * spacing.sm + 6)));
  }, [plan]);

  // ---- payout replay math (flat while no payout is running) ------------------
  const chipsNow = payout ? Math.min(payout.step, payout.wc) * BALANCE.chips.word : 0;
  const multsDone = payout
    ? Math.max(0, Math.min(payout.step - payout.wc, payout.mults.length))
    : 0;
  const multProduct = payout
    ? payout.mults.slice(0, multsDone).reduce((a, m) => a * m.v, 1)
    : 1;
  const multsShown = payout ? payout.mults.slice(0, multsDone) : [];
  const totalNow = Math.round(chipsNow * multProduct);
  const hudValue = payout ? payout.base + totalNow : score;

  // the dials — every number is judged on the scale it lives on
  const chipsJ = JUICE[tierChips(chipsNow)];
  const multJ = JUICE[tierMult(multProduct)];
  const totalJ = JUICE[tierScore(totalNow)];
  const hudJ = JUICE[tierScore(hudValue)];

  const scorePop = usePop(hudValue, hudJ);
  const chipsPop = usePop(chipsNow, chipsJ);
  const multPop = usePop(multProduct, multJ);
  const totalPop = usePop(totalNow, totalJ);

  // the panel jolts when a multiplier lands and when the total lands
  const totalLanded = payout ? (payout.step >= payout.steps ? totalNow : 0) : 0;
  const surfaceShake = useShake(
    multProduct + totalLanded,
    JUICE[Math.max(tierMult(multProduct), tierScore(totalLanded))].shake,
  );

  // A fail lands with weight: the panel zooms in and jolts — heavier
  // when the run dies with it (game over).
  const failShake = useShake(roundFailed ? round : 0, gameOver ? 14 : 8);

  /* ---- urgency: the last quarter of the clock PULSES ------------------
   * The color ladder already turns danger at 25%; the pulse makes the
   * final quarter FELT — steady drain becomes a heartbeat. It stops the
   * moment the phase ends (the frozen payout bar is a calm receipt, not
   * a live threat). Pure opacity: the fill's width stays the timer's
   * truth, and a wrong-tap penalty that crosses into the red starts the
   * heartbeat all by itself — the cost becomes visible. */
  const urgent = pct <= 25 && phase === 'build';
  const urgentGlow = useSharedValue(1);
  useEffect(() => {
    if (urgent) {
      urgentGlow.value = withRepeat(
        withSequence(withTiming(0.45, { duration: 320 }), withTiming(1, { duration: 320 })),
        -1,
        false,
      );
      return () => cancelAnimation(urgentGlow);
    }
    cancelAnimation(urgentGlow);
    urgentGlow.value = 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urgent]);
  const timerFillStyle = useAnimatedStyle(() => ({ opacity: urgentGlow.value }));

  /* ---- READY: the waiting state breathes --------------------------------
   * The one element in the game that WAITS gets a gentle idle pulse —
   * "I'm live, press me when you're set" — the calm twin of the urgency
   * heartbeat. It exists only during study; the flip to build unmounts
   * the button and the cleanup stops the repeat. */
  const readyGlow = useSharedValue(1);
  useEffect(() => {
    if (phase !== 'study') {
      cancelAnimation(readyGlow);
      readyGlow.value = 1;
      return;
    }
    readyGlow.value = withRepeat(
      withSequence(withTiming(1.045, { duration: 520 }), withTiming(1, { duration: 520 })),
      -1,
      false,
    );
    return () => cancelAnimation(readyGlow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const readyPulse = useAnimatedStyle(() => ({ transform: [{ scale: readyGlow.value }] }));

  /* ---- the skeleton's study invisibility --------------------------------
   * The skeleton is mounted from the DEAL — it sizes the middle area even
   * while study hides it, reserving the exact height build will need, so
   * the bank below never shifts at the READY flip on ANY screen size
   * (including the small ones where the round doesn't fully fit — see
   * the bank's render comment). Pure opacity: study snaps it out (the
   * deal swaps sentences — no crossfade of stale tiles), leaving study
   * fades it in under the study cards' exit. */
  const skelOpacity = useSharedValue(0);
  useEffect(() => {
    skelOpacity.value =
      phase === 'study' ? 0 : withTiming(1, { duration: 130 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const skelStyle = useAnimatedStyle(() => ({ opacity: skelOpacity.value }));

  return (
    <Screen scroll={false} contentStyle={s.root}>
      {/* HUD — the score never leaves the screen. During the payout replay
          it ticks up in lockstep with the theatre below. */}
      <View style={s.hud}>
        <Pressable onPress={quit} hitSlop={10} accessibilityLabel="Quit run">
          <Text style={s.quit}>✕</Text>
        </Pressable>
        <View style={s.hearts}>
          {Array.from({ length: d.hearts }, (_, i) => (
            <HeartGlyph
              key={i}
              alive={i < hearts}
              dyingKey={i === hearts ? d.hearts - hearts : 0}
              last={hearts <= 0}
            />
          ))}
        </View>
        <Text style={s.roundLabel}>R{round}</Text>
        {tier > 1 && (
          <View style={s.tierChip}>
            <Text style={s.tierText}>×{tier}</Text>
          </View>
        )}
        <Animated.View style={[s.scoreWrap, scorePop]}>
          <Text style={[s.score, { color: hudJ.hud }]}>
            {hudValue.toLocaleString()}
          </Text>
        </Animated.View>
      </View>

      {/* timer bar — during study it sits FULL, armed and honestly not
          draining (the READY press starts the clock); during payout it
          FREEZES at its final value: the bar is the receipt of the speed
          margin you banked, and (more to the point) it keeps the stage's
          top geometry identical through the build→payout flip so the
          sentence doesn't drift a single pixel when the last block lands. */}
      {(phase === 'study' || phase === 'build' || phase === 'payout') && (
        <View style={s.timerTrack}>
          <Animated.View
            style={[s.timerFill, timerFillStyle, { width: `${pct}%`, backgroundColor: timerColor }]}
          />
        </View>
      )}

      {/* THE PLAY AREA — study waits for READY (the one button in the
          loop), then dissolves into build into payout into the next
          round. After study, taps only ever skip ahead, never wait. */}
      {plan && (
        <Pressable
          onPress={advance}
          disabled={phase === 'study' || phase === 'build'}
          style={s.phaseWrap}
        >
          <Text
            style={[
              s.phaseLabel,
              phase === 'payout' && s.phaseLabelClear,
              phase === 'roundEnd' && s.phaseLabelFail,
            ]}
          >
            {phase === 'study'
              ? `MEMORIZE · ${plan.level} · ${plan.sentence.blocks.length} words`
              : phase === 'build'
                ? `BUILD · ${plan.level}`
                : phase === 'payout'
                  ? 'ROUND CLEAR'
                  : gameOver
                    ? 'GAME OVER'
                    : "TIME'S UP"}
          </Text>
          <Text style={s.targetEn} numberOfLines={2}>
            {plan.sentence.t}
          </Text>

          {/* THE MIDDLE — one persistent area for the whole round, sized
              by the skeleton it holds: the skeleton mounts at the DEAL
              (hidden by pure opacity during study) so the area reserves
              the exact height build needs BEFORE you press READY. The
              study cards scroll in an absolute overlay on top; build
              fades the skeleton in underneath them. Because the area —
              and therefore everything above the bank — is
              phase-invariant, the READY flip cannot move the bank on any
              screen, including the small ones where the round doesn't
              fully fit (see the bank's own comment below). Never starve a
              wrapping row: a wrap container squeezed below its content
              height is what broke Android text layout (chips drew their
              boxes but not their glyphs — the empty teal boxes). */}
          <View
            style={[
              s.slotArea,
              // grow through study/build/payout; roundEnd stays natural
              // so the fail panel can take the space (the half-built
              // sentence keeps its height above it)
              phase !== 'roundEnd' && s.slotAreaFlex,
            ]}
          >
            {/* THE SKELETON — one persistent tile per sentence position,
                dealt once, every tile the SAME width (slotWidth — sized
                to the longest word, which the tray already shows you).
                Each empty tile carries its target word INVISIBLY so the
                row height is right and screen readers keep the secret;
                filling materializes the word centered inside the
                identical tile — styling flips, geometry never does. The
                skeleton's wrap is computed at the deal and never
                re-flows: zero movement, every tap, all round. During
                study it is opacity-0 and hidden from screen readers — it
                is there to SIZE, not to read. */}
            <Animated.View
              style={[s.slots, skelStyle]}
              accessibilityElementsHidden={phase === 'study'}
              importantForAccessibility={
                phase === 'study' ? 'no-hide-descendants' : undefined
              }
            >
              {plan.sentence.blocks.map((b, i) => (
                <WordChip
                  key={`s-${i}`}
                  block={b}
                  variant="slot"
                  slotWidth={slotWidth}
                  filled={i < placed.length}
                  popKey={payout ? (payout.step === i ? i + 1 : 0) : 0}
                  popAmp={
                    1.1 +
                    (i / Math.max(1, plan.sentence.blocks.length - 1)) * 0.25
                  }
                />
              ))}
            </Animated.View>

            {/* STUDY — the memorize cards, an absolute overlay filling the
                middle: they scroll (long meanings × many blocks) exactly
                as before, but they no longer size the area — the skeleton
                beneath does — so the READY flip can't move the bank. */}
            {phase === 'study' && (
              <Animated.ScrollView
                exiting={FadeOut.duration(150)}
                style={s.studyOverlay}
                contentContainerStyle={s.studyScrollInner}
                showsVerticalScrollIndicator={false}
              >
                {plan.sentence.blocks.map((b, i) => (
                  <WordChip
                    key={`${b.s}-${i}`}
                    block={b}
                    variant="study"
                    index={i}
                    showRomaji={romajiOn}
                    showMeaning
                  />
                ))}
              </Animated.ScrollView>
            )}
          </View>

          {/* THE LANE — a fixed-height strip between the skeleton and the
              bank. The READY button, the combo line, the save receipt: all
              content that appears and disappears lives INSIDE this strip
              (absolutely positioned), so the skeleton above and the bank
              below never shift a pixel when it changes. The strip's height
              is CONSTANT across phases — the READY button (the tallest
              thing the lane ever holds) sizes it, so the tray sits at the
              exact same pixels in study and build. It stays mounted (empty)
              through payout as a pure space holder — the payout card
              overlays the lower stage, so the column geometry below the
              skeleton must not change. */}
          {(phase === 'study' || phase === 'build' || phase === 'payout') && (
            <View style={s.lane}>
              {phase === 'study' ? (
                <View style={s.laneItem}>
                  {/* THE READY GATE — three nested nodes, one transform
                      driver each (entrance / pulse / press-sink): two
                      drivers on one node fight (see the fail panel). */}
                  <Animated.View entering={FadeInDown.delay(380).duration(240)}>
                    <Animated.View style={readyPulse}>
                      <Pressable
                        onPress={onReady}
                        accessibilityRole="button"
                        accessibilityLabel="Ready — start the clock"
                        style={({ pressed }) => [s.readyOuter, pressed && s.readyPressed]}
                      >
                        <View style={s.readyFace}>
                          <Text style={s.readyLabel}>READY</Text>
                        </View>
                      </Pressable>
                    </Animated.View>
                  </Animated.View>
                </View>
              ) : phase === 'build' ? (
                <>
                  {combo >= 2 && (
                    <View style={s.laneItem}>
                      {/* keyed on combo: every link in the chain re-mounts
                          and pops — the line grows in beats, matching the
                          pitch ladder and haptic ladder under it */}
                      <Animated.View key={combo} entering={ZoomIn.duration(90)}>
                        <Text
                          style={
                            [
                              s.combo,
                              combo >= 8 ? s.comboHot : combo >= 5 ? s.comboWarm : null,
                            ]
                          }
                        >
                          combo ×{(1 + combo * BALANCE.combo.perCorrectTap).toFixed(1)}
                        </Text>
                      </Animated.View>
                    </View>
                  )}
                  {/* The save receipt — same lane the combo line lives in,
                      so a wrong tap swaps combo for proof. Perceptible
                      causation: the note lands in the notebook while you
                      watch. */}
                  {savedTip && (
                    <Animated.View
                      key={savedTip.key}
                      entering={FadeIn.duration(120)}
                      exiting={FadeOut.duration(250)}
                      style={s.laneItem}
                    >
                      <View style={s.savedTip}>
                        <Text style={s.savedTipText}>📝 saved · {savedTip.word}</Text>
                      </View>
                    </Animated.View>
                  )}
                </>
              ) : null}
            </View>
          )}

          {/* THE BANK — fixed at the bottom, dealt once per round (the
              staggered FadeInDown), then frozen. In study it's the
              PREVIEW: fully visible but inert (no onPress until build) —
              you read where every word lives before the clock arms.
              Tapping a word hollows its cell in place — the empty block
              takes the space, the survivors never close ranks. THE FIT
              RULE: on small screens a long round (many skeleton rows ×
              many bank rows) can outgrow the stage — the skeleton is
              never squeezed (it's the sentence you're building, and a
              starved wrap row is the Android empty-chip bug), so the
              bank's frame absorbs the deficit: bounded to what fits, its
              rows scrolling INSIDE it, every word reachable in every
              phase. The bound is identical in study and build (same
              column, same skeleton above), so the READY flip still moves
              nothing — the bank you memorize is the bank you build
              from, on every screen. */}
          {(phase === 'study' || phase === 'build' || phase === 'payout') && (
            <ScrollView
              style={s.trayScroll}
              contentContainerStyle={s.tray}
              showsVerticalScrollIndicator={false}
            >
              {plan.tray.map((b, i) => (
                <WordChip
                  key={`t-${i}`}
                  block={b}
                  variant="tray"
                  index={i}
                  spent={usedIdx.has(i)}
                  showRomaji={romajiOn}
                  /* study: no onPress — the bank is inert until READY
                     arms the clock (the gate that made the loop legible) */
                  onPress={phase === 'build' ? () => tapTray(i, b) : undefined}
                  shakeKey={wrongIdx === i ? shakeKey : 0}
                  wrong={wrongIdx === i}
                />
              ))}
            </ScrollView>
          )}

          {/* PAYOUT — Balatro-style: every block lands its chips, then each
              multiplier lands, the total ticks live the whole way. The
              theatre is an absolute overlay card on the lower stage: the
              sentence you built NEVER moves — it stays dead-center while
              the math happens beneath it (lane + bank stay mounted as
              space holders, hidden under the card). */}
          {phase === 'payout' && payout && (
            <Animated.View entering={FadeIn.duration(150)} style={[s.payPanel, surfaceShake]}>
              {/* the CLUTCH stamp — the escape deserves its own beat, and
                  its own bragging rights on a screenshot */}
              {payout.clutchSecs !== null && (
                <Animated.View entering={ZoomIn.duration(160)} style={s.clutchBadge}>
                  <Text style={s.clutchText}>
                    CLUTCH · {payout.clutchSecs.toFixed(1)}s left
                  </Text>
                </Animated.View>
              )}
              <View style={s.payPlates}>
                <Animated.View
                  style={[
                    s.payPlate,
                    s.payChipsPlate,
                    chipsPop,
                    {
                      backgroundColor: chipsJ.chipsBg,
                      borderColor: chipsJ.chipsBorder,
                      elevation: chipsJ.lift,
                    },
                  ]}
                >
                  <Text style={s.payChipsLabel}>CHIPS</Text>
                  <Text style={s.payChipsNum}>{chipsNow.toLocaleString()}</Text>
                </Animated.View>
                <Animated.View
                  style={[
                    s.payPlate,
                    s.payMultPlate,
                    multPop,
                    {
                      backgroundColor: multJ.multBg,
                      borderColor: multJ.multBorder,
                      elevation: multJ.lift,
                    },
                  ]}
                >
                  <Text style={s.payMultLabel}>MULT</Text>
                  <Text style={s.payMultNum}>×{multProduct.toFixed(1)}</Text>
                </Animated.View>
              </View>
              {multsShown.length > 0 && (
                <View style={s.payBadges}>
                  {multsShown.map((m) => (
                    <Animated.View key={m.label} entering={ZoomIn.duration(120)} style={s.payBadge}>
                      <Text style={s.payBadgeText}>
                        {m.label} ×{m.v.toFixed(1)}
                      </Text>
                    </Animated.View>
                  ))}
                </View>
              )}
              <Animated.View style={totalPop}>
                <Text
                  style={[
                    s.payTotal,
                    totalJ.totalBig && s.payTotalBig,
                    { color: totalJ.total },
                  ]}
                >
                  +{totalNow.toLocaleString()}
                </Text>
                {roundWrongRef.current === 0 && (
                  <Text style={s.payPerfect}>PERFECT · streak {perfectRef.current}</Text>
                )}
              </Animated.View>
            </Animated.View>
          )}

          {/* TIME'S UP — compact, in place, auto-advances. The half-built
              sentence stays visible above: honest feedback of where it died. */}
          {phase === 'roundEnd' && (
            /* Nested on purpose: the entrance zoom and the jolt both drive
                transforms, and two transform drivers on one node fight
                (Reanimated warns; the shake loses). Outer = entrance,
                inner = shake. */
            <Animated.View entering={ZoomIn.duration(200)}>
              <Animated.View style={[s.failPanel, failShake]}>
              <Text style={s.failTitle}>{gameOver ? 'GAME OVER' : "TIME'S UP"}</Text>
              <Text style={s.failJp}>{plan.sentence.text}</Text>
              {romajiOn && (
                <Text style={s.failRo}>
                  {plan.sentence.blocks.map((b) => b.ro).join(' ')}
                </Text>
              )}
              <Text style={s.failEn}>{plan.sentence.t}</Text>
              <Text style={s.failNote}>
                {gameOver
                  ? 'Out of hearts — counting up your run…'
                  : `${hearts} ${hearts === 1 ? 'heart' : 'hearts'} left · the word that stumped you is in your notes 📝`}
              </Text>
              </Animated.View>
          </Animated.View>
        )}
      </Pressable>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  root: { padding: spacing.lg },
  hud: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  quit: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    width: 30,
  },
  hearts: { flexDirection: 'row', gap: 2 },
  heart: { fontSize: 18 },
  roundLabel: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  tierChip: {
    backgroundColor: colors.sun,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  tierText: { fontFamily: fonts.bold, fontSize: fontSizes.small, color: colors.ink },
  scoreWrap: { flex: 1 },
  score: {
    textAlign: 'right',
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
  },
  timerTrack: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.bgAlt,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  timerFill: { height: '100%', borderRadius: radius.pill },
  phaseWrap: { flex: 1, paddingTop: spacing.xl },
  phaseLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  phaseLabelClear: { color: colors.successDeep },
  phaseLabelFail: { color: colors.dangerDeep },
  // The study cards are an absolute overlay filling the middle area; they
  // scroll when the cards outgrow it, and content shorter than the area
  // centers vertically (see studyScrollInner). The AREA is sized by the
  // invisible skeleton underneath (see slotArea) — that's what keeps the
  // bank below at identical pixels across the READY flip.
  studyOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  studyScrollInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignContent: 'center',
    flexGrow: 1,
    paddingVertical: spacing.xs,
  },
  targetEn: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.md,
    minHeight: 24,
  },
  // ---- the middle area (persistent) ----
  // Sized by its in-flow child — the skeleton — from the deal onward,
  // hidden or not: study's cards overlay it, build surfaces it, payout
  // freezes it. flexGrow floats the skeleton dead-center when there's
  // room ("the box outlines in the middle taking most of the space");
  // flexShrink 0 is the never-starve rule — when the round outgrows the
  // screen the BANK squeezes (it can scroll), never this wrap row.
  slotArea: {
    justifyContent: 'center',
    minHeight: 96,
    flexShrink: 0, // wrap containers never starve (see study comment)
  },
  slotAreaFlex: { flexGrow: 1 },
  slots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    flexShrink: 0, // wrap containers never starve (see study comment)
  },
  // Fixed height + absolutely positioned children = content can appear
  // and disappear without the layout around it ever shifting. 44 = the
  // READY button's full height (the tallest content the lane ever holds)
  // — CONSTANT across phases so the tray never moves at any flip.
  lane: {
    height: 44,
    marginTop: spacing.xs,
  },
  laneItem: {
    position: 'absolute',
    top: 0,
    bottom: 0, // fill the strip — lane content centers vertically
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  combo: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.secondaryDeep,
    textAlign: 'center',
  },
  savedTip: {
    backgroundColor: colors.bgAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  savedTipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.secondaryDeep,
  },
  comboWarm: { color: colors.sunDeep },
  comboHot: { color: colors.danger, fontSize: fontSizes.body },
  // ---- the READY gate ----
  // A compact ChunkyButton: deep edge below, face that sinks into it on
  // press. It's the only button in the loop — sized to fill the lane
  // exactly, so it never costs the stage a pixel of geometry.
  readyOuter: {
    borderRadius: radius.pill,
    backgroundColor: colors.primaryDeep, // the edge the face sinks into
    paddingVertical: 3,
  },
  readyFace: {
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xxl,
    paddingVertical: 7,
    alignItems: 'center',
  },
  readyPressed: { transform: [{ translateY: 3 }] },
  readyLabel: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
    color: '#FFFFFF',
    letterSpacing: 3,
  },
  // THE BANK — bounded at the bottom of the stage. The frame is a
  // ScrollView: content-sized (pixel-identical to a plain View) whenever
  // the round fits, and squeezed by flexShrink when it doesn't — the
  // rows then scroll INSIDE the frame and every word stays reachable.
  // flexGrow 0 must be EXPLICIT: react-native-web's ScrollView defaults
  // to flexGrow 1, which would let the bank steal the middle area's
  // leftover space (the stage stops being glued-to-bottom; harmless
  // no-op on native). No minHeight ON PURPOSE: a floor would push the
  // frame's bottom back off-screen on the smallest screens, and
  // reachability beats a minimum aesthetic. Only this VIEWPORT ever
  // shrinks — the wrap container inside keeps its natural height, so the
  // Android glyph rule (a starved wrap row = chips that draw boxes but
  // no glyphs) holds by the same construction the study scroll has used
  // since the READY gate.
  trayScroll: {
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: colors.bgAlt,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
  // the rows themselves: dealt once, natural height in every phase, wrap
  // frozen for the whole round (a spent word hollows in place — the
  // survivors never close ranks).
  tray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
  },
  // ---- payout ----
  // An absolute overlay card on the bottom of the stage — the built
  // sentence above keeps its exact build-phase position (the lane and
  // bank stay mounted underneath as space holders, covered by the card).
  payPanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
    elevation: 4,
  },
  payPlates: { flexDirection: 'row', gap: spacing.lg },
  payPlate: {
    borderRadius: radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    minWidth: 110,
  },
  payChipsPlate: { backgroundColor: colors.sun, borderColor: colors.sunDeep },
  payMultPlate: { backgroundColor: colors.danger, borderColor: colors.dangerDeep },
  payChipsLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: colors.ink,
    opacity: 0.8,
  },
  payChipsNum: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
  },
  payMultLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: '#FFFFFF',
    opacity: 0.85,
  },
  payMultNum: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: '#FFFFFF',
  },
  payBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  payBadge: {
    backgroundColor: colors.bgAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  payBadgeText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.ink,
  },
  payTotal: {
    fontFamily: fonts.display,
    fontSize: fontSizes.display,
    color: colors.sunDeep,
    textAlign: 'center',
  },
  payTotalBig: { fontSize: 56, lineHeight: 64 }, // jackpot treatment (tier 3+)
  payPerfect: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.successDeep,
    textAlign: 'center',
    marginTop: 2,
  },
  // ---- clutch ----
  // A sun pill at the top of the payout card: triumph, not warning —
  // you escaped, and the seconds on it make it bragging-right concrete.
  clutchBadge: {
    backgroundColor: colors.sun,
    borderColor: colors.sunDeep,
    borderWidth: 2,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  clutchText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    letterSpacing: 1,
    color: colors.ink,
  },
  // ---- fail ----
  failPanel: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginTop: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  failTitle: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.dangerDeep,
  },
  failJp: {
    // system CJK font
    fontSize: fontSizes.h2,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 36,
  },
  failRo: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  failEn: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  failNote: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
