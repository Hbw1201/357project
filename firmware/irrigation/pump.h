#pragma once
#include "config.h"

enum PumpFault : uint8_t {
  FLT_NONE = 0,
  FLT_NO_WATER = 1,
  FLT_TIMEOUT = 2
};

void   pumpInit();
bool   pumpSetPolarity(bool activeLow, uint8_t nextMode);
void   pumpTick();                 /* 在 loop 中调用，负责缺水与超时保护 */
bool   pumpStart(const char* why);      /* false = 被安全策略拒绝（含冷却） */
bool   pumpStartForce(const char* why); /* 手动：跳过冷却，其余保护照旧 */
void   pumpStop();
bool   pumpOn();
uint32_t pumpRunSec();
uint32_t pumpOffSec();
uint8_t pumpFault();
const char* pumpReason();
void   pumpClearFault();

void   pumpSetAutoPause(uint32_t ms);   /* 手动关泵后暂停自动，防止立刻自己开 */
bool   pumpAutoPaused();
uint32_t pumpAutoPauseLeftSec();
uint32_t pumpCooldownLeftSec();         /* 冷却剩余秒数，0 表示可以启动 */
