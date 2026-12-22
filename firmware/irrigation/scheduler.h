#pragma once
#include "config.h"

void schedInit();
void schedTick();            /* 处理每日定时启动 */
bool timeSynced();
String clockStr();           /* "HH:MM:SS"，未对时返回 "--:--:--" */
uint32_t uptimeSec();
