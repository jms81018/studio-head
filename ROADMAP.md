# Roadmap (version one)

Vision and scope: [DESIGN.md](DESIGN.md). Why things are the way they are: [DECISIONS.md](DECISIONS.md).
After each step: run everything (`npm run check`, the browser walkthrough), report what works, what is
rough and what's next, then commit and push to `jms81018/studio-head`.

## Done

1. Stack, folder structure, content pack format.
2. Data model and sample data (20 actors, 3 studios, 3 directors); career curves and stat change log;
   mod conflict log and Mods screen.
3. Headless simulation of one film from pitch to results, with tests: quality model, off-centre hidden-stat
   ranges, casting rules, critics, box office, background releases, draw after hits and flops.
4. Balance report, bot players (random, beginner, competent, expert), economy tuning to the targets.
5. Minimal UI to play one film end to end; results explain themselves; better pitch desks; browser
   autosave, overwrite confirm, export and import; real 40-year save measurement.
   - Design pass: three hub directions, era comparison, portrait and poster plans (`design/mockups/`).
6. Weekly game: calendar, slate, bookings and actor availability, cash flows, in-tray, "sim until",
   weekend chart and headlines. Built to the design system: trade paper hub (1985 skin as data),
   pay-per-view opening weekends, infographic results and records. Old film desk kept as a tab.
   - Text and layout pass: many templates per memo and headline with names, numbers and quotes; no memo
     text twice in one in-tray; about 1,300 title words with no repeated word on a desk; denser hub
     (coming soon table, hottest names); greenlight screens restyled to the paper look.

5b. Electron desktop shell: mods from `Documents/Studio Head/Mods`, saves as gzipped files in
   `Documents/Studio Head/Saves`, Saves folder and Mods folder buttons, broken mods reported (never a
   crash), packaged Linux and Windows builds. Tested on real folders (`tests/desktop.test.ts`) and by
   driving the real app, dev and packaged (`npm run test:desktop`). No Steam.

## Current step: 7, full version one data

Next actions:
1. Data groundwork from the approved universes proposal ([docs/proposals/universes.md](docs/proposals/universes.md)):
   schemas and loading for `rights_holders`, `properties`, `arcs`, `universes`, plus extended `characters`
   and `films`; reference checks; Database browse views. **No new game rules**: the franchise factor reads
   the property's fanbase with the same numbers.
2. About 300 actors, 30 directors and 12 studios with careers and film histories before 1985, with
   character castings (who played whom) in the franchise films.
3. Lodestar Comics and the other example properties in the base pack.
4. A realistic star share; check a 2015 start has stars, name actors and unknowns.
5. Re-check star pricing once the real cast is in. Ask before any economy change.
6. Confirm the player can run several projects at once.
7. **Then propose an order** for production as a live process, the gossip column, record histories
   and yearly board goals, to come before ratings and marketing.

## Then

7. **Full version one data (current):** about 300 actors, 30 directors, 12 studios, with careers and film histories
   before 1985, and a realistic star share (the 20 sample actors are star-heavy). Plus the universes data
   groundwork (see current step).
   - Check a 2015 start has a normal mix of stars, name actors and unknowns.
   - **Then re-check star pricing:** draw currently moves money more than script or director.
   - Ask before any economy change.
7½. **Before ratings and marketing (order to be proposed after step 7):** production as a live process
   with weekly decisions, the gossip column with source reliability, record histories ("this week in
   history", record lineages), yearly board goals.
8. **Ratings, marketing, press tours, difficulty:**
   - Content tags on beats and ratings (G to NC-17) with real-world style rules, affecting audience,
     merchandise potential and critics.
   - Marketing: trailer timing, spend, release window; changing a film's campaign or date after greenlight.
   - Hype meter, press tours, leaks from high leak-risk actors, fan reaction to casting.
   - Difficulty presets (Easy, Normal, Hard, Custom) and sliders: studio cash, rival aggression, random
     events, deaths and scandals, board patience, hidden-stat visibility. Free Play mode.
   - Safety net on Easy and Normal only (bank loans or a board bailout tied to board patience); thin
     margins as a Hard setting. The beginner bot must survive and make a modest profit on Easy.
   - Multiple save slots.
9. **Creation tools, tutorial and polish:**
   - Create an actor, director, studio and franchise in game, saved in the content pack format, with
     portrait images.
   - Short interactive tutorial for the first film.
   - Retire the old film desk tab (the greenlight screens already use the hub look).
   - Magazine-style actor profiles; profit, prestige and legacy dashboard.

## Known rough edges to pick up along the way

- Rival films' full totals are known the week they open, so records can show a final gross early.
- Rival films don't change their actors' careers, and competition runs one way.
- Rival posters can show a face when the tale of the tape says "Unknowns".
- Chart re-entries show no last-week rank.
- The economy feels easy with the sample cast (see step 7).
- Random title combinations are occasionally odd ("Nora Goes to Boardwalk").
- Visual polish waits for a designer.
- Desktop: the macOS build must be made on a Mac (electron-builder can't make a .dmg on Linux), and the
  Windows build is made from Linux but not yet run on Windows. No builds are code-signed, so Windows
  SmartScreen and macOS Gatekeeper will warn.
- Desktop: changing a mod needs "Reload mods" or a restart; there's no live reload.
- Desktop: the app has no icon yet.

## After version one

**Version 1.1, immediately after version one:** properties and rights (options, licenses, deadlines,
abstract market interest), persistent characters (state, relationships, portrayals) and recasting,
fidelity (a specific list of changes built from each property's sacred elements, with the stance as a
shortcut), multi-film contracts, basic sequel and setup tracking.

**Version 2:** rival studio slates and rights bidding, phases and crossovers, plus the rest of the
continuity system (facts and breaks, homework and fatigue, reboots and continuities).

Version two and three candidates are listed in [DESIGN.md](DESIGN.md#deferred-to-later-versions):
rival studio slates, scouting, awards, chemistry, franchise fatigue, shared universes, era trends, deaths
and recasting, writer relationships; TV, streaming, merchandise and theme parks; Steamworks; the artist
commission; era skins for other decades.
