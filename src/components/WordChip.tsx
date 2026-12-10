// src/components/WordChip.tsx — the sentence block chip: the atom of the
// whole game. Three variants: study card (with meaning), tray cell (the
// word bank), slot cell (the sentence skeleton).
//
// LAYOUT (the fixed stage): tray and slot cells are dealt ONCE per round
// and then never move — not when tapped, not when siblings are used, not
// at the study→build flip. A used tray word hollows into a dashed outline
// with its text hidden IN PLACE (the empty block takes the space). The
// skeleton is a row of UNIFORM tiles — one shared width per sentence
// (see slotWidth), so an outline can't hint which word goes where:
// zero information leaked. Filling a tile materializes the word inside
// the SAME box, centered. Spending a tray word or filling a slot changes
// STYLING, never geometry — the wrap is computed at the deal and never
// re-flows.
//
// Motion budget (all transform/opacity — zero layout): the deal staggers
// in (FadeInDown), a landing word pops inside its outline, wrong taps
// shake in place, payout credits pop harder. Nothing glides. Nothing
// shoots. Dashed outline = empty; that's the whole grammar.

import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';
import type { Block } from '@/game/types';

export type ChipVariant = 'study' | 'tray' | 'slot';

interface Props {
  block: Block;
  variant: ChipVariant;
  /** slot: uniform tile width — every outline in the sentence is this
   *  wide (sized to the longest word), so tile shape tells you nothing
   *  about which word goes where. Filled tiles keep the same width. */
  slotWidth?: number;
  /** tray: this word was used — hollow the cell, keep its footprint */
  spent?: boolean;
  /** slot: the word has landed — materialize it inside its outline */
  filled?: boolean;
  /** romaji subtext under the JP surface (study + tray) */
  showRomaji?: boolean;
  /** meaning subtext (study phase only) */
  showMeaning?: boolean;
  onPress?: () => void;
  /** Bump to shake the chip (wrong tap). 0 = never. */
  shakeKey?: number;
  /** Red treatment while this chip is the "wrong" one. */
  wrong?: boolean;
  /** Tutorial guide: this chip is the NEXT word — a warm sun pulse.
   *  Styling + transform only (the chip never changes size), and it
   *  composes with the pop/shake transforms below via multiplication. */
  hint?: boolean;
  /** Bump to pop the chip (payout credit). 0 = never. */
  popKey?: number;
  /** Pop amplitude — the payout escalates it as the stack grows. */
  popAmp?: number;
  /** Stagger the deal (study cards + tray cells). */
  index?: number;
  style?: ViewStyle;
}

export function WordChip({
  block,
  variant,
  slotWidth,
  spent = false,
  filled = false,
  showRomaji = false,
  showMeaning = false,
  onPress,
  shakeKey = 0,
  wrong = false,
  hint = false,
  popKey = 0,
  popAmp = 1.18,
  index = 0,
  style,
}: Props) {
  const tx = useSharedValue(0);
  const pop = useSharedValue(1);
  const guide = useSharedValue(1);

  // the guide pulse — a soft breathing loop while the tutorial points
  // here. Cancelled on unmount and when the hint lifts.
  useEffect(() => {
    if (!hint) {
      guide.value = 1;
      return;
    }
    guide.value = withRepeat(
      withSequence(withTiming(1.08, { duration: 320 }), withTiming(1, { duration: 320 })),
      -1,
      false,
    );
    return () => cancelAnimation(guide);
  }, [hint, guide]);

  useEffect(() => {
    if (shakeKey === 0) return;
    tx.value = withSequence(
      withTiming(-7, { duration: 45 }),
      withTiming(7, { duration: 70 }),
      withTiming(-4, { duration: 55 }),
      withTiming(4, { duration: 55 }),
      withTiming(0, { duration: 45 }),
    );
  }, [shakeKey, tx]);

  useEffect(() => {
    if (popKey === 0) return;
    pop.value = withSequence(
      withTiming(popAmp, { duration: 90 }),
      withTiming(1, { duration: 170 }),
    );
  }, [popKey, popAmp, pop]);

  // A slot filling is the only "entrance" a permanent cell ever needs:
  // the word materializes inside its outline with a soft pop.
  useEffect(() => {
    if (!filled) return;
    pop.value = withSequence(
      withTiming(1.12, { duration: 90 }),
      withTiming(1, { duration: 170 }),
    );
  }, [filled, pop]);

  const aStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { scale: pop.value * guide.value }],
  }));

  // ---- study: the memorize card ---------------------------------------
  if (variant === 'study') {
    return (
      <Animated.View
        entering={FadeInDown.delay(index * 45).duration(220)}
        exiting={FadeOut.duration(150)}
      >
        <Animated.View style={[aStyle, style]}>
          <View style={[s.chip, s.study]}>
            {/* JP surface — no fontFamily on purpose: Latin fonts (Nunito/
                Baloo) lack kana/kanji glyphs; the system CJK font renders
                them cleanly. */}
            <Text style={s.surface}>{block.s}</Text>
            {showRomaji && block.ro ? <Text style={s.romaji}>{block.ro}</Text> : null}
            {showMeaning && block.m ? (
              <Text style={s.meaning} numberOfLines={2}>
                {block.m}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      </Animated.View>
    );
  }

  // ---- slot: the sentence skeleton ------------------------------------
  // One persistent tile per sentence position, every tile the SAME width
  // (sized to the sentence's longest word — which the tray already shows
  // you, so the uniform size reveals nothing new). Empty = dashed outline
  // carrying the target word INVISIBLY (it sets the row height and keeps
  // the screen-reader secret); filled = the word materializes centered
  // inside the identical tile. Explicit shared width = filling flips
  // styling only. numberOfLines + font-fit are the never-clip guard: a
  // squeezed word would be a worse bug than a generous tile.
  if (variant === 'slot') {
    return (
      <Animated.View style={[aStyle, style]}>
        <View
          style={[s.chip, s.word, s.slotPad, !filled && s.hollow, slotWidth != null && { width: slotWidth }]}
          accessibilityElementsHidden={!filled}
          importantForAccessibility={filled ? undefined : 'no-hide-descendants'}
        >
          <Text
            style={[s.surface, s.slotText, !filled && s.invisible]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {block.s}
          </Text>
        </View>
      </Animated.View>
    );
  }

  // ---- tray: the word bank ---------------------------------------------
  // Dealt once, frozen after. A spent word hollows in place — the text
  // hides (footprint intact), the tap dies, the reader is silenced. The
  // survivors never close ranks, so your muscle memory of where a word
  // lives survives the whole round.
  const press = spent ? undefined : onPress;
  return (
    <Animated.View entering={FadeInDown.delay(index * 45).duration(200)}>
      <Animated.View style={[aStyle, style]}>
        <Pressable
          onPress={press}
          disabled={!press}
          accessibilityRole={press ? 'button' : 'text'}
          accessibilityLabel={press ? block.ro : undefined}
          accessibilityElementsHidden={spent}
          importantForAccessibility={spent ? 'no-hide-descendants' : undefined}
          style={({ pressed }) => [
            s.chip,
            s.word,
            spent && s.hollow,
            wrong && !spent && s.wrong,
            hint && !spent && s.hint,
            pressed && press && s.pressed,
          ]}
        >
          <Text style={[s.surface, spent && s.invisible]}>{block.s}</Text>
          {showRomaji && block.ro ? (
            <Text style={[s.romaji, spent && s.invisible]}>{block.ro}</Text>
          ) : null}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  chip: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    margin: 2, // tiny gutter so wrapped rows breathe without gap math
  },
  word: {
    backgroundColor: colors.jpBlockBg,
    borderWidth: 2,
    borderColor: colors.secondaryDeep,
    minWidth: 52,
  },
  study: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.bgAlt,
    maxWidth: 240,
  },
  // dashed = empty, in both rows: a hollowed tray cell, an unfilled slot.
  hollow: {
    backgroundColor: 'transparent',
    borderColor: colors.disabled,
    borderStyle: 'dashed',
  },
  // pure geometry: reserves the exact footprint, paints nothing, stays
  // silent to screen readers (see the accessibility props above).
  invisible: { opacity: 0 },
  // the slot text spans its tile so the glyphs center (and font-fit has a
  // width to shrink against); the tile carries the width, not the text.
  slotText: { alignSelf: 'stretch', textAlign: 'center' },
  // tiles run slightly tighter than tray chips: a touch slimmer per tile
  // means more sentences fit one row (and wraps land on balanced 2+2
  // splits instead of orphaning a tile). The width slack makes the visual
  // margin end up nearly identical to a tray chip anyway.
  slotPad: { paddingHorizontal: spacing.sm },
  wrong: {
    backgroundColor: '#FFE1E9',
    borderColor: colors.danger,
  },
  // the tutorial guide: a warm sun chip — impossible to miss, impossible
  // to confuse with the red wrong treatment. Same border width (a thicker
  // border would grow the chip and shift its neighbors — the game's
  // never-move rule), so the glow is color + the breathing scale only.
  hint: {
    backgroundColor: '#FFF3D6',
    borderColor: colors.sunDeep,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  surface: {
    // system CJK font (see comment above)
    fontSize: fontSizes.body + 3,
    color: colors.ink,
    lineHeight: 26,
  },
  romaji: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
    marginTop: 1,
  },
  meaning: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
    textAlign: 'center',
    marginTop: 2,
  },
});
