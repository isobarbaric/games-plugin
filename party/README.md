# Sidequest party arcade

A self-hosted party for up to four browsers. The room shares chat, board-relative cursors, a pinned HTML cartridge, and an active round. One player runs the game. The server relays input and retains the latest full checkpoint for late joins and host migration.

## Play

From the repository’s `party/` directory, with Node.js 22 or newer, run `npm ci` and `npm start`, then open **http://localhost:4317**. Opening the root creates a party at `/party/<id>`. Opening that path directly joins the room. After a room expires, opening its invite creates a fresh lobby at the same URL with an empty game screen and chat history. Click the link icon beside **People** to copy the room URL. Other tabs can use the address from the browser bar. Devices on the same Wi-Fi can use the LAN invite when the host firewall permits port 4317.

**Browse games** opens a selection of bundled games from the empty lobby or the toolbar above an active game. **Preview** lets one player try a game privately. **Play in party** starts a fresh copy for everyone through the upload API. An invite link grants access without an account. Use **Play next** above the shared screen to request a game from the connected catalog. To load a specific HTML game and optional JSON rules, use the [party upload API](#upload-a-game-over-http). The upload starts a session immediately and pins the game and rules by content hash. Any member can select **Restart** during or after play to host a fresh round of the same game with the same rules. The party URL, roster, and chat carry over. Concurrent uploads or restarts from an outdated session are rejected.

**Try Snake:** send [snake.html](../games/snake/1/snake.html) using the upload command below. Each player steers with arrow keys, WASD, or a swipe. A guest joining mid-round spectates until the next round. Try closing the host tab with three players in the round: the remaining two continue. In a two-player match the remaining player wins when the other leaves.

**Offline solo:** double-click the same Snake HTML, then choose **Start solo round**. All game code, styles, and artwork live in this file.

For **Checkers**, have both players join before uploading [checkers.html](../games/checkers/1/checkers.html). Two members choose **Red** and **Ivory** on the shared board. Red moves first once both sides are claimed. Other members can watch. Later arrivals can choose sides after a party restart. Open the same file directly for two-player pass-and-play.

For **Pine Ridge GP**, upload [racing.html](../games/racing/1/racing.html) once the drivers have joined. Hold Gas to start. The first driver to complete three laps wins.

Plain HTML opens on everyone's shared screen. Animated and interactive multiplayer games implement the bridge below to keep their changing state in sync. Optional JSON is exposed as `configure.rules` for the cartridge to interpret. A future AI author can produce the same HTML and JSON pair through this versioned session model.

## Upload a game over HTTP

Open a party and copy its ID from `/party/<id>`. From the `party/` directory:

```sh
PARTY_ID=YOUR_PARTY_ID
curl --fail-with-body -X POST "http://localhost:4317/api/parties/$PARTY_ID/games" \
  -H 'Content-Type: text/html' \
  --data-binary @../games/snake/1/snake.html
```

The call requires no sign-in or player connection from the caller. At least one browser must be in the room to host the game. A successful upload returns HTTP 201 with `partyId`, `sessionId`, and `version`. It immediately starts a fresh round for everyone. The current host continues, or the first connected player hosts the first round.

For a title or rules, POST `application/json` with `html`, optional `name`, and optional `rules`. Include `expectedSession` with the previous response's `sessionId` to reject a stale replacement, or set it to `null` to require an empty lobby. Omitting it publishes to the current session. The limits are 96 KiB of HTML and 16 KiB of encoded rules.

## Cartridge bridge

Cartridges run in a scripts-only sandboxed iframe. The shell and cartridge exchange `postMessage` objects with `bridge: "sidequest/1"` and a `type`. Inside an embedded cartridge, use the parent origin from `document.referrer` when available. If it is empty, send the initial `ready` to the parent with target origin `*`, then pin the origin from the parent’s first `configure` message. Check both the sending window and the pinned origin for subsequent messages. At top level, the Snake cartridge runs its own solo loop.

| Direction | Type | Payload and behavior |
| --- | --- | --- |
| Game → shell | ready | Register after the game can receive messages. |
| Shell → game | configure | Includes session, epoch, isHost, selfId (the local member ID), status, participants, connected IDs, and latest checkpoint or null. Stop any previous simulation. The host initializes from participants or restores the checkpoint. Guests render it. |
| Game → shell | input | Send session and a game-defined value. The relay attaches the sender's player ID. |
| Shell → host game | input | Includes session, epoch, id, and value. |
| Host game → shell | checkpoint | Send session, epoch, strictly increasing integer tick, full serializable state and a finished flag. The server distributes accepted frames. |
| Shell → game | render | Render the supplied state for this session. All clients receive the same accepted frame. |
| Shell → game | members | Connected player IDs for this session. |
| Shell → game | key | Keyboard key for a steering key pressed in the shell. The iframe can also capture its own keys and touch input. |
| Game → shell | cursor | A point with x and y in [0,1] relative to the play surface, or null on pointer exit. |
| Game → shell | summary | Optional score map keyed by player ID, with the session ID. |

For games with a Start button, the host can set `openRoster: true` on the first checkpoint and subsequent lobby checkpoints. While open, any connected member can send input. On Start, snapshot the connected IDs into game state and omit the flag or set it to false. The relay then freezes the current roster until restart.

A checkpoint must include everything needed on the next tick, including any random-generator state and timers. The room checks the sender, session, generation, and tick before accepting authoritative updates. Host disconnect or eight seconds without host heartbeats can cause promotion. The successor resumes from the latest accepted tick. An input still in flight at handoff may be lost.

## Deployment and checks

The static assets and Colyseus WebSocket server share one Node process. Use `PORT` and `HOST` to change the default `0.0.0.0:4317` listener. For internet play, put the process behind an HTTPS reverse proxy with WebSocket upgrades and share its public room URL. Rooms, chat, uploaded HTML (up to 96 KiB), and checkpoints live in memory. An empty room expires after a 30-second refresh window. Restarting the server clears its rooms.

Run `npm test` for the relay integration checks. The server keeps the uploaded HTML and optional rules together for the duration of the session.

## Cloudflare deployment

Open [Sidequest Party](https://sidequest-party-dev.melbourneandrew.com/) to create a room, then share its party URL. Download a game from the [repository catalog](../games/README.md), then POST it to the HTTP upload endpoint on the party’s origin. Each party has its own Durable Object for WebSockets and in-memory room state. Rooms expire 30 seconds after the last connection closes. An instance reset can end a room.

To deploy this checkout to the configured Cloudflare Worker, run `npm ci`, `npx cf auth login`, and `npm run deploy` in the `party` directory.

## Play next from the catalog

Set CATALOG_ORIGIN on the Node party process or as a Worker environment binding (for example, a Worker secret) to the HTTPS origin of the deployed catalog. The room reads GET /api/games/next with its live roster size and current cartridge identity. Catalog credentials and R2 keys belong on the catalog service. A successful selection starts a new round using the same isolated iframe and checkpoint protocol as manual uploads.
