# MCP internals

This page is for changing anything under `server/src/mcp/` or the `/mcp` endpoint. To use
the endpoint, see the [AI agents guide](../guides/ai-agents.md).

## Where things live

- **`mcp/registerMcpHandlers`**: the five tools (`list_switches`, `get_switch`,
  `set_switch`, `list_sensors`, `get_sensor`) and the read-only resources
  (`devices://all`, `switch://{id}`, `sensor://{id}`).
- **`mcp/routes.ts`**: mounts them on Streamable HTTP at `/mcp`.
- **`mcp/schemas.ts`**: the tool input schemas.

## Errors are answers

The other adapters drop bad input (`safeParse`, `logger.error`, `return`), because nobody
is waiting on a malformed socket frame. An MCP tool call always has an agent waiting, so
problems come back as `isError` results the agent can act on:

> No switch with id 999. Call list_switches to see the available ids.

The log line is still written as well.

## `set_switch` waits for the device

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

## Schemas

`mcp/schemas.ts` is server-internal, like `mqtt/payloads.ts`. The tool surface an agent
sees is its own contract, not a mirror of the browser API. Tool _outputs_ do reuse the
shared DTOs.

Every field carries a `.describe()`. That text is what the agent reads to choose
arguments, so treat it as part of the interface.

## Transport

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

## Trying it by hand

`npm run mcp:inspect --prefix server` runs:

```bash
npx @modelcontextprotocol/inspector --server-url http://localhost:3001/mcp --transport http
```

The port is the dev `HTTP_PORT` from `server/.env`; the image uses 8080.

### Why there is no MCP UI in the repo

`/api-docs` can embed Swagger because `swagger-ui-dist` is a pre-built static bundle.
MCP has nothing like it:

- The Inspector is a standalone CLI app. It pulls in vite, react, ink and the native
  `@napi-rs/keyring`, which would not survive the arm64/armv7 image.
- Its old `inspector-client` split package is deprecated.
- The mountable third-party option brings React and a dozen other peers.
- A hand-written page was tried and removed: about 340 lines to maintain against a moving
  spec.
