import Constants, { ExecutionEnvironment } from 'expo-constants';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';

import { FAN_COMMAND_UUID, FAN_NAME_PREFIX, FAN_SERVICE_UUID, FAN_STATE_UUID } from './protocol';
import { errorMessage, FanTransport, FoundDevice, RadioState, Unsubscribe } from './transport';

// Los valores BLE viajan en base64; el protocolo solo usa ASCII, así que btoa/atob bastan.
const toBase64 = (s: string) => globalThis.btoa(s);
const fromBase64 = (b: string) => globalThis.atob(b);

function mapState(s: State): RadioState {
  switch (s) {
    case State.PoweredOn:
      return 'on';
    case State.PoweredOff:
      return 'off';
    case State.Unauthorized:
      return 'unauthorized';
    case State.Unsupported:
      return 'unsupported';
    default:
      return 'unknown';
  }
}

class BleTransport implements FanTransport {
  readonly kind = 'ble' as const;
  private manager = new BleManager();
  private device: Device | null = null;
  private stateListeners = new Set<(raw: string) => void>();
  private disconnectListeners = new Set<() => void>();
  private monitorSub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;
  private userDisconnecting = false;

  onRadioState(cb: (s: RadioState) => void): Unsubscribe {
    const sub = this.manager.onStateChange((s) => cb(mapState(s)), true);
    return () => sub.remove();
  }

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    const api = typeof Platform.Version === 'number' ? Platform.Version : parseInt(String(Platform.Version), 10);
    if (api >= 31) {
      const res = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
      return Object.values(res).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
    }
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    return res === PermissionsAndroid.RESULTS.GRANTED;
  }

  startScan(onDevice: (d: FoundDevice) => void, onError: (msg: string) => void): void {
    // Sin filtro de UUID: algunos ESP32 no caben el UUID de 128 bits en el anuncio,
    // así que también se reconoce por nombre.
    this.manager
      .startDeviceScan(null, { allowDuplicates: false }, (error, d) => {
        if (error) {
          onError(error.message);
          return;
        }
        if (!d) return;
        const name = d.name ?? d.localName ?? '';
        if (!name) return;
        const isVentiMarg =
          name.startsWith(FAN_NAME_PREFIX) ||
          (d.serviceUUIDs ?? []).some((u) => u.toLowerCase() === FAN_SERVICE_UUID);
        onDevice({ id: d.id, name, rssi: d.rssi, isVentiMarg });
      })
      .catch((e) => onError(errorMessage(e)));
  }

  stopScan(): void {
    this.manager.stopDeviceScan().catch(() => {});
  }

  async connect(id: string): Promise<void> {
    this.stopScan();
    await this.cleanup();
    const device = await this.manager.connectToDevice(id, { requestMTU: 185, timeout: 10000 });
    await device.discoverAllServicesAndCharacteristics();
    this.device = device;
    this.userDisconnecting = false;

    this.disconnectSub = this.manager.onDeviceDisconnected(id, () => {
      this.device = null;
      this.monitorSub?.remove();
      this.monitorSub = null;
      if (!this.userDisconnecting) this.disconnectListeners.forEach((l) => l());
    });

    this.monitorSub = device.monitorCharacteristicForService(FAN_SERVICE_UUID, FAN_STATE_UUID, (error, ch) => {
      if (error || !ch?.value) return;
      const raw = fromBase64(ch.value);
      this.stateListeners.forEach((l) => l(raw));
    });

    // Lectura inicial para no esperar la primera notificación.
    try {
      const ch = await device.readCharacteristicForService(FAN_SERVICE_UUID, FAN_STATE_UUID);
      if (ch.value) {
        const raw = fromBase64(ch.value);
        this.stateListeners.forEach((l) => l(raw));
      }
    } catch {
      // Si falla, la notificación periódica del ESP32 llegará en ≤2 s.
    }
  }

  async disconnect(): Promise<void> {
    this.userDisconnecting = true;
    const id = this.device?.id;
    await this.cleanup();
    if (id) await this.manager.cancelDeviceConnection(id).catch(() => {});
  }

  async send(command: string): Promise<void> {
    if (!this.device) throw new Error('No hay ventilador conectado');
    await this.device.writeCharacteristicWithResponseForService(FAN_SERVICE_UUID, FAN_COMMAND_UUID, toBase64(command));
  }

  onState(cb: (raw: string) => void): Unsubscribe {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  onDisconnected(cb: () => void): Unsubscribe {
    this.disconnectListeners.add(cb);
    return () => this.disconnectListeners.delete(cb);
  }

  private async cleanup() {
    this.monitorSub?.remove();
    this.monitorSub = null;
    this.disconnectSub?.remove();
    this.disconnectSub = null;
    this.device = null;
  }
}

let instance: BleTransport | null = null;

export function getBleTransport(): FanTransport | null {
  // Expo Go no incluye el módulo nativo de Bluetooth: ahí la app funciona solo en modo demo.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  try {
    instance ??= new BleTransport();
    return instance;
  } catch {
    return null;
  }
}
