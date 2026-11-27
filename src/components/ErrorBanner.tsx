import { Pressable, StyleSheet, Text } from 'react-native';

import { useFan } from '@/state/FanContext';
import { useTheme } from '@/theme';

export function ErrorBanner() {
  const { error, clearError } = useFan();
  const t = useTheme();
  if (!error) return null;
  return (
    <Pressable
      accessibilityRole="alert"
      accessibilityHint="Toca para cerrar"
      onPress={clearError}
      style={[styles.banner, { backgroundColor: t.danger }]}
    >
      <Text style={styles.text}>{error}</Text>
      <Text style={styles.close}>✕</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 14 },
  text: { flex: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  close: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
