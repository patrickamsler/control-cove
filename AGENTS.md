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

The reason behind a piece of code belongs in a comment beside it; a doc holds only what
no single file shows, and a decision about code that does not exist goes in `docs/adr/`.

- [`docs/architecture.md`](docs/architecture.md) — data flow, the layer rule,
  socket/DTO contracts.
- [`docs/devices.md`](docs/devices.md) — device config files and MQTT payloads.
- [`docs/mcp.md`](docs/mcp.md) — the `/mcp` tools and how to connect an agent.
- [`docs/configuration.md`](docs/configuration.md) — every environment variable; add a
  new one to its table.
- [`docs/deployment.md`](docs/deployment.md) — Docker image, compose, release workflow.
- [`docs/build.md`](docs/build.md) — resolution errors, stale client code, tsconfig or
  Vite config changes.
- [`docs/testing.md`](docs/testing.md) — writing or debugging tests, mocks, fixtures.
- [`docs/api.md`](docs/api.md) — REST endpoints and Swagger.
- [`docs/code-review.md`](docs/code-review.md) — on-demand Claude PR reviews.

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
- **Commits and pull requests carry no `Co-Authored-By`, "Generated with" or other
  attribution lines** — a commit is the conventional-commit message alone, a PR is its
  description alone.
