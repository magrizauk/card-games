# Card Games

Spider, FreeCell, Hearts and more for Windows 10/11: the gameplay of the Windows 95/98 classics
with a modern look. Card fronts and backs are SVG deck packs that anyone can make
(see [docs/deck-packs.md](docs/deck-packs.md)).

Built with [Tauri 2](https://tauri.app), React and TypeScript.

## Status

| Game | State |
|---|---|
| FreeCell | Playable. Game numbers 1–32000 match the classic Windows deals. |
| Spider | Playable, 1, 2 or 4 suits. |
| Solitaire (Klondike) | Playable, draw 1 or 3. |
| Hearts | Playable against three computer players, with Windows rules (passing, no points on the first trick, shooting the moon, game to 100). |

Controls: drag cards, or click a card to select it and then click where it should go. Double-click sends a card to the best place (in FreeCell, to a free cell); this can be changed or turned off in Options. Hold the right mouse button on a card to see it in full; in FreeCell and Solitaire, right-clicking the last card of a pile plays it like a double-click. Ctrl+Z undo, F1 how to play, F2 new game,
H hint, Esc back to the game list. Games in progress are saved automatically. The Options screen sets animation speed, sound, theme, table colour and click behaviour.

## Develop

Needs Node 20+ and, for the desktop app, Rust and the
[Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/).

```
npm install
npm run dev          # browser at http://localhost:1420
npm run tauri dev    # desktop window
npm test             # rules, layout and deck-pack tests
npm run tauri build  # Windows installer (MSI and NSIS)
```

## Layout

- `src/shell/` launcher, deck picker, shared top bar
- `src/cards/` card types, deck-pack format, loader and import (IndexedDB)
- `src/games/registry.ts` the games the launcher shows
- `src/games/hearts/` Hearts table, rules engine and computer players in `logic/`
- `src/games/solitaire/` table layout, drag and drop, and the rules engine in `logic/`
- `public/decks/` built-in deck packs
- `scripts/split_svg_cards.py` rebuilds the classic fronts from the svg-cards package
- `scripts/split_vector_cards.py` rebuilds the Vector Cards fronts from the Vector Playing Cards 3.2 colour sheet

## Licences

The app is GPL-3.0-or-later (see `LICENSE`). It includes:

- Solitaire rules engine adapted from [ZoliQua/Solitaire-Game](https://github.com/ZoliQua/Solitaire-Game), MIT (`LICENSES/Solitaire-Game-MIT.txt`).
- Default card fronts (Vector Cards): Vector Playing Cards 3.2, "Shiny Happy People" colour faces – https://totalnonsense.com/open-source-vector-playing-cards/ – Copyright 2011, 2021 – Chris Aguilar – conjurenation@gmail.com. Licensed under: LGPL 3.0 – https://www.gnu.org/licenses/lgpl-3.0.html (`LICENSES/Vector-Playing-Cards-LGPL-3.0.txt`). Jester Joker by John Merrill, coloured by Chris Aguilar. Split into one file per card by `scripts/split_vector_cards.py`.
- Classic card fronts from [SVG-cards](https://github.com/htdebeer/SVG-cards) by David Bellot and Huub de Beer, LGPL-2.1 (`LICENSES/SVG-cards-LGPL-2.1.txt`).
- Card sounds from [Casino Audio](https://kenney.nl/assets/casino-audio) by Kenney, CC0 (`public/sounds/LICENSE-Kenney-Casino-Audio.txt`). Trimmed for snappier timing; which recording plays for what is set in `public/sounds/sounds.json`.
