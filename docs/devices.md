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

With the local broker running (see the [README](../README.md#develop-locally)), you can play a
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

Code reads the device lists through `server/src/domain/devices.ts`, never from the JSON
files directly. The comments there, in `mqtt/payloads.ts` and in `DeviceService.ts`
explain the rest, including why a sensor's `device_id` never reaches the browser.
