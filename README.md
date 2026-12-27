# STUDIO HEAD

A deep, moddable movie studio management sim in the spirit of Total Extreme Wrestling.
You run a film studio week by week: you pick scripts, cast stars with hidden flaws and plan
releases, and you live with the results.

> Status: **version one, step 7 of 9** (full data in; 7c, database views and the economy re-check, next). You run a studio week by week from an office with the trade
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

### Desktop app

```bash
npm run desktop       # builds, then opens the game in its own window (Electron)
npm run desktop:dev   # the same with hot reload, for development
npm run desktop:pack  # a packaged app for this computer in release/ (unzipped, quick)
npm run desktop:dist  # installers for this computer in release/ (Windows: installer and portable .exe;
                      # Linux: AppImage and .tar.gz; macOS: .dmg, which has to be built on a Mac)
```

The desktop app keeps your files in **Documents/Studio Head**:
- **Saves/** holds every save as `<slot>.shsave` (compressed), each with a small `<slot>.shmeta`
  listing beside it. An exported save (`.json`) copied in here is read too.
- **Mods/** holds one folder per mod (see [Adding data](#adding-data)). After adding or changing a mod,
  press **Reload mods** on the Mods screen or restart.

**Saves folder** and **Mods folder** buttons on the Load screen and in Options open them.
A broken mod never stops the game: a banner names it, the Mods screen lists each error with the file,
and everything else loads. Steam isn't wired in yet (after version one).

**Your first film:** a line under the top bar says what to do next, from picking a script to the final results. It reads the
game as it stands, so you can wander off and come back. "Stop the guide" ends it; New Game and Options turn it back on.

**The main menu** comes first: **Continue** (the most recent save), **New Game** (start year, studio,
then the world is built), **Load Game**, **Database editor**, **Mods**, **Options** (which memos stop
"Sim until", how often to autosave, text size), **Credits** and, on desktop, **Quit**. In a game, **Menu**
(top bar, or Esc) offers Save, Save as…, Export save, Load Game, Options, Main menu and Quit; leaving always saves.

**Getting around:** the bar along the bottom holds the game's ten pages, then **Next week** and **Sim until something
needs me**; number keys 1 to 9 and 0 open the pages, Alt+Left and Alt+Right go back and forward. The top line shows
your cash, what's owed and the board's mood; under it are the headlines and the smaller commands (greenlight, commission a script,
agents, shortlist, mods, menu). **Commission a script** takes an original idea, or a character from a franchise: if somebody else has the film rights you can try to get them on the same page. Click any name to open that person's page, with the talent list beside it to search, filter and click through. Star people on the
Talent page to keep a shortlist (saved with the game). The Calendar draws your
films across the year against every rival opening. Finances shows cash over time, the books by year or week, money
owed film by film, and profit by genre, lead and director. Board shows this year's goals, confidence over time and
what could cost you the job. Industry ranks the studios by the year's box office; click one for its films, dates
and your record against it. News and gossip keeps the trade headlines, every rumor and how each source has done.
Agents write to your in-tray with clients, parts they want, packages and directors' own scripts; Talent has an
Agents page, and Options sets how often they write.

**Casting:** every part is a named character with a playing age and type. Pick the parts you care about, then
**Cast the rest**: the casting director fills the others in the style you pick (Balanced, Stars, Rising talent or
Character actors), up to the budget you set. **Suggest again** brings different people. Their picks are a draft:
swap anyone, keep some or all, then go on. Casts grow with the
film: 3 parts on a small one, up to 13 or so on an event film. People below star level can hold two jobs at once, but
nobody leads two films at a time.

**The campaign desk:** after greenlight, click a film under Our films to see its hype, time the
trailer, send people on a press tour, and change the spend or the release date. A standard trailer with no
tour is the neutral choice; the rest are gambles.

**The database editor** (main menu) edits actors, directors, studios and source material without a
game running. Search and sort on the left, a profile form on the right; New, Duplicate and Revert.
- **The game's own packs are never changed.** Edits are saved as a mod: a folder in
  `Documents/Studio Head/Mods` on desktop, or kept in the browser (with **Download as zip**, to unzip
  into a desktop build's Mods folder). The first save asks for the mod's name; you can keep several.
- A change to an existing record stores **only the fields you changed** (a patch), so updates to the
  base pack still reach everything you didn't touch. New records belong to the mod.
- Every field you changed is marked **changed**, with **reset to base (old value)** beside it.
- Records can't be deleted: set **retires at** to retire someone. Hidden stats stay folded until you
  ask to see them. A record with an invalid value can't be saved; the problem shows under the field.
- New games use the mod straight away. A running game keeps the packs it was started with.

**Playing:** the **Studio** tab. You start in the office, in March of the year you chose (a replacement mod can open in another week):
- **The middle** leads with your next opening: both stars, tracking, draw, and what is moving it (rival costs are never
  shown). In the week one of your films opens, a big banner takes over the page until you watch it or close it.
- **The right** has the weekend top 10, then tabs for headlines, gossip, films opening soon and the hottest names.
- **The left** is the in-tray: messages waiting for an answer are marked **!**, and the one you pick opens below the list.
- **Our films** lists everything in production, in theaters and finished, with a schedule strip (prep, shoot, post,
  weeks to spare) and today marked, then the scripts on the desk. **Greenlight a film** opens those scripts; pick one, hire a director and cast (busy
  people are marked with whose film they're on and when they're free), set the budget, beats, release
  date and marketing, and greenlight it. The budget and fees are paid at greenlight; the campaign four
  weeks before release.
- **Development:** **Buy and hold** pays for a script now and keeps it on the board, to greenlight later
  when the people you want are free (it isn't charged again). Every film has its own schedule: six
  weeks of prep, then a shoot and post that run longer for action, fantasy, sci-fi and animation and for
  bigger scripts. The earliest release is the week post ends. Actors are booked to the end of the
  shoot, and for at least 20 weeks; the director stays to the end of post.
- **Problems during the shoot** (`production.incidents` in `config/balance.json`): clashes on set, injuries, stars walking
  off, over-budget days and great dailies arrive as memos with choices. If you don't decide within a
  week, the line producer takes the default. Overruns and paid fixes draw on a contingency held inside
  the production budget; what's left comes back at the wrap. Each problem shows you something about
  the people in it, and some reach the trades. In a development build, `?set=key=value` in the URL
  changes a balance value for that session (for example `?set=production.incidents.enabled=false`).
- **Limits:** a studio can have 3 (indie), 4 (mini-major) or 6 (major) films between greenlight and
  release, and hold 4, 6 or 10 scripts in development. A film frees its slot the week it opens.
- **The in-tray** has memos from your departments. Some stop "Sim until": new scripts when nothing is
  in production, a campaign starting, an opening, final results, an overdrawn account.
- **Next week** moves one week; **Sim until something needs me** moves until a memo needs you.
- **Opening weekend** plays as a pay-per-view main event: the two films face off, the crowd meter fills
  to how the opening did against tracking, a winner is stamped, and the critics weigh in.
- **The books** open when the run ends (16 weeks at most): weekly grosses, legs, money in and out line
  by line with home video and TV as its own line, scores, every critic's review, up to three plain
  reasons ("Opened small: nobody knew the lead.") and what happened behind the scenes (a troubled shoot,
  inspired or miscast performances, how each story beat landed, draw changes, hidden stats learned).
- **Records** shows the all-time history book, in today's dollars or as they were, record lineages, and
  **Our films**: every film the studio has released.

**Saves:** the game autosaves (in the browser's IndexedDB, or as a file in the desktop app) every week by
default (Options can make it every 4 weeks or key moments only), and always at a new game, a greenlight,
an opening, final results, a new year and when you leave. Each game keeps its **last three autosaves**
(the newest replaces the oldest), so a bad week can be undone; **Save as…** in the in-game menu makes a
named save (the same name replaces it). **Continue** loads the newest save of any game. **Load Game**
lists every save grouped by game, with studio, year, week, cash and films released, and **Load**,
**Export** and **Delete** on each (delete asks first). **Load a save file…** adds an exported file as its
own save and loads it. A film you were halfway through planning isn't kept; you come back to a fresh set of pitches.
Browser saves live in that browser only, and clearing site data deletes them, so export anything you
care about. The desktop app keeps saves as files instead (see above). Format and size: [docs/saves.md](docs/saves.md).
**Database** browses everything loaded: actors and directors (stats as of any year, profiles, hidden-stat
ranges a new studio head would see, filmographies), studios, source material (properties with their top
sacred elements, rights holders, storylines, who played each character), universes and characters.
**Mods** shows the load order and conflicts.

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
npx tsx tools/dev/text-variety.ts 6                            # repeats in memos, headlines and titles over 6 years
npx tsx tools/dev/start-year.ts 2015                           # a later start: star mix and the weekly-game economy vs 1985
npm run test:desktop                                           # drives the real desktop app: mods, broken mod, saves
node tools/dev/browser-check.cjs                               # with npm run dev running: plays the hub in a
                                                               # real browser, screenshots to reports/screens/
node tools/dev/awards-check.cjs                                # the Awards page, a night and its winners
node tools/dev/festivals-check.cjs                             # enter a festival and see how it goes
node tools/dev/run-check.cjs                                   # overseas later, and paying to hold screens
node tools/dev/cofinance-check.cjs                             # share a film with another studio, buy into a rival's
node tools/dev/scenario-check.cjs                              # make a What If scenario in the editor and start a game from it
node tools/dev/depth-check.cjs                                 # script notes and rewrites, choices before the shoot, the report from the set, the edit
node tools/dev/pattern-check.cjs                               # release patterns: a few cities first, then the decision
node tools/dev/campaign-check.cjs                              # with npm run dev running: trailer, press tour, spend and date changes
node tools/dev/casting-check.cjs                               # with npm run dev running: parts, Cast the rest, on a full event-size cast
npm run import:pictures                                       # free photos for it, with credits (docs/importer.md)
npm run import:world                                          # build a private real-world universe (docs/importer.md)
node tools/dev/universe-check.cjs                              # with npm run dev running: play in a replacement universe
node tools/dev/agents-check.cjs                                # with npm run dev running: agents' letters, answers and the Agents page
node tools/dev/posters-check.cjs                               # the same: no list shows a blank poster
node tools/dev/industry-check.cjs                              # with npm run dev running: Industry, studio pages, News and gossip
node tools/dev/pages-check.cjs                                 # with npm run dev running: the pages, Projects, Talent, Back/Forward
node tools/dev/skills-check.cjs                                # with npm run dev running: genre columns, marks and sorting when casting
node tools/dev/contrast-check.cjs                              # with npm run dev running: finds text that is too faint to read on any screen
node tools/dev/screens.cjs                                     # with npm run dev running: pictures of every screen at 1440x900 and 1280x720, and checks they fit
node tools/dev/database-check.cjs                              # with npm run dev running: every Database view
node tools/dev/start-year-check.cjs                            # with npm run dev running: start in 2005, reload, continue
node tools/dev/records-check.cjs                               # with npm run dev running: this week in history, every record lineage
npx tsx tools/data/roster.ts actors 1985 1 40                  # the base pack's people ranked by draw in a year
npx tsx tools/data/rebuild-history.ts                          # regenerate the 1970-84 background films
npx tsx tools/data/film-producers.ts                          # then name producers on that history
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
platform/node/        file-system pack source and file save store (tools, tests, desktop app)
platform/desktop/     desktop folders, the mods-folder pack source and the API the window gets (plain Node)
platform/electron/    Electron main process and preload: glue only
tools/                validate-pack, balance report (tools/balance), dev scripts
tests/                engine tests
ui/                   React + Vite front end
  src/hub/            the weekly hub, opening-weekend event, results and records screens
  src/design/         the design system: app.css (the one look), the opening and record banner, shared widgets, posters and portraits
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

Era skins (`eras.json`) set the words of a span of years (the trade paper's name, the in-tray, the crowd meter)
and bring the fonts posters are set in. The screens themselves have one look in every era. See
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

## Design, decisions and roadmap

- [DESIGN.md](DESIGN.md): the vision, version one scope and what is deferred to later versions.
- [DECISIONS.md](DECISIONS.md): every design and economy decision so far, with the reason.
- [ROADMAP.md](ROADMAP.md): the remaining steps, the current step and its next actions.
