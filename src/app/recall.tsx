// src/app/recall.tsx — the second game mode: RECALL. The main game
// teaches sentences; recall proves you kept them. The pool is everything
// the player has DISCOVERED (solved) — the quiz shows an English
// translation and three candidate block orders (pure Japanese chips, no
// romaji, no glosses) and asks which one rebuilds the sentence. Same
// economy as the game — chips × combo × tier via scoreRound(), no clock
// (memory, not speed) — 2 hearts, 10 questions, the same results card
// and hanko at the end.
//
// The pool gate: recall needs RECALL.minPool discoveries to be worth
// running. Below that the screen is an honest empty state that sends you
// to the game — the tutorial alone seeds exactly 3, so a fresh player
// has a reason to play a real round first.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { TofuMascot } from '@/components/TofuMascot';
import { RECALL } from '@/game/balance';
import { scoreRound, type ScoreBreakdown } from '@/game/engine';
import { buildRecallRun, type RecallQuestion } from '@/game/recall';
import { findSentence } from '@/game/sentences';
import type { Block } from '@/game/types';
import { makeRunSeed, mulberry32 } from '@/game/rng';
import { useDiscoveryStore } from '@/store/discoveryStore';
import { useMetaStore } from '@/store/metaStore';
import { haptic, type HapticKind } from '@/utils/haptics';
import { releaseSounds, sound } from '@/utils/sound';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

/** A static JP chip — the atom of an option card. Not WordChip: options
 *  are whole-card tap targets and a nested Pressable would eat the tap. */
function OptChip({ block }: { block: Block }) {
  return (
    <View style={s.chip}>
      <Text style={s.chipText}>{block.s}</Text>
    </View>
  );
}

export default function Recall() {
  const discoveredIds = useDiscoveryStore((s) => s.discovered);
  const recordRecall = useMetaStore((s) => s.recordRecall);

  // the pool — the persisted ledger rehydrates async, so wait for it
  // before deciding between the empty state and the run
  const [hydrated, setHydrated] = useState(useDiscoveryStore.persist.hasHydrated());
  useEffect(
    () => useDiscoveryStore.persist.onFinishHydration(() => setHydrated(true)),
    [],
  );
  const pool = useMemo(
    () =>
      discoveredIds
        .map((id) => findSentence(id))
        .filter((r): r is NonNullable<typeof r> => r !== null)
        .map((r) => r.sentence),
    [discoveredIds],
  );

  // ---- run state -----------------------------------------------------
  const [questions, setQuestions] = useState<RecallQuestion[] | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState<number>(RECALL.hearts);
  const [picked, setPicked] = useState(-1); // the option this round tapped
  const [bd, setBd] = useState<ScoreBreakdown | null>(null); // last grade's math
  const comboRef = useRef(0); // consecutive correct answers
  const perfectRef = useRef(0); // consecutive first-try... every answer IS first-try here: consecutive correct
  const wrongRef = useRef(0);
  const correctRef = useRef(0);

  // build the run once the pool is real (a replay remounts the screen)
  useEffect(() => {
    if (!hydrated || questions) return;
    if (pool.length < RECALL.minPool) return;
    const rand = mulberry32(makeRunSeed());
    setQuestions(buildRecallRun(pool, rand, RECALL.rounds));
    setQIdx(0);
    setScore(0);
    setHearts(RECALL.hearts);
    setPicked(-1);
    setBd(null);
    comboRef.current = 0;
    perfectRef.current = 0;
    wrongRef.current = 0;
    correctRef.current = 0;
    sound('deal', { volume: 0.55 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, pool.length, questions]);

  // hand the sound pools back when the screen goes
  useEffect(() => () => releaseSounds(), []);

  // ---- run flow: plain functions + the advance effect. ALL hooks and
  // everything they close over live BEFORE the early returns below.
  // Hooks are unconditional: an effect that first runs only after the
  // run builds (early return on render 1, full tree on render 2) changes
  // the hook count mid-life and React refuses to mount the route at all —
  // that was the /recall-blank-page bug.
  const finishRun = (finalScore: number, answeredCount: number) => {
    recordRecall(finalScore, answeredCount);
    const acc =
      correctRef.current + wrongRef.current > 0
        ? Math.round((correctRef.current / (correctRef.current + wrongRef.current)) * 100)
        : 100;
    router.replace({
      pathname: '/results',
      params: {
        score: String(finalScore),
        baseScore: String(finalScore),
        bonus: '0',
        hearts: String(hearts),
        rounds: String(answeredCount),
        accuracy: String(acc),
        perfect: String(correctRef.current),
        notes: '0',
        best:
          finalScore > (useMetaStore.getState().bestRecall ?? 0) && finalScore > 0
            ? '1'
            : '0',
        difficulty: 'easy',
        mode: 'recall',
      },
    });
  };

  const nextQuestion = () => {
    if (hearts <= 0 || !questions || qIdx >= questions.length - 1) {
      finishRun(score, correctRef.current + wrongRef.current);
      return;
    }
    setQIdx(qIdx + 1);
    setPicked(-1);
    setBd(null);
    sound('deal', { volume: 0.55 });
  };

  const pick = (i: number) => {
    if (!questions || picked >= 0) return;
    const q = questions[qIdx];
    if (!q) return;
    setPicked(i);
    const right = i === q.correct;
    if (right) {
      const breakdown = scoreRound({
        wordCount: q.sentence.blocks.length,
        consecutiveCorrect: comboRef.current + 1,
        consecutivePerfect: perfectRef.current,
        buildSecs: 0,
        secsRemaining: 0,
        difficulty: 'easy',
      });
      comboRef.current += 1;
      perfectRef.current += 1;
      correctRef.current += 1;
      setBd(breakdown);
      setScore((sc) => sc + breakdown.total);
      haptic('success');
      sound('perfect', { volume: 0.8 });
    } else {
      comboRef.current = 0;
      perfectRef.current = 0;
      wrongRef.current += 1;
      setHearts((h) => h - 1);
      haptic('error');
      // the last heart gets the descending sting, like the game
      sound(hearts <= 1 ? 'gameover' : 'wrong', { volume: 0.85 });
    }
  };

  // the feedback beat: show the grade ~1.5-2.2s, then advance on its own.
  // Deps [picked, questions]: pick() batches picked with hearts/score,
  // so the effect's closure is always the post-grade render.
  useEffect(() => {
    if (picked < 0 || !questions) return;
    const q = questions[qIdx];
    if (!q) return;
    const right = picked === q.correct;
    const id = setTimeout(nextQuestion, right ? 1500 : 2200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, questions]);

  const quit = () => {
    const answeredCount = correctRef.current + wrongRef.current;
    Alert.alert('Quit run?', 'Your score so far still counts toward your streak.', [
      { text: 'Keep playing', style: 'cancel' },
      {
        text: 'Quit',
        style: 'destructive',
        onPress: () => {
          if (answeredCount > 0) finishRun(score, answeredCount);
          else router.back();
        },
      },
    ]);
  };

  if (hydrated && pool.length < RECALL.minPool) {
    return (
      <Screen contentStyle={s.center}>
        <TofuMascot size={130} />
        <Text style={s.emptyTitle}>おもいだす · Recall</Text>
        <Text style={s.emptyBody}>
          Recall quizzes you on sentences you've already solved — and
          you've discovered {pool.length}. Solve {RECALL.minPool - pool.length}{' '}
          more in the game and this door opens.
        </Text>
        <ChunkyButton
          label="GO PLAY A ROUND"
          onPress={() => router.replace('/difficulty')}
          style={s.cta}
        />
      </Screen>
    );
  }

  if (!questions || questions.length === 0) {
    // still hydrating/building — the brief blank before a run
    return (
      <Screen scroll={false} contentStyle={s.center}>
        <TofuMascot size={110} />
      </Screen>
    );
  }

  const q = questions[qIdx];
  const answered = picked >= 0;
  const right = answered && picked === q.correct;

  return (
    <Screen scroll={false} contentStyle={s.root}>
      {/* HUD — the same read-outs the game keeps */}
      <View style={s.hud}>
        <Pressable onPress={quit} hitSlop={10} accessibilityLabel="Quit run">
          <Text style={s.quit}>✕</Text>
        </Pressable>
        <View style={s.hearts}>
          {Array.from({ length: RECALL.hearts }, (_, i) => (
            <Text key={i} style={s.heart}>
              {i < hearts ? '❤️' : '🤍'}
            </Text>
          ))}
        </View>
        <Text style={s.roundLabel}>
          Q{qIdx + 1}/{questions.length}
        </Text>
        <View style={s.scoreWrap}>
          <Text style={s.score}>{score.toLocaleString()}</Text>
        </View>
      </View>

      <Text style={s.kicker}>おもいだす · RECALL</Text>

      {/* THE PROMPT — the English sentence is the whole question */}
      <Text style={s.promptLabel}>Which order says…</Text>
      <Text style={s.prompt}>{q.sentence.t}</Text>

      {/* THE OPTIONS — whole-card tap targets */}
      <View style={s.options}>
        {q.options.map((opt, i) => {
          const isCorrect = i === q.correct;
          const isPicked = i === picked;
          const state = !answered
            ? 'idle'
            : isCorrect
              ? 'right'
              : isPicked
                ? 'wrong'
                : 'dim';
          return (
            <Pressable
              key={i}
              onPress={() => pick(i)}
              disabled={answered}
              accessibilityRole="button"
              accessibilityLabel={`Option ${i + 1}: ${opt.map((b) => b.ro).join(' ')}`}
              style={[
                s.option,
                state === 'right' && s.optionRight,
                state === 'wrong' && s.optionWrong,
                state === 'dim' && s.optionDim,
                answered && s.optionLocked,
              ]}
            >
              <View style={s.optChips}>
                {opt.map((b, k) => (
                  <OptChip key={`${b.s}-${k}`} block={b} />
                ))}
              </View>
              {answered && isCorrect && <Text style={s.optionMark}>✓</Text>}
              {answered && isPicked && !isCorrect && <Text style={s.optionMark}>✗</Text>}
            </Pressable>
          );
        })}
      </View>

      {/* THE LANE — fixed height, so grading feedback never shifts the
          options above it (the game's lane rule) */}
      <View style={s.lane}>
        {answered && (
          <Animated.View entering={FadeIn.duration(150)} style={s.laneInner}>
            {right && bd ? (
              <Text style={s.laneGood}>
                +{bd.total.toLocaleString()}
                {bd.comboMult > 1 && ` · combo ×${bd.comboMult.toFixed(1)}`}
                {bd.tierMult > 1 && ` · tier ×${bd.tierMult}`}
              </Text>
            ) : (
              <Text style={s.laneBad}>
                {hearts > 0 ? `Not that one — remember the order · ${hearts} ❤️ left` : 'Out of hearts — counting up…'}
              </Text>
            )}
          </Animated.View>
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  root: { padding: spacing.lg },
  center: { alignItems: 'center', gap: spacing.lg, padding: spacing.xl, justifyContent: 'center' },
  cta: { alignSelf: 'stretch' },
  hud: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  quit: { fontFamily: fonts.body, fontSize: fontSizes.body, color: colors.inkSoft, width: 30 },
  hearts: { flexDirection: 'row', gap: 2 },
  heart: { fontSize: 18 },
  roundLabel: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.inkSoft },
  scoreWrap: { flex: 1 },
  score: {
    textAlign: 'right',
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  promptLabel: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  prompt: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.h2,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.xs,
    minHeight: 48,
  },
  options: { flex: 1, justifyContent: 'center', gap: spacing.md, marginTop: spacing.md },
  option: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.bgAlt,
    padding: spacing.md,
    minHeight: 64,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  optionRight: { borderColor: colors.success, backgroundColor: '#F0FFF2' },
  optionWrong: { borderColor: colors.danger, backgroundColor: '#FFE1E9' },
  optionDim: { opacity: 0.55 },
  optionLocked: { borderWidth: 3 },
  optChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  chip: {
    backgroundColor: colors.jpBlockBg,
    borderColor: colors.secondaryDeep,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    margin: 2,
  },
  chipText: { fontSize: fontSizes.body + 3, color: colors.ink, lineHeight: 26 },
  optionMark: { position: 'absolute', top: 6, right: 12, fontSize: 22 },
  lane: { height: 30, marginTop: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  laneInner: { alignItems: 'center' },
  laneGood: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.body,
    color: colors.successDeep,
  },
  laneBad: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.dangerDeep,
    textAlign: 'center',
  },
  emptyTitle: { fontFamily: fonts.display, fontSize: fontSizes.h1, color: colors.ink },
  emptyBody: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
    lineHeight: 24,
  },
});
