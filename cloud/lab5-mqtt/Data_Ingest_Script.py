"""CPC357 Lab 5 receiver. Archive ESP8266 telemetry in smartfarm.iot."""

import json
import logging
import os
import re
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from pymongo import MongoClient
from pymongo.errors import PyMongoError

TOPIC = "iot"
FIELDS = {"device_id", "soil_pct", "temperature_c", "humidity_pct", "pump_on"}
LOG = logging.getLogger("smartfarm.ingest")


def unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate field")
    return result


def document(payload, received_at):
    """Keep the Lab 5 timestamp and original JSON text. Ignore unrelated messages."""
    if len(payload) > 512:
        return None
    try:
        raw = payload.decode("utf-8")
        data = json.loads(raw, object_pairs_hook=unique_fields)
    except (ValueError, RecursionError):
        return None
    if not isinstance(data, dict) or data.keys() != FIELDS:
        return None
    device = data["device_id"]
    if not isinstance(device, str) or not re.fullmatch(r"ESP8266-[0-9A-F]{6}", device):
        return None
    soil = data["soil_pct"]
    if type(soil) is not int or not 0 <= soil <= 100 or type(data["pump_on"]) is not bool:
        return None
    temp, rh = data["temperature_c"], data["humidity_pct"]
    if temp is not None and (type(temp) not in (int, float) or not -40 < temp < 80):
        return None
    if rh is not None and (type(rh) not in (int, float) or not 0 <= rh <= 100):
        return None
    stamp = received_at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    return {"timestamp": stamp, "data": raw}


def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code.is_failure:
        LOG.warning("Broker refused connection (%s)", reason_code)
        return
    client.subscribe(TOPIC)
    LOG.info("Connected to broker, requested topic %s", TOPIC)


def on_message(client, collection, message):
    doc = document(message.payload, datetime.now(timezone.utc))
    if doc is None:
        return
    try:
        collection.insert_one(doc)
    except PyMongoError as exc:
        # Do not log payloads or connection strings. QoS 0 has no replay queue.
        LOG.error("Sample dropped (%s)", type(exc).__name__)
        return
    LOG.info("Stored sample at %s", doc["timestamp"])


def main():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    user, password = os.getenv("MQTT_USERNAME"), os.getenv("MQTT_PASSWORD")
    if bool(user) != bool(password):
        raise SystemExit("Set both MQTT_USERNAME and MQTT_PASSWORD or neither.")
    with MongoClient("mongodb://127.0.0.1:27017/", serverSelectionTimeoutMS=3000) as database:
        database.admin.command("ping")
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2,
                             userdata=database.smartfarm.iot)
        if user:
            client.username_pw_set(user, password)
        client.on_connect = on_connect
        client.on_message = on_message
        client.connect("127.0.0.1", 1883, 60)
        try:
            client.loop_forever()
        except KeyboardInterrupt:
            pass
        finally:
            client.disconnect()


if __name__ == "__main__":
    main()
