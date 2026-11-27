import type { FanTransport } from './transport';

// En web no hay Bluetooth: solo está disponible el modo demo.
// En Android/iOS Metro usa bleTransport.native.ts.
export function getBleTransport(): FanTransport | null {
  return null;
}
