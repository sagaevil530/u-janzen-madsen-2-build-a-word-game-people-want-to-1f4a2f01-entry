# LETTERFALL

An original word game for the make.fun **u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01** bounty.

Letters rain into an 8×8 well. Tap a path of orthogonally touching tiles to spell a word, then hit **DETONATE** — the word explodes, the tiles above fall with gravity, and a fresh row drops in every few seconds. If any column fills to the top, the well overflows and you lose. Reach **1000 points** to win.

The twist is the chain: detonate again within 6 seconds and your multiplier climbs, up to ×5. Each level raises the minimum word length (3 → 7), so short words stop counting and you have to hunt for longer ones while the well keeps filling.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server). No network request is made; every sound is synthesised live with the Web Audio API and all art is drawn on canvas.

| Control | Action |
| --- | --- |
| Mouse click / drag | Select a path of touching letter tiles |
| Arrow keys | Move the tile cursor |
| Enter / Space | Detonate the selected word |
| Backspace / Esc | Clear the current selection |
| H | How-to-play panel |

Score is word length × chain multiplier. Detonating quickly in succession builds the chain; waiting too long resets it. The rules, controls and the wordplay are shown on the start screen and in the in-game help panel.
