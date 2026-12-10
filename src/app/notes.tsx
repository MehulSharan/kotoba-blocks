// src/app/notes.tsx — your word notebook. Every block you get wrong is
// saved here automatically with its sentence, on a Leitner-box review
// schedule. The list IS the screen — flashcards are strictly opt-in, a
// deliberate tap on the button at the bottom. Nothing here ever
// auto-starts a session.

import { useMemo } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import {
  MASTERED_BOX,
  dayKey,
  dueNotes,
  useNotesStore,
  type Note,
} from '@/store/notesStore';
import { useSettingsStore } from '@/store/settingsStore';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

export default function Notes() {
  const notes = useNotesStore((s) => s.notes);
  const removeNote = useNotesStore((s) => s.removeNote);
  const reset = useNotesStore((s) => s.reset);
  const romajiOn = useSettingsStore((s) => s.romajiSubtext);

  const today = dayKey(new Date());
  const due = useMemo(() => dueNotes(notes, today), [notes, today]);
  const mastered = useMemo(
    () => notes.filter((n) => n.box === MASTERED_BOX).length,
    [notes],
  );

  const confirmRemove = (n: Note) => {
    Alert.alert('Remove note?', `${n.s} — ${n.m.slice(0, 40)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeNote(n.id) },
    ]);
  };

  const confirmReset = () => {
    Alert.alert('Clear all notes?', 'This wipes your whole SRS history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: reset },
    ]);
  };

  const dueLabel = (n: Note): string => {
    if (n.box === MASTERED_BOX) return '完 mastered';
    if (n.dueDay <= today) return 'due now';
    const days = Math.round(
      (new Date(n.dueDay).getTime() - new Date(today).getTime()) / 86_400_000,
    );
    return days <= 1 ? 'tomorrow' : `in ${days}d`;
  };

  return (
    <Screen
      scroll={false}
      contentStyle={{ padding: spacing.xl, gap: spacing.md }}
    >
      <View style={s.header}>
        <Text style={s.title}>📓 Your notes</Text>
        {notes.length > 0 && (
          <Pressable onPress={confirmReset} hitSlop={8} accessibilityRole="button">
            <Text style={s.clearBtn}>Clear</Text>
          </Pressable>
        )}
      </View>

      <View style={s.statsRow}>
        <View style={s.stat}>
          <Text style={s.statNum}>{notes.length}</Text>
          <Text style={s.statLabel}>saved</Text>
        </View>
        <View style={[s.stat, due.length > 0 && s.statHot]}>
          <Text style={[s.statNum, due.length > 0 && s.statNumHot]}>{due.length}</Text>
          <Text style={s.statLabel}>due now</Text>
        </View>
        <View style={s.stat}>
          <Text style={s.statNum}>{mastered}</Text>
          <Text style={s.statLabel}>mastered</Text>
        </View>
      </View>

      {notes.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyEmoji}>🫘</Text>
          <Text style={s.emptyText}>
            No notes yet! Play a round — every block you tap wrong lands here
            with its sentence, ready for spaced review.
          </Text>
          <ChunkyButton small label="PLAY" onPress={() => router.push('/difficulty')} />
        </View>
      ) : (
        <>
          {/* The list is the screen — browse freely, no session in your face. */}
          <FlatList
            style={s.list}
            data={notes}
            keyExtractor={(n) => n.id}
            contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.sm }}
            renderItem={({ item }) => (
              <View style={s.noteCard}>
                <View style={s.noteMain}>
                  <View style={s.noteHead}>
                    <Text style={s.noteWord}>{item.s}</Text>
                    <Text style={s.noteReading}>{romajiOn ? item.ro : item.r}</Text>
                  </View>
                  <Text style={s.noteMeaning} numberOfLines={1}>
                    {item.m}
                  </Text>
                  <Text style={s.noteSentence} numberOfLines={1}>
                    {item.sentenceText}
                  </Text>
                </View>
                <View style={s.noteSide}>
                  {/* the mini box ladder — the same five squares the review
                      screen climbs, at list scale. flexShrink 0: the ladder
                      is fixed geometry (the Android wrap rule). */}
                  <View style={s.ladder}>
                    {Array.from({ length: MASTERED_BOX }, (_, i) => (
                      <View
                        key={i}
                        style={[
                          s.ladSq,
                          i < item.box &&
                            (item.box === MASTERED_BOX ? s.ladOnGreen : s.ladOn),
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[s.due, item.dueDay <= today && s.dueNow]}>{dueLabel(item)}</Text>
                </View>
              </View>
            )}
          />

          {/* Flashcards: strictly opt-in. When you want them, they're one
              deliberate tap away — never once before that. */}
          <ChunkyButton
            small
            variant={due.length > 0 ? 'sun' : 'ghost'}
            disabled={due.length === 0}
            label={
              due.length > 0
                ? `▶ FLASHCARDS · ${due.length} due`
                : '✓ ALL CAUGHT UP'
            }
            onPress={() => router.push('/review')}
          />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
  },
  clearBtn: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    paddingVertical: 6,
    paddingLeft: 12,
  },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  statHot: { backgroundColor: '#FFF3D6' },
  statNum: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h2,
    color: colors.ink,
  },
  statNumHot: { color: colors.sunDeep },
  statLabel: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
  },
  list: { flex: 1 },
  empty: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl },
  emptyEmoji: { fontSize: 56 },
  emptyText: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  noteCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    alignItems: 'center',
  },
  noteMain: { flex: 1, gap: 2 },
  noteHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  noteWord: {
    // system CJK font
    fontSize: fontSizes.h2,
    color: colors.ink,
  },
  noteReading: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  noteMeaning: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.ink,
  },
  noteSentence: {
    // system CJK font
    fontSize: fontSizes.small,
    color: colors.inkSoft,
  },
  noteSide: { alignItems: 'center', gap: 4 },
  ladder: { flexDirection: 'row', gap: 3, flexShrink: 0 },
  ladSq: {
    width: 10,
    height: 10,
    borderRadius: 3,
    backgroundColor: colors.disabled,
  },
  ladOn: { backgroundColor: colors.secondaryDeep },
  ladOnGreen: { backgroundColor: colors.successDeep },
  due: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
  },
  dueNow: { color: colors.sunDeep, fontFamily: fonts.bold },
});
