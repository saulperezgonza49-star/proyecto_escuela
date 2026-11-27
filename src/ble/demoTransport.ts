import {
  applyCommand,
  DEFAULT_STATE,
  encodeState,
  FanCommand,
  FanState,
  normalizeColor,
  recomputeSpeed,
} from './protocol';
import { FanTransport, FoundDevice, RadioState, Unsubscribe } from './transport';

/** Traduce el texto de un comando al tipo, para que el simulador lo procese igual que el ESP32. */
function decodeCommand(raw: string): FanCommand | null {
  const code = raw[0];
  const arg = raw.slice(1);
  switch (code) {
    case 'P':
      return { type: 'power', on: arg === '1' };
    case 'M':
      return { type: 'mode', mode: arg === 'M' ? 'manual' : 'auto' };
    case 'S': {
      const s = parseInt(arg, 10);
      return s >= 1 && s <= 3 ? { type: 'speed', speed: s as 1 | 2 | 3 } : null;
    }
    case 'C':
      return { type: 'color', color: normalizeColor(arg) };
    case 'L':
      return { type: 'led', on: arg === '1' };
    case 'N':
      return { type: 'night', on: arg === '1' };
    case 'T':
      return { type: 'turbo', on: arg === '1' };
    case 'A': {
      const [min, max] = arg.split('-').map((n) => parseInt(n, 10));
      return { type: 'autoRange', min, max };
    }
  }
  return null;
}

const DEMO_DEVICES: FoundDevice[] = [
  { id: 'demo-1', name: 'VentiMarg-Sala', rssi: -48, isVentiMarg: true },
  { id: 'demo-2', name: 'VentiMarg-Recámara', rssi: -71, isVentiMarg: true },
  { id: 'demo-3', name: 'Bocina JBL', rssi: -80, isVentiMarg: false },
];

/** Ventilador simulado: sirve para probar la app y sacar capturas sin el prototipo. */
class DemoTransport implements FanTransport {
  readonly kind = 'demo' as const;
  private state: FanState = { ...DEFAULT_STATE, power: true, temperature: 28.4, humidity: 52 };
  private connected = false;
  private listeners = new Set<(raw: string) => void>();
  private ticker: ReturnType<typeof setInterval> | null = null;
  private scanTimers: ReturnType<typeof setTimeout>[] = [];
  private t = 0;

  onRadioState(cb: (s: RadioState) => void): Unsubscribe {
    cb('on');
    return () => {};
  }

  async requestPermissions() {
    return true;
  }

  startScan(onDevice: (d: FoundDevice) => void) {
    this.stopScan();
    DEMO_DEVICES.forEach((d, i) => this.scanTimers.push(setTimeout(() => onDevice(d), 400 + i * 500)));
  }

  stopScan() {
    this.scanTimers.forEach(clearTimeout);
    this.scanTimers = [];
  }

  async connect() {
    await new Promise((r) => setTimeout(r, 700));
    this.connected = true;
    this.emit();
    this.ticker = setInterval(() => this.tick(), 2000);
  }

  async disconnect() {
    this.connected = false;
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
  }

  async send(command: string) {
    if (!this.connected) throw new Error('No hay ventilador conectado');
    const cmd = decodeCommand(command);
    if (!cmd) return;
    await new Promise((r) => setTimeout(r, 80));
    this.state = applyCommand(this.state, cmd);
    this.emit();
  }

  onState(cb: (raw: string) => void): Unsubscribe {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onDisconnected(): Unsubscribe {
    return () => {};
  }

  /** La temperatura oscila entre ~25 y ~33 °C para que se vea el modo automático. */
  private tick() {
    this.t += 1;
    const base = 29 + 3.5 * Math.sin(this.t / 12);
    const cooling = this.state.speed * 0.35;
    const temperature = Math.round((base - cooling + (Math.random() - 0.5) * 0.3) * 10) / 10;
    const humidity = Math.round(50 + 6 * Math.cos(this.t / 15));
    this.state = recomputeSpeed({ ...this.state, temperature, humidity });
    this.emit();
  }

  private emit() {
    const raw = encodeState(this.state);
    this.listeners.forEach((l) => l(raw));
  }
}

let instance: DemoTransport | null = null;
export function getDemoTransport(): FanTransport {
  instance ??= new DemoTransport();
  return instance;
}
