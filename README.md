# STUDIO HEAD

A deep, moddable movie studio management sim in the spirit of Total Extreme Wrestling.
You run a film studio week by week: you pick scripts, cast stars with hidden flaws and plan
releases, and you live with the results.

> Status: **version one, step 6 of 9.** You run a studio week by week from an office with the trade
> paper on the desk: greenlight films into a slate, watch them shoot, see your openings go head to head
> with rival releases as a main event, and read the books when the run ends. Rival films have real casts,
> so the people you want are often busy. "Sim until something needs me" moves time until it does.
> Underneath: a headless simulation, bot players that run studios for decades, and a balance report.

## Requirements

- Node.js 20+ (developed on 22), from https://nodejs.org (the LTS installer includes npm)
- Git, to get the code (https://git-scm.com)

First time on a new computer:

```bash
git clone https://github.com/jms81018/studio-head.git
cd studio-head
npm install
npm run dev
```

Then open http://localhost:5173 in a browser. Leave the terminal open while you play; Ctrl+C stops it.
To get later updates: `git pull`, then `npm install` again (in case new packages were added), then `npm run dev`.

## Run

```bash
npm install
npm run dev          # opens the game at http://localhost:5173
```

**Playing:** the **Studio** tab. Choose a studio. You start in the office, in March 1985:
- **The trade paper** (The Reel Ledger) leads with your next opening when one is close: a tale of the
  tape against the strongest rival film that weekend, exhibitor heat (what tracking expects, and why),
  and your head-to-head record with that studio. Below it: the weekend top 10 and the week's headlines.
- **The slate** is a corkboard of your films by stage (development, shooting, post and campaign, in
  theaters). The **+ Greenlight a film** card opens the scripts on the desk; pick one, hire a director
  and cast (busy people are marked with whose film they're on and when they're free), set the budget,
  beats, release date and marketing, and greenlight it. The script, budget and fees are paid now; the
  campaign is paid four weeks before release.
- **The in-tray** has memos from your departments. Some stop "Sim until": new scripts when nothing is
  in production, a campaign starting, an opening, final results, an overdrawn account.
- **Next week** moves one week; **Sim until something needs me** moves until a memo needs you.
- **Opening weekend** plays as a pay-per-view main event: the two films face off, the crowd meter fills
  to how the opening did against tracking, a winner is stamped, and the critics weigh in.
- **The books** open when the run ends (16 weeks at most): weekly grosses, money in and out with home
  video and TV as its own line, scores, and up to three plain reasons ("Opened small: nobody knew the lead.").
- **Records** shows the all-time history book, in today's dollars or as they were.

The **Film desk (old)** tab is the step 5 one-film wizard. It plays the same game (a film made there
shows up in the hub's theaters lane) and stays until the hub has fully replaced it.

**Saves:** the game autosaves in the browser (IndexedDB) when you start a studio and the moment a film
is released. Reload the page and press **Continue**. There is one save slot for now (more in step 8):
starting a new studio asks before it replaces the saved game. **Export save** (in the studio bar, or
next to Continue) downloads the game as a file; **Load a save file…** on the studio screen brings one
back. A film you were halfway through planning isn't kept; you come back to a fresh set of pitches.
Browser saves live in that browser only, and clearing site data deletes them, so export anything you
care about. The desktop build (step 5b) moves saves to files on disk. Format and size: [docs/saves.md](docs/saves.md).
**Database** and **Mods** are developer views of the loaded content.

## Test and check

```bash
npm test             # engine tests (Vitest, headless)
npm run typecheck    # engine (no DOM, no Node), tools/tests (Node), UI (DOM)
npm run validate-pack                          # check everything in ./packs
npm run validate-pack -- packs examples/mods   # check mods against the base pack
npm run check        # all of the above
npx tsx tools/dev/career-curves.ts base:actor.cole_brannigan   # print a career over time
npx tsx tools/dev/one-film.ts 7 agnes_thorley action           # one film, pitch to results, as a report
npx tsx tools/dev/save-size.ts                                 # size and load time of a real 40-year save
npx tsx tools/dev/week-run.ts 12                               # a 12-year weekly game, headless, as a report
node tools/dev/browser-check.cjs                               # with npm run dev running: plays the hub in a
                                                               # real browser, screenshots to reports/screens/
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
  play/      the weekly game: the week loop, slate, bookings, cash flows, in-tray (week.ts), the trade
             paper, tracking and rivalries (paper.ts), and the film desk the UI calls (desk.ts)
  save/      save files: format version, migrations, pack list and mismatch warnings, the SaveStore interface
  rng/       seeded random numbers (state lives in the save)
config/balance.json   every tunable number
config/balance-targets.json   what the balance report checks against (design targets, not inputs)
packs/base/           the base universe, in the same format as user content packs
platform/node/        file-system pack source for tools, tests and (later) the desktop app
tools/                validate-pack, balance report (tools/balance), dev scripts
tests/                engine tests
ui/                   React + Vite front end
  src/hub/            the weekly hub, opening-weekend event, results and records screens
  src/design/         the design system: theme (era skin to CSS), shared widgets, posters and portraits
  src/art/            the layered portrait and poster generators (placeholder art until an artist draws parts)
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

Portraits: put images in `images/actors/` and set `"portrait": "images/actors/jane_doe.png"`. Without
one, a layered placeholder face is generated from the person's id, age and the era; pin any part of it
with `"ext": { "look": { "style": "mullet", "beard": "stubble", "hair": "#4a2f1d" } }`.

Era skins (`eras.json`) set how the game looks in a span of years: fonts (bundled in the pack), colours,
the trade paper's name, panel names and the opening-weekend card. See
[docs/content-packs.md](docs/content-packs.md#era-skin-erasjson).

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
4. ~~Balance report script, bot players, economy tuning~~
5. ~~Minimal UI to play one movie end to end~~ (plus browser autosave, export and import)
5b. Electron shell: real mods folder (tested by loading mods from an actual folder on disk), saves on disk, packaged builds
6. ~~Weekly calendar, inbox, "sim until" button, actor availability~~, built to the design system:
   trade paper hub (1985 skin as data), pay-per-view opening weekends, infographic results and records
7. Full version one data (≈300 actors, 30 directors, 12 studios). Keep the star share realistic: the
   20 sample actors are star-heavy, and that alone makes play far easier than the tuned economy.
   Then re-check whether stars need to cost more (draw currently moves money more than script or director).
8. Ratings, marketing, press tours, difficulty settings. Easy and Normal get a safety net (bank loans or
   a board bailout tied to board patience); Hard doesn't, and thin margins are a Hard setting. The
   beginner bot should survive and make a modest profit on Easy.
9. Creation tools, tutorial, polish

Noted for later: writer relationships that improve your pitch desk (writers you've worked with bring
you better scripts). Today only studio prestige shifts the odds.
