# Firmware Venti marg — guía de armado

El mismo firmware sirve para dos formas de armar el ventilador. Solo se cambia `venti_marg_esp32/config.h`; la app es la misma para las dos.

| | **Versión A — desde cero** | **Versión B — adaptar un ventilador con control** |
|---|---|---|
| Idea | Motor DC propio controlado por el ESP32 | El ESP32 imita el control remoto del ventilador |
| Ventilador | Motor DC de 12 V (o ventilador de PC / USB) | Ventilador de socket (tipo foco) o de techo con control |
| ¿Se toca 127 V? | No (todo a 12 V / 5 V) | **No**: el ventilador se queda tal cual |
| Luz | Tira/aro WS2812 de colores | La luz del ventilador (encender/apagar) y, opcional, un aro WS2812 |
| Lo que la app sabe | Exacto | Lo que el ESP32 "cree" (el ventilador no contesta) |
| `config.h` | `MOTOR_PWM` + `LUZ_WS2812` | `MOTOR_CONTROL_RF` o `MOTOR_CONTROL_IR` + `LUZ_CONTROL_REMOTO` |

Sensor en las dos: **DHT22** (`SENSOR_DHT22`, ya viene elegido).

---

## Partes comunes (las dos versiones)
| Pieza | Notas |
|---|---|
| ESP32 DevKit (30 o 38 pines) | El cerebro, con Bluetooth |
| Sensor DHT22 (de preferencia en módulo de 3 pines) | Si es el sensor suelto de 4 patas, pon una resistencia de 10 kΩ entre DATA y 3.3 V |
| Protoboard o placa perforada, jumpers | |
| Cable USB de datos | Para programar el ESP32 |
| Cajita / carcasa | Para que parezca producto |

### Conexión del DHT22
| DHT22 | ESP32 |
|---|---|
| VCC (+) | 3V3 |
| DATA (out) | GPIO 4 |
| GND (−) | GND |

Pon el sensor **lejos** del ESP32 y del motor (unos centímetros fuera de la caja) para que mida el cuarto y no el calor de los componentes.

---

## Versión A — desde cero

### Piezas extra
| Pieza | Notas |
|---|---|
| Motor DC 12 V con aspas, o ventilador de PC 12 V | Los de PC de 4 cables traen PWM integrado; con uno de 2 cables usa el MOSFET |
| MOSFET de nivel lógico **IRLZ44N** (o módulo MOSFET con optoacoplador) | El IRF520 común **no** abre bien con 3.3 V |
| Diodo 1N4007 (o 1N5819) | Protege contra el pico del motor, en paralelo con el motor |
| Resistencias 220 Ω y 10 kΩ | Compuerta y pull-down del MOSFET |
| Tira/aro WS2812 (5 V) | 30 LEDs por defecto (`NUM_LEDS`) |
| Fuente de 12 V 2 A + convertidor reductor (buck) a 5 V | El buck alimenta el ESP32 (pin 5V/VIN) y la tira |
| Capacitor 1000 µF 16 V y resistencia 330 Ω | Recomendados para la tira WS2812 |

### Conexiones
```
Motor:   +12V ──── Motor(+)      Motor(−) ──── Drenaje (D) del IRLZ44N
         Diodo 1N4007 en paralelo con el motor (franja hacia +12V)
         GPIO 25 ──220Ω── Compuerta (G)      G ──10kΩ── GND
         Fuente (S) ──── GND

Tira:    5V (buck) ──── 5V de la tira  (capacitor 1000µF entre 5V y GND)
         GPIO 27 ──330Ω── DIN de la tira
         GND ──── GND de la tira

Energía: 12V ──── buck ──── 5V → pin 5V/VIN del ESP32
         TODAS las tierras (GND) unidas: fuente, ESP32, MOSFET, tira
```

### `config.h`
```cpp
#define SENSOR_DHT22
#define MOTOR_PWM
#define LUZ_WS2812
```
Ajusta `DUTY` si el motor no arranca en velocidad 1 (sube el primer valor).

---

## Versión B — adaptar un ventilador con control remoto

### Paso 0: ¿RF o IR?
Apunta el control a la cámara del celular y aprieta un botón:
- **Ves parpadear la punta** → infrarrojo (IR). Funciona apuntando.
- **No ves nada**, y funciona sin apuntar o a través de una pared → radiofrecuencia (RF), casi siempre 433 MHz.

### Piezas extra
| Si es **RF 433 MHz** | Si es **IR** |
|---|---|
| Kit transmisor **FS1000A** + receptor **XY-MK-5V** | Receptor **VS1838B** (o módulo KY-022) |
| Cable de 17 cm como antena en cada módulo (mejora el alcance) | LED infrarrojo de 940 nm + transistor **2N2222** + resistencias de 1 kΩ y 47 Ω |

Más un **cargador USB de 5 V 2 A** para alimentar el ESP32 sin tocar el ventilador.

### Conexiones RF
| Módulo | Pin | ESP32 |
|---|---|---|
| Transmisor FS1000A | VCC | 5V/VIN (más voltaje = más alcance) |
| | DATA | GPIO 26 |
| | GND | GND |
| Receptor XY-MK-5V | VCC | 5V/VIN |
| | DATA | **divisor**: DATA ──10kΩ── GPIO 35 ──20kΩ── GND (el receptor da 5 V y el ESP32 aguanta 3.3 V) |
| | GND | GND |

### Conexiones IR
```
LED IR:   5V ──47Ω── ánodo(+) del LED IR    cátodo(−) ──── colector del 2N2222
          GPIO 26 ──1kΩ── base del 2N2222    emisor ──── GND

VS1838B:  OUT ──── GPIO 35     VCC ──── 3V3     GND ──── GND
```
El LED IR tiene que "ver" al ventilador (como el control).

### Paso 1: capturar los códigos
1. Abre `capturar_codigos/capturar_codigos.ino`, elige `CAPTURAR_RF` o `CAPTURAR_IR` y súbelo.
2. Monitor Serie a 115200. Aprieta cada botón del control cerca del receptor.
3. Cada botón imprime una línea como `{0x5A3C01, 24, 1, 320}`. Cópiala en `config.h` en el botón que corresponde:
   - `CODE_POWER` (un botón prende/apaga) o `CODE_ON` / `CODE_OFF`
   - `CODE_SPEED[1..3]` (velocidades directas) o `CODE_SPEED_UP` / `CODE_SPEED_DOWN`
   - `CODE_LIGHT` (o `CODE_LIGHT_ON` / `CODE_LIGHT_OFF`)

### Paso 2: `config.h`
```cpp
#define SENSOR_DHT22
#define MOTOR_CONTROL_RF      // o MOTOR_CONTROL_IR
#define LUZ_CONTROL_REMOTO    // o LUZ_WS2812 si además le pones un aro de colores
```

### Paso 3: probar
1. **Apaga el ventilador con su control** antes de prender el ESP32: el ESP32 arranca suponiendo que está apagado.
2. Sube `venti_marg_esp32.ino`, conéctate con la app y prueba encender, velocidades y luz.
3. Usa el control físico: en el Monitor Serie debe salir "Control físico detectado" y la app se actualiza.

### Limitaciones
- El ventilador no avisa si obedeció. Si se queda fuera de alcance o alguien usa el control sin que el receptor lo oiga, el ESP32 se puede descuadrar: apágalo con el control y reinicia el ESP32.
- Con botones de subir/bajar (sin velocidades directas), el ESP32 primero baja al mínimo y luego sube.
- El modo automático cambia de velocidad con un margen de ±0.5 °C para no estar mandando códigos a cada rato.

---

## Subir el firmware (Arduino IDE)
1. Instala el núcleo **esp32 de Espressif** (Gestor de tarjetas → "esp32").
2. Instala las librerías según tu versión:
   - Todas: **DHT sensor library** (Adafruit) y **Adafruit Unified Sensor**
   - `LUZ_WS2812`: **Adafruit NeoPixel**
   - `MOTOR_CONTROL_RF`: **rc-switch** (sui77)
   - `MOTOR_CONTROL_IR`: **IRremoteESP8266** (crankyoldgit)
3. Placa: **ESP32 Dev Module**. Puerto: el COM que aparece al conectar el ESP32.
4. Abre `venti_marg_esp32/venti_marg_esp32.ino` y súbelo. En el Monitor Serie (115200) debe salir `Venti marg listo como VentiMarg-XXXX`.
