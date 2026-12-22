#pragma once
#include "config.h"

void netInit();
void netTick();              /* 处理 OTA、断线重连 */
bool netStaConnected();
bool netApMode();
String netIp();
int  netRssi();
