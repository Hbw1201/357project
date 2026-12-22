#pragma once
#include "local_config.h"

// Publish only. The broker cannot send commands to the pump.
#define MQTT_BROKER_PORT 1883
#define MQTT_TOPIC "iot"
#define MQTT_PUBLISH_MS 30000UL
#define MQTT_RETRY_MS   30000UL
