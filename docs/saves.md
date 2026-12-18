# Save files

Code: `engine/save/save.ts`. Tests: `tests/save.test.ts`, `tests/save40.test.ts`.
Measure it yourself: `npx tsx tools/dev/save-size.ts [years]`.

## What a save holds

A save never copies pack content. It holds:

- **format and version.** Saves are upgraded step by step when loaded (format 1, the step 5 browser
  autosave, gains an empty world section to become format 2). A save from a newer game is refused with
  a clear message rather than half-loaded.
- **packs:** the id and version of every pack it was made with. Loading with a pack missing, added or at
  another version still works, with a warning that says which.
- **play:** the studio, date, cash, the player's films, every permanent stat change (fame, injuries,
  comebacks), and the hidden-stat ranges the player has discovered.
- **world:** what didn't come from any pack: people generated during play, every film released since
  the start year (the player's and rivals'), award results, and the news chronicle. Films and awards are
  never trimmed. Weekly news is rolled up into yearly summaries after two years.

The whole file is checked against a schema when it loads, so a damaged save is refused with the field
that's wrong, not loaded into a broken game.

## Size and load time

Targets: under 2 MB compressed and under 1 second to load after 40 years. "Load" means everything from
reading the file to the all-time records screen being ready: parse, check, upgrade, rebuild the world,
build the record tables and filmographies.

Measured on a 40-year save (Silver Harbor run by the competent bot, 1985–2025):

| | |
|---|---|
| Films in the history book | 5,869 (319 the player's) |
| People generated during play | 800 |
| Permanent stat changes | 11,934 |
| File size | 5.9 MB as JSON, **0.64 MB compressed** |
| Load | **about 80 ms** (130 ms the first time): parse 16, check 36, rebuild 7, records 21 |
| Save | about 70 ms including compression |

Measured in Node on the development container. A slow laptop might take three or four times as long,
still well under a second. The browser stores the save uncompressed in IndexedDB (6 MB at 40 years is
fine there); the desktop build will write it compressed.

Part of that 40-year save is projected, because the weekly loop doesn't exist until step 6: rival films
are given casts, their people gain and lose fame as often as the player's do, and the news chronicle
is filled at six items a week. Those projections are on the generous side. Once step 6 exists, the test
switches to a real 40-year game.
