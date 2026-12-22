#include "sensor.h"
#include "settings.h"

#define SAMPLE_MS   200
#define SAMPLE_N    8

static uint32_t s_last = 0;
static uint16_t s_buf[SAMPLE_N];
static uint8_t  s_idx = 0;
static uint32_t s_sum = 0;
static uint16_t s_fill = 0;

void sensorInit() {
  pinMode(PIN_LEVEL, INPUT_PULLUP);
  analogRead(PIN_SOIL);            /* 丢弃第一次读数 */
}

void sensorTick() {
  if (millis() - s_last < SAMPLE_MS) return;
  s_last = millis();

  uint16_t v = analogRead(PIN_SOIL);
  if (s_fill < SAMPLE_N) {
    s_buf[s_idx] = v;
    s_sum += v;
    s_fill++;
  } else {
    s_sum -= s_buf[s_idx];
    s_buf[s_idx] = v;
    s_sum += v;
  }
  s_idx = (s_idx + 1) % SAMPLE_N;
}

uint16_t soilAdc() {
  if (s_fill == 0) return 0;
  return (uint16_t)(s_sum / s_fill);
}

uint16_t soilPct() {
  /* 电容式土壤传感器：越干 ADC 越大，故 dry 对应 0% */
  int32_t v = (int32_t)soilAdc();
  int32_t lo = (int32_t)g_cfg.adcDry;   /* 0%   */
  int32_t hi = (int32_t)g_cfg.adcWet;   /* 100% */
  if (lo == hi) return 0;
  int32_t pct = (v - lo) * 100 / (hi - lo);
  if (pct < 0)   pct = 0;
  if (pct > 100) pct = 100;
  return (uint16_t)pct;
}

bool levelOk() {
  if (!g_cfg.useLevel) return true;
  return digitalRead(PIN_LEVEL) == LOW;   /* 浮球闭合到 GND = 有水 */
}

void sensorCalibrateDry() {
  g_cfg.adcDry = soilAdc();
  if (g_cfg.adcDry <= g_cfg.adcWet + 20) g_cfg.adcDry = g_cfg.adcWet + 20;
  cfgSave();
}

void sensorCalibrateWet() {
  g_cfg.adcWet = soilAdc();
  if (g_cfg.adcWet >= g_cfg.adcDry - 20) g_cfg.adcWet = g_cfg.adcDry - 20;
  if (g_cfg.adcWet < 1) g_cfg.adcWet = 1;
  cfgSave();
}
