# Solitaire rules engine

Adapted from [ZoliQua/Solitaire-Game](https://github.com/ZoliQua/Solitaire-Game) `src/logic`
(MIT License, Copyright (c) 2026 Zoltán Dul). The original licence text is in
`LICENSES/Solitaire-Game-MIT.txt`. Changes: card types now come from `src/cards/types.ts`;
the arcade scoring module was dropped.

Pure functions only: no React, no DOM. Every move returns a new state and never mutates.
