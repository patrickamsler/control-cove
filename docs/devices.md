# Devices

This page shows how to tell Control Cove about your lights and sensors.

Control Cove does not discover devices. You list them in two JSON files, and the server
reads them when it starts:

- `server/src/domain/switch-config.json` for switches (things you turn on and off)
- `server/src/domain/sensor-config.json` for sensors (temperature and humidity)

> **Using Docker?** These files are compiled into the image. To use your own devices,
> edit them and [build your own image](deployment.md#build-your-own-image). The published
> image ships with the sample devices.

## Add a switch

Add an entry to `switch-config.json`:

```json
{
  "id": 6,
  "name": "Hallway light",
  "commandTopic": "shellies/shelly1-ABC123/relay/0/command",
  "stateTopic": "shellies/shelly1-ABC123/relay/0"
}
```

- **`id`**: a number, unique among switches.
- **`name`**: the label shown on the dashboard. Name the device, not just its room
  ("Hallway light", not "Hallway"), so a switch and a sensor in one room stay apart.
- **`commandTopic`**: Control Cove publishes `on` or `off` here to switch the light.
- **`stateTopic`**: the device publishes its current state here, as the plain strings
  `on` or `off`. Anything else is ignored.

Until the device reports its state for the first time, the dashboard shows the switch's
state as unknown (a dash beside its name). You can still switch it.

## Add a sensor

Add an entry to `sensor-config.json`:

```json
{
  "id": 4,
  "name": "Hallway climate",
  "readingTopic": "devices/hallway/sensors/status"
}
```

> **Upgrading?** This field used to be called `statusTopic`. Rename it in your
> `sensor-config.json`, or the server refuses to start.

The device publishes JSON readings on `readingTopic`:

```json
{ "temperature": 21.5, "humidity": 48 }
```

Both values are numbers. Messages that don't match this shape are logged and dropped.

## Rules the server checks

The server validates both files at startup and refuses to start if one is wrong:

- Every topic must be non-empty.
- Ids must be unique **within** a file. Switch 1 and sensor 1 are different devices, so
  the two files can reuse the same numbers.

## Try it without hardware

You don't need real devices: play them by hand with the Mosquitto tools inside the
local broker container (see the [README](../README.md#develop-locally)). Use the topics
from your device files; the examples below use the sample devices.

Watch everything on the broker in a second terminal:

```bash
docker exec mosquitto mosquitto_sub -t '#' -v
```

Send a sensor reading, and the dashboard shows it straight away:

```bash
docker exec mosquitto mosquitto_pub -t devices/livingroom/sensors/status \
  -m '{"temperature": 21.5, "humidity": 48}'
```

Click the "Dining Room light" switch, and the watcher shows the command the server sent:

```text
shellies/shelly1-C45BBE4744D5/relay/0/command on
```

The switch only moves once the device confirms, so answer as the device would:

```bash
docker exec mosquitto mosquitto_pub -t shellies/shelly1-C45BBE4744D5/relay/0 -m on
```

## Good to know

Control Cove keeps the latest values in memory only. After a restart, every device is
blank until it publishes again.

## How it works

`server/src/index.ts` validates the JSON files once at startup with `parseDeviceConfig`
(in `server/src/domain/devices.ts`) and passes the result to `DeviceService` and the MQTT
gateway; no other code reads the files. The comments in `devices.ts`, `mqtt/payloads.ts`
and `DeviceService.ts` explain the rest, including why a sensor's Hardware id (`device_id`) never reaches the browser.
