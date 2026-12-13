# Architecture

This page is for anyone changing how data moves between the MQTT broker, the server and
the browser. What each file does, and why, is in its header comment; this page gives the
picture no single file shows.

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
    browser <-->|initial, switch, sensor / switchCommand| ws
    agent -->|POST /mcp| mcp
```

## The layer rule

`server/src/domain/` holds the device config and `DeviceService`, and imports no
transport. `mqtt/`, `http/`, `ws/` and `mcp/` are adapters around it: each one calls
`DeviceService`, and no adapter calls another.

A Command's Confirmation is tracked in the domain too: `commandSwitch` resolves with
whether the Switch reported back in time, and each adapter decides whether to wait for
it. `set_switch` waits; the socket does not.

## Contracts

- **DTOs are shared, not copied.** `shared/` exports zod schemas and their inferred
  types; client and server both import them. Change a field there and both sides fail to
  compile until they agree.
- **REST and socket.io carry the same DTOs.** The endpoints return arrays of them; the
  socket events carry one device at a time. The server sends `initial` (a full snapshot
  on connect), `switch` and `sensor`, and receives `switchCommand`. The event maps live in
  `shared/src/events.ts`.
- **The broker's wire format is not the API.** The MQTT payload schemas in
  `server/src/mqtt/payloads.ts` stay inside the server.
