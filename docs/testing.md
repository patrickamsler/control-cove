# Testing

Read before writing or debugging a test. Both packages have `test`, `test:watch`,
`test:coverage` and `test:types`.

## Client — Vitest + jsdom

Configured in the `test` block of `client/vite.config.ts` rather than a separate file,
since Vite and Vitest share the resolver.

- `src/setupTests.ts` registers the `@testing-library/jest-dom/vitest` matchers.
- `globals: true` (matching `server/`) is what lets `@testing-library/react` install its
  automatic cleanup.
- `test.env` supplies `VITE_SERVER_URL: ''`, because `api/config.ts` throws at
  **import** time when the variable is absent — and Vitest's automocking imports the
  real module to derive its shape.
- `test:types` runs `tsc -b --force` over `src` and `vite.config.ts`.

## Server — Vitest, colocated as `src/**/*.test.ts`

- Test files are excluded from `tsconfig.json` so the build never emits them into
  `dist/`; `tsconfig.test.json` type-checks them instead (`test:types`).
- `src/test/setup.ts` globally mocks `src/logger.ts` (its `DailyRotateFile` transport
  would otherwise write real files on import) and sets dummy `MQTT_*` env vars.
- Tests that touch the device lists mock `../domain/devices` with the fixtures in
  `src/test/fixtures.ts`, so they hold when the real device lists change. The mock
  specifier needs its `.js` extension (see [`build.md`](build.md)).
- `WebSocketService` has no tests: it constructs a socket.io `Server` in its constructor
  with no injection seam. Its logic lives in `registerWebSocketHandlers`, which is tested
  against a fake — put new socket behaviour there.
