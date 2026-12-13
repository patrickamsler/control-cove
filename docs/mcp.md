# AI agents (MCP)

This page shows how to let an AI agent such as Claude read your sensors and switch your
lights, and how the `/mcp` endpoint works inside.

Control Cove speaks the [Model Context Protocol](https://modelcontextprotocol.io) at
`/mcp`.

## Connect an agent

Point any MCP client at the endpoint. With Claude Code:

```bash
claude mcp add --transport http control-cove http://localhost:8080/mcp
```

In development the server runs on port 3001, so use `http://localhost:3001/mcp`.

Then just ask: _"Is it warmer in the living room or the bathroom?"_ or _"Turn off the
kitchen light."_

## What the agent can do

| Tool            | What it does                                                |
| --------------- | ----------------------------------------------------------- |
| `list_switches` | lists every switch with its id, name and latest known state |
| `get_switch`    | reads one switch by id                                      |
| `set_switch`    | turns a switch on or off, and waits for it to confirm       |
| `list_sensors`  | lists every sensor with its latest temperature and humidity |
| `get_sensor`    | reads one sensor by id                                      |

Read-only resources are also available: `devices://all`, `switch://{id}` and
`sensor://{id}`.

When the agent switches a light, Control Cove waits until the light itself reports its new
state. If the light is unplugged or offline, the agent hears that, instead of a hopeful
"done". The wait lasts up to 5 seconds; change it with `MCP_COMMAND_TIMEOUT_MS` (see
[Configuration](configuration.md)).

## Security

Anything that can reach `/mcp` can switch your lights, so keep the server on your home
network.

Web pages in a browser get extra protection: only pages served from `localhost` may call
`/mcp`. To allow other hostnames, list them in `MCP_ALLOWED_ORIGINS`. Agents and other
non-browser clients are not affected by this check.

## Try the tools by hand

With the dev server running, start the official MCP Inspector:

```bash
npm run mcp:inspect --prefix server
```

It opens in your browser and lets you call each tool and look at the results. It
connects to `http://localhost:3001/mcp`, the dev `HTTP_PORT` from `server/.env`.

## How it works

The reasons behind the design (why errors come back as answers, why `set_switch`
subscribes before it commands, the stateless transport, the origin guard) are written as
comments next to the code in `server/src/mcp/`. Why there is no MCP UI in the repo is
recorded in [ADR 0001](adr/0001-no-mcp-ui-in-repo.md).
