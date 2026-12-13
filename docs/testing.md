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

### Socket behaviour goes in `registerWebSocketHandlers`

`WebSocketService` has no tests: it creates a socket.io `Server` in its constructor and
gives no way to inject a fake. Its logic lives in `registerWebSocketHandlers`, which is
tested against a fake, so put new socket behaviour there.
