---
name: create-game
description: Build or adapt a playable HTML game for offline or Sidequest play. Use also to draft, edit, attach files to, publish, or unpublish a Sidequest catalog listing.
---

# Create Game

For a listing-only request, skip game construction and start at **Manage a listing**. Publishing still requires the thumbnail check below.

Deliver the requested game as one playable HTML file. Inline its JavaScript, CSS and artwork so it opens offline and in a scripts-only sandbox. Keep the encoded file within 96 KiB. A catalog listing is metadata; creating or publishing one is a separate action.

When the user asks for a 3D game, use Three.js for the game world and camera. Bundle the Three.js modules the game uses into the HTML so it runs offline within the 96 KiB limit.

[Blackout](assets/blackout.html) is a working co-op puzzle and bridge example. For a new game, keep the bridge behavior that applies and replace the mechanics, controls, and presentation. Give the player a clear objective, controls, feedback, and a way to play another round.

Fit the board, score, prompts and touch controls inside a uniformly scaled 3:2 landscape stage. Test at phone and desktop sizes. For multiplayer, let participants choose a side, role or seat before play. Have the host arbitrate competing claims and release disconnected seats during selection. Checkpoint assignments and phase, hold gameplay until required seats fill, and reopen selection on restart.

## Shared play

- Listen before posting `ready` to the parent. Messages use `bridge: "sidequest/1"` and a `type`. Check the parent window and origin. Use the referrer origin when available, or pin the first parent `configure` origin after the initial handshake.
- On `configure`, stop any old loop. Read `session`, `epoch`, `selfId`, `isHost`, `participants`, `status`, and `latest`. Participant records have an `id`. New arrivals outside the round roster spectate. Optional JSON game rules arrive as `rules` (16 KiB encoded limit).
- Players submit `input` with the session and a game-defined value. The host receives the relay's player ID and epoch, validates the move and advances the game. Only the host sends `checkpoint` with session, epoch, an increasing integer tick, full state and a finished flag. Include everything a promoted host needs, including timers or randomness when applicable. Restore from `latest.state` and `latest.tick` on promotion. All clients draw the accepted `render.state`.
- Exercise the actual controls, win/loss, replay and narrow layout. For shared play, test two browsers in a local party, a late join and a host handoff. Opening details in the catalog is not a play event.

## Capture the listing thumbnail

When preparing a new listing, publishing a listing without a thumbnail, or creating a requested cover, use the creator’s chosen artwork if supplied. Otherwise, capture a PNG of the actual game during the playtest. Keep an existing cover when publishing or editing unrelated listing details.

1. Open the playable HTML and play until the core action is visible. For example, steer the snake toward food or make the first capture in checkers. For a multiplayer-only game, capture the shared board after players have joined.
2. Frame the game at its native 3:2 aspect ratio (960 × 640 is a good starting size). Take a PNG screenshot of the **rendered game stage** using the browser’s element screenshot or a screenshot clipped to the stage bounds. Include the in-game HUD and exclude browser chrome, party chat, and surrounding margins.
3. Open the saved PNG at card size. Check that the main action is recognizable and stays visible in a centered crop. If the file exceeds 4 MiB, reduce the dimensions proportionally and export again. Deliver the PNG alongside the HTML. When attaching it to a listing, use role `thumbnail` and content type `image/png` in **Attach files** below.

## Deliver or launch

Give the user the playable HTML and its controls. For a requested room launch, follow [Play Games](../play-games/SKILL.md#start-a-round).

## Manage a listing

Sidequest Dev is a shared catalog. Anyone with its URL can read drafts, edit listings, attach files, publish and unpublish. Use the hosted MCP connection directly.

- Call `create_game` for a shared draft using the intended title and an explicit `play_mode` of `solo` or `multiplayer`. Reuse one UUID `request_key` and identical input if the reply is lost. Describe the objective and controls. Tags and an HTTPS thumbnail URL are optional.
- For existing work, find the intended listing with `list_games` and `owned_only: true`, then read it with `get_game`. Call `update_game` with only the requested fields in `changes`. Null clears the description or thumbnail URL. Edits to a published listing go live immediately.
- When asked to make the listing public, read it with `get_game` and check `thumbnail_url`. Preserve an existing thumbnail. If it is missing, follow **Capture the listing thumbnail**, then **Attach files** with role `thumbnail`. Confirm that `complete_game_upload` succeeded and the returned listing has a thumbnail before calling `publish_game`; use the returned version as `expected_version`. If neither the playable game nor supplied artwork is available, or capture or attachment fails, report the blocker and do not publish without a thumbnail.
- Call `publish_game` only after the thumbnail check above; it also requires a nonblank description. Use `unpublish_game` to withdraw a published listing while retaining its data. Use the latest observed listing version as `expected_version` for edits and transitions. On conflict, reread and reconcile the intended change, including the thumbnail check before retrying publication. Report the status the server confirms.

## Attach files

For each file call `prepare_game_upload` with `game_id`, the lowercase SHA-256 hex digest of the original bytes, and an asset with `role`, `content_type` and exact `size_bytes`. A thumbnail accepts PNG, JPEG or WebP up to 4 MiB. A cartridge accepts UTF-8 HTML as `text/html` up to 96 KiB and requires inclusive `min_players` and `max_players` from 1 to 4. The attachment sets the listing mode to solo when the maximum is 1 and multiplayer otherwise.

PUT the original bytes to the returned URL with its headers. After success call `complete_game_upload` with `game_id`, `upload_id` and `expected_version`. Carry the returned version into the next attachment. Retry an uncertain completion with the same upload ID. Reconcile version conflicts before replacing an asset. A published listing with an active cartridge can be selected by **Play next** for a matching room size.
