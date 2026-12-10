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
| Local installation | `codex plugin add` and scoped `codex plugin list` | Version 0.2.0 installed and enabled. |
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
