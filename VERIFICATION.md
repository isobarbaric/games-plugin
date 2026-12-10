# Verification

Status: **VERIFIED WITH LIMITATIONS**. The local browser UI and real Postgres-backed MCP transport work. Rendering inside Codex’s plugin host and hosted Vercel deployment have not been verified.

## Current checks

Run on Node.js 24.18.0 and pnpm 9.15.0, December 10, 2026:

| Contract | Evidence | Result |
| --- | --- | --- |
| Types and production bundle | `pnpm typecheck`, `pnpm build` | Passed. Build bundles self-contained UI HTML before Next and traces it into the MCP route. |
| Backend, migrations, auth, packaging | `pnpm test` | Passed: 19 tests across 8 files, including the existing 14 backend/package tests. Database tests use PGlite. |
| MCP UI discovery | HTTP MCP test discovers exactly six tools, verifies global entrypoint, reads HTML resource, calls list with `{}` | Passed. No additional tool or authentication bypass. |
| Client request ordering | Tests resolve searches out of order and deliver a host result during a pending search | Passed; stale responses cannot replace the newer page. |
| Client failure/close behavior | Tests deny owned read, recover to public read, close a pending detail request | Passed; no stale data or reopened dialog. |
| Real local transport | Browser `/preview` connects to loopback MCP and PostgreSQL 14 | Passed with three synthetic published listings. |
| Browse interactions | Browser inspected grid, Feed, search/empty results, ownership denial/recovery, details and Escape dismissal | Passed. Focus returned to the opening card. |
| Responsive layout | Browser screenshots at desktop and 375 × 812 | Passed for inspected Browse layout; two columns on narrow screens. |
| Local installation | `codex plugin add` and scoped `codex plugin list` | Version 0.1.0 installed and enabled. |
| Whitespace | `git diff --check` | Passed. |

## Code contracts

```sh
node /Users/krish/Desktop/code/software-engineering/packages/code-contracts/bin/code-contracts.js check \
  --repo '/Users/krish/Documents/ChatGPT/chatgpt-plugin 2' \
  --changed-since main --profile general --format json
```

Tool revision: `4ec04f7853957c456198d8debafedbc057bc98c0`. Existing local tool README/Python-rule edits were left untouched. Base: `main` at `79a491d8db21b3548c75e52a00a82f637d113982`. Exit 0; 17 changed TypeScript/TSX files checked, no diagnostics. This includes untracked implementation files, not just the tracked diff.

## Remaining validation

- Codex may need reload/new-chat discovery for the updated entrypoint. Installation and resource discovery are verified; host rendering, host theme changes, safe areas, and bridge tool callbacks are not yet observed inside Codex.
- The standalone browser uses the same UI and a direct MCP client; it does not prove the embedded host bridge. `/preview` is opt-in with `CATALOG_PREVIEW=1` and must stay disabled on hosted deployments.
- Vercel, hosted Postgres/TLS, provider connection limits, OAuth account linking, and authenticated end-to-end creator flows remain unconfigured. No cloud deployment or account plugin upload was performed.
- Real browser checks used one page of three demo listings. Multi-page repository behavior is covered by backend tests; browser next-page transitions have not been exercised against a larger live catalog.
- Placeholder artwork was inspected. Real remote thumbnail loading and failure fallback were not exercised in the browser. The resource permits HTTPS images because metadata supports arbitrary HTTPS thumbnail URLs.
- No gameplay, bookmarks, play history, genre filtering, rooms, or upload integration is implemented. These prototype controls were intentionally omitted.

## Reproduce

See [local preview](docs/local-preview.md) for database/server startup and plugin refresh. Run `pnpm test`, `pnpm typecheck`, and `pnpm build` after changes. Rebuild the UI resource after UI edits; increment its URI on later shipped UI revisions so hosts do not reuse stale HTML.

## Local Games follow-up — December 10, 2026

Status: **VERIFIED WITH LIMITATIONS**. Renamed the visible plugin and MCP App to Games, installed version 0.1.0, and exposed both global-sidebar and conversation-panel entrypoints. Internal plugin identity remains `games-catalog@games-catalog-preview`. The UI resource is now `ui://games-catalog/browse-v2` to avoid reusing cached HTML. No authentication work was added or removed.

| Contract | Evidence | Result |
| --- | --- | --- |
| Installed name and version | `codex plugin add`; read installed manifest | Games, 0.1.0 |
| Sidebar and conversation registration | Real HTTP `tools/list` after production-server restart | Games title; global and thread entrypoints |
| UI resource and public data | Real HTTP `resources/read` and `list_games({})` | Self-contained HTML; three published listings |
| Rendered browser interactions | Codex in-app browser at `/preview`: Browse, Feed, details, search and empty-result recovery | Passed. Corrected empty-state copy no longer suggests All Games clears search. |
| Actual plugin app launch | User reported that the direct Games link opens the plugin app | User-confirmed; not an agent visual inspection |
| Embedded bridge and sidebar visibility | Computer-use API denies control of Codex shell; current-chat MCP App inventory remains empty | Not independently verified; browser preview is not a substitute |
| Regression checks | `pnpm test`, `pnpm typecheck`, `pnpm build`, `git diff --check` | Passed; 19 tests across 8 suites |
| Code contracts | Same CLI, tool revision, `main` base and general profile recorded above | Passed; 19 TS/TSX files, zero diagnostics |

The local server was restarted on `127.0.0.1:4317` with the existing preview database. Codex may need a discovery refresh to expose the updated name and conversation entrypoint. Authentication and cloud hosting remain outside this pass.

The user requested keeping the release at `0.1.0`; plugin, embedded App, and preview-client versions were aligned and the local installation refreshed. The Games name, entrypoints, and resource URI remain unchanged.

## Public-only UI follow-up

Removed My Games and account-related UI copy. UI list calls always use public discovery; an owned-listing invocation from chat refreshes the public catalog instead. Existing backend authentication is unchanged. Browser reload confirmed public listings render without ownership controls. `pnpm typecheck`, `pnpm test` (20 tests), `pnpm build`, and code-contracts passed. Contracts used `origin/main` at `79a491d` (19 changed source files, zero diagnostics) before fetching subsequent upstream work.

## Sidebar icon fix

The package logos were installed, but the MCP navigation tool had no icons. Added light/dark SVG data URIs to `list_games.icons`, using the packaged assets, and included those assets in Next output tracing. Live loopback MCP discovery confirms both icon variants. Typecheck, 20 tests, production build, and code-contracts pass. Visual confirmation inside Codex remains unavailable because computer control of Codex is blocked.

## Short game tool names

Renamed all six public tools to list_games, get_game, create_game, update_game, publish_game, and unpublish_game, including UI callers, package verification, workflow instructions, and documentation. No old aliases remain. Existing listing semantics and ownership checks are unchanged. UI resource advanced to browse-v4. Typecheck, 20 tests, build, and code-contracts pass (21 changed source files against origin/main). Live local MCP discovery exposes the six shorter names and list_games succeeds; the installed local plugin instructions were refreshed.
