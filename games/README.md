# Party game catalog

Open a game's HTML file in your browser to play locally. For multiplayer, have everyone join the same party, then send the file through the [party upload API](../party/README.md#upload-a-game-over-http).

| Game (HTML) | Players | How to play |
| --- | --- | --- |
| [Alpenglow · Rescue Wing](alpenglow/1/alpenglow.html) | 1–4, solo or co-op | Choose a gun station and hold to fire. Protect the rescue airship through three waves. Two gunners hitting the same drone deal bonus damage. |
| [Blackout](blackout/1/blackout.html) | 1–4, solo or co-op | Switch off all nine lights. Each tile flips itself and its horizontal and vertical neighbors. |
| [Checkers](checkers/1/checkers.html) | 2, with party spectators or local pass-and-play | Choose Red or Ivory. Red moves first. Jump opposing pieces to capture them. |
| [Dune Express](dune-express/1/dune-express.html) | 1 courier, with party spectators | Deliver a parcel across 600 m of Mars. Switch lanes, jump striped hurdles and collect power cells. |
| [Mothwatch](mothwatch/1/mothwatch.html) | 1–4, solo or co-op | Press Start with the players in the party, build and upgrade towers, and protect the lantern from five waves of moths. |
| [Neon Snake](snake/1/snake.html) | 1–4, solo or competitive | Steer with arrows, WASD, or swipes. Eat food to grow and avoid collisions. |
| [Pine Ridge GP](racing/1/racing.html) | 1–4, solo or competitive | Hold Gas to start. Steer with arrows, WASD, or the on-screen controls and finish three laps. |
| [Quiz Pop!](quiz-pop/1/quiz-pop.html) | 1–4, solo or competitive | Pick a buzzer and lock in one of four answers before time runs out. Most correct answers across six categories wins. |

Each entry links to a versioned file under `games/<slug>/<version>/`. To add a game, follow the [game authoring guide](../.agents/skills/build-party-game/SKILL.md) and add a row here. To start a game from a script, use the [party upload API](../party/README.md#upload-a-game-over-http).
