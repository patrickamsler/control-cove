# Testing

This page is for writing or debugging a test.

## Running tests

```bash
npm test                                    # client, then server
npm test --prefix server -- -t "set_switch" # one test by name
npm run test:types --prefix client          # type-check the tests
```

Both `client/` and `server/` also have `test:watch` and `test:coverage`.

## Client: Vitest + jsdom

- The test setup lives in the `test` block of `client/vite.config.ts`, not a separate
  file, because Vite and Vitest share the same resolver.
- `globals: true` (as in `server/`) lets `@testing-library/react` clean up
  automatically after each test.

## Server: Vitest, tests next to the code

- Tests sit beside the code as `src/**/*.test.ts`.
- They are excluded from `tsconfig.json`, so the build never puts them in `dist/`;
  `tsconfig.test.json` type-checks them instead (`test:types`).
- `src/test/setup.ts` runs before every test; its comments explain what it mocks and
  why.

### The device list in tests

Tests that touch devices construct `DeviceService` (and `MqttDeviceGateway`) with
`testDeviceConfig` from `src/test/fixtures.ts`, so they keep passing when the real device
lists change. Nothing needs mocking: the config is passed in, never imported.

### Socket behaviour is tested over a real socket

`ws/socketAdapter.test.ts` starts `startSocketAdapter` on an HTTP server on a random port
and talks to it with a real `socket.io-client`, so event names and payloads are tested as
they travel. Call `close()` on the adapter after each test. To check that the server
ignored an inbound event, send a valid one after it and wait for that: events on one
socket are handled in order.

### MQTT behaviour is tested against a real broker

`mqtt/MqttDeviceGateway.test.ts` runs the gateway against an in-process `aedes` broker
from `src/test/mqttBroker.ts`: the broker plays the devices and records what the gateway
publishes. Its comments cover outages and reconnect timing.
