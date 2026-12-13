# Docker image internals

This page is for changing the `Dockerfile`, the static serving in `server/src/index.ts`,
logging, or how environment variables are read. To run the image, see the
[deployment guide](../guides/deployment.md).

## One image, one process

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

## Same-origin client

The image serves the client from the same origin as the API, so `VITE_SERVER_URL` is
built as the **empty string**. That has three consequences:

- `client/src/api/config.ts` rejects only `undefined`, not `''`.
- `api/socket.ts` must call `io()` with no argument in that case. `io('')` is not the
  same thing.
- `.dockerignore` excludes `**/.env*`, so the local `client/.env` (`localhost:3001`)
  can't leak into the build and override the same-origin setting.

## The `shared` symlink

`server/node_modules/@control-cove/shared` is a **symlink** to `../../../shared`, created
by the `file:` dependency. That has two consequences for the Dockerfile:

- The runtime stage keeps the `/app/shared` ↔ `/app/server` layout, and re-creates the
  symlink by hand, because `COPY` dereferences symlinks.
- `npm ci --prefix shared` builds `shared` on its own through its `prepare` script.
  `npm prune --omit=dev` runs only _after_ every build, since that build needs the
  `typescript` devDependency.

## Logging

`server/src/logger.ts` (winston) always writes to the console, so `docker logs` shows
something, and always writes daily-rotated files under `LOG_PATH`. The container needs
that folder to be writable.

## Environment variables

The full list lives in the [configuration guide](../guides/configuration.md#all-settings).
Add a new variable there.

How they are read:

- `dotenv.config()` loads `server/.env` but never overrides real environment variables,
  so the image carries no `.env` file and uses real variables only.
- `client/.env` and `server/.env` (plus `.env.production`) are gitignored.
- Vite only exposes variables that start with `VITE_`.
