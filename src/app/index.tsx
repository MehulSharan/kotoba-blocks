// src/app/index.tsx — Home screen: mascot, title, PLAY, quick links.
// Streak presence: the chip up top states the streak in words ("3-day
// streak", not a bare number), and the one message that actually moves
// retention — "play today" — renders only when it's true: you have a
// streak AND today isn't the day that extended it. Once you've played,
// the nudge disappears until tomorrow. No red, no shame — the 🔥 carries
// the urgency, the pill stays warm cream.

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { TofuMascot } from '@/components/TofuMascot';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';
import { useMetaStore } from '@/store/metaStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useDiscoveryStore } from '@/store/discoveryStore';
import { dayKey, dueNotes, useNotesStore } from '@/store/notesStore';

export default function Home() {
  const streak = useMetaStore((s) => s.streakCount);
  const lastPlayedDay = useMetaStore((s) => s.lastPlayedDay);
  const games = useMetaStore((s) => s.gamesPlayed);
  const notes = useNotesStore((s) => s.notes);
  const due = useMemo(
    () => dueNotes(notes, dayKey(new Date())).length,
    [notes],
  );
  const found = useDiscoveryStore((s) => s.discovered.length);

  // The first-open handoff: Home waits for the persisted settings to
  // rehydrate (a returning player's hasOnboarded is true the moment
  // storage lands — no flash-redirect), then walks a brand-new player
  // straight into the interactive tutorial. Every other visit lands here.
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const [hydrated, setHydrated] = useState(useSettingsStore.persist.hasHydrated());
  useEffect(
    () => useSettingsStore.persist.onFinishHydration(() => setHydrated(true)),
    [],
  );
  useEffect(() => {
    if (hydrated && !hasOnboarded) router.replace('/tutorial');
  }, [hydrated, hasOnboarded]);

  const playedToday = lastPlayedDay === dayKey(new Date());
  const streakAtRisk = streak > 0 && !playedToday;

  return (
    <Screen scroll={false} contentStyle={{ padding: spacing.xl }}>
      <View style={s.topRow}>
        {streak > 0 && (
          <Animated.View entering={FadeInDown.delay(120).duration(300)}>
            <View style={s.chip}>
              <Text style={s.chipText}>🔥 {streak}-day streak</Text>
            </View>
          </Animated.View>
        )}
      </View>

      <View style={s.hero}>
        <TofuMascot size={150} />
        <Text style={s.title}>Kotoba Blocks</Text>
        <Text style={s.subtitle}>Build Japanese sentences, one block at a time.</Text>
      </View>

      <View style={s.actions}>
        {streakAtRisk && (
          <View style={s.nudge}>
            <Text style={s.nudgeText}>Play today to keep your streak alive! 🔥</Text>
          </View>
        )}
        <ChunkyButton label="PLAY" onPress={() => router.push('/difficulty')} />
        <View style={s.row}>
          {/* The collection is the long game — every sentence found so
              far, and how much of the bank is still dark. */}
          <ChunkyButton
            small
            variant="secondary"
            label="📚 Collection"
            sub={found > 0 ? `${found} found` : 'start exploring'}
            style={{ flex: 1 }}
            onPress={() => router.push('/collection')}
          />
          <ChunkyButton
            small
            variant="sun"
            label="📓 Notes"
            sub={due > 0 ? `${due} due` : undefined}
            style={{ flex: 1 }}
            onPress={() => router.push('/notes')}
          />
        </View>
        <View style={s.row}>
          <ChunkyButton
            small
            variant="ghost"
            label="❓ How to play"
            style={{ flex: 1 }}
            onPress={() => router.push('/tutorial')}
          />
          <ChunkyButton
            small
            variant="ghost"
            label="⚙️ Settings"
            style={{ flex: 1 }}
            onPress={() => router.push('/settings')}
          />
        </View>
        {games > 0 && <Text style={s.games}>{games} runs played</Text>}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  chip: {
    backgroundColor: colors.bgAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  chipText: { fontFamily: fonts.bold, fontSize: fontSizes.small, color: colors.ink },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  title: { fontFamily: fonts.display, fontSize: fontSizes.display, color: colors.ink },
  subtitle: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  actions: { gap: spacing.md, paddingBottom: spacing.xl },
  nudge: {
    alignSelf: 'center',
    backgroundColor: colors.bgAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 7,
  },
  nudgeText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.ink,
  },
  row: { flexDirection: 'row', gap: spacing.md },
  games: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
