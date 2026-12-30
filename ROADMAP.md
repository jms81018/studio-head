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

## Step 7, full version one data (done)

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
- **The first chart** only shows films the history book has (it used to show unrecorded early-year
  releases). Fixed.

Population and newcomers (done, owner-approved):
- **Newcomer fame ramp on** (`aging.fameRise`): people debuting from 1985 show 30% of their peak draw
  at debut, reaching the normal curve over 6 years. Pack careers before 1985 keep their written fame.
- **Rival careers on at 30% strength** (`results.rivalCareers`): rival hits and flops move their actors'
  draw. Kept because stars stayed at 5–7% and names at 13–19% across three seeds and five decades.
- **Retirement:** actors without a `retireAge` get one drawn from their id (mean 60, 50–75, stars six
  years later; hand-written top 40 work to 75 unless their data says otherwise). Directors to 80.
- **Fixes found on the way:** the generator backdated newcomers' debuts by up to 7 years (they arrived
  famous with no films); newcomers now debut the year they arrive. Generated newcomers were added on top
  of the pack's own debuts (about 20 a year until 1990); they now top the year up to 10.
- **Early exits on (owner-approved):** actors debuting from 1985 whose peak draw is under 45 retire
  around 42. Pool: 233 in 1985, about 300 in 1995, 345 in 2005, 334–336 in 2015, 320–329 by 2024
  (three seeds); stars 6–8%, names 17–20%.

Real indies (done): the competent bots did overspend (first film a median 48–67% of starting cash,
because the 40% cap only applied to a rough pitch estimate). Making the bot obey the cap, or try a
leaner film, made it worse: a disciplined bot can't afford a film on $18–28M and sits idle, and
films trimmed below their needed budget flop. So the bot is unchanged and the three indies start
with $45M (owner's fallback): competent bots now go broke 1, 3 and 3 times in 24 careers (4–13%).

2015 economy, diagnosed (weekly game, simple bot at Ninth Circle, 8 runs x 10 years; per film,
1985 dollars by the production-cost index):

| Line | 1985 | 2015 | 2015 / 1985 |
|---|---:|---:|---:|
| Script | $1.1M | $0.6M | 0.51 |
| Production budget | $11.7M | $7.5M | 0.63 |
| Fees | $5.2M | $4.4M | 0.84 |
| Marketing | $6.1M | $3.8M | 0.61 |
| Theatrical (studio share) | $22.4M | $10.0M | 0.45 |
| Home video and TV | $17.5M | $5.6M | 0.32 |
| Profit per film | $15.7M | −$0.6M | — |
| Domestic gross | $26.2M | $9.1M | 0.35 |
| International gross | $23.2M | $13.7M | 0.59 |
| Lead draw | 58 | 40 | |

Per studio-year: spent $98M vs $34M, marketing $30M vs $10M, running costs $2.9M in both,
theatrical $104M vs $26M, home video and TV $75M vs $14M, profit $48M vs −$6M.
Revenue per dollar of film cost: theatrical 0.92 → 0.62, home video and TV 0.72 → 0.35.

Why: tickets (price x market size) grow 3.1x from 1985 to 2015 while production costs grow 5.2x, so
domestic grosses shrink in real terms; and home video and TV are paid on the domestic gross only, so
they shrink with it even though 2015 grosses are mostly international. Fees take a bigger share (27%
against 21%) and the bot hires less famous leads.

The fix (home video and TV also earn on part of the international gross, switch
`boxOffice.ancillaryInternationalWeight`, absent = off) was approved at
{ 1985: 0, 1995: 0.1, 2005: 0.2, 2015: 0.35, 2025: 0.45 }, then measured properly and **turned back
off pending the owner's call**, because the two ways of measuring disagree:

| Profitable years (margin) | 1985 | 1995 | 2005 | 2015 |
|---|---:|---:|---:|---:|
| Weekly game, simple bot, built world, 30 careers, approved curve | 71% | 58% | 55% | 59% |
| Balance report, competent bot, quick (12 careers), fix off | 75% (45%) | 64% (34%) | 57% (40%) | 60% (32%), 15% broke |
| Balance report, quick, approved curve | 77% (50%) | 71% (43%) | 74% (72%) | 83% (78%), 0% broke |
| Balance report, full (60 careers), curve at 10% by 2015 | 77% (49%) | 70% (46%) | 66% (48%) | 66% (42%), 3% broke |

The extra money is a share of the gross, so it helps films that earn a lot far more than films that
scrape by: competent bots gain hugely, the plainer simple bot only a little. The approved curve breaks
three era targets and the "late start is tighter" test, with 1995 as the dip. The smaller curve
{ 1985: 0, 1995: 0.03, 2005: 0.06, 2015: 0.1, 2025: 0.13 } meets every 2015 target in the full report
and falls smoothly, but leaves the simple bot below 59% in the weekly game (not re-measured).
2005 shows 17–20% of competent bots going broke with or without the fix.

**Owner's call:** the smaller curve is on, { 1985: 0, 1995: 0.03, 2005: 0.06, 2015: 0.1, 2025: 0.13 };
the 35% curve is dropped. Weekly game, simple bot, 30 careers on the smaller curve: profitable years 69% (1985), 55% (1995), 50% (2005), 49% (2015); median margin 23%, 7%, −2%, −6%; overdrawn at some point in 3–4 of 30 careers in each era. The simple bot plays plainer than the competent bot, so it's closer to a beginner.

Next actions:
1. **Main menu, saves and database editor** (approved, [docs/proposals/main-menu.md](docs/proposals/main-menu.md)):
   1. **Done:** main menu, New Game screen, Options (sim-until stops, autosave, text size, folders),
      Credits, the in-game menu (Esc), Quit on desktop. The old film desk is gone; its extras now on the
      hub's results screen (cost lines, legs, every review, behind the scenes) and an Our films list.
   2. **Done:** save slots: the last three autosaves per game plus named saves; the Load screen grouped
      by game with studio, year, week, cash and films, and Load, Export and Delete; Continue loads the
      newest; listings beside each save so the list never opens the saves.
   3. **Done:** the database editor (actors, directors, studios, source material) writing to an edit
      mod, with a "changed" marker and reset-to-base on each field; New, Duplicate, Revert; portraits;
      several edit mods; desktop writes only into Mods (never over a hand-made mod), the browser keeps
      edit mods in its storage with a zip download. Not yet in the form: a property's characters, arcs
      and popularity curve (JSON for now), and franchises, characters, rights holders, arcs.
2. **Production as a live process** (approved, [docs/proposals/live-production.md](docs/proposals/live-production.md)),
   in three steps: stages and schedules; problems and decisions; post-production and delays. Hard
   limit on films at once (3, 4, 6 by studio size). A contingency of about 10% inside each production
   budget, revenue neutral under default play: measure and show the owner before switching it on.
   1. **Done:** stages and schedules. Per-film prep, shoot and post lengths by genre and scope (average
      lead to the earliest release 26.5 weeks, as before), a "ready" stage for finished films waiting
      for their date, actors booked to wrap (at least 20 weeks, the owner's call) and directors to the
      end of post, the caps (3/4/6 films, 4/6/10 scripts held), buy and hold in development, and the
      production board with schedule strips. The profit shift is explained in DECISIONS.md (mostly
      noise; the rest is the release window). The balance report's bots now use these schedules too
      and choose their greenlight week like a player (competent 75/65/66/66 at 300 careers per start,
      against 78/66/67/67 on the old timing); the old timing option is removed.
      After step 2: rewrites, holds on people, scripts going stale.
   2. **Done (switched on):** problems during the shoot (clash, injury, walk-out, over-budget days,
      great dailies) with choices and a default after a week, the 10% contingency, a production log
      that leaks to the trades, hidden stats revealed, bot policies, and the measurements showing it
      revenue neutral under default play.
   3. **Done (switched on):** delays in the shoot and post, slack, a missed date (move the release, rush
      post or pay overtime), the test screening (pickups or reshoots) and booking conflicts. Neutral within
      the noise under default play (DECISIONS.md). Conflicts are untested in real play until actors can
      work on several films at once.

## Then

7. **Full version one data (done):** about 300 actors, 30 directors, 12 studios, with careers and film histories
   before 1985, and a realistic star share (the 20 sample actors are star-heavy). Plus the universes data
   groundwork (see step 7 above).
   - Check a 2015 start has a normal mix of stars, name actors and unknowns. (Done, see above.)
   - **Then re-check star pricing:** draw currently moves money more than script or director.
   - Ask before any economy change.
7½. **Before ratings and marketing, in the owner's order:**
   1. **Record histories (done):** record lineages on the records screen (opening, domestic,
      worldwide, critics, audiences; any genre), news when a record falls (opening and critics on
      opening weekend, domestic when a run passes the standing record), "this week in history" in
      the paper. All computed from the history book; nothing new in saves.
      Critic scores in the history book stop at 97 (pack films rescaled above 93, rival releases
      capped by `boxOffice.backgroundCriticMax`) so the critics' record can fall; "this week in
      history" only remembers notable films (record setters, a year's top 5, critics' 90+, your own)
      and leaves the box out otherwise (12 of 52 weeks in 1985).
   2. **Production as a live process (approved, after the main menu):** stages from development to
      release, a cap on films in progress by studio size, schedules with slack and delays, booking
      conflicts, problems during the shoot with choices and defaults, and a production log that the
      gossip column will read. See [docs/proposals/live-production.md](docs/proposals/live-production.md).
      Actors on several films at once: **shelved** after two measured rounds
      ([docs/proposals/workload.md](docs/proposals/workload.md)). Narrower version for later, after
      the features below: stars stay on one lead at a time, supporting parts and cameos can overlap
      freely, star scarcity unchanged.
      Script supply (**approved**, built after board goals): submissions follow the studio's focus (70%; a
      pack can set a hard focus) and pack-defined themes, commissioning by genre and director (writers
      wait for talent scouting), a setting to turn random submissions off, script quality distribution
      unchanged. Earlier proposal text: script supply (submissions follow the studio's genre focus and
      pack-defined themes, commissioning a script, scripts from properties later, a setting to turn
      random submissions off), in [docs/proposals/script-supply.md](docs/proposals/script-supply.md).
   3. **Gossip column:** rumors with sources you learn to trust; feeds on production trouble, hidden
      stats and leaks. Approved design in [docs/proposals/gossip.md](docs/proposals/gossip.md).
      - **Step 1, done:** six sources in the base pack (`gossip_sources.json`, moddable), two to four
        rumors a week in the front-page column ("The Whisper"), about your own sets, rival films'
        quality and rival casting; every rumor settles against what happens and builds the source's
        track record (shown as "called N of M"); reliability drifts yearly inside 20–90, and a pack can
        fix it; leaks from your sets now run in the column instead of the trade headlines.
        Information only: money, hype and box office are byte-identical with it on or off.
      - **Step 2, done:** behaviour rumors (difficult, a pro, unreliable: ego and professionalism),
        settled the next time something shows that side of the person; rumors that your own films
        are running behind; source cards ("The sources") with beats, leanings and yearly records.
        Confirmed-rumor narrowing is **on** (owner approved after a second 300-game measurement).
        Behaviour rumors are aimed at your own leads and director and your likely hires; set rumors
        name a kind of trouble (an injury rumor needs an injury); a source only speaks on a beat
        where it has both a true and a false story.
   4. **Yearly board goals:** built and **on** (owner approved after the calibration; Free Play in step 8 must run without goals).
      Approved design in [docs/proposals/board-goals.md](docs/proposals/board-goals.md): four
      goals proposed each January, you strike one (or the board drops its least important after two
      weeks), a midyear memo, the January verdict, confidence 0–100 shown in the studio bar.
      Goals are pack data (`board_goals.json`). Information only until step 8. Calibrated on the
      balance bots (numbers in DECISIONS.md). Not yet built from the design: rival trade stories
      about board patience.
   5. *(board goals, above)* a few targets a year, judged in January; sets up board patience, the
      step 8 safety net and difficulty.
   5. **Script supply:** built. Submissions follow the studio's focus (genre only; quality is drawn
      as before): 70% from the focus with the soft focus on, every one under a hard focus (a pack's
      `scriptFocus.hard`, or the player's "Only our kind of picture"). The soft focus is **on** (owner approved), capped so greenlights can't push any genre past 45% of
      submissions (or its own pack level); a hard focus always works. Commissioning a script by genre,
      scope and optionally a director (fee now at a C+ price, 8–14 weeks, +3 for big scope or a
      director, the director's fee locked, a development slot while written). Submissions On / Focus
      only / Off in New Game and Options, and a pack default per studio (`submissions`). Not built
      from the proposal: themes (pack title and logline lists per theme), writers (talent scouting),
      scripts from properties (version 1.1).

   **Build order (owner, now):** gossip column (design summary to the owner first), then yearly board
   goals, then script supply, then step 8 (including the safety net, the 2005 broke rate and the indie
   rerun with more careers).
8. **Ratings, marketing, press tours, difficulty:**
   - **8a built:** difficulty presets and sliders, Free Play, job security, the bank, the bailout,
     bankruptcy, firing and the game-over page (measurements in DECISIONS.md). Firing calibration closed after two rounds (era-scaled money goals, results and cash shields, gentler Normal board); bot numbers are a ceiling and the owner judges firing by playing Normal
     after 1985 (owner's call).
   - **8b built and on:** content levels at greenlight, ratings from `rating_rules.json` by era,
     effects on reach, genre fans, critics and studio brand against the genre's usual rating, merch
     potential recorded (measurements in DECISIONS.md). Later: brand drift over a career.
   - **8c built and on:** the campaign desk (click a film on the slate board): weekly hype meter, trailer
     timing, press tours, changing the spend or release date after greenlight, fans' reaction to casting,
     set leaks on the meter. A normal campaign is identical to before in 300 of 300 paired games
     (DECISIONS.md). Not built: bots that use trailers and tours; planted rumors.
   - **Step 8 is complete.** The bullets below are its original scope, kept for reference.
   - Difficulty presets (Easy, Normal, Hard, Custom) and sliders: studio cash, rival aggression, random
     events, deaths and scandals, board patience, hidden-stat visibility. Free Play mode.
   - Safety net on Easy and Normal only (bank loans or a board bailout tied to board patience); thin
     margins as a Hard setting. The beginner bot must survive and make a modest profit on Easy.
   - Rerun the indies ($45M start) with more careers once difficulty settings exist, reporting
     bankruptcies on the pack's own actors as the real number.
   - Approved shape (docs/proposals/step8.md): neutral at the typical choice, measured over 300+ paired
     games before anything is switched on; Easy never fires, Normal only after a "thin ice" warning
     year, Hard at zero confidence, Free Play never; a "job security" toggle in New Game; build 8a,
     then 8b, then 8c.
   - Later: after being fired, an offer to run a smaller studio.
   - 2005: 17 to 20% of competent bots go broke, with or without the 2015 fix. Look at it with
     difficulty; not fixed now (owner's call).
8½. **From the owner's playtest (order approved):** ranked in
   [docs/proposals/playtest-gaps.md](docs/proposals/playtest-gaps.md). Legibility is done (contrast only).
   1. Genre skills shown for every actor and director (display only): **done**. Director specialties are
      **on** (wide data, skill −4, wide newcomers; no doubled weight).
   2. TEW-style sidebar with ten pages ([navigation.md](docs/proposals/navigation.md)): the frame,
      **Projects** and **Talent** (with a page per person and a shortlist) are **built**. Studio, History and
      Database moved in. **Calendar**, **Finances**, **Board**, **Industry** (with a page per
      studio) and **News and gossip** are built, so all ten pages exist. Awards joins as
      the eleventh page with step 9.
   3. Actors on several films at once, narrow version ([workload.md](docs/proposals/workload.md), round 3):
      **on**, with bigger rival casts, since item 4.
   4. Characters per script and bigger casts ([casting.md](docs/proposals/casting.md)), with
      "Cast the rest": lock roles, auto-fill within a budget, swap the draft, confirm. **Built and on**, with four casting styles.
      **Before franchise mods** (owner): a slate with many 8 to 14 role films needs a larger pool of mid-level
      actors than the base pack's 230 or so working actors (in the stress test, first choices for supporting roles
      were free only 20% of the time). Measure it when the mod work starts.
   5. Owner playtest, under way. Done from it: Back, Next and the cast so far pinned in every greenlight step;
      opening weekend in four stages (Friday estimate and exit polls, reviews, the weekend against the rival, the
      fallout); "Acting skills" and "Genre fit" labelled apart; tidier studio pages.
   6. **Agents' inbox. Built and on**, from [talent-life.md](docs/proposals/talent-life.md). **Stop here for the owner's playtest.**
      **New priority (owner), ahead of everything below:** let a content pack replace the whole base universe, with its own
      start year and history, plus an importer that builds such a pack from open data onto the player's own computer. Plan first,
      build after the owner's OK. No imported data, names or images go in this repo, which is public. **Plan approved.** Stages:
      1. Engine: replacement universes. **Done.**
      2. Importer: one command, cached downloads, an "always include" file.
      3. Stats by written formula, with the top names shown to the owner. **Stop there for corrections.**
      4. Pictures: art pack, free-photo fetch, folder importer, missing list, review screen: **built**.
      5. Checks: no base names, balance comparison, a played first year, screenshots.
      6. Second batch, people who debut later: **built**. Their potential is rolled per save: **on**.
      - Fame change (`docs/proposals/fame.md`): **on** in every universe, with rarer breakouts.
      - The replacement universe was far too easy (margin 66% against about 28%): **fixed** with the opening-led box office and lower star fees, in that universe only.
      - **Known issue to revisit:** its most expensive dramas ($50M and up) open at about twice the real figure.
      **The visual redesign** (UI only, `redesign` branch): **built on every screen and merged.**
      **People's records** (`people_records.json`): **built**. Open question: starting totals for universes whose book starts late
      (`docs/proposals/people-records.md`); until then the screens say which year they count from.
      **Planned slates** (a universe's own upcoming films, logos and posters): approved, plan in `docs/proposals/real-slate.md`. **All 4 steps built; the slate stays switched off** until its 300-game test is shown to the owner. Logos and posters show now, and logos change by date. The limit on films at once grows with studio size.
      **Break-even and a real payoff**: **built**. A break-even figure and expected range on the greenlight sheet, campaign screen and opening night; the fallout shows projected profit or loss, the chairman's reaction, stars' new asking prices and the film's place among its director's.
      **Booking the story** (six segments, beats with people, payoffs, facts that carry over): `docs/proposals/story.md`, **approved**. **S1 built**: the Story step, 128 moments, quick fill. **S2 and S3 on at half strength** (`story.score`, owner): what each choice is worth, the forecast, the report after release, critics' tastes, scene spoilers and the Playbook. **S4 built** (deaths, returns, relationships, promises), with the fans' reaction to promises switched off. S5 with television.
      **Main menu**: **built** (marquee logo A, Continue card, star photo). **Player character**: **built**; plan in
      `docs/proposals/player-character.md` (approved, including producers and executives; background bonuses and casting yourself
      stay proposals; rivals can't hire you).
      **Character pool** (any character in any part, crossovers, profiles, rights): `docs/proposals/character-pool.md`, **approved; choosing, creating, profiles, the lock, the editor tab and rights R1 and R2 are built**: the half
      without money effects after the player character, then contracts, then buying rights with popularity and crossover effects.
      Rights and public domain in full: `docs/proposals/rights.md`, **approved** (stages R1 to R8; money stages measured and shown first). R3, buying, is **on** in the base game, with what a known character sells. R4, rivals and bidding, R5, loans and shared deals, and R6, public domain audiences, are **built**, off until measured. R7, television rights and co-production, is **built**, off.
      **Seven producing companies** join the 2008 mod in the slate step (`docs/proposals/real-slate.md`).
      **What If** (any casting, crew, project, ownership or universe decision can go differently; rivals drift from history; a
      timeline against real life; scenario files): `docs/proposals/what-if.md`, **approved**. Its steps ride along with
      the slates (W1 to W3, **built**; rivals' drift is off until its 300-game test is approved), character pool (W4, **built**, its two effects off until approved), contracts (W5, **built and on**, measured), television (W6, **built**, off until measured) who owns a work (W8, first half **built**) and universes (W7, **built**; its effect is off until measured) and buying rights (W8).
      **Real co-financing** (pay half, keep half): **on** in the base game (docs/proposals/cofinance.md).
      **Television and crossovers between shows and films**, moved up from version three (owner): `docs/proposals/television.md`,
      **approved**, in its section 8 order: after contracts, before release patterns. You sell to networks first.
      **T1 to T4 built** (T3: rivals' shows, ratings chart, May; T4: `shows.json` and the importer's television step; both information only), **on** (the links between shows and films, T2, are measured and off, waiting for a yes).
      Owning a network or a streaming service is for later, on this list.
      **Lengths of films and seasons** (running time, episodes per season, back nine, final seasons, multi season pickups):
      `docs/proposals/lengths.md`, **approved**. L2 (episodes) and L3 (renewals) **on**, for rivals' shows too. L1 (film length) **on** (owner).
      **Colours:** "premiere night" (near-black, gold, theater red), **on**.
      **Fan casting:** fans push names before you cast a known character, sequel or adaptation: `docs/proposals/fan-casting.md`, FC1 **on**
      (information only, films only, no effect on fees). Any money effect stays off until its test is shown (owner).
      **Opening luck** for action, sci-fi and fantasy: `docs/proposals/opening-luck.md`: **on**.
   7. **Contracts: built and on, for the player and rivals** (owner: ahead of release and production). A short design first, then measurements over 300
      or more paired games, shown to the owner before anything is switched on.
   8. Later from the same proposal, not scheduled: morale and demands; relationships and chemistry (at most about
      four quality points either way, and discoverable through results, screen tests and gossip); awards with step 9.
   9. **Now:** release patterns ([release.md](docs/proposals/release.md)): festivals **on** in the base game; patterns, overseas timing and holding screens **built, off.** Deeper production ([production.md](docs/proposals/production.md)) **on** in the base game. **Scarce stars** ([scarce-stars.md](docs/proposals/scarce-stars.md)): **on** for new Hard games in the 2008 mod. Shared characters between shows and films: measured, **off**, waiting for a yes ([questions.md](docs/questions.md), item 8).
      Five more ideas, ranked, **proposals only**: [next-ideas.md](docs/proposals/next-ideas.md) (rival studio heads, career recap and hall of fame, director's cuts, buying studios, composers).
   9c. **Any start year from 1999 to 2026** in the private mod (owner request): proposal in [any-start-year.md](docs/proposals/any-start-year.md), waiting for approval.
   9b. **Known characters in the 2008 mod** (owner, top priority): **built and on**. Commission about a character, buy the rights there, rush orders, own planned films. Open: ease the planned films' cost? (docs/questions.md, 24). Other start years: [proposal only](docs/proposals/any-start-year.md).
   10. Bigger Database editor and deeper Options, with step 9. **Editor and most options built** (docs/proposals/depth.md); **Awards A1 and A2 built and on** (docs/proposals/awards.md): the page, the night, the race and its gossip; the board's awards goal is off until measured. Next there: A3 (campaigns), A4 (real past winners, editor).
9. **Creation tools, tutorial and polish:**
   - Create an actor, director, studio and franchise in game, saved in the content pack format, with
     portrait images.
   - Short interactive tutorial for the first film: **built** (a guide line under the top bar, `ui/src/game/guide.ts`).
   - Retire the old film desk tab (the greenlight screens already use the hub look).
   - Magazine-style actor profiles; profit, prestige and legacy dashboard.

## Known rough edges to pick up along the way

- The board judges yearly profit before bank interest; the Finances page counts interest. Shown as a note on the
  Board page; changing it would be a rule change (ask the owner).
- **Board goals, for later: rival goals are too easy.** The simple bot meets about 95% of them from 1985 (85% from 2005).
  Make them harder: propose a target rate, then measure over 300 paired games before changing anything (owner).
- From the three-year playtest: money comes in two lumps after a film opens, so a fast spender can run dry while hundreds of millions are owed (the top bar and the greenlight
  screens now say when the next money lands); drawn posters of the same genre look alike side by side; most rival films have no named director; the office is sparse in the first weeks.
- Rival films' full totals are known the week they open, so records can show a final gross early. (Industry shows
  only what a film has taken so far.)
- Rival films don't change their actors' careers, and competition runs one way.
- The economy feels easy with the sample cast (see step 7).
- Random title combinations are occasionally odd in meaning; their grammar is checked (`tests/wording.test.ts`).
- Visual polish waits for a designer.
- Desktop: the macOS build must be made on a Mac (electron-builder can't make a .dmg on Linux), and the
  Windows build is made from Linux but not yet run on Windows. No builds are code-signed, so Windows
  SmartScreen and macOS Gatekeeper will warn.
- Desktop: changing a mod needs "Reload mods" or a restart; there's no live reload.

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

**Mod work (later, owner's notes, not designed yet):**
- **One shared ID per real person.** In packs about real eras, each real person is defined once, in a
  core era pack, under one ID. Franchise packs reference or patch that record (the patch format mods
  already use) and never redefine the person, so two packs can't each ship their own copy.
- **Portrait art in separate art packs**, matched to people by ID, so art can be swapped without
  touching data packs. Tooling: an importer (a folder of images to an art pack), a missing-portraits
  report ranked by fame, and a fast review screen for checking matches.
