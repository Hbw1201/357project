# Automatic relay response to a damp probe

**25 December 2026 | ESP8266 firmware 0.1.1 | Malaysia time (UTC+8)**

The board reported one automatic On/Off cycle as we dried the probe and reapplied damp tissue to both electrodes. We kept the pump's USB supply disconnected. The test covers the controller's relay command. Water delivery, relay contact movement and performance in soil remain unverified.

![Relative moisture and reported relay command around the switching events](relay-response-2026-12-25.svg)

## What happened

Four dry readings in Manual mode were 3%. With the tissue in place, the reading rose as high as 93% during the initial wetting. We then selected Automatic mode at 66% and temporarily set the controller to start below 20%, stop at or above 40% and limit each run to 10 seconds. The restart interval remained 60 seconds.

| Local observation (MYT) | Relative moisture | Command | Observation |
| --- | ---: | --- | --- |
| 02:54:38.167 | 7% | Off | Last sample before the start |
| 02:54:38.804 | 7% | On | First of five consecutive On samples |
| 02:54:41.364 | 40% | On | Stop threshold reached between control checks |
| 02:54:42.003 | 49% | Off | Cooldown showed 59 seconds remaining |
| 02:54:46.054 | 95% | Off | Manual mode, 20% and 99% thresholds, and 600-second limit restored |

The [control loop](../../../firmware/irrigation/irrigation.ino) checks moisture every 3 seconds. The first On sample and the next Off sample were 3.199 seconds apart. The exact switching times fall between observations. The 49% reading was the first sample showing Off after rewetting. The board reported no faults, including no timeout. The final four readings returned to 3% with the command Off.

## Reading the CSV

The [108 observations](relay-response-2026-12-25.csv) came from the local dashboard bridge at irregular intervals while the VM was off. The chart zooms in on the transition. The [20 December cloud test](soil-response-2026-12-20.md) supplies the dashboard's rehearsal data.

| Fields | Meaning |
| --- | --- |
| `phase`, `time_myt`, `time` | Test stage, computer timestamp with UTC offset, board clock to the second. Use `time_myt` for elapsed times. |
| `soil`, `adc` | Relative probe reading (%) and smoothed analogue count. The percentage uses the probe's calibration. |
| `temp`, `hum`, `dht` | Air temperature (degrees Celsius), relative humidity (%) and DHT11 validity (1 for valid). |
| `mode`, `pump`, `fault` | Mode (0 automatic, 2 manual in this run), relay command (1 On, 0 Off) and fault code (0 clear). |
| `run`, `off`, `cool`, `pause` | Elapsed time On or Off, remaining cooldown and remaining automatic pause, all in seconds. |
| `cdry`, `cwet`, `cmax`, `cgap` | Start and stop thresholds (%), maximum run time and minimum restart interval (seconds). |
| `rly`, `lv`, `ver` | Relay polarity (0 active high), water-level check (0 disabled) and firmware version. |

## Separate cloud check

After the test, we started the VM and ran one copy of the receiver. A tagged MQTT message from the computer reached MongoDB without changing the count of board records. The seven-day history query returned 731 board records. All 12 readings from the earlier damp-tissue test matched the archive by timestamp, moisture, temperature, humidity and relay command.

The VM's temporary external address had changed. We left the firmware unchanged during this first check, so the PC message only confirmed the route from the computer to MongoDB. We then shut down the VM.

Later that day, we reserved a static address and repeated the stop and start. The [follow-up test](vm-restart-2026-12-25.md) confirmed that the board resumed publishing automatically.
