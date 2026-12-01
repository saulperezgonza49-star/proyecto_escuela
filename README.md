# Venti marg — app móvil

App en React Native (Expo) para controlar el ventilador inteligente Venti marg por Bluetooth (BLE).

## Qué hace
- Busca y se conecta al ventilador (`VentiMarg-XXXX`).
- Muestra temperatura, humedad (con DHT11) y velocidad en vivo.
- Encendido / apagado, modo **Automático** (con rango de temperatura ajustable) o **Manual** (velocidad 1-3).
- Modos **Noche** (velocidad baja y luz tenue) y **Turbo** (motor al máximo).
- Luz LED: encender/apagar y elegir color.
- **Modo demo**: simula un ventilador para probar la app y sacar capturas sin el prototipo.

## Estructura
| Ruta | Qué es |
|---|---|
| `src/app/index.tsx` | Pantalla para buscar y conectar |
| `src/app/control.tsx` | Pantalla de control |
| `src/ble/protocol.ts` | Protocolo app ↔ ESP32 (UUIDs, comandos, estado) |
| `src/ble/bleTransport.native.ts` | Bluetooth real (`react-native-ble-plx`) |
| `src/ble/demoTransport.ts` | Ventilador simulado |
| `src/state/FanContext.tsx` | Estado global de la conexión y el ventilador |
| `firmware/venti_marg_esp32/` | Código del ESP32 (Arduino IDE); el hardware se elige en `config.h` |
| `firmware/capturar_codigos/` | Programa para leer los códigos del control remoto (versión B) |
| `firmware/README.md` | Guía de armado: versión A (desde cero) y B (adaptar ventilador con control) |
| `referencia/` | APK original (Flutter), solo como referencia |

## Cómo correrla
```powershell
npm install
```
Ver la app en el navegador (solo modo demo, sin Bluetooth):
```powershell
npm run web
```
En un celular Android con depuración USB (necesita Android Studio / SDK). El Bluetooth **no** funciona en Expo Go, por eso se usa un development build:
```powershell
npm run android
```
O compilar en la nube con EAS:
```powershell
npx eas-cli@latest build --profile development --platform android
```

## Firmware ESP32
Ver [firmware/README.md](firmware/README.md): piezas, conexiones y cómo subirlo para las dos versiones del ventilador.
