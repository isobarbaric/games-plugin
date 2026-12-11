# Sidequest

A collaborative game player in a ChatGPT Plugin — build, share, and play real-time multiplayer web games directly inside ChatGPT while waiting on coding agents.

4th Place & Best Codex Extension at the **OpenAI Built for ChatGPT Hackathon** (San Francisco, Dec 2026).

- **Catalog:** [sidequest-dev.melbourneandrew.com](https://sidequest-dev.melbourneandrew.com/)
- **Party rooms:** [sidequest-party-dev.melbourneandrew.com](https://sidequest-party-dev.melbourneandrew.com/)
- **Demo:** [x.com/isobarbaric/status/2131260714757296484](https://x.com/isobarbaric/status/2131260714757296484)

## Architecture

| Component | Path | What it does |
| --- | --- | --- |
| Catalog & MCP server | `app/`, `src/`, `ui/` | Next.js + PostgreSQL HTTP MCP server (`/api/mcp`), R2 cartridge uploads, and embedded React browse UI. |
| ChatGPT plugin | [`plugin/`](plugin/README.md) | Plugin manifest, `create-game` and `play-games` skills, and packaging CLI (`pnpm plugin:package`). |
| Multiplayer party server | [`party/`](party/README.md) | WebSocket party runtime (Node & Cloudflare Durable Objects) running sandboxed HTML cartridges with shared chat, live cursors, and host migration. |
| Playable games | [`games/`](games/README.md) | Self-contained HTML games playable solo offline or multiplayer in a party room. |

## Run locally

Requires Node.js 24 and pnpm 9.15.0.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local   # configure DATABASE_URL
node --env-file=.env.local --import tsx scripts/migrate.ts
pnpm dev
```

To run the multiplayer party server locally:

```sh
cd party
npm ci
npm start
```

Common checks:

```sh
pnpm test
pnpm typecheck
pnpm build
```

## Docs

- [Local preview setup](docs/local-preview.md)
- [Plugin packaging & skills](plugin/README.md)
- [Party server & cartridge bridge](party/README.md)
- [Bundled games](games/README.md)
- [Verification record](VERIFICATION.md)

## Team

Built by [Krish Shah](https://github.com/isobarbaric), [Andrew Melbourne](https://github.com/Melbourneandrew), and [Ilya Platonov](https://github.com/realill).
