// src/app/sentence.tsx — the collection detail view: everything one
// discovered sentence knows about itself. The English translation, the
// full Japanese text, and the PROPER BLOCK ORDER as study cards (JP
// surface + reading-romaji + meaning gloss) — the answer key the player
// earned by solving it. Undiscovered ids (deep links, stale history) get
// an honest "still hiding" card instead of a spoiler, because the
// collection's whole grammar is: solved = revealed.

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { WordChip } from '@/components/WordChip';
import { findSentence } from '@/game/sentences';
import { discoveredSet, useDiscoveryStore } from '@/store/discoveryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

export default function SentenceDetail() {
  const p = useLocalSearchParams<{ id: string }>();
  const id = Number(p.id);
  const discoveredIds = useDiscoveryStore((s) => s.discovered);
  const romajiOn = useSettingsStore((s) => s.romajiSubtext);

  const found = useMemo(() => findSentence(id), [id]);
  const isDiscovered = useMemo(
    () => discoveredSet(discoveredIds).has(id),
    [discoveredIds, id],
  );
  // discovery ordinal — #1 is the first sentence the player ever solved
  const ordinal = discoveredIds.indexOf(id) + 1;

  if (!found || !isDiscovered) {
    return (
      <Screen contentStyle={s.center}>
        <Text style={s.lockEmoji}>🔒</Text>
        <Text style={s.lockTitle}>Still hiding</Text>
        <Text style={s.lockBody}>
          You haven't solved this one yet — no spoilers! Play a round and
          it might deal it to you.
        </Text>
        <ChunkyButton label="BACK" onPress={() => router.back()} />
      </Screen>
    );
  }

  const { sentence, level } = found;
  return (
    <Screen contentStyle={s.wrap}>
      <View style={s.metaRow}>
        <View style={[s.levelPill, level === 'N5' ? s.pillN5 : s.pillN4]}>
          <Text style={s.levelPillText}>{level}</Text>
        </View>
        <Text style={s.meta}>
          Discovery #{ordinal} · {sentence.blocks.length} blocks · Tatoeba #{sentence.id}
        </Text>
      </View>

      <View style={s.card}>
        <Text style={s.enLabel}>ENGLISH</Text>
        <Text style={s.en}>{sentence.t}</Text>

        <View style={s.divider} />

        <Text style={s.enLabel}>JAPANESE</Text>
        <Text style={s.jp}>{sentence.text}</Text>

        <View style={s.divider} />

        <Text style={s.enLabel}>THE PROPER BLOCK ORDER</Text>
        <View style={s.blocks}>
          {sentence.blocks.map((b, i) => (
            <WordChip
              key={`${b.s}-${i}`}
              block={b}
              variant="study"
              index={i}
              showRomaji={romajiOn}
              showMeaning
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  wrap: { gap: spacing.md, padding: spacing.xl },
  center: { alignItems: 'center', gap: spacing.lg, padding: spacing.xl, justifyContent: 'center' },
  lockEmoji: { fontSize: 64 },
  lockTitle: { fontFamily: fonts.display, fontSize: fontSizes.h1, color: colors.ink },
  lockBody: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
    lineHeight: 24,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  levelPill: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  pillN5: { backgroundColor: colors.jpBlockBg },
  pillN4: { backgroundColor: '#FFE3D0' },
  levelPillText: { fontFamily: fonts.bold, fontSize: fontSizes.tiny, color: colors.ink },
  meta: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    flex: 1,
    flexWrap: 'wrap',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  enLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: colors.inkSoft,
  },
  en: {
    fontFamily: fonts.body,
    fontSize: fontSizes.h2,
    color: colors.ink,
    lineHeight: 32,
  },
  jp: { fontSize: fontSizes.h2, color: colors.ink, lineHeight: 40 },
  divider: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.bgAlt,
    marginVertical: spacing.xs,
  },
  blocks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
});
