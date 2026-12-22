#include "netmgr.h"
#include "local_config.h"

#include <ESP8266WiFi.h>
#include <ESP8266mDNS.h>
#include <ArduinoOTA.h>
#include <string.h>

static bool     s_ap = false;
static bool     s_ota = false;
static uint32_t s_retry = 0;

void netInit() {
  WiFi.persistent(false);
  WiFi.setSleepMode(WIFI_NONE_SLEEP);

  if (strlen(g_cfg.ssid) > 0) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(g_cfg.ssid, g_cfg.pass);
    Serial.print("[NET] connecting");
    uint32_t t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) {
      delay(200);
      Serial.print('.');
    }
    Serial.println();
  }

  if (WiFi.status() == WL_CONNECTED && strlen(g_cfg.ssid) > 0) {
    s_ap = false;
    Serial.printf("[NET] STA ok, IP %s, RSSI %d\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
    MDNS.begin(HOSTNAME);
    MDNS.addService("http", "tcp", 80);
  } else {
    if (SETUP_AP_PASSWORD[0]) {
      s_ap = WiFi.softAP("ESP-Irrigation", SETUP_AP_PASSWORD);
    }
    if (s_ap) {
      WiFi.mode(WIFI_AP);
      Serial.printf("[NET] AP mode, IP %s\n", WiFi.softAPIP().toString().c_str());
    } else {
      WiFi.mode(WIFI_OFF);
      Serial.println("[NET] offline: check SETUP_AP_PASSWORD in local.h");
    }
  }

  if (netStaConnected() && OTA_PASSWORD[0]) {
    ArduinoOTA.setHostname(HOSTNAME);
    ArduinoOTA.setPassword(OTA_PASSWORD);
    ArduinoOTA.onStart([]() { Serial.println("[OTA] start"); });
    ArduinoOTA.onEnd([]()   { Serial.println("\n[OTA] done"); });
    ArduinoOTA.onProgress([](unsigned int p, unsigned int total) {
      Serial.printf("[OTA] %u%%\r", p * 100 / total);
    });
    ArduinoOTA.onError([](ota_error_t e) { Serial.printf("[OTA] error %u\n", e); });
    ArduinoOTA.begin();
    s_ota = true;
  }
  s_retry = millis();
}

void netTick() {
  if (s_ota) ArduinoOTA.handle();
  if (netStaConnected()) MDNS.update();

  if (WiFi.getMode() == WIFI_STA && WiFi.status() != WL_CONNECTED && millis() - s_retry > 30000) {
    s_retry = millis();
    Serial.println("[NET] reconnect...");
    WiFi.reconnect();
  }
}

bool   netStaConnected() { return WiFi.status() == WL_CONNECTED; }
bool   netApMode()       { return s_ap; }
String netIp()           { return s_ap ? WiFi.softAPIP().toString() : WiFi.localIP().toString(); }
int    netRssi()         { return s_ap ? 0 : WiFi.RSSI(); }
