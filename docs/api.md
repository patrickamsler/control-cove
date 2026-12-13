# HTTP API

This page is for anyone who wants to read device data from their own scripts or apps.

## Endpoints

| Endpoint            | Returns                                                     |
| ------------------- | ----------------------------------------------------------- |
| `GET /api/switches` | every switch with its latest known state                    |
| `GET /api/sensors`  | every sensor with its latest temperature and humidity       |
| `GET /api-docs`     | interactive API docs (Swagger UI) — the full schema is here |
| `POST /mcp`         | the endpoint for AI agents; see [AI agents](mcp.md)         |

Example:

```bash
curl http://localhost:8080/api/sensors
```

```json
[
  {
    "id": 1,
    "name": "Living Room climate",
    "temperature": 21.5,
    "humidity": 48
  },
  { "id": 2, "name": "Bathroom climate" }
]
```

A value that hasn't been reported since the server started is simply **missing** from the
response, as with the bathroom above. It is never `null`.

## Live updates and switching lights

The REST API is read-only. The dashboard switches lights and receives live updates over a
socket.io connection. Its events are described in
[Architecture → Contracts](architecture.md#contracts).

To switch a light from a script, the simplest route is the `set_switch` tool on
[`/mcp`](mcp.md).
