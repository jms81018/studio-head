# Any start year from 1999 to 2026

Status: proposal only. Nothing is built. It replaces `other-start-years.md`. No real names appear here: the repo is public.

## In short

Today the importer writes one finished world for one January. Instead it would write **one dated dataset**, in which every fact carries the date it became true. New Game then
cuts out the world as it stood on January 1 of the year you pick. A fact with a later date can't get through the cut, so the same rule protects all 28 years.

- **Order:** 2008 first, rebuilt from the new dataset to prove it. Then 2005 to 2012, 1999 to 2004, 2013 to 2019, and 2020 to 2026.
- **Biggest job:** film rights, studio ownership and studio heads over 28 years. Open data covers them badly, so they need reading and sources.
- **Biggest risk:** the money. The mod's box office was fitted to 2008 only.
- **Thinnest years:** the last ones. A 2026 start has almost no real future left to draw on.

## How the dataset works

The importer collects dated facts and works out a rating for each person for every January they were active. When you start a game, a small piece of the engine:

1. takes facts dated before January 1 as history;
2. takes that January's ratings for people, characters and studios;
3. puts real films, debuts and shows dated later in a sealed drawer that only the calendar can open, and that no screen can read.

| Data | What is dated |
|---|---|
| People | Birth, first credit, retirement, death; jobs with start and end dates; ratings per January |
| Studios | Opened, closed, renamed, owner; size, cash and prestige per January; logo by date |
| Characters and works | Who held which right from when until when; popularity per January; every casting with its film's date |
| Films | Release date, takings by date, cast, winners by ceremony date |
| Television | Networks and services with opening and closing dates; shows with first and last season |
| Business | One set of curves by year, shared by every start |

## What each start would show

**People.** Age, fame, fee, skills, who has debuted, retired or died, and films so far. The formulas already work "as of" a year. New: running them for all 28.

**Studios.** The current file lists 25 for one year. All 28 years probably need 40 to 50, with mergers, buyouts, closures and changes of name. A studio that was a division belongs to its owner that year.

**Franchises and characters.** Rights become periods instead of one snapshot, including characters licensed to another studio. A part nobody has played by that January is open: no name, no "last played by", and no hint from the fans.

**Films.** Everything before the date is history. Later real films become planned projects, and only those that would plausibly have been in the works show at the start; the rest surface in time.

**Television, awards and records.** Whatever existed that January. Records are worked out from takings up to that day.

**Business.** See "The money".

## Keeping the future out

These are the leaks I found by looking at how the mod is built today:

| Leak | Fix |
|---|---|
| A film's lifetime takings include later re-releases | Use the first run where it is known; otherwise flag it |
| Films still in theaters on January 1 count with their full takings, which can set a record that hasn't happened yet | Count the weeks played, and let the rest play out in the game |
| Awards for the year before are handed out weeks **after** January 1 | Keep winners hidden until their night (question 1) |
| Critic and audience scores are today's | Can't be fully fixed: old scores aren't recorded. Kept, and flagged as today's |
| Photos are often taken years later | Prefer a photo dated near the start where one exists (question 6) |
| Later names of people, studios and films | Use the name in use on that date |
| Biographies and descriptions written with hindsight | Leave out anything that mentions a later year |
| The importer picks some people because they became famous later, and stores their promise as a hidden number | Never shown on any screen; the size of the promise is rolled per save, as now (question 2) |
| A known death date | Hidden until it happens |

## Where the data comes from, and what is missing

| Data | Source | Quality |
|---|---|---|
| People, credits, dates, awards | Wikidata | Good. Small credits are patchy |
| Cast order, budgets, takings, openings | Wikipedia film pages | Good for large films; many small ones lack a budget or opening |
| Television schedules, ratings, shows | Wikipedia season pages | Good for broadcast and cable. Streaming viewing figures are mostly missing |
| Character popularity | How many Wikipedia languages covered them that month | Starts only when Wikipedia does (2001), so **1999 to 2001 must be estimated** from their films |
| Studio owners and heads | Wikidata and company pages, read by date | Patchy. Checked by hand |
| **Film rights** | Articles, read one by one | **Not in any open database.** Each entry gets a source, or an "unsure" flag |
| Studio cash | Not public for most | Estimated from size and recent results, as now |
| Salaries | A few reported figures | Estimated from fame, as now |
| Ticket prices, DVD, overseas and China totals | Yearly industry figures quoted on Wikipedia | Good by year, thin by film |
| Logos and posters | Wikipedia | Good; some dated logos will be missing |

Estimates keep the present rule: a written formula, a flag in the data, and a line in the report. Nothing is filled in from memory.

## The money

The game already has curves by year for ticket prices, costs, home video, overseas and television, from 1970 to 2025. Four things are missing or tied to 2008. **None would be switched on before you have seen it measured.**

1. **Openings.** In 1999 films opened smaller and held longer; by 2019 the biggest opened far larger. The 2008 fit becomes a curve, fitted to real openings.
2. **Star fees and the distributor's cut** were also set for 2008 and need the same treatment.
3. **Streaming income for films.** The game has none, so from about 2015 a film has only shrinking home video and television. It needs a sale to a service.
4. **China.** It is inside "overseas" today. I'd add it as its own line, small before 2008, large in the 2010s, then smaller.

The closure of theaters in 2020 is a fifth, and your call (question 3).

## Stages you can play between

Each ends with a push, exact commands and a playable game.

| Stage | What you can play | What it needs |
|---|---|---|
| **1. One dataset, 2008 only** | The same 2008, now cut from the dated data | The cut, the leak checks, and 2008 matching the current mod except for listed fixes |
| **2. 2005 to 2012** | Eight starts | Studios, heads and rights for those years. The money is closest to what is already tuned |
| **3. 1999 to 2004** | Six more | Popularity estimates before 2001; openings curve; peak DVD |
| **4. 2013 to 2019** | Seven more | Streaming services as buyers, film income from streaming, China |
| **5. 2020 to 2026** | The last seven | Closed theaters, day-and-date releases, and what to do when real debuts run out |

Within a stage I'd fully check a few key years (2005, 2008, 2012; 1999, 2002; 2015, 2019; 2021, 2026) and run the automatic checks on every year.

## How each year is checked

**Automatically, on all 28 years:**

- the pack checker finds no errors, and a new game starts and plays a year without a crash;
- nothing visible is dated on or after January 1: films, credits, awards, records, castings, jobs, deaths, owners, logos, shows;
- everyone offered for work is alive, has debuted, hasn't retired and is an adult;
- every studio and network exists that day, and no right has two exclusive holders;
- no part shows an actor before the film that cast them;
- neighbouring years agree: age goes up by one, history only grows, and big jumps in fame or cash are listed for me to read;
- a "blindfold" test: delete everything dated later from the dataset, start the same year, and every screen must read the same.

**On the key years:** I read the top 40 actors, 20 directors, every studio, its head and the main rights against dated sources; compare openings and takings with real ones by genre and budget; and run
300 or more paired games at a large, a middle and a small studio.

The public repo gets the code and a small **made-up** dated dataset, so the checks run there too. The real 28-year run happens on the private data only.

## Size and speed

Measured today with the 2008 mod: 5.9 MB of data, 104 MB of photos, 0.4 seconds to load and start a game, and a save of about 57 KB compressed after five months. The rest are estimates:

| | Today | All 28 years |
|---|---|---|
| Data | 5.9 MB | 15 to 20 MB |
| People and films | About 1,300 and 4,800 | About 2,000 to 2,500 and 8,000 |
| Photos, without posters | 104 MB | 170 to 250 MB |
| Load and start | 0.4 s | About 1 s |
| Weekly speed, save size | | Unchanged: only the chosen year's world is loaded |

If stage 1 shows more than about two seconds to load, the dataset gets split by decade.

## How long it takes

- **Download:** a full build is limited by Wikipedia and Wikidata, not by your PC. The current one takes several hours the first time; this would hold about twice as much, so plan on one or two overnight runs. Later runs reuse it. I'd send you the finished data so you can skip it.
- **My work:** roughly one to three hours of writing and reading per stage. Stage 2 is the longest because of the rights and studio research.
- **Money tests:** about an hour of computer time per studio and change for 300 paired five-year games, so three to six hours per key year. These run in the background.
- Your usage limit may spread a stage over several days. Each step is saved, so nothing is lost.

## The current 2008 start and your saves

- The new data installs as a separate mod with its own name. The current 2008 mod stays in your folder untouched, so **every save you have keeps loading with it.**
- Once you're happy with the new 2008, the old one is hidden from New Game but still opens old saves. Old saves are not moved over: their people and films have already changed.
- New saves remember their start year. Your database edits are matched to people by the same source number, so they can be carried across.
- The base game doesn't change.

## Questions

1. **Last year's awards.** On January 1 the ceremonies for the year before haven't happened. Should the real winners be announced on the night, or should the race be open? *I'd use the real winners: those films are finished.*
2. **Future stars.** May the game contain people who really broke out later, unknown and with their promise hidden? *I'd say yes. Without them no newcomer would ever arrive.*
3. **2020.** Should theaters close in every game that reaches 2020, only in games that start in 2020 or later, or never? *I'd make it a New Game option, on for starts from 2020, off for earlier ones.*
4. **When real debuts run out** (about 2026), should the game invent newcomers from then on? *I'd say yes, clearly marked as invented, or late starts empty out.*
5. **Does 2005 to 2012 suit you as the first new block,** or do you want 1999 to 2004 first?
6. **Photos:** is a photo from the wrong decade better than a drawn portrait? *I'd say yes.*
