/*
 * Versión B: el ESP32 imita el control remoto del ventilador (RF 433 MHz o infrarrojo).
 *
 * - Para cambiar velocidad, encender, etc. manda el código del botón correspondiente.
 * - Si hay receptor conectado, también ESCUCHA el control físico: cuando alguien lo usa,
 *   el estado se actualiza y la app se entera.
 * - El ventilador no contesta, así que el ESP32 lleva la cuenta de cómo cree que está
 *   (encendido, velocidad, luz). Conéctalo con el ventilador APAGADO.
 */
#pragma once
#include "config.h"
#include "estado.h"

#if defined(MOTOR_CONTROL_RF)
  #include <RCSwitch.h>
  RCSwitch rf;
  const int PIN_REMOTE_RX = PIN_RF_RX;
#elif defined(MOTOR_CONTROL_IR)
  #include <IRremoteESP8266.h>
  #include <IRsend.h>
  #include <IRrecv.h>
  #include <IRutils.h>
  IRsend irsend(PIN_IR_TX);
  IRrecv irrecv(PIN_IR_RX, 1024, 50, true);
  decode_results irResults;
  const int PIN_REMOTE_RX = PIN_IR_RX;
#endif

// Lo que el ESP32 cree que está haciendo el ventilador.
bool physOn = false;
uint8_t physSpeed = 0;   // 0 = no se sabe todavía
bool physLight = false;

// Cola de códigos por enviar, separados REMOTE_GAP_MS.
const int QUEUE_SIZE = 16;
RemoteCode queue[QUEUE_SIZE];
int qHead = 0, qLen = 0;
unsigned long lastSendMs = 0;

inline bool hasCode(const RemoteCode &c) { return c.value != 0; }
inline bool sameCode(const RemoteCode &c, uint64_t value, uint16_t bits) {
  return hasCode(c) && c.value == value && c.bits == bits;
}

inline void enqueue(const RemoteCode &c) {
  if (!hasCode(c) || qLen >= QUEUE_SIZE) return;
  queue[(qHead + qLen) % QUEUE_SIZE] = c;
  qLen++;
}

inline void transmit(const RemoteCode &c) {
#if defined(MOTOR_CONTROL_RF)
  rf.setProtocol(c.protocol > 0 ? c.protocol : 1);
  if (c.pulse > 0) rf.setPulseLength(c.pulse);
  rf.send((unsigned long)c.value, c.bits);
#elif defined(MOTOR_CONTROL_IR)
  irsend.send((decode_type_t)c.protocol, c.value, c.bits);
#endif
  lastSendMs = millis();
  Serial.printf("Control -> 0x%llX (%u bits)\n", (unsigned long long)c.value, c.bits);
}

// ---- Traducir el estado deseado a botones ----
inline void sendPower(bool on) {
  if (on && hasCode(CODE_ON)) enqueue(CODE_ON);
  else if (!on && hasCode(CODE_OFF)) enqueue(CODE_OFF);
  else enqueue(CODE_POWER);
}

inline void sendSpeed(uint8_t target) {
  if (hasCode(CODE_SPEED[target])) {
    enqueue(CODE_SPEED[target]);
    return;
  }
  if (!hasCode(CODE_SPEED_UP) || !hasCode(CODE_SPEED_DOWN)) return;
  if (physSpeed == 0) {
    // No sabemos en qué velocidad está: bajamos al mínimo y subimos desde ahí.
    for (int i = 0; i < 3; i++) enqueue(CODE_SPEED_DOWN);
    physSpeed = 1;
  }
  for (int i = physSpeed; i < target; i++) enqueue(CODE_SPEED_UP);
  for (int i = physSpeed; i > target; i--) enqueue(CODE_SPEED_DOWN);
}

inline void motorApply() {
  bool wantOn = st.power && st.speed > 0;  // en modo auto con el cuarto fresco, el motor descansa
  if (wantOn != physOn) {
    sendPower(wantOn);
    physOn = wantOn;
  }
  if (wantOn && st.speed != physSpeed) {
    sendSpeed(st.speed);
    physSpeed = st.speed;
  }
}

#if defined(LUZ_CONTROL_REMOTO)
inline void ledBegin() {}
inline void ledApply() {
  // La luz del ventilador es independiente del motor (como en su control original).
  bool want = st.led;
  if (want == physLight) return;
  if (want && hasCode(CODE_LIGHT_ON)) enqueue(CODE_LIGHT_ON);
  else if (!want && hasCode(CODE_LIGHT_OFF)) enqueue(CODE_LIGHT_OFF);
  else enqueue(CODE_LIGHT);
  physLight = want;
}
#endif

// ---- Escuchar el control físico ----
// Cuando alguien usa el control, se respeta su decisión: pasa a modo manual.
inline void onPhysicalButton(uint64_t value, uint16_t bits) {
  bool speedButton = false, poweredOn = false;
  if (sameCode(CODE_POWER, value, bits)) {
    physOn = !physOn;
    st.power = physOn;
    poweredOn = physOn;
  } else if (sameCode(CODE_ON, value, bits)) {
    physOn = true;
    st.power = true;
    poweredOn = true;
  } else if (sameCode(CODE_OFF, value, bits)) {
    physOn = false;
    st.power = false;
  } else if (sameCode(CODE_SPEED_UP, value, bits) || sameCode(CODE_SPEED_DOWN, value, bits)) {
    int s = physSpeed == 0 ? 2 : physSpeed;
    s += sameCode(CODE_SPEED_UP, value, bits) ? 1 : -1;
    physSpeed = constrain(s, 1, 3);
    speedButton = true;
  } else if (sameCode(CODE_SPEED[1], value, bits)) {
    physSpeed = 1; speedButton = true;
  } else if (sameCode(CODE_SPEED[2], value, bits)) {
    physSpeed = 2; speedButton = true;
  } else if (sameCode(CODE_SPEED[3], value, bits)) {
    physSpeed = 3; speedButton = true;
#if defined(LUZ_CONTROL_REMOTO)
  } else if (sameCode(CODE_LIGHT, value, bits)) {
    physLight = !physLight; st.led = physLight;
  } else if (sameCode(CODE_LIGHT_ON, value, bits)) {
    physLight = true; st.led = true;
  } else if (sameCode(CODE_LIGHT_OFF, value, bits)) {
    physLight = false; st.led = false;
#endif
  } else {
    return;  // botón que no conocemos
  }

  if (speedButton) {
    physOn = true;
    st.power = true;
    st.night = false;
    st.turbo = false;
  }
  if (speedButton || poweredOn) {
    // Encendido o velocidad desde el control: modo manual a la velocidad en que quedó.
    st.autoMode = false;
    if (physSpeed > 0) st.manualSpeed = physSpeed;
  }
  Serial.println("Control físico detectado, estado actualizado");
  saveSettings();
  applyOutputs();
  dirty = true;
}

inline void motorBegin() {
#if defined(MOTOR_CONTROL_RF)
  rf.enableTransmit(PIN_RF_TX);
  rf.setRepeatTransmit(RF_REPEAT);
  if (PIN_REMOTE_RX >= 0) rf.enableReceive(digitalPinToInterrupt(PIN_REMOTE_RX));
#elif defined(MOTOR_CONTROL_IR)
  irsend.begin();
  if (PIN_REMOTE_RX >= 0) irrecv.enableIRIn();
#endif
}

inline void motorLoop() {
  unsigned long now = millis();

  // Enviar el siguiente código de la cola.
  if (qLen > 0 && now - lastSendMs >= REMOTE_GAP_MS) {
    RemoteCode c = queue[qHead];
    qHead = (qHead + 1) % QUEUE_SIZE;
    qLen--;
    transmit(c);
  }

  if (PIN_REMOTE_RX < 0) return;

  // Escuchar. Se ignora lo recibido justo después de transmitir (el receptor oye nuestro propio
  // transmisor) y las repeticiones del mismo botón.
  static uint64_t lastValue = 0;
  static unsigned long lastRxMs = 0;
  uint64_t value = 0;
  uint16_t bits = 0;
  bool got = false;
#if defined(MOTOR_CONTROL_RF)
  if (rf.available()) {
    value = rf.getReceivedValue();
    bits = rf.getReceivedBitlength();
    rf.resetAvailable();
    got = value != 0;
  }
#elif defined(MOTOR_CONTROL_IR)
  if (irrecv.decode(&irResults)) {
    if (!irResults.repeat) {
      value = irResults.value;
      bits = irResults.bits;
      got = true;
    }
    irrecv.resume();
  }
#endif
  if (!got) return;
  bool ownEcho = qLen > 0 || now - lastSendMs < 700;
  bool repeat = value == lastValue && now - lastRxMs < 500;
  lastValue = value;
  lastRxMs = now;
  if (ownEcho || repeat) return;
  onPhysicalButton(value, bits);
}
