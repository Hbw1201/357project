#include "display.h"
#include "sensor.h"
#include "dht11.h"
#include "pump.h"
#include "scheduler.h"
#include "netmgr.h"

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

static Adafruit_SSD1306 s_oled(128, 64, &Wire, -1);
static bool     s_ready = false;
static uint32_t s_last  = 0;

void oledInit() {
  Wire.begin(OLED_SDA, OLED_SCL);
  Wire.setClock(400000);

  s_ready = s_oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!s_ready) s_ready = s_oled.begin(SSD1306_SWITCHCAPVCC, 0x3D);  /* 个别模组 0x3D */

  if (s_ready) {
    s_oled.clearDisplay();
    s_oled.setTextColor(SSD1306_WHITE);
    s_oled.setTextSize(1);
    s_oled.setCursor(0, 0);
    s_oled.println(F("irrigation booting"));
    s_oled.display();
  }
}

bool oledReady() { return s_ready; }

/* 反白条：白底黑字，左边主文字，右边可选副文字 */
static void bar(int y, const char* left, const char* right) {
  s_oled.fillRect(0, y, 128, 12, SSD1306_WHITE);
  s_oled.setTextColor(SSD1306_BLACK);
  s_oled.setTextSize(1);
  s_oled.setCursor(3, y + 2);
  s_oled.print(left);
  if (right && right[0]) {
    int w = (int)strlen(right) * 6;
    s_oled.setCursor(125 - w, y + 2);
    s_oled.print(right);
  }
  s_oled.setTextColor(SSD1306_WHITE);
}

void oledTick() {
  if (!s_ready) return;
  if (millis() - s_last < 400) return;
  s_last = millis();

  const char* modeTxt = (g_cfg.mode == MODE_AUTO) ? "AUTO"
                      : (g_cfg.mode == MODE_SCHED ? "SCHED" : "MANUAL");
  char buf[24];

  s_oled.clearDisplay();
  s_oled.setTextColor(SSD1306_WHITE);
  s_oled.setTextSize(1);

  /* ── 第 1 行：环境温湿度 ───────────────────────── */
  s_oled.setCursor(0, 0);
  if (dhtValid()) snprintf(buf, sizeof(buf), "TEMP %.1fC  HUM %.0f%%", dhtTempC(), dhtHumPct());
  else            snprintf(buf, sizeof(buf), "TEMP --.-C  HUM --%%");
  s_oled.print(buf);

  /* ── 第 2 行：土壤湿度，大字 ───────────────────── */
  s_oled.setTextSize(2);
  s_oled.setCursor(0, 10);
  snprintf(buf, sizeof(buf), "SOIL %3u%%", (unsigned)soilPct());
  s_oled.print(buf);

  /* ── 第 3 行：水泵状态（运行时整条反白） ───────── */
  s_oled.setTextSize(1);
  if (pumpOn()) {
    bar(28, "PUMP ON", modeTxt);
  } else {
    s_oled.setCursor(3, 30);
    s_oled.print("PUMP OFF");
    int w = (int)strlen(modeTxt) * 6;
    s_oled.setCursor(125 - w, 30);
    s_oled.print(modeTxt);
  }

  /* ── 第 4 行：运行状态 + 时间 ──────────────────── */
  const char* state = "READY";
  char stateBuf[16];
  uint32_t cool  = pumpCooldownLeftSec();
  uint32_t pause = pumpAutoPauseLeftSec();
  uint32_t up    = uptimeSec();

  if (pumpOn()) {
    snprintf(stateBuf, sizeof(stateBuf), "RUN %02lu:%02lu",
             (unsigned long)(up / 60UL), (unsigned long)(up % 60UL));
    state = stateBuf;
  } else if (pause) {
    snprintf(stateBuf, sizeof(stateBuf), "PAUSE %02lu:%02lu",
             (unsigned long)(pause / 60UL), (unsigned long)(pause % 60UL));
    state = stateBuf;
  } else if (cool) {
    snprintf(stateBuf, sizeof(stateBuf), "COOL %lus", (unsigned long)cool);
    state = stateBuf;
  }

  if (pumpFault() == FLT_NO_WATER) {
    bar(40, "! NO WATER", "CHECK");
  } else if (pumpFault() == FLT_TIMEOUT) {
    bar(40, "! TIMEOUT", "CHECK");
  } else {
    s_oled.setCursor(0, 42);
    s_oled.print(state);
    String clk = clockStr();
    s_oled.setCursor(125 - (int)clk.length() * 6, 42);
    s_oled.print(clk);
  }

  /* ── 第 5 行：网络 ────────────────────────────── */
  s_oled.setCursor(0, 54);
  if (netApMode()) {
    s_oled.print("AP ");
    s_oled.print(netIp());
  } else if (!netStaConnected()) {
    s_oled.print("WiFi offline");
  } else {
    String ip = netIp();
    s_oled.print(ip);
    if (ip.length() < 14) {
      int r = netRssi();
      snprintf(buf, sizeof(buf), "%ddB", r);
      s_oled.setCursor(125 - (int)strlen(buf) * 6, 54);
      s_oled.print(buf);
    }
  }

  s_oled.display();
}
