// src/components/ChunkyButton.tsx — the Duolingo-style chunky 3D button.
// Press = the face sinks into its darker bottom edge + a light haptic.
// This is the app's single most important component: every tap target
// in the game uses it, so it must feel GREAT.

import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, fonts, fontSizes, radius } from '@/theme';
import { haptic } from '@/utils/haptics';

export type ButtonVariant = 'primary' | 'secondary' | 'sun' | 'danger' | 'ghost';

const FACES: Record<ButtonVariant, { face: string; deep: string; text: string }> = {
  primary: { face: colors.primary, deep: colors.primaryDeep, text: '#FFFFFF' },
  secondary: { face: colors.secondary, deep: colors.secondaryDeep, text: '#FFFFFF' },
  sun: { face: colors.sun, deep: colors.sunDeep, text: colors.ink },
  danger: { face: colors.danger, deep: colors.dangerDeep, text: '#FFFFFF' },
  ghost: { face: 'transparent', deep: 'transparent', text: colors.primary },
};

interface Props {
  label: string;
  sub?: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  small?: boolean;
  style?: ViewStyle;
}

export function ChunkyButton({
  label,
  sub,
  onPress,
  variant = 'primary',
  disabled = false,
  small = false,
  style,
}: Props) {
  const v = FACES[variant];
  const ghost = variant === 'ghost';

  const handlePress = () => {
    if (disabled) return;
    haptic('light');
    onPress?.();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.outer,
        !ghost && { backgroundColor: disabled ? colors.disabled : v.deep },
        ghost && s.ghostOuter,
        pressed && !disabled && s.pressed,
        style,
      ]}
    >
      <View
        style={[
          s.face,
          small ? s.faceSmall : s.faceBig,
          !ghost && { backgroundColor: disabled ? '#EFEBE4' : v.face },
          ghost && { borderWidth: 2, borderColor: disabled ? colors.disabled : v.text },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            small ? s.labelSmall : s.labelBig,
            { color: disabled ? colors.disabledText : v.text },
          ]}
        >
          {label}
        </Text>
        {sub ? (
          <Text
            numberOfLines={1}
            style={[s.sub, { color: disabled ? colors.disabledText : v.text }]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  outer: {
    borderRadius: radius.pill,
    paddingVertical: 5, // the colored "edge" the face sinks into
  },
  ghostOuter: {
    paddingVertical: 0,
  },
  pressed: {
    transform: [{ translateY: 5 }],
  },
  face: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    // Fill the outer when a row stretches it taller than this button's
    // content (e.g. a two-line sibling button): no-op at natural height,
    // but guarantees the colored face — not a bare deep-edge band — fills
    // whatever height the row assigns. Both buttons in a row stay twins.
    flexGrow: 1,
  },
  faceBig: { paddingVertical: 14, paddingHorizontal: 20 },
  faceSmall: { paddingVertical: 10, paddingHorizontal: 14 },
  labelBig: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.h2,
  },
  labelSmall: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
  },
  sub: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    marginTop: 2,
    opacity: 0.92,
  },
});
