# No MCP UI in the repo

To try the `/mcp` tools by hand we use the official MCP Inspector
(`npm run mcp:inspect --prefix server`) rather than shipping a UI, unlike `/api-docs`,
which embeds Swagger because `swagger-ui-dist` is a pre-built static bundle. MCP has no
equivalent.

## Considered Options

- **Embed the Inspector.** It is a standalone CLI app that pulls in vite, react, ink and
  the native `@napi-rs/keyring`, which would not survive the arm64/armv7 image. Its old
  `inspector-client` split package is deprecated.
- **Mount a third-party MCP UI.** The available option brings React and a dozen other
  peer dependencies.
- **Hand-write a page.** Tried and removed: about 340 lines to maintain against a moving
  spec.
