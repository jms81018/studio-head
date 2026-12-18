# STUDIO HEAD

A deep, moddable movie studio management sim in the spirit of Total Extreme Wrestling.
You run a film studio week by week: you pick scripts, cast stars with hidden flaws and plan
releases, and you live with the results.

> Status: **version one, step 4 of 9.** A headless simulation of one film from pitch to results,
> bot players that run a studio for decades, and a balance report that measures the economy against
> design targets. Plus the data model, content packs and a developer UI. No playable UI yet.

## Requirements

- Node.js 20+ (developed on 22)

## Run

```bash
npm install
npm run dev          # opens the dev UI at http://localhost:5173
```

## Test and check

```bash
npm test             # engine tests (Vitest, headless)
npm run typecheck    # engine (no DOM, no Node), tools/tests (Node), UI (DOM)
npm run validate-pack                          # check everything in ./packs
npm run validate-pack -- packs examples/mods   # check mods against the base pack
npm run check        # all of the above
npx tsx tools/dev/career-curves.ts base:actor.cole_brannigan   # print a career over time
npx tsx tools/dev/one-film.ts 7 agnes_thorley action           # one film, pitch to results, as a report
npx tsx tools/dev/quality-scenarios.ts                         # quality spread for named setups
npx tsx tools/dev/miscast.ts                                   # the against-type gamble and worst cases
```

## Balance report

```bash
npm run balance                 # full report, a few minutes: reports/balance-report.md + CSVs
npm run balance -- --quick      # fewer runs, about 20 seconds
npm run balance -- --quick --set salary.maxFee=7000000 --set talentMarket.enabled=true
                                # try config changes without editing balance.json
```

The report runs bot players (random, competent, expert) through 20-year careers at three studio sizes,
checks the results against `config/balance-targets.json` (PASS/MISS), compares start years, and breaks
thousands of films down by genre, budget, star power, era and rating. `reports/` also gets `films.csv`,
`years.csv`, `careers.csv` and `market.csv` for your own analysis. How it works and how to read it:
[docs/balance.md](docs/balance.md).

## Project layout

```
engine/      pure TypeScript simulation. No UI, DOM or Node imports (engine/tsconfig.json enforces it)
  model/     schemas and types: content (entities.ts), packs (pack.ts), save-side state (world.ts)
  content/   pack loader, merge rules, conflict log, cross-reference checks
  sim/       the film pipeline: pitch, salary, quality, beats, reception (critics, audience),
             box office, background releases, results; plus aging, economy, discovery
  world/     history book (permanent), chronicle (compacted weekly logs), generated talent
  ai/        bot players and the multi-year studio runner
  rng/       seeded random numbers (state lives in the save)
config/balance.json   every tunable number
config/balance-targets.json   what the balance report checks against (design targets, not inputs)
packs/base/           the base universe, in the same format as user content packs
platform/node/        file-system pack source for tools, tests and (later) the desktop app
tools/                validate-pack, balance report (tools/balance), dev scripts
tests/                engine tests
ui/                   React + Vite front end
examples/mods/        two small example mods (they deliberately conflict, to show the mod list)
docs/                 content pack format, desktop and Steam plan
```

## Adding data

All game content lives in **content packs**: a folder with a `pack.json`, JSON data files and an
`images/` folder. The base game is itself a pack (`packs/base`). The full format is in
[docs/content-packs.md](docs/content-packs.md). Short version:

1. Make a folder next to `packs/base`, e.g. `packs/my-mod/`.
2. Add `pack.json`:
   ```json
   { "id": "my_mod", "name": "My Mod", "version": "1.0.0", "formatVersion": 1,
     "dependencies": ["base"], "currencyYear": 1985 }
   ```
3. Add records in `actors.json` (or several files in `actors/`), `directors.json`, `studios.json`,
   `genres.json`, `franchises.json`, `characters.json`, `films.json`. New records use your
   pack id as prefix: `my_mod:actor.jane_doe`.
4. To change one field of an existing record, use `patches.json`:
   `[{ "target": "base:actor.dana_whitlock", "set": { "hidden.ego": 80 } }]`
5. Run `npm run validate-pack` and fix anything it reports. The in-game **Mods** tab shows
   the load order and every record a pack replaced or patched, with conflicts between packs flagged.

Word lists (`titles.json`, `loglines.json`, `quotes.json`, `names.json`, `headlines.json`) are objects of
string arrays. They **merge** across packs instead of replacing, so a pack can just add words.

Portraits: put images in `images/actors/` and set `"portrait": "images/actors/jane_doe.png"`. If the
file is missing, a generated placeholder is shown.

## Design notes

- **Money is in each year's dollars.** Historical film grosses are in their release year's dollars;
  salaries, studio cash and typical budgets are in the pack's `currencyYear` dollars. `config/balance.json →
  economy` holds two price indices: ticket prices, and production costs, which grew much faster.
- **Careers are a curve plus a change log.** Each person has peak stats and a curve type
  (`early_bloomer`, `steady`, `late_bloomer`, optional `peakAge`). Injuries, scandals, comebacks and
  fame from hits or flops are permanent stat changes stored in the save, applied on top of the curve.
- **The history book is never compacted.** Every film, award, record and filmography is kept forever.
  Only the weekly chronicle (headlines, inbox, hype logs) is rolled into yearly summaries after
  `history.keepWeeklyYears` years. A test simulates 40 years and checks the all-time records against
  uncompacted data.
- **Mod conflicts are visible.** When a later pack replaces or patches a record, the loader logs it.
  If two packs other than the record's owner fight over the same record, it is flagged as a conflict.
- **How a film plays out** is explained in plain English in [docs/quality-model.md](docs/quality-model.md)
  and [docs/film-pipeline.md](docs/film-pipeline.md).
- **Stars sell tickets, not quality.** Draw drives openings and salaries, never quality. Bad performances
  cost more than good ones earn, and casting against type is a gamble driven by the actor's range.
- **Desktop:** Electron, chosen for its more proven Steam path. See [docs/desktop-and-steam.md](docs/desktop-and-steam.md).

## Roadmap (version one)

1. ~~Stack, folder structure, content pack format~~
2. ~~Data model and sample data (20 actors, 3 studios, 3 directors)~~
3. ~~Headless simulation of one movie from pitch to results, with tests~~
4. ~~Balance report script, bot players~~ (economy tuning waits on design sign-off)
5. Minimal UI to play one movie end to end
5b. Electron shell: real mods folder (tested by loading mods from an actual folder on disk), saves on disk, packaged builds
6. Weekly calendar, inbox, "sim until" button
7. Full version one data (≈300 actors, 30 directors, 12 studios)
8. Ratings, marketing, press tours, difficulty settings
9. Creation tools, tutorial, polish
