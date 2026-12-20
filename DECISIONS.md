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
| **Script supply approved:** 70% of submissions follow the studio's focus (a pack can set a hard focus), commissioning by genre and director for now, writers wait for talent scouting, a setting to turn off random submissions; the script quality distribution stays unchanged. | Owner's decision on docs/proposals/script-supply.md. |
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
| Steamworks itself comes after version one. | Achievements, cloud saves and Workshop need the desktop app first. |
