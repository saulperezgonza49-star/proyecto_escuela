// Estado compartido entre el programa principal y los módulos de salida.
#pragma once
#include <Arduino.h>

struct FanState {
  float temp = NAN;
  float hum = -1;
  bool power = true;
  bool autoMode = true;
  uint8_t manualSpeed = 2;
  uint8_t speed = 0;  // velocidad aplicada en este momento (0-3)
  uint32_t color = 0x2EC4FF;
  bool led = true;
  bool night = false;
  bool turbo = false;
  uint8_t autoMin = 26;
  uint8_t autoMax = 32;
};

extern FanState st;
extern volatile bool dirty;  // hay que notificar a la app
void saveSettings();
void applyOutputs();
