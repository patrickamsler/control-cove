# AGENTS.md

Control Cove: an MQTT home-automation dashboard. Three packages with no workspaces —
`shared/` (zod DTO schemas), `client/` (React + Vite), `server/` (Express + socket.io +
MCP). Scripts live in each `package.json`; the root one drives all three.

## Commands

```bash
npm run install:all                        # install all three, building shared first
npm start                                  # shared watch + client :3000 + server
docker compose -f docker/docker-compose.yaml up mosquitto   # local MQTT broker
npm test                                   # client then server
npm run test:types --prefix <client|server>
npm test --prefix <client|server> -- -t "name"              # single test
npm run lint --prefix client               # client only; server has none
npm run format                             # prettier (also runs on commit)
```

## Rules every change needs

- **Build `shared` first.** Both apps read `shared/dist`, not its source: after editing
  `shared/src`, run `npm run build:shared` or keep `npm start` running.
- **The server is the only MQTT participant.** The browser talks REST + socket.io only.
- **Adapters go through the domain.** `server/src/domain/` imports no transport;
  `mqtt/`, `http/`, `ws/`, `mcp/` each call `DeviceService` and never each other.
- **DTOs live in `shared/`.** Change a field there and let both packages' compilers show
  you every call site.
- **Log with `logger`** (`server/src/logger.ts`) in server code.
- **Commits are conventional** (commitlint hook); `feat:` / `fix:` / `BREAKING CHANGE`
  set the release version.

## Docs — read the one matching your task

- [`docs/development/architecture.md`](docs/development/architecture.md) — data flow,
  server wiring order, socket/DTO contracts, adding a device, client structure.
- [`docs/development/mcp.md`](docs/development/mcp.md) — the `/mcp` tools, `set_switch`
  confirmation, origin guard, Inspector.
- [`docs/development/testing.md`](docs/development/testing.md) — writing or debugging
  tests, mocks, fixtures.
- [`docs/development/build.md`](docs/development/build.md) — resolution errors, stale
  client code, tsconfig or Vite config changes.
- [`docs/development/docker-image.md`](docs/development/docker-image.md) — Dockerfile,
  static serving, logging.
- [`docs/development/releases.md`](docs/development/releases.md) — release workflow,
  version tags, Docker Hub publishing.
- [`docs/guides/configuration.md`](docs/guides/configuration.md) — every environment
  variable; add a new one to its table.
- `docs/guides/` — user-facing how-tos; update the matching one when behaviour users see
  changes.

## Agent skills

- Issue tracker: GitHub Issues via `gh` — [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md).
- Triage labels: the five defaults — [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- Domain docs: single context, `GLOSSARY.md` + `docs/adr/` at the root —
  [`docs/agents/domain.md`](docs/agents/domain.md).

## Boundaries

- **Ask before adding a dependency.** Name the package and why the existing ones fall
  short, then wait for a yes before installing it.
- **Commit only when explicitly told to.** Leave finished work staged or in the working
  tree and say it is ready.
- **Commit messages carry no `Co-Authored-By` or other attribution lines** — the
  conventional-commit message alone.
