// src/app/review.tsx — the SRS flashcard session. Due notes come up one
// at a time: JP word + reading first, tap to reveal meaning + the sentence
// it came from, then grade yourself. Missed cards re-queue until you get
// them right; graded boxes schedule the next review (0/1/2/4/7/15 days).
//
// GRADING IS A BEAT, not an instant swap (sweep C). The tap writes the
// store immediately (quit midway and everything graded so far is already
// saved and scheduled) — then the card FLIES: GOT IT launches it up and
// off the table, MISSED IT drops it back into the deck. During the beat
// the Leitner box track under the card climbs (or drains) and the day
// label states the new schedule — "↑ box 2 — back tomorrow" — so the
// spaced-repetition MATH is visible as motion. A card reaching box 5
// lands the 完 hanko (the same red press the results screen grades runs
// with) and the track pays out green: mastering a word is this screen's
// trophy moment, and it teaches one more character — 完, "complete".
//
// Sound voices (all existing binaries — no new assets): reveal = flip
// (the page-turn family, like READY and onboarding); GOT IT = tick with
// a combo pitch ladder (the chip-landing voice — same ladder idea as the
// game's taps); MISSED IT = fill, the soft card-drop thud finally at
// home — a note you miss in review is EXPECTED (that's why it's a note),
// so it gets re-filed gently, not the game's harsh wrong-buzz; mastered
// = perfect, the victory voice.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  ZoomOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import {
  BOX_INTERVAL_DAYS,
  MASTERED_BOX,
  dayKey,
  dueNotes,
  useNotesStore,
  type Note,
} from '@/store/notesStore';
import { mulberry32, shuffle } from '@/game/rng';
import { useSettingsStore } from '@/store/settingsStore';
import { haptic } from '@/utils/haptics';
import { sound } from '@/utils/sound';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

/** How long the grading beat holds the stage before the next card drops
 *  in. Long enough to watch the box climb + read the day label. */
const BEAT_MS = 460;
/** A mastered card savors in two acts: the card HOLDS while the 完 press
 *  lands (you read it — this is the trophy), then flies. */
const MASTERED_HOLD_MS = 380;
const MASTERED_FLIGHT_MS = 320;

/** A grade in flight: everything the beat needs to show. */
interface Beat {
  key: number;
  dir: 'got' | 'missed';
  from: number;
  to: number;
  mastered: boolean;
  /** second act of the mastered beat: the hold is over, fly now (the
   *  track keeps showing the green result while the card departs). */
  launching?: boolean;
}

/** One climbed square, for the session summary ("N climbed a box"). */
interface Climb {
  s: string;
  from: number;
  to: number;
}

export default function Review() {
  const notes = useNotesStore((s) => s.notes);
  const reviewNote = useNotesStore((s) => s.reviewNote);
  const romajiOn = useSettingsStore((s) => s.romajiSubtext);

  const today = dayKey(new Date());
  const due = useMemo(() => dueNotes(notes, today), [notes, today]);

  // Session queue: a one-time snapshot of what was due when you arrived.
  // Missed cards get pushed back on (with their POST-grade box — the
  // snapshot the store just wrote, so the retry shows true progress);
  // new notes added mid-session don't sneak in.
  const [queue, setQueue] = useState<Note[]>([]);
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [beat, setBeat] = useState<Beat | null>(null);

  // First grade per card is what "knowing it" means: a card you nail on
  // the first try advances; a card you miss comes back. We remember only
  // the FIRST grade of each card id — retries don't inflate the score.
  const firstGradeRef = useRef(new Map<string, boolean>());
  // Box transitions of first grades — the summary's climb stats.
  const climbLogRef = useRef<Climb[]>([]);
  // Consecutive GOT ITs this session — drives the tick pitch ladder,
  // exactly like the game's combo ladder climbs its tap pitch.
  const comboRef = useRef(0);
  const beatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!started && due.length > 0) {
      // Shuffle with a time seed — review order shouldn't leak game seeds.
      setQueue(shuffle(due, mulberry32(Date.now() >>> 0)));
      setStarted(true);
    }
  }, [started, due]);

  // Quit mid-beat: the store write already happened; the advance is
  // cosmetic — just don't fire it at an unmounted screen.
  useEffect(
    () => () => {
      if (beatTimer.current) clearTimeout(beatTimer.current);
    },
    [],
  );

  const finished = started && i >= queue.length;
  const card = queue[i];

  // ---- the grading beat ------------------------------------------------------

  /** Web-rig surface (same convention as results' __share): current card
   *  state for probes + an append-only log of every reveal/grade with the
   *  exact sound parameters fired — the behavioral rig's ground truth. */
  const pushLog = (entry: Record<string, unknown>) => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as Record<string, unknown>;
    if (!Array.isArray(w.__srsLog)) w.__srsLog = [];
    (w.__srsLog as unknown[]).push(entry);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as unknown as Record<string, unknown>).__srs = {
      i,
      queueLen: queue.length,
      s: card?.s ?? null,
      box: card?.box ?? null,
      revealed,
      beat: beat
        ? { dir: beat.dir, from: beat.from, to: beat.to, mastered: beat.mastered, launching: beat.launching === true }
        : null,
      finished,
    };
  });

  const reveal = () => {
    if (beat || revealed || !card) return;
    setRevealed(true);
    haptic('light');
    sound('flip', { volume: 0.6 });
    pushLog({ t: 'reveal', s: card.s });
  };

  const grade = (gotIt: boolean) => {
    if (!card || beat) return;
    // Store-truth box: the queue snapshot can be one grade stale for a
    // re-queued card — the store never lies.
    const before =
      useNotesStore.getState().notes.find((n) => n.id === card.id)?.box ?? card.box;
    const to = gotIt ? Math.min(MASTERED_BOX, before + 1) : Math.max(0, before - 1);
    const mastered = gotIt && before < MASTERED_BOX && to === MASTERED_BOX;

    reviewNote(card.id, gotIt); // store write happens NOW, not at session end
    const isFirst = !firstGradeRef.current.has(card.id);
    if (isFirst) {
      firstGradeRef.current.set(card.id, gotIt);
      climbLogRef.current.push({ s: card.s, from: before, to });
    }
    comboRef.current = gotIt ? comboRef.current + 1 : 0;

    // Voices: the victory sound replaces the tick when the card masters;
    // a miss is re-filed softly (fill) — expected, not punished.
    const rate = Math.min(1.5, 1 + comboRef.current * 0.05);
    const name = mastered ? 'perfect' : gotIt ? 'tick' : 'fill';
    const opts = mastered
      ? { volume: 0.8 }
      : gotIt
        ? { volume: 0.7, rate }
        : { volume: 0.65, rate: 0.92 };
    haptic(gotIt ? 'success' : 'warning');
    sound(name, opts);
    pushLog({
      t: 'grade',
      s: card.s,
      dir: gotIt ? 'got' : 'missed',
      from: before,
      to,
      sound: name,
      rate: opts.rate ?? 1,
      combo: comboRef.current,
      stamp: mastered,
      first: isFirst,
    });

    if (!gotIt) {
      // re-queue at the back until it sticks — carrying the fresh box
      const updated = useNotesStore.getState().notes.find((n) => n.id === card.id) ?? card;
      setQueue((q) => [...q, updated]);
    }

    // The beat: card flies, box track climbs, stamp lands — THEN advance.
    // A mastered card holds first (the press lands on a still card —
    // landing it on one that's already flying away would hide the trophy),
    // then launches.
    const b: Beat = { key: Date.now(), dir: gotIt ? 'got' : 'missed', from: before, to, mastered };
    setBeat(b);
    const advance = () => {
      setBeat(null);
      setRevealed(false);
      setI((n) => n + 1);
    };
    if (mastered) {
      beatTimer.current = setTimeout(() => {
        setBeat({ ...b, launching: true });
        beatTimer.current = setTimeout(advance, MASTERED_FLIGHT_MS);
      }, MASTERED_HOLD_MS);
    } else {
      beatTimer.current = setTimeout(advance, BEAT_MS);
    }
  };

  // ---- card motion: ONE transform driver (the Task-20 lesson) ---------------
  // The container owns the beat flight; the content's own entering
  // animations handle the drop-in — separate nodes, separate drivers.
  // No deps array on purpose: Reanimated 4 auto-tracks the `beat` closure
  // capture on every platform — a manual array is ignored on native (where
  // it warns once per session) and redundant on web when the plugin runs.

  const cardAnim = useAnimatedStyle(() => {
    // A mastered card holds through the first act (launching=false) —
    // the stamp must land on a card that's still on the table.
    const flying = beat !== null && (!beat.mastered || beat.launching === true);
    if (flying) {
      const up = beat!.dir === 'got' ? -1 : 1;
      return {
        transform: [
          { translateY: withTiming(52 * up, { duration: 300 }) },
          { scale: withTiming(0.9, { duration: 300 }) },
          { rotate: withTiming(beat!.dir === 'got' ? '-3deg' : '2deg', { duration: 300 }) },
        ],
        opacity: withTiming(0, { duration: 260 }),
      };
    }
    return {
      transform: [
        { translateY: withTiming(0, { duration: 200 }) },
        { scale: withTiming(1, { duration: 200 }) },
        { rotate: withTiming('0deg', { duration: 200 }) },
      ],
      opacity: withTiming(1, { duration: 160 }),
    };
  });

  // ---- progress bar -----------------------------------------------------------
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(queue.length > 0 ? i / queue.length : 0, {
      duration: 280,
    });
  }, [i, queue.length, progress]);
  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 1000) / 10}%`,
  }));

  // ---- box track state ---------------------------------------------------------
  // During the beat the track shows the RESULT (the climb you just
  // earned); otherwise the card's current box. Mastered = green payout.
  const shownBox = beat ? beat.to : (card?.box ?? 0);
  const trackGreen = beat ? beat.mastered : card?.box === MASTERED_BOX;

  const boxLabel = (() => {
    if (beat) {
      const d = BOX_INTERVAL_DAYS[beat.to];
      const when = d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
      const arrow = beat.dir === 'got' ? '↑' : '↓';
      const tag = beat.mastered ? '完 mastered' : `box ${beat.to}`;
      return `${arrow} ${tag} — back ${when}`;
    }
    if (!card) return '';
    return card.box === MASTERED_BOX ? '完 mastered' : `box ${card.box} of ${MASTERED_BOX}`;
  })();

  // ---- empty state -----------------------------------------------------------

  if (!started) {
    return (
      <Screen scroll={false} contentStyle={s.centerScreen}>
        <Text style={s.title}>🔁 Review</Text>
        <Text style={s.emptyEmoji}>🌤️</Text>
        <Text style={s.emptyText}>
          All caught up! Notes come due on a spaced schedule — the ones you
          missed recently return sooner. Play a round to collect more notes.
        </Text>
        <ChunkyButton small label="PLAY" onPress={() => router.replace('/difficulty')} />
        <ChunkyButton small variant="ghost" label="Back" onPress={() => router.back()} />
      </Screen>
    );
  }

  // ---- session summary ---------------------------------------------------------

  if (finished) {
    const grades = [...firstGradeRef.current.values()];
    const total = grades.length;
    const firstTry = grades.filter(Boolean).length;
    const retried = total - firstTry;
    const climbs = climbLogRef.current.filter((c) => c.to > c.from);
    const masteredNow = climbLogRef.current.filter(
      (c) => c.to === MASTERED_BOX && c.from < MASTERED_BOX,
    );
    return (
      <Screen scroll={false} contentStyle={s.centerScreen}>
        <Text style={s.title}>Session done!</Text>
        <View style={s.doneCard}>
          <Text style={s.doneBig}>
            {firstTry}/{total}
          </Text>
          <Text style={s.doneLabel}>right on the first try</Text>
          {retried > 0 && (
            <Text style={s.doneNote}>
              {retried} took another pass — they'll be back soon.
            </Text>
          )}
          {climbs.length > 0 && (
            <Text style={s.doneClimb}>📈 {climbs.length} climbed a box</Text>
          )}
          {masteredNow.length > 0 && (
            <Text style={s.doneMaster}>
              完 × {masteredNow.length} mastered — back in{' '}
              {BOX_INTERVAL_DAYS[MASTERED_BOX]} days
            </Text>
          )}
        </View>
        <ChunkyButton small variant="secondary" label="PLAY" onPress={() => router.replace('/difficulty')} />
        {/* Deterministic regardless of where the session started (notes or
            results): pop to root, then push notes — no stacked duplicates. */}
        <ChunkyButton
          small
          variant="ghost"
          label="Back to notes"
          onPress={() => {
            router.dismissAll();
            router.push('/notes');
          }}
        />
      </Screen>
    );
  }

  // ---- flashcard -------------------------------------------------------------

  return (
    <Screen scroll={false} contentStyle={{ padding: spacing.xl }}>
      <View style={s.top}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={s.quit}>✕</Text>
        </Pressable>
        <Text style={s.progress}>
          {i + 1} / {queue.length}
        </Text>
        <View style={s.spacer} />
      </View>

      {/* Session shape at a glance: the bar honestly shrinks when a miss
          re-queues a card — more work appeared, and you can see it. */}
      <View style={s.barTrack}>
        <Animated.View style={[s.barFill, barStyle]} />
      </View>

      <Pressable style={s.cardWrap} onPress={reveal}>
        <Animated.View style={[s.card, cardAnim]}>
          {/* the 完 hanko — the results-screen press, earned here by
              climbing to box 5. Two nodes, one transform driver each (the
              Task-22 lesson): outer ZoomIn entrance, inner static tilt. */}
          {beat?.mastered && (
            <Animated.View
              key={`stamp-${beat.key}`}
              entering={ZoomIn.duration(180).delay(40)}
              style={s.stampOuter}
            >
              <View style={s.stamp}>
                <Text style={s.stampChar}>完</Text>
              </View>
            </Animated.View>
          )}

          <Animated.View
            key={`front-${card.id}-${i}`}
            entering={FadeInDown.springify().dampingRatio(0.75)}
          >
            <Text style={s.word}>{card.s}</Text>
            <Text style={s.reading}>{romajiOn ? card.ro : card.r}</Text>
            {!revealed && <Text style={s.tapHint}>tap to reveal</Text>}
          </Animated.View>

          {revealed && (
            <Animated.View key={`back-${card.id}-${i}`} entering={ZoomIn.duration(150)} style={s.reveal}>
              <Text style={s.meaning}>{card.m}</Text>
              <View style={s.sentenceBox}>
                <Text style={s.sentenceJp}>{card.sentenceText}</Text>
                <Text style={s.sentenceEn}>{card.sentenceT}</Text>
              </View>
            </Animated.View>
          )}
        </Animated.View>
      </Pressable>

      {/* The Leitner ladder: five boxes the word must climb. A climb pops
          the new square in; a miss drains one out; box 5 pays green. */}
      <View style={s.boxRow}>
        <View style={s.boxTrack}>
          {Array.from({ length: MASTERED_BOX }, (_, k) => {
            const on = k < shownBox;
            return (
              <View key={k} style={[s.boxSq, on && (trackGreen ? s.boxSqGreen : s.boxSqOn)]}>
                {on && (
                  <Animated.View
                    key={`fill-${k}`}
                    entering={ZoomIn.duration(140)}
                    exiting={ZoomOut.duration(160)}
                    style={[StyleSheet.absoluteFill, trackGreen ? s.boxFillGreen : s.boxFill]}
                  />
                )}
              </View>
            );
          })}
        </View>
        <Animated.Text
          key={`bl-${beat?.key ?? 'idle'}`}
          entering={FadeIn.duration(beat ? 120 : 0)}
          style={[s.boxLabel, trackGreen && s.boxLabelGreen]}
        >
          {boxLabel}
        </Animated.Text>
      </View>

      <View style={s.grades}>
        <ChunkyButton
          small
          variant="danger"
          label="MISSED IT"
          disabled={!revealed || !!beat}
          style={{ flex: 1 }}
          onPress={() => grade(false)}
        />
        <ChunkyButton
          small
          variant="secondary"
          label="GOT IT"
          disabled={!revealed || !!beat}
          style={{ flex: 1 }}
          onPress={() => grade(true)}
        />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  // The empty + done screens share one composition: a centered column of
  // full-width actions. The session summary is a celebration, not a
  // footnote pinned to the top of an empty page.
  centerScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    textAlign: 'center',
  },
  top: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  quit: { fontFamily: fonts.body, fontSize: fontSizes.body, color: colors.inkSoft, width: 30 },
  progress: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  spacer: { width: 30 },
  barTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.bgAlt,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  barFill: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.secondaryDeep,
  },
  cardWrap: { flex: 1, marginTop: spacing.lg, marginBottom: spacing.md },
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  stampOuter: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
  },
  stamp: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '8deg' }],
    elevation: 3,
  },
  stampChar: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: '#FFFFFF',
  },
  word: {
    // system CJK font
    fontSize: fontSizes.display,
    color: colors.ink,
    textAlign: 'center',
  },
  reading: {
    fontFamily: fonts.body,
    fontSize: fontSizes.h2,
    color: colors.secondaryDeep,
  },
  tapHint: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    marginTop: spacing.xl,
  },
  reveal: { alignItems: 'center', gap: spacing.md },
  meaning: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.ink,
    textAlign: 'center',
  },
  sentenceBox: {
    backgroundColor: colors.bgAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    alignSelf: 'stretch',
  },
  sentenceJp: {
    // system CJK font
    fontSize: fontSizes.body,
    color: colors.ink,
    textAlign: 'center',
  },
  sentenceEn: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  boxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: 22,
    marginBottom: spacing.md,
  },
  boxTrack: { flexDirection: 'row', gap: 4 },
  boxSq: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxSqOn: { borderColor: colors.secondaryDeep },
  boxSqGreen: { borderColor: colors.successDeep },
  boxFill: { borderRadius: 2, backgroundColor: colors.secondary },
  boxFillGreen: { borderRadius: 2, backgroundColor: colors.success },
  boxLabel: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
  },
  boxLabelGreen: { color: colors.successDeep, fontFamily: fonts.bold },
  grades: { flexDirection: 'row', gap: spacing.md, paddingBottom: spacing.lg },
  doneCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  doneBig: { fontFamily: fonts.display, fontSize: fontSizes.display, color: colors.ink },
  doneLabel: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.inkSoft },
  doneNote: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.sunDeep,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  doneClimb: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.successDeep,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  doneMaster: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.dangerDeep,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  emptyEmoji: { fontSize: 56, textAlign: 'center' },
  emptyText: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
