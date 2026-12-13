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
| `set_switch`    | turns a light on or off, and waits for the light to confirm |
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

### Where things live

- **`mcp/registerMcpHandlers`**: the five tools and the read-only resources.
- **`mcp/routes.ts`**: mounts them on Streamable HTTP at `/mcp`.
- **`mcp/schemas.ts`**: the tool input schemas.

### Errors are answers

The other adapters drop bad input (`safeParse`, `logger.error`, `return`), because nobody
is waiting on a malformed socket frame. An MCP tool call always has an agent waiting, so
problems come back as `isError` results the agent can act on:

> No switch with id 999. Call list_switches to see the available ids.

The log line is still written as well.

### `set_switch` waits for the device

`DeviceService.setSwitch` is fire-and-forget: it publishes to the `commandTopic`, and the
state only changes when the device reports back on its `stateTopic`. Returning "ok" at
that point would tell an agent a light changed when it may be unplugged.

So `set_switch`:

1. subscribes to state changes **before** sending the command,
2. sends the command,
3. races the confirmation against `MCP_COMMAND_TIMEOUT_MS` (default 5000).

On timeout it returns an error that says exactly what is known: the command was
published, but the outcome is not known.

This is why `onSwitchChanged` / `onSensorChanged` return a disposer, and why
`DeviceService` calls `setMaxListeners(0)`: concurrent tool calls each hold a
short-lived listener.

### Schemas

`mcp/schemas.ts` is server-internal, like `mqtt/payloads.ts`. The tool surface an agent
sees is its own contract, not a mirror of the browser API. Tool _outputs_ do reuse the
shared DTOs.

Every field carries a `.describe()`. That text is what the agent reads to choose
arguments, so treat it as part of the interface.

### Transport

The transport at `/mcp` is **stateless**: `sessionIdGenerator: undefined`, and a fresh
`McpServer` for each request.

`enableJsonResponse: true` makes it reply with plain JSON instead of SSE. The server
sends no notifications of its own, so a stream would buy nothing, and a plain body is far
easier to read from `curl`.

### Origin guard

`index.ts` mounts a fully permissive `cors()`, so `/mcp` is wrapped in
`originValidation`. Without it, any web page on the LAN could switch the user's lights
from a browser.

- Requests with no `Origin` header pass. That covers every real MCP client, the
  Inspector included.
- localhost is always allowed; `MCP_ALLOWED_ORIGINS` adds more hostnames.

### Why there is no MCP UI in the repo

`/api-docs` can embed Swagger because `swagger-ui-dist` is a pre-built static bundle.
MCP has nothing like it:

- The Inspector is a standalone CLI app. It pulls in vite, react, ink and the native
  `@napi-rs/keyring`, which would not survive the arm64/armv7 image.
- Its old `inspector-client` split package is deprecated.
- The mountable third-party option brings React and a dozen other peers.
- A hand-written page was tried and removed: about 340 lines to maintain against a moving
  spec.
