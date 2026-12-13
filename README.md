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
publishes to them; [Devices](docs/guides/devices.md#try-it-without-hardware) shows how to
fake a reading.

### Develop

You need Node.js and Docker.

1. Create `server/.env` and `client/.env` as shown in
   [Configuration](docs/guides/configuration.md#for-local-development).
2. Start the broker: `docker compose -f docker/docker-compose.yaml up mosquitto`
3. Install: `npm run install:all`
4. Run: `npm start`, then open <http://localhost:3000>.

Run the tests with `npm test`. Every other script is in `package.json`.

## Where to go next

| I want to…                             | Read                                                       |
| -------------------------------------- | ---------------------------------------------------------- |
| add my own lights and sensors          | [Devices](docs/guides/devices.md)                          |
| see every setting                      | [Configuration](docs/guides/configuration.md)              |
| run it on a server or Raspberry Pi     | [Deployment](docs/guides/deployment.md)                    |
| let an AI agent control my home        | [AI agents (MCP)](docs/guides/ai-agents.md)                |
| read device data from my own scripts   | [HTTP API](docs/guides/api.md)                             |
| understand how the code fits together  | [Architecture](docs/development/architecture.md)           |
| fix a build or module-resolution error | [Build](docs/development/build.md)                         |
| write or debug a test                  | [Testing](docs/development/testing.md)                     |
| change the MCP endpoint                | [MCP internals](docs/development/mcp.md)                   |
| change the Docker image                | [Docker image internals](docs/development/docker-image.md) |
| understand how versions are released   | [Releases](docs/development/releases.md)                   |
| learn the words we use                 | [Glossary](GLOSSARY.md)                                    |

Built with TypeScript: React on the client, Node/Express and socket.io on the server.
