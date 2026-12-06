# Architecture

Read before changing how data flows between the broker, the server's adapters and the
browser, or before adding a device, DTO field or socket event.

```mermaid
flowchart LR
    broker[(MQTT broker)]
    browser[Browser client]
    agent[AI agent]

    subgraph server [server/src]
        subgraph mqtt [mqtt/]
            gateway[MqttDeviceGateway]
            client[MqttClient]
        end
        service[domain/DeviceService]
        http[http/ REST + Swagger]
        ws[ws/ socket.io]
        mcp[mcp/ tools + resources]
    end

    broker <-->|topics| client
    client --> gateway
    gateway -->|readings, switch state| service
    service -->|SwitchCommandPort: on / off| gateway

    http --> service
    ws --> service
    mcp --> service

    browser -->|GET /api/*| http
    browser <-->|initial, switch, sensor / updateSwitch| ws
    agent -->|POST /mcp| mcp
```

Adapters only ever point at `DeviceService`; there is no edge between two adapters.

## Server layering

`server/src` is layered: `domain/` holds the device config and `DeviceService` and
imports no transport; `mqtt/`, `http/`, `ws/` and `mcp/` are adapters over it. Each
calls `DeviceService` and never reaches into another adapter.

Wiring happens in `server/src/index.ts`: services are constructed manually and injected
by hand (no DI container). Construction order matters — `MqttDeviceGateway` is the
`SwitchCommandPort` that `DeviceService` needs, and `DeviceService` is what the gateway
pushes readings into, so the gateway is built first and `gateway.start(deviceService)` is
called last. MQTT subscriptions and websocket handlers are registered only inside the
`connectToBroker` callback, so nothing is wired until the first successful broker
connection. The REST routes and the MCP router are registered unconditionally and serve
device names without a broker.

- `mqtt/MqttClient` — single mqtt client, one listener per topic (a later
  `subscribeToTopic` on the same topic replaces the previous listener). Sessions are
  clean, so it tracks `connectedBefore` and re-subscribes all stored topics on reconnect
  rather than re-running the `onConnect` wiring.
- `mqtt/MqttDeviceGateway` — parses broker payloads with the zod schemas in
  `mqtt/payloads.ts` and calls `DeviceService.applySensorReading` / `applySwitchState`;
  implements `SwitchCommandPort` to publish `on`/`off` to a switch's `commandTopic`.
- `domain/DeviceService` — merges the static device config with the latest known state
  and emits `switch` / `sensor` change callbacks. Nothing is persisted; state is empty
  after restart until devices publish. Unknown values stay **absent** from the DTOs
  rather than null.
- `ws/registerWebSocketHandlers` — emits `initial` to each new socket, fans
  `DeviceService` changes out as `switch` / `sensor`, and validates inbound
  `updateSwitch` payloads.
- `http/routes` — `GET /api/switches`, `GET /api/sensors`; `http/openapi.ts` builds the
  OpenAPI document served at `/api-docs` (UI) and `/api-docs.json`.
- `mcp/` — the agent-facing tools and resources; see [`mcp.md`](mcp.md).

Bad input on the socket and MQTT adapters is handled the same way: `safeParse`,
`logger.error`, `return` — a malformed frame has no one waiting on it. (MCP differs; see
[`mcp.md`](mcp.md).)

## Contracts

**DTOs are shared, not duplicated.** `shared/` exports zod schemas and the types inferred
from them; both packages import from `@control-cove/shared`. Add or change a field there
and both sides fail to compile until they agree — there is no manual sync step.

**Socket events** — `ServerToClientEvents` / `ClientToServerEvents` in
`shared/src/events.ts`, applied to socket.io's generics on both ends, so event names and
payload shapes are compile-time checked. Emitted: `switch` | `sensor` | `initial`;
received: `updateSwitch`. REST and WebSocket carry the **same** DTOs: the endpoints
return arrays of them, the events carry one at a time.

**The broker's wire format is not the API.** The MQTT payload schemas
(`server/src/mqtt/payloads.ts`) are deliberately separate and server-internal.

## Devices

Devices are configured, not discovered. `server/src/domain/sensor-config.json` (id, name,
statusTopic) and `switch-config.json` (id, name, commandTopic, stateTopic) hold the raw
device lists; `domain/devices.ts` loads both, validates them with zod at startup (unique
ids, non-empty topics) and exports typed `switches` / `sensors` arrays plus
`findSwitchById(id)` / `findSensorById(id)`. Everything imports from `devices.ts`, never
the JSON files directly.

The numeric `id` is the key used across REST, websocket events and the state maps, and
is unique only **within** a device type — switch 1 and sensor 1 are different devices.

Payloads: switch state topics carry the plain strings `on`/`off` (anything else is logged
and ignored); sensor status topics carry JSON with numeric `temperature`/`humidity` plus
an optional `device_id` (malformed payloads are logged and dropped).

`device_id` is **server-internal**: the payload's value (falling back to the topic when
the device sends none) is stored on `DeviceService`'s `SensorReading` and read back with
`getSensorReading(id)`, for logging and for `get_sensor`. It is deliberately absent from
`SensorDto`, so it never reaches the browser. Switches have no `device_id` — the old
value was just a substring of `stateTopic`, which `findSwitchById(id)` already provides.

## Client

`api/` (REST fetch + socket factory, both reading `api/config.ts`),
`hooks/useDevices.ts` (all device state — REST snapshot, socket `initial`, live updates,
`setSwitch`), and presentational components. `App.tsx` holds layout only. REST responses
are validated with the shared schemas, so a server/client mismatch surfaces as an error
rather than as `undefined` deep in a component.
