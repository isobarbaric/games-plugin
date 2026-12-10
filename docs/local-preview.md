# Local Codex preview

The local setup uses the same Postgres-backed MCP server and UI as deployment. It does not provision Vercel, save a cloud plugin, or bypass creator authentication.

## Preview settings

- Database: `sidequest` on `127.0.0.1:55439`, role `sidequest_preview`.
- Cluster: `~/.local/share/sidequest-preview/postgres` (Homebrew PostgreSQL 14).
- Server: `http://127.0.0.1:4317/api/mcp`.
- Browser UI: `http://127.0.0.1:4317/preview` when `CATALOG_PREVIEW=1`.
- Marketplace: `~/.codex/local-marketplaces/sidequest-preview`.
- Plugin: `sidequest@sidequest-preview`.

Use the data directory, database name and role from your existing cluster when upgrading a preview. A fresh database starts with an empty catalog.

## Start

Check whether the database is already running before starting it:

```sh
pg_ctl -D "$HOME/.local/share/sidequest-preview/postgres" status
pg_ctl -D "$HOME/.local/share/sidequest-preview/postgres" \
  -l "$HOME/.local/share/sidequest-preview/postgres.log" \
  -o '-h 127.0.0.1 -p 55439' start
```

From the repository:

```sh
export DATABASE_URL=postgresql://sidequest_preview@127.0.0.1:55439/sidequest
export MCP_RESOURCE_URL=http://127.0.0.1:4317/api/mcp
export CATALOG_PREVIEW=1
pnpm migrate
pnpm build
pnpm exec next start --hostname 127.0.0.1 --port 4317
```

This cluster uses local trust authentication and binds only loopback. Do not expose it or reuse its settings for deployment. The preview browser client is anonymous; the UI only browses public listings. Existing private tools still require authentication.

## Opt in to a local plugin connection

For local UI development only, copy the source package to a separate preview marketplace and set its `mcp.json` server URL to `http://127.0.0.1:4317/api/mcp`. Keep this override in your own preview marketplace. For a shared installation, use the ZIP from `pnpm plugin:package`, including its hosted `mcp.json`. Bump the source manifest version for a package update; never edit Codex’s plugin cache directly.

```sh
cp plugin/sidequest/plugin.json "$HOME/.codex/local-marketplaces/sidequest-preview/plugins/sidequest/plugin.json"
rsync -aL --delete plugin/sidequest/skills/ "$HOME/.codex/local-marketplaces/sidequest-preview/plugins/sidequest/skills/"
codex plugin add sidequest@sidequest-preview --json
codex plugin list --marketplace sidequest-preview --json
```

Open Sidequest from Codex’s plugin navigation, or ask Sidequest to find a game. Codex may need a reload or a new chat to discover updated tools and entrypoints. Server/UI code is served by the running checkout; after changes rebuild/restart it. Version the UI resource URI when shipping changes to avoid stale host resource caches.

The sidebar app is named **Sidequest**. Its `list_games` tool declares both global and thread entrypoints: it can open from the main sidebar or beside a conversation. Use [Open Sidequest in Codex](codex://plugins/sidequest@sidequest-preview/app/list_games?path=%2F) to target that app directly. The `/preview` URL opens a standalone browser preview; it does not add or open the sidebar plugin. The entrypoint and deep-link formats are documented in the [MCP Extensions specification](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#mcp-app-entrypoints).

If the entry is missing, first confirm the plugin is enabled with the scoped `codex plugin list` command above, then confirm the local server is running. If both are healthy, reload Codex to refresh discovery. Do not treat a successful browser preview as verification of the sidebar app: open the actual Sidequest entry and test search and details there.

A fresh machine needs a Postgres cluster/database and a local marketplace registered with `codex plugin marketplace add <path> --json`. See `codex plugin --help` for the installed host’s flow. The cloud packaging command intentionally requires HTTPS; the local HTTP connection is not a deployable archive.

## Stop

Stop the foreground Next process with Ctrl-C. Stop only the preview database:

```sh
pg_ctl -D "$HOME/.local/share/sidequest-preview/postgres" stop -m fast
```

This preserves the data directory and plugin registration. The plugin cannot serve requests while its local processes are stopped.
