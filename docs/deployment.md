# Deployment and configuration

Read before changing the `Dockerfile`, static serving in `server/src/index.ts`, logging,
or any environment variable.

## One image, one process

The root `Dockerfile` builds all three packages and copies the Vite output
(`client/build`, kept off Vite's default `dist` so the existing paths hold) to
`server/public`, which `server/src/index.ts` serves with `express.static` plus an SPA
fallback registered **after** `/api` and `/api-docs` so those keep winning. The fallback
route is `'/*splat'` — Express 5 uses path-to-regexp v8, where Express 4's bare `'*'`
throws at registration. The static block is guarded by `fs.existsSync`, so `npm run dev`
without a client build still serves the API alone.

## Same-origin client

Because the client is served same-origin, `VITE_SERVER_URL` is built as the **empty
string**, and `client/src/api/config.ts` therefore rejects only `undefined`, not `''`.
`api/socket.ts` must call `io()` with no argument in that case — `io('')` is not the same
thing. `.dockerignore` excludes `**/.env*` so the local `client/.env` (`localhost:3001`)
cannot leak in and override the same-origin build.

## The `shared` symlink

The runtime stage preserves the `/app/shared` ↔ `/app/server` layout, because
`server/node_modules/@control-cove/shared` is a **symlink** to `../../../shared` created
by the `file:` dependency; `COPY` dereferences symlinks, so the Dockerfile re-creates it
explicitly. `npm ci --prefix shared` builds `shared` on its own via its `prepare` script,
and `npm prune --omit=dev` runs only _after_ every build, since that build needs its
devDep `typescript`.

## Logging

`server/src/logger.ts` (winston) writes to the console unconditionally (so `docker logs`
shows something) and always writes daily-rotated files under `LOG_PATH` — the container
needs that directory writable.

## Environment variables

Env files are gitignored; `.env` and `.env.production` exist in both `client/` and
`server/`. `dotenv.config()` never overrides real environment variables, so the image
carries no `.env`.

- `server/.env`: `HTTP_PORT`, `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `NODE_ENV`,
  `LOG_PATH`, optional `LOG_LEVEL`, optional `MCP_ALLOWED_ORIGINS` (comma-separated
  hostnames allowed to call `/mcp` from a browser; localhost is always allowed) and
  optional `MCP_COMMAND_TIMEOUT_MS` (default 5000).
- `client/.env`: `VITE_SERVER_URL` — `api/config.ts` throws at import if unset. Vite
  only exposes variables prefixed `VITE_`.

A new variable belongs in this list and in the README's Configuration section.
