# SmartFarm dashboard

Run `open_dashboard.py` on your computer. It serves the full dashboard at
[127.0.0.1:8357](http://127.0.0.1:8357/). The browser reads current conditions and
controls the board through a local HTTP bridge. The VM supplies read-only history
over SSH. Neither the VM nor MQTT controls the pump.

## Try the recorded run

Use Python 3.11+ from the repository root. No extra packages, board or VM are
needed for rehearsal.

```sh
python -I -B cloud/dashboard/open_dashboard.py --rehearsal
```

On Windows you can double-click **Rehearse Dashboard.cmd**. Keep the terminal
open. Select a sample on the chart to replay the [12 recorded readings](evidence/soil-response-2026-12-20.csv).
The device ID is anonymized. The soil reading rises from 0% to 50% and returns
to 0%. Rehearsal controls are simulated. **Exit rehearsal** opens the live page.

## Automatic relay test

The [25 December test](evidence/relay-response-2026-12-25.md) used the live
board with pump power disconnected. The [chart](evidence/relay-response-2026-12-25.svg)
shows a short On/Off cycle captured through the local bridge. The
[108 local observations](evidence/relay-response-2026-12-25.csv) are a separate
test record. Rehearsal continues to use the 12 cloud readings from 20 December.

In a separate [VM restart test](evidence/vm-restart-2026-12-25.md), three fresh
cloud records matched the live board after the VM resumed operation.

## Connect the board

1. Keep pump power disconnected during setup. Use a trusted Wi-Fi network
   shared by the board and computer. The board's HTTP API uses plain text.
2. Run `python -I -B cloud/dashboard/open_dashboard.py` or double-click
   **Open Dashboard.cmd** on Windows.
3. In **Device settings**, enter the board's private IPv4 address from its OLED
   and select **Connect**. The address is saved outside the repository in
   `%LOCALAPPDATA%\CPC357\board-ip.txt` or `~/CPC357/board-ip.txt`.
4. Check live readings and **Manual / Off** before testing controls. The visible
   dashboard polls about every 2.5 seconds. The pump indicator reports the
   controller's command. It cannot confirm water flow. Closing the browser or
   pressing Ctrl+C to stop the bridge does not switch off a running pump.

## Enable cloud history

On the VM, complete the [MQTT setup](../lab5-mqtt/) first. The service assumes
a checkout at `~/357project` and PyMongo installed in `~/357project/.venv`.
Set `SMARTFARM_DEVICE_ID` to the exact value in a received MQTT message,
including the `ESP8266-` prefix and six uppercase hexadecimal digits. Substitute
the real ID for the placeholder below.

```sh
cd ~/357project
mkdir -p ~/.config/smartfarm ~/.config/systemd/user
printf '%s\n' 'SMARTFARM_DEVICE_ID=ESP8266-XXXXXX' > ~/.config/smartfarm/dashboard.env
cp cloud/dashboard/cpc357-dashboard.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now cpc357-dashboard.service
curl -fsS 'http://127.0.0.1:8080/api/readings?hours=1'
```

Keep the VM user session active unless user services already persist after
logout. Keep HTTP port 8080 and MongoDB on loopback. The UI runs on your computer.

### Restrict SSH to the history reader

Use an OpenSSH client and a VM account that supports `authorized_keys`. For
managed SSH accounts, check the VM's access policy with its administrator.

1. On the computer, create `~/.ssh/cpc357-dashboard/`. Generate a **new** key
   there with `ssh-keygen -t ed25519 -f ~/.ssh/cpc357-dashboard/dashboard_ed25519`.
   The launcher uses batch mode without an agent and cannot prompt for a
   passphrase. Protect the dedicated private
   key with owner-only access and keep it on this computer.
2. On the VM, append **one line** to `~/.ssh/authorized_keys` using the actual
   absolute path to `forward.py` and the contents of `dashboard_ed25519.pub`
   after the closing quote. The restriction is part of the same line.

   ```text
   restrict,command="/usr/bin/python3 -I -B /home/<vm-user>/357project/cloud/dashboard/forward.py" ssh-ed25519 <public-key>
   ```

3. From a trusted VM console, run
   `awk '{print "smartfarm-history", $1, $2}' /etc/ssh/ssh_host_ed25519_key.pub`.
   Save that single line as `known_hosts` in the computer's dashboard SSH
   directory. In that directory also create `host.txt` with just the VM's IPv4
   address and `user.txt` with just the VM account name. Use UTF-8 plain text.
4. Select **Cloud history** to view 1, 6, 24 or 168 hours of records. Current
   cards keep showing the LAN board. With a static VM address, keep `host.txt`
   unchanged across stops and starts. Check that new timestamps appear in the
   chart. The board's LAN address in **Device settings** is independent of the VM.
   If the broker moves to a different address, update both `host.txt` and the
   [firmware configuration](../../firmware/README.md).
   Verify a changed host key through the trusted console before replacing it.

## Run offline tests

```sh
python -B -m unittest discover -s cloud/dashboard -v
```
