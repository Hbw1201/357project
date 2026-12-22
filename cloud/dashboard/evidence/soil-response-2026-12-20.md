# SmartFarm | Soil probe response test

**20 December 2026 · ESP8266-DEMO · CPC357**

The Dashboard tracked a rise from 0% to 50% when a damp tissue contacted both probe electrodes. The signal returned to 0% after removal. The browser showed the rise, the falling edge and the return to the dry baseline.

![Relative moisture readings received in Google Cloud](soil-response-2026-12-20.svg)

| Cloud receipt time (MYT) | Samples in order | Observation |
| --- | --- | --- |
| 22:47:19–22:49:19 | 0%, 0%, 0%, 0%, 0% | Dry baseline |
| 22:49:49–22:51:19 | 50%, 46%, 45%, 45% | Elevated readings |
| 22:51:49 | 36% | Falling reading |
| 22:52:19–22:52:49 | 0%, 0% | Dry baseline restored |

The device identifier has been replaced with `ESP8266-DEMO`. The [12 cloud records](soil-response-2026-12-20.csv) came from the private Dashboard API backed by MongoDB `smartfarm.iot`. Cloud receipt intervals ranged from 29.992 to 30.006 seconds. The timestamps show when the receiver handled each message. They do not establish the exact moment of contact or network latency.

Independent checks on the board during recovery showed the ADC rising from 762 to 997 to 1017 as relative moisture fell from 43% to 3% to 0%. The board was in manual mode. All 12 cloud records reported the pump command off. No pump command was sent during this test.

The test calibration uses ADC 1018 in air and 435 with a wet tissue. A peak of 50% describes this contact with the tissue. The test verifies the sensor-to-dashboard response only. It does not establish absolute soil water content, wet-threshold operation or water flow.
