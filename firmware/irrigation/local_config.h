#pragma once

// Keep credentials and deployment addresses outside the repository.
#if __has_include("local.h")
#include "local.h"
#endif

#ifndef SETUP_AP_PASSWORD
#define SETUP_AP_PASSWORD ""
#endif
#ifndef MQTT_BROKER_IP
#define MQTT_BROKER_IP ""
#endif
#ifndef MQTT_USERNAME
#define MQTT_USERNAME ""
#endif
#ifndef MQTT_PASSWORD
#define MQTT_PASSWORD ""
#endif
#ifndef OTA_PASSWORD
#define OTA_PASSWORD ""
#endif

// Literal sizes include the trailing NUL. Never fall back to an open hotspot.
static_assert(sizeof(SETUP_AP_PASSWORD) == 1 ||
              (sizeof(SETUP_AP_PASSWORD) >= 13 && sizeof(SETUP_AP_PASSWORD) <= 64),
              "Set a 12-63 character setup password or leave the AP disabled");
static_assert(sizeof(OTA_PASSWORD) == 1 || sizeof(OTA_PASSWORD) >= 13,
              "Set a separate OTA password of at least 12 characters or disable OTA");
