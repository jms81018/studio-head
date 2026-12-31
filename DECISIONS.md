# Decisions

Every design, economy and process decision made so far, with the reason. Newest decisions extend older
ones; where a later decision changed an earlier one, the entry says so. The game's vision and scope are in
[DESIGN.md](DESIGN.md); the order of work is in [ROADMAP.md](ROADMAP.md).

## Process

| Decision | Reason |
|---|---|
| Build version one only, in small steps; run the code after each step; keep the project always runnable. | Catch problems early; there is always something playable. |
| Ask before any big design decision, one or two questions at a time. | The owner decides the game's feel. |
| **Ask before changing the economy.** | The economy decides how the whole game feels. (Raised after home video revenue was added without asking; it was kept.) |
| After each step, report what works, what is rough and what to do next. | Keeps the owner in control of direction. |
| Commit after every finished step and push to the private GitHub repo `jms81018/studio-head`. | The cloud container is temporary; nothing should live only there. |
| Write tests for the engine; keep the README current. | The engine is balanced headless, so it must be trustworthy. |
| **Stop tuning with bots; play it.** Numbers were declared close enough after step 4. | Bots can't tell you if it's fun. The owner's and the developer's own sense of "too easy" or "that flop was unfair" is the tuning input now. Real players play a bit smarter than bots, so don't over-tune to them. |
| Be exact about claims. | The first 40-year save test measured projected data, not a real save. It was rerun on the real save system and the docs now say so. |
| Write decisions into the repo (this file, DESIGN.md, ROADMAP.md). | No session should depend on chat memory. |

## Stack and architecture

| Decision | Reason |
|---|---|
| TypeScript (strict), React and Vite for the UI, Zustand for UI state, Zod schemas, Vitest. | One language for engine, UI and tools; fast iteration. |
| Pure TypeScript engine with no UI, DOM or Node imports (enforced by `engine/tsconfig.json`), seeded RNG, no `Date.now` or `Math.random`. | Headless testing and balancing; deterministic, reproducible saves. |
| Content packs: a folder of JSON plus `images/`. The base game is a pack. Ids are `pack:type.slug`. | Moddability from day one; base and mods load the same way. |
| Word lists (titles, loglines, quotes, names, headlines) merge across packs; records replace. | A pack can simply add words. |
| **Mod conflicts are logged and shown** in a Mods screen. | If two packs replace the same record, the later one wins; players need to see why something changed. |
| All tunable numbers in `config/balance.json`; balance targets separately in `config/balance-targets.json`. | One place to tune; targets are checks, not inputs. |
| **Careers are a curve type plus a change log.** Each person has peak stats, a curve type (early bloomer, steady, late bloomer, optional peak age) and the save keeps a list of permanent stat changes. | Peak plus birth year alone can't express injuries, scandals or late comebacks. |
| Craft and charisma can't start fading before a minimum age. | The first curves made actors collapse too early (one lead's range halved by 47). |
| **Money in each year's dollars**, with ticket-price and production-cost indices in `balance.json`. Legacy and records can compare in adjusted dollars. | Feels right across eras (a 1985 blockbuster costs $30M, a 2015 one far more). |
| **Hidden stats are shown as ranges that sit off centre by a random amount**, and narrow with results (faster after a troubled shoot). | A range centred on the true value leaks it; discovery is core to the TEW feel. |
| Background releases from rival studios (generated films with genre, budget band, date, and since step 6 real casts). | Openings feel hollow without competition; full rival studio AI is version two. |
| A later start year sims the years in between during world creation. | Every start year gets a believable history. |

## Saves

| Decision | Reason |
|---|---|
| **Targets: under 2 MB compressed and under 1 second to load after 40 years.** "Load" means everything up to the records screen being ready. | 30+ year saves must stay fast. Measured on a real 40-year weekly game: 0.40 MB compressed, about 42 ms to load (93 ms cold). |
| Saves store pack ids and versions, the seed and only changed data; never pack content. | Small saves; content updates reach old saves. |
| **The history book is never compacted:** films, awards, box office records, filmographies. Weekly detail (inbox, ticker, hype) is rolled into yearly summaries after two years. A test checks the all-time records after 40 years. | Players' history is the game's memory; weekly noise isn't. |
| Saves carry a format version and migrations (now format 3), and are schema-checked on load. | Old saves keep loading; a damaged save is refused clearly. |
| Browser autosave in IndexedDB until the desktop build; one slot for now. | Saves were needed as soon as the game was playable. |
| **Confirm before overwriting the slot; Export save and Load a save file.** | One slot that silently starts over is dangerous. Multiple slots come in step 8. |

## Quality model and casting

| Decision | Reason |
|---|---|
| Quality is built from script, director, cast and budget, with every weight in `balance.json`; explained in [docs/quality-model.md](docs/quality-model.md). | The owner approved the model and the spread (about 37 to 95 across set-ups). |
| A bad director wastes a great script faster than a great director rescues a bad one. | Approved as the right feel. |
| **Stars sell tickets, not quality.** A star barely lifts a bad script's quality but buys a big opening; bad word of mouth then collapses the run. | Matches TEW's popularity versus match quality split and makes casting a real choice. |
| **Star salaries scale with draw.** | If big names are cheap, everyone casts one. |
| **Draw falls after flops and rises less after hits.** Leads take the full change, supporting players part of it, cameos none. Changes are permanent and change future fees. | Fame follows results. |
| **Miscasting is asymmetric:** about 0.35 quality per point of bad fit below typical versus 0.2 per point above. A 54-year-old dramatic actress as an action lead lands 10 to 15 points down. | A poor fit should hurt more than a good fit helps. |
| **Casting against type has more variance, not only a lower average,** driven by the actor's range. Usually a flop, occasionally an inspired turn fans love. The stacked worst case with the director's handling was checked and capped. | It should be a gamble, not a sure loss. |

## Economy and balance

| Decision | Reason |
|---|---|
| **Home video and TV revenue as an era-based line** (small in the 70s, huge in the VHS and DVD years, shrinking after), shown separately on the results screen. | Realistic, creates era change on its own, sets up streaming later, and explains why a theatrical bomb can still profit. Added without asking first; approved afterwards. |
| **Judge balance by the whole studio, not single films.** Reference: competent player, mid-sized studio. | That's how a player experiences it. |
| **Film mix:** about 35% loss, 30% modest (1 to 1.5x), 20% solid (1.5 to 2.5x), 9% big (2.5 to 4x), 6% smash (4x+). | The owner's corrected targets: the original ones didn't add up. Modest and solid running 2 to 3 points off is accepted. |
| **Smash is a per-film rate of about 6%;** studio size sets how often: a major about every 2 years, mid-sized about every 3, an indie rarely. | A smash every 2 to 3 years per studio is the feel; it follows from the rate and slate size. |
| **Profitable in about 75% of years** (70 to 80%); a rough stretch of 2 to 3 bad years can happen without ending the save. Competent bots go broke at most 5% of the time. | A bad run should sting, not end the game. |
| Smaller studios swing harder; bigger studios are steadier. Hard difficulty tightens everything. | Studio choice should matter. |
| **Bots at four skill levels:** random (goes broke), beginner (safe mistakes; must survive and make a modest profit on Easy), competent (does fine), expert (clearly better, hits smashes more often). | Tests that skill matters, and is the best test for difficulty settings. |
| **Measure skill by average yearly profit**, not end cash. | End-cash ratios swing wildly when a competent bot barely profits. |
| **Accept a large expert gap** (about 3 to 4x competent yearly profit; target band widened to 1.3 to 5x). | Skill mattering a lot is a feature in a sandbox. Rival studios in version two are the brake on snowballing. |
| **Quality costs money:** scripts priced by coverage grade, pricier top stars and directors, actors paid partly for skill, yearly running costs by studio size. | Fixes an economy that was too easy. |
| **Cheap skill stays possible:** some young or overlooked people are better than their fee (unproven talent is priced on fame). | If everything is priced fairly there is no skill in shopping; ties into scouting later. |
| **Blockbuster genres are high risk, high reward:** costly, volatile, a fat top end when quality is high. Small dramas and horror are the safe, low-ceiling choice. | Big-budget spectacle was losing money almost every time. |
| **Animation trimmed** to sit with the other genres (it returned 2.23x with only 23% losses). | Too good. |
| **Era slope, gentle not flat:** margin about 60% in 1975 down to about 40% in 2015. | The owner asked for about 25% in 2015, but every set-up tried showed thinner margins sinking 15 to 35% of competent bots. The owner chose to keep about 40% with about 5% going broke, not to push thinner. `config/balance-targets.json` was updated to match (2015 margin 32 to 48%, at most 6% broke) so the report doesn't flag the decision as a miss. |
| **Safety net in step 8, tied to difficulty:** bank loans or a board bailout tied to board patience on Easy and Normal; none on Hard. Thin margins become a Hard setting. | Lets margins be harsh without ending saves for most players. |
| Distribution reach, the DVD peak and starting cash were adjusted during tuning; kept. Starting cash becomes a difficulty slider in step 8. | Approved after the fact. |
| The balance report uses generated talent only. | The hand-made sample actors are old by 2015 and made late starts look broken. The real game still needs a believable 2015 star pool (checked; to be re-checked with the full data). |
| **Real-cast economy fix (step 7c):** pack stars cut from 23 to 15, hand-made originals repriced to market, then `salary.maxFee` raised from $7M to $9M because it was still easy. | Owner-approved in that order. With the pack cast: losses 31%, profitable years 87%, 1985 margin 74%. The random-films test stays skipped at its 60% ceiling (63% now). |
| **Later start years come from a built world:** the weekly game plays 1985 to the year before the start for all twelve studios (an observer stands in for the player), then the player starts in March. Same seed, same past. | Every start year gets a believable history from the same simulation, including the player's own studio. The pack's hand-made history still ends in 1984. |
| **Newcomers earn their fame:** debut at 30% of peak draw, full over 6 years (`aging.fameRise`, from 1985 debuts), and rival hits and flops move draw at 30% strength (`results.rivalCareers`). | Owner-approved: A on; B kept only because stars stayed near 6% and names near 13–17%. Pack careers before 1985 keep the fame their history gives them. |
| **Actors retire** at an age drawn once per person (mean 60, 50–75, stars later); data can set `career.retireAge`. | Owner asked for realistic retirement so the pool stays stable. |
| **Newcomers debut the year they arrive, and top up the pack's own debuts** to the yearly intake. | Fixes found while checking drift: backdated debuts made famous newcomers with no films, and the pack's 1985–90 debuts were being doubled. |
| **Early exits:** actors debuting from 1985 whose peak draw is under 45 retire around 42. | Owner-approved, to hold the working pool near 330–340 by 2015. Only later debuts, so the 1985 world is as written. |
| **The three real indies start with $45M** (Sable Finch $28M, Midnight Reel $22M, Cobblestone $18M before). | The bots did overspend, but a bot that obeys its cap can't afford films on that cash at all; the owner's fallback was more cash. |
| **Home video and TV also earn on part of the international gross:** 0 in 1985, 3% in 1995, 6% in 2005, 10% in 2015, 13% in 2025 (`boxOffice.ancillaryInternationalWeight`). | Owner's call. The first approved curve (35% by 2015) overshot in the balance report (2015 margin 78%, 83% profitable years, with 1995 as a dip); the smaller curve meets every 2015 target and falls smoothly. |
| **2005's 17–20% broke rate is parked for step 8 difficulty.** | Owner's call: not fixed now. |
| **Live production approved** as proposed: three build steps, a hard limit on films at once (3, 4, 6), a contingency of about 10% in each production budget. | The contingency must be revenue neutral under default play, measured and shown to the owner before it's switched on. |
| **A main menu, save slots, a Load screen and a database editor come before live production.** The editor never touches the base pack; edits save as a mod in `Documents/Studio Head/Mods`. | Owner's request; proposal first. |
| **Autosave every week by default**, not every 4 weeks as proposed; Options offers every 4 weeks or key moments only. | Closing a browser tab or the window runs no save, so a 4-week default could lose up to 3 weeks of play. A save takes under 0.1 s. |
| **Three rolling autosaves per game plus named saves;** a small listing is stored beside each save. New Game no longer replaces anything; "ask before replacing" now guards deleting a save and reusing a name. | Owner's choice (three autosaves). Listings keep the Load screen fast with 30-year saves. |
| **The editor writes "edit mods":** normal packs marked `ext.editor: true` in pack.json. Changes to other packs' records are patches of the changed fields only; new records use the mod's own id prefix; nothing is deleted (retire with `career.retireAge`). | Approved proposal. Field patches let base-pack updates still reach untouched fields, and the existing Mods screen reports what the mod changed. |
| **The desktop build writes only into a new Mods folder or one the editor made,** only the editor's own file names and images under `images/`. It refuses a folder holding a hand-made mod. | A player's hand-written mod must never be overwritten by the editor. |
| **"Changed from base" compares with the database loaded without that edit mod** (base plus any other mods). | That's what the player would get without their edits. |
| **The game asks for names (Save as…, a new mod, a new record) in its own dialog, not `window.prompt`.** | Electron doesn't implement `window.prompt`, so Save as… silently did nothing on desktop since step 2. Found by the desktop check for the editor; both now covered by it. |
| **The main menu's "Database editor" opens the editor; the browse views stay in the game's Database tab.** | The editor's list and form cover browsing records; the browse views also show film history and characters, which need the world. |
| **Live production step 1 is timing only.** Each film's shoot and post length comes from genre and scope (`production` in balance.json), tuned so the average lead to the earliest release stays about 26 weeks. Directors are booked to the end of post. | Approved proposal. No cost or revenue formula changed. |
| **Actors stay booked at least 20 weeks** (to the wrap, but never less than `studioSim.personBusyWeeks`), as before live production. | Owner's decision: the first measurement showed the simple bot's margin up about 6 points, about half of it from actors being free sooner. Booking by role size is a separate proposal ([docs/proposals/workload.md](docs/proposals/workload.md)). |
| **The rest of the step 1 shift is explained, and is mostly noise.** Same seeds, same bot, old code against new (300 paired ten-year games): the games first diverge at the first film's release date, because short-shoot genres can now open about four weeks sooner and long ones later. Remaining gap after the 20-week fix: margin +2.4 points (95% interval ±3.2), profitable years +2.3 (±1.8), about 1.5 more films finished per ten years. Reverting each change in turn: the release window accounts for most of it (−2.4 profitable years when reverted); directors held through post pull the other way (about −1.4 margin); the booking filter, memo timing, film limit and actor change are each under a point. | Owner asked where the games diverge. **Noise:** two batches of 150 games of the same code differ by up to ±5 points of mean margin, ±3 of profitable years and ±1.6 of films losing money (95%), so a single 30- or 60-game run can't show a 3-point shift; the first "+6" came from such runs. |
| **Live production step 3 (`production.post.enabled`, on):** shoots and post can run long, slack absorbs it, a missed date asks you to move the release (default), rush post or pay for overtime, a test screening near the end of post offers pickups or reshoots, and a delay into a cast member's next job asks you to shoot around them (default) or buy them out. With it on, the contingency stays open to the end of post. | Owner's request. **Measured, simple bot taking every default, 300 paired games:** margin 35.0% off / 32.1% on (paired −2.6 ±3.2), profitable years 69.0% / 68.1% (−0.9 ±1.7), films losing money 35.1% / 36.3%, average quality 71.8 both. Both differences are within the noise. 18% of films overrun (about 2 weeks), 19% run long in post (about 2.5 weeks), 11% miss their date and move about 2 weeks; campaign money is wasted in 0.1% of films; booking conflicts didn't occur (actors are booked at least 20 weeks, past almost every delayed wrap). The screening reading is off by about ±5 points, centred on the true quality. Balance report with it on: 27 of 36 targets, the same as off. **Switched on** by the owner with these numbers. Booking conflicts stay untested in real play until actors can work on several films at once. |
| **Workload shelved.** Neither round reached the targets: round 2 (rivals booking 16–26 weeks ahead, press tours, a 2–3 film star cap) made your first choice free 42–43% of the time against 52% and cut the margin 7–10 points, while working stars still averaged 1.5 films a year. | Owner's decision. A narrower version is recorded in ROADMAP.md to revisit after the gossip column, board goals, script supply and step 8. |
| **Gossip column step 1 built and on** (`gossip.enabled`): six sources, rumors about your sets, rival films' quality and rival casting, settled against what happens, a yearly reliability drift bounded to 20–90 (`gossip.minReliability`/`maxReliability`), fixable per source in a pack. Leaks run in the column instead of the headlines. | Approved design ([docs/proposals/gossip.md](docs/proposals/gossip.md)). Information only: the same seeds give identical cash and films with the column on or off (checked by a test and in 6 four-year games). |
| **Fairness rules for rumors:** a source's track record should follow its hidden reliability. (1) Casting tips are predicted by running rival hiring forward week by week, as the game will; a true tip whose deal still falls through (or whose person you hire first) is dropped, never scored as a miss. (2) A set rumor is about the shoot as it stands: trouble that surfaces within 4 weeks counts. (3) True and false rumors share templates; only the source's voice and record tell them apart. | Owner's rule: false rumors must be plausible but readable, never unfair. First measurement: reliable sources scored 10–20 points below their reliability, because a third of true casting tips missed. After the rules, in 6 four-year games: Lindqvist (80) called 78%, the Back Lot (about 67 after drift) 69%, Kettering (55) 53%, Starlight (about 44) 43%, Midnight Wire (about 31) 31%. False set rumors still come true by luck about half the time (trouble is common), which flatters gossipy sources a little. |
| **Gossip column step 2 built:** behaviour rumors (ego 65+ "difficult", professionalism 70+ "a pro", 35 or less "unreliable"; false ones only about clear opposites), settled when that side of the person shows (a hidden-stat range narrows); "running behind" rumors about your own films, settled by whether the shoot or post runs long; source cards. Behaviour rumors that never get a chance to settle expire after `gossip.behaviourHorizonWeeks` (104) unscored. | Approved design. |
| **Confirmed-rumor narrowing measured, left off** (`gossip.confirmNarrowing: false`, `confirmNarrowShare: 0.5`, capped at 0.5): when a true behaviour rumor is confirmed, the range narrows by an extra half of what the event itself narrowed. | Owner asked to see it before switching on. **300 paired five-year games** (simple bot, Ninth Circle, 1985): mean width of known ego/professionalism ranges, off → on: year 1 48.4 → 47.3, year 2 43.8 → 41.9, year 3 39.9 → 37.7, year 5 34.5 → 32.3 (about 2 points narrower, paired ±0.1). Ranges 20 points wide or less: 5.3 → 7.0 per game out of about 25 known. Money and films identical in all 300; with the column off entirely, ranges and money are identical to column-on-without-narrowing (75 of 75). About 9 behaviour rumors settle per five years (6 called, 3 missed); about 70 more expire unscored. |
| **Gossip refinements, then confirmed-rumor narrowing switched on.** Behaviour rumors aim at the leads and director of your unreleased films 75% of the time (professionalism claims twice as likely as ego ones), else people you've worked with and stars with draw 60+; set rumors name a kind of trouble (feud, injury, walkout, money, schedule) and come true only if that kind happens within 4 weeks, and a false one names a kind that won't; a source speaks on a beat only when that beat has both a true and a false story, so its record follows its reliability. | Owner's conditions for switching narrowing on. **300 paired five-year games:** money and films identical in all 300, and column-off equals column-on-without-narrowing in 75 of 75. Known ego/professionalism range width, off → on: year 1 48.4 → 46.7, year 3 39.9 → 37.3, year 5 34.5 → 32.0 (about 2.5 points; paired ±0.1); ranges 20 wide or less 5.3 → 7.3 per game. Behaviour rumors settled: 34% (was 11%). Records against reliability: Lindqvist 79 → 80%, Back Lot 70 → 68%, Grip Talk 62 → 70%, Kettering 55 → 53%, Starlight 44 → 42%, Midnight Wire 31 → 30%. True rumors called: casting, rival, behaviour, date all 100%; set 98%. Grip Talk reads high because true "difficult" rumors settle more often than false ones (a high-ego person's shoot goes wrong more often), and unsettled rumors expire unscored. Weekly turn time 7 → 15 ms with the column and board on. |
| **Board goals built, off by default** (`board.enabled: false`): goals in `board_goals.json`, targets by tier in 1985 dollars, scaled by the price index and a ratchet (±0.1 a year, 0.7–1.4); confidence 60 at the start, ± each goal's weight a year, +5 for all met, −5 for none met in a losing year, −2 to strike a goal. The rival goal is "open bigger than the rival's typical (median) opening", the rival being the biggest other studio of your tier. Board memos use their own id range so they never shift the production ids that seed each film. | Owner approved the design (four proposed, strike one; information only until step 8) and asked for bot numbers before switching on. **Calibration, 300 ten-year careers per tier from 1985, bots never strike so the board drops its least important goal:** goals met per year (of 3), beginner / competent / expert: indie (Sable & Finch) 1.49 / 1.91 / 2.51, mini-major (Ninth Circle) 1.50 / 2.12 / 2.63, major (Silver Harbor) 1.58 / 2.10 / 2.56. Hit, slate and spectacle targets were lowered and prestige raised after a first pass where competent bots met 1.6–1.8. The headless runner's results are identical with goals on or off (test). |
| **Board goals switched on**, with the calibrated targets in `board_goals.json`. Free Play (step 8) will run without goals. | Owner's decision after the calibration. |
| **The world builder's observer has gossip and the board off.** | Both are information only, so the past is the same; building a 2015 world was slower than its test allowed with them on. |
| **The indie broke rate didn't rise with live production; the 22% and the earlier 4–13% are different measurements.** No formula changed. | Owner asked which live-production piece caused it. **Same 300 seeds, competent bot, Sable & Finch, 10 years, generated talent only (the balance report's setup):** 29.7% broke at the $45M commit, 28.7% before live production, 35.0% when the balance bots moved onto live schedules, 28.3% with shoot problems and the contingency, 26.3% with greenlight timing, 22.3% with step 3 and today. **The original setup (the pack's own cast plus newcomers, 20 years, now 300 careers):** Sable & Finch 5.7% then / 7.0% now, Midnight Reel 8.0% / 8.0%, Cobblestone 10.3% / 7.3% (±3). **Switching pieces off on today's code (generated talent):** shoot problems and contingency 20.0%, delays and overtime 21.0%, greenlight timing 22.7%, no film limit 21.7%, against 22.3% (±4.7): none matters. The generated pool has fewer stars than the pack, which is what makes indies fragile there. Proposal for step 8: report indie bankruptcies on the pack's own cast as the game-facing number, keep generated-only for comparing eras, and let the Easy/Normal safety net catch the tail. |
| **Script supply approved:** 70% of submissions follow the studio's focus (a pack can set a hard focus), commissioning by genre and director for now, writers wait for talent scouting, a setting to turn off random submissions; the script quality distribution stays unchanged. | Owner's decision on docs/proposals/script-supply.md. |
| **Script supply built; the soft focus is left off** (`scriptSupply.focusEnabled: false`) until the owner approves. Submissions follow the focus by genre only (quality drawn as before); a hard focus (pack `scriptFocus.hard` or the player's "Only our kind of picture") always applies; agents learn from greenlights (+2 a greenlight, up to 15, not under a hard focus). Commissions: fee at the C+ script price for the scope (small 0.7, standard 1.0, big 1.6), arriving in 8–14 weeks (+3 for big, +3 with a director), the director's fee locked, a development slot while written. Submissions On / Focus only / Off per game, with a pack default per studio. | Owner's approved proposal. **300 paired ten-year games** (simple bot, Ninth Circle, 1985), focus off → on: profitable years 6.69 → 6.76 of 10 (±0.21), margin 27.5% → 27.2% (±3.2 points), films 45.7 → 47.7 (±0.7), films losing money 16.8 → 17.3 (±0.5), average critic score 70.3 → 67.9 (±0.4), games ever below zero cash 10.7% → 9.0%. Horror's share of films made rose from 16% to 32% and thriller's from 11% to 18%: more of the studio's own cheap genres, which critics like less. Commissioned script quality matches the desk's raw draw (test, 300 scripts). |
| **Soft focus switched on, with a cap** (`scriptSupply.maxLearnedShare: 0.45`): what you greenlight can't make any genre more likely than 45% of submissions, or than the pack's own focus makes that genre if that's higher; the excess goes back to "any genre". | Owner approved the focus on condition that greenlights can't collapse a studio into one genre. The cap is per genre, so learning can't lift a genre to another genre's pack level either (an indie horror shop that greenlights romance tops out at 45% romance, not horror's 58%). The 300-game measurement above was without the cap; the cap only lowers the focus, and only after many greenlights in one genre. Two seeded tests (explain, production caps) now pin the unfocused desk. |
| **Step 8 rules (owner):** every new system reproduces today's numbers at the genre's usual rating, a normal campaign and Normal difficulty, measured over 300+ paired games before it's switched on. Safety net as proposed: a credit line with interest, one bailout that costs confidence, bankruptcy after eight weeks below zero on Hard or once the net is used up. Firing: Easy never fires; Normal fires only after a visible warning year (a "thin ice" memo the January before); Hard fires when confidence reaches zero; Free Play never fires. A separate "job security" toggle in New Game, independent of difficulty. Indie bankruptcies are reported on the pack's own actors. Ratings come from scene content tags through `rating_rules.json`. Build 8a, 8b, 8c in order. | Owner's decisions on docs/proposals/step8.md. Later: offer a job at a smaller studio after being fired. |
| **Step 8a built** (difficulty in the save, applied to a per-game copy of the balance numbers; Normal returns the balance file itself). Presets as proposed: Easy cash ×1.5, fewer rivals, events ×0.75, patient board (losses ×0.6), narrow ranges, generous bank (credit ×1.5 at 6%), never fires; Normal as balanced, bank (credit indie $10M / mini-major $25M / major $50M in 1985 dollars at 10%), one bailout (−25 confidence), fires only after a thin-ice January (confidence under 25 two verdicts running); Hard cash ×0.75, more rivals, events ×1.25, more scandals, impatient board (×1.4), wide ranges, no bank, fires at zero. Free Play: no board, no firing, the bank always on. Job security toggle: never fired. A quarter of cash above zero repays the bank each week. Bankrupt after 8 weeks below zero with nothing left to draw. | Owner's approved shape. **Measured, weekly game, simple bot, Ninth Circle 1985, 300 paired ten-year games, before against Normal:** identical in 267 of 300 (checked directly on two); the bank lent in 22 games, costing on average $31K of interest (at most $108K), no bailouts, no bankruptcies; the board fired the president in 11 games (3.7%), including studios well in profit (their old end cash $31M–$829M). Profitable years 69.8% → 69.5% (−0.9 ±0.6 paired), margin 32.0% → 31.1% (−0.9 ±0.6), all from the firings. **Headless runner, 300 careers each, 10 years, generated talent (balance report setup), Ninth Circle:** beginner Easy/Normal/Hard ended 0 / 43.7 / 78.7% of careers (nearly all fired), competent 0 / 7.7 / 28.7%, expert 0 / 0 / 2.0%; competent on Normal from 1995 / 2005 / 2015 fired 25.3 / 18.3 / 17.0% (old rule: 6.7 / 2.0 / 5.7% broke); the runner's bots never borrow (bailouts 0%). Beginner on Easy: mid-size 0% ended, 55% profitable years, median year +$6.6M; indie (Sable & Finch) 0% ended, 41% profitable years, median year −$0.9M. **Indies on the pack's own actors, 20 years, competent:** Sable & Finch 4.3%, Midnight Reel 3.3%, Cobblestone 5.0% ended on Normal (all fired), against 7.3 / 5.7 / 7.3% broke under the old rule. Generated-talent Sable & Finch competent: 21.7% (fired) against 22.3% (old). |
| **Firing calibration, round 1 (owner: do both):** the board's money goals scale with each era's margins (`board.eraScale`: 1985 ×1, 1995 ×0.65, 2005 ×0.65, 2015 ×0.75, interpolated), and a results shield on Normal: a thin-ice studio that made a profit over its last two verdict years is warned again, not fired. Hard ignores the shield. | Owner's targets on Normal: competent fired ≤5% in every start era, beginners about 15–25%; Hard as measured. **Measured, headless runner, 300 careers per cell, Ninth Circle, generated talent, Normal, fired % for 1985 / 1995 / 2005 / 2015:** competent 5.3 / 15.0 / 10.7 / 13.0 (before 7.7 / 25.3 / 18.3 / 17.0); beginner 40.7 / 57.7 / 53.7 / 52.0 (before 43.7 in 1985). Hard: competent 25.7 (1985) / 42.0 (2015), beginner 71.3 / 79.7, expert 1.7 / 4.3. Competent goals met per year with the era scale: 2.20 / 1.99 / 2.05 / 2.05. **Targets not met.** The careers still fired lose money over several years (the shield works as built); beginners lose money in most later-era years (median year −$10M to −$16M). Trials, not switched on (300 careers each): gentler losses (board losses ×0.7) plus a thin-ice line of 15 gave competent 1.7 / 7.0 / – / 6.3 and beginner 28 / 41 / – / 34; a two-year grace period for a new head barely helped. Awaiting the owner's call. |
| **Firing calibration, round 2 (final; owner):** on Normal, board losses ×0.7 (patience 'normal' = 0.7) and the thin-ice line at 15 (was 25). A cash shield on Normal (Easy never fires; Hard has no shields): a thin-ice studio still worth at least its starting cash in real terms (cash minus bank debt, by the production-cost index) is warned again, not fired; the thin-ice memo still appears, and the bank and firing take over once the cushion is gone. Firing is no longer tuned against the bots: their numbers are a ceiling, since bots don't react to warnings; the owner judges firing by playing Normal. | **Measured, 300 careers per cell, Ninth Circle, generated talent, Normal, fired % for 1985 / 1995 / 2005 / 2015:** competent 1.7 / 7.0 / 3.7 / 6.3; beginner 28.0 / 41.0 / 39.0 / 33.7. The cash shield changed nothing for the bots: of every studio fired, none had kept its starting cash in real terms and nearly all had lost more than half (median 10–25% left). It misses the beginner target, but by the owner's rule it was switched on because it doesn't reduce firing of studios that have lost most of their cushion. Hard unchanged (impatient board ×1.4, fires at zero). |
| **Bigger casts are on** (`casting.ensembles`, `overlap`, `rivalCasts`), switched on together with the director change (owner approved). Co-leads add a quarter of a lead's star power, never lowering it; non-star players below the lead share at most 2.2 times what two supporting players cost (full rate on small and standard films, about 79% on big, 55% on event films). | 300 paired games each: from 1985 margin +2.3 ±3.1, profitable years +0.3, first choice for a lead free 4.3 points less often; from 2005 +0.4 ±2.6, −0.6, −5.0. The first version (half share, 1x) raised the 1985 margin 5.8 points, over the owner's limit of about 3. |
| **Stars never discount** their fee in a big cast, and won't take ensemble parts. | Otherwise an unknown lead plus a star co-lead is cheap star power, against "stars must cost real money". |
| **Playing age and type are information only** for now (`casting.characterFit`, off). | It would move quality; a separate question after casts are settled. |
| **Industry shows only what the trades could see:** films still playing count money taken so far, and rivals' costs and cash are left out. | A final gross on opening week would give the ending away; rival finances wait for version two. |
| **Titles real films already use are reworked** (`titles.taken` and `titles.twist`): 89 history films renamed, and the generator adds a phrase without rolling dice. | The base universe must be fully original; no dice means games play out the same. |
| **Rival films go to studios by size and specialty** (`boxOffice.rivalStudios`, on). Over 300 paired games per start year, with Ninth Circle as the player: majors 56% of rival takings, mini-majors 33%, indies 11% (at random: 38/36/26); 67% of their films in their own genres (25%). Margin -3.3 ±3.2 points from 1985 and -0.9 ±2.1 from 2005; profitable years, rival goals and lead availability unchanged. | Majors should release the most and studios should have a character. The owner accepts the lower 1985 margin. |
| **A universe can choose its opening week** (`universe.startWeek`; the 2008 mod uses 1, everything else keeps week 10). | The owner wants to start on the first week of January, before anything of that year has happened. The base game is unchanged. Measured over 299 paired three-year games against a March start: nine more weeks to work, 1.2 more films by the end of year three, first-year goals met 1.4 instead of 0.7 of 3, $111M ±70M more cash; no formula differs. |
| **Replacement universes** (`universe` in pack.json, `engine/world/universe.ts`): one universe loaded at a time, chosen in New Game and remembered by saves; it keeps only the base pack's neutral content, opens on its own history with nothing simulated, invents no newcomers and rolls hidden traits per save. The two "from the first year of play" aging settings (`fameRise.fromDebutYear`, `retirement.lowFromDebutYear`) use the universe's own first year; the base game keeps 1985. | Owner's request: play in a universe of their own. Hidden traits of real people are never inferred. No invented people when debuts run out (owner; revisit after playing). |
| **Imported data never enters this repo**, which is public: no names, records, images, fixtures or commit messages. Tests use an invented universe made from the base pack's shape. | Owner's privacy rule. |
| **Agents' inbox before contracts, both ahead of release and production** (owner). Stop after the inbox for a playtest. Contracts need a short design and measurements before anything is switched on. | They add the most TEW feel; the inbox needs no formula change and gives contracts a way to reach you. |
| **Agents' inbox built and on** (`agents.enabled`, `agents.json`): ten fictional agents over the years, five kinds of letter (a free client, a client who wants your script's lead, a newcomer, a package, a director's own script). Offers are at today's fees, script prices and availability; director's scripts are drawn like the desk's, including its quality shift. | No formula change. Letters have their own dice and memo ids, and run last in the week: a test plays three-year games with and without agents and they are identical when nobody answers. |
| **An agent's word can be checked.** Each letter may claim something about a client's temperament, true with the agent's hidden honesty. It is scored only from the player's own knowledge, once 75% of the known range lies on one side (`agents.claimLean`), and shown as "their word". Saying no is never held against you; leaving letters unanswered, or saying yes and never casting the client, makes that agent write less. | Same rule as gossip: deceit must be readable, never unfair. |
| **Order (owner):** Calendar page, then characters and bigger casts with "Cast the rest", then Finances, Board, Industry, News and gossip. | Casting depth matters most in play. |
| **Availability (owner):** build the narrow rule plus bigger rival casts with the bigger-casts step; keep it off until re-measured with 8 to 14 role films on both sides, leads and stars reported apart from supporting. | Three-part films understate demand for supporting players. |
| **Director specialties are on:** the wider pack data (about 19 points best to worst), the pack directors' vision, craft and actor direction lowered by 4, and the same wide spread for newcomers (`talent.directorSpread`). No doubled genre weight. | Wide data alone raised the 1985 margin 7.4 points; with −4 it is +0.6 ±2.9. The wrong specialist costs about 8 points of quality in 1985 and 7 in 2005, and newcomers keep specialists from thinning out. |
| **Weekend colours were re-based (display only):** the crowding figure includes the next weekend at half weight, so an ordinary weekend reads about 1.5; the labels treated 1 as ordinary and called most weekends crowded. | The colour should single out the bad weekends. |
| **The sidebar shrinks to a rail of keys** in windows under 1150 pixels and on the greenlight screens. Unbuilt pages are listed but marked "soon". Mods sits at the foot of the sidebar with Menu. The shortlist is kept in the save. | The casting tables need the width; the player should see where things will live. |
| **Every genre skill is shown** for actors and directors (director and casting screens, Database), sortable, with up to two strengths and weaknesses marked against the person's own average (3 points or more). The numbers are the ones the quality model already uses. | Owner's playtest: casting was a blind choice. Display only, no formula change. |
| **Order after step 8:** genre skills, sidebar, availability, characters and bigger casts, owner playtest, release and production, then editor and options. **Sidebar:** the ten proposed pages, Calendar separate; Awards becomes an eleventh with step 9; Projects and Talent first. **Big casts:** "Cast the rest": the player locks the roles they care about, the casting director fills the others within a set budget, and the picks are a draft to swap before confirming. | Owner's decisions. |
| **Opening weekend is told in four stages** (Friday, reviews, weekend, fallout), read from a result that already exists (`engine/play/opening.ts`). Friday is a share of the weekend with a little noise (`pipeline.fridayShare`, `fridayFog`), so its projection can miss. The board's box says confidence only moves in January. | Owner's playtest request. Display only: no roll or dollar changes. |
| **Skills are labelled in two groups:** "Acting skills" (or "Directing skills") and "Genre fit", each with one line of explanation, in the same words everywhere. Draw stands apart as fame. | Action, comedy and drama appeared twice with different numbers. |
| **Director genre skills:** widen the spread in the pack data first (toward the actors' 17.5-point median gap; directors were at 6), then test doubling the weight if needed. Neither is switched on until the owner has seen both over 300+ paired games. | Owner's decision. |
| **Step 8c built and on: marketing, hype and press tours.** Every greenlit film has a campaign desk: a weekly hype meter, trailer timing (early 12, standard 4, late 2 weeks before opening), press tours in the last 2 weeks, the spend, and the release date. Trailer points = −2 ± 12 × (quality − 71) / 40: early rewards a strong film, late hides a weak one. A tour's points come from charisma, scaled by fame; a big ego can cause a scene, and a high leak risk can give the plot away (half the time it helps); going wrong narrows that hidden stat. The opening is multiplied by exp(0.5 × points / 50). Spend can change freely before the campaign starts; after that it can only be added to. Moving the date after the start wastes part of the campaign, as a missed date does, and can't be done in the last 3 weeks. **Casting news and set leaks move the meter only**: star power and against-type buzz already carry casting into the opening, and leaks happen under default play, so giving them money would change today's numbers. | Owner's rule: a normal campaign reproduces today's numbers. **Measured, 300 paired ten-year games (Ninth Circle, 1985, Normal, simple bot): all 300 identical to the last digit, 14,357 films.** Options calibrated on 795 paired films so none is a free bonus (at a tour cost of 20% of normal marketing, before the final 17%): early trailer −$0.3M on average but +$1.7M at quality 80+; late −$1.2M on average but +$0.6 to 1.0M under quality 60; a tour about break-even, +$0.8M with charisma 80+, −$0.7M to −$3.0M below it. |
| **Step 8b built and on: content levels and ratings.** Four content tags (violence, language, sex, drugs), 0–3 each, start at the genre's usual content (genres.json `content`); the player can change any level at greenlight and story beats raise a level to their tag (major death: mild violence; love story: suggestive). `rating_rules.json` (pack data) gives the mildest rating in force that year whose limits hold every tag: one strong word stays PG-13, strong language throughout is R, a sex scene is R, explicit is NC-17 (X before 1990), no PG-13 before 1984 (the old PG covered it). Effects, all against the rating the genre's usual content gets: reach (under-17 share = 0.10 + 0.30 × familyAppeal/100, times each rating's youth access and screens; NC-17 keeps 35% of screens), genre fans (−4 audience per level below `fanContent`: action and thriller expect strong violence, horror graphic), critics (`ratingBias` per critic, relative; three critics have one), studio brand (opening ±6% per unit of familyFriendly/edgy fit against the rating's family and edge shift). Merchandise potential (0–100) is recorded on results for version 2; brand drift over a career isn't tracked yet. No random draws, so the usual rating is exactly neutral. Rival films carry their genre's usual rating as a label. | Owner's design (step8.md) and rule: each option reproduces today's numbers at the genre's usual rating on Normal. **Measured before switching on:** weekly game, simple bot, Ninth Circle 1985, 300 ten-year games on Normal: all 14,357 films at their usual rating, so every game is identical to the code before ratings (checked directly on 4: cash identical to the cent). Headless runner, balance report bots (they book beats), competent, Normal, 300 paired careers each: careers diverge once an animated film with a death or love story becomes PG instead of G (90% of careers), but nothing moves beyond the noise: profitable years 78.1% → 78.3% (1985) and 68.2% → 68.6% (2015), fired 1.7% → 1.7% and 6.3% → 6.3%, ten-year profit +$6.7M ±11.6M (1985) and +$37.8M ±63.3M (2015). |
| **Art packs** (`engine/content/art.ts`): pictures live in packs of their own, matched by source id; the player's own pictures always win. Only free licences are fetched, each with its credit. | Owner's spec. Data and art can be swapped separately. |
| **The importer's second batch:** 15 actors and 3 directors a year arrive in the year of their first billed film from the start on, as adults, no older than 60. | Measured over three 17-year games: 15 a year holds the working pool at 555 to 580; 20 took it past 630. |
| **Mod direction for real-era packs (later):** one shared ID per real person in core era packs, which franchise packs reference or patch, never redefine; portraits in separate art packs matched by ID, with an importer, a missing-portraits report ranked by fame and a fast review screen. | Owner's direction, recorded for later mod work. Avoids duplicate people across packs and keeps art independent of data. Not designed or built yet. |
| **The balance report's bots run on live schedules** (films open no earlier than the end of post, directors held through post, the film limit), and **skilled bots choose their greenlight week**: beginner, competent and expert may hold a script up to `bots.<skill>.greenlightFlexWeeks` (0, 8 and 8 weeks) after their slot, picking the week whose release window is best for that script (expected best season of the weeks they try), and attach its people and set its money aside meanwhile. The old fixed timing (`schedules: 'flat'`) is removed. | Owner's request: let the bots time greenlights as a player would (bot behaviour only, no economy formulas). **Measured at 300 careers per start year, two batches with different seeds (600 in all):** competent profitable years for 1985/1995/2005/2015 starts are 75/65/66/66 with timing, against 78/66/67/67 for the old fixed timing on the same seeds; bankruptcies 3–4/6–7/4–7/3–5% against 1–3/9–11/5–8/6–7%. Holding a script costs about 4 films per 10 years (it uses a film slot and money while it waits), which is the 1985 gap. **The earlier 77/70/66/66 and 72/59/65/68 were 60-career numbers:** at 300 careers even the old timing gives 66 in 1995, not 70, so 70 was noise; the drop to 72/59 was mostly noise too (live timing without holds gives 78/64/64/65 at 300). The 2015 unit test is no longer pinned. Batches of 300 differ by about ±1–2 profitable-year points. Balance report: 27 of 36 targets met, against 26 without timing. |
| **Buying a script moves its cost earlier, not up:** paid when bought, not again at greenlight, still counted in the film's costs. | Approved proposal ("the total cost of a film doesn't change"). |
| **Rewrites, holds on people and scripts going stale are left out of step 1.** | Each changes script quality or availability odds, so they're formula questions for the owner. The development cap keeps the shelf from becoming a free warehouse meanwhile. |
| **Rival films keep the old fixed timing** (shoot booked 20 weeks, released 30 weeks after it starts). | Rivals don't have productions yet; their schedules can follow when rival studios get real slates (version 2). Still true after step 2. |
| **Live production step 2: problems during the shoot** (`production.incidents.enabled`, **on** since the owner approved the measurements). Trouble keeps the old troubled-production chance and shows up as a clash, an injury or a walk-out; its default costs the old penalty, and the other choices trade quality for money. Great dailies keep the lightning chance and bonus. Over-budget days draw on a contingency of 10% held inside the production budget (no extra cash at greenlight); the leftover comes back at the wrap. Undecided problems get the line producer's call after a week. | Approved proposal; switched on after the owner saw the measurements below, with both calibration changes (overrun size, bots' quality value) approved. |
| **The contingency is sized for the directors studios actually hire.** Overruns are a share of the budget scaled by the director's budget discipline; the hired directors run below the pool average, so the first calibration spent 114% of the contingency (films 1.4% of budget dearer). `overage.sizeMean` went from 0.083 to 0.073. | Revenue neutral under default play. Measured (weekly game, simple bot taking every default, Ninth Circle from 1985, 150 games each, same seeds): off/on margin 34.0%/35.4%, profitable years 70.1%/70.3%, films losing money 35.2%/35.0%, average film cost $37.76M/$37.65M, overruns spend 97% of the contingency, average quality 72.0/71.8. All within the noise above. Balance report with every bot on defaults: 28 of 33 targets pass against 27 with the switch off; competent profitable years 76/63/61/68 against 72/59/65/68. |
| **Bots value a quality point at 3.5% (competent) and 4% (expert) of the production budget** when choosing a fix. | Measured: one quality point brings in about 3–4% of the production budget in revenue. At the first guess (0.8%) the bots always cut scenes and did worse than taking defaults. Now competent and expert do a little better than defaults (Ninth Circle competent median yearly profit $52.8M against $47.3M), never worse. |
| **Saves from before step 1 keep the old timing** for films already under way (migration to save format 4). | A running game shouldn't see its films jump stages on load. |
| **The old film desk is removed.** Before removing it, the hub's results screen gained what only the desk showed: cost lines, legs, every critic's review, behind the scenes (troubled shoot or lightning, inspired or miscast turns, how each beat landed, draw changes, hidden stats learned), and a full list of the studio's films. | Owner's request: check nothing is lost first. |
| **History critic scores stop at 97** (pack films above 93 rescaled; rival releases capped by `boxOffice.backgroundCriticMax`). Your own films can still reach 100. | Owner's request: a perfect 100 in the book meant the critics' record could never fall. |
| **"This week in history" only remembers notable films** (record setters, a year's top 5 by worldwide gross, critics' 90+, the player's own) and is left out otherwise. | Owner's request: a modest film made the box feel random. |
| **Bios follow the stats, not the other way round.** Merle Dobbs sells on charm, not stunts; Lucy Lawson keeps getting action parts despite little action skill; Cole Brannigan is past his peak, behind Kovac and Dobbs at the box office; Eli Webb is a former insurance clerk, not a model. | Owner's rule: fix bios to match stats; don't change stats. |
| **Order before ratings and marketing:** record histories, then production as a live process, then the gossip column, then yearly board goals. | The owner's order. |
| **Records are kept in the dollars of the day,** the way the trades keep them; the top-15 lists can still show adjusted dollars. A lineage starts with the best film of the book's first year. | Money records keep falling as prices rise, which gives the paper news to report. Before 1970 the book knows nothing, so first-year churn would be noise. |
| **Don't change star pricing yet.** Draw moves money more than script or director, but the 20 sample actors are star-heavy. | Re-check after step 7's full data with a realistic star share. |

## Pitch desk, availability and results

| Decision | Reason |
|---|---|
| Most pitch desks have at least one decent script; studio prestige shifts the odds (relationships later). | Three of four scripts graded D or F felt punishing. |
| **Actor availability:** rival films book real casts for their shoots, so your first choice is often busy. Busy shares self-regulate to about 30%. | "Nobody is ever busy" was a real gap; planning around schedules is part of booking. |
| **Results explain themselves** with up to three plain reasons ("Opened small: nobody knew the lead."). | A flop with good reviews felt unfair until the screen said why. |
| The campaign memo (four weeks before an opening) stops "Sim until". | Otherwise the player never sees the main event matchup on the front page. Made without asking in step 6; easy to undo. |

## Interface and art

| Decision | Reason |
|---|---|
| **Text contrast is checked by a script** (`tools/dev/contrast-check.cjs`): every visible text must reach 4.5:1, or 3:1 when large. | The owner couldn't read the Mods and New Game screens or the editor's selected tab. 35 spots fixed, contrast only, no redesign. |
| **The display title is BOX OFFICE DYNASTY** (working title), written once in `platform/title.ts`. Repo, folders and saves keep the old name. | The owner wants to change it freely without breaking saves or mods. |
| **One look, "Front Office", on every screen** (owner; replaces the trade paper, corkboard and neon looks below): flat navy, solid heading bars, one yellow accent, square corners, real photos. No textures, shadows, gradients, tilts or handwriting. All of it lives in `ui/src/design/app.css`. | The old screens read as three looks at once and as machine-made. TEW is the reference: information first. |
| **The big photo banner is for opening weekends and records only.** It takes over the hub in the opening week until watched or closed, then shrinks to a normal panel. | Big moments stay big because nothing else looks like them. |
| **Rival costs are never shown**, including on the head to head and the calendar. | Rivals keep their costs to themselves; the old screens leaked them. |
| **Every screen must work at 1440x900 and 1280x720**, main action visible, checked by `tools/dev/screens.cjs`. | Owner's rule. |
| Era skins now supply words, heat zones and poster fonts; their palettes, textures and panel styles are no longer drawn. | One look everywhere rules out a different look per era. The data stays valid, so no mod breaks. |
| **Design direction is a mix:** A (trade paper and studio office) as the base for the weekly hub; B's pay-per-view treatment as an event layer for opening weekends and premieres; C's infographic bars for results and records. One design system with shared typography and colour logic. | The trade paper suits TEW's news-heavy depth and changes most convincingly across eras; the PPV layer makes openings a main event; the bars make results readable. |
| Avoid grids of identical cards, default fonts and the default dark theme. | Dense like TEW, but with typography, texture and personality. |
| **Era skins are data** (`eras.json`): fonts, palette, trade paper name, panel names, heat zones and the event card. The event layer draws on the active skin. | Moddable; the same screen can look like 1985 or 2015. |
| **Build only the 1985 skin first.** | Prove the system with one era before adding more. |
| Fonts are bundled in the base pack (all SIL Open Font License) and loaded through the skin, the same way a mod would. | Works offline and on desktop; mods can bring fonts. |
| **Placeholder portraits and posters from the layered procedural generators.** Packs can pin parts of a face (`ext.look`) or supply an image, which always wins. | Every person and film has art now; real art can replace it part by part. |
| **No artist commission yet.** The commission list (about 195 parts in one flat caricature style) and the brief are in the design pass, for later. | Don't spend on art before the game is proven. |
| Keep the step 5 film desk working until the hub replaces it. | Nothing playable is lost during the move. |
| **Visual polish waits for a designer.** Until then, only what code can fix: text variety, density, consistency. | Don't spend effort on looks a designer will redo. |
| **Never show the same memo text twice in one in-tray**; headlines don't repeat within 8 weeks. Templates prefer ones whose pattern hasn't been used; templates whose placeholders would be empty are skipped. | Repeated text makes the world feel canned. |
| **Generated titles avoid repeating words** on one pitch desk and within a year's rival slate. Base pack titles and phrases are original, never real film titles or near copies. | Variety, and the base universe stays fully fictional. |
| **The hub is dense like TEW**, and the greenlight screens use the paper look. | Less empty space; one design system. |

## Source material and universes

Design: [docs/proposals/universes.md](docs/proposals/universes.md). Gap analysis: [docs/proposals/tew-gap-analysis.md](docs/proposals/tew-gap-analysis.md).

| Decision | Reason |
|---|---|
| **Step 7 lays the data groundwork only:** new pack files (rights holders, properties, arcs, universes), extended characters and films, character castings in the pre-1985 history, Lodestar Comics in the base pack. No new game rules. | Writing 300 actors' histories once, with who played whom, avoids redoing the most expensive work later. |
| **Version 1.1, immediately after version one:** properties and rights, persistent characters, fidelity, basic sequel and setup tracking (plus multi-film contracts and recasting, which they need). | The core of the long-term goal without waiting for rivals. |
| **Version 2:** rival studios and rights bidding, phases and crossovers. | Rights only become a real contest once rivals bid; phases and crossovers need the continuity base first. |
| **Fidelity is a specific list of changes** built from each property's sacred elements; the stance (faithful, adapted, in name only) is a shortcut that picks typical changes. The UI shows only the top few sacred elements per property. | Depth for modders and players who want it, a quick path for those who don't, and no wall of options. |
| Characters exist apart from actors; an original hit can become a property. | Universes outlive casts; the player's own films can seed universes. |
| After step 7, propose an order for production as a live process, the gossip column, record histories and yearly board goals, all before ratings and marketing. | The biggest feel gains for the least work (from the gap analysis). |
| The player must be able to run several projects at once. | Core to the TEW feel: many things in motion. |

## Base pack data (step 7b)

| Decision | Reason |
|---|---|
| **The JSON in `packs/base` is the source of truth.** `tools/data/build-base.ts` was a one-time bootstrap; people are now edited by hand, and `tools/data/rebuild-history.ts` regenerates the 1970–1984 background films from them, keeping hand-made and franchise films. | Hand curation (names, profiles, specialties) must never be overwritten by a generator. |
| **Ranked history casting:** each year's biggest films go to that year's biggest names, with noise; people work on at most three films a year. | The first pass matched leads to a capped draw target, so the biggest stars had as few as 2 credits in 24 years. Stars now have a median of about 20. |
| **Every base pack person has their own surname,** and none matches `names.avoid` (both checked by `tests/basepack.test.ts`). Look-alike names (Eastman/Eastlake) are avoided too. | Repeated surnames read as accidental families and make the database harder to scan; real-name clashes break the fully fictional universe. |
| **Hand-written profiles in `ext.profile`** (specialty, signature, reputation) for the top 40 actors by 1985 draw, all 30 directors and all 12 studios. The rest keep generated bios. Reputations are public perception and can hint at hidden stats, the way rumours do in TEW, but never state them. | The owner reviews and rewrites the top 40; the database needs personality where players look first. |
| Director genre maps were rewritten to match each director's specialty, and franchise films were given directors who fit them. | The generator produced random pairs (seven directors led with animation, a musicals veteran directed a slasher sequel). Data, not economy numbers. |
| Debut years spread: the generator put 45 actors' debuts in 1985; now 10 debut that year, the rest in 1982–84 and 1986–89. | 1985 should have a believable crop of newcomers, and later start years need people still to come. |
| One random-films sanity test (`tests/film.test.ts`, "believable outcomes") is **skipped** pending the step 7c economy decision: with the full cast, random films flop about 61% of the time against a 60% ceiling. | The threshold is not loosened without asking. |

## Fame over time

| Decision | Reason |
|---|---|
| **Fame peaks, fades and comes back** (`aging.fameLife`): hits make breakouts and comebacks, stars cool with age and overexposure, and the public only has room for so many stars. On in every universe with rarer breakouts. | The same stars stayed on top in every game. The first version raised the margin 5.7 points; with rarer breakouts it is level (-0.2 ±2.5 over 300 paired games). |
| **Later arrivals' potential is rolled per save** (`aging.newcomerRoll`), replacement universes only. | The same six newcomers became stars in at least 92% of games. The number of future stars is unchanged. |

## Desktop and Steam

| Decision | Reason |
|---|---|
| **Electron, not Tauri.** | Checked before choosing: Electron's Steamworks bindings (steamworks.js, steamworks-ffi-node) are more proven, including Workshop; the only Tauri Steam plugin found targets Tauri 1.x. Details: [docs/desktop-and-steam.md](docs/desktop-and-steam.md). |
| **The Electron shell comes right after step 5** (as step 5b), and must test loading mods from a real folder. | A browser can't freely read mod folders from a player's drive; that's the point of the desktop build. |
| **Player files live in `Documents/Studio Head/`** (`Saves`, `Mods`), with Saves folder and Mods folder buttons in the game and the mods path on the Mods screen. `STUDIO_HEAD_HOME` overrides it. | Easy to find for players and modders; Electron's hidden app-data folder isn't. |
| **Bundled packs stay inside the app; only the mods folder is read from disk.** Mod folders show up as `mods:<name>` inside the game, so a mod can never clash with a bundled pack's folder. Mod images and fonts are served through a `studio-mod://` protocol locked to the mods folder. | Base content can't be broken by accident; mods get the same format and loader as the base pack. |
| **A broken mod never stops the game.** Every folder in Mods is listed (even one without pack.json) so a mistake is reported, not hidden. Bad files and records are skipped with the file and path named, a banner says which mod has errors, and the rest loads. | Modders need to see what went wrong; players shouldn't lose their game to one bad file. |
| **Desktop saves are gzipped JSON files** (`autosave.shsave`), written to a temporary file first and then swapped in. An exported `.json` dropped into Saves is read too. | Small files, no half-written saves after a crash, and backups are plain files. |
| **The shell is glue only.** Folder, mod and save handling are plain Node modules (`platform/desktop`, `platform/node`) tested without Electron; the game window runs with context isolation and a sandbox, and talks to the main process only through a small preload bridge. | Testable, and mod content can't reach Node. |
| **People's records come from data and are worked out from the history book.** Only combined weekends that beat a record are stored. Career and yearly totals count finished runs, pay counts from the game's start, and the first year of data sets the bar quietly. Rival pay is shown as reported by the trades. | Nothing extra to keep in step, saves stay small (+2 KB in 20 years), no spoilers for films still playing, and mods can add their own. |
| **Action, sci-fi and fantasy luck tamed:** volatility 1.4 → 1.0, audience size x1.13 so average openings stay level. | One in three of their openings missed tracking by half or double, against one in eight elsewhere. Margins stayed within the noise over 300 paired careers. |
| **Character pool approved:** any character in any part; with rights on, other studios' characters are locked; New Game can turn rights off. | Owner's decisions. The first half comes before contracts because it needs none. |
| **Rights and public domain plan approved** in stages R1 to R8 (`docs/proposals/rights.md`): starting the shoot saves rights at a deadline (packs can change it), a film already shooting can be finished if they lapse, heirs' claims are left to What If. | Owner's decisions. The build order doesn't change, and each stage that touches money is measured and shown first. |
| **If you play as an actor or director, rivals can't hire you.** Logo A (front of house marquee). The player character plan is approved, to be built after people records. | Owner's decisions. |
| **Planned slates approved** (2008 to 2010), with posters in a private pack and a films-at-once limit that grows with studio size. Order: box office fix, slates, player character. | Owner's decisions after playing the 2008 mod. |
| **Players never see names from the data files** (`leakRisk`, `action_hero`, beat categories). The screens walk fails if one shows up outside an editor id. | Owner's playtest. |
| **Booking the story: plan approved.** Six segments, beats that name characters, about 110 beats as data, facts that carry over. S1 to S3 come before the player character. Choices move quality by at most about 8 points either way, an untouched script gives today's numbers, and the measurements are shown before it is switched on. Good combinations are hidden until found, with a few obvious ones known. Stars refusing choices comes with morale and contracts. | Owner: booking felt thin with eight beats. |
| Old grosses compare at today's **ticket prices**, not consumer prices, and the screen says so. Imported totals count a film's first run only. | Ticket prices rose faster than other prices, so the figures look high; reissue money made them wrong as well. |
| **Colours: "premiere night"** (near-black, gold, theater red), replacing navy and yellow. Losses are orange and bold, because red is the heading colour; the selected row is bronze for the same reason. Every colour is a token at the top of `app.css`. | Owner's pick from three schemes on real screens, on condition that losses stand out. |
| **Television approved**, after contracts: you sell shows to networks. Owning a network or streaming service comes later. Shows and films share characters, and each affects the next. | Owner's decision; was a version three idea. |
| **No fee rise for the 2008 mod for now.** | Owner's decision: the box office fix lowers the margin by itself, and its measurements come first. |
| **Opening-led box office, for the 2008 mod only** (`universe.boxOffice: "opening_led"`, settings in `boxOffice.openingLed`), with star fees up to 40% lower in the mod's data. Over 300 paired ten-year games the simple bot's margin went 68% → 33% (base game about 28%), profitable years 82% → 69%; the beginner bot is fired in 27% of careers (limit 34%). | Openings were far below real ones. The base game keeps its rules: from 2005 the change cost it 5 points of margin. |
| **Films already made when you start cost half** (`plannedFilms.own.madeShare`). They keep their full cost on the film's own results. | A real slate's biggest studio lost most of its cash on films it never chose: ahead in 19 of 24 four-year games at half price, 8 of 24 at full. |
| **Distributor's cut of 8%** of all income (`boxOffice.distributorCut`) for companies whose films another studio releases. | Tested at 8, 12 and 15%; the higher two about doubled the games that end early. |
| **Known issue, to revisit:** in the opening-led rules the most expensive dramas ($50M and up) open at about twice the real figure ($10.2M against $5.0M). | Only 13 real films to fit, several of them big flops, and pushing further makes ordinary dramas too weak. |
| **"Cast the rest" has four styles:** Balanced (default), Stars, Rising talent, Character actors. The budget is a ceiling: a style spends what the parts are worth to it. Small parts avoid anyone above a draw of 60, and asking again brings new faces. The balance bots keep the old picker, so no measurement moves. | Owner's playtest: it always spent everything and leaned on big names. |
| **The 2008 mod gets seven producing companies**, as part of the planned slates. Shared films stay with the releasing studio and name the partner, except for companies that own their franchises. A financing partner gets its shared films only in a game where you play it. The releasing studio's cut is shown to the owner before it is added; real co-financing waits until after contracts. | Owner's decision; docs/proposals/real-slate.md. |
| **Replacement universes write about people in a neutral voice** unless the pack asks for the full one. Rules and numbers are the same; only the words differ. | Owner's rule: no invented scandals or crimes about real people, and no made-up quotes. |
| **What If approved:** later films up to today are possible projects, never forced; real results feed only the comparison screen, hidden until their date passes; scenarios may change films finished before the start. | Owner's answers. Details: `docs/proposals/what-if.md`. |
| **Planned films live in `planned_films.json`**, switched off until measured. A planned film rolls its results from its own dice and uses its lead's fame as the game opened. | One film never changes another's results, and the calendar stays the same when a save is reloaded. |
| **Your own planned films:** ones opening soon are inherited finished and paid from starting cash; later ones are projects. People who aren't in the people files are tied to their film (`attachedTo`). Shelving a film loses what was spent. | The slate isn't free money, and the hiring pool and its prices don't move. |
| **Planned films changing hands:** rivals pick up what you let go; a few of theirs open to bids with three offer levels; invented scripts stay off the desk while the slate lasts. | Scripts offered to you should be the universe's own films (owner). Every answer is fixed by the seed, so reloading doesn't help. |
| **Posters and logos come in a private art pack** (`npm run import:posters`), matched by record id, with the drawn poster and coloured name as fallbacks. A planned film's poster goes once it is retitled or its lead recast. | Most posters are copyrighted: they stay on the owner's PC, marked "NOT FREE", and the importer refuses to write into a repository. |
| **Logos follow the calendar** (`logos` on a studio, or `<key>.from-2020-08.png` in an art pack). The private `studios.json` names the files. | Owner: studios should have the logo they had in January 2008, and change as years pass. |
| **Scenarios are saved as whole changed films** laid over the pack, and a finished film is only rerolled for a new lead or director. | The rest of the game needs no special cases, a save outlives its mod, and swapping a small part shouldn't turn a hit into a flop. |
| **Rivals' changes of mind are worked out once, at the start**, from the save's seed (`engine/play/drift.ts`), and stored as changed films. The news breaks when each decision falls. | The calendar the player plans around stays true, a save always tells the same story, and drift at zero is the same game as before. |
| **Years count as planned only if the pack plans them.** A film moved into, or made in, a later year joins that year's generated releases. | Otherwise one stray film would have emptied a whole year's calendar. |
| **Real results sit outside the game's content** (`reality.json`), passed only to the timeline screen and hidden until their date. | Owner: for comparison only. A test plays the same game with and without them. |
| **Story booking, S1:** a script's story is drawn from its own id and saved only when changed. The 120 new moments are `storyOnly`: told, not scored. The eight older beats keep their effects and never appear in a script's own draft, so an untouched film is exactly today's. The Story step sits after Production and can be skipped. | Measurements come before anything new moves a score (S2). |
| **The outlook only knows what the studio knows** (`engine/play/outlook.ts`): the readers' grade, cast, campaign and calendar, never the script's hidden quality. It rolls its own dice and changes nothing. Ranges hold eight films in ten, fitted to 1,987 played films (`pipeline.outlook`). | A break-even screen that peeked would give hidden stats away. Checked: films shown as 70% likely to make money did so 70 to 72% of the time. |
| **Working mode until January 3:** keep going down the approved queue without waiting between stages; stop only for economy changes and decisions that are hard to undo. Open questions are kept in `docs/questions.md`. | Owner's instruction. |
| **Story scoring (S2), built and switched off:** a booked story is worth the difference between it and the script's own, scored with the same luck, so an untouched script is worth exactly nothing. Limit 8 points either way; `scale` 0.5. | On 400 single films a random story averaged 0.0 points and a careful one +3.6 (1985) and +4.2 (2005). At full scale care was worth +5.8, too close to a must. |
| **The forecast on the Story step uses only what the studio could know:** no luck, and only combinations everybody knows or this studio has found. | Otherwise finding them would be pointless. |
| **Producers and executives are one record type with no numbers that count** (`executives.json`), and a film's `producers` sit apart from its credits. | People move between the jobs, and nothing about fees, bookings or quality can change by adding them. |
| **The player character is stored in the save** (`play.player`), photo included, with its own dice for headlines. If you play as an actor or director, they leave the market. | A save outlives the pack or picture file, and a game with a character is the same game to the dollar unless you take someone off the market. |
| **A chosen character is only a name on a part** (`characterId` on the cast slot). The part's tier, place in the story and dice stay the script's own, so a film's result is identical with or without one, and a test holds it to that. | Popularity and crossover effects need their own approval. |
| **A character dies only in a story the player booked**, never in an untouched draft. Profiles and popularity are worked out from the credits; the save keeps only made characters and what happened to them. | Nobody loses a character to a draft they didn't read. |
| **Rights dates are worked out from the pack each time;** the save keeps only the year each grant was last used. Memos and headlines have their own ids and dice. | Money and films are identical with rights on, off or frozen, and a test holds it to that. |
| **A greenlit film that isn't shooting when its rights lapse keeps going** with the script's own character, instead of being stopped as the plan said. | Stopping it would have cost money already spent, which is an economy change. |
| **Only a story the player booked leaves facts** (`engine/play/canon.ts`): relationships and promises, between characters from the pool. Untouched drafts leave none. | Nobody is held to a story they never chose, and every game without booking stays identical. |
| **A dead character needs a return beat to be cast again.** Return beats are `byHand`: no draft, quick fill or director ever picks one. | A resurrection should be a decision. |
| Steamworks itself comes after version one. | Achievements, cloud saves and Workshop need the desktop app first. |

## Who plays whom (W4)

- Fans react when a pool character is cast (fit on paper, type, age, and how much they liked the last person in the part) and again after
  the film. They remember the verdict, not the first reaction. Headlines and notes only: the effect on the opening is off
  (`characters.fans.enabled`) until measured and approved.
- The hidden match replaces part of today's luck instead of adding to it. Off (`casting.match.enabled`) until measured and approved.
- An untouched script never brings back a dead character: the first moment they are in has to be the one that brings them back.

## Contracts, step 1

- Off (`contracts.enabled`) until measured over 300 paired games and approved. Film by film hiring stays exactly as it was.
- A deal's price already contains half of where the person's fee is heading, so signing is no free discount.
- The number of rounds they'll talk for depends on their hidden ego, so the screen never shows it.
- Renewing moves the films still owed into the new deal, so renewing never costs a payout.

## Contracts, steps 2 and 3

- Rivals sign the people they keep using (`contracts.rivals`), each January. Borrowing one adds 20% to their fee; their own studio casts them first. Off by its own switch.
- In our deal's last quarter a rival may make an offer. Unanswered means they go, and we owe nothing for films we didn't make.
- After a hit someone may ask for more, once a deal. Saying no is allowed and raises their next asking price.
- Replacing someone (`contracts.replace`) is possible until the wrap. It costs the settlement, the new fee, scenes shot again and weeks. There is no
  hidden quality penalty: the film is as good as its new people make it.
- Whoever is replaced remembers it as a grudge. An actor back in a part fans liked them in gets a warmer first reaction.

## Television, step T1

- Off (`tv.enabled`) until measured over 300 paired games and approved. A studio that makes no shows plays identically with it on (tested).
- You carry the gap between an episode's cost and the network's fee. The payoff is sales abroad each season and reruns from 88 episodes.
- A showrunner's skill is rolled in every save and seen only after they have run a show for you. It is never read from who they are.
- Known faces charge extra for television, so film stars rarely pay for themselves in a show.
- A show turned down or cancelled can be offered to one other network, once.
- Shows have their own lines in the books and count in the year's profit.

## Television step T2: stories that cross between shows and films (built, off)

- **One timeline** (`engine/play/links.ts`): every film and season with a pool character in it. A regular can play a pool character, and a
  character can be in one running show at a time.
- **Up to four big moments a season:** a guest from our films, a crossover week between two of our shows, a death, a cliffhanger, or a lead-in to
  a film. A death on television counts in films too. A cliffhanger is a promise to audiences, kept by the next season or a film.
- **What carries over:** how well liked the last title with the same people was, how many saw it and how long ago. For a film it is worth at
  most 10 hype points either way, for a premiere at most 15% of its viewers. The player chooses how much a film leans on it (homework).
- **The effect is off** (`tv.links.enabled`), as is television itself, until the owner has seen it measured. It replaces the character pool's
  separate popularity and crossover step. The estimates, the hype meter and opening night read the same stored figure.

## Television step T4: shows from data (built, comes on with television)

- **A pack can list shows** (`shows.json`): running at the start, or due later. Only the facts are fixed; how a show does is rolled per save.
- **The importer writes networks and shows into the private mod.** Running shows are read as their articles stood when the game opens, so nobody
  is billed who joined later or had already left. Children's, reality, talk and other unscripted shows are left out.
- **Companies outside the studios list stay independent**, never credited to a studio by guess. `networks.json` in the importer folder places them.
- **Your studio's own shows are yours**: running ones up to your limit, later ones offered first.

## Television step T3: rivals' shows (built, comes on with television)

- **Rivals' shows are worked out from the save's seed, never stored.** They cost no space, work in old saves, and their past can't change.
- **Information only.** They book nobody, move no money and take no viewers from your shows, so films play exactly the same with them on or
  off (tested). Letting them compete for actors, slots or viewers would change the economy and needs the owner.
- They follow your shows' rules for viewers, renewals and early axes. Each network keeps its size; the lead is a working actor, never a star.
- The chart shows the week's new episodes, and the season's averages when few shows are new. Networks that keep figures secret aren't in it.
- May is one table of what each broadcast network kept, dropped and ordered. Cable and premium decide show by show.

## What If step W6: shows (built, off with television)

- **Film to show:** any film script we hold can be shot as a pilot instead. Its hidden quality goes with it, and it stops being a film. For a
  planned film this is logged as one of the big differences.
- **Show to film:** once a show has aired we can order its film, once. It is an ordinary commissioned script at the ordinary price.
- **New showrunner:** settling costs half an episode. The change counts from the next season, by the difference in what they are worth.
- **Revival:** a dead show can be offered to one network, once, within ten years, for three quarters of an episode. Regulars who aren't free are gone, and
  each one missed costs quality. The network decides as for any renewal.

## Film limit under changed history (fault fixed)

- A studio's film limit comes from the years its pack's slate covers. When a rival made a later "possible" film, those years were counted too
  and the limit fell. It now uses the pack's own years only. Nothing that is switched on was affected.

## What If step W7: universes of our own (built; information only for now)

- **Join or split:** any worlds we hold the rights to can be joined under a name, or taken out of the universe they came in. Both are logged as
  big differences. A pack's universes are the starting position (`engine/play/shared.ts`).
- **Phases** are a plan of titles and years. An entry can be tied to a real film or show and then follows it. Nothing is ever forced.
- **Kill or save off screen:** a character can be announced dead or alive without a film to tell it. It stands as a broken promise, so it will cost
  hype once the owner approves promises (`story.promises.enabled`).
- **What it does later:** another title from the same universe with nobody in common carries over 40% of what the same people would. That is part of
  the links effect, which is off (`tv.links.enabled`).
- The Universe page is there without television too.

## Rights stage R3: buying (built, off)

- **What can be bought:** a license for 1 to 3 films within 1 to 8 years, or a work outright, from holders who aren't studios. Protective holders
  never sell outright. A film counts when it is greenlit, and a film greenlit under a paid license can always be finished.
- **Holders** keep a view of us from 0 to 100: fans pleased, money made, films never made. Temperament decides what counts. It moves the price up
  to 25% either way, and below 15 they won't deal.
- **A known character** multiplies the opening (character-pool.md, section 5). Added while building: `tired`, so the same hero in every film sells
  less each time. Not in the approved plan; the owner decides with the measurements.
- **Left for later stages:** options (R4), a share of the gross, creative approval and loans (R5), studios' own works (R4).

## Rights stage R4: rivals (built, off)

- **They license** open works in the genres they are known for, up to two at once for a major and one for the others.
- **Bids:** a work at 60 or more in popularity can draw up to three rivals. Bids are sealed, theirs fall around the asking price, and we see who, not how much.
- **Their own works:** no loan for five years after a hit. After a flop or two idle years the price falls.
- **Ours:** a rival can ask to make one film from it. We keep using it ourselves.
- **Their films carry the characters,** so a rival's film moves a character's popularity for everyone. In a license's last year any film will do.
- Rivals' fees aren't taken from any budget, because rivals have no accounts in the game.

## Rights stage R5: loans and shared deals (built, off)

- **Loan:** one character, one film, a supporting part or less. It costs about a third of a license.
- **Shared deal:** works a rival holds can be used by both of us. Cheaper up front, but the partner takes 10% of what each film earns.
- **Release-only rights:** when another studio alone may release a work, it takes 8% of a film led by one of its characters. A guest part costs nothing.
- Cuts come off one after the other, never more than half in all. They show in the forecast before greenlight and on the results.
- What we already own or hold through the pack stays free to use.

## Rights stage R6: public domain audiences (built, off)

- **Curiosity** helps the first free version most and halves with each one after, for two years. Rivals' versions count too.
- **Tone:** a genre the work was never in angers its fans, more the better loved it is, and pleases the new genre's fans.
- **The owner's last film** is the yardstick: a loved one hurts free versions, a stale one helps them.
- **The official one:** the owner can pay for that label once the work is public. It is worth more when people like their recent films.
- **Rivals:** mostly small studios, mostly in the first years, horror whatever the work was, and never more than four in two years.
- Not built: trademark letters, and free characters turning up in scripts on the desk.

## What If W8, first half: who owns a work

- **A scenario can give a work to another studio or holder.** Its characters go with it; licenses others hold run on. No money changes hands.
- **Sales** are part of rivals' rights deals, so they are off until measured: a rival may offer to own a work of ours, and another studio sells us
  one of its own only after a flop or two idle years.
- The save keeps the owner, and History lists the change.
- Whole studios can't be bought yet: proposal in `docs/proposals/what-if.md`.

## Release patterns, stage F1 (built, off)

- **Three ways to open:** wide (today), a few cities first, or limited. Chosen on the campaign screen.
- **The first cities play before the booked date,** not after it, so the booked weekend stays the main event and the reviews arrive while there is still a choice.
- **The choice:** go wide, stay small or stop. Left alone, the distribution desk decides, so simming ahead never leaves a film stuck.
- **Reviews replace names:** from a few cities, scores above 72 earn more than a wide opening would and lower ones less; stars and spectacle count for less.
- **The reviews are the real ones,** the same the film would have had opening wide. The luck is the same too.
- With every film wide, a game is identical to one with the system off (tested).

## Release patterns, stage F2: festivals (built, off)

- **Four fictional festivals** in `festivals.json`. They belong to the universe, so a replacement mod shows none until it brings its own.
- **A premiere publishes the real reviews early.** They are the ones the film would have had anyway.
- **Being passed over costs only the fee,** and the reviews stay secret.
- **A prize is honor:** three legacy points, a little talk, a line on the results. Rivals' wins are news only.
- **One festival at a time.** A film passed over can try another.

## Release patterns, stage F3: overseas timing and holding screens (built, off)

- **Overseas later** is one choice (six weeks), not a calendar of countries. It moves only the overseas gross and when its money arrives.
- **Holding screens** is a tick box that stays on until you untick it, so it doesn't add a click every week. The price and the return are shown.
- With neither chosen, a game is identical to one with the system off (tested).

## Deeper production, P1: the report from the set (on, information only)

- **A line a week** for each film shooting: day, days lost, money against plan, mood, and a remark from the set.
- **The mood uses only what the studio knows:** problems that have already happened and traits already learned. It never hints at hidden traits or what is coming.
- A remark never repeats within a shoot.

## Deeper production, P2: working on a script (built, off)

- **Only for scripts we hold.** Otherwise every script on the desk could be checked before buying.
- **Reader's notes** give a much sharper grade for the same draft. **A rewrite** pulls the hidden quality toward 60, with luck: weak scripts usually gain, strong ones usually lose. At most two, the second doing less.
- The old draft is gone: there is no going back to it.
- The cost is added to the script's price, so a film's profit counts it.

## Deeper production, P3 and P4: before the shoot, and the edit (built, off)

- **Before the shoot:** location, effects (only for genres with spectacle) and rehearsal. Each has a usual way that is exactly today's film. The money goes on top of the budget and doesn't count as a bigger film.
- **The trouble they bring uses its own dice,** so a film's other problems are the same whichever way it is shot.
- **Rehearsal gives one quality point as well as a steadier cast.** Without it a measured 3,600 films showed no gain at all unless someone was cast against type.
- **The edit** opens after the test screening and locks a week before the opening, or once anyone has seen the film (a festival, first cities).
- **The director's cut** moves critics by the director's vision and cools audiences a little. **The studio's cut** does the reverse of a good one, and that director refuses us for a year and a half: a real cost that needs no new fee formula.
- **Trimming** only offers a milder rating that cuts alone can reach. If a story moment sets the rating, it isn't offered.

## Co-financing (built, off)

- **A share pays its part of the planned cost and takes its part of the income.** Overruns stay with the studio making the film.
- **Partners read the player's own outlook with an error,** so they never know the hidden quality.
- **Rivals' offers are mostly bad bets.** Tried on about 1,750 offers from 1985 and 2005: all of them together return 71 to 81 cents on the dollar. Only the few where
  the trade expects far more than the price come out ahead. A first pricing returned 1.41 on hopeful films and was too generous.
- **Nothing else in the game moves:** a shared film has the same reviews, gross and people as one made alone (a test holds this).

## Scenario editor, database editor and options

- **Scenarios are made in the database editor and saved in the same kind of mod** as every other edit, so there is one format to share. The preview uses the game's own
  words for the change, and problems use the pack checker's.
- **The editor covers five more record types:** rights holders, franchises, critics, gossip sources and scenarios. "Check my mod" lists only problems the mod itself causes.
  "Where is it used?" finds every record that mentions one. Finished films (facts, results, cast) and critics' own review lines are edited there too. Awards wait for a format.
- **Bug fixed: "Sim until something needs me" ran past trouble on set and test screenings.** Options had no entry for those items, so the default answer was always taken.
  A test now fails if any kind of item that asks for attention can't stop the sim. The balance bots never used that button, so no measurement changes.
- **Small trouble can be left to the line producer:** the player sets a cost, and only trouble whose dearest answer is below it goes by without stopping.

## The first-film guide (step 9)

- **A line, not a lesson.** The guide is one strip under the top bar with the next thing to do, a button that goes there and an
  outline round what it means. It never blocks a click, and it is worked out from the save and the page, not from a script, so
  it can't fall out of step. It ends by itself after the first film's results. No engine or economy effect.
- **Generated words are corrected after the dice, never by rolling again,** so a wording fix can't change how a game plays out.
- **Script grades sort by grade.** They were sorted alphabetically (A, A+, A-), so agents brought people for the second best
  script, and the "best script" memos could name it.
- **Generated posters print only what the game knows.** They used to credit a fixed invented composer and producer, and some carried an
  invented rave, in every universe. A film with no known names shows a silhouette, not an invented face.
- **The app icon** is the marquee with a star and no letters, so a change of title doesn't touch it (`ui/public/icon.svg`, `build/icon.png`).

## Awards season (A1 and A2)

- **Owner: "Yes, build the first two awards stages. Yes, real award names in the 2008 mod only, never in the public repo."** The base pack has two
  invented bodies. Real ones come from a private `Importer/awards.json`; the importer's code names none.
- **Information only.** Awards read films and people and change neither money, quality nor fame. They use their own dice and memo ids, and a
  test plays the same game with and without them: same cash, same films, same hidden stats learned. Seasons and winners go in the save.
- **The past is worked out, not written.** Years before the game get winners from the pack's own films by the same rule. Never for a real body.
- **The industry's night is in spring, the critics' in December.** A film opening after the critics vote waits for next year's list.
- **One film takes at most two places in a category,** or a big ensemble fills the supporting lists by itself.
- **40% of the race is settled on the night.** With an even spread the favourite stood at 100% that morning, which spoiled the envelope.
- **The first night doesn't take the screen.** It is for films made before you arrived, in your second week; its memo offers it. Later ones open
  by themselves when a film of yours is up.
- **Gossip about a race is a rumor like any other:** right as often as its source usually is, and settled on the night.
- **Agnes Thorley’s bio** called them a "zero-time winner"; the worked-out past gives them seven wins, so the bio changed, as before with stats.
- **The awards goal is off.** It changes which goals the board proposes, and so confidence and firing.
- **A strong studio wins a lot.** Measured numbers and the open choice are in docs/questions.md, question 16.

## Television and contracts switched on

- **Owner: "Yes to all three: television on, contracts on for me and rivals, and awards voters tire of recent winners."** Measured first over 300
  paired games each (docs/questions.md, questions 6 and 7).
- With all of them switched off, the same seeds still give the same games to the dollar, so nothing else moved.
- **Voters' fatigue** is 1.5 points per recent award there, fading over three years, 12 at most, for every studio. Last year alone barely showed.
- Links between shows and films, buying rights and the other built systems stay off until each is measured and approved.

## 2008 playtest: casting, awards and reruns (information only, no money formula changed)

- **"Cast the rest" judges a name by price as well as fame.** Someone little known but very dear was slipping into small parts. The standing limits are in `casting.fill.standing`.
- **Voters are 15 points cooler on animation** in the general categories, which makes a nomination there very rare. The animated film prize is untouched.
- **The Shows screen shows expected rerun money** beside the loss on each episode, from the same rule that pays it.
- **Waiting for the owner:** star fees counting toward a film's size, and big names refusing or charging more for small parts (docs/questions.md, 17). Both built, off.

## Rivals' prestige films, and voters who weigh the film more: on (owner)

- About five rival films a year get reviews around 84 and first call on good directors and fitting leads (`boxOffice.rivalPrestige`, chance 0.05 a film).
- Awards for people go 35% by how good they are at the part and 65% by how the film was received (`awards.performance`, was 0.65).
- **Why:** a strong studio won 7.8 awards a year out of 20. With both it wins 5.5. Cost, accepted: about 4 points of margin at a major (300 paired games).

## Story choices count toward quality, at half strength (owner)

- `story.score.enabled` true, `scale` 0.25 (0.5 was full strength), in the base game and the 2008 mod.
- **Why half:** at full strength careful booking lifted the margin by 10 to 15 points; at half, 29 to 37% from 1985, 3 to 9% from 2005, 34 to 38% in the 2008 mod (300 paired games each).
- The script's own story is worth exactly 0, so skipping the Story screen plays as before.
- Fans' reaction to kept and broken promises (`story.promises.enabled`) stays off.

## Lengths of films and seasons: approved, in three steps (owner)

- Film length, then episodes per season, then renewals (`docs/proposals/lengths.md`). Everything that moves money stays off until the owner has seen its test.
- **A network's "no" never costs the show:** its number, or another network.
- **New broadcast shows start with 13 episodes and a possible back nine,** if the test is good.
- **Real running times in the 2008 mod,** read by the importer from articles it already saves. Never in this repo, never estimated.

## Asking for episodes and the renewal rules: on (owner)

- `tv.asks`, `tv.backNine`, `tv.farewell` and `tv.twoSeasons` are on in the base game and the 2008 mod. 300 paired games per studio: no change in total profit beyond the noise.
- **Rivals' shows live by the same renewal rules** (`tv.rivals.renewals`): 13 first, two seasons at once, a short goodbye, which the makers always accept.
  They have their own dice. A save begun before this keeps the past it had; its rivals follow the rules from the next year (`rivalRenewals` in the save).

## Fan casting and the board's rerun rule

- **Film length ON** (`length.enabled`), base game and 2008 mod (owner). Following the forecast is worth nothing either way; picking blindly costs about $85M over ten years from 1985.
- **Film size by star fees stays OFF** (`boxOffice.openingLed.countFees`, owner): openings grow, but an already rich Warner gets richer.
- **Fan casting approved** (`docs/proposals/fan-casting.md`): the information-only part is built once film length is settled. Films only at first.
- **Being the fans' favorite does not raise anyone's fee for now:** a second money effect would hide the first in the test.
- **No money effect from fan casting until the owner has seen the test.**
- **The board does not count rerun money when it is sold** (`board.rerunsWhenSold` stays off). Over 300 careers at each of two small studios it saved nobody
  on balance, and it made losing years look profitable.

## Six switches, and what stays off in the 2008 mod (owner)

- **On in the base game only:** co-financing, deeper production (script work, choices before the shoot, the edit), festivals, what a known character sells
  (`characters.pull.strength` 0.15, and less for a character seen too often) and buying rights at the planned price. Each was measured over 300 or more paired games in the base game
  and not in the mod. `universes.systems` in `config/balance.json` keeps them off in any replacement universe that doesn't list them in `universe.systems`.
- **On in both:** rivals that release through a bigger studio make about as many films as before the game, and rivals prefer a director who suits the genre.
- **Scarce stars, new Hard games in the 2008 mod only:** fame and director skill above 50 count half, actors' fees are 40% lower. A save remembers it as `stars` in its difficulty,
  so games begun earlier keep the stars they had. Custom settings can pick either.
- **Shared characters between shows and films (`tv.links`) stay off** until their test is done.
- **Two bugs fixed along the way:** the weeks below zero that end a Hard game must run on without a break, as approved; they were adding up over the whole game. And on Easy, Hard and
  Custom some settings (rival releases, event chances, scandals) counted twice in weeks when somebody's fame changed.
- **All of it together, measured** (paired ten-year games, with everything above against none of it; ± is the 95% range):

  | Studio and player | Games | Margin | Ten-year profit | Ended early |
  |---|---|---|---|---|
  | Ninth Circle, careless beginner | 300 | 1.5% → 0.3% | −$20M ±17 | 17 → 22 |
  | Ninth Circle, good player | 300 | 20.8% → 25.6% | +$116M ±53 | 2 → 0 |
  | Sable & Finch, careless beginner | 300 | 6.5% → 3.4% | −$43M ±19 | 22 → 32 |
  | Sable & Finch, good player | 300 | 23.6% → 26.8% | +$34M ±40 | 9 → 0 |
  | 2008 mod, largest studio, Normal, beginner | 150 | 24.4% → 26.4% | +$218M ±288 | 0 → 0 |
  | 2008 mod, largest studio, Normal, good player | 150 | 41.3% → 42.3% | +$110M ±312 | 0 → 0 |
  | 2008 mod, smaller studio, Hard, beginner | 150 | −1.5% → −4.6% | −$31M ±36 | 87 → 101 |
  | 2008 mod, smaller studio, Hard, good player | 150 | 4.3% → 1.7% | −$39M ±62 | 83 → 83 |

  The base game's beginner uses the new choices by coin flip, so it stands for a careless player. Gossip was off in these games.

## Scripts about known characters (owner request, top priority)

- **Commissions can be about somebody:** one character or up to six, as a solo film, sequel, reboot, team up or crossover, with our own title. The film rights are needed to order it. The script is as good or bad as any other;
  what changes is who is in it. The characters arrive already in their parts.
- **Rights are bought from the same page.** A right can be marked as not exclusive (`exclusive: false`): the holder still licenses the work to others. When we get the film rights, rivals' planned films of that work that
  haven't started shooting stop.
- **Rush orders** (`scriptSupply.commission.rush`): half the time for 1.75 times the fee, or for the same fee and 8 points off the script's hidden quality. Only when asked for, so nothing changes for a game that doesn't.
- **An order is confirmed on screen**, with the cost and the date, and by a memo; it is listed by title until it arrives.
- **Casting shows who played the character last**, with a button to hire them again.
- **A pack can switch on systems that are off in the base game** (`universes.extra`): shared characters, the rights market and its own planned films. The base game is unchanged.
- **2008 mod:** known characters, rights and shared characters are on (owner approved). Who holds what is a private settings file; the importer works out films, past players and popularity.
- **Its planned films are on too** (`planned_films`), because the owner asked for a studio's real films as projects to greenlight. It is by far the biggest change to money: see docs/questions.md, 24.
- **Rivals also deal in rights there** (`rights_market`). My choice, so that there is somebody to deal with; off in the base game.
- **More people:** 640 actors and 75 directors at the start, up from 500 and 61. Nobody under 19 in the first year.
- **"Cast the rest" reads the name of a part:** "Mrs. Hale" goes to a woman, "Mr. Hale" to a man. It changes who is suggested in the base game as well.

## Playtest of April 2009: links, deaths, awards, lists (owner)

- **Rival films no longer borrow a franchise.** A rival opening used to be given any character its studio held that fitted the genre. Now a rival film only carries a
  character when it is really about them, and older saves are untangled when loaded.
- **Death counts.** People with a known date of death can't be hired after it (this replaces the earlier "real deaths are not forced"). What they finished still opens.
- **Real winners before the start**, where the pack has them. From then on, voters also weigh the director's and cast's standing, the studio and the scale of the film,
  so a well-reviewed small thriller no longer sweeps. Concert films and documentaries are kept off the slate. Awards still move no money.
- **"Cast the rest" sees the chosen character**: age, type and whether the actor is already known as somebody else.
- **No list is cut short.** Long lists load as you scroll.
- **Second drafts for commissions: built, off.** A commissioned script is one draw, with no net, unlike the desk. Off until the owner has seen the money test.
- **Fan reaction on openings: still off,** being measured.
- The desktop window keeps drawing when another window covers it, and bars, photos and counting numbers no longer wait for an animation.
- **A film your studio can't afford at the start goes to the studio it was really made with**, not to a random one.
- **Opening night's forecast was checked and left alone**: over 333 films in the base game its range held 80% of the time and it said 70% would make money; 68% did.
- **Importer:** a film is dated by when it first came out, so old films shown again later are left out (history starts in 1980). Renamed pages are followed, so nobody loses their
  credits. Networks can carry the name and the first year they had (`called`, `from` in networks.json). 650 actors by default.
