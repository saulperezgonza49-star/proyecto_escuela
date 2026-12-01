/*
 * Venti marg — CAPTURAR CÓDIGOS DEL CONTROL REMOTO (versión B)
 *
 * 1. Elige abajo RF o IR (la prueba de la cámara del celular te dice cuál es:
 *    si ves parpadear la punta del control en la cámara, es IR).
 * 2. Conecta el receptor al ESP32 (ver firmware/README.md) y sube este programa.
 * 3. Abre el Monitor Serie a 115200 baudios.
 * 4. Aprieta UNO POR UNO los botones del control, cerca del receptor.
 * 5. Copia cada línea "{...}" que aparece en el botón correspondiente de
 *    venti_marg_esp32/config.h (CODE_POWER, CODE_SPEED, CODE_LIGHT, etc.).
 *
 * Si un botón muestra códigos distintos cada vez que lo aprietas, apriétalo varias
 * veces y usa el que más se repite.
 *
 * Librerías: RF -> "rc-switch" de sui77 · IR -> "IRremoteESP8266" de crankyoldgit
 */

#define CAPTURAR_RF
// #define CAPTURAR_IR

const int PIN_RX = 35;  // DATA del receptor RF (XY-MK-5V) o salida del VS1838B

#if defined(CAPTURAR_RF)
  #include <RCSwitch.h>
  RCSwitch rf;
#else
  #include <IRremoteESP8266.h>
  #include <IRrecv.h>
  #include <IRutils.h>
  IRrecv irrecv(PIN_RX, 1024, 50, true);
  decode_results results;
#endif

void setup() {
  Serial.begin(115200);
  delay(500);
#if defined(CAPTURAR_RF)
  rf.enableReceive(digitalPinToInterrupt(PIN_RX));
  Serial.println("Capturando control RF 433 MHz. Aprieta los botones uno por uno…");
#else
  irrecv.enableIRIn();
  Serial.println("Capturando control infrarrojo. Apunta el control al receptor y aprieta los botones…");
#endif
}

void loop() {
#if defined(CAPTURAR_RF)
  if (rf.available()) {
    unsigned long value = rf.getReceivedValue();
    if (value != 0) {
      Serial.printf("RF  valor=%lu  bits=%u  protocolo=%u  pulso=%uus   ->   {0x%lX, %u, %u, %u}\n",
                    value, rf.getReceivedBitlength(), rf.getReceivedProtocol(), rf.getReceivedDelay(),
                    value, rf.getReceivedBitlength(), rf.getReceivedProtocol(), rf.getReceivedDelay());
    } else {
      Serial.println("RF  señal no reconocida (acerca más el control)");
    }
    rf.resetAvailable();
  }
#else
  if (irrecv.decode(&results)) {
    if (results.repeat) {
      // Repetición por mantener apretado: se ignora.
    } else if (results.decode_type == decode_type_t::UNKNOWN) {
      Serial.println("IR  protocolo desconocido; intenta de nuevo más cerca o revisa el receptor");
    } else {
      Serial.printf("IR  %s  bits=%u   ->   {0x%llX, %u, %d, 0}\n",
                    typeToString(results.decode_type).c_str(), results.bits,
                    (unsigned long long)results.value, results.bits, (int)results.decode_type);
    }
    irrecv.resume();
  }
#endif
}
