/*
 * Venti marg — CONFIGURACIÓN DEL HARDWARE
 * Este es el único archivo que hay que tocar para cambiar de versión.
 *
 *   Versión A — "desde cero": motor DC controlado por PWM (MOTOR_PWM) + tira LED.
 *   Versión B — "adaptar un ventilador con control": el ESP32 imita el control remoto
 *               (MOTOR_CONTROL_RF o MOTOR_CONTROL_IR). No se toca la corriente de 127 V.
 *
 * Elige UNA opción de cada grupo (deja las otras comentadas con //).
 */
#pragma once
#include <stdint.h>

// ---------------- SENSOR ----------------
#define SENSOR_DHT22
// #define SENSOR_DHT11
// #define SENSOR_LM35

// ---------------- MOTOR ----------------
#define MOTOR_PWM            // Versión A: motor DC con MOSFET/driver
// #define MOTOR_CONTROL_RF  // Versión B: control remoto de radiofrecuencia 433 MHz
// #define MOTOR_CONTROL_IR  // Versión B: control remoto infrarrojo

// ---------------- LUZ ----------------
#define LUZ_WS2812           // tira o aro de LEDs direccionables (cualquier color)
// #define LUZ_RGB           // tira RGB común de 4 pines con 3 MOSFETs (cualquier color)
// #define LUZ_CONTROL_REMOTO // la luz que ya trae el ventilador, solo encender/apagar (versión B)
// #define LUZ_NINGUNA

// ---------------- PINES ----------------
const int PIN_SENSOR = 4;      // DHT22/DHT11 datos (LM35: usa 34)
const int PIN_MOTOR = 25;      // MOTOR_PWM: compuerta del MOSFET / entrada del driver
const int PIN_RF_TX = 26;      // MOTOR_CONTROL_RF: DATA del transmisor FS1000A
const int PIN_RF_RX = 35;      // MOTOR_CONTROL_RF: DATA del receptor (-1 si no lo usas)
const int PIN_IR_TX = 26;      // MOTOR_CONTROL_IR: base del transistor que maneja el LED IR
const int PIN_IR_RX = 35;      // MOTOR_CONTROL_IR: salida del receptor VS1838B (-1 si no lo usas)
const int PIN_LED = 27;        // LUZ_WS2812: datos
const int PIN_R = 16, PIN_G = 17, PIN_B = 18;  // LUZ_RGB
const int NUM_LEDS = 30;       // LUZ_WS2812: cuántos LEDs tiene la tira

// ---------------- MOTOR_PWM ----------------
// Ciclo de trabajo (0-255) para velocidad 0, 1, 2, 3. Turbo = 255.
const uint8_t DUTY[4] = {0, 110, 170, 220};

// ---------------- CÓDIGOS DEL CONTROL REMOTO (versión B) ----------------
// Se obtienen con el programa firmware/capturar_codigos: aprieta cada botón del control
// y copia aquí la línea que imprime. {0, 0, 0, 0} = el control no tiene ese botón.
//
//   RF: {valor, bits, protocolo, pulso_us}
//   IR: {valor, bits, protocolo, 0}   (protocolo = número de decode_type_t que imprime el capturador)
struct RemoteCode {
  uint64_t value;
  uint16_t bits;
  int16_t protocol;
  uint16_t pulse;
};

// Encendido: si el control tiene UN botón que prende y apaga, llena CODE_POWER.
// Si tiene botones separados, llena CODE_ON y CODE_OFF.
const RemoteCode CODE_POWER = {0, 0, 0, 0};
const RemoteCode CODE_ON    = {0, 0, 0, 0};
const RemoteCode CODE_OFF   = {0, 0, 0, 0};

// Velocidad: botones directos 1, 2, 3 (índice 0 no se usa)…
const RemoteCode CODE_SPEED[4] = {{0, 0, 0, 0}, {0, 0, 0, 0}, {0, 0, 0, 0}, {0, 0, 0, 0}};
// …o botones de subir/bajar si no los tiene directos.
const RemoteCode CODE_SPEED_UP   = {0, 0, 0, 0};
const RemoteCode CODE_SPEED_DOWN = {0, 0, 0, 0};

// Luz del ventilador (LUZ_CONTROL_REMOTO): un botón que prende/apaga o dos separados.
const RemoteCode CODE_LIGHT     = {0, 0, 0, 0};
const RemoteCode CODE_LIGHT_ON  = {0, 0, 0, 0};
const RemoteCode CODE_LIGHT_OFF = {0, 0, 0, 0};

// Tiempo entre dos códigos enviados seguidos (algunos ventiladores ignoran pulsaciones muy rápidas).
const unsigned long REMOTE_GAP_MS = 400;
// Veces que se repite cada código RF (los controles RF suelen mandar varias repeticiones).
const int RF_REPEAT = 8;
