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

## Current step: 5b, the Electron shell

Next actions:
1. Add an Electron main process and preload that serve the same UI, with no game rules in the shell.
2. A file-system pack source for a real mods folder (the Node source in `platform/node/` is the start),
   behind the same `PackSource` interface the browser uses.
3. **A test that loads mods from an actual folder on disk** (including the deliberately conflicting
   example mods) and checks the conflicts appear in the Mods screen.
4. Saves as files on disk (compressed), behind the `SaveStore` interface; keep export and import.
5. Packaged builds for Windows, macOS and Linux; document how to run and build in the README.
6. Do not wire Steamworks yet (after version one).

## Then

7. **Full version one data:** about 300 actors, 30 directors, 12 studios, with careers and film histories
   before 1985, and a realistic star share (the 20 sample actors are star-heavy).
   - Check a 2015 start has a normal mix of stars, name actors and unknowns.
   - **Then re-check star pricing:** draw currently moves money more than script or director.
   - Ask before any economy change.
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

## After version one

Version two and three candidates are listed in [DESIGN.md](DESIGN.md#deferred-to-later-versions):
rival studio slates, scouting, awards, chemistry, franchise fatigue, shared universes, era trends, deaths
and recasting, writer relationships; TV, streaming, merchandise and theme parks; Steamworks; the artist
commission; era skins for other decades.
