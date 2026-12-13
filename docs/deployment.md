# Deployment

This page shows how to run Control Cove for real, for example on a Raspberry Pi next to
your MQTT broker, and how the image is built and released.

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

## How releases work

Merge to `main` and a new version is tagged and published automatically. The commit
messages decide the version number, which is why commits must be
[conventional](https://www.conventionalcommits.org) (a commitlint hook checks them).

| Commit message contains | Version bump |
| ----------------------- | ------------ |
| `BREAKING CHANGE`       | major        |
| `feat:`                 | minor        |
| `fix:` or anything else | patch        |

`.github/workflows/release.yml` runs on every push to `main`:

1. Runs the test workflow. Nothing is released if it fails.
2. Derives the next version from the commit messages since the last tag and pushes the
   tag as `vX.Y.Z`.
3. Builds the image for `linux/amd64`, `linux/arm64` and `linux/arm/v7`, with
   `VITE_SERVER_URL` empty (same origin; see below).
4. Pushes it to Docker Hub as `patrickamsler/control-cove:X.Y.Z` and
   `patrickamsler/control-cove:latest`.

The Docker Hub login uses the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository
secrets.

## How the image works

### One image, one process

The root `Dockerfile` builds all three packages. It then copies the Vite output
(`client/build`) to `server/public`, and the server serves it from there next to the API.

- The client builds to `client/build` instead of Vite's default `dist`, so the existing
  paths keep working.
- `server/src/index.ts` serves it with `express.static` plus an SPA fallback, registered
  **after** `/api` and `/api-docs` so those routes still win.
- The fallback route is `'/*splat'`. Express 5 uses path-to-regexp v8, where Express 4's
  bare `'*'` throws at registration.
- The static block is guarded by `fs.existsSync`, so `npm run dev` without a client
  build still serves the API alone.

### Same-origin client

The image serves the client from the same origin as the API, so `VITE_SERVER_URL` is
built as the **empty string**. That has three consequences:

- `client/src/api/config.ts` rejects only `undefined`, not `''`.
- `api/socket.ts` must call `io()` with no argument in that case. `io('')` is not the
  same thing.
- `.dockerignore` excludes `**/.env*`, so the local `client/.env` (`localhost:3001`)
  can't leak into the build and override the same-origin setting.

### The `shared` symlink

`server/node_modules/@control-cove/shared` is a **symlink** to `../../../shared`, created
by the `file:` dependency. That has two consequences for the Dockerfile:

- The runtime stage keeps the `/app/shared` ↔ `/app/server` layout, and re-creates the
  symlink by hand, because `COPY` dereferences symlinks.
- `npm ci --prefix shared` builds `shared` on its own through its `prepare` script.
  `npm prune --omit=dev` runs only _after_ every build, since that build needs the
  `typescript` devDependency.

### Logging

`server/src/logger.ts` (winston) always writes to the console, so `docker logs` shows
something, and always writes daily-rotated files under `LOG_PATH`. The container needs
that folder to be writable.
