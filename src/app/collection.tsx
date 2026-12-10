// src/app/collection.tsx — the completionist's ledger. Every sentence in
// the shipped bank is a row: DISCOVERED rows (solved in the game or the
// tutorial) show their English translation and open a detail view with
// the proper Japanese block order; everything else stays a locked
// SILHOUETTE — the shape of the English sentence as redaction bars, so
// the list reads as a map of found treasure and dark territory. Found
// sentences come first (newest discovery on top), then the hidden bulk.
// Milestone badges sit on top as the long-game reward layer.
//
// The list is a FlatList on purpose: 35,070 rows would be suicide for a
// plain ScrollView — windowing keeps ~a screen's worth of rows mounted
// at any time (and the screen itself is scroll={false} so the list owns
// scrolling; a FlatList inside the ScrollView wrapper would render all
// 35k rows at once — the nested-virtualization trap).

import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { allSentences } from '@/game/sentences';
import type { Level, Sentence } from '@/game/types';
import { discoveredSet, useDiscoveryStore } from '@/store/discoveryStore';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';
import { sound } from '@/utils/sound';
import { haptic } from '@/utils/haptics';

type Tab = 'all' | 'N5' | 'N4';

/* ---- milestone badges -----------------------------------------------------
 * Progress badges on two dials: absolute finds and per-level coverage.
 * `count` returns the CURRENT number on the badge's own dial; unlocked
 * when it reaches `goal`. Locked badges show their progress — a badge at
 * 47/50 is motivation, not shame. */
interface Badge {
  key: string;
  emoji: string;
  name: string;
  goal: number;
  /** Current number on this badge's own dial. */
  count: (found: { n5: number; n4: number }) => number;
  /** true = the dial is a percentage (display suffix differs) */
  pct: boolean;
}

function buildBadges(totals: { n5: number; n4: number }): Badge[] {
  const total = (goal: number): Pick<Badge, 'goal' | 'count' | 'pct'> => ({
    goal,
    count: (f) => f.n5 + f.n4,
    pct: false,
  });
  const n5pct = (goal: number): Pick<Badge, 'goal' | 'count' | 'pct'> => ({
    goal,
    count: (f) => (f.n5 / totals.n5) * 100,
    pct: true,
  });
  const n4pct = (goal: number): Pick<Badge, 'goal' | 'count' | 'pct'> => ({
    goal,
    count: (f) => (f.n4 / totals.n4) * 100,
    pct: true,
  });
  return [
    { key: 'first', emoji: '🐣', name: 'First Find', ...total(1) },
    { key: 'b10', emoji: '🔎', name: 'Explorer', ...total(10) },
    { key: 'b50', emoji: '🧭', name: 'Pathfinder', ...total(50) },
    { key: 'b100', emoji: '🗺️', name: 'Surveyor', ...total(100) },
    { key: 'b500', emoji: '🏔️', name: 'Trailblazer', ...total(500) },
    { key: 'b1000', emoji: '🌟', name: 'Star Seeker', ...total(1000) },
    { key: 'b5000', emoji: '💎', name: 'Gem Hunter', ...total(5000) },
    { key: 'n5q', emoji: '🍵', name: 'N5 Quarter', ...n5pct(25) },
    { key: 'n5h', emoji: '🍶', name: 'N5 Halfway', ...n5pct(50) },
    { key: 'n5all', emoji: '🎓', name: 'N5 Complete', ...n5pct(100) },
    { key: 'n4q', emoji: '🌸', name: 'N4 Quarter', ...n4pct(25) },
    { key: 'n4h', emoji: '⛩️', name: 'N4 Halfway', ...n4pct(50) },
    { key: 'n4all', emoji: '👑', name: 'N4 Complete', ...n4pct(100) },
  ];
}

/* ---- list rows ------------------------------------------------------------ */
type Row =
  | { kind: 'header'; text: string }
  | { kind: 'sentence'; s: Sentence; level: Level; found: boolean };

export default function Collection() {
  const [tab, setTab] = useState<Tab>('all');
  const discoveredIds = useDiscoveryStore((s) => s.discovered);

  const view = useMemo(() => allSentences(), []);
  const totals = useMemo(
    () => ({ n5: view.n5.length, n4: view.n4.length }),
    [view],
  );
  const badges = useMemo(() => buildBadges(totals), [totals]);

  // found counts per level — the badges + header dials
  const foundCounts = useMemo(() => {
    const set = discoveredSet(discoveredIds);
    let n5 = 0;
    let n4 = 0;
    for (const s of view.n5) if (set.has(s.id)) n5++;
    for (const s of view.n4) if (set.has(s.id)) n4++;
    return { n5, n4 };
  }, [discoveredIds, view]);

  const rows = useMemo<Row[]>(() => {
    const set = discoveredSet(discoveredIds);
    // newest discovery first: rank by position in the chronological ledger
    const rank = new Map(discoveredIds.map((id, i) => [id, i]));
    const pool = tab === 'all' ? [...view.n5, ...view.n4] : view[tab.toLowerCase() as 'n5' | 'n4'];
    const found = pool.filter((s) => set.has(s.id));
    const hidden = pool.filter((s) => !set.has(s.id));
    found.sort((a, b) => (rank.get(b.id) ?? 0) - (rank.get(a.id) ?? 0));
    const out: Row[] = [];
    if (found.length > 0) out.push({ kind: 'header', text: `DISCOVERED · ${found.length}` });
    out.push(...found.map((s): Row => ({ kind: 'sentence', s, level: levelOf(view, s), found: true })));
    out.push({ kind: 'header', text: `STILL HIDING · ${hidden.length}` });
    out.push(...hidden.map((s): Row => ({ kind: 'sentence', s, level: levelOf(view, s), found: false })));
    return out;
  }, [discoveredIds, tab, view]);

  const foundTotal = foundCounts.n5 + foundCounts.n4;
  const bankTotal = totals.n5 + totals.n4;

  return (
    <Screen scroll={false} contentStyle={s.root}>
      <Text style={s.title}>📚 Collection</Text>
      <Text style={s.progress}>
        {foundTotal.toLocaleString()} / {bankTotal.toLocaleString()} found ·{' '}
        {((foundTotal / bankTotal) * 100).toFixed(1)}%
      </Text>

      {/* level tabs */}
      <View style={s.tabs}>
        {(['all', 'N5', 'N4'] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              haptic('light');
              setTab(t);
            }}
            accessibilityRole="button"
            style={[s.tab, tab === t && s.tabOn]}
          >
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>
              {t === 'all' ? `All ${bankTotal.toLocaleString()}` : t}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* the badge shelf */}
      <FlatList
        horizontal
        data={badges}
        keyExtractor={(b) => b.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.badgeRow}
        renderItem={({ item: b }) => {
          const cur = b.count(foundCounts);
          const on = cur >= b.goal;
          return (
            <View style={[s.badge, on && s.badgeOn]}>
              <Text style={[s.badgeEmoji, !on && s.badgeEmojiOff]}>{on ? b.emoji : '🔒'}</Text>
              <Text style={s.badgeName}>{b.name}</Text>
              <Text style={[s.badgeProg, on && s.badgeProgOn]}>
                {on
                  ? b.pct
                    ? `${b.goal}% ✓`
                    : `${b.goal.toLocaleString()}+`
                  : b.pct
                    ? `${Math.floor(cur)}% / ${b.goal}%`
                    : `${Math.floor(cur).toLocaleString()} / ${b.goal.toLocaleString()}`}
              </Text>
            </View>
          );
        }}
      />

      {/* the sentence ledger — flex:1 is REQUIRED on both platforms: an
          unbounded FlatList renders all 35k rows (windowing needs a
          bounded viewport), and RNW's ScrollView would flexGrow anyway */}
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === 'header' ? `h${i}` : String(r.s.id))}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={7}
        style={s.list}
        contentContainerStyle={s.listInner}
        renderItem={({ item: r }) =>
          r.kind === 'header' ? (
            <Text style={r.text.startsWith('DISCOVERED') ? s.foundHeader : s.hiddenHeader}>
              {r.text}
            </Text>
          ) : (
            <SentenceRow row={r} />
          )
        }
        ListEmptyComponent={
          <Text style={s.empty}>Nothing here yet — play a round!</Text>
        }
      />
    </Screen>
  );
}

/** id → level, computed once for the app's lifetime (bank ids are unique
 *  across banks — bank-qc's cross-bank duplicate gate). */
let idLevelCache: Map<number, Level> | null = null;
function idLevel(view: ReturnType<typeof allSentences>): Map<number, Level> {
  if (!idLevelCache) {
    idLevelCache = new Map();
    for (const s of view.n5) idLevelCache.set(s.id, 'N5');
    for (const s of view.n4) idLevelCache.set(s.id, 'N4');
  }
  return idLevelCache;
}

function levelOf(view: ReturnType<typeof allSentences>, s: Sentence): Level {
  return idLevel(view).get(s.id) ?? 'N5';
}

function SentenceRow({ row }: { row: Extract<Row, { kind: 'sentence' }> }) {
  if (row.found) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptic('light');
          sound('ui', { volume: 0.5 });
          router.push({ pathname: '/sentence', params: { id: String(row.s.id) } });
        }}
        style={({ pressed }) => [s.row, pressed && s.rowPressed]}
      >
        <View style={[s.levelPill, row.level === 'N5' ? s.pillN5 : s.pillN4]}>
          <Text style={s.levelPillText}>{row.level}</Text>
        </View>
        <View style={s.rowMid}>
          <Text style={s.rowEn} numberOfLines={2}>
            {row.s.t}
          </Text>
          <Text style={s.rowSub}>{row.s.blocks.length} blocks · #{row.s.id}</Text>
        </View>
        <Text style={s.rowArrow}>›</Text>
      </Pressable>
    );
  }
  // the silhouette: the ENGLISH SHAPE as redaction bars — you see how long
  // the sentence is, word for word, but not a letter of it
  return (
    <View style={[s.row, s.rowLocked]}>
      <Text style={s.lock}>🔒</Text>
      <View style={s.rowMid}>
        <View style={s.bars}>
          {row.s.t.split(/\s+/).slice(0, 8).map((w, i) => (
            <View
              key={i}
              style={[s.bar, { width: Math.max(18, Math.min(70, w.length * 7)) }]}
            />
          ))}
        </View>
        <Text style={s.rowSub}>??? blocks · #{row.s.id}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { padding: spacing.lg, gap: spacing.sm },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  progress: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.disabled,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.primaryDeep },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  tabTextOn: { color: '#FFFFFF' },
  badgeRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  badge: {
    width: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.bgAlt,
    alignItems: 'center',
    padding: spacing.sm,
    gap: 2,
    opacity: 0.75,
  },
  badgeOn: { backgroundColor: colors.sun, opacity: 1, borderWidth: 2, borderColor: colors.sunDeep },
  badgeEmoji: { fontSize: 30 },
  badgeEmojiOff: { fontSize: 26, opacity: 0.9 },
  badgeName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    color: colors.ink,
    textAlign: 'center',
  },
  badgeProg: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
  },
  badgeProgOn: { color: colors.ink, fontFamily: fonts.bold },
  list: { flex: 1 },
  listInner: { paddingBottom: spacing.xl },
  foundHeader: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: colors.successDeep,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  hiddenHeader: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.tiny,
    letterSpacing: 1.5,
    color: colors.inkSoft,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  rowPressed: { transform: [{ translateY: 2 }] },
  rowLocked: { backgroundColor: 'rgba(255, 241, 224, 0.55)' },
  levelPill: {
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillN5: { backgroundColor: colors.jpBlockBg },
  pillN4: { backgroundColor: '#FFE3D0' },
  levelPillText: { fontFamily: fonts.bold, fontSize: fontSizes.tiny, color: colors.ink },
  rowMid: { flex: 1, gap: 2 },
  rowEn: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.ink,
  },
  rowSub: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
  },
  rowArrow: { fontSize: 22, color: colors.inkSoft },
  lock: { fontSize: 18 },
  bars: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.disabled },
  empty: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});
