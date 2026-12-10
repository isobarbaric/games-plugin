---
name: create-game
description: Build a playable, self-contained HTML game for offline play or a Sidequest party. Use for requests to create a game or adapt one for shared play.
---

Deliver the requested game as one playable HTML file. Inline its JavaScript, CSS and artwork so it opens offline and in a scripts-only sandbox. Keep the encoded file within 96 KiB. A catalog listing is metadata; creating or publishing one is a separate action.

[Blackout](assets/blackout.html) is a working co-op puzzle and bridge example. For a new game, keep the bridge behavior that applies and replace the mechanics, controls, and presentation. Give the player a clear objective, controls, feedback, and a way to play another round.

## Shared play

- Listen before posting `ready` to the parent. Messages use `bridge: "sidequest/1"` and a `type`. Check the parent window and origin. Use the referrer origin when available, or pin the first parent `configure` origin after the initial handshake.
- On `configure`, stop any old loop. Read `session`, `epoch`, `selfId`, `isHost`, `participants`, `status`, and `latest`. Participant records have an `id`. New arrivals outside the round roster spectate. Optional JSON game rules arrive as `rules` (16 KiB encoded limit).
- Players submit `input` with the session and a game-defined value. The host receives the relay's player ID and epoch, validates the move and advances the game. Only the host sends `checkpoint` with session, epoch, an increasing integer tick, full state and a finished flag. Include everything a promoted host needs, including timers or randomness when applicable. Restore from `latest.state` and `latest.tick` on promotion. All clients draw the accepted `render.state`.
- Exercise the actual controls, win/loss, replay and narrow layout. For shared play, test two browsers in a local party, a late join and a host handoff. Opening details in the catalog is not a play event.

## Deliver or launch

Give the user the HTML file. If they ask to launch in a named room, use the room URL they supply and keep a browser connected there. Upload HTML → Choose HTML file starts a session. For the API, POST the raw HTML bytes as `text/html` to `/api/parties/<party-id>/games` on that party's origin. For an empty-room-only upload or a known replacement, send JSON with `html`, optional `name` and `rules`, and `expectedSession` set to null or the observed session ID. Upload replaces play for everyone in that room. A 201 returns partyId, sessionId and version. On a stale-session conflict, recheck the destination before replacing anything.

## Attach files to a catalog game

Use `create_game` for a draft, or `get_game` for the intended existing game. For each local file compute its exact byte length and SHA-256 hex digest. Call `prepare_game_upload` with game_id, sha256 and an asset object. Use role thumbnail with image/png, image/jpeg or image/webp up to 4 MiB. Use role cartridge with text/html up to 96 KiB and inclusive min_players and max_players in 1–4. Use solo listing mode only for one-player-only games.

PUT the original file as the HTTP body to the returned URL, using the returned headers. After success call `complete_game_upload` with game_id, upload_id and expected_version. Carry its returned version into the next attachment. On a lost completion reply retry the same upload ID. On version conflict reread and reconcile before replacing. Publish when requested; eligible published games become available in the party sidebar.
