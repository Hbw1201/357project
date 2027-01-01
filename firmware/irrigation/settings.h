#pragma once
#include "config.h"

void cfgDefaults();
bool parseGapSeconds(const char* text, uint16_t& seconds);
bool cfgLoad();      /* 仅在内存加载配置或默认值，启动模式始终为手动 */
void cfgSave();
void cfgReset();     /* 恢复出厂，不自动重启 */
