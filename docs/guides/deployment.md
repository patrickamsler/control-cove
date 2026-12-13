# Deployment

This page shows how to run Control Cove for real, for example on a Raspberry Pi next to
your MQTT broker.

Control Cove ships as **one Docker image**. A single process serves the dashboard, the
REST API and the `/mcp` endpoint on one port.

## Run the published image

Images are published to Docker Hub for `amd64`, `arm64` and `arm/v7` (Raspberry Pi):

```bash
docker run -d -p 8080:8080 \
  -e MQTT_URL=mqtt://192.168.1.2:1883 \
  -e MQTT_USERNAME=me -e MQTT_PASSWORD=secret \
  -v control-cove-logs:/var/log/control-cove \
  --restart unless-stopped \
  patrickamsler/control-cove:latest
```

Then open <http://localhost:8080>. Every setting is listed in
[Configuration](configuration.md).

Tags: `latest` follows `main`; `X.Y.Z` pins a release.

> The published image contains the sample device list. To see your own lights and
> sensors, build your own image (below).

## Build your own image

Edit the [device files](devices.md), then build from the repo root:

```bash
docker build -t control-cove:latest .
```

Building on a Mac for a Raspberry Pi? Cross-build for the Pi's architecture:

```bash
docker buildx build --platform linux/arm64 -t control-cove:latest --load .
```

Run it with the same `docker run` command as above, using `control-cove:latest` as the
image name.

## Run the app and a broker together

`docker/docker-compose.yaml` starts Control Cove next to a local Mosquitto broker. It is
handy for trying things out:

```bash
docker compose -f docker/docker-compose.yaml up --build
```

The bundled broker accepts anyone, so keep it off untrusted networks.

## Logs

Logs go to the container output (`docker logs control-cove`) and to daily files in
`/var/log/control-cove`. Mount a volume there, as in the example above, to keep them
across restarts.

## Hosting the client separately

By default the dashboard talks to the server it was loaded from. If you host the client
somewhere else, build the image with
`--build-arg VITE_SERVER_URL=https://your-server`.

## Further reading

- How the image is built, and why: [Docker image internals](../development/docker-image.md)
- How versions are tagged and published: [Releases](../development/releases.md)
