![SmartFarm — Irrigation for shared urban gardens. CPC357, Universiti Sains Malaysia.](docs/assets/smartfarm.svg)

<p align="center">
  <a href="https://youtu.be/IvXvenrldNM"><strong>▶ Video</strong></a> ·
  <a href="#quick-start">Demo</a> ·
  <a href="#prototype">Hardware</a> ·
  <a href="#architecture">Design</a> ·
  <a href="#test-results">Tests</a> ·
  <a href="#setup">Setup</a>
</p>

**SmartFarm** helps garden volunteers decide when to water a shared planter. Check the moisture reading, start the pump and see how the reading changes. The ESP8266 controls watering locally. An optional Google Cloud archive keeps a history for the next volunteer.

[![Watch SmartFarm on YouTube — hardware setup, manual watering and cloud monitoring in 1 minute 36 seconds.](https://i.ytimg.com/vi/IvXvenrldNM/maxresdefault.jpg)](https://youtu.be/IvXvenrldNM)

<p align="center">
  <a href="https://youtu.be/IvXvenrldNM"><strong>▶ Watch on YouTube · 1:36</strong></a><br>
  <a href="https://youtu.be/IvXvenrldNM?t=0">0:00 Hardware</a> ·
  <a href="https://youtu.be/IvXvenrldNM?t=34">0:34 Watering</a> ·
  <a href="https://youtu.be/IvXvenrldNM?t=62">1:02 Cloud</a>
</p>

## Quick start

Replay a recorded test with **Python 3.11+**. The demo runs locally with the standard library. You can try it without a board, cloud account or credentials.

```sh
git clone https://github.com/Hbw1201/357project.git
cd 357project
python -I -B cloud/dashboard/open_dashboard.py --rehearsal
```

On Windows, you can also double-click **Rehearse Dashboard.cmd** in `cloud/dashboard`. Use `python3` if needed. Keep the terminal open and visit [the local demo](http://127.0.0.1:8357/?rehearsal=1) if the browser does not open.

[![SmartFarm dashboard in rehearsal mode, showing the recorded 50% moisture peak, 29°C air temperature, 30% humidity and the pump command set to Off.](docs/assets/dashboard.png)](cloud/dashboard/README.md#try-the-recorded-run)

**Select the first peak** on the chart. The sample received at 22:49:49 MYT shows 50% moisture, up from 0% after damp tissue touched the probe. Step through the remaining samples to watch it return to 0%. The controls are simulated. Press **Ctrl+C** in the terminal to stop the demo.

## Prototype

![Three prototype photographs showing the bench setup, the NodeMCU and relay on a breadboard, and a pump connected by tubing to a cup with two sponges.](docs/assets/prototype.jpg)

A small pump moves water from the reservoir through a clear tube. Two sponges hold the probe in place for bench tests. The resistive probe measures moisture relative to its dry and wet calibration points. The DHT11 reads air temperature and humidity.

| Mode | When the pump runs |
| --- | --- |
| **Manual** | Start and stop from the local dashboard. The controller enforces a time limit. |
| **Automatic** | The board checks every 3 seconds. With factory settings, it starts below 35% and stops at or above 55%. |
| **Schedule** | After synchronising its clock, the board follows a daily start time and duration in Malaysia time (UTC+8). |

Every restart returns the controller to **Manual / Off**. The OLED and dashboard show the relay command. Confirm water flow at the tube.

[Wiring diagram](firmware/smartfarm-wiring.svg) · [Pin assignments](firmware/README.md#wiring-and-startup) · [Control loop](firmware/irrigation/irrigation.ino)

## Architecture

![The dashboard exchanges readings and commands with the ESP8266 over local HTTP. The board sends MQTT samples to Google Cloud every 30 seconds. The dashboard reads cloud history over SSH.](docs/assets/architecture.svg)

- **Live control.** The [desktop bridge](cloud/dashboard/board.py) polls the board about every 2.5 seconds and checks the reported state after a command. Local control still works during a cloud outage.
- **Cloud archive.** The [firmware](firmware/irrigation/mqtt_telemetry.cpp) publishes JSON to the MQTT topic `iot`. On the VM, Mosquitto forwards each sample to a [Python receiver](cloud/lab5-mqtt/Data_Ingest_Script.py), which stores the payload and receipt time in MongoDB under `smartfarm.iot`. The board accepts no MQTT commands.
- **History.** The [read-only API](cloud/dashboard/server.py) supplies 1, 6, 24 or 168 hours of readings over SSH. The live cards still show the board. Samples missed during outages cannot be recovered.

## Test results

**The manual test demonstrated water delivery.** The automatic test verified the relay command with the pump supply disconnected. A short relay cycle can fall entirely between two cloud samples.

| Test | Observation |
| --- | --- |
| [Manual watering](https://youtu.be/IvXvenrldNM?t=34) | Water reached the shredded tissue. With a 5-second limit, moisture rose from 0% to 67%, then reached 100% as the dashboard showed **Off** and a timeout alert. A later reading was 92%. |
| [Cloud monitoring](https://youtu.be/IvXvenrldNM?t=62) | In a separate session, all 15 readings showed 79% from 22:07:45 to 22:14:45 MYT. The last two arrived 30 seconds apart. |
| [Automatic relay](cloud/dashboard/evidence/relay-response-2026-12-25.md) | With thresholds set to 20% and 40%, the first **On** sample at 7% and the next **Off** sample at 49% were 3.199 seconds apart. [108 samples](cloud/dashboard/evidence/relay-response-2026-12-25.csv) |
| [VM restart](cloud/dashboard/evidence/vm-restart-2026-12-25.md) | After a full stop and start, the VM kept its static IP and the receiver resumed automatically. All three readings matched the local dashboard. [3 samples](cloud/dashboard/evidence/vm-restart-2026-12-25.csv) |
| [Damp tissue](cloud/dashboard/evidence/soil-response-2026-12-20.md) | The probe reading rose to 50% and returned to 0% with the pump supply disconnected. The demo replays these [12 samples](cloud/dashboard/evidence/soil-response-2026-12-20.csv). |

<details>
<summary><strong>View the relay and moisture traces</strong> · 25 and 20 December 2026</summary>

![Automatic test with the first On observation at 7% and the subsequent Off observation at 49%.](cloud/dashboard/evidence/relay-response-2026-12-25.svg)

![Damp-tissue test with a peak of 50% and a return to 0%.](cloud/dashboard/evidence/soil-response-2026-12-20.svg)

</details>

The 1 January 2027 recording shows manual watering (00:34–01:01) and cloud monitoring (01:02–01:36) in separate sessions. We used shredded tissue to simulate soil. We did not measure water volume, water savings or plant growth.

## Setup

The dashboard supports both firmware versions. The recorded tests used **0.1.1**. This repository contains **0.1.2**, which adds [checks for restart intervals and relay polarity](firmware/README.md#controller-settings-in-012). The team verified these changes with a host simulator and a NodeMCU build.

> [!IMPORTANT]
> Disconnect power before wiring. Keep the pump’s separate USB supply disconnected during setup, calibration and restart checks. Verify the relay polarity before connecting the pump. This prototype uses an active-high relay.

1. **[Wire the board](firmware/README.md).** Connect the probe to A0, DHT11 to D6, OLED to D1/D2 and relay to D5. On this prototype’s white USB lead, blue connects to the red rail (+) and red to the blue rail (−). Verify the polarity of any replacement lead.
2. **Configure the device.** Copy [`local.example.h`](firmware/irrigation/local.example.h) to `firmware/irrigation/local.h`. Choose a password for the setup hotspot. For cloud history, [prepare the broker](cloud/lab5-mqtt/README.md) and enter its IPv4 address and credentials. Compile and flash for NodeMCU 1.0 (ESP-12E). Without local settings, the setup hotspot, MQTT and OTA updates are disabled.
3. **Pair and calibrate.** Save a 2.4 GHz Wi-Fi network on the setup page. Rejoin the same LAN as the board, confirm **Manual / Off** and check the dry and wet readings on your probe.
4. **[Open the dashboard](cloud/dashboard/README.md).** Run `python -I -B cloud/dashboard/open_dashboard.py` or double-click **Open Dashboard.cmd**. Enter the private IP shown on the OLED in **Device settings**. Compare the live readings with the display.
5. **[Enable cloud history](cloud/dashboard/README.md#restrict-ssh-to-the-history-reader) (optional).** Match `SMARTFARM_DEVICE_ID` to the MQTT device ID in the serial monitor. Install the read-only history service, configure the dedicated SSH profile and check for a new sample after 30 seconds.

**Before leaving the planter**, stop the pump, select Manual and confirm Off on the controller. Closing the browser or shutting down the computer leaves the controller and cloud VM running.

<details>
<summary><strong>Calibration, network access and credentials</strong></summary>

- The recorded prototype used 20% and 99% thresholds with dry and wet ADC references of 1018 and 435. The experiment did not verify automatic cut-off at 99%. Calibrate your own probe before choosing thresholds.
- The board uses plain HTTP and the lab broker uses plain MQTT on port 1883. Use a trusted LAN and restrict broker access. Keep the board, MongoDB and history API off the public internet.
- Keep credentials in the ignored `local.h`, the board’s EEPROM and the VM user’s protected configuration directory. Store the SSH profile under `~/.ssh/cpc357-dashboard/`. Exclude keys, raw logs, Wi-Fi QR codes, flash images and configured binaries from version control.

</details>

<details>
<summary><strong>Dependencies and offline tests</strong></summary>

| Component | Requirements |
| --- | --- |
| [Firmware](firmware/README.md) | Arduino CLI or IDE, ESP8266 core 3.1.2, Adafruit BusIO, GFX, SSD1306, Unified Sensor, DHT sensor library and PubSubClient |
| [Dashboard](cloud/dashboard/README.md) | Python 3.11+, a modern browser and, for history, OpenSSH on the desktop and PyMongo on the VM |
| [Receiver](cloud/lab5-mqtt/README.md) | Python 3.11+, Mosquitto, MongoDB, [Paho MQTT and PyMongo](cloud/lab5-mqtt/requirements.txt) |

Run from the repository root. The Python tests use stand-ins for the board, SSH and database. The integration test passes the recorded samples through the receiver and history parser.

```sh
python -B -m unittest discover -s cloud/dashboard -v
python -m venv .venv
.venv/bin/python -m pip install -r cloud/lab5-mqtt/requirements.txt
.venv/bin/python -B -m unittest discover -s cloud/lab5-mqtt -v
```

Run `node --test cloud/dashboard/test_controls.js` with Node.js 18+ to check recovery after a failed board switch. The dashboard itself runs without Node.js.

On Windows, replace `.venv/bin/python` with `.venv\Scripts\python.exe`. For the boot tests and sketch build, install a C++17 compiler and the dependencies in the firmware guide.

```sh
g++ -std=c++17 -Ifirmware/tests firmware/tests/boot.cpp -o firmware/boot-test
./firmware/boot-test
arduino-cli compile --clean --fqbn esp8266:esp8266:nodemcuv2 firmware/irrigation
```

</details>

---

**CPC357 · IoT Architecture & Smart Applications** · Universiti Sains Malaysia<br>
SDG 11 · Sustainable Cities and Communities · [MIT licence](LICENSE)

The receiver follows CPC357 Lab Sheet 5, *IoT Protocol & Cloud Database*. Third-party libraries retain their respective licences.
