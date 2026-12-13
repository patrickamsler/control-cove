# Architecture

This page is for anyone changing how data moves between the MQTT broker, the server and
the browser, or adding a device type, a DTO field or a socket event.

## The big picture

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

Every adapter points at `DeviceService`. No two adapters talk to each other.

## Server layers

`server/src` has one core and four adapters around it:

- **`domain/`** holds the device config and `DeviceService`. It imports no transport.
- **`mqtt/`, `http/`, `ws/` and `mcp/`** are adapters. Each one calls `DeviceService`
  and never reaches into another adapter.

### What each part does

- **`mqtt/MqttClient`**: the single MQTT connection, with one listener per topic. A later
  `subscribeToTopic` on the same topic replaces the earlier listener. Sessions are
  clean, so it tracks `connectedBefore` and re-subscribes every stored topic on
  reconnect instead of re-running the `onConnect` wiring.
- **`mqtt/MqttDeviceGateway`**: parses broker payloads with the zod schemas in
  `mqtt/payloads.ts`, then calls `DeviceService.applySensorReading` /
  `applySwitchState`. It also implements `SwitchCommandPort`, publishing `on`/`off` to a
  switch's `commandTopic`.
- **`domain/DeviceService`**: merges the static device config with the latest known
  state and fires `switch` / `sensor` change callbacks. Nothing is persisted: state is
  empty after a restart until devices publish again. Unknown values are **absent** from
  the DTOs, never `null`.
- **`ws/registerWebSocketHandlers`**: sends `initial` to each new socket, fans
  `DeviceService` changes out as `switch` / `sensor`, and validates incoming
  `updateSwitch` payloads.
- **`http/routes`**: `GET /api/switches` and `GET /api/sensors`. `http/openapi.ts`
  builds the OpenAPI document served at `/api-docs` (UI) and `/api-docs.json`.
- **`mcp/`**: the tools and resources for AI agents. See [MCP internals](mcp.md).

### Wiring order in `index.ts`

`server/src/index.ts` builds every service by hand and injects them (there is no DI
container). The order matters:

1. `MqttDeviceGateway` is built first, because it is the `SwitchCommandPort` that
   `DeviceService` needs.
2. `DeviceService` is built with the gateway.
3. `gateway.start(deviceService)` is called last, because the gateway pushes readings
   into `DeviceService`.

MQTT subscriptions and socket handlers are registered only inside the `connectToBroker`
callback, so they wait for the first successful broker connection. The REST routes and
the MCP router are registered straight away, so they serve device names even with no
broker.

### Bad input

The socket and MQTT adapters handle bad input the same way: `safeParse`, `logger.error`,
`return`. Nobody is waiting on a malformed frame, so dropping it is enough. MCP is
different, because an agent _is_ waiting; see [MCP internals](mcp.md#errors-are-answers).

## Contracts

### DTOs are shared, not copied

`shared/` exports zod schemas and the types inferred from them, and both packages import
them from `@control-cove/shared`. Change a field there and both sides fail to compile
until they agree. There is no manual sync step.

### Socket events

`ServerToClientEvents` / `ClientToServerEvents` in `shared/src/events.ts` are plugged
into socket.io's generics on both ends, so event names and payload shapes are checked at
compile time.

- Server sends: `initial` (full snapshot on connect), `switch`, `sensor`
- Server receives: `updateSwitch`

REST and socket.io carry the **same** DTOs. The endpoints return arrays of them; the
events carry one device at a time.

### The broker's wire format is not the API

The MQTT payload schemas in `server/src/mqtt/payloads.ts` are deliberately separate from
the DTOs and stay inside the server.

## Devices

The user-facing side (file format, payloads) is in the [devices guide](../guides/devices.md).
In code:

- `domain/devices.ts` loads `sensor-config.json` and `switch-config.json`, validates
  them with zod at startup (unique ids, non-empty topics) and exports typed `switches` /
  `sensors` arrays plus `findSwitchById(id)` / `findSensorById(id)`.
- Everything imports from `devices.ts`, never the JSON files directly.
- The numeric `id` is the key across REST, socket events and the state maps. It is
  unique only **within** a device type.

### Sensor `device_id` stays on the server

Sensor payloads may carry an optional `device_id`. `DeviceService` stores it (falling
back to the topic when the device sends none) on its `SensorReading`, readable with
`getSensorReading(id)`, for logging and for `get_sensor`. It is deliberately left out of
`SensorDto`, so it never reaches the browser.

Switches have no `device_id`: the old value was only a substring of `stateTopic`, which
`findSwitchById(id)` already provides.

## Client

- **`api/`**: the REST fetch and the socket factory, both reading `api/config.ts`.
- **`hooks/useDevices.ts`**: all device state (REST snapshot, socket `initial`, live
  updates, `setSwitch`).
- **Components** are presentational. `App.tsx` holds layout only.

REST responses are validated with the shared schemas, so a server/client mismatch shows
up as an error instead of as `undefined` deep inside a component.
