// Versión A: motor DC por PWM a través de un MOSFET o driver.
#pragma once
#include "config.h"
#include "estado.h"
#include "pwm_compat.h"

const uint8_t MOTOR_CH = 0;

inline void motorBegin() {
  pwmAttach(PIN_MOTOR, 20000, 8, MOTOR_CH);  // 20 kHz: el motor no zumba
  pwmWrite(PIN_MOTOR, MOTOR_CH, 0);
}

inline void motorApply() {
  uint8_t duty = (st.power && st.turbo) ? 255 : DUTY[st.speed];
  pwmWrite(PIN_MOTOR, MOTOR_CH, duty);
}

inline void motorLoop() {}
