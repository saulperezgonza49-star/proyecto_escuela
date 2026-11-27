/*
 * Venti marg — firmware del ESP32
 * Ventilador inteligente: sensor de temperatura, motor por PWM, tira LED y Bluetooth (BLE).
 *
 * El protocolo debe coincidir con la app: src/ble/protocol.ts
 *
 * Placa: "ESP32 Dev Module" (Arduino IDE, núcleo esp32 de Espressif 3.x)
 * Librerías (Gestor de librerías):
 *   - "DHT sensor library" de Adafruit (+ "Adafruit Unified Sensor")   si usas DHT11
 *   - "Adafruit NeoPixel"                                               si la tira es WS2812
 *
 * Conexiones por defecto (cámbialas abajo):
 *   DHT11 datos  -> GPIO 4        (o LM35 salida -> GPIO 34)
 *   Motor (PWM)  -> GPIO 25  -> MOSFET / driver (L298N, IRLZ44N…). ¡Nunca el motor directo al ESP32!
 *   WS2812 datos -> GPIO 27       (o tira RGB común: R=GPIO 16, G=GPIO 17, B=GPIO 18 vía MOSFETs)
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>

// ---------- Configuración de hardware ----------
#define SENSOR_DHT11      // comenta esta línea y descomenta la siguiente si usas LM35
// #define SENSOR_LM35
#define LED_WS2812        // comenta esta línea y descomenta la siguiente si tu tira es RGB común (4 pines)
// #define LED_RGB_ANALOG

const int PIN_SENSOR = 4;     // DHT11 (para LM35 usa 34)
const int PIN_MOTOR  = 25;
const int PIN_LED    = 27;    // WS2812
const int PIN_R = 16, PIN_G = 17, PIN_B = 18;  // RGB común
const int NUM_LEDS   = 30;

// Ciclo de trabajo del motor (0-255) para velocidad 0..3 y turbo.
const uint8_t DUTY[4] = {0, 110, 170, 220};
const uint8_t DUTY_TURBO = 255;

#ifdef SENSOR_DHT11
  #include <DHT.h>
  DHT dht(PIN_SENSOR, DHT11);
#endif
#ifdef LED_WS2812
  #include <Adafruit_NeoPixel.h>
  Adafruit_NeoPixel strip(NUM_LEDS, PIN_LED, NEO_GRB + NEO_KHZ800);
#endif

// ---------- Protocolo BLE ----------
#define SERVICE_UUID "7a1e0001-5b6c-4d2e-9f3a-56454e544d47"
#define CMD_UUID     "7a1e0002-5b6c-4d2e-9f3a-56454e544d47"
#define STATE_UUID   "7a1e0003-5b6c-4d2e-9f3a-56454e544d47"

// ---------- Estado ----------
struct FanState {
  float temp = NAN;
  float hum = -1;
  bool power = true;
  bool autoMode = true;
  uint8_t manualSpeed = 2;
  uint8_t speed = 0;       // velocidad aplicada en este momento
  uint32_t color = 0x2EC4FF;
  bool led = true;
  bool night = false;
  bool turbo = false;
  uint8_t autoMin = 26;
  uint8_t autoMax = 32;
} st;

Preferences prefs;
BLECharacteristic *stateChar = nullptr;
bool clientConnected = false;
volatile bool dirty = true;        // hay que notificar a la app
String pendingCmd;                 // comando recibido, se procesa en loop()
portMUX_TYPE cmdMux = portMUX_INITIALIZER_UNLOCKED;

unsigned long lastRead = 0, lastNotify = 0;

// ---------- Lógica ----------
uint8_t autoSpeed(float t) {
  if (isnan(t) || t < st.autoMin) return 0;
  if (t >= st.autoMax) return 3;
  float step = (st.autoMax - st.autoMin) / 3.0;
  return 1 + (uint8_t)((t - st.autoMin) / step);
}

void applyOutputs() {
  uint8_t s = 0;
  if (st.power) {
    s = st.autoMode ? autoSpeed(st.temp) : st.manualSpeed;
    if (st.night && s > 1) s = 1;
    if (st.turbo) s = 3;
  }
  st.speed = s;
  uint8_t duty = (st.power && st.turbo) ? DUTY_TURBO : DUTY[s];
  ledcWrite(PIN_MOTOR, duty);

  uint8_t r = (st.color >> 16) & 0xFF, g = (st.color >> 8) & 0xFF, b = st.color & 0xFF;
  uint8_t bright = (!st.power || !st.led) ? 0 : (st.night ? 40 : 255);
#ifdef LED_WS2812
  strip.setBrightness(bright);
  for (int i = 0; i < NUM_LEDS; i++) strip.setPixelColor(i, strip.Color(r, g, b));
  strip.show();
#endif
#ifdef LED_RGB_ANALOG
  ledcWrite(PIN_R, r * bright / 255);
  ledcWrite(PIN_G, g * bright / 255);
  ledcWrite(PIN_B, b * bright / 255);
#endif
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
  char buf[120];
  char temp[8];
  if (isnan(st.temp)) strcpy(temp, "nan"); else dtostrf(st.temp, 0, 1, temp);
  snprintf(buf, sizeof(buf), "t=%s;h=%d;p=%d;m=%c;s=%d;c=%06lX;l=%d;n=%d;x=%d;a=%d-%d",
           temp, (int)st.hum, st.power, st.autoMode ? 'A' : 'M', st.speed,
           (unsigned long)st.color, st.led, st.night, st.turbo, st.autoMin, st.autoMax);
  return String(buf);
}

void readSensor() {
#ifdef SENSOR_DHT11
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t)) st.temp = t;
  if (!isnan(h)) st.hum = h;
#endif
#ifdef SENSOR_LM35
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
    delay(200);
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

  ledcAttach(PIN_MOTOR, 20000, 8);   // 20 kHz: el motor no zumba
#ifdef LED_RGB_ANALOG
  ledcAttach(PIN_R, 5000, 8);
  ledcAttach(PIN_G, 5000, 8);
  ledcAttach(PIN_B, 5000, 8);
#endif
#ifdef LED_WS2812
  strip.begin();
#endif
#ifdef SENSOR_DHT11
  dht.begin();
#endif
#ifdef SENSOR_LM35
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
  adv->addServiceUUID(SERVICE_UUID);   // va en la respuesta de escaneo si no cabe en el anuncio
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

  unsigned long now = millis();
  if (now - lastRead >= 2000) {      // el DHT11 no da lecturas más rápido que cada ~1 s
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
  delay(10);
}
