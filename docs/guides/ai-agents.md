# AI agents (MCP)

This page shows how to let an AI agent such as Claude read your sensors and switch your
lights.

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
| `set_switch`    | turns a light on or off, and waits for the light to confirm |
| `list_sensors`  | lists every sensor with its latest temperature and humidity |
| `get_sensor`    | reads one sensor by id                                      |

Read-only resources are also available: `devices://all`, `switch://{id}` and
`sensor://{id}`.

## `set_switch` tells the truth

When the agent switches a light, Control Cove waits until the light itself reports its new
state. If the light is unplugged or offline, the agent hears that, instead of a hopeful
"done".

The wait lasts up to 5 seconds. Change it with `MCP_COMMAND_TIMEOUT_MS` (see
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

It opens in your browser and lets you call each tool and look at the results.

## Further reading

How the MCP layer is built, and why: [MCP internals](../development/mcp.md).
