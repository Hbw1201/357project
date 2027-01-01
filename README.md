# SmartFarm · Irrigation for shared urban gardens

**CPC357 | IoT Architecture & Smart Applications | Universiti Sains Malaysia**

SmartFarm lets volunteers check a planter's moisture, review recent readings and operate a pump from one local dashboard. The ESP8266 controls the relay at the planter. Google Cloud stores a separate history so the next volunteer can see what happened while the dashboard was closed.

The project supports the upkeep of shared green spaces under **SDG 11**. Volunteers can check whether moisture rose after watering before deciding to repeat a cycle. We observed water delivery in the manual demonstration. We have not measured water savings or plant growth.

## Try it in a minute

Use Python 3.11 or later. The recorded demonstration needs no hardware, VM, credentials or third-party Python packages.

```sh
git clone https://github.com/Hbw1201/357project.git
cd 357project
python -I -B cloud/dashboard/open_dashboard.py --rehearsal
```

Use `python3` if that is the interpreter name on your computer. On Windows, you can also double-click **Rehearse Dashboard.cmd** in `cloud/dashboard`. If a browser does not open, visit [the local rehearsal](http://127.0.0.1:8357/?rehearsal=1). Keep the terminal open while using the dashboard. Press **Ctrl+C** to stop the local server.

Select points on the chart to replay 12 anonymised readings from a damp-tissue test. The dry probe read 0%, rose to 50% and returned to 0%. The animated leaves respond to the readings. Controls in this view are simulated. The pump supply was disconnected throughout the recorded test.

![Relative soil moisture during the damp-tissue test](cloud/dashboard/evidence/soil-response-2026-12-20.svg)

[Recorded samples (CSV)](cloud/dashboard/evidence/soil-response-2026-12-20.csv) · [Test method and limitations](cloud/dashboard/evidence/soil-response-2026-12-20.md)

## Manual watering and cloud monitoring

We filmed two sessions on 1 January 2027.

- **Manual watering (00:34–01:01).** Two sponges held the probe in shredded tissue to simulate soil. We used the local dashboard to start the pump with a five-second limit. Water reached the tissue. The relative moisture reading rose from 0% to 67% and reached 100% as the dashboard showed **Off** and a timeout alert. A later reading was 92%. The video shows water delivery but provides no measurement of volume.
- **Cloud monitoring (01:02–01:36).** In a separate session, the cloud dashboard showed 15 readings from 22:07:45 to 22:14:45 MYT. All 15 showed 79% moisture. The last two timestamps, 22:14:15 and 22:14:45, were 30 seconds apart. This session illustrates the reporting interval independently of the watering test.

## Automatic relay test

On 25 December 2026, the ESP8266 checked the probe every 3 seconds using temporary thresholds of 20% and 40%. With the pump supply disconnected, the board first reported **On at 7%** and then **Off at 49%** about 3 seconds later. These observations came from the local dashboard bridge. A 30-second cloud reporting interval can miss a short cycle.

![Moisture and relay command during the automatic test](cloud/dashboard/evidence/relay-response-2026-12-25.svg)

[108 local observations (CSV)](cloud/dashboard/evidence/relay-response-2026-12-25.csv) | [Test method and limits](cloud/dashboard/evidence/relay-response-2026-12-25.md)

## Cloud recovery after a VM restart

We reserved a static external IPv4 address and configured the MQTT receiver to start at boot. On 25 December 2026, we stopped the Google Cloud VM completely and started it again. The address stayed the same. MongoDB received three new readings about 30 seconds apart without a manual receiver start or another firmware upload. All three matched the local dashboard readings.

[Three cloud readings (CSV)](cloud/dashboard/evidence/vm-restart-2026-12-25.csv) | [Restart procedure and results](cloud/dashboard/evidence/vm-restart-2026-12-25.md)

## How it works

```text
  Soil probe + DHT11  ──►  ESP8266  ──►  OLED + relay
                              │ ▲
            MQTT every 30 s   │ │    Local HTTP readings and commands
                              │ └────────────────────────────────────┐
                              ▼                                      ▼
  Google Cloud VM                                               Desktop
  Mosquitto → Python receiver → MongoDB → history API ──SSH──► Dashboard
```

| Path | What it does | What must be running |
| --- | --- | --- |
| Live readings and pump control | The local bridge polls the board about every 2.5 s and checks the reported command after a control request. | Board, trusted LAN and desktop dashboard |
| Cloud archive | The board publishes JSON on MQTT topic `iot`. A Python subscriber stores receipt time and payload in MongoDB `smartfarm.iot`. | Connected board, broker, receiver and MongoDB |
| Cloud history | The chart reads 1, 6, 24 or 168 hours of archived samples through a restricted SSH connection. Live cards still show the board. | Desktop dashboard, VM, SSH reader, history API and MongoDB |
| Rehearsal | Local playback of the included dataset with simulated controls. | Desktop dashboard only |

The board accepts no pump commands through MQTT. A cloud outage leaves local control available. Messages missed during an outage are not backfilled. The pump indicator represents a relay command. It cannot verify that water flowed.

## Set up a live system

The dashboard supports the 0.1.1 firmware used in the demonstration and the 0.1.2 source in this repository. Version 0.1.2 adds [checks for restart intervals and relay polarity](firmware/README.md#controller-settings-in-012). We verified these changes with a host simulator and a NodeMCU build. The recorded tests used 0.1.1.

[View the prototype wiring diagram](firmware/smartfarm-wiring.svg) or check the [pin assignments](firmware/README.md#wiring-and-startup).

On this prototype’s white USB lead, the **blue core goes to the red rail (+)** and the **red core goes to the blue rail (−)**. Check the polarity of any replacement lead.

**Keep the pump's separate USB supply disconnected during setup and restart checks.** Check the relay polarity on your hardware. The tested module uses an active-high input. Every boot starts in **Manual / Off**, including a restart after Automatic or Schedule mode.

1. **Prepare the VM if you need history.** Follow the [broker and database guide](cloud/lab5-mqtt/README.md) to set up Mosquitto, MongoDB and one receiver. Use a restricted lab network. The VM is optional for local monitoring and control.
2. **Wire and build the board.** Follow the [firmware guide](firmware/README.md). The resistive probe uses A0, DHT11 uses D6, the OLED uses D1/D2 and the relay uses D5. Copy `firmware/irrigation/local.example.h` to `firmware/irrigation/local.h` before first-time setup. Set your own setup password and, for cloud use, the reachable broker IPv4 and lab account. Compile for NodeMCU 1.0 (ESP-12E). A build without local settings disables the setup hotspot, MQTT and OTA.
3. **Pair and calibrate.** Use the board's setup page to save a 2.4 GHz Wi-Fi network. Rejoin the board's LAN. Verify Manual / Off and check the dry and wet references on your own probe. The signal is relative to those references.
4. **Open the live dashboard.** Run `python -I -B cloud/dashboard/open_dashboard.py` or use **Open Dashboard.cmd**. In **Device settings**, enter the private address displayed on the OLED and connect. Compare the cards with the OLED before trying controls.
5. **Enable history.** Match the serial monitor's MQTT device ID to `SMARTFARM_DEVICE_ID` on the VM. Install the read-only service and configure the dedicated SSH profile as described in the [dashboard guide](cloud/dashboard/README.md). Check for a new sample after a reporting interval.

The controller supports manual operation, two-threshold automatic watering and a daily UTC+8 schedule. A new board starts with 35% and 55% thresholds. The recorded prototype used 20% and 99% with ADC references 1018 and 435. These settings describe that experiment only. It did not test automatic cut-off at 99%.

Before ending a live session, stop the pump, select Manual and check Off on the controller. Closing the page or stopping the computer does not switch off a pump or stop a cloud VM.

## Source and dependencies

| Directory | Contents | Requirements |
| --- | --- | --- |
| [firmware](firmware/) | ESP8266 sketch, embedded control page, sensor filters, display, scheduler, relay, EEPROM, MQTT and host tests | Arduino CLI or IDE, ESP8266 core 3.1.2, Adafruit BusIO, GFX, SSD1306, Unified Sensor, DHT sensor library, PubSubClient. [Versioned install commands](firmware/README.md) |
| [cloud/lab5-mqtt](cloud/lab5-mqtt/) | Receiver adapted from CPC357 Lab Sheet 5, user service, message validation and integration tests | Python 3.11+, Mosquitto, MongoDB, [Paho MQTT and PyMongo](cloud/lab5-mqtt/requirements.txt) |
| [cloud/dashboard](cloud/dashboard/) | Local Python bridge, HTML/CSS/JavaScript UI, animated plant, CSV playback, VM history service, SSH reader and tests | Python 3.11+, modern browser, OpenSSH for history, PyMongo on the VM |

## Offline checks

Run from the repository root. Use a virtual environment for the cloud tests. The Python tests use stand-ins for the board, SSH and database. The integration test passes the recorded samples through the receiver and history parser.

```sh
python -B -m unittest discover -s cloud/dashboard -v
python -m venv .venv
# Linux or macOS
.venv/bin/python -m pip install -r cloud/lab5-mqtt/requirements.txt
.venv/bin/python -B -m unittest discover -s cloud/lab5-mqtt -v
```

To check how the dashboard handles a failed board switch, run `node --test cloud/dashboard/test_controls.js` with Node.js 18 or newer. The dashboard itself runs without Node.js.

On Windows, use `.venv\Scripts\python.exe` in place of `.venv/bin/python`. Install a C++17 compiler and the Arduino dependencies to run the boot tests and compile the sketch.

```sh
g++ -std=c++17 -Ifirmware/tests firmware/tests/boot.cpp -o firmware/boot-test
./firmware/boot-test
arduino-cli compile --clean --fqbn esp8266:esp8266:nodemcuv2 firmware/irrigation
```

## Configuration and privacy

- Keep local credentials in the ignored firmware `local.h`, the board's EEPROM and the VM user's protected configuration directory. The desktop SSH profile stays under `~/.ssh/cpc357-dashboard/`.
- The board's control page uses plain HTTP. The lab firmware uses plain MQTT on port 1883. Use a trusted network and a restricted path to the broker. Do not expose the board, MongoDB or the history API to the public internet.
- Keep flash images, Wi-Fi QR codes, raw logs, keys and configured binaries out of version control. Only the pseudonymised soil-response dataset is included for playback.

## License

[MIT](LICENSE). The receiver follows the ingestion workflow in CPC357 Lab Sheet 5, *IoT Protocol & Cloud Database*. Third-party libraries are installed separately and retain their respective licences.
