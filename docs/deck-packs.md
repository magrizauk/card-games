# Deck packs

A deck pack adds card fronts, card backs, or both. Fronts and backs are chosen separately in
**Card decks**, so a pack of backs works with any set of fronts.

## The easy way: just name the files

You don't need a `deck.json`. Put your SVG files in one folder and name them like this:

- **Fronts:** rank then suit, e.g. `AS.svg` (ace of spades), `10H.svg`, `QD.svg`, `KC.svg`. Ranks are
  `A 2 3 4 5 6 7 8 9 10 J Q K` (`T` also works for ten); suits are `S H D C`. Case doesn't matter. All 52 are needed.
- **Backs:** any name that starts with `back`, e.g. `back.svg`, `back-blue.svg`, `back_red.svg`, or any SVG in a
  folder called `backs`. The rest of the name (`Blue`, `Red`) is shown under the back.

Then use **Card decks → Import folder** (or zip the folder and use **Import .zip**). The folder's name
becomes the deck's name, and the card size is read from the first SVG's `viewBox`. Other files are ignored.

Add a `deck.json` (below) when you want to give an author, licence or source, or use other file names.

## Layout with deck.json

```
my-deck/
  deck.json
  faces/AS.svg  faces/2S.svg … faces/KC.svg   (52 files, if the pack has fronts)
  backs/blue.svg                              (if the pack has backs)
```

Import the folder, or a `.zip` of it, from **Card decks → Import**. Importing a pack with the same
`id` again replaces the old version.

## deck.json

```json
{
  "format": 1,
  "id": "my-deck",
  "name": "My deck",
  "author": "Your name",
  "licence": "CC-BY-4.0",
  "width": 169.075,
  "height": 244.64,
  "faces": "faces/{code}.svg",
  "jokers": { "red": "faces/joker-red.svg", "black": "faces/joker-black.svg" },
  "backs": [{ "id": "blue", "name": "Blue", "file": "backs/blue.svg" }]
}
```

| Field | Required | Notes |
|---|---|---|
| `format` | yes | Always `1` for now. |
| `id` | yes | Lower-case letters, digits and dashes. `vector`, `vector-bw`, `vector-grey`, `vector-inverted`, `vector-platinum`, `vector-backs` and `modern` are taken. |
| `name` | yes | Shown in the app. |
| `width`, `height` | yes | The card's natural size. Only the ratio matters; every card in the pack should match it. |
| `faces` | one of `faces`/`backs` | A path template where `{code}` becomes the card code, or a map from code to path. |
| `backs` | one of `faces`/`backs` | A list of `{ id, name, file }`. |
| `jokers` | no | Not used by any game yet. |
| `author`, `licence`, `source` | no | Shown next to the deck. Please say how others may share your art. |

**Card codes** are rank then suit: ranks `A 2 3 4 5 6 7 8 9 10 J Q K`, suits `S H D C`
(spades, hearts, diamonds, clubs). So `AS`, `10H`, `QD`, `KC`.

## Drawing tips

- Every file must be an SVG with a `viewBox`, so it scales sharply at any size.
- The app rounds the card's corners and adds the shadow; draw the card edge to edge.
- Embedded fonts may not exist on other PCs: convert text to paths.
- SVGs are shown as images, so scripts inside them never run.
