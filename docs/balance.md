# Balancing STUDIO HEAD

`npm run balance` simulates thousands of films and hundreds of studio careers with no UI, then checks
the results against the design targets in `config/balance-targets.json`. Every number it uses lives in
`config/balance.json`; `--set section.key=value` tries a change without editing the file, and
`--config path/to/other.json` runs a whole alternative config. The report opens with a targets table
(how many of the design targets are met) and also writes `reports/summary.json` for comparing runs.

## What it runs

**1. Bot studios.** A bot runs a studio for 20 years from 1985, making every decision a player makes:
which script, which director and cast, budget, marketing, release week and story beats. Bots see only
what a player sees (coverage grades, visible stats, fees, the release calendar), never hidden numbers.

| Bot | How it plays |
|---|---|
| Random | Takes the first script it can afford, any director, any three actors, a random budget (0.4–2× what the script needs), random marketing, any week, random story beats. |
| Competent | Reads 5 scripts and buys the best coverage for the money (it won't take anything graded below D). Hires the strongest director and the best-fitting cast, weighing star power and price. Budgets what the script needs, typical marketing, picks the best season out of a few dates, books 2 sensible beats. Never bets more than 40% of its cash on one film; when nothing fits, makes the cheapest film it can afford. |
| Expert | Reads 6 scripts and passes on anything graded below C. Weighs talent against price, spends more on spectacle when the script is strong, scales marketing to its confidence, reads the release calendar to dodge crowded weekends, books the beats its director can pull off. Never bets more than 30% of its cash on one film. |

Money moves on the dates it really would: production and fees at greenlight, marketing a few weeks
before release, theatrical rentals 8 weeks after release, home video and TV about 30 weeks after.
Studios pay yearly running costs (offices, staff, a distribution arm), more for bigger studios.
A studio is **broke** when it makes no film for a whole year (in practice: it couldn't afford one).

Three studio sizes are tested: a test indie ($50M, 3 films a year, weak distribution), Ninth Circle
(mini-major, $80M, 5 a year) and Silver Harbor (major, $220M, 8 a year). The indie is a stand-in
until the full studio list arrives in step 7.

**2. Late start years.** The competent bot at the reference studio, starting in 1975, 1985, 1995,
2005 and 2015, 10 years and at least 40 careers each. It shows margins (all profit ÷ all cost,
running costs included), bankruptcies and how much home video and TV carry.

**3. Genre risk.** The competent bots' films by genre: loss rate, ROI spread, how often each genre
hits big or smashes, and its best 1%. Spectacle (action, sci-fi, fantasy) should be high risk and
high reward; drama and horror the safe, low-ceiling choice.

**4. The film market.** Thousands of plausible films from sensible-but-varied studios, broken down
by genre, budget, star power, era and rating, in 1985 dollars so eras compare fairly.

## Talent

The base pack's 20 actors and 3 directors are far too few for a 20-year career, so the report
uses a generated pool instead (250 actors and 30 directors at the start, plus about 12 newcomers a
year). The pack's own people are left out of the report: they're hand-made to be in their prime in
1985 and old by 2015, which would make later start years look worse than the economy really is.
The generator (`engine/world/talent.ts`) will also bring new faces into the industry in the real game.

## Reading the report

- **Film buckets** are by ROI (revenue ÷ total cost): loss under 1×, modest 1–1.5×, solid 1.5–2.5×,
  big 2.5–4×, smash 4× and up.
- **Profitable years** counts years with at least one release.
- **Losing streak p90**: 9 in 10 careers never had a longer run of losing years.
- **Swing** is the spread of a studio's yearly ROI. Bigger numbers mean bumpier years.
- **Yearly profit** is each career's average per year, in 1985 dollars, after running costs. Skill is
  compared on this (expert ÷ competent), not end cash, which swings wildly when a career barely profits.
- **Years per smash** = years ÷ smashes, per studio. Studio size sets it: more films, more chances.

## Economy levers

| Lever | What it does |
|---|---|
| `pitch.priceShare` | Scripts cost money, more for better coverage grades (a share of the budget the script needs). |
| `salary.skillWeight`, `salary.experienceYears` | Actors are paid for acting skill as well as fame, but only once the business has seen it. Newcomers are priced on fame alone, so a brilliant unknown is cheap: the reason to shop around. |
| `salary.unprovenReputation`, `salary.directorExperienceYears` | The same for directors: a new director is priced as a journeyman until their record shows otherwise. |
| `salary.maxFee`, `salary.directorMaxFee` | How much the biggest stars and best directors cost. |
| `studioSim.overheadPerYear` | Yearly running costs by studio size. |
| `boxOffice.marketSize` | Tickets a film can sell per era (wide releases grew the audience per film). Sets the slope from generous early eras to tighter later ones. |
| `boxOffice.ancillaryShare` | Home video and TV by era. |
| `boxOffice.luckSigma` + genre `volatility` | How wild results are; spectacle genres are wilder. |
| `boxOffice.breakoutWeight` + genre `breakout` | Loved spectacle films break out far beyond their opening; loved dramas don't. |
| `talentMarket.enabled` | Experiment, off: in-demand people are often booked by other studios. |

**Comparing two versions in one process:** give each its own `db` object (`{ ...db }`). Rival films are cached per database and
save seed, so two versions that share one also share rival films calculated with whichever version ran first.
