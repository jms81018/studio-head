# Balancing STUDIO HEAD

`npm run balance` simulates thousands of films and hundreds of studio careers with no UI, then checks
the results against the design targets in `config/balance-targets.json`. Every number it uses lives in
`config/balance.json`; `--set section.key=value` tries a change without editing the file.

## What it runs

**1. Bot studios.** A bot runs a studio for 20 years from 1985, making every decision a player makes:
which script, which director and cast, budget, marketing, release week and story beats. Bots see only
what a player sees (coverage grades, visible stats, fees, the release calendar), never hidden numbers.

| Bot | How it plays |
|---|---|
| Random | Takes the first script it can afford, any director, any three actors, a random budget (0.4–2× what the script needs), random marketing, any week, random story beats. |
| Competent | Reads 5 scripts and buys the best coverage. Hires the strongest director and the best-fitting cast, with some weight on star power and a little on price. Budgets what the script needs, typical marketing, picks the best season out of a few dates, books 2 sensible beats. Never bets more than half its cash on one film. |
| Expert | Reads 10 scripts and passes on anything graded below C. Weighs talent against price, spends more on spectacle when the script is strong, scales marketing to its confidence, reads the release calendar to dodge crowded weekends, books the beats its director can pull off. Never bets more than 40% of its cash on one film. |

Money moves on the dates it really would: production and fees at greenlight, marketing a few weeks
before release, theatrical rentals 8 weeks after release, home video and TV about 30 weeks after.
A studio is **broke** when it can't afford a single film for a whole year.

Three studio sizes are tested: a test indie ($30M, 3 films a year), Ninth Circle (mini-major, $45M,
5 a year) and Silver Harbor (major, $120M, 8 a year).

**2. Late start years.** The competent bot at the reference studio, starting in 1975, 1985, 1995,
2005 and 2015, run for 10 years each. It shows margins and how much home video and TV carry.

**3. The film market.** Thousands of plausible films from sensible-but-varied studios, broken down
by genre, budget, star power, era and rating, in 1985 dollars so eras compare fairly.

## Talent

The base pack's 20 actors and 3 directors are far too few for a 20-year career, so the report
adds a generated pool (250 actors and 30 directors at the start, plus about 12 newcomers a year).
The generator (`engine/world/talent.ts`) will also bring new faces into the industry in the real game.

## Reading the report

- **Film buckets** are by ROI (revenue ÷ total cost): loss under 1×, modest 1–1.5×, solid 1.5–2.5×,
  big 2.5–4×, smash 4× and up.
- **Profitable years** counts years with at least one release.
- **Losing streak p90**: 9 in 10 careers never had a longer run of losing years.
- **Swing** is the spread of a studio's yearly ROI. Bigger numbers mean bumpier years.
- **End cash** is in 1985 dollars, as a multiple of starting cash.

## Experimental levers (all off)

These exist so their effect can be measured before deciding to use them. They change nothing until
switched on in `balance.json` (or with `--set` for one run).

| Lever | What it does |
|---|---|
| `pitch.priceShare` | Scripts cost money, more for better coverage grades (a share of the budget the script needs). |
| `salary.skillWeight` | Actors are paid for acting skill as well as fame. |
| `salary.maxFee`, `salary.directorMaxFee` | How much the biggest stars and best directors cost. |
| `studioSim.overheadPerYear` | Yearly running costs by studio size. |
| `talentMarket.enabled` | In-demand people are often booked by other studios. |
