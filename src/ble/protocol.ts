/**
 * Protocolo Bluetooth (BLE) entre la app Venti marg y el ESP32.
 * Debe coincidir exactamente con firmware/venti_marg_esp32/venti_marg_esp32.ino
 *
 * Servicio:        7a1e0001-5b6c-4d2e-9f3a-56454e544d47
 *   Comandos (W):  7a1e0002-...  la app escribe texto ASCII
 *   Estado (R/N):  7a1e0003-...  el ESP32 notifica su estado cada vez que cambia (y cada 2 s)
 *
 * Comandos (texto ASCII, uno por escritura):
 *   P1 / P0         encender / apagar
 *   MA / MM         modo automático / manual
 *   S1..S3          velocidad manual (pasa a modo manual)
 *   C#RRGGBB        color de la tira LED
 *   L1 / L0         LED encendido / apagado
 *   N1 / N0         modo noche (velocidad máx. 1, LED tenue)
 *   T1 / T0         turbo (motor al 100 %)
 *   A26-32          rango del modo automático en °C (mínimo-máximo)
 *
 * Estado (texto ASCII, campos separados por ';'):
 *   t=27.4;h=55;p=1;m=A;s=2;c=FF6A00;l=1;n=0;x=0;a=26-32;f=lc
 *   t temperatura °C, h humedad % (-1 si el sensor no la da, p. ej. LM35),
 *   p encendido, m modo (A/M), s velocidad actual 0-3, c color, l LED,
 *   n noche, x turbo, a rango automático,
 *   f lo que soporta el hardware: l = luz encendido/apagado, c = color
 *     (ventilador adaptado con su control: f=l  ·  sin luz: f=  ·  si falta, se asume lc).
 */

export const FAN_SERVICE_UUID = '7a1e0001-5b6c-4d2e-9f3a-56454e544d47';
export const FAN_COMMAND_UUID = '7a1e0002-5b6c-4d2e-9f3a-56454e544d47';
export const FAN_STATE_UUID = '7a1e0003-5b6c-4d2e-9f3a-56454e544d47';
export const FAN_NAME_PREFIX = 'VentiMarg';

export type FanMode = 'auto' | 'manual';
export type FanSpeed = 0 | 1 | 2 | 3;

export interface FanState {
  temperature: number | null;
  humidity: number | null;
  power: boolean;
  mode: FanMode;
  speed: FanSpeed;
  color: string; // '#RRGGBB'
  led: boolean;
  night: boolean;
  turbo: boolean;
  autoRange: [number, number];
  features: { light: boolean; color: boolean };
}

export const DEFAULT_STATE: FanState = {
  temperature: null,
  humidity: null,
  power: false,
  mode: 'auto',
  speed: 0,
  color: '#2EC4FF',
  led: true,
  night: false,
  turbo: false,
  autoRange: [26, 32],
  features: { light: true, color: true },
};

export type FanCommand =
  | { type: 'power'; on: boolean }
  | { type: 'mode'; mode: FanMode }
  | { type: 'speed'; speed: 1 | 2 | 3 }
  | { type: 'color'; color: string }
  | { type: 'led'; on: boolean }
  | { type: 'night'; on: boolean }
  | { type: 'turbo'; on: boolean }
  | { type: 'autoRange'; min: number; max: number };

const bit = (b: boolean) => (b ? '1' : '0');

export function encodeCommand(cmd: FanCommand): string {
  switch (cmd.type) {
    case 'power':
      return `P${bit(cmd.on)}`;
    case 'mode':
      return cmd.mode === 'auto' ? 'MA' : 'MM';
    case 'speed':
      return `S${cmd.speed}`;
    case 'color':
      return `C${normalizeColor(cmd.color)}`;
    case 'led':
      return `L${bit(cmd.on)}`;
    case 'night':
      return `N${bit(cmd.on)}`;
    case 'turbo':
      return `T${bit(cmd.on)}`;
    case 'autoRange':
      return `A${Math.round(cmd.min)}-${Math.round(cmd.max)}`;
  }
}

export function normalizeColor(color: string): string {
  const hex = color.replace('#', '').toUpperCase();
  return /^[0-9A-F]{6}$/.test(hex) ? `#${hex}` : '#FFFFFF';
}

/** Interpreta el texto de estado del ESP32. Campos desconocidos o inválidos se ignoran. */
export function parseState(text: string, prev: FanState = DEFAULT_STATE): FanState {
  const next: FanState = { ...prev };
  for (const part of text.trim().split(';')) {
    const [key, raw] = part.split('=');
    if (raw === undefined) continue;
    switch (key) {
      case 't': {
        const v = parseFloat(raw);
        next.temperature = Number.isFinite(v) ? v : null;
        break;
      }
      case 'h': {
        const v = parseFloat(raw);
        next.humidity = Number.isFinite(v) && v >= 0 ? v : null;
        break;
      }
      case 'p':
        next.power = raw === '1';
        break;
      case 'm':
        next.mode = raw === 'M' ? 'manual' : 'auto';
        break;
      case 's': {
        const v = parseInt(raw, 10);
        if (v >= 0 && v <= 3) next.speed = v as FanSpeed;
        break;
      }
      case 'c':
        next.color = normalizeColor(raw);
        break;
      case 'l':
        next.led = raw === '1';
        break;
      case 'n':
        next.night = raw === '1';
        break;
      case 'x':
        next.turbo = raw === '1';
        break;
      case 'a': {
        const [min, max] = raw.split('-').map((n) => parseInt(n, 10));
        if (Number.isFinite(min) && Number.isFinite(max) && min < max) next.autoRange = [min, max];
        break;
      }
      case 'f':
        next.features = { light: raw.includes('l'), color: raw.includes('c') };
        break;
    }
  }
  return next;
}

export function encodeState(s: FanState): string {
  return [
    `t=${s.temperature === null ? 'nan' : s.temperature.toFixed(1)}`,
    `h=${s.humidity === null ? -1 : Math.round(s.humidity)}`,
    `p=${bit(s.power)}`,
    `m=${s.mode === 'auto' ? 'A' : 'M'}`,
    `s=${s.speed}`,
    `c=${normalizeColor(s.color).slice(1)}`,
    `l=${bit(s.led)}`,
    `n=${bit(s.night)}`,
    `x=${bit(s.turbo)}`,
    `a=${s.autoRange[0]}-${s.autoRange[1]}`,
    `f=${s.features.light ? 'l' : ''}${s.features.color ? 'c' : ''}`,
  ].join(';');
}

/**
 * Lógica del modo automático (la misma que corre en el ESP32).
 * Por debajo del mínimo el motor se detiene; entre mínimo y máximo sube de 1 a 3.
 */
export function autoSpeed(temp: number, [min, max]: [number, number]): FanSpeed {
  if (temp < min) return 0;
  if (temp >= max) return 3;
  const step = (max - min) / 3;
  return (1 + Math.floor((temp - min) / step)) as FanSpeed;
}

/** Aplica un comando a un estado (para la vista optimista y el simulador). */
export function applyCommand(s: FanState, cmd: FanCommand): FanState {
  const next = { ...s };
  switch (cmd.type) {
    case 'power':
      next.power = cmd.on;
      break;
    case 'mode':
      next.mode = cmd.mode;
      break;
    case 'speed':
      next.mode = 'manual';
      next.speed = cmd.speed;
      next.power = true;
      break;
    case 'color':
      next.color = normalizeColor(cmd.color);
      break;
    case 'led':
      next.led = cmd.on;
      break;
    case 'night':
      next.night = cmd.on;
      if (cmd.on) next.turbo = false;
      break;
    case 'turbo':
      next.turbo = cmd.on;
      if (cmd.on) next.night = false;
      break;
    case 'autoRange':
      if (cmd.min < cmd.max) next.autoRange = [cmd.min, cmd.max];
      break;
  }
  return recomputeSpeed(next);
}

export function recomputeSpeed(s: FanState): FanState {
  const next = { ...s };
  if (!next.power) {
    next.speed = 0;
    return next;
  }
  if (next.mode === 'auto' && next.temperature !== null) {
    next.speed = autoSpeed(next.temperature, next.autoRange);
  } else if (next.mode === 'manual' && next.speed === 0) {
    next.speed = 1;
  }
  if (next.night && next.speed > 1) next.speed = 1;
  if (next.turbo) next.speed = 3;
  return next;
}
