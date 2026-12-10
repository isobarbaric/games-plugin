# Sidequest

The catalog, ChatGPT plugin package, and multiplayer party server share this repository. Open the [Sidequest catalog](https://sidequest-dev.melbourneandrew.com/) to browse games or [Sidequest Party](https://sidequest-party-dev.melbourneandrew.com/) to start a room.

| Component | Location | Purpose |
| --- | --- | --- |
| Playable games | [games/](games/README.md) | Self-contained HTML games to open locally or upload to a party. |
| Sidequest Catalog | Repository root | Next.js MCP backend and Postgres migrations, configured for Vercel deployment from the root. |
| ChatGPT plugin | [plugin/](plugin/README.md) | Plugin manifest, skill, and packaging instructions for the catalog. |
| Party server | [party/](party/README.md) | Standalone Node and Cloudflare runtime for shared HTML games, chat, and cursors. |

## Sidequest Catalog backend

Eight catalog and upload tools backed by Postgres, with a private plugin and a carousel for discovery. The UI uses the existing tools for search, numbered pages, and game details. The development catalog runs on Cloudflare Workers with Hyperdrive, R2 and open editing.

Start with [local preview setup](docs/local-preview.md), [plugin packaging](plugin/README.md), or the [verification record](VERIFICATION.md).

## Run locally

Requires Node.js 24 and pnpm 9.15.0.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
```

Copy `.env.example` to `.env.local`, configure a Postgres database, and run:

```sh
node --env-file=.env.local --import tsx scripts/migrate.ts
pnpm dev
```

The HTTP MCP endpoint is `/api/mcp`. `pnpm migrate` also works when `DATABASE_URL` is already exported. Database creation is an operator step; migrations are not run during builds or requests.

## Tool contract

| Tool | Input |
| --- | --- |
| `list_games` | Optional `query`, `owned_only` (false), `page` (1), `page_size` (20; maximum 100). |
| `get_game` | `id`. |
| `create_game` | `request_key` (UUID), `title`, `play_mode`; optional `description`, `thumbnail_url`, `tags`. |
| `update_game` | `id`, `expected_version`, `changes` containing only editable metadata. |
| `publish_game` | `id`, `expected_version`. |
| `unpublish_game` | `id`, `expected_version`. |

Results use `structuredContent.data` and matching JSON text. Lists contain `listings` and `next_page`; mutations and get return one listing. Domain failures return MCP `isError` with a stable `code` and message. Unknown fields and invalid input are rejected.

`play_mode` is required, with no default: `solo` or `multiplayer`. Multiplayer means exactly two players. There are no player-limit fields.

Listings contain `id`, `owner_id`, `title`, `description`, `thumbnail_url`, `tags`, `play_mode`, `status`, `version`, `created_at`, and `updated_at`. Description includes instructions. Tags are trimmed, lowercased, deduplicated and sorted. Thumbnail URLs must use HTTPS; the server does not fetch them.

- Creation produces a private `draft`. Ownership comes only from verified request identity.
- `owned_only=false` returns published listings; true returns only the caller's listings in every state. Search is literal case-insensitive title/description substring matching.
- Pagination orders by immutable creation time and ID. Pages use offsets and the same search/ownership filters on each request. Concurrent publication changes can shift later pages, causing repeated or skipped results; pagination is not a snapshot.
- Drafts and unpublished listings are visible only to their owner. Missing and inaccessible IDs have the same not-found result.
- Publishing requires a nonblank description. It publishes listing metadata only; game execution and runtime eligibility checks are deferred.
- Published metadata edits take effect immediately. They cannot clear the required description.
- Unpublishing preserves identity and data. Drafts cannot be unpublished. Repeated publication/unpublication is a no-op.
- Actual metadata/status changes increment `version`. Conflicting writes fail; an already-satisfied request returns the current row without incrementing. Version refers to listing metadata, never game code.
- Creation retries use a durable owner-scoped request key. Reusing it with different normalized input conflicts; matching retries return the existing listing's current state.

## Catalog access

Sidequest Dev enables `CATALOG_EDITING=open` on `/api/mcp`. Anyone can edit any listing, including previously created games. In this mode `owned_only: true` lists the shared editable catalog, including drafts and unpublished games. Upload tickets, version checks and publication validation still apply.

### Deployments using authenticated ownership

Anonymous callers may read published listings. Owned reads and all writes require an authenticated principal. Incoming tool arguments, custom user headers, and `openai/subject` metadata never establish ownership.

The optional JWT resource-server adapter verifies signature, issuer, audience, subject, issued-at presence and expiry using a configured HTTPS JWKS endpoint. It accepts RS256/ES256. Identity is the issuer/subject pair. Without auth configuration, private operations remain unavailable; there is no development identity bypass.

`/.well-known/oauth-protected-resource` publishes configured authorization-server discovery. Missing authentication on a private tool returns `mcp/www_authenticate`. Invalid bearer credentials receive HTTP 401. Configuring a compatible OAuth authorization server and its user sign-in remains deployment work; this repository does not implement an authorization server or provision accounts.

OpenAI distinguishes client metadata from authenticated end-user authorization: [plugin authentication](https://developers.openai.com/plugins/build/auth). The HTTP transport uses Vercel's [mcp-handler](https://github.com/vercel-labs/mcp-handler).

## Vercel preparation

When external setup is authorized:

1. Create a Vercel project using this directory and Node.js 24.
2. Connect a durable Postgres database. Use a provider-supported pooled connection string with verified TLS; never disable certificate verification.
3. Configure `DATABASE_URL` and the canonical `MCP_RESOURCE_URL` in the relevant Vercel environment. Keep preview databases separate from production.
4. Configure `AUTH_ISSUER`, `AUTH_AUDIENCE`, and `AUTH_JWKS_URL` once sign-in is chosen. The issuer must support the MCP client's OAuth requirements.
5. Apply migrations once with the deployment database credentials, then deploy using the included `vercel.json`.
6. Verify HTTP discovery and public reads before connecting the plugin. Once sign-in is configured, separately verify authenticated ownership isolation and a full listing lifecycle before enabling creator workflows.

Requests with an Origin header must match the canonical resource origin. Browser cross-origin access is not enabled; ChatGPT's server-to-server MCP requests do not need it. Responses are not cacheable.

## Schema rollout and recovery

`001_listings` is the initial migration on an empty application database. It creates `game_listings`, owner/catalog indexes and `listing_create_requests`; the runner creates `schema_migrations`. No existing data or application version needs a compatibility window or backfill.

DDL and the checksum marker commit together under a transaction-scoped advisory lock. Failure rolls the migration back; rerunning applies it or verifies the checksum. DDL takes locks on the new tables; no existing application table is scanned or rewritten. Run before serving traffic. Preserve applied migrations and add forward migrations for corrections. No destructive downgrade is supplied.

Metadata/status writes lock the owned row and check version within a service-owned transaction. Creation serializes the owner/request key with an advisory lock and commits the listing and request record together.

## Verification

See `VERIFICATION.md` for checks, coverage, and deployment limitations.

## Private plugin

The local Codex preview uses a loopback HTTP connection; see [local setup](docs/local-preview.md). For an account-saved plugin targeting a reachable HTTPS server, `pnpm plugin:package <https-mcp-url>` verifies tool discovery and a public read, then creates a private plugin archive.

## Catalog pages

`list_games` uses one-based numbered pages. `page` defaults to `1`; `page_size` defaults to `20` and must be an integer from `1` to `100`. Page numbers must be positive integers.

First request:

```json
{"query":"chess","owned_only":false,"page":1,"page_size":20}
```

The MCP response's `structuredContent.data` contains:

```json
{"listings":[{"id":"…","title":"…"}],"next_page":2}
```

The listings above are abbreviated; the actual response contains complete listing records. Pass the returned page number into the next request, keeping the query, ownership filter and page size the same:

```json
{"query":"chess","owned_only":false,"page":2,"page_size":20}
```

Stop when `next_page` is `null`. Empty or out-of-range pages return `{"listings":[],"next_page":null}`. No total count or total page count is computed. Restart at page 1 after changing filters or page size.

The repository applies visibility and search filters first, orders by `created_at DESC, id DESC`, and uses `OFFSET (page - 1) * page_size`. It fetches one extra row to determine whether another page exists. Publication changes between calls can shift results and cause repeats or skips; pages are not snapshots. Owned queries still require authentication.

These parameters paginate game listings returned by our tool. MCP's own `tools/list` discovery pagination is separate and continues to use the SDK's protocol behavior.

## Code layout

| Module | Responsibility |
| --- | --- |
| `src/model.ts` | Listing shape, metadata validation, play mode and publication states. |
| `src/listing-input.ts` | Tool request schemas and input types. |
| `src/service.ts` | Ownership, lifecycle, validation and transaction orchestration. |
| `src/repository.ts` | Scoped SQL queries and writes. |
| `src/database.ts`, `src/migrations.ts` | Postgres connection/transactions and migration execution. |
| `src/catalog-error.ts`, `src/mcp-result.ts` | Domain failures and MCP result/error serialization. |
| `src/mcp.ts`, `app/api/mcp/route.ts` | Tool registration and HTTP request/auth wiring. |
| `src/auth.ts` | Optional JWT verification; no sign-in or token issuance. |
| `scripts/plugin-package.ts`, `scripts/plugin/` | Packaging CLI, connection verification, source validation and archive creation. |
| `tests/*.test.ts`, `tests/support/` | Backend, packaging, MCP UI registration, and client race/failure tests. |
| `ui/` | React presentation, host/preview connections, and catalog request state. |
| `src/catalog-ui.ts`, `scripts/ui/build.ts` | MCP UI registration and self-contained HTML bundling. |

## Browse UI

`list_games` advertises `ui://sidequest/browse` and Sidequest entrypoints for global navigation and conversation panels. Its default `{}` input opens public listings. The catalog includes an Explore carousel, public search, Editable listings, pagination and game details. Editable listings includes all shared drafts on Sidequest Dev.

The design follows the supplied `games-browse-feed.html` reference. Its fake host sidebar, saved-games view and genre filters are not shipped. My Games shows local play history as described below. Thumbnails come from listing metadata; missing or failed images get an explicit placeholder. No demo game art or data is bundled into the production UI.

Embedded UI calls tools through the MCP Apps host bridge. It respects host theme and safe-area changes. The HTML resource allows HTTPS images but no direct outbound connections; tools remain the data boundary. HTTPS image origins are intentionally unrestricted because listing thumbnails accept any HTTPS URL. The browser loads these images with no referrer; the server never fetches them.

`pnpm dev`, `pnpm build`, and `pnpm test` build the HTML resource first. When editing UI files during development, rerun `pnpm ui:build` and reload the view. Next output tracing includes the generated HTML in the MCP function bundle. `/preview` serves the same UI with a direct, same-origin MCP client only when `CATALOG_PREVIEW=1`; it returns 404 otherwise. Keep that variable unset on hosted deployments. See [local preview](docs/local-preview.md).

Choose **Play Game** in the details of a published listing with an attached HTML cartridge. The hosted party opens a fresh room and requests that exact listing from the catalog. For two-player games, invite another player to start.

## Game file uploads and party selection

Run the catalog migrations, then configure a private Cloudflare R2 bucket using the four R2 variables in .env.example. Use an HTTPS MCP_RESOURCE_URL on the catalog origin for thumbnail links. Configure an R2 lifecycle rule to expire objects under staging/ after one day. Committed bytes use separate game-scoped, content-addressed keys.

A signed-in creator calls prepare_game_upload with game_id, sha256 (hex), and an asset. Both roles require content_type and size_bytes. Cartridges also require min_players and max_players. PUT the original bytes to the returned URL using the supplied headers within 15 minutes. Call complete_game_upload with game_id, upload_id and expected_version. Each completion returns the new listing version. Upload and attach each asset before publishing a new listing. Existing published listings remain browsable without a cartridge.

The party server uses the public catalog selection endpoint to retrieve a published, compatible cartridge as JSON. HTML executes only in the party's existing sandboxed frame. The thumbnail endpoint serves the active image of a published listing. See party/README.md for room configuration.

### Creator sign-in with Cloudflare Access

On the catalog's proxied HTTPS hostname, create a self-hosted Access application covering `/creator/*`. Choose the identity providers and Allow policy for your creators. Set `CF_ACCESS_TEAM_DOMAIN` to the team origin (for example `https://your-team.cloudflareaccess.com`, without a trailing slash) and `CF_ACCESS_AUD` to the application's audience tag. If the protected hostname differs from the public MCP hostname, set `CREATOR_PORTAL_ORIGIN` to its HTTPS origin. Both hostnames must serve the same catalog and database.

On deployments using authenticated ownership, choose **Editable listings → Continue with Google**. Access returns you to the protected catalog with Editable listings selected. Browser requests use the signed application assertion on the protected route. The embedded app opens the creator catalog in a separate browser context. Existing OAuth clients continue to use the public MCP endpoint. Ownership uses the verified issuer and subject, so changing identity providers requires explicit account linking to transfer existing listings.

### Cloudflare development deployment

The development catalog Worker uses `wrangler.catalog-dev.jsonc`. Build from the repository root with `pnpm install --frozen-lockfile` and deploy with `wrangler deploy -c wrangler.catalog-dev.jsonc`. Configure the PostgreSQL origin with migrations applied and bind its Hyperdrive configuration as `HYPERDRIVE` with query caching disabled. Configure the creator Access application and its issuer and audience as described above. The Worker uses its native `GAME_FILES` R2 binding and a random Worker secret named `UPLOAD_SIGNING_KEY` to issue 15-minute PUT tickets. Set a one-day expiration rule on the bucket's `staging/` prefix. The catalog and party development hosts are separate Workers. Deploy the latter with `wrangler deploy -c party/wrangler.dev.jsonc`.

### Local play history

Choosing **Play Game** in catalog details saves a local entry before opening the party. The record means the person chose to play; it does not confirm that a room connected or a round started. Replays preserve `first_played_at` and update `last_played_at`. Opening details alone does not record a play.

`ui/play-history.ts` stores `{ game_id, first_played_at, last_played_at }` in browser `localStorage`, with one `sidequest:play-history:v1:<game-id>` key per game. The plugin's local browser profile and widget origin supply the scope; there is no user ID, database table, MCP write, or server-authoritative history. The standalone preview has its own browser storage. Multiple views do not overwrite other games' entries; this is best-effort local state, not a transactional event log.

History survives reopening under the same origin and profile. Clearing storage or changing the plugin registration/widget origin can reset it, and profiles shared by multiple people share this history. Blocked storage, quota errors, or malformed entries do not prevent play. My Games reads these local IDs, fetches current details with `get_game`, and shows published games ordered by latest play. Search and numbered pages apply within this local collection. Missing or unpublished games are omitted without deleting their history; transient read failures show a retry. Reopening My Games or returning from an embedded party rereads history. Explore keeps a separate public snapshot across tabs. History is not synced or recorded for direct party links, room **Play next**, or offline files. A new persisted shape must use an explicit migration or a new versioned key; v1 starts empty and requires no database migration.

The My Games tab no longer sends `owned_only: true`. That MCP parameter remains available to creator workflows for editable listings and retains its server-side meaning. Local history uses no user identity and is never an authorization source.
