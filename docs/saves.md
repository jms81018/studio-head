# Save files

Code: `engine/save/save.ts`. Tests: `tests/save.test.ts`, `tests/save40.test.ts`.
Measure it yourself: `npx tsx tools/dev/save-size.ts [years]`.

## What a save holds

A save never copies pack content. It holds:

- **format and version.** Saves are upgraded step by step when loaded (format 1, the step 5 browser
  autosave, gains an empty world section to become format 2; format 2 gains an empty slate, bookings,
  cash flows, in-tray and ledger to become format 3, the weekly game). A save from a newer game is refused with
  a clear message rather than half-loaded.
- **packs:** the id and version of every pack it was made with. Loading with a pack missing, added or at
  another version still works, with a warning that says which.
- **play:** the studio, date, cash, the player's films, every permanent stat change (fame, injuries,
  comebacks), and the hidden-stat ranges the player has discovered. Since format 3 it also holds the
  weekly game: films in production (the slate), who is booked on what and until when, money due on
  later weeks, the in-tray, the scripts on the desk, the yearly ledger and
  a weekly note of cash (every week for two years, then one a quarter) for the Finances page. A save made mid-production
  resumes exactly where it was.
- **world:** what didn't come from any pack: people generated during play, every film released since
  the start year (the player's and rivals'), award results, and the news chronicle. Films and awards are
  never trimmed. Weekly news is rolled up into yearly summaries after two years.

The whole file is checked against a schema when it loads, so a damaged save is refused with the field
that's wrong, not loaded into a broken game.

## Size and load time

Targets: under 2 MB compressed and under 1 second to load after 40 years. "Load" means everything from
reading the file to the all-time records screen being ready: parse, check, upgrade, rebuild the world,
build the record tables and filmographies.

Measured on a real 40-year weekly game (Silver Harbor, 1985–2025, run week by week by a simple bot
that keeps up to three films in production):

| | |
|---|---|
| Films in the history book | 5,702 (208 the player's) |
| People generated during play | 440 |
| Permanent stat changes | 420 |
| File size | 2.7 MB as JSON, **0.40 MB compressed** |
| Load | **about 42 ms** (93 ms the first time): parse 8, check 16, rebuild 1, records 17 |
| Save | about 47 ms including compression |
| Playing the 40 years headless | 3.7 s (about 1.8 ms a week) |

Measured in Node on the development container. A slow laptop might take three or four times as long,
still well under a second. The browser stores the save uncompressed in IndexedDB (6 MB at 40 years is
fine there); the desktop app writes it gzipped to `Documents/Studio Head/Saves/<slot>.shsave`,
through a temporary file so a crash mid-write never leaves a broken save.

## Slots and listings

Each game (one save seed) keeps three rolling autosaves, `<game>-auto-1` to `-3`: a new autosave
replaces the oldest. Named saves are `<game>-n-<stamp>`, imported files `<game>-imp-<stamp>`. Saves made
before slots (`autosave`) still list and load; that game's next autosaves go to its new slots.

Beside each save the store keeps a **listing** of a few hundred bytes (`<slot>.shmeta` on desktop, a
second IndexedDB store in the browser): label, time saved and a summary (game, studio, year, week,
cash, films released, the last headline, and whether it's an autosave, a named save or an import).
The Load screen reads only the listings. A save without one is read once in full and summarized from
its contents. The summary also travels inside the save file (`summary`, optional), so an exported save
keeps it.

Earlier versions of this page quoted 0.64 MB and 80 ms from a projected save, made before the weekly
loop existed. Those projections were heavier than the real game: rival films' casts rarely change their
careers, and the chronicle holds fewer headlines than projected. The test (`tests/save40.test.ts`) now
plays the real weekly game.
