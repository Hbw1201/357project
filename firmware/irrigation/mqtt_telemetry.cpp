#include "mqtt_telemetry.h"
#include "mqtt_config.h"
#include "netmgr.h"
#include "sensor.h"
#include "dht11.h"
#include "pump.h"

#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <math.h>
#include <stdio.h>

static WiFiClient   s_transport;
static PubSubClient s_mqtt(s_transport);
static bool         s_enabled = false;
static uint32_t     s_lastAttempt = 0;
static uint32_t     s_lastPublish = 0;
static char         s_deviceId[24];

void mqttTelemetryInit() {
  IPAddress broker;
  if (!broker.fromString(MQTT_BROKER_IP) || broker[0] == 0 || broker[0] >= 224) {
    Serial.println("[MQTT] disabled: set MQTT_BROKER_IP to the VM external IPv4");
    return;
  }

  s_transport.setTimeout(500);     // ESP8266 TCP connect/write timeout, milliseconds.
  s_mqtt.setServer(broker, MQTT_BROKER_PORT);
  s_mqtt.setSocketTimeout(1);      // PubSubClient reads/CONNACK wait, seconds.
  s_mqtt.setKeepAlive(30);
  if (!s_mqtt.setBufferSize(256)) {
    Serial.println("[MQTT] disabled: buffer allocation failed");
    return;
  }

  snprintf(s_deviceId, sizeof(s_deviceId), "ESP8266-%06X", ESP.getChipId());
  s_lastAttempt = millis() - MQTT_RETRY_MS;
  s_lastPublish = millis();
  s_enabled = true;
}

void mqttTelemetryTick() {
  if (!s_enabled) return;
  if (!netStaConnected()) {
    if (s_transport.connected()) s_transport.stop(1);
    return;
  }

  uint32_t now = millis();
  if (!s_mqtt.connected()) {
    // No retry loop: defer new connections while watering and retry on a later tick.
    if (pumpOn() || now - s_lastAttempt < MQTT_RETRY_MS) return;
    s_lastAttempt = now;
    bool connected = MQTT_USERNAME[0]
      ? s_mqtt.connect(s_deviceId, MQTT_USERNAME, MQTT_PASSWORD)
      : s_mqtt.connect(s_deviceId);
    if (!connected) {
      Serial.printf("[MQTT] connection failed, state=%d\n", s_mqtt.state());
      return;
    }
    Serial.printf("[MQTT] connected as %s\n", s_deviceId);
  }

  if (!s_mqtt.loop()) return;
  now = millis();
  if (now - s_lastPublish < MQTT_PUBLISH_MS) return;
  s_lastPublish = now;             // Failed writes also wait before trying again.

  char temperature[16] = "null";
  char humidity[16] = "null";
  if (dhtValid()) {
    if (isfinite(dhtTempC())) snprintf(temperature, sizeof(temperature), "%.1f", dhtTempC());
    if (isfinite(dhtHumPct())) snprintf(humidity, sizeof(humidity), "%.1f", dhtHumPct());
  }

  char payload[192];
  int length = snprintf(payload, sizeof(payload),
    "{\"device_id\":\"%s\",\"soil_pct\":%u,\"temperature_c\":%s,"
    "\"humidity_pct\":%s,\"pump_on\":%s}",
    s_deviceId, soilPct(), temperature, humidity, pumpOn() ? "true" : "false");
  if (length < 0 || (size_t)length >= sizeof(payload)) {
    Serial.println("[MQTT] payload too large");
    return;
  }

  if (s_mqtt.publish(MQTT_TOPIC, payload, false)) {
    Serial.printf("[MQTT] published %s\n", payload);
  } else {
    Serial.println("[MQTT] publish failed");
  }
}
