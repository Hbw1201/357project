#include "scheduler.h"
#include "pump.h"
#include <time.h>

static int      s_lastDay = -1;
static uint32_t s_schedStartMs = 0;

void schedInit() {
  configTime(8 * 3600, 0, "ntp.aliyun.com", "cn.pool.ntp.org", "pool.ntp.org");
}

bool timeSynced() {
  return time(nullptr) > 1700000000L;   /* 2023-11 之后视为已对时 */
}

void schedTick() {
  if (!timeSynced()) return;

  time_t now = time(nullptr);
  struct tm tmNow;
  localtime_r(&now, &tmNow);
  int minuteOfDay = tmNow.tm_hour * 60 + tmNow.tm_min;

  if (g_cfg.mode == MODE_SCHED) {
    if (minuteOfDay == (int)g_cfg.schedStartMin && tmNow.tm_mday != s_lastDay) {
      s_lastDay = tmNow.tm_mday;
      if (pumpStart("schedule")) s_schedStartMs = millis();
    }
    /* 定时时长到点停 */
    if (pumpOn() && s_schedStartMs &&
        (millis() - s_schedStartMs) / 1000UL >= g_cfg.schedDurSec) {
      pumpStop();
    }
  }
}

String clockStr() {
  if (!timeSynced()) return String("--:--:--");
  time_t now = time(nullptr);
  struct tm tmNow;
  localtime_r(&now, &tmNow);
  char b[12];
  snprintf(b, sizeof(b), "%02d:%02d:%02d", tmNow.tm_hour, tmNow.tm_min, tmNow.tm_sec);
  return String(b);
}

uint32_t uptimeSec() { return millis() / 1000UL; }
