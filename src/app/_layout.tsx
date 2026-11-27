import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { FanProvider } from '@/state/FanContext';
import { useTheme } from '@/theme';

export default function RootLayout() {
  const t = useTheme();
  return (
    <FanProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
    </FanProvider>
  );
}
