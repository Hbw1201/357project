// From firmware/: g++ -std=c++17 -Itests tests/boot.cpp -o boot-test
// Host only. Use the actual sketch, settings, pump and scheduler with no real I/O.
#include <cassert>
#include <cstddef>
#include <ctime>
#include "../irrigation/settings.cpp"
#include "../irrigation/pump.cpp"
#include "../irrigation/irrigation.ino"

static_assert(CFG_MAGIC == 0x49525234UL && offsetof(Cfg, ssid) == 4 &&
              offsetof(Cfg, pass) == 37 && offsetof(Cfg, adcDry) == 118 &&
              offsetof(Cfg, adcWet) == 120, "Existing EEPROM layout must remain readable");

// Simulate a synchronized clock at exactly the configured watering minute.
static time_t mockTime(time_t*) { return 1800000000; }
static void mockLocalTime(const time_t*, tm* t) {
  *t = {};
  t->tm_mday = 1;
  t->tm_hour = 20;
  t->tm_min = 41;
}
#define time mockTime
#define localtime_r mockLocalTime
#include "../irrigation/scheduler.cpp"
#undef localtime_r
#undef time

void sensorInit() {} void sensorTick() {}
void dhtInit() {} void dhtTick() {}
void oledInit() {} void oledTick() {}
void netInit() {} void netTick() {}
void webInit() {} void webTick() {}
void mqttTelemetryInit() {} void mqttTelemetryTick() {}
uint16_t soilPct() { return 0; }
uint16_t soilAdc() { return 1018; }
bool levelOk() { return true; }
float dhtTempC() { return 28; }
float dhtHumPct() { return 60; }
String netIp() { return ""; }

static int latch, off;
static bool enabled, armed;
static uint32_t bootMs;
void digitalWrite(int pin, int level) {
  if (pin != PIN_RELAY) return;
  assert(armed || level == off);
  latch = level;
}
void pinMode(int pin, int mode) {
  if (pin != PIN_RELAY) return;
  assert(mode == OUTPUT && latch == off && millis() == bootMs);
  enabled = true;
}

static void boot(const Cfg& saved, int offLevel) {
  EEPROM.stored = saved;
  EEPROM.commits = 0;
  off = offLevel;
  latch = -1;
  enabled = armed = false;
  bootMs = millis();
  setup();
  assert(enabled && g_cfg.mode == MODE_MANUAL && !pumpOn());
  assert(EEPROM.commits == 0);
  if (saved.magic == CFG_MAGIC) {
    assert(strcmp(g_cfg.ssid, saved.ssid) == 0 && strcmp(g_cfg.pass, saved.pass) == 0);
    assert(g_cfg.adcDry == 1018 && g_cfg.adcWet == 435);
    assert(g_cfg.dryPct == 20 && g_cfg.wetPct == 99);
    assert(g_cfg.maxRunSec == 600 && g_cfg.minGapSec == 60);
    assert(g_cfg.schedStartMin == 1241 && g_cfg.schedDurSec == 600);
  }
  for (int i = 0; i < 4; ++i) {
    delay(3000);
    loop();
    assert(!pumpOn() && latch == off);
  }
}

int main() {
  Cfg c{CFG_MAGIC, "test-net", "test-only", 20, 99, 600, 60,
        MODE_AUTO, 0, 0, 1241, 600, 1018, 435};
  for (int polarity : {0, 1}) {
    c.relayActiveLow = polarity;
    for (int mode : {0, 1, 2, 255}) {
      c.mode = mode;
      boot(c, polarity ? HIGH : LOW);
    }
  }
  c.relayActiveLow = 255;
  boot(c, LOW);
  Cfg corrupt = c;
  corrupt.magic ^= 1;
  corrupt.mode = MODE_AUTO;
  corrupt.relayActiveLow = 1;
  boot(corrupt, LOW);
  Cfg blank;
  memset(&blank, 0xff, sizeof(blank));
  boot(blank, LOW);
  cfgReset();
  assert(g_cfg.mode == MODE_MANUAL && g_cfg.relayActiveLow == 0);
  c.relayActiveLow = 0;
  c.mode = MODE_MANUAL;
  for (int mode : {MODE_AUTO, MODE_SCHED}) {
    boot(c, LOW);
    armed = true;
    g_cfg.mode = mode;
    cfgSave();
    delay(3000);
    loop();
    assert(pumpOn() && latch == HIGH);
    pumpStop();
    boot(EEPROM.stored, LOW);
  }
  uint16_t gap = 60;
  assert(parseGapSeconds("0", gap) && gap == 0);
  assert(parseGapSeconds("65535", gap) && gap == 65535);
  for (const char* invalid : {"65536", "86400", "4294967296", "-1", "", "1.5", "60s"}) {
    assert(!parseGapSeconds(invalid, gap) && gap == 65535);
  }

  // Configuration changes must not start a pump or bypass its cooldown.
  assert(!pumpSetPolarity(true, MODE_AUTO));
  g_cfg.mode = MODE_SCHED;
  assert(!pumpSetPolarity(true, MODE_MANUAL));
  assert(pumpSetPolarity(false, MODE_SCHED));  // no change
  g_cfg.mode = MODE_MANUAL;
  armed = true;
  assert(pumpStartForce("manual"));
  assert(!pumpSetPolarity(true, MODE_MANUAL));
  assert(pumpOn() && latch == HIGH && !g_cfg.relayActiveLow);
  pumpStop();
  assert(latch == LOW);
  armed = false;
  off = HIGH;
  assert(pumpSetPolarity(true, MODE_MANUAL));
  assert(!pumpOn() && latch == HIGH && g_cfg.relayActiveLow);
  assert(!pumpStart("auto"));
  off = LOW;
  assert(pumpSetPolarity(false, MODE_MANUAL));
  assert(!pumpOn() && latch == LOW && !g_cfg.relayActiveLow);
  assert(!pumpStart("auto"));
  puts("PASS: startup, settings, controls, cooldown bounds and relay polarity changes");
}
