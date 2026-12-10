// src/app/tutorial.tsx — the permanent, hands-on coach. A one-time
// tutorial nobody could follow was the #1 "I opened the app and was lost"
// complaint from the team's field playtest, so this replaces the old
// card-curtain Onboarding: two short intro cards (how the loop works +
// what the difficulty doors mean), then THREE GUIDED SOLVES of real bank
// sentences — the first with the next word glowing (you literally cannot
// get it wrong), the second with a hint button, the third solo with a
// real (generous) clock. Solved sentences count as DISCOVERED: the
// tutorial seeds the collection and the recall pool with three real
// finds on day one.
//
// It is permanent by design: it auto-runs on first open (index.tsx
// redirects here while hasOnboarded is false) AND stays reachable from
// Home ("How to play") and Settings — a tutorial you can only see once
// is a tutorial you can't re-read when you're confused. Skip is always
// one tap away, because a forced tutorial is a wall, not a teacher.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { WordChip } from '@/components/WordChip';
import { TofuMascot } from '@/components/TofuMascot';
import { BALANCE, DIFFICULTIES, buildSeconds, type DifficultyKey } from '@/game/balance';
import { allSentences, findSentence } from '@/game/sentences';
import type { Block, Level, Sentence } from '@/game/types';
import { useDiscoveryStore } from '@/store/discoveryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { haptic } from '@/utils/haptics';
import { sound } from '@/utils/sound';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

/* The three guided sentences — real N5 bank entries, hand-picked for
 * classic grammar (は topic, に direction, 〜ています living-state), one
 * per rung of the 3→4→5 block ramp. Lookup is by Tatoeba id; if a future
 * bank rebuild ever drops one, the fallback picks the first N5 sentence
 * of the same length in bank order — the tutorial never breaks. */
const TUTORIAL_IDS = [80439, 80265, 78019]; // 明日は休みます / 明日買い物に行きます / 両親は京都に住んでいます
const TUTORIAL_WORDS = [3, 4, 5];

interface Solve {
  sentence: Sentence;
  level: Level;
  guide: 'auto' | 'hint' | 'solo';
  coach: string; // the study-phase line
  buildCoach: string;
}

function buildSolves(): Solve[] {
  const guides: Solve['guide'][] = ['auto', 'hint', 'solo'];
  const coach = [
    'Read the cards below. Tap READY when you feel you know the sentence — the clock only starts when YOU say so.',
    'No glow this time. Study the cards, then tap READY when you have the order in your head.',
    'Solo flight — a real clock this time. Study, breathe, READY.',
  ];
  const buildCoach = [
    'Tap the glowing block — it is always the first word of the sentence.',
    'Stuck? The 💡 button glows the next block. Wrong taps only wiggle here.',
    'No hints now. You have got this.',
  ];
  return TUTORIAL_IDS.map((id, i) => {
    const found = findSentence(id);
    const sentence =
      found?.sentence ??
      allSentences().n5.find((s) => s.blocks.length === TUTORIAL_WORDS[i])!;
    return {
      sentence,
      level: found?.level ?? 'N5',
      guide: guides[i],
      coach: coach[i],
      buildCoach: buildCoach[i],
    };
  });
}

/** Uniform slot width — the same estimate the game stage uses (sized to
 *  the longest word, generous) so the tutorial teaches the real geometry. */
const SLOT_FONT = fontSizes.body + 3;
function slotWidthFor(sentence: Sentence): number {
  const est = (t: string) => {
    let w = 0;
    for (const ch of t) w += /[\x20-\x7E]/.test(ch) ? SLOT_FONT * 0.7 : SLOT_FONT * 1.12;
    return w;
  };
  const maxW = Math.max(...sentence.blocks.map((b) => est(b.s)));
  return Math.max(60, Math.min(240, Math.ceil(maxW + 2 * spacing.sm + 6)));
}

export default function Tutorial() {
  const solves = useMemo(buildSolves, []);
  const setHasOnboarded = useSettingsStore((s) => s.setHasOnboarded);
  const discover = useDiscoveryStore((s) => s.discover);
  const romajiOn = useSettingsStore((s) => s.romajiSubtext);

  // step 0/1 = intro cards, 2/3/4 = the solves, 5 = the end card
  const [step, setStep] = useState(0);
  // the solve sub-machine
  const [phase, setPhase] = useState<'study' | 'build' | 'solved'>('study');
  const [placed, setPlaced] = useState<Block[]>([]);
  const [usedIdx, setUsedIdx] = useState<Set<number>>(new Set());
  const [wrongIdx, setWrongIdx] = useState(-1);
  const [shakeKey, setShakeKey] = useState(0);
  const [hintOn, setHintOn] = useState(false); // solve 2: the button's effect
  const [timedOut, setTimedOut] = useState(false); // solve 3: clock ran dry
  const [msLeft, setMsLeft] = useState(0);
  const deadlineRef = useRef(0); // wall-clock deadline of the solve-3 timer

  const solveIdx = step - 2;
  const solve = solveIdx >= 0 && solveIdx < 3 ? solves[solveIdx] : null;
  const isLast = step === 5;

  const exit = () => {
    setHasOnboarded(true);
    // First-open entry reached this screen via router.replace from index —
    // the tutorial IS the root of the stack, so dismissAll would no-op.
    // Back out when there's a page under us (Home/Settings entry), else
    // replace into Home directly.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const skip = () => {
    sound('ui', { volume: 0.5 });
    exit();
  };

  /** Enter solve `i`: reset the sub-machine. */
  const startSolve = (i: number) => {
    setStep(i + 2);
    setPhase('study');
    setPlaced([]);
    setUsedIdx(new Set());
    setWrongIdx(-1);
    setHintOn(false);
    setTimedOut(false);
    setMsLeft(0);
    deadlineRef.current = 0;
    sound('deal', { volume: 0.55 });
  };

  // the solve-3 clock — generous (1.5×) and forgiving: running it dry
  // doesn't fail anything, it reveals the answer and moves on with a
  // teaching line instead of a heart. The deadline lives in a ref (the
  // interval reads it live); msLeft is just the display state.
  useEffect(() => {
    if (!solve || solve.guide !== 'solo' || phase !== 'build' || timedOut) return;
    if (deadlineRef.current === 0) return; // armed at READY below
    const id = setInterval(() => {
      const left = Math.max(0, deadlineRef.current - Date.now());
      setMsLeft(left);
      if (left <= 0) {
        setTimedOut(true);
        sound('wrong', { volume: 0.7 });
        haptic('error');
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solve, phase, timedOut]);

  const beginBuild = () => {
    if (!solve || phase !== 'study') return;
    setPhase('build');
    setHintOn(false);
    if (solve.guide === 'solo') {
      // the same curve the game uses, ×1.5 slack — a real clock, but a
      // kind one
      const ms = buildSeconds(1, solve.sentence.blocks.length, 'easy') * 1.5 * 1000;
      deadlineRef.current = Date.now() + ms;
      setMsLeft(ms);
    } else {
      deadlineRef.current = 0;
      setMsLeft(0);
    }
    haptic('light');
    sound('flip', { volume: 0.7 });
  };

  /** The tray chip that completes the next slot — the guide's target. */
  const nextTrayIdx = useMemo(() => {
    if (!solve || phase !== 'build') return -1;
    const target = solve.sentence.blocks[placed.length];
    if (!target) return -1;
    return trayOf(solve.sentence).findIndex(
      (b, i) => !usedIdx.has(i) && b.s === target.s && b.r === target.r,
    );
  }, [solve, phase, placed, usedIdx]);

  const tapTray = (i: number, block: Block) => {
    if (!solve || phase !== 'build') return;
    const target = solve.sentence.blocks[placed.length];
    if (!target) return;
    if (block.s === target.s && block.r === target.r) {
      const nextPlaced = [...placed, block];
      const nextUsed = new Set(usedIdx);
      nextUsed.add(i);
      setPlaced(nextPlaced);
      setUsedIdx(nextUsed);
      setWrongIdx(-1);
      setHintOn(false);
      haptic('light');
      sound('tap', { volume: 0.65, rate: 1 + placed.length * 0.08 });
      if (nextPlaced.length === solve.sentence.blocks.length) {
        // SOLVED — count it as discovered and celebrate, tutorial-lite
        discover(solve.sentence.id);
        sound('perfect', { volume: 0.9 });
        haptic('success');
        setPhase('solved');
      }
    } else {
      setWrongIdx(i);
      setShakeKey((k) => k + 1);
      haptic('error');
      sound('wrong', { volume: 0.6 });
    }
  };

  /* ---- intro card (step 0 only — the difficulty explainer owns step 1,
     so this must NOT catch it) ------------------------------------------- */
  if (step === 0) {
    return (
      <Screen contentStyle={s.center}>
        <View style={s.skipRow}>
          <Pressable onPress={skip} hitSlop={12} accessibilityLabel="Skip tutorial">
            <Text style={s.skip}>skip</Text>
          </Pressable>
        </View>
        <TofuMascot size={110} />
        <Animated.View
          key={step}
          entering={ZoomIn.duration(180)}
          style={s.card}
        >
          <Text style={s.cardEmoji}>🧱</Text>
          <Text style={s.cardTitle}>WELCOME!</Text>
          <Text style={s.cardBody}>
            Here is the whole game:{'\n\n'}1. Study an English sentence and its Japanese word
            blocks.{'\n'}2. Tap READY when you know it — the clock waits for you.{'\n'}3. Tap
            the blocks in the right order to rebuild the Japanese.{'\n\n'}Miss a word in a real
            run and it goes into your 📓 Notes for review.
          </Text>
        </Animated.View>
        <ChunkyButton
          label="THE MODES →"
          onPress={() => {
            sound('flip', { volume: 0.7 });
            setStep(1);
          }}
          style={s.cta}
        />
        <StepDots step={step} total={6} />
      </Screen>
    );
  }

  /* ---- the difficulty explainer (step 1) -------------------------------- */
  if (step === 1) {
    return (
      <Screen contentStyle={s.center}>
        <View style={s.skipRow}>
          <Pressable onPress={skip} hitSlop={12} accessibilityLabel="Skip tutorial">
            <Text style={s.skip}>skip</Text>
          </Pressable>
        </View>
        <Text style={s.pageTitle}>Choose your speed</Text>
        <Text style={s.pageSub}>
          Every run deals real Japanese sentences — N5 first (everyday basics), N4 mixed in on
          the tougher modes (longer, richer). The three doors only change the pressure:
        </Text>
        {DIFFICULTIES.map((k: DifficultyKey) => {
          const d = BALANCE.difficulties[k];
          return (
            <View key={k} style={s.diffRow}>
              <Text style={s.diffJp}>{d.jp}</Text>
              <View style={s.diffMid}>
                <Text style={s.diffEn}>{d.en}</Text>
                <Text style={s.diffBlurb}>{d.blurb}</Text>
              </View>
              <Text style={s.diffFacts}>
                {'❤️'.repeat(d.hearts)}{'\n'}score ×{d.scoreMult}
              </Text>
            </View>
          );
        })}
        <ChunkyButton
          label="LET'S BUILD ONE →"
          sub="guided · no pressure"
          onPress={() => startSolve(0)}
          style={s.cta}
        />
        <StepDots step={step} total={6} />
      </Screen>
    );
  }

  /* ---- the end card ------------------------------------------------------ */
  if (isLast) {
    return (
      <Screen contentStyle={s.center}>
        <TofuMascot size={130} mood="happy" />
        <Animated.View entering={ZoomIn.duration(200)} style={s.card}>
          <Text style={s.cardEmoji}>🎉</Text>
          <Text style={s.cardTitle}>YOU'RE READY!</Text>
          <Text style={s.cardBody}>
            You solved three real sentences — they're already in your 📚 Collection, and the
            Recall mode will quiz you on them.{'\n\n'}がんばって — good luck out there!
          </Text>
        </Animated.View>
        <ChunkyButton label="DONE" onPress={exit} style={s.cta} />
      </Screen>
    );
  }

  /* ---- the guided solves (steps 2..4) ----------------------------------- */
  if (!solve) return null;
  const tray = trayOf(solve.sentence);
  const slotWidth = slotWidthFor(solve.sentence);
  const showHintChip = solve.guide === 'auto' ? nextTrayIdx : hintOn ? nextTrayIdx : -1;
  const timerPct =
    solve.guide === 'solo' && phase === 'build' && msLeft > 0
      ? (msLeft / (buildSeconds(1, solve.sentence.blocks.length, 'easy') * 1.5 * 1000)) * 100
      : solve.guide === 'solo' && phase === 'build'
        ? 0
        : 100;

  return (
    <Screen scroll={false} contentStyle={s.root}>
      <View style={s.hud}>
        <Text style={s.hudLabel}>
          GUIDE {solveIdx + 1}/3 · {solve.guide === 'auto' ? 'glowing' : solve.guide === 'hint' ? 'hint' : 'solo'}
        </Text>
        <View style={s.hudSpacer} />
        <Pressable onPress={skip} hitSlop={12} accessibilityLabel="Skip tutorial">
          <Text style={s.skip}>skip</Text>
        </Pressable>
      </View>
      <StepDots step={step} total={6} />

      <Text style={s.targetEn} numberOfLines={2}>
        {solve.sentence.t}
      </Text>

      {solve.guide === 'solo' && phase === 'build' && (
        <View style={[s.timerTrack, timedOut && s.timerTrackDead]}>
          <View
            style={[
              s.timerFill,
              { width: `${timerPct}%`, backgroundColor: timedOut ? colors.disabled : timerPct > 40 ? colors.secondary : colors.danger },
            ]}
          />
        </View>
      )}

      <View style={s.phaseWrap}>
        {/* study: the cards + the READY gate, exactly like the game */}
        {phase === 'study' && (
          <>
            <Text style={s.coach}>{solve.coach}</Text>
            <ScrollView
              style={s.studyScroll}
              contentContainerStyle={s.studyInner}
              showsVerticalScrollIndicator={false}
            >
              {solve.sentence.blocks.map((b, i) => (
                <WordChip
                  key={`${b.s}-${i}`}
                  block={b}
                  variant="study"
                  index={i}
                  showRomaji={romajiOn}
                  showMeaning
                />
              ))}
            </ScrollView>
            {/* THE READY GATE — the same button recipe the game uses
                (deep edge + face + press-sink). The tutorial MUST teach
                this button: it is the only way a round starts. */}
            <View style={s.lane}>
              <Pressable
                onPress={beginBuild}
                accessibilityRole="button"
                accessibilityLabel="Ready — start building"
                style={({ pressed }) => [s.readyOuter, pressed && s.readyPressed]}
              >
                <View style={s.readyFace}>
                  <Text style={s.readyLabel}>READY</Text>
                </View>
              </Pressable>
            </View>
          </>
        )}

        {/* build: the skeleton + the bank, the game's own grammar */}
        {phase === 'build' && !timedOut && (
          <>
            <Text style={s.coach}>{solve.buildCoach}</Text>
            <View style={s.slotArea}>
              <View style={s.slots}>
                {solve.sentence.blocks.map((b, i) => (
                  <WordChip
                    key={`s-${i}`}
                    block={b}
                    variant="slot"
                    slotWidth={slotWidth}
                    filled={i < placed.length}
                  />
                ))}
              </View>
            </View>
            <View style={s.lane}>
              {solve.guide === 'hint' && (
                <Pressable
                  onPress={() => {
                    haptic('light');
                    sound('ui', { volume: 0.5 });
                    setHintOn(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Hint — glow the next block"
                  style={s.hintBtn}
                >
                  <Text style={s.hintBtnText}>💡 hint</Text>
                </Pressable>
              )}
            </View>
            <ScrollView
              style={s.trayScroll}
              contentContainerStyle={s.tray}
              showsVerticalScrollIndicator={false}
            >
              {tray.map((b, i) => (
                <WordChip
                  key={`t-${i}`}
                  block={b}
                  variant="tray"
                  index={i}
                  spent={usedIdx.has(i)}
                  showRomaji={romajiOn}
                  onPress={() => tapTray(i, b)}
                  hint={showHintChip === i}
                  shakeKey={wrongIdx === i ? shakeKey : 0}
                  wrong={wrongIdx === i}
                />
              ))}
            </ScrollView>
          </>
        )}

        {/* solved / timed out: praise + the full sentence + next */}
        {(phase === 'solved' || timedOut) && (
          <Animated.View entering={FadeIn.duration(200)} style={s.donePanel}>
            <Text style={s.doneTitle}>
              {timedOut ? "TIME'S UP — no heart lost here" : 'NAILED IT!'}
            </Text>
            <Text style={s.doneJp}>{solve.sentence.text}</Text>
            <Text style={s.doneEn}>{solve.sentence.t}</Text>
            <Text style={s.doneNote}>
              {timedOut
                ? 'In a real run that costs a heart — you\'ll get faster.'
                : 'Filed into your 📚 Collection and the Recall pool.'}
            </Text>
            <ChunkyButton
              label={solveIdx < 2 ? 'NEXT ONE →' : 'FINISH →'}
              onPress={() => {
                haptic('light');
                sound('ui', { volume: 0.6 });
                if (solveIdx < 2) startSolve(solveIdx + 1);
                else setStep(5);
              }}
              style={s.doneBtn}
            />
          </Animated.View>
        )}
      </View>
    </Screen>
  );
}

/** The tray order — deterministic scrambled (the game's recipe, but
 *  seeded fixed per sentence so the tutorial is identical every time). */
function trayOf(sentence: Sentence): Block[] {
  // rotate by 1 + a stable offset per length: always looks shuffled for
  // 3+ blocks, zero dependencies on the rng module
  const n = sentence.blocks.length;
  const off = n % 2 === 0 ? 2 : 1;
  return sentence.blocks.map((_, i) => sentence.blocks[(i + off) % n]);
}

function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <View style={s.dots}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.dot, i === step && s.dotOn]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { padding: spacing.lg },
  center: { alignItems: 'center', gap: spacing.lg, padding: spacing.xl },
  skipRow: { alignSelf: 'flex-end', width: '100%', alignItems: 'flex-end' },
  skip: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.inkSoft },
  pageTitle: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    textAlign: 'center',
  },
  pageSub: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
    elevation: 6,
    width: '100%',
  },
  cardEmoji: { fontSize: 52, textAlign: 'center' },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    letterSpacing: 2,
  },
  cardBody: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 24,
  },
  cta: { width: '100%' },
  // the difficulty explainer rows
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    width: '100%',
  },
  diffJp: { fontSize: 26, color: colors.ink },
  diffMid: { flex: 1, gap: 2 },
  diffEn: { fontFamily: fonts.bold, fontSize: fontSizes.body, color: colors.ink },
  diffBlurb: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  diffFacts: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'right',
  },
  // the solve stage
  hud: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  hudLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
    letterSpacing: 1.5,
  },
  hudSpacer: { flex: 1 },
  dots: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', marginVertical: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.inkSoft, opacity: 0.3 },
  dotOn: { backgroundColor: colors.primary, opacity: 1 },
  targetEn: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    minHeight: 24,
  },
  coach: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginBottom: spacing.sm,
    lineHeight: 19,
  },
  timerTrack: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.bgAlt,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  timerTrackDead: { opacity: 0.5 },
  timerFill: { height: '100%', borderRadius: radius.pill },
  phaseWrap: { flex: 1 },
  studyScroll: { flexShrink: 0 },
  studyInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignContent: 'center',
    flexGrow: 1,
    paddingVertical: spacing.xs,
  },
  slotArea: { justifyContent: 'center', minHeight: 96, flexShrink: 0 },
  slots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    flexShrink: 0,
  },
  lane: { height: 44, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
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
  hintBtn: {
    backgroundColor: colors.sun,
    borderColor: colors.sunDeep,
    borderWidth: 2,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: 8,
  },
  hintBtnText: { fontFamily: fonts.bold, fontSize: fontSizes.body, color: colors.ink },
  trayScroll: {
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: colors.bgAlt,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
  tray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
  },
  donePanel: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginTop: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  doneTitle: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.successDeep,
  },
  doneJp: { fontSize: fontSizes.h2, color: colors.ink, textAlign: 'center', lineHeight: 36 },
  doneEn: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  doneNote: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  doneBtn: { marginTop: spacing.md, alignSelf: 'stretch' },
});
