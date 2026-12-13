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

The test setup lives in the `test` block of `client/vite.config.ts`, not a separate file,
because Vite and Vitest share the same resolver.

- `src/setupTests.ts` registers the `@testing-library/jest-dom/vitest` matchers.
- `globals: true` (as in `server/`) lets `@testing-library/react` clean up
  automatically after each test.
- `test.env` sets `VITE_SERVER_URL: ''`. `api/config.ts` throws at **import** time when
  the variable is missing, and Vitest's automocking imports the real module to learn its
  shape.
- `test:types` runs `tsc -b --force` over `src` and `vite.config.ts`.

## Server: Vitest, tests next to the code

Tests sit beside the code as `src/**/*.test.ts`.

- Test files are excluded from `tsconfig.json`, so the build never puts them in `dist/`.
  `tsconfig.test.json` type-checks them instead (`test:types`).
- `src/test/setup.ts` mocks `src/logger.ts` for every test (its `DailyRotateFile`
  transport would otherwise write real files on import) and sets dummy `MQTT_*`
  variables.

### Mocking the device list

Tests that touch devices mock `../domain/devices` with the fixtures in
`src/test/fixtures.ts`, so they keep passing when the real device lists change. The mock
path needs its `.js` extension; see [Build](build.md#why-the-server-uses-module-node16).

### Socket behaviour goes in `registerWebSocketHandlers`

`WebSocketService` has no tests: it creates a socket.io `Server` in its constructor and
gives no way to inject a fake. Its logic lives in `registerWebSocketHandlers`, which is
tested against a fake, so put new socket behaviour there.
