# Grand Deck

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
npm run tauri build  # Windows installer
```

## Release a new version

On Windows, from the repo folder:

```
npm run release -- patch    # 0.1.0 -> 0.1.1, for fixes
npm run release -- minor    # 0.1.0 -> 0.2.0, for new games or features
npm run release             # rebuild the current version
```

This bumps the version (package.json is the single source; the About screen and the installer read it),
runs the tests, builds the installer and copies it to `release/Grand-Deck-<version>-setup.exe`.

The installer installs for the current user without needing admin rights, adds Start menu and optional
desktop shortcuts, and installs WebView2 if it is missing. Running a newer installer over an older version
upgrades in place and keeps settings, statistics, saved games and imported decks (they live in
`%LOCALAPPDATA%\com.cardgames.app`, which the upgrade does not touch). Don't change `identifier` in
`src-tauri/tauri.conf.json`, or installed copies would lose that data. Uninstalling also keeps it unless
"Delete the application data" is ticked. Older installers refuse to replace a newer version.
The app used to be called Card Games: the installer quietly removes an old Card Games install and its
shortcuts first (see `src-tauri/installer/hooks.nsh`), keeping its data, since both names share the identifier.

To publish on GitHub, commit the bump and push a tag (`git tag v0.1.1 && git push --follow-tags`): the
Release workflow builds the installer and attaches it to a draft release for you to publish.

The installer is not code-signed yet, so Windows SmartScreen shows "Windows protected your PC" the first
time; choose More info > Run anyway. The installer's pictures are drawn by `npm run installer-art`, and `npm run icons` redraws the app icons from `public/app-icon.svg`.

## Layout

- `src/shell/` launcher, deck picker, shared top bar
- `src/cards/` card types, deck-pack format, loader and import (IndexedDB)
- `src/games/registry.ts` the games the launcher shows
- `src/games/hearts/` Hearts table, rules engine and computer players in `logic/`
- `src/games/solitaire/` table layout, drag and drop, and the rules engine in `logic/`
- `public/decks/` built-in deck packs
- `scripts/split_vector_cards.py` rebuilds the card fronts from the Vector Playing Cards 3.2 face sheets
- `scripts/split_vector_backs.py` rebuilds the patterned backs from the Vector Playing Cards 3.2 backs sheet

## Licences

The app is GPL-3.0-or-later (see `LICENSE`). It includes:

- Solitaire rules engine adapted from [ZoliQua/Solitaire-Game](https://github.com/ZoliQua/Solitaire-Game), MIT (`LICENSES/Solitaire-Game-MIT.txt`).
- Card fronts (Colour, Black and white, Greyscale, Inverted, Platinum) and the patterned backs in `public/decks/vector-backs`: Vector Playing Cards 3.2, "Shiny Happy People" faces and `PLAYING_CARD_BACKS.svg` – https://totalnonsense.com/open-source-vector-playing-cards/ – Copyright 2011, 2021 – Chris Aguilar – conjurenation@gmail.com. Licensed under: LGPL 3.0 – https://www.gnu.org/licenses/lgpl-3.0.html (`LICENSES/Vector-Playing-Cards-LGPL-3.0.txt`). Jester Joker by John Merrill, coloured by Chris Aguilar. Split into one file per card by `scripts/split_vector_cards.py`.
- Card sounds from [Casino Audio](https://kenney.nl/assets/casino-audio) by Kenney, CC0 (`public/sounds/LICENSE-Kenney-Casino-Audio.txt`). Trimmed for snappier timing; which recording plays for what is set in `public/sounds/sounds.json`.
