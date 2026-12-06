# MCP layer

Read before changing anything under `server/src/mcp/` or the `/mcp` endpoint.

`mcp/registerMcpHandlers` holds the five agent-facing tools (`list_switches`,
`get_switch`, `set_switch`, `list_sensors`, `get_sensor`) plus read-only resources
(`devices://all`, `switch://{id}`, `sensor://{id}`); `mcp/routes.ts` mounts them on
Streamable HTTP at `/mcp`.

## Errors are answers

Every other adapter drops bad input (`safeParse`, `logger.error`, `return`) because a
malformed socket frame has no one waiting on it. An MCP tool call always has an agent
waiting, so problems come back as `isError` results it can act on (`No switch with id
999. Call list_switches to see the available ids.`). The log line is kept as well.

## `set_switch` waits for the device

`DeviceService.setSwitch` is fire-and-forget: it publishes to the `commandTopic` and the
state map only moves when the device reports back on its `stateTopic`. Returning "ok"
there would tell an agent a light changed when it may be unplugged, so `set_switch`
subscribes _before_ commanding, then races the confirmation against
`MCP_COMMAND_TIMEOUT_MS` (default 5000). On timeout it returns an error that states
exactly what is known — the command was published, the outcome is not.

This is why `onSwitchChanged` / `onSensorChanged` return a disposer, and why
`DeviceService` calls `setMaxListeners(0)`: concurrent tool calls each hold a
short-lived listener.

## Schemas

`mcp/schemas.ts` holds the tool input schemas and is server-internal, like
`mqtt/payloads.ts` — the tool surface an agent sees is its own contract, not a mirror of
the browser API. Tool _outputs_ reuse the shared DTOs. Every field carries a
`.describe()`; that text is what the agent reads to choose arguments, so it is load
bearing.

## Transport

The transport at `/mcp` is **stateless**: `sessionIdGenerator: undefined`, and a fresh
`McpServer` per request. `enableJsonResponse: true` makes it answer with plain JSON
instead of SSE — no server-initiated notifications are sent, so the stream buys nothing,
and a plain body is far easier to read from `curl`.

Because `index.ts` mounts a fully permissive `cors()`, `/mcp` is wrapped in
`originValidation` — without it any page on the LAN could toggle the user's lights from
a browser. Requests with no `Origin` header (every real MCP client, the Inspector
included) pass; `MCP_ALLOWED_ORIGINS` extends the list beyond localhost.

## Trying it by hand: the Inspector, not an in-repo UI

`npm run mcp:inspect --prefix server` runs `npx @modelcontextprotocol/inspector
--server-url http://localhost:3001/mcp --transport http` (the port is `server/.env`'s dev
`HTTP_PORT`; the image uses 8080).

There is deliberately no MCP UI in this repo. `/api-docs` can embed Swagger because
`swagger-ui-dist` is a pre-built static bundle; MCP has no equivalent. The Inspector is a
standalone CLI app (it pulls vite, react, ink and the native `@napi-rs/keyring`, which
would not survive the arm64/armv7 image), its old `inspector-client` split package is
deprecated, and the mountable third-party option carries React and a dozen other peers.
A hand-written page was tried and removed — it was ~340 lines to maintain against a
moving spec.
