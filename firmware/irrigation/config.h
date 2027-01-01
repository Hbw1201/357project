/*
 * 基于 ESP8266 的自动灌溉系统 —— 全局配置
 * 目标板：ESP-12E 开发板（NodeMCU 1.0 同类，4MB Flash）
 * 串口：115200 8-N-1
 */
#pragma once
#include <Arduino.h>

#define FW_NAME    "ESP8266 Auto Irrigation"
#define FW_VERSION "0.1.2"
#define HOSTNAME   "irrigation"

/* ---------------- 引脚定义（板子丝印 -> ESP8266 GPIO） ----------------
 *  D5  GPIO14  继电器 IN（水泵）
 *  D6  GPIO12  DHT11 DATA
 *  D7  GPIO13  水位浮球开关（可选，闭合到 GND = 有水）
 *  D1  GPIO5   OLED SCL
 *  D2  GPIO4   OLED SDA
 *  A0         土壤湿度模拟量
 *  D4  GPIO2   板载 LED（低电平点亮）
 */
#define PIN_RELAY  D5
#define PIN_DHT    D6
#define PIN_LEVEL  D7
#define PIN_SOIL   A0
#define PIN_LED    D4
#define OLED_SDA   D2
#define OLED_SCL   D1

#define CFG_MAGIC   0x49525234UL   /* "IRR4" */
#define CFG_NS      "irr"

/* ---------------- 默认参数（未配置时使用） ---------------- */
#define DEF_DRY_PCT      35    /* 低于该湿度开始浇 */
#define DEF_WET_PCT      55    /* 高于该湿度停止浇 */
#define DEF_MAX_RUN_SEC  600   /* 单次连续运行上限，防跑水 */
#define DEF_MIN_GAP_SEC  60    /* 两次启动最小间隔（手动开泵不受限） */
#define DEF_ADC_DRY      780   /* 空气中 ADC 读数（越干读数越大） */
#define DEF_ADC_WET      380   /* 水中 ADC 读数 */
#define DEF_SCHED_START  360   /* 06:00 */
#define DEF_SCHED_DUR    600   /* 10 分钟 */
#define DEF_USE_LEVEL    0     /* 默认不启用浮球（没接浮球时启用会一直判缺水） */
#define DEF_RELAY_ACTIVE_LOW 0 /* 本机继电器高电平吸合，低电平关泵 */

/* 运行模式 */
enum RunMode : uint8_t {
  MODE_AUTO = 0,   /* 湿度滞回自动：低于 dry 开泵，高于 wet 停泵 */
  MODE_SCHED = 1,  /* 每日定时 */
  MODE_MANUAL = 2  /* 仅网页手动 */
};

/* 持久化配置 */
struct Cfg {
  uint32_t magic;
  char     ssid[33];
  char     pass[65];
  uint16_t dryPct;
  uint16_t wetPct;
  uint16_t maxRunSec;
  uint16_t minGapSec;
  uint8_t  mode;
  uint8_t  useLevel;        /* 1 = 启用浮球缺水互锁 */
  uint8_t  relayActiveLow;  /* 1 = 低电平吸合（多数继电器模块） */
  uint16_t schedStartMin;   /* 当日 0 点起的分钟数 */
  uint16_t schedDurSec;
  uint16_t adcDry;
  uint16_t adcWet;
};

/* 全局对象 */
extern Cfg g_cfg;
