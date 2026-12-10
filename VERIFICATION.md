# Backend verification

Status: **VERIFIED WITH LIMITATIONS** — local implementation checks pass. Hosted Postgres, OAuth provider integration and Vercel deployment were intentionally not connected at the user's request.

Environment: Node.js 24.18.0, pnpm 9.15.0, macOS. Target checkout: `/Users/krish/Documents/ChatGPT/chatgpt-plugin 2`. At implementation verification time, the repository had an unborn `main` branch and no baseline commit; all source files were new and untracked. PR preparation subsequently created an empty `main` baseline and a feature branch; no published history was rewritten.

Skills applied: build-backend, build-migrations, name-software-concepts, write-code-comments, and verify-implementation. The supplied catalog skills were used; no Cursor-only skills were loaded.

## Evidence matrix

| Contract | Enforcement | Evidence | Result |
| --- | --- | --- | --- |
| Six tools and validated arguments | MCP transport and Zod | Real HTTP Request/Response calls through mcp-handler; exact tools/list; valid/invalid calls | Pass |
| Draft/private ownership isolation | Service and scoped SQL | Owner versus other owner/anonymous reads and updates; forged metadata denied | Pass |
| Publication requirements and lifecycle | Service, database CHECK | Missing description, published edits, unpublish draft, repeated publish | Pass |
| Required play mode, two allowed values | Schema and database CHECK | Direct SQL invalid mode rejected; MCP invalid mode rejected | Pass |
| Search and pagination cannot leak drafts | Repository predicates | Public versus owned search; pagination without duplicates; cursor scope mismatch; literal SQL-like query | Pass |
| Listing version guards | Transaction, row lock and conditional update | Stale edit rejected; two competing edits yield one success; no-op does not increment | Pass in embedded Postgres |
| Retry-safe creation | Advisory lock, unique request key, transaction | Same-input retry, conflicting reuse, separate owners | Pass in embedded Postgres |
| Atomic creation | Service-owned transaction | Failure injected between listing and request record; rollback and retry | Pass |
| Migration integrity and recovery | Transaction, checksum ledger | Fresh apply, repeated apply, injected interruption rolls back DDL, subsequent retry succeeds | Pass |
| Verified identity | jose JWT verification | Signature, issuer, audience, expiry, missing config and forged user header checks | Pass with locally signed test keys |
| Build/type correctness | TypeScript and Next.js | Commands below | Pass |
| Deterministic contracts | code-contracts general profile | All 12 TypeScript files, zero diagnostics | Pass |
| Hosted driver, network/TLS, multi-process locks | pg, hosted Postgres, provider | No external service connected | Not run |
| Real OAuth linking and ChatGPT user sign-in | Future identity provider | No provider provisioned | Not run |
| Vercel deployment | Vercel platform | Configuration and local production build only | Not deployed |

## Commands and results

All target commands ran from the target checkout:

- `pnpm test`: exit 0; 10 tests passed in one suite. Tests execute SQL against PGlite's embedded Postgres engine, not a mocked repository. Its single-process environment does not prove hosted network or cross-process lock behavior.
- `pnpm typecheck`: exit 0.
- `pnpm build`: exit 0; Next.js 16.5.1 generated `/api/mcp` and `/.well-known/oauth-protected-resource` as dynamic server routes.
- `git diff --check`: exit 0; limited usefulness because this initial checkout consists of untracked files.

Required deterministic lint:

```sh
node /Users/krish/Desktop/code/software-engineering/packages/code-contracts/bin/code-contracts.js check \
  --repo '/Users/krish/Documents/ChatGPT/chatgpt-plugin 2' \
  --all --profile general --format json
```

Exit 0, diagnostics `[]`. `--all` establishes the initial repository baseline because there is no commit to supply to `--changed-since`; it covers exactly this task's new code.

Tool checkout revision: `4ec04f7853957c456198d8debafedbc057bc98c0`. Pre-existing local changes were present in the tool README and Python rules/tests (`no_name_mangled_service_init_attributes`, and package `__init__.py` files); they were left untouched. The checked target sources are TypeScript.

Checked files:

- `app/.well-known/oauth-protected-resource/route.ts`
- `app/api/mcp/route.ts`
- `next-env.d.ts`
- `scripts/migrate.ts`
- `src/auth.ts`
- `src/database.ts`
- `src/mcp.ts`
- `src/migrations.ts`
- `src/model.ts`
- `src/repository.ts`
- `src/service.ts`
- `tests/catalog.test.ts`

## Limits and decisions

- Public publication means metadata discoverability. Executable hosting, runtime binding and playability checks are deferred, as is the plugin UI.
- JWT verification and OAuth resource discovery are prepared; no identity provider or sign-in flow is created. Private operations fail closed without a verified principal.
- The migration is the first schema, with no legacy data or mixed-version deployment. It creates new tables and indexes transactionally. No destructive downgrade is provided; shipped corrections must use a new forward migration.
- Search is bounded in result size but uses substring scanning. The current owner/catalog indexes support scope and pagination; larger catalogs may require measured search indexing work.
- Next.js builds and tests made no deployment, database-provider, or identity-provider calls. Package installation downloaded public dependencies. The local pnpm configuration emitted an unresolved GITHUB_TOKEN warning; public dependency installation and all checks succeeded without exposing credentials.

PR preparation reran the same CLI with `--changed-since main` against the new empty baseline `6665e1a` (replacing `--all`). Exit 0; the same 12 TypeScript files were checked with zero diagnostics.

## TypeScript contract follow-up

Applied build-frontend's architecture, module-structure, and API type guidance to the complete PR. Service entrypoints now use schema-derived request types, distinguishing optional pre-default inputs from normalized repository inputs. The list response has a named `ListingPage` contract, MCP serialization preserves its concrete result type, and creation-retry records are validated and typed at the repository boundary instead of leaking untyped database values into the service. Runtime validation and public tool behavior remain unchanged.

Rechecked `pnpm typecheck`, `pnpm test` (10 passed), `pnpm build`, and code-contracts with `--changed-since main --profile general`: all exited 0; the same 12 TypeScript files produced zero diagnostics. Hosted-service limitations above still apply.

## Game-specific tool naming

Renamed all six public MCP identifiers to the approved game-listing vocabulary in registration, HTTP tests, and README contracts. No aliases are retained: this server has not been deployed or connected to external clients, so no deployed-client migration is needed. Database names and tool input/output shapes are unchanged.

Verification: `pnpm test` (10 passed), `pnpm typecheck`, code-contracts (`--changed-since main --profile general`, 12 files, zero diagnostics), and `git diff --check` passed. Searching the source, tests, and repository documentation for the six previous tool identifiers returned no matches (rg exit 1).

## Private plugin setup (stacked PR)

Status: **VERIFIED WITH LIMITATIONS**. The plugin manifest, conversational workflow, and endpoint-verifying package command are implemented. Live installation remains pending a reachable HTTPS MCP endpoint and database; no plugin was uploaded and no external services were provisioned. Authentication and backend tool behavior are unchanged. UI surfaces are not included in this setup change.

The packaging script uses the MCP SDK client to initialize, discover exactly six game-listing tools, and perform one public catalog read before writing an archive. The archive inventory is explicitly limited to the manifest, generated MCP connection, and skill; it is reopened and compared before writing. Credentials and local dependencies cannot enter through directory recursion. Tests exercise the client against the actual HTTP MCP handler with embedded Postgres, inspect the archive, reject credential-bearing/plaintext URLs, and reject an unavailable endpoint. The test endpoint is an in-process fixture and is not an upload target.

Checks from the target checkout:

- `pnpm test`: exit 0, 14 tests across two suites.
- `pnpm typecheck`: exit 0.
- `pnpm build`: exit 0.
- `git diff --check`: exit 0.
- `node /Users/krish/Desktop/code/software-engineering/packages/code-contracts/bin/code-contracts.js check --repo '/Users/krish/Documents/ChatGPT/chatgpt-plugin 2' --changed-since codex/games-catalog-backend --profile general --format json`: exit 0, zero diagnostics. Checked `scripts/plugin-package.ts`, `tests/catalog.test.ts`, and `tests/plugin-package.test.ts`. Base: `db38581c504058b76b1b0afdea26043894b1a663`; tool revision and pre-existing local modifications are as recorded above.

Applied Plugin Creator's existing-server and package guidance, plus the previously loaded backend, TypeScript, and implementation-verification contracts. No new UI framework, hosting provider, or identity flow was introduced.

## Backend module split and numbered pages

Input schemas now live in `listing-input.ts`; domain errors and MCP result/error conversion have separate modules. Tests are separated into reads, writes, authentication, migrations, and MCP suites with shared database and listing fixtures. No lifecycle or authorization rules changed.

The approved pagination simplification replaces the cursor/limit contract with one-based `page` (default 1), `page_size` (default 20, maximum 100), and nullable `next_page`. Queries apply visibility and search before LIMIT/OFFSET with deterministic ordering. Publication changes between requests can shift later pages. No legacy cursor aliases remain; this server has no deployed consumers. Earlier cursor-specific verification entries above are historical and superseded by this check.

`pnpm typecheck`, `pnpm test` (10 tests in five suites), `pnpm build`, and `git diff --check` passed. code-contracts with `--changed-since main --profile general` checked all 21 TypeScript files with zero diagnostics at the previously recorded tool revision. New pagination tests cover successive pages, exhaustion, out-of-range pages, invalid page/page-size values, search, and owner visibility. Hosted-service limitations remain unchanged.

## Packaging split and final stack verification

The packaging entrypoint is now 18 lines and only coordinates CLI input, endpoint verification, archive construction, and output. `scripts/plugin/contract.ts`, `connection.ts`, `source.ts`, and `archive.ts` own endpoint/tool requirements, MCP checks, source validation, and ZIP creation respectively. The plugin connection test has its own suite. Plugin instructions and smoke checks now use `page_size` and nullable `next_page`; README includes numbered-page examples and consistency limits.

`pnpm typecheck`, `pnpm test` (14 tests across seven suites), `pnpm build`, and `git diff --check` passed. code-contracts with `--changed-since main --profile general` checked 28 TypeScript files with zero diagnostics. The source and plugin docs contain no obsolete cursor contract. Trailing blank lines found when the new backend tests were first staged were removed. This supersedes earlier file inventories; the external-service limitations remain unchanged.
