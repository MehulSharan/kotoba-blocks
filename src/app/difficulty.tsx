// src/app/difficulty.tsx — pick your challenge. The three names teach
// three real Japanese words (yukkuri = slowly, futsuu = normal, isogu =
// hurry), so the cards lead with the WORD, then give each mode a face
// (🐢 walker 🏃 — one speed metaphor per clock), a flavor line from
// balance.ts (finally used!), and the honest numbers: hearts, clock
// multiplier, score multiplier. Same chunky press-sink recipe as
// ChunkyButton (deep edge + face + translateY), sized as a card instead
// of a pill — these are the three doors of the game, they should look
// like doors, not menu rows.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { BALANCE, DIFFICULTIES, type DifficultyKey } from '@/game/balance';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';
import { haptic } from '@/utils/haptics';

const FACE: Record<DifficultyKey, { face: string; deep: string }> = {
  easy: { face: colors.secondary, deep: colors.secondaryDeep },
  normal: { face: colors.primary, deep: colors.primaryDeep },
  hard: { face: colors.danger, deep: colors.dangerDeep },
};

// One speed metaphor per mode — the personality line of the card.
const SPIRIT: Record<DifficultyKey, string> = {
  easy: '🐢',
  normal: '🚶',
  hard: '🏃',
};

function ModeCard({ dKey }: { dKey: DifficultyKey }) {
  const d = BALANCE.difficulties[dKey];
  const v = FACE[dKey];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic('light');
        // replace, not push: the picker is a launcher, not a page you
        // return to — back from the game must land on home (or wherever
        // you launched from), never back onto this list.
        router.replace({ pathname: '/game', params: { difficulty: dKey } });
      }}
      style={({ pressed }) => [s.outer, { backgroundColor: v.deep }, pressed && s.pressed]}
    >
      <View style={[s.face, { backgroundColor: v.face }]}>
        <View style={s.topRow}>
          <View style={s.nameBlock}>
            <Text style={s.jp}>{d.jp}</Text>
            <Text style={s.romaji}>{d.romaji}</Text>
          </View>
          <Text style={s.spirit}>{SPIRIT[dKey]}</Text>
        </View>
        <Text style={s.blurb}>{d.blurb}</Text>
        <Text style={s.facts}>
          {'❤️'.repeat(d.hearts)} · clock ×{d.timeMult} · score ×{d.scoreMult}
        </Text>
      </View>
    </Pressable>
  );
}

export default function DifficultySelect() {
  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <Text style={s.title}>Choose your challenge</Text>
      {DIFFICULTIES.map((key) => (
        <ModeCard key={key} dKey={key} />
      ))}

      {/* The second mode — not a fourth difficulty door (no hearts/clock
          dials of its own): recall quizzes you on sentences you've
          already discovered. Styled as its own thing so the three doors
          stay a clean trio. */}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptic('light');
          // replace: a launcher, not a page you return to (same rule as
          // the difficulty doors above)
          router.replace('/recall');
        }}
        style={({ pressed }) => [s.recallOuter, pressed && s.recallPressed]}
      >
        <View style={s.recallFace}>
          <View style={s.recallTopRow}>
            <Text style={s.recallJp}>おもいだす</Text>
            <Text style={s.recallRomaji}>omoidasu · recall</Text>
            <Text style={s.recallSpirit}>🧠</Text>
          </View>
          <Text style={s.recallBlurb}>
            Pick the right block order for sentences you've already discovered — 3
            options, no clock, pure memory.
          </Text>
        </View>
      </Pressable>

      <Text style={s.note}>
        Fewer hearts, bigger multipliers — and the clock tightens every round.
        (Yes, the names are real Japanese — you just learned three words!)
      </Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  outer: {
    borderRadius: radius.lg,
    paddingVertical: 5, // the colored "edge" the face sinks into
  },
  pressed: {
    transform: [{ translateY: 5 }],
  },
  face: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  jp: {
    // system CJK font — big and proud, the word IS the button
    fontSize: 30,
    color: '#FFFFFF',
  },
  romaji: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: 'rgba(255,255,255,0.9)',
  },
  spirit: { fontSize: 30 },
  blurb: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: 'rgba(255,255,255,0.92)',
  },
  facts: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: 'rgba(255,255,255,0.85)',
  },
  note: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  // ---- the recall door: ink-bordered card, its own visual family ----
  recallOuter: {
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.ink,
    paddingVertical: 2,
  },
  recallPressed: { transform: [{ translateY: 3 }] },
  recallFace: {
    borderRadius: radius.md,
    backgroundColor: colors.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  recallTopRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  recallJp: { fontSize: 26, color: colors.ink },
  recallRomaji: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    flex: 1,
  },
  recallSpirit: { fontSize: 26 },
  recallBlurb: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
});
