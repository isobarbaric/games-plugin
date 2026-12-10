# Games plugin

This is the private plugin's source package, built on the existing Games HTTP MCP server. It includes a manifest and a conversational workflow for the six game-listing tools. The server supplies the Browse/Feed MCP App, exposed from the Games entrypoint and catalog tool results. Packaging does not deploy the server, create a database, or implement sign-in.

## Local Codex preview

A local copy is installed as `games-catalog@games-catalog-preview`, using `http://127.0.0.1:4317/api/mcp`. It is separate from an account-saved/cloud plugin and only works while the local server and database are running. See [local preview instructions](../docs/local-preview.md) for startup, installation, usage, and teardown. The active chat may need a new turn or a new chat to load newly installed tools.

## Package against a hosted server

After a real HTTPS MCP endpoint and its database are available:

```sh
pnpm plugin:package https://YOUR_DEPLOYED_HOST/api/mcp
```

The command performs MCP initialization, discovers exactly the six expected tools, and verifies one anonymous `list_game_listings` call before producing `dist/plugins/games-catalog.zip`. It never calls a mutation or supplies an owner identity. A discovery-only server with a broken database fails this check.

`mcp.json` is generated with the supplied, verified URL. No fake deployment address or credentials are checked into the source package. The ZIP contains the plugin manifest, light and dark icons, MCP connection, listing workflow and the create-game skill with its playable Blackout example. The archive is reopened and its entries checked before writing.

The private plugin can then be saved with Plugin Creator and installed through the host's supported flow. Saving a package does not deploy the endpoint or authenticate its users. Verify discovery and a public read again in ChatGPT after connecting. The local Codex copy is installed; no account-saved plugin has been uploaded and no hosted endpoint has been deployed.

## Current capability

Public catalog search and game details can work without authentication. The server advertises owned reads and creator tools, but those remain unavailable until server-side authentication is configured. The workflow explains that limitation and can prepare proposed listing text in chat without claiming it was saved. It does not bypass auth or use ChatGPT metadata as ownership.

Publication refers only to catalog metadata. Game execution, game rooms, prototype uploads and multiplayer integration are not available. The UI supports search, numbered pages, and details; gameplay, bookmarks, and play history from the design prototype are deferred.

This package is for private development, not a public directory submission. Public listing assets, policy URLs and review materials have not been prepared.

## Create a game

Ask the installed plugin to create a playable HTML game. Its [create-game skill](games-catalog/skills/create-game/SKILL.md) includes [Blackout](games-catalog/skills/create-game/assets/blackout.html), a puzzle that opens offline or uploads to a [Sidequest party](../party/README.md) for shared play.

## Packaging code

- `scripts/plugin-package.ts`: CLI arguments, orchestration and output path.
- `scripts/plugin/contract.ts`: required tool names and endpoint URL rules.
- `scripts/plugin/connection.ts`: read-only MCP discovery and public-read verification.
- `scripts/plugin/source.ts`: manifest and skill loading/validation.
- `scripts/plugin/archive.ts`: connection generation, ZIP inventory and archive verification.

The connection check requests the first catalog page with `page_size: 1` and validates the `next_page` response. The workflow uses the same numbered pagination contract documented in the root README.
