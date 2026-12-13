# Control Cove

[![Tests](https://github.com/patrickamsler/control-cove/actions/workflows/tests.yml/badge.svg)](https://github.com/patrickamsler/control-cove/actions/workflows/tests.yml)
[![Release](https://github.com/patrickamsler/control-cove/actions/workflows/release.yml/badge.svg)](https://github.com/patrickamsler/control-cove/actions/workflows/release.yml)

A small home-automation dashboard for MQTT devices. Watch temperature and humidity
sensors and switch lights on and off from the browser, or let an AI agent do it for you.

![The Control Cove dashboard](docs/images/dashboard.png)

```mermaid
flowchart LR
    broker[(MQTT broker)] <--> server[Control Cove server]
    server <-->|REST + WebSocket| browser[Browser]
    server <-->|MCP| agent[AI agent]
```

Only the server talks to your MQTT broker; the browser and AI agents talk to the server.

## Quick start

### Try it

You need Docker. This starts Control Cove together with a local MQTT broker:

```bash
git clone https://github.com/patrickamsler/control-cove.git
cd control-cove
docker compose -f docker/docker-compose.yaml up --build
```

Open <http://localhost:8080>. You'll see the sample devices, empty until something
publishes to them; [Devices](docs/devices.md#try-it-without-hardware) shows how to
fake a reading.

### Develop locally

To work on the code, run the server and client on your machine against a local
Mosquitto broker in Docker. You need Node.js and Docker.

```bash
cp server/.env.example server/.env       # points at the local broker
cp client/.env.example client/.env       # points at the local server
docker compose -f docker/docker-compose.yaml up -d mosquitto
npm install
npm run install:all
npm start
```

Open <http://localhost:3000>. The client reloads as you edit, and so does the server.
To connect to your real broker instead, change `MQTT_URL` and the credentials in
`server/.env` (see [Configuration](docs/configuration.md)).

No devices yet? [Play them by hand](docs/devices.md#try-it-without-hardware) with
`mosquitto_pub`, and watch the commands the dashboard sends.

Run the tests with `npm test`. Every other script is in `package.json`.

## Where to go next

| I want to…                             | Read                                   |
| -------------------------------------- | -------------------------------------- |
| add my own lights and sensors          | [Devices](docs/devices.md)             |
| see every setting                      | [Configuration](docs/configuration.md) |
| run it on a server or Raspberry Pi     | [Deployment](docs/deployment.md)       |
| let an AI agent control my home        | [AI agents (MCP)](docs/mcp.md)         |
| read device data from my own scripts   | [HTTP API](docs/api.md)                |
| understand how the code fits together  | [Architecture](docs/architecture.md)   |
| fix a build or module-resolution error | [Build](docs/build.md)                 |
| write or debug a test                  | [Testing](docs/testing.md)             |
| get a Claude review on a pull request  | [Code review](docs/code-review.md)     |
| learn the words we use                 | [Glossary](GLOSSARY.md)                |

Each page starts with the how-to and ends with a "How it works" section for contributors.

Built with TypeScript: React on the client, Node/Express and socket.io on the server.
