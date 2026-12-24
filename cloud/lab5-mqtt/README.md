# MQTT receiver and MongoDB archive

The Lab 5 receiver subscribes to `iot` on the VM's local Mosquitto broker. The ESP8266 publishes one JSON object roughly every 30 seconds. The receiver stamps each accepted message in UTC and writes the original JSON string to `smartfarm.iot`. The [history service](../dashboard/README.md) reads that collection.

## VM setup

For a stable broker endpoint on Compute Engine, reserve a regional static external IPv4 address on the VM before configuring the board and dashboard. The address stays attached when the VM stops. Check [address pricing](https://cloud.google.com/vpc/network-pricing) before reserving it. When retiring the deployment, stop the board from publishing before you detach and [release the address](https://docs.cloud.google.com/vpc/docs/reserve-static-external-ip-address).

Use an isolated course network. The setup below assumes a Linux VM with systemd, Python 3.11+, a running Mosquitto 2.x broker, MongoDB Community Server and the MongoDB shell. Our demonstration used Google Compute Engine. Keep MongoDB and the history API bound to loopback. The coursework firmware uses **unencrypted** MQTT on TCP 1883. Do not expose an anonymous broker to the internet or reuse personal credentials. For a public deployment, the board and broker would both need a secured transport.

1. Place the repository at `~/357project` on the VM. If using another location, update both user service files. On Ubuntu, install Python, the broker and the MQTT utilities with the following commands. Install [MongoDB Community Server and mongosh](https://www.mongodb.com/docs/manual/administration/install-community-linux/) for your distribution separately.

   ```sh
   sudo apt-get update
   sudo apt-get install python3 python3-venv mosquitto mosquitto-clients
   sudo systemctl enable --now mongod mosquitto
   systemctl is-active mosquitto mongod
   mongosh --quiet --eval 'db.runCommand({ping: 1})'
   ```

2. Create the shared VM environment. The desktop dashboard uses the Python standard library.

   ```sh
   cd ~/357project
   python3 -m venv .venv
   .venv/bin/python -m pip install -r cloud/lab5-mqtt/requirements.txt
   .venv/bin/python -m unittest discover -s cloud/lab5-mqtt -v
   ```

3. Check the broker's listeners. A broker listening only on loopback accepts local tests but cannot receive from the board. The receiver connects to `127.0.0.1:1883`. To add a board, allow its traffic only on a trusted route to the VM. Restrict incoming connections to the board's network using the VM and VPC firewalls. Do not open ports 27017 or 8080 remotely.

   On a **new lab broker** with no other configured listeners, a Mosquitto configuration fragment can look like the following. Replace the bracketed value with the VM's private interface address. Verify the configuration fits your broker before restarting it.

   ```conf
   listener 1883 127.0.0.1
   listener 1883 <VM_PRIVATE_IPV4>
   allow_anonymous false
   password_file /etc/mosquitto/smartfarm.passwd
   acl_file /etc/mosquitto/smartfarm.acl
   ```

   Use `mosquitto_passwd` interactively to create two dedicated lab users. The first command below is for a **new** password file only. Keep the password file readable by Mosquitto alone and its administrator.

   ```sh
   sudo test -e /etc/mosquitto/smartfarm.passwd || sudo mosquitto_passwd -c /etc/mosquitto/smartfarm.passwd board
   sudo mosquitto_passwd /etc/mosquitto/smartfarm.passwd receiver
   sudo chown root:mosquitto /etc/mosquitto/smartfarm.passwd
   sudo chmod 640 /etc/mosquitto/smartfarm.passwd
   ```

   Create `/etc/mosquitto/smartfarm.acl` with these topic permissions and put the listener fragment in `/etc/mosquitto/conf.d/smartfarm.conf` on Ubuntu. Restart Mosquitto and verify it is active.

   ```text
   user board
   topic write iot
   user receiver
   topic read iot
   ```

   Configure the **board** account and the reachable broker IPv4 address in the [ignored firmware header](../../firmware/README.md). The **receiver** uses the two variables below in `~/.config/smartfarm/ingest.env` (mode 600). Replace the placeholder locally. If an existing isolated lab broker requires no credentials, omit this file.

   ```sh
   mkdir -p ~/.config/smartfarm
   touch ~/.config/smartfarm/ingest.env
   chmod 600 ~/.config/smartfarm/ingest.env
   ```

   Edit that file locally with the receiver account details.

   ```dotenv
   MQTT_USERNAME=receiver
   MQTT_PASSWORD=<receiver-only lab password>
   ```

4. Run exactly **one** receiver. To install it under your VM user, first stop any older copy running in a terminal. The service reads the optional environment file and restarts on failure.

   ```sh
   cd ~/357project
   mkdir -p ~/.config/systemd/user
   cp cloud/lab5-mqtt/smartfarm-ingest.service ~/.config/systemd/user/
   systemctl --user daemon-reload
   systemctl --user enable --now smartfarm-ingest.service
   journalctl --user -u smartfarm-ingest.service -n 15 --no-pager
   ```

   For foreground debugging, stop that service first. With the credential variables set in the process environment if required, run `.venv/bin/python cloud/lab5-mqtt/Data_Ingest_Script.py`. The script itself does not load an environment file. User services require an active user manager. After a reboot or logout, check that the receiver and history service are running.

   **Unattended startup.** The [VM restart test](../dashboard/evidence/vm-restart-2026-12-25.md) used a system service running under an unprivileged account. It started after Mosquitto and MongoDB without an interactive login. The user service above depends on the user manager. For a system service, adapt the unit to set `User=` to the deployment account, use absolute paths for that account in place of `%h`, order the receiver after `mosquitto.service` and `mongod.service`, and use `WantedBy=multi-user.target`. Enable only one receiver to avoid duplicate records.

## Verify the data path

Check the board's serial output at 115200 baud. A connected board prints its device ID. Compare a published reading with the latest database rows after one or two reporting intervals.

```sh
mongosh --quiet smartfarm --eval 'db.iot.find({}, {_id: 0}).sort({timestamp: -1}).limit(3).forEach(printjson)'
```

This example MQTT payload uses a fictional ID.

```json
{"device_id":"ESP8266-ABCDEF","soil_pct":50,"temperature_c":29.6,"humidity_pct":30.0,"pump_on":false}
```

Each database document has a `timestamp` in the form `2026-12-20T14:49:49.000000Z` and a `data` field containing the JSON above as a string. Temperature and humidity may be null. The relay command is a boolean. The timestamp records receipt time. QoS 0 provides no replay after an outage.

The release receiver uses Paho's version 2 callbacks and rejects malformed, oversized or unrelated payloads before insertion. It logs receipt times without the raw data. If serial output is correct but there are no rows, check the broker address, topic, ACLs, network path and receiver logs. If rows exist but the chart is empty, check the [device ID, SSH profile and history window](../dashboard/README.md).
