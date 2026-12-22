#pragma once
#include "config.h"

void oledInit();
void oledTick();             /* 约每 500ms 刷新一屏 */
bool oledReady();
