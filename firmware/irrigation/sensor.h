#pragma once
#include "config.h"

void  sensorInit();
void  sensorTick();          /* 每 200ms 采样一次，内部滑动平均 */

uint16_t soilAdc();          /* 平滑后的 ADC 原始值 */
uint16_t soilPct();          /* 0~100，已按标定换算 */
bool  levelOk();             /* 水位正常（有足够水） */

void  sensorCalibrateDry();  /* 当前空气读数记为“干点” */
void  sensorCalibrateWet();  /* 当前水中读数记为“湿点” */
