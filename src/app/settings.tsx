// src/app/settings.tsx — working settings: sound, haptics, romaji, reset.

import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Screen } from '@/components/Screen';
import { ChunkyButton } from '@/components/ChunkyButton';
import { useSettingsStore } from '@/store/settingsStore';
import { useMetaStore } from '@/store/metaStore';
import { useDiscoveryStore } from '@/store/discoveryStore';
import { colors, fonts, fontSizes, radius, spacing } from '@/theme';

// Read from the app config so the footer can never drift from the real
// version again (it said v0.1.0 while app.json already moved on once).
const APP_VERSION = Constants.expoConfig?.version ?? '0.2.0';

export default function Settings() {
  const sound = useSettingsStore((s) => s.sound);
  const hapticsOn = useSettingsStore((s) => s.haptics);
  const romaji = useSettingsStore((s) => s.romajiSubtext);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const toggleHaptics = useSettingsStore((s) => s.toggleHaptics);
  const toggleRomaji = useSettingsStore((s) => s.toggleRomaji);
  const reset = useMetaStore((s) => s.reset);
  const resetDiscovery = useDiscoveryStore((s) => s.reset);

  const confirmReset = () => {
    Alert.alert(
      'Reset progress?',
      'Best scores, streak, stats and your discovered-sentence collection will be wiped. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            reset();
            resetDiscovery();
          },
        },
      ],
    );
  };

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <Text style={s.title}>Settings</Text>

      <View style={s.card}>
        <Row label="Sound effects" value={sound} onChange={toggleSound} />
        <Row label="Haptics" value={hapticsOn} onChange={toggleHaptics} />
        <Row label="Romaji under blocks" value={romaji} onChange={toggleRomaji} />
      </View>

      <ChunkyButton
        small
        variant="ghost"
        label="❓ How to play — the tutorial"
        onPress={() => router.push('/tutorial')}
      />

      <Text style={s.danger} onPress={confirmReset}>
        Reset progress
      </Text>

      <View style={{ flex: 1 }} />
      <Text style={s.footer}>
        Kotoba Blocks v{APP_VERSION}{'\n'}Sentence data: Tatoeba Project (CC BY 2.0 FR){'\n'}Full credits will arrive before launch.
      </Text>
    </Screen>
  );
}

function Row({ label, value, onChange }: { label: string; value: boolean; onChange: () => void }) {
  return (
    <View style={s.row}>
      <Text style={s.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.secondary, false: '#D9D4CC' }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const s = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.h1,
    color: colors.ink,
    marginTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  label: { fontFamily: fonts.body, fontSize: fontSizes.body, color: colors.ink },
  danger: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.body,
    color: colors.danger,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
  footer: {
    fontFamily: fonts.bodyReg,
    fontSize: fontSizes.tiny,
    color: colors.inkSoft,
    textAlign: 'center',
    paddingBottom: spacing.md,
  },
});
