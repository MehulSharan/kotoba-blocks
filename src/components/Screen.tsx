// src/components/Screen.tsx — consistent screen chrome: cream bg + safe areas.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';

interface Props {
  children: ReactNode;
  scroll?: boolean; // default true
  edges?: Edge[];
  style?: ViewStyle;
  contentStyle?: ViewStyle;
}

export function Screen({ children, scroll = true, edges, style, contentStyle }: Props) {
  return (
    <SafeAreaView style={[s.safe, style]} edges={edges ?? ['top', 'bottom']}>
      {scroll ? (
        <ScrollView
          style={s.flex}
          contentContainerStyle={[s.scrollContent, contentStyle]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[s.flex, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: spacing.xl },
});
