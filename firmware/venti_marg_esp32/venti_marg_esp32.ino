/*
 * Venti marg — firmware del ESP32
 * Ventilador inteligente: sensor de temperatura, motor, luz y Bluetooth (BLE).
 *
 * TODO lo que cambia según el hardware está en config.h:
 *   Versión A (desde cero)        -> MOTOR_PWM + LUZ_WS2812 / LUZ_RGB
 *   Versión B (adaptar ventilador) -> MOTOR_CONTROL_RF / MOTOR_CONTROL_IR + LUZ_CONTROL_REMOTO
 * Guía de armado: firmware/README.md
 *
 * El protocolo Bluetooth debe coincidir con la app: src/ble/protocol.ts
 *
 * Placa: "ESP32 Dev Module" (Arduino IDE, núcleo esp32 de Espressif)
 * Librerías (Gestor de librerías), según lo que elijas en config.h:
 *   DHT22/DHT11      -> "DHT sensor library" de Adafruit (+ "Adafruit Unified Sensor")
 *   LUZ_WS2812       -> "Adafruit NeoPixel"
 *   MOTOR_CONTROL_RF -> "rc-switch" de sui77
 *   MOTOR_CONTROL_IR -> "IRremoteESP8266" de crankyoldgit
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>

#include "config.h"
#include "estado.h"

// ---------- Validar la configuración ----------
#if (defined(MOTOR_PWM) + defined(MOTOR_CONTROL_RF) + defined(MOTOR_CONTROL_IR)) != 1
  #error "En config.h elige exactamente UN motor: MOTOR_PWM, MOTOR_CONTROL_RF o MOTOR_CONTROL_IR"
#endif
#if (defined(LUZ_WS2812) + defined(LUZ_RGB) + defined(LUZ_CONTROL_REMOTO) + defined(LUZ_NINGUNA)) != 1
  #error "En config.h elige exactamente UNA luz: LUZ_WS2812, LUZ_RGB, LUZ_CONTROL_REMOTO o LUZ_NINGUNA"
#endif
#if (defined(SENSOR_DHT22) + defined(SENSOR_DHT11) + defined(SENSOR_LM35)) != 1
  #error "En config.h elige exactamente UN sensor: SENSOR_DHT22, SENSOR_DHT11 o SENSOR_LM35"
#endif
#if defined(LUZ_CONTROL_REMOTO) && defined(MOTOR_PWM)
  #error "LUZ_CONTROL_REMOTO solo funciona con MOTOR_CONTROL_RF o MOTOR_CONTROL_IR"
#endif

// ---------- Estado global (declarado en estado.h) ----------
FanState st;
volatile bool dirty = true;

// ---------- Módulos de hardware ----------
#include "luz.h"
#if defined(MOTOR_PWM)
  #include "motor_pwm.h"
#else
  #include "control_remoto.h"
#endif

#if defined(SENSOR_DHT22) || defined(SENSOR_DHT11)
  #include <DHT.h>
  #if defined(SENSOR_DHT22)
    DHT dht(PIN_SENSOR, DHT22);
  #else
    DHT dht(PIN_SENSOR, DHT11);
  #endif
#endif

// ---------- Protocolo BLE ----------
#define SERVICE_UUID "7a1e0001-5b6c-4d2e-9f3a-56454e544d47"
#define CMD_UUID     "7a1e0002-5b6c-4d2e-9f3a-56454e544d47"
#define STATE_UUID   "7a1e0003-5b6c-4d2e-9f3a-56454e544d47"

Preferences prefs;
BLECharacteristic *stateChar = nullptr;
bool clientConnected = false;
String pendingCmd;  // comando recibido por BLE, se procesa en loop()
portMUX_TYPE cmdMux = portMUX_INITIALIZER_UNLOCKED;
unsigned long lastRead = 0, lastNotify = 0;

// ---------- Lógica ----------
uint8_t autoSpeed(float t) {
  if (isnan(t) || t < st.autoMin) return 0;
  if (t >= st.autoMax) return 3;
  float step = (st.autoMax - st.autoMin) / 3.0;
  return 1 + (uint8_t)((t - st.autoMin) / step);
}

uint8_t computeSpeed() {
  if (!st.power) return 0;
  uint8_t s = st.manualSpeed;
  if (st.autoMode) {
    // Histéresis de ±0.5 °C: evita que cambie de velocidad (o mande códigos al control)
    // cada vez que la temperatura baila justo en un límite.
    uint8_t lo = autoSpeed(st.temp - 0.5), hi = autoSpeed(st.temp + 0.5);
    s = (st.speed >= lo && st.speed <= hi) ? st.speed : autoSpeed(st.temp);
  }
  if (st.night && s > 1) s = 1;
  if (st.turbo) s = 3;
  return s;
}

void applyOutputs() {
  st.speed = computeSpeed();
  motorApply();
  ledApply();
}

void saveSettings() {
  prefs.putBool("auto", st.autoMode);
  prefs.putUChar("mspeed", st.manualSpeed);
  prefs.putUInt("color", st.color);
  prefs.putBool("led", st.led);
  prefs.putUChar("amin", st.autoMin);
  prefs.putUChar("amax", st.autoMax);
}

void loadSettings() {
  st.autoMode = prefs.getBool("auto", true);
  st.manualSpeed = prefs.getUChar("mspeed", 2);
  st.color = prefs.getUInt("color", 0x2EC4FF);
  st.led = prefs.getBool("led", true);
  st.autoMin = prefs.getUChar("amin", 26);
  st.autoMax = prefs.getUChar("amax", 32);
#if !defined(MOTOR_PWM)
  // Con control remoto el ventilador arranca apagado: así lo que cree el ESP32 coincide con la realidad.
  st.power = false;
#endif
}

void handleCommand(const String &cmd) {
  if (cmd.length() < 2) return;
  char code = cmd[0];
  String arg = cmd.substring(1);
  bool on = arg == "1";
  switch (code) {
    case 'P': st.power = on; break;
    case 'M': st.autoMode = (arg != "M"); break;
    case 'S': {
      int s = arg.toInt();
      if (s >= 1 && s <= 3) { st.manualSpeed = s; st.autoMode = false; st.power = true; }
      break;
    }
    case 'C': {
      String hex = arg.startsWith("#") ? arg.substring(1) : arg;
      if (hex.length() == 6) st.color = strtoul(hex.c_str(), nullptr, 16);
      break;
    }
    case 'L': st.led = on; break;
    case 'N': st.night = on; if (on) st.turbo = false; break;
    case 'T': st.turbo = on; if (on) st.night = false; break;
    case 'A': {
      int dash = arg.indexOf('-');
      if (dash > 0) {
        int mn = arg.substring(0, dash).toInt(), mx = arg.substring(dash + 1).toInt();
        if (mn >= 10 && mx <= 50 && mn < mx) { st.autoMin = mn; st.autoMax = mx; }
      }
      break;
    }
    default: return;
  }
  saveSettings();
  applyOutputs();
  dirty = true;
}

String stateText() {
  char buf[128];
  char temp[8];
  if (isnan(st.temp)) strcpy(temp, "nan"); else dtostrf(st.temp, 0, 1, temp);
  snprintf(buf, sizeof(buf), "t=%s;h=%d;p=%d;m=%c;s=%d;c=%06lX;l=%d;n=%d;x=%d;a=%d-%d;f=%s",
           temp, (int)st.hum, st.power, st.autoMode ? 'A' : 'M', st.speed,
           (unsigned long)st.color, st.led, st.night, st.turbo, st.autoMin, st.autoMax, FEATURES);
  return String(buf);
}

void readSensor() {
#if defined(SENSOR_DHT22) || defined(SENSOR_DHT11)
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t)) st.temp = t;
  if (!isnan(h)) st.hum = h;
#elif defined(SENSOR_LM35)
  // LM35: 10 mV por °C. analogReadMilliVolts ya compensa la curva del ADC.
  uint32_t mv = 0;
  for (int i = 0; i < 16; i++) mv += analogReadMilliVolts(PIN_SENSOR);
  st.temp = (mv / 16.0) / 10.0;
  st.hum = -1;
#endif
}

// ---------- Callbacks BLE ----------
class ServerCB : public BLEServerCallbacks {
  void onConnect(BLEServer *) override { clientConnected = true; dirty = true; }
  void onDisconnect(BLEServer *) override {
    clientConnected = false;
    BLEDevice::startAdvertising();
  }
};

class CmdCB : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    String v = String(c->getValue().c_str());
    portENTER_CRITICAL(&cmdMux);
    pendingCmd = v;
    portEXIT_CRITICAL(&cmdMux);
  }
};

// ---------- Arranque ----------
void setup() {
  Serial.begin(115200);
  prefs.begin("ventimarg", false);
  loadSettings();

  motorBegin();
  ledBegin();
#if defined(SENSOR_DHT22) || defined(SENSOR_DHT11)
  dht.begin();
#elif defined(SENSOR_LM35)
  analogSetPinAttenuation(PIN_SENSOR, ADC_11db);
#endif

  // Nombre único: VentiMarg-XXXX con los últimos dígitos de la MAC.
  uint64_t mac = ESP.getEfuseMac();
  char name[20];
  snprintf(name, sizeof(name), "VentiMarg-%04X", (uint16_t)(mac >> 32));

  BLEDevice::init(name);
  BLEDevice::setMTU(185);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCB());
  BLEService *service = server->createService(SERVICE_UUID);

  BLECharacteristic *cmdChar = service->createCharacteristic(
      CMD_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  cmdChar->setCallbacks(new CmdCB());

  stateChar = service->createCharacteristic(
      STATE_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  stateChar->addDescriptor(new BLE2902());

  service->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);  // va en la respuesta de escaneo si no cabe en el anuncio
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();

  readSensor();
  applyOutputs();
  Serial.printf("Venti marg listo como %s\n", name);
}

void loop() {
  String cmd;
  portENTER_CRITICAL(&cmdMux);
  cmd = pendingCmd;
  pendingCmd = "";
  portEXIT_CRITICAL(&cmdMux);
  if (cmd.length()) {
    Serial.printf("Comando: %s\n", cmd.c_str());
    handleCommand(cmd);
  }

  motorLoop();  // control remoto: envía la cola y escucha el control físico

  unsigned long now = millis();
  if (now - lastRead >= 2500) {  // el DHT22 necesita ≥2 s entre lecturas
    lastRead = now;
    uint8_t before = st.speed;
    readSensor();
    applyOutputs();
    if (st.speed != before) dirty = true;
  }

  if (dirty || now - lastNotify >= 2000) {
    String s = stateText();
    stateChar->setValue(s.c_str());
    if (clientConnected) stateChar->notify();
    lastNotify = now;
    dirty = false;
  }
  delay(5);
}
