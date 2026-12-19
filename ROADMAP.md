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

Done:
- **7a:** schemas and reference checks for `rights_holders`, `properties`, `arcs`, `universes`, extended
  `characters` and `films` (approved).
- **7b:** 300 actors, 30 directors, 12 studios, 2,100 films from 1970 to 1984 with ranked casting, and
  character castings in the franchise films (Ironclad, The Gravedigger's Daughter with its 1983 recast,
  Hollowmoor, the 1981 Third Rail flop). Lodestar Comics with five series, plus six other properties,
  five rights holders, seven arcs and two universes. Profiles for the top 40 actors, every director and
  every studio. Unique surnames, no real-name clashes. The player can run several projects at once
  (tested).

- **7c so far:** Database browse views for every collection (properties show their top three sacred
  elements). Economy re-check measured (below) and the approved data fix applied.

Economy re-check with the real cast (quick report, `--pack-talent`, competent bot at Ninth Circle from
1985): 25 of 36 targets met, against 28 with the generated pool the economy was tuned on. Films losing
money 24% (target 31–39%), big hits 18% (6–12%), profitable years 93% (70–80%), 1985 margin 106%. The
pack has more stars than the generated pool (9% of working actors against 6%), and they are a little
cheaper (median lead fee $3.15M against $3.83M); some hand-made stars sit at the fee floor. Measured
options, not applied: fee floor `salary.clampMin` 0.6 → 0.85 gives 29% losses and a 78% margin;
`salary.maxFee` $7M → $9M gives 28% losses and a 91% margin. The 2015 figures are not meaningful until
start-year selection sims the years in between.

Approved fix, applied: the pack's stars cut from 23 to 15 (eight demoted to name actors, 1985 draw
62–67) and the 20 hand-made originals repriced to about market. Measured: 28% losses, 92% margin, still
easy, so the approved fallback `salary.maxFee` $7M → $9M was applied. Result with the pack cast: 27 of
36 targets; losses 31%, modest 23%, solid 27%, big 13%, smash 6%, profitable years 87%, 1985 margin 74%.
Warning: with the generated pool, $9M leaves indie competent bots going broke 42% of the time. The
random-films test still fails its 60% flop ceiling (63%) and stays skipped, as the owner asked.

Start years (done): pick any year from 1985 to 2025 on the studio screen. For a later start the
world builder plays the weekly game from 1985 to the year before, for all twelve studios, then the
player starts in March of the chosen year. 2015 takes about 3 to 4 seconds, with a progress bar.
- **2015 star mix (normal):** 6% stars, 13% names, 80% others among working actors (1985: 4%, 19%,
  76%). Most 2015 stars are in-game newcomers, so the hand-made cast's retirement doesn't hollow it out.
- **2015 economy (hard):** the simple bot in the weekly game, 10 years from each start: 1985 loses money
  on 37% of films with 75% profitable years and a 16% median margin; 2015 loses on 56%, 45% profitable
  years, a −8% median margin. Without a built past it was worse (−17%). Nobody went broke. This is
  harsher than the agreed era slope (about 60% → 40% in the balance report); not tuned, needs the owner.
- **Newcomer draw:** generated newcomers start at a median draw of 33 (90th percentile 57, a few
  around 65 to 80) because the career curve starts at 60 to 80% of peak. Two trial switches measured,
  both off in `balance.json` until the owner decides: `aging.fameRise` (fame starts at 30% of peak and
  ramps over 6 years) and `results.rivalCareers` (rival hits and flops move their actors' draw).

Next actions (7c):
1. The owner's call on newcomer draw (trial switches) and the 2015 economy gap.
2. The owner's call on the proposed order of the four features below.

Proposed order, awaiting approval (all before ratings and marketing):
1. **Record histories:** records, when each fell, "this week in history" in the paper. The data
   exists; cheapest; built worlds give later starts a rich past to draw on.
2. **Yearly board goals:** a few targets a year, judged in January. Sets up board patience, the step 8
   safety net and difficulty.
3. **Production as a live process:** weekly decisions per film in production (overruns, reshoots, on-set
   trouble), across several films at once.
4. **Gossip column:** rumors with sources you learn to trust; feeds on production trouble, hidden stats
   and leaks, so it comes after production.

## Then

7. **Full version one data (current, 7c left):** about 300 actors, 30 directors, 12 studios, with careers and film histories
   before 1985, and a realistic star share (the 20 sample actors are star-heavy). Plus the universes data
   groundwork (see current step).
   - Check a 2015 start has a normal mix of stars, name actors and unknowns. (Done, see above.)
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
