# Local Codex preview

The local setup uses the same Postgres-backed MCP server and UI as deployment. It does not provision Vercel, save a cloud plugin, or bypass creator authentication.

## Existing setup on Krish’s machine

- Database: `games_catalog` on `127.0.0.1:55439`, role `games_catalog_preview`.
- Cluster: `~/.local/share/games-catalog-preview/postgres` (Homebrew PostgreSQL 14).
- Server: `http://127.0.0.1:4317/api/mcp`.
- Browser UI: `http://127.0.0.1:4317/preview` when `CATALOG_PREVIEW=1`.
- Marketplace: `~/.codex/local-marketplaces/games-catalog-preview`.
- Plugin: `games-catalog@games-catalog-preview`.

The isolated database contains three synthetic published listings: Demo: Tic-Tac-Toe, Demo: Word Ladder, and Demo: Memory Match. Their descriptions identify them as local previews. They have no artwork or playable runtime. No seed runs automatically in production.

## Start

Check whether the database is already running before starting it:

```sh
pg_ctl -D "$HOME/.local/share/games-catalog-preview/postgres" status
pg_ctl -D "$HOME/.local/share/games-catalog-preview/postgres" \
  -l "$HOME/.local/share/games-catalog-preview/postgres.log" \
  -o '-h 127.0.0.1 -p 55439' start
```

From the repository:

```sh
export DATABASE_URL=postgresql://games_catalog_preview@127.0.0.1:55439/games_catalog
export MCP_RESOURCE_URL=http://127.0.0.1:4317/api/mcp
export CATALOG_PREVIEW=1
pnpm migrate
pnpm build
pnpm exec next start --hostname 127.0.0.1 --port 4317
```

This cluster uses local trust authentication and binds only loopback. Do not expose it or reuse its settings for deployment. The preview browser client is anonymous; the UI only browses public listings. Existing private tools still require authentication.

## Refresh the installed plugin

Copy the source manifest and skill into the existing marketplace’s `plugins/games-catalog` directory. Preserve its generated `mcp.json`, which points to the loopback endpoint. Bump the source manifest version for a package update; never edit Codex’s plugin cache directly.

```sh
cp plugin/games-catalog/plugin.json "$HOME/.codex/local-marketplaces/games-catalog-preview/plugins/games-catalog/plugin.json"
cp plugin/games-catalog/skills/manage-game-listings/SKILL.md "$HOME/.codex/local-marketplaces/games-catalog-preview/plugins/games-catalog/skills/manage-game-listings/SKILL.md"
codex plugin add games-catalog@games-catalog-preview --json
codex plugin list --marketplace games-catalog-preview --json
```

Open Games from Codex’s plugin navigation, or ask Games to find a game. Codex may need a reload or a new chat to discover updated tools and entrypoints. Server/UI code is served by the running checkout; after changes rebuild/restart it. Version the UI resource URI when shipping changes to avoid stale host resource caches.

The sidebar app is named **Games**. Its `list_game_listings` tool declares both global and thread entrypoints: it can open from the main sidebar or beside a conversation. Use [Open Games in Codex](codex://plugins/games-catalog@games-catalog-preview/app/list_game_listings?path=%2F) to target that app directly. The `/preview` URL opens a standalone browser preview; it does not add or open the sidebar plugin. The entrypoint and deep-link formats are documented in the [MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#mcp-app-entrypoints).

If the entry is missing, first confirm the plugin is enabled with the scoped `codex plugin list` command above, then confirm the local server is running. If both are healthy, reload Codex to refresh discovery. Do not treat a successful browser preview as verification of the sidebar app: open the actual Games entry and test search and details there.

A fresh machine needs a Postgres cluster/database and a local marketplace registered with `codex plugin marketplace add <path> --json`. See `codex plugin --help` for the installed host’s flow. The cloud packaging command intentionally requires HTTPS; the local HTTP connection is not a deployable archive.

## Stop

Stop the foreground Next process with Ctrl-C. Stop only the preview database:

```sh
pg_ctl -D "$HOME/.local/share/games-catalog-preview/postgres" stop -m fast
```

This preserves the data directory and plugin registration. The plugin cannot serve requests while its local processes are stopped.
