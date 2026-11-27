import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FoundDevice, RadioState } from '@/ble/transport';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FanVisual } from '@/components/FanVisual';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useFan } from '@/state/FanContext';
import { useTheme } from '@/theme';

const RADIO_TEXT: Record<RadioState, string> = {
  on: 'Bluetooth encendido',
  off: 'Bluetooth apagado: actívalo para buscar tu ventilador',
  unauthorized: 'La app no tiene permiso de Bluetooth',
  unsupported: 'Este dispositivo no tiene Bluetooth disponible',
  unknown: 'Revisando Bluetooth…',
};

function signalLabel(rssi: number | null) {
  if (rssi === null) return '';
  if (rssi > -60) return 'Señal fuerte';
  if (rssi > -75) return 'Señal media';
  return 'Señal débil';
}

export default function ConnectScreen() {
  const t = useTheme();
  const fan = useFan();
  const connecting = fan.status === 'connecting';

  const onConnect = async (d: FoundDevice) => {
    if (await fan.connect(d)) router.push('/control');
  };
  const onDemo = async () => {
    if (await fan.connectDemo()) router.push('/control');
  };

  const fans = fan.devices.filter((d) => d.isVentiMarg);
  const others = fan.devices.filter((d) => !d.isVentiMarg);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <FanVisual speed={fan.scanning ? 1 : 0} turbo={false} ledColor={t.accent} size={140} />
          <Text style={[styles.brand, { color: t.text }]}>Venti marg</Text>
          <Text style={[styles.tagline, { color: t.muted }]}>Ventilador inteligente con sensor térmico y luz LED</Text>
        </View>

        <ErrorBanner />

        <Card>
          <SectionTitle>Conectar ventilador</SectionTitle>
          {fan.bleAvailable ? (
            <>
              <View style={styles.radioRow}>
                <View style={[styles.dot, { backgroundColor: fan.radio === 'on' ? '#2ECC71' : t.danger }]} />
                <Text style={[styles.radioText, { color: t.text }]}>{RADIO_TEXT[fan.radio]}</Text>
              </View>
              <Button
                label={fan.scanning ? 'Detener búsqueda' : 'Buscar ventilador'}
                variant={fan.scanning ? 'secondary' : 'primary'}
                onPress={fan.scanning ? fan.stopScan : fan.startScan}
                disabled={fan.radio !== 'on' || connecting}
              />
            </>
          ) : (
            <Text style={[styles.radioText, { color: t.muted }]}>
              En esta plataforma no hay Bluetooth. Usa el modo demo para ver cómo funciona la app.
            </Text>
          )}

          {fan.scanning && fan.devices.length === 0 && (
            <View style={styles.radioRow}>
              <ActivityIndicator color={t.accent} />
              <Text style={{ color: t.muted }}>Buscando dispositivos cercanos…</Text>
            </View>
          )}

          {fans.map((d) => (
            <DeviceRow key={d.id} device={d} onPress={() => onConnect(d)} disabled={connecting} highlight />
          ))}
          {others.length > 0 && (
            <>
              <Text style={[styles.otherTitle, { color: t.muted }]}>Otros dispositivos</Text>
              {others.map((d) => (
                <DeviceRow key={d.id} device={d} onPress={() => onConnect(d)} disabled={connecting} />
              ))}
            </>
          )}
          {!fan.scanning && fan.bleAvailable && fan.devices.length > 0 && fans.length === 0 && (
            <Text style={{ color: t.muted }}>
              No se encontró ningún Venti marg. Revisa que el ventilador esté conectado a la corriente y cerca del
              celular.
            </Text>
          )}
        </Card>

        <Card>
          <SectionTitle>¿Aún no tienes el ventilador?</SectionTitle>
          <Text style={{ color: t.muted }}>
            El modo demo simula un Venti marg: la temperatura cambia sola para que veas cómo trabaja el modo automático.
          </Text>
          <Button label="Probar modo demo" variant="ghost" onPress={onDemo} loading={connecting} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function DeviceRow({ device, onPress, disabled, highlight }: { device: FoundDevice; onPress(): void; disabled?: boolean; highlight?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Conectar con ${device.name}`}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.device,
        { borderColor: highlight ? t.accent : t.border, backgroundColor: pressed ? t.chip : 'transparent' },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.deviceName, { color: t.text }]}>{device.name}</Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>{signalLabel(device.rssi)}</Text>
      </View>
      <Text style={[styles.connect, { color: t.primary }]}>Conectar</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  brand: { fontSize: 32, fontWeight: '800', marginTop: 10 },
  tagline: { fontSize: 15, textAlign: 'center' },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  radioText: { fontSize: 15, flex: 1 },
  otherTitle: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  device: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 10 },
  deviceName: { fontSize: 16, fontWeight: '700' },
  connect: { fontWeight: '700' },
});
