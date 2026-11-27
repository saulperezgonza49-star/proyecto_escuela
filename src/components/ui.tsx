import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, { color: t.muted }]}>{children}</Text>
      {right}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress(): void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export function Button({ label, onPress, variant = 'primary', loading, disabled, style }: ButtonProps) {
  const t = useTheme();
  const bg = { primary: t.primary, secondary: t.chip, ghost: 'transparent', danger: t.danger }[variant];
  const fg = { primary: t.card, secondary: t.text, ghost: t.primary, danger: '#FFFFFF' }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        variant === 'ghost' && { borderWidth: 1, borderColor: t.border },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

interface SegmentedProps<T extends string | number> {
  options: { value: T; label: string }[];
  value: T | null;
  onChange(v: T): void;
  disabled?: boolean;
}

export function Segmented<T extends string | number>({ options, value, onChange, disabled }: SegmentedProps<T>) {
  const t = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: t.chip, opacity: disabled ? 0.5 : 1 }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, active && { backgroundColor: t.primary }]}
          >
            <Text style={[styles.segmentText, { color: active ? t.card : t.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress, disabled }: { label: string; active: boolean; onPress(): void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: active ? t.accent : t.chip, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? t.accentText : t.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Stepper({ label, value, onChange, min, max, unit }: { label: string; value: number; onChange(v: number): void; min: number; max: number; unit: string }) {
  const t = useTheme();
  const btn = (delta: number) => {
    const next = value + delta;
    const can = next >= min && next <= max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${delta > 0 ? 'Subir' : 'Bajar'} ${label}`}
        disabled={!can}
        onPress={() => onChange(next)}
        style={[styles.stepBtn, { backgroundColor: t.chip, opacity: can ? 1 : 0.4 }]}
      >
        <Text style={[styles.stepBtnText, { color: t.text }]}>{delta > 0 ? '+' : '−'}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      <Text style={[styles.stepLabel, { color: t.muted }]}>{label}</Text>
      <View style={styles.stepRow}>
        {btn(-1)}
        <Text style={[styles.stepValue, { color: t.text }]}>
          {value}
          {unit}
        </Text>
        {btn(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  button: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 15, fontWeight: '700' },
  chip: { minHeight: 42, paddingHorizontal: 16, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '700' },
  stepper: { flex: 1, gap: 6 },
  stepLabel: { fontSize: 13, fontWeight: '600' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 22, fontWeight: '700' },
  stepValue: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
