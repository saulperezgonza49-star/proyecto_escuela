export type RadioState = 'on' | 'off' | 'unauthorized' | 'unsupported' | 'unknown';

export interface FoundDevice {
  id: string;
  name: string;
  rssi: number | null;
  /** true si anuncia el servicio de Venti marg o su nombre empieza con el prefijo. */
  isVentiMarg: boolean;
}

export type Unsubscribe = () => void;

/** Lo que la app necesita del Bluetooth. Hay una versión real (BLE) y una simulada (modo demo). */
export interface FanTransport {
  readonly kind: 'ble' | 'demo';
  onRadioState(cb: (s: RadioState) => void): Unsubscribe;
  requestPermissions(): Promise<boolean>;
  startScan(onDevice: (d: FoundDevice) => void, onError: (msg: string) => void): void;
  stopScan(): void;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  send(command: string): Promise<void>;
  /** Recibe el texto de estado que manda el ventilador. */
  onState(cb: (raw: string) => void): Unsubscribe;
  /** Se dispara si la conexión se pierde sin que el usuario la cierre. */
  onDisconnected(cb: () => void): Unsubscribe;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
