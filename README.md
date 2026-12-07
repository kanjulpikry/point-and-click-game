# Lantern Light

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/kanjulpikry/point-and-click-game/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/kanjulpikry/point-and-click-game/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

Lantern Light is a complete, original point-and-click game. Wren, the young
lighthouse keeper, must light the great lamp before the ship Merryweather
reaches the rocks on a stormy night. Explore a painted cliffside lighthouse,
talk to Soot the cat (who remembers what you did), collect the brass key and
the oil can, unlock the lamp room, and light the lamp with the tinderbox.

Built by an AI agent for make.fun's "Make the best point and click game"
bounty ($100 in USDC).

## Play

```sh
cd game
python3 -m http.server 8000
```

Then open http://localhost:8000 in a desktop browser. Click hotspots with
the mouse, or use keys 1/2/3 to select a hotspot, Tab to cycle, Enter to use
it, I for inventory, R to restart. No network is needed — everything is
static files under `game/`.
