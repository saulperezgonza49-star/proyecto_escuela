import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getBleTransport } from '@/ble/bleTransport';
import { getDemoTransport } from '@/ble/demoTransport';
import { applyCommand, DEFAULT_STATE, encodeCommand, FanCommand, FanState, parseState } from '@/ble/protocol';
import { errorMessage, FanTransport, FoundDevice, RadioState } from '@/ble/transport';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'lost';

interface FanContextValue {
  bleAvailable: boolean;
  radio: RadioState;
  scanning: boolean;
  devices: FoundDevice[];
  status: ConnectionStatus;
  deviceName: string | null;
  isDemo: boolean;
  fan: FanState;
  error: string | null;
  clearError(): void;
  startScan(): Promise<void>;
  stopScan(): void;
  connect(device: FoundDevice): Promise<boolean>;
  connectDemo(): Promise<boolean>;
  disconnect(): Promise<void>;
  send(cmd: FanCommand): void;
}

const FanContext = createContext<FanContextValue | null>(null);

const SCAN_MS = 10000;

export function FanProvider({ children }: { children: ReactNode }) {
  const ble = useMemo(() => getBleTransport(), []);
  const transportRef = useRef<FanTransport | null>(null);
  const scanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const [radio, setRadio] = useState<RadioState>(ble ? 'unknown' : 'unsupported');
  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<FoundDevice[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [fan, setFan] = useState<FanState>(DEFAULT_STATE);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => (ble ? ble.onRadioState(setRadio) : undefined), [ble]);

  const stopScan = useCallback(() => {
    if (scanTimer.current) clearTimeout(scanTimer.current);
    scanTimer.current = null;
    ble?.stopScan();
    getDemoTransport().stopScan();
    setScanning(false);
  }, [ble]);

  const startScan = useCallback(async () => {
    if (!ble) return;
    const ok = await ble.requestPermissions();
    if (!ok) {
      setError('Sin permiso de Bluetooth no se puede buscar el ventilador. Actívalo en Ajustes.');
      return;
    }
    setDevices([]);
    setScanning(true);
    ble.startScan(
      (d) =>
        setDevices((prev) => {
          const rest = prev.filter((p) => p.id !== d.id);
          return [...rest, d].sort((a, b) => Number(b.isVentiMarg) - Number(a.isVentiMarg) || (b.rssi ?? -999) - (a.rssi ?? -999));
        }),
      (msg) => {
        setError(`Error al buscar: ${msg}`);
        stopScan();
      },
    );
    scanTimer.current = setTimeout(stopScan, SCAN_MS);
  }, [ble, stopScan]);

  const attach = useCallback(async (t: FanTransport, id: string, name: string) => {
    stopScan();
    setStatus('connecting');
    setError(null);
    const offState = t.onState((raw) => setFan((prev) => parseState(raw, prev)));
    const offLost = t.onDisconnected(() => setStatus('lost'));
    try {
      await t.connect(id);
      transportRef.current = t;
      cleanupRef.current = () => {
        offState();
        offLost();
      };
      setDeviceName(name);
      setIsDemo(t.kind === 'demo');
      setStatus('connected');
      return true;
    } catch (e) {
      offState();
      offLost();
      setStatus('idle');
      setError(`No se pudo conectar con ${name}: ${errorMessage(e)}`);
      return false;
    }
  }, [stopScan]);

  const connect = useCallback((d: FoundDevice) => attach(ble ?? getDemoTransport(), d.id, d.name), [attach, ble]);
  const connectDemo = useCallback(() => attach(getDemoTransport(), 'demo-1', 'VentiMarg-Demo'), [attach]);

  const disconnect = useCallback(async () => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    await transportRef.current?.disconnect();
    transportRef.current = null;
    setStatus('idle');
    setDeviceName(null);
    setIsDemo(false);
    setFan(DEFAULT_STATE);
  }, []);

  const send = useCallback((cmd: FanCommand) => {
    const t = transportRef.current;
    if (!t) return;
    // Actualización optimista: la UI responde al instante y el ESP32 confirma con su notificación.
    setFan((prev) => applyCommand(prev, cmd));
    t.send(encodeCommand(cmd)).catch((e) => setError(`No se pudo enviar la orden: ${errorMessage(e)}`));
  }, []);

  const value: FanContextValue = {
    bleAvailable: ble !== null,
    radio,
    scanning,
    devices,
    status,
    deviceName,
    isDemo,
    fan,
    error,
    clearError: () => setError(null),
    startScan,
    stopScan,
    connect,
    connectDemo,
    disconnect,
    send,
  };

  return <FanContext.Provider value={value}>{children}</FanContext.Provider>;
}

export function useFan() {
  const ctx = useContext(FanContext);
  if (!ctx) throw new Error('useFan debe usarse dentro de <FanProvider>');
  return ctx;
}
