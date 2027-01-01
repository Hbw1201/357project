/*
 * 基于 ESP8266 的自动灌溉系统
 *   ESP-12E 开发板 + DHT11 + 电阻式土壤湿度探头 + SSD1306 OLED + 继电器水泵
 *
 * 上电仅手动、关泵。选用湿度自动后，低于干点阈值开泵，达到湿点阈值停泵。
 *       单次最长运行、两次启动间隔、缺水浮球、超时四重保护。
 */
#include "config.h"
#include "settings.h"
#include "sensor.h"
#include "dht11.h"
#include "display.h"
#include "pump.h"
#include "scheduler.h"
#include "netmgr.h"
#include "webui.h"
#include "mqtt_telemetry.h"

static uint32_t s_lastPrint = 0;

/* 湿度滞回自动控制（3 秒判断一次；手动暂停期间不动作） */
static void autoControl() {
  static uint32_t lastCheck = 0;
  if (g_cfg.mode != MODE_AUTO) return;
  if (pumpAutoPaused()) return;
  if (millis() - lastCheck < 3000) return;
  lastCheck = millis();

  uint16_t pct = soilPct();
  if (!pumpOn()) {
    if (pct < g_cfg.dryPct) pumpStart("auto");
  } else {
    if (pct >= g_cfg.wetPct) pumpStop();
  }
}

static void printStatus() {
  Serial.printf("[%s] soil=%u%% adc=%u  temp=%.1f hum=%.0f  pump=%s %lus  ip=%s\n",
                clockStr().c_str(), soilPct(), soilAdc(),
                dhtTempC(), dhtHumPct(),
                pumpOn() ? "ON " : "OFF", (unsigned long)pumpRunSec(),
                netIp().c_str());
}

void setup() {
  cfgLoad();
  pumpInit();

  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.printf("\n==== %s v%s ====\n", FW_NAME, FW_VERSION);

  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_LED, HIGH);          /* 低电平点亮，先灭 */

  Serial.printf("[CFG] dry=%u%% wet=%u%% max=%us gap=%us mode=%u level=%u\n",
                g_cfg.dryPct, g_cfg.wetPct, g_cfg.maxRunSec, g_cfg.minGapSec,
                g_cfg.mode, g_cfg.useLevel);

  sensorInit();
  dhtInit();
  oledInit();
  netInit();
  webInit();
  schedInit();
  mqttTelemetryInit();

  digitalWrite(PIN_LED, LOW);           /* 初始化完成常亮 */
  Serial.println("[BOOT] ready");
}

void loop() {
  sensorTick();
  dhtTick();
  webTick();
  netTick();
  schedTick();
  autoControl();
  pumpTick();
  oledTick();
  mqttTelemetryTick();

  /* 板载 LED 跟随水泵状态 */
  digitalWrite(PIN_LED, pumpOn() ? LOW : HIGH);

  if (millis() - s_lastPrint > 2000) {
    s_lastPrint = millis();
    printStatus();
  }
  delay(2);
}
