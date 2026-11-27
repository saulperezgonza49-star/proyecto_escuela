import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { FanSpeed } from '@/ble/protocol';
import { useTheme } from '@/theme';

// Milisegundos por vuelta según la velocidad (0 = detenido).
const PERIOD: Record<FanSpeed, number> = { 0: 0, 1: 1400, 2: 800, 3: 420 };

interface Props {
  speed: FanSpeed;
  turbo: boolean;
  ledColor: string | null;
  size?: number;
}

/** Ventilador dibujado: las aspas giran según la velocidad y el aro brilla con el color LED. */
export function FanVisual({ speed, turbo, ledColor, size = 220 }: Props) {
  const theme = useTheme();
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const period = turbo ? 260 : PERIOD[speed];
    if (!period) {
      spin.stopAnimation();
      return;
    }
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: period, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [speed, turbo, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const ring = ledColor ?? theme.border;
  const bladeW = size * 0.2;
  const bladeH = size * 0.42;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <View
        style={[
          styles.ring,
          {
            borderColor: ring,
            borderRadius: size / 2,
            shadowColor: ledColor ?? 'transparent',
            backgroundColor: theme.card,
          },
        ]}
      />
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate }] }]}>
        {[0, 120, 240].map((deg) => (
          <View key={deg} style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate: `${deg}deg` }] }]}>
            <View
              style={{
                width: bladeW,
                height: bladeH,
                borderRadius: bladeW,
                backgroundColor: theme.primary,
                opacity: 0.9,
                transform: [{ translateY: -bladeH / 2 }],
              }}
            />
          </View>
        ))}
      </Animated.View>
      <View
        style={[
          styles.hub,
          { width: size * 0.18, height: size * 0.18, borderRadius: size, backgroundColor: ledColor ?? theme.muted },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 6,
    shadowOpacity: 0.7,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  hub: { position: 'absolute', borderWidth: 3, borderColor: '#FFFFFF' },
});
