import { Redirect, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorBanner } from '@/components/ErrorBanner';
import { FanVisual } from '@/components/FanVisual';
import { Button, Card, Chip, SectionTitle, Segmented, Stepper } from '@/components/ui';
import { useFan } from '@/state/FanContext';
import { LED_PRESETS, useTheme } from '@/theme';

const SPEED_TEXT = ['Detenido', 'Baja', 'Media', 'Alta'];

export default function ControlScreen() {
  const t = useTheme();
  const { fan, send, status, deviceName, isDemo, disconnect } = useFan();

  if (status === 'idle') return <Redirect href="/" />;

  const lost = status === 'lost';
  const off = !fan.power;
  const temp = fan.temperature;
  const [minT, maxT] = fan.autoRange;
  const tempColor = temp === null ? t.muted : temp >= maxT ? t.hot : temp < minT ? t.cool : t.text;

  const leave = async () => {
    await disconnect();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const speedLabel = fan.turbo ? 'Turbo' : SPEED_TEXT[fan.speed];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.device, { color: t.text }]} numberOfLines={1}>
              {deviceName}
            </Text>
            <Text style={{ color: lost ? t.danger : t.muted }}>
              {lost ? 'Conexión perdida' : isDemo ? 'Modo demo (simulado)' : 'Conectado por Bluetooth'}
            </Text>
          </View>
          <Button label="Desconectar" variant="ghost" onPress={leave} style={{ minHeight: 40 }} />
        </View>

        <ErrorBanner />

        {lost && (
          <Card style={{ borderColor: t.danger }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>
              Se perdió la conexión con el ventilador. Acércate y vuelve a buscarlo.
            </Text>
            <Button label="Volver a buscar" onPress={leave} />
          </Card>
        )}

        <Card style={styles.hero}>
          <FanVisual
            speed={off ? 0 : fan.speed}
            turbo={!off && fan.turbo}
            ledColor={
              // Con tira LED propia la luz se apaga junto con el ventilador; la luz original
              // de un ventilador adaptado (sin color) es independiente del motor.
              !fan.features.light || !fan.led
                ? null
                : fan.features.color
                  ? off
                    ? null
                    : fan.color
                  : '#FFE7B0'
            }
          />
          <View style={styles.readings}>
            <View style={styles.reading}>
              <Text style={[styles.big, { color: tempColor }]}>{temp === null ? '--' : temp.toFixed(1)}°C</Text>
              <Text style={{ color: t.muted }}>Temperatura</Text>
            </View>
            {fan.humidity !== null && (
              <View style={styles.reading}>
                <Text style={[styles.big, { color: t.text }]}>{Math.round(fan.humidity)}%</Text>
                <Text style={{ color: t.muted }}>Humedad</Text>
              </View>
            )}
            <View style={styles.reading}>
              <Text style={[styles.big, { color: t.text }]}>{off ? 'Off' : speedLabel}</Text>
              <Text style={{ color: t.muted }}>Velocidad</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: fan.power }}
            accessibilityLabel="Encender o apagar el ventilador"
            disabled={lost}
            onPress={() => send({ type: 'power', on: !fan.power })}
            style={[styles.power, { backgroundColor: fan.power ? t.accent : t.chip, opacity: lost ? 0.5 : 1 }]}
          >
            <Text style={[styles.powerIcon, { color: fan.power ? t.accentText : t.text }]}>⏻</Text>
            <Text style={[styles.powerText, { color: fan.power ? t.accentText : t.text }]}>
              {fan.power ? 'Encendido' : 'Apagado'}
            </Text>
          </Pressable>
        </Card>

        <Card>
          <SectionTitle>Modo</SectionTitle>
          <Segmented
            disabled={lost || off}
            value={fan.mode}
            onChange={(mode) => send({ type: 'mode', mode })}
            options={[
              { value: 'auto', label: 'Automático' },
              { value: 'manual', label: 'Manual' },
            ]}
          />
          {fan.mode === 'auto' ? (
            <>
              <Text style={{ color: t.muted }}>
                El sensor decide: por debajo de {minT}°C el motor descansa y a partir de {maxT}°C va a velocidad alta.
              </Text>
              <View style={styles.row}>
                <Stepper
                  label="Empieza a girar"
                  value={minT}
                  min={18}
                  max={maxT - 2}
                  unit="°C"
                  onChange={(v) => send({ type: 'autoRange', min: v, max: maxT })}
                />
                <Stepper
                  label="Velocidad alta"
                  value={maxT}
                  min={minT + 2}
                  max={40}
                  unit="°C"
                  onChange={(v) => send({ type: 'autoRange', min: minT, max: v })}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={{ color: t.muted }}>Elige la velocidad.</Text>
              <Segmented
                disabled={lost || off || fan.turbo}
                value={fan.speed === 0 ? null : fan.speed}
                onChange={(speed) => send({ type: 'speed', speed: speed as 1 | 2 | 3 })}
                options={[
                  { value: 1, label: '1 · Baja' },
                  { value: 2, label: '2 · Media' },
                  { value: 3, label: '3 · Alta' },
                ]}
              />
            </>
          )}
          <View style={styles.chips}>
            <Chip
              label="🌙 Noche"
              active={fan.night}
              disabled={lost || off}
              onPress={() => send({ type: 'night', on: !fan.night })}
            />
            <Chip
              label="⚡ Turbo"
              active={fan.turbo}
              disabled={lost || off}
              onPress={() => send({ type: 'turbo', on: !fan.turbo })}
            />
          </View>
          {(fan.night || fan.turbo) && (
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {fan.night ? 'Noche: velocidad baja y luz tenue para dormir.' : 'Turbo: motor al máximo.'}
            </Text>
          )}
        </Card>

        {fan.features.light && (
          <Card>
            <SectionTitle
              right={
                <Switch
                  accessibilityLabel="Encender o apagar la luz LED"
                  value={fan.led}
                  disabled={lost}
                  onValueChange={(on) => send({ type: 'led', on })}
                  trackColor={{ true: t.accent, false: t.border }}
                />
              }
            >
              {fan.features.color ? 'Luz LED' : 'Luz'}
            </SectionTitle>
            {fan.features.color && (
              <View style={[styles.swatches, { opacity: fan.led ? 1 : 0.4 }]}>
                {LED_PRESETS.map((c) => {
                  const selected = c.toUpperCase() === fan.color.toUpperCase();
                  return (
                    <Pressable
                      key={c}
                      accessibilityRole="button"
                      accessibilityLabel={`Color ${c}`}
                      accessibilityState={{ selected }}
                      disabled={lost || !fan.led}
                      onPress={() => send({ type: 'color', color: c })}
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: c,
                          borderColor: selected ? t.text : t.border,
                          borderWidth: selected ? 3 : 1,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            )}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  device: { fontSize: 22, fontWeight: '800' },
  hero: { alignItems: 'center', gap: 18, paddingVertical: 24 },
  readings: { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' },
  reading: { alignItems: 'center', gap: 2 },
  big: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  power: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 30,
    paddingHorizontal: 28,
    minHeight: 56,
  },
  powerIcon: { fontSize: 22, fontWeight: '800' },
  powerText: { fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 16 },
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: 44, height: 44, borderRadius: 22 },
});
