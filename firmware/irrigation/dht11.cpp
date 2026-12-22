#include "dht11.h"
#include <DHT.h>

static DHT      s_dht(PIN_DHT, DHT11);
static uint32_t s_last = 0;
static float    s_t = NAN, s_h = NAN;
static bool     s_ok = false;

void dhtInit() {
  s_dht.begin();
}

void dhtTick() {
  if (millis() - s_last < 2500) return;   /* DHT11 采样间隔 ≥ 1s，这里放宽到 2.5s */
  s_last = millis();

  float t = s_dht.readTemperature();
  float h = s_dht.readHumidity();
  if (!isnan(t) && !isnan(h) && t > -40 && t < 80 && h >= 0 && h <= 100) {
    s_t  = t;
    s_h  = h;
    s_ok = true;
  } else if (millis() > 30000) {
    s_ok = false;                          /* 上电 30s 后仍读不到才判故障 */
  }
}

bool  dhtValid()  { return s_ok; }
float dhtTempC()  { return s_t; }
float dhtHumPct() { return s_h; }
