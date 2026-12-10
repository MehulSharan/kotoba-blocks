// src/app/results.tsx — the run summary as ONE shareable object. The
// score, stats and mascot live inside a single framed hero card, and one
// tap on Share captures that card as a PNG (react-native-view-shot wraps
// it; the capture region is exactly the card's own pixels — ink border at
// the edge, like a game block) and hands it to the system sheet. The card
// carries the brand itself — wordmark footer, mascot, difficulty kicker —
// so the image travels with the game's name attached.
//
// The emoji caption is the card's text twin: the same numbers, the same
// earned rank word, restated for chat targets that can't take an image.
// On Android it's the fallback sheet (and the whole share if the capture
// ever fails); on web it rides along with the PNG.
//
// The stamp is a hanko, the red seal Japan stamps on documents: it grades
// the run by TAP ACCURACY (difficulty-independent — S needs every tap
// right), rotated a few degrees like a real press. Every rank caption is
// a real word the player just earned — かんぺき, すごい, いいね, がんばった
// — the difficulty names teach three words on the way in, the stamp
// teaches one more on the way out. Buttons live BELOW the card: the card
// is the trophy, the buttons are the lobby.

import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import ViewShot, { type CaptureOptions, type ViewShotRef } from 'react-native-view-shot';
import { shareAsync } from 'expo-sharing';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { TofuMascot } from '@/components/TofuMascot';
import { BALANCE, type DifficultyKey } from '@/game/balance';
import { useMetaStore } from '@/store/metaStore';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';
import { sound } from '@/utils/sound';

interface Rank {
  letter: string;
  jp: string;
  en: string;
  gold: boolean; // gold caption for the top grades
}

const rankOf = (accuracy: number): Rank => {
  if (accuracy >= 100) return { letter: 'S', jp: 'かんぺき', en: 'flawless!', gold: true };
  if (accuracy >= 90) return { letter: 'A', jp: 'すごい', en: 'amazing!', gold: true };
  if (accuracy >= 75) return { letter: 'B', jp: 'いいね', en: 'nice run!', gold: false };
  return { letter: 'C', jp: 'がんばった', en: 'good effort!', gold: false };
};

// One capture config. tmpfile on Android (a real file any share target
// can open, named after the run); data-uri on web, where the dev path
// needs bytes in-page (html2canvas-pro renders the DOM to a canvas —
// lazily imported, so it never enters the Android bundle at all).
const SHOT_OPTIONS: CaptureOptions = {
  format: 'png',
  fileName: 'kotoba-run',
  result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
};

export default function Results() {
  const p = useLocalSearchParams<Record<string, string | undefined>>();
  const score = Number(p.score ?? 0);
  const bonus = Number(p.bonus ?? 0);
  const hearts = Number(p.hearts ?? 0);
  const rounds = Number(p.rounds ?? 0);
  const accuracy = Number(p.accuracy ?? 100);
  const perfect = Number(p.perfect ?? 0);
  const notes = Number(p.notes ?? 0);
  const isBest = p.best === '1';
  const key = (p.difficulty ?? 'easy') as DifficultyKey;
  const isRecall = p.mode === 'recall';
  const d = BALANCE.difficulties[key] ?? BALANCE.difficulties.easy;

  const streak = useMetaStore((s) => s.streakCount);
  const rank = rankOf(accuracy);

  const titleColor = isBest ? '#FF9F1C' : colors.ink; // gold for new bests

  // ---- the share. One tap: capture the card, open the sheet. ----
  const shotRef = useRef<ViewShotRef>(null);

  // The caption — the card's text twin. Every number is the same one the
  // card renders (nothing invented, nothing stale); ONE Japanese word per
  // caption on purpose — the rank word the stamp just taught this run —
  // the rest stays romaji/ASCII for chat apps with thin CJK fonts.
  const shareText = () =>
    [
      `🧱 KOTOBA BLOCKS — ${isBest ? 'NEW BEST!' : 'Run complete!'}`,
      `${score.toLocaleString()} points · ${rank.jp} (${rank.letter})`,
      `${isRecall ? 'omoidasu · Recall' : d.romaji} · ${rounds} ${isRecall ? 'questions' : 'rounds'} · ${accuracy}% accuracy${streak > 0 ? ` · 🔥 ${streak}-day streak` : ''}`,
      'Build Japanese sentences, one block at a time.',
    ].join('\n');

  const onShare = async () => {
    sound('ui', { volume: 0.6 });
    const text = shareText();
    // Web-only capture scrub. html2canvas re-runs CSS animations inside
    // its render clone, and Reanimated leaves the completed entrances
    // inline on this subtree (FadeInDown on the card, ZoomIn on the
    // stamp, fill-mode backwards) — the clone would re-run them and
    // capture the card mid-fade: an all-white PNG at perfect dimensions.
    // Scrub `animation-name` off the subtree for the capture, restore
    // after. Post-completion this is visually a no-op on the live page.
    // Android needs none of it: the native capture photographs the
    // settled view directly.
    let restoreAnimations: (() => void) | null = null;
    if (Platform.OS === 'web' && shotRef.current) {
      const root = shotRef.current as unknown as HTMLElement;
      const touched: [HTMLElement | SVGElement, string][] = [];
      const walk = [root, ...Array.from(root.querySelectorAll('*'))] as (HTMLElement | SVGElement)[];
      for (const el of walk) {
        if (getComputedStyle(el).animationName !== 'none') {
          touched.push([el, el.getAttribute('style') ?? '']);
          el.style.animationName = 'none';
        }
      }
      restoreAnimations = () => {
        for (const [el, style] of touched) {
          if (style) el.setAttribute('style', style);
          else el.removeAttribute('style');
        }
      };
    }
    let uri: string | null = null;
    try {
      uri = (await shotRef.current?.capture()) ?? null;
    } catch {
      uri = null; // a failed capture must never kill the share — the
      // caption alone still carries the run
    } finally {
      restoreAnimations?.();
    }
    // Verification surface for the web rig (headless browsers have no
    // share sheet): the state below is the deterministic truth about what
    // the tap produced. There is no `window` on Android — skipped there.
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__share = {
        format: uri ? 'png' : 'text',
        text,
        dataLen: uri?.length ?? 0,
      };
      if (uri) (window as unknown as Record<string, unknown>).__shareUri = uri;
    }
    if (Platform.OS !== 'web') {
      // Android (the launch platform): the card PNG in the system sheet.
      if (uri) {
        try {
          await shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your run' });
          return;
        } catch {
          // no share target / backed out of the sheet — offer the caption
        }
      }
      try {
        await Share.share({ message: text });
      } catch {
        /* the sheet was dismissed — nothing left to do */
      }
      return;
    }
    // Web (dev + verification build only): a real desktop sheet when the
    // browser has one, else the PNG downloads and the caption goes to the
    // clipboard — the same two artifacts, minus the sheet.
    if (uri) {
      try {
        if (navigator.share && navigator.canShare) {
          const file = new File([await (await fetch(uri)).blob()], 'kotoba-run.png', {
            type: 'image/png',
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text });
            return;
          }
        }
      } catch {
        /* headless: no sheet — fall through to the download */
      }
      const a = document.createElement('a');
      a.href = uri;
      a.download = 'kotoba-run.png';
      a.click();
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* headless: clipboard not granted — the probe already recorded the
         share; nothing user-visible is lost on a dev build */
    }
  };

  const rows: [string, string][] = [
    ['Rounds survived', String(rounds)],
    ['Perfect rounds', String(perfect)],
    ['Tap accuracy', `${accuracy}%`],
    ['Notes saved', String(notes)],
  ];
  if (streak > 0) rows.push(['Day streak', `🔥 ${streak}`]);

  return (
    <Screen contentStyle={s.wrap}>
      <Text style={s.kicker}>
        {isRecall ? 'おもいだす · omoidasu' : `${d.jp} · ${d.romaji}`}
      </Text>
      <Text style={[s.title, { color: titleColor }]}>{isBest ? 'NEW BEST!' : 'Run complete!'}</Text>

      <ViewShot ref={shotRef} options={SHOT_OPTIONS} style={s.shot}>
        <Animated.View entering={FadeInDown.delay(80).duration(280)} style={s.heroCard}>
          {/* the hanko — lands after the card, like a real press. Two nodes,
              one transform driver each (the Task-20 lesson): the OUTER node
              carries the ZoomIn entrance, the INNER node the static 8deg
              tilt — sharing one node makes the layout animation clobber
              the rotation. */}
          <Animated.View entering={ZoomIn.duration(220).delay(420)} style={s.stampOuter}>
            <View style={s.stamp}>
              <Text style={s.stampLetter}>{rank.letter}</Text>
            </View>
          </Animated.View>

          {/* eyes frozen open — this card is meant to be captured */}
          <TofuMascot size={64} mood={rank.letter === 'C' ? 'idle' : 'happy'} blink={false} />

          <Text style={s.score}>{score.toLocaleString()}</Text>
          <Text style={s.scoreLabel}>points</Text>
          {bonus > 0 && (
            <Text style={s.bonus}>
              +{bonus.toLocaleString()} heart bonus ({hearts} ❤️ × 10%)
            </Text>
          )}
          <Text style={[s.rankLine, rank.gold && s.rankGold]}>
            {rank.jp} · {rank.en}
          </Text>

          <View style={s.divider} />
          {rows.map(([label, value]) => (
            <View key={label} style={s.row}>
              <Text style={s.rowLabel}>{label}</Text>
              <Text style={s.rowValue}>{value}</Text>
            </View>
          ))}
          <View style={s.divider} />

          <Text style={s.wordmark}>KOTOBA BLOCKS</Text>
        </Animated.View>
      </ViewShot>

      <View style={s.actions}>
        <ChunkyButton
          label="PLAY AGAIN"
          sub={`same mode · ${isRecall ? 'omoidasu' : d.romaji}`}
          onPress={() =>
            isRecall
              ? router.replace('/recall')
              : router.replace({ pathname: '/game', params: { difficulty: key } })
          }
        />
        <View style={s.buttonRow}>
          <ChunkyButton
            small
            variant="secondary"
            label="Change mode"
            style={{ flex: 1 }}
            // replace keeps the stack flat — no second difficulty stacking
            // on top of the first (browser-history back behavior)
            onPress={() => router.replace('/difficulty')}
          />
          {/* Goes to the notes LIST — the place to verify your wrong taps
              landed (they saved the moment you tapped, receipt and all).
              The list screen carries the flashcards CTA, so review is one
              deliberate tap away, never a surprise session. */}
          <ChunkyButton
            small
            variant={notes > 0 ? 'sun' : 'ghost'}
            label="📓 Notes"
            sub={notes > 0 ? `${notes} new` : undefined}
            style={{ flex: 1 }}
            onPress={() => router.replace('/notes')}
          />
        </View>
        {/* The trophy's send-off: the share card next to the exit, sun
            variant — the celebratory row. It sits last: PLAY AGAIN keeps
            the top slot and the primary color (retention first, broadcast
            second). */}
        <View style={s.buttonRow}>
          <ChunkyButton
            small
            variant="sun"
            label="📤 Share"
            style={{ flex: 1 }}
            onPress={onShare}
          />
          {/* dismissAll pops to the one true home — replace('/') would stack a
              second home on top of this screen, and back would "work" forever */}
          <ChunkyButton
            small
            variant="ghost"
            label="Home"
            style={{ flex: 1 }}
            onPress={() => router.dismissAll()}
          />
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    letterSpacing: 1,
    marginTop: spacing.md,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
  },
  // The capture region: wraps the card exactly. No padding of its own —
  // the PNG is the card face edge to edge; stretch = the wrap's full
  // content width. The card keeps its own entrance (it's the CHILD —
  // different node, no transform-driver fight).
  shot: { alignSelf: 'stretch' },
  // The trophy: framed, shadowed, self-contained — a capture of this
  // card IS the share image. borderWidth ink matches the game's blocks.
  heroCard: {
    alignSelf: 'stretch',
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.ink,
    padding: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    alignItems: 'center',
    gap: 6,
    elevation: 6,
    shadowColor: colors.ink,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 2, height: 4 },
  },
  // The stamp's outer node: anchors the seal to the card's top-right and
  // carries the entrance; the tilt lives on the inner node.
  stampOuter: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
  },
  stamp: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '8deg' }],
    elevation: 4,
    shadowColor: colors.dangerDeep,
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 1, height: 2 },
  },
  stampLetter: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: '#FFFFFF',
  },
  score: {
    fontFamily: fonts.display,
    fontSize: fontSizes.display,
    color: colors.ink,
  },
  scoreLabel: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    color: colors.inkSoft,
    marginTop: -6,
  },
  bonus: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.small,
    color: colors.successDeep,
  },
  rankLine: {
    // system CJK font for the JP word
    fontSize: fontSizes.body,
    color: colors.inkSoft,
  },
  rankGold: { color: colors.sunDeep },
  divider: {
    alignSelf: 'stretch',
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.bgAlt,
    marginVertical: spacing.xs,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' },
  rowLabel: { fontFamily: fonts.bodyReg, fontSize: fontSizes.body, color: colors.inkSoft },
  rowValue: { fontFamily: fonts.bold, fontSize: fontSizes.body, color: colors.ink },
  wordmark: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.tiny,
    letterSpacing: 3,
    color: colors.inkSoft,
  },
  actions: { alignSelf: 'stretch', gap: spacing.sm },
  buttonRow: { flexDirection: 'row', gap: spacing.md },
});
