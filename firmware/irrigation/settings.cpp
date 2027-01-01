#include "settings.h"
#include <EEPROM.h>
#include <string.h>

Cfg g_cfg;

#define EE_SIZE 512
#define EE_ADDR 0

bool parseGapSeconds(const char* text, uint16_t& seconds) {
  if (!text || !*text) return false;
  uint32_t value = 0;
  for (; *text; ++text) {
    if (*text < '0' || *text > '9') return false;
    value = value * 10 + (*text - '0');
    if (value > UINT16_MAX) return false;
  }
  seconds = static_cast<uint16_t>(value);
  return true;
}

void cfgDefaults() {
  memset(&g_cfg, 0, sizeof(g_cfg));
  g_cfg.magic        = CFG_MAGIC;
  g_cfg.ssid[0]      = 0;
  g_cfg.pass[0]      = 0;
  g_cfg.dryPct       = DEF_DRY_PCT;
  g_cfg.wetPct       = DEF_WET_PCT;
  g_cfg.maxRunSec    = DEF_MAX_RUN_SEC;
  g_cfg.minGapSec    = DEF_MIN_GAP_SEC;
  g_cfg.mode         = MODE_MANUAL;
  g_cfg.useLevel     = DEF_USE_LEVEL;
  g_cfg.relayActiveLow = DEF_RELAY_ACTIVE_LOW;
  g_cfg.schedStartMin  = DEF_SCHED_START;
  g_cfg.schedDurSec    = DEF_SCHED_DUR;
  g_cfg.adcDry       = DEF_ADC_DRY;
  g_cfg.adcWet       = DEF_ADC_WET;
}

bool cfgLoad() {
  EEPROM.begin(EE_SIZE);
  Cfg tmp;
  memset(&tmp, 0, sizeof(tmp));
  EEPROM.get(EE_ADDR, tmp);

  bool ok = (tmp.magic == CFG_MAGIC);
  if (ok) {
    g_cfg = tmp;
  } else {
    cfgDefaults();
  }

  /* 每次启动都要重新选择自动或定时。启动时不改写已保存的配置。 */
  g_cfg.mode = MODE_MANUAL;

  /* 参数越界兜底 */
  if (g_cfg.wetPct <= g_cfg.dryPct) g_cfg.wetPct = g_cfg.dryPct + 5;
  if (g_cfg.maxRunSec > 3600)       g_cfg.maxRunSec = 3600;
  if (g_cfg.maxRunSec < 5)          g_cfg.maxRunSec = 5;
  if (g_cfg.schedStartMin > 1439)   g_cfg.schedStartMin = 0;
  if (g_cfg.relayActiveLow > 1)     g_cfg.relayActiveLow = DEF_RELAY_ACTIVE_LOW;
  if (g_cfg.useLevel > 1)           g_cfg.useLevel = 1;
  return ok;
}

void cfgSave() {
  EEPROM.put(EE_ADDR, g_cfg);
  EEPROM.commit();
}

void cfgReset() {
  cfgDefaults();
  cfgSave();
}
