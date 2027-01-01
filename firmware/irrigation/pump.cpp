#include "pump.h"
#include "sensor.h"

static bool     s_on = false;
static uint32_t s_startMs = 0;
static uint32_t s_stopMs = 0;
static uint8_t  s_fault = FLT_NONE;
static char     s_reason[16] = "";
static uint32_t s_lastBlockLog = 0;
static uint32_t s_autoPauseUntil = 0;

static inline void relayWrite(bool on) {
  bool level = g_cfg.relayActiveLow ? !on : on;
  digitalWrite(PIN_RELAY, level ? HIGH : LOW);
}

bool pumpSetPolarity(bool activeLow, uint8_t nextMode) {
  if (g_cfg.relayActiveLow == activeLow) return true;
  if (s_on || g_cfg.mode != MODE_MANUAL || nextMode != MODE_MANUAL) return false;
  g_cfg.relayActiveLow = activeLow;
  relayWrite(false);
  return true;
}

void pumpInit() {
  s_on = false;
  relayWrite(false);  /* 先预置关闭电平，再把引脚切为输出 */
  pinMode(PIN_RELAY, OUTPUT);
  s_stopMs = millis() - (uint32_t)g_cfg.minGapSec * 1000UL;  /* 上电不冷却 */
}

static bool startInternal(const char* why, bool ignoreGap) {
  if (s_on) return true;

  if (!levelOk()) {
    s_fault = FLT_NO_WATER;
    Serial.println("[PUMP] blocked: no water");
    return false;
  }
  uint32_t gap = (uint32_t)g_cfg.minGapSec * 1000UL;
  if (!ignoreGap && millis() - s_stopMs < gap) {
    uint32_t left = (gap - (millis() - s_stopMs)) / 1000UL;
    if (millis() - s_lastBlockLog > 30000) {      /* 日志限流，避免刷爆串口 */
      s_lastBlockLog = millis();
      Serial.printf("[PUMP] blocked: cooldown %lus left\n", (unsigned long)left);
    }
    return false;
  }

  s_on      = true;
  s_startMs = millis();
  s_fault   = FLT_NONE;
  snprintf(s_reason, sizeof(s_reason), "%s", why ? why : "");
  relayWrite(true);
  Serial.printf("[PUMP] ON  (%s)\n", s_reason);
  return true;
}

bool pumpStart(const char* why)      { return startInternal(why, false); }
bool pumpStartForce(const char* why) { return startInternal(why, true);  }

void pumpStop() {
  if (!s_on) return;
  s_on     = false;
  s_stopMs = millis();
  relayWrite(false);
  Serial.printf("[PUMP] OFF (ran %lus)\n", (unsigned long)((s_stopMs - s_startMs) / 1000UL));
}

void pumpTick() {
  if (!s_on) return;

  /* 1) 缺水立即断 */
  if (!levelOk()) {
    s_fault = FLT_NO_WATER;
    pumpStop();
    return;
  }
  /* 2) 超时保护 */
  if (pumpRunSec() >= g_cfg.maxRunSec) {
    s_fault = FLT_TIMEOUT;
    pumpStop();
    return;
  }
}

bool     pumpOn()      { return s_on; }
uint32_t pumpRunSec()  { return s_on ? (millis() - s_startMs) / 1000UL : 0; }
uint32_t pumpOffSec()  { return s_on ? 0 : (millis() - s_stopMs) / 1000UL; }
uint8_t  pumpFault()   { return s_fault; }
const char* pumpReason(){ return s_reason; }
void     pumpClearFault(){ s_fault = FLT_NONE; }

void pumpSetAutoPause(uint32_t ms) { s_autoPauseUntil = millis() + ms; }
bool pumpAutoPaused() { return (int32_t)(s_autoPauseUntil - millis()) > 0; }
uint32_t pumpAutoPauseLeftSec() {
  int32_t left = (int32_t)(s_autoPauseUntil - millis());
  return left > 0 ? (uint32_t)(left / 1000) : 0;
}
uint32_t pumpCooldownLeftSec() {
  if (s_on) return 0;
  uint32_t gap = (uint32_t)g_cfg.minGapSec * 1000UL;
  uint32_t elapsed = millis() - s_stopMs;
  if (elapsed >= gap) return 0;
  return (gap - elapsed) / 1000UL;
}
