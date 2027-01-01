# SmartFarm ESP8266 firmware

The NodeMCU reads a soil probe and a DHT11, updates an OLED, and drives a relay. Its built-in HTTP page provides local setup and pump controls. MQTT carries measurements and the relay command to the cloud. The firmware does not subscribe to pump commands.

## Wiring and startup

![SmartFarm wiring with a NodeMCU, a resistive probe, an OLED, a DHT11 and an active-high relay](smartfarm-wiring.svg)

Follow the pin labels. The diagram simplifies the breadboard layout and shows the pump unplugged for setup.

- **Sensors and display.** The soil interface uses white for VCC and grey for GND. The DHT11 uses white for VCC and black for GND. Both connect to the NodeMCU pins marked 3V and G. The OLED uses red for 3V and green for G. The soil interface's digital output (DO) is unused.
- **White USB supply lead.** On this prototype, the **blue core connects to the outer red rail (+)** and the **red core connects to the inner blue rail (−)**. Water flowed after we corrected these connections. Verify polarity before using a different cable. Wire colours vary.
- **Relay control.** D5 connects to S through a grey wire. The orange jumper links G to the inner blue rail. The relay's white (+) and black (−) leads connect to the red and blue rails respectively.
- **Pump socket.** A purple wire runs from the red rail to COM. A separate grey wire connects NO to the socket's red lead. The green wire connects the blue rail to the socket's black lead. NC is unused. The pump was unplugged during the earlier bench tests.

| Module | NodeMCU pin | Notes |
| --- | --- | --- |
| Soil probe interface | A0 | Analogue output, within the board's A0 input range |
| DHT11 | D6 / GPIO12 | Data |
| SSD1306 OLED | D1 / GPIO5, D2 / GPIO4 | SCL, SDA respectively. 128 × 64, I²C |
| Relay | D5 / GPIO14 | Active high on the tested module |
| Optional reservoir switch | D7 / GPIO13 | Disabled by default. Closed to ground means water available |

Disconnect power before wiring. Keep the pump's independent USB supply disconnected during setup, calibration and restart checks. Verify relay polarity against the hardware before connecting the pump. The displayed pump state shows the relay command. It cannot verify water flow.

Every boot selects **Manual / Off**, even if Automatic or Schedule was previously saved. Valid EEPROM settings retain network details, polarity, calibration, thresholds and schedule. The controller uses 35% and 55% as initial thresholds on a new board. Calibrate each probe before choosing thresholds. A dry probe in air may read 0%.

## Build

Run these commands from the repository root. The tested toolchain is Arduino CLI 1.6.0 and ESP8266 Arduino Core 3.1.2. The same sketch opens in Arduino IDE as `firmware/irrigation/irrigation.ino` with **NodeMCU 1.0 (ESP-12E Module)** selected.

```sh
arduino-cli core update-index --additional-urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core install esp8266:esp8266@3.1.2 --additional-urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli lib install "Adafruit BusIO@1.17.4" "Adafruit GFX Library@1.13.0" "Adafruit SSD1306@2.5.17"
arduino-cli lib install "Adafruit Unified Sensor@1.1.15" "DHT sensor library@1.4.7" "PubSubClient@2.8"
arduino-cli compile --clean --fqbn esp8266:esp8266:nodemcuv2 firmware/irrigation
```

Compilation alone does not write to a device. With no local header, the firmware can use existing Wi-Fi settings, but the setup hotspot, MQTT and over-the-air updates are disabled.

## Configure a board

1. Copy [local.example.h](irrigation/local.example.h) to `firmware/irrigation/local.h`. Edit **only** the ignored copy. Set `SETUP_AP_PASSWORD` to a unique password of 12–63 printable ASCII characters for first-time setup. Leave `OTA_PASSWORD` empty unless specifically enabling network updates. OTA runs only on a connected station with a separate password of at least 12 characters.
2. For cloud telemetry, set `MQTT_BROKER_IP` to the broker's IPv4 address. Leave it empty for local operation. Set `MQTT_USERNAME` and `MQTT_PASSWORD` only when required. The lab uses plain MQTT on port 1883, topic `iot`. Use a restricted lab network and never reuse personal passwords. Keep configured binaries, flash backups and serial logs private.
3. Repeat the clean compile above after creating or changing the local header. When deliberately updating a board via Arduino IDE, select its serial port and preserve EEPROM by using **Only Sketch** as the erase setting. Avoid a full flash erase on a calibrated board.
4. On first boot or after a failed Wi-Fi connection, join **ESP-Irrigation** with the setup password. Open the IP shown on the OLED in a browser using HTTP. Enter a 2.4 GHz Wi-Fi network and password on the board page and save. The board restarts. If setup mode is disabled and no saved network is available, the board stays offline until rebuilt with a setup password.
5. Rejoin the board's LAN, verify **Manual / Off**, then use the new OLED address for the dashboard. The board's HTTP controls are unauthenticated. Keep them on a trusted network. Do not expose them to the Internet.
6. Calibrate the dry and wet points separately. Wait for stable readings, keep the probe connector dry and check that the percentage rises when the electrodes are damp. The probe reports a relative scale rather than volumetric soil water content.

The serial monitor uses **115200 baud**. With MQTT configured, the board logs its runtime ID (`ESP8266-` followed by six uppercase hexadecimal digits) on connection. Use this ID for the history service. The board publishes every 30 seconds when connected. Automatic mode checks moisture every 3 seconds. Schedule mode requires time synchronisation and uses UTC+8.

Keep the [static broker address](../cloud/lab5-mqtt/README.md) in the ignored `local.h`. With that address attached, stopping and starting the VM requires no firmware upload. If the broker address changes, update `MQTT_BROKER_IP`, rebuild and flash once, then update the desktop SSH profile's `host.txt`. The board does not queue readings while the VM is offline.

## Controller settings in 0.1.2

The controller stores the automatic restart interval in a 16-bit field. The board page and desktop dashboard accept whole seconds from 0 to 65,535. An invalid interval leaves the previous settings intact.

Keep the pump USB cable unplugged when changing relay polarity. Select Manual, stop the pump and save the mode first. The controller applies the new Off level immediately when the polarity changes. Verify the relay with the pump disconnected. The board cannot detect whether the USB cable is plugged in.

## Offline startup checks

Run these checks from the repository root with a C++17 compiler.

```sh
g++ -std=c++17 -Ifirmware/tests firmware/tests/boot.cpp -o firmware/boot-test
./firmware/boot-test
```

The test uses mock GPIO, EEPROM and clock functions. It covers 15 simulated startups, including both relay polarities, blank or invalid settings and restarts after explicit mode changes. It also checks cooldown limits and polarity changes without operating hardware.
