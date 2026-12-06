# Build and module resolution

Read when a package fails to compile or resolve `@control-cove/shared`, when the client
runs stale code, or before changing a `tsconfig`, `shared/package.json` or
`client/vite.config.ts`.

## `shared` is built twice

`shared` is compiled to `dist/cjs` (for the server, via `main`) and `dist/esm` (for Vite,
via the `import` condition in `exports`). Both halves are load bearing:

- The server's `tsc` output is CommonJS, so it `require()`s the package.
- Vite would happily pre-bundle the CJS build instead — nothing breaks — but `shared`'s
  `require('zod')` then resolves through zod's own `require` condition to
  `zod/index.cjs`, whose `exports.x = ...` assignments defeat Rollup's tree-shaking, so
  the **whole** of zod lands in the bundle. Measured: 437 kB (gzip 137) with `dist/esm`,
  724 kB (gzip 186) without.

`scripts/write-module-type.js` stamps a `package.json` with the right `"type"` into each
output directory (it runs once up front in the watch script too, since `tsc -w` never
writes those files), and `shared/src` uses explicit `.js` import extensions so both
builds are genuinely loadable.

`npm run start:shared` runs `tsc -w` over **both** projects concurrently. Watching only
cjs would refresh the server and the `.d.ts` files while Vite kept serving a stale
`dist/esm`, so the client would type-check green against the new contract while running
the old code.

## Vite and the symlinked package

`@control-cove/shared` is installed as a symlinked `file:` dependency, so Vite would
leave it out of dependency pre-bundling and serve its bare `zod` import unbundled on every
reload; `optimizeDeps.include` in `client/vite.config.ts` opts it back in. If the client
fails to resolve the package after changing that layout, clear Vite's dep cache
(`rm -rf client/node_modules/.vite`).

## Server `"module": "node16"`

`server/tsconfig.json` uses `"module": "node16"` rather than `"commonjs"` because the
`@modelcontextprotocol/*` packages describe themselves only through an `exports` map,
which the implicit `node10` resolution cannot read. Emit is unchanged (CommonJS, since
`server/package.json` has no `"type": "module"`); the `require` condition supplies the
`.d.cts` types. The visible consequence: dynamic `import()` specifiers need explicit `.js`
extensions, which is why the `vi.mock` one-liners read `'../test/fixtures.js'`.
