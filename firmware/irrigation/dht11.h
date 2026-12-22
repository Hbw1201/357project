#pragma once
#include "config.h"

void  dhtInit();
void  dhtTick();             /* 内部节流 ~2.5s 读一次 */
bool  dhtValid();            /* 最近一次读数是否有效 */
float dhtTempC();
float dhtHumPct();
