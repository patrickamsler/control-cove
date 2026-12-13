# Devices

This page shows how to tell Control Cove about your lights and sensors, and how the
server loads them.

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
  "id": 4,
  "name": "Hallway",
  "commandTopic": "shellies/shelly1-ABC123/relay/0/command",
  "stateTopic": "shellies/shelly1-ABC123/relay/0"
}
```

- **`id`**: a number, unique among switches.
- **`name`**: the label shown on the dashboard.
- **`commandTopic`**: Control Cove publishes `on` or `off` here to switch the light.
- **`stateTopic`**: the device publishes its current state here, as the plain strings
  `on` or `off`. Anything else is ignored.

Until the device reports its state for the first time, the dashboard draws the switch
as off.

## Add a sensor

Add an entry to `sensor-config.json`:

```json
{
  "id": 3,
  "name": "Bedroom",
  "statusTopic": "devices/bedroom/sensors/status"
}
```

The device publishes JSON readings on `statusTopic`:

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

With the local broker running (see the [README](../README.md#develop)), you can play a
device by hand using `mosquitto_pub` inside the broker container:

```bash
# a sensor reading
docker exec mosquitto mosquitto_pub -t devices/livingroom/sensors/status \
  -m '{"temperature": 21.5, "humidity": 48}'

# a light reporting that it is on
docker exec mosquitto mosquitto_pub -t shellies/shelly1-C45BBE4744D5/relay/0 -m on
```

The dashboard updates as soon as each message arrives.

## Good to know

Control Cove keeps the latest values in memory only. After a restart, every device is
blank until it publishes again.

## How it works

- `server/src/domain/devices.ts` loads both JSON files, validates them with zod at
  startup and exports typed `switches` / `sensors` arrays plus `findSwitchById(id)` /
  `findSensorById(id)`.
- Everything imports from `devices.ts`, never the JSON files directly.
- The numeric `id` is the key across REST, socket events and the state maps.

### Sensor `device_id` stays on the server

Sensor payloads may carry an optional `device_id`. `DeviceService` stores it (falling
back to the topic when the device sends none) on its `SensorReading`, readable with
`getSensorReading(id)`, for logging and for `get_sensor`. It is deliberately left out of
`SensorDto`, so it never reaches the browser.

Switches have no `device_id`: the old value was only a substring of `stateTopic`, which
`findSwitchById(id)` already provides.
