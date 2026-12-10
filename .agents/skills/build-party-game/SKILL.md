---
name: build-party-game
description: Design, build, and playtest a self-contained 3:2 HTML game for the Sidequest party runtime in this repository. Use for a new game, a multiplayer adaptation, or improvements to an existing game's controls, layout, or play.
---

# Build a party game

Deliver a playable round in a single offline-capable HTML file, including its CSS, JavaScript, and art. Keep the file at or below 96 KiB (98,304 bytes). Bundled games follow `games/<slug>/<version>/<slug>.html`. Add each game to the [game catalog](../../../games/README.md) with its play modes and objective.

When the user asks for a 3D game, use Three.js for the game world and camera. Bundle the Three.js modules the game uses into the HTML so it runs offline within the 96 KiB limit.

## Find the decision that makes the game worth replaying

- Start with a sentence a player could tell a friend. “Finish three laps. Take the outside line for a boost, or hug the inside to block the pass.” Build enough of the round to try that choice before adding more tracks, power-ups, or menus.
- Give the first screen a concrete objective and an obvious first action. Show whose turn it is in a board game, or mark the local player's car on a shared starting grid. Keep colors paired with names, shapes, or symbols.
- Let players learn from the result of an action. Preview a legal landing square before a jump. On a missed boost, leave the pad visible and show the rival pulling ahead. Use sound as a supplement to visible feedback.
- Give the round a reason to end and the group a reason to replay. Make the finish condition visible during play, name the winner or team result, and make the route to another round easy to find. For a co-op game, give players information or actions that reward talking to each other.

## Fit the whole game into a 3:2 landscape stage

Use one logical stage, for example **960 × 640**. Keep the board, scores, prompts, and on-screen controls inside it. Center and uniformly scale the stage within the available iframe or standalone window. Let unused space form margins. A square checkers board can stay square inside the stage. Everyone should see the same board orientation and extent.

For a canvas game, give the canvas intrinsic dimensions `width="960" height="640"`. Use the stage as the positioning parent for any HTML controls. The stage width is capped by both viewport dimensions.

```css
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { display: grid; place-items: center; background: #16211c; }
.stage {
  position: relative;
  width: min(100vw, 150dvh);
  aspect-ratio: 3 / 2;
}
.stage canvas { display: block; width: 100%; height: 100%; }
```

To map a pointer into the game world, subtract the rendered canvas rectangle’s left/top from the event’s client coordinates. Multiply by `960 / rect.width` and `640 / rect.height` respectively. Keep game state in logical units across resizes. Size touch targets and text for the smallest rendered stage. Verify a tap near each edge after resizing.

## Let multiplayer players choose sides before play

1. Open each multiplayer round with a shared side picker. Show the available sides, who has chosen each one, and which seats still need players. For a free-for-all, let players choose a character or color. For co-op, let them choose a role or player slot.
2. Send each choice to the host as an input. Use the relay’s player ID to accept one seat per participant and enforce each side’s capacity. If two players claim the last seat on a side, accept the first valid claim and show the remaining choices to the other player. Checkpoint the assignments and round phase so a new host can resume selection.
3. While players choose, keep the simulation clock stopped and reject gameplay inputs. Start automatically when all required seats are filled. Anyone without a seat watches as a spectator. Release seats held by players who disconnect during selection, and reopen the picker on restart.

[Checkers](../../../games/checkers/1/checkers.html) shows the two-player flow. One player chooses Red, another chooses Ivory, and Red can move as soon as both have chosen.

## Share one round across browsers

For the message shapes and host migration contract, use the [party bridge reference](../../../party/README.md#cartridge-bridge). For a small working handshake, read the [Blackout cartridge](../../../games/blackout/1/blackout.html).

- A player sends intent, such as a destination square or a steering direction. The host uses the relay's player ID to check whether that action is legal. A stale click must not take two turns. In a real-time game, clear held controls on release or focus loss.
- Let the host own the rules, timers, randomness, score, and result. Checkpoint enough state for a new host to continue the same round. Each browser renders the accepted state and adds its own selection or “you” marker. Give spectators a readable view of the action.
- Support direct opening of the HTML for a quick playtest. If the rules need two people, local pass-and-play works for turn-based games. For upload or catalog attachment requests, follow the [existing delivery workflow](../../../plugin/sidequest/skills/create-game/SKILL.md#deliver-or-launch).

## Playtest before handoff

1. Play a round from the opening screen to the result and replay it. Watch for a choice that always wins, a player who spends most of the round waiting, or a loss whose cause is unclear. Adjust the rule, timing, or feedback and replay that moment.
2. Open at **360 × 640** and **1280 × 720**. The stage should measure **360 × 240** and **1080 × 720** respectively, within pixel rounding. Check HUD legibility, touch controls, and hit detection, including in the actual party iframe.
3. For shared play, use two independent browser sessions in one local party. Try moving before side selection finishes, then have both players claim the same last seat. Verify only one claim succeeds and choosing another open seat lets play begin. Check that both players can affect the same round, a late joiner sees the current state, and closing the host preserves progress when the rules allow play to continue. Confirm a restart creates a fresh round.
4. Open the delivered file offline and check its byte size with `wc -c`. Report what you actually played and any multiplayer path you could not verify.
