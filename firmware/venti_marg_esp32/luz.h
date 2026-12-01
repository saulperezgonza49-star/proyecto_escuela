// Luz: tira WS2812, tira RGB común o ninguna.
// (LUZ_CONTROL_REMOTO está en control_remoto.h porque usa el control del ventilador.)
#pragma once
#include "config.h"
#include "estado.h"
#include "pwm_compat.h"

#if defined(LUZ_WS2812)
  #include <Adafruit_NeoPixel.h>
  Adafruit_NeoPixel strip(NUM_LEDS, PIN_LED, NEO_GRB + NEO_KHZ800);
  #define FEATURES "lc"
#elif defined(LUZ_RGB)
  const uint8_t R_CH = 1, G_CH = 2, B_CH = 3;
  #define FEATURES "lc"
#elif defined(LUZ_CONTROL_REMOTO)
  #define FEATURES "l"
#else
  #define FEATURES ""
#endif

#if !defined(LUZ_CONTROL_REMOTO)
inline void ledBegin() {
#if defined(LUZ_WS2812)
  strip.begin();
  strip.show();
#elif defined(LUZ_RGB)
  pwmAttach(PIN_R, 5000, 8, R_CH);
  pwmAttach(PIN_G, 5000, 8, G_CH);
  pwmAttach(PIN_B, 5000, 8, B_CH);
#endif
}

inline void ledApply() {
  uint8_t r = (st.color >> 16) & 0xFF, g = (st.color >> 8) & 0xFF, b = st.color & 0xFF;
  uint8_t bright = (!st.power || !st.led) ? 0 : (st.night ? 40 : 255);
#if defined(LUZ_WS2812)
  strip.setBrightness(bright);
  for (int i = 0; i < NUM_LEDS; i++) strip.setPixelColor(i, strip.Color(r, g, b));
  strip.show();
#elif defined(LUZ_RGB)
  pwmWrite(PIN_R, R_CH, r * bright / 255);
  pwmWrite(PIN_G, G_CH, g * bright / 255);
  pwmWrite(PIN_B, B_CH, b * bright / 255);
#else
  (void)r; (void)g; (void)b; (void)bright;
#endif
}
#endif
