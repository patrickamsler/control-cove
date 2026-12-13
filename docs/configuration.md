# Configuration

This page lists every setting Control Cove reads. Use it when you set up a dev machine or
start the Docker image.

## For local development

Create two files. Both are gitignored, so your credentials stay out of the repo.

`server/.env`:

```bash
HTTP_PORT=3001
MQTT_URL=mqtt://localhost:1883
MQTT_USERNAME=dev
MQTT_PASSWORD=dev
LOG_PATH=./logs
```

`client/.env`:

```bash
VITE_SERVER_URL=http://localhost:3001
```

The client dev server runs on port 3000 and calls the API on 3001, so `HTTP_PORT` and
`VITE_SERVER_URL` must agree.

## For Docker

The image reads real environment variables, not a `.env` file. Pass them with `-e` or
in a compose file:

```bash
docker run -p 8080:8080 \
  -e MQTT_URL=mqtt://broker:1883 \
  -e MQTT_USERNAME=me -e MQTT_PASSWORD=secret \
  patrickamsler/control-cove:latest
```

See [Deployment](deployment.md) for the full setup.

## All settings

### Server

| Variable                 | Required | Default                                       | What it does                                                                                            |
| ------------------------ | -------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `MQTT_URL`               | yes      | —                                             | Address of your MQTT broker, e.g. `mqtt://192.168.1.2:1883`.                                            |
| `MQTT_USERNAME`          | yes      | —                                             | Broker username. The server refuses to start without one, so set any value if your broker is anonymous. |
| `MQTT_PASSWORD`          | yes      | —                                             | Broker password. Same rule as the username.                                                             |
| `HTTP_PORT`              | no       | `8080`                                        | Port for the web UI, API and `/mcp`. Use `3001` in development.                                         |
| `LOG_PATH`               | no       | `logs` (dev), `/var/log/control-cove` (image) | Folder for the daily log files. Must be writable.                                                       |
| `LOG_LEVEL`              | no       | `info`                                        | `error`, `warn`, `info` or `debug`.                                                                     |
| `MCP_ALLOWED_ORIGINS`    | no       | localhost only                                | Comma-separated hostnames whose web pages may call `/mcp`. See [AI agents](mcp.md).                     |
| `MCP_COMMAND_TIMEOUT_MS` | no       | `5000`                                        | How long `set_switch` waits for a light to confirm.                                                     |
| `NODE_ENV`               | no       | `production` in the image                     | Not read by Control Cove itself; Express uses it.                                                       |

Real environment variables always win over values in `server/.env`.

### Client

| Variable          | Required    | What it does                                                                                                                                                                    |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SERVER_URL` | yes, in dev | Where the browser finds the server. Baked in when the client is **built**, so changing it later has no effect. The Docker image builds it empty, which means "the same origin". |

The client refuses to load if `VITE_SERVER_URL` is missing. Only override it in the image
(`--build-arg VITE_SERVER_URL=https://…`) if you host the client separately from the
server.

## Adding a new setting

Add a row to the right table on this page. This is the only list, so nothing else needs
updating.

## How settings are read

- `dotenv.config()` loads `server/.env` but never overrides real environment variables.
  That is why the Docker image carries no `.env` file and uses real variables only.
- `client/.env` and `server/.env` (plus `.env.production`) are gitignored.
- Vite only exposes variables that start with `VITE_`, and bakes them in at build time.
