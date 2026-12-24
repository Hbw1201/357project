# Cloud recovery after a full VM stop and start

**25 December 2026 | ESP8266 firmware 0.1.1 | Malaysia time (UTC+8)**

The VM kept its static external IPv4 address while stopped and after startup. The board resumed publishing without another firmware upload. MongoDB received three consecutive readings about 30 seconds apart. Each matched a local sample for relative probe moisture, air temperature, relative humidity and relay command.

## What changed

During the [earlier check](relay-response-2026-12-25.md#separate-cloud-check), the VM's temporary address had changed. A diagnostic message from the computer reached MongoDB, but the board still targeted the previous address. The archive contained 731 board records before the update.

We reserved the current external IPv4 address on the same VM, configured a system service to start the receiver at boot and updated the local dashboard's SSH destination. We backed up the board and flashed the application once to change the broker address. The entire 4,096-byte settings sector matched the backup, including Wi-Fi and probe calibration. The board reconnected in Manual mode with the relay command Off.

## Stop and start test

1. We confirmed new board records at 03:58:27 and 03:58:57, then stopped the VM and waited for the console to show **Stopped**.
2. We started the same VM and checked the address again. We left the board powered and did not log into a shell or start the receiver manually.
3. We collected 52 local observations and queried the cloud history through the dashboard. All local observations showed Manual mode, the relay command Off and no reported fault.

| Cloud receipt time (MYT) | Probe | Air temperature | Relative humidity | Relay command | Nearest matching local sample, absolute time difference |
| --- | ---: | ---: | ---: | --- | ---: |
| 04:03:00.231 | 2% | 28.2 °C | 34% | Off | 0.469 s |
| 04:03:30.455 | 2% | 28.1 °C | 34% | Off | 0.383 s |
| 04:04:00.233 | 2% | 28.3 °C | 33% | Off | 0.510 s |

[Download the three matched records](vm-restart-2026-12-25.csv). Times are rounded to the nearest millisecond. The last column compares independently sampled values. Repeated values can occur, so the difference cannot establish network latency.

The board does not backfill readings missed during downtime. Pump power remained disconnected throughout the test. We stopped the VM after verification and kept the address reserved for the next demonstration.
