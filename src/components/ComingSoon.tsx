// src/components/ComingSoon.tsx — friendly placeholder for screens
// arriving in later phases. Keeps every route navigable from day one.

import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from './Screen';
import { ChunkyButton } from './ChunkyButton';
import { colors, fonts, fontSizes, spacing } from '@/theme';

interface Props {
  emoji: string;
  title: string;
  note: string;
  children?: ReactNode;
}

export function ComingSoon({ emoji, title, note, children }: Props) {
  return (
    <Screen
      scroll={false}
      contentStyle={{
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xl,
        gap: spacing.lg,
      }}
    >
      <Text style={{ fontSize: 64 }}>{emoji}</Text>
      <Text style={{ fontFamily: fonts.display, fontSize: fontSizes.h1, color: colors.ink }}>
        {title}
      </Text>
      <Text
        style={{
          fontFamily: fonts.bodyReg,
          fontSize: fontSizes.body,
          color: colors.inkSoft,
          textAlign: 'center',
        }}
      >
        {note}
      </Text>
      {children}
      {/* dismissAll: pop to the root home — replace('/') would stack a second
          home on the current stack and back would keep "working" */}
      <ChunkyButton label="Back home" variant="secondary" onPress={() => router.dismissAll()} />
    </Screen>
  );
}
