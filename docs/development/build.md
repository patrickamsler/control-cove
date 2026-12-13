# Build and module resolution

This page is for when a package can't resolve `@control-cove/shared`, the client runs
old code, or you are about to change a `tsconfig`, `shared/package.json` or
`client/vite.config.ts`.

## Quick fixes

| Symptom                                                | Fix                                                             |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| `client` or `server` can't find `@control-cove/shared` | `npm run build:shared` (or keep `npm start` running)            |
| The client type-checks but runs the old contract       | make sure both halves of `shared` are being watched (see below) |
| Vite can't resolve the package after a layout change   | clear Vite's cache: `rm -rf client/node_modules/.vite`          |

## `shared` is built twice

`shared` compiles to two outputs:

- **`dist/cjs`** for the server, via `main`. The server's `tsc` output is CommonJS, so it
  `require()`s the package.
- **`dist/esm`** for Vite, via the `import` condition in `exports`.

### Why Vite needs the ESM build

Vite would happily pre-bundle the CJS build instead, and nothing would break. But then
`shared`'s `require('zod')` resolves to `zod/index.cjs`, whose `exports.x = ...`
assignments defeat Rollup's tree-shaking, and the **whole** of zod lands in the bundle.
Measured: 437 kB (gzip 137) with `dist/esm`, 724 kB (gzip 186) without.

### How both builds stay loadable

- `scripts/write-module-type.js` writes a `package.json` with the right `"type"` into
  each output folder. The watch script runs it once up front too, because `tsc -w` never
  writes those files.
- `shared/src` uses explicit `.js` import extensions.

### Why the watcher covers both builds

`npm run start:shared` runs `tsc -w` over **both** projects at once. Watching only the
CJS build would refresh the server and the `.d.ts` files while Vite kept serving a stale
`dist/esm`: the client would type-check against the new contract while running the old
code.

## Vite and the symlinked package

`@control-cove/shared` is installed as a symlinked `file:` dependency. Vite leaves
symlinked packages out of dependency pre-bundling, which would mean serving its bare
`zod` import unbundled on every reload. `optimizeDeps.include` in
`client/vite.config.ts` opts it back in.

## Why the server uses `"module": "node16"`

`server/tsconfig.json` uses `"module": "node16"` rather than `"commonjs"`, because the
`@modelcontextprotocol/*` packages describe themselves only through an `exports` map,
which the older `node10` resolution can't read.

The emitted code is unchanged: still CommonJS, since `server/package.json` has no
`"type": "module"`. The `require` condition supplies the `.d.cts` types.

The one visible side effect: dynamic `import()` specifiers need explicit `.js`
extensions. That is why the `vi.mock` one-liners read `'../test/fixtures.js'`.
