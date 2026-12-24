# Awards season

> **Status:** A1 and A2 are built and on; the board's awards goal is built and **off** (`awards.goals`) until the owner has seen it measured.
> A3 (campaigns and anything that moves money) and A4 (real past winners, editing awards in the game) are not built. It grows out of section 5 of
> [talent-life.md](talent-life.md).

**The feel:** one serious film you believed in, a campaign you couldn't quite afford, and an envelope. Most years you lose.

## 1. The year

| When | What | What you do |
|---|---|---|
| Autumn | The trades start naming favourites | Place your films: late releases are fresher in voters' minds |
| Early December | **The critics' circle** names its winners. No nominations, no ceremony | Learn which of your films is a contender |
| Mid December | Ballots go out | Choose what to campaign for, and how hard |
| Third week of January | **The industry's nominations:** five a category | Celebrate, or complain in the gossip column |
| January to March | The race: favourites move with campaigns, gossip and luck | Add money, or stop |
| Mid March | **The night** | Watch it one envelope at a time |

A film counts for the calendar year it opened in. The two bodies disagree on purpose: critics follow their own tastes, the
industry likes scale, late releases and people who are owed one.

## 2. Categories

Ten, the same for both bodies: picture, director, lead actress, lead actor, supporting actress, supporting actor, newcomer, script,
animated picture, and popular picture (what audiences loved). A pack can add, rename or drop categories, and say which years they
exist. Animated picture is only given in years with at least three to choose from.

## 3. How voters decide, in plain English

Rivals' films and yours are judged by exactly the same rule. For each category, every eligible film or person gets a score:

1. **The work, most of it.** For a film, what critics thought. For a person, a **performance score**: how well they suit the part and
   how good they are at what it asks, mixed with how the film was received. A great turn in a weak film can be nominated; it seldom wins.
2. **The body's taste.** Drama and true stories do well with the industry. Horror and broad comedy have to be exceptional.
3. **Timing.** A small plus for films from October to December.
4. **Being owed.** Each earlier nomination without a win adds a little, up to a cap. A recent win takes some away.
5. **The campaign** (industry only). It can lift a contender into the race and tip a close one. It can't save a poor film: the effect
   is small, and each further dollar does less.
6. **Luck.** Enough that the favourite wins about half to two thirds of the time.

Luck has its own dice, taken from the save's seed, so watching the season can't change how anything else in the game turns out.

**Targets to tune against,** before anything is shown: the favourite wins picture 50 to 65% of the time; a winner's critics' score averages
in the 80s; no studio wins picture more than about one year in four on average; a good player at a mid-sized studio is
nominated for something most years and wins picture about once in ten.

## 4. The night

The fight poster look already used for opening weekends: one category at a time, five faces or posters, the envelope, the winner large.
Your categories are marked. You can go straight to the results, or to your own categories only. The last screen is the
**fallout:** what you won, who thanked you, who didn't, snubs, and the board's reaction.

Nobody's speech is quoted if the person is real: in the 2008 mod the trades describe the moment instead.

## 5. The Awards page

- **This season:** the race in each category with the trades' odds, your campaigns, and the dates.
- **Past winners:** every year and category, for good, with search.
- **Most honoured:** people, studios and films by wins and nominations, and records such as youngest winner or most nominations without a win.

Wins also appear on person pages, film pages, the talent list (a small count), the timeline, headlines, and "This week in history".

**Save size:** nominees and winners for the industry body and winners only for the critics is about 60 short records a year. The
40-year save test must still pass (under 2 MB, under a second).

## 6. What it changes

**Without touching money or quality** (can go on straight away): pages, headlines, gossip, memos, records, and prestige goals from
the board in the existing goal format ("a nomination for picture").

**With an effect, off until you have seen it measured:**

| Effect | First guess |
|---|---|
| Films still in theaters | A nomination for picture: about +15% on the weeks left. A win: about +25% |
| Home video and television | A win for picture: +10% |
| Fees | A winner costs about 10% more, fading over three years. Nominees about 4% |
| Draw | Winners of the four acting awards: +2 or +3, once |
| Studio prestige and legacy points | Small, permanent |
| Campaigns | From about $100K to $5M in 2008 dollars, scaled by year like other costs |

Most spending on campaigns should lose money. The reward is prestige, legacy and the people who want to work with you.

**Later, when those systems exist:** a promise to campaign for someone as a term in a contract, hurt feelings when you don't, and a
festival prize as an early sign.

## 7. Packs and the 2008 mod

- **`awards.json`:** each body has a name, trophy, founding year, dates, categories, tastes by genre, and how much campaigns, timing and being owed count.
- **Base game:** two invented bodies. The history before 1985 gets winners worked out from the pack's own films by the same rule, so
  there is a past to look up on day one.
- **2008 mod:** real winners and nominees up to the end of 2007 can come from Wikidata, which the importer already uses, into the private mod
  only. From January 2008 the game decides, so the first night honours 2007's films and can differ from real life.

## 8. Stages

| Stage | What | Money or quality? |
|---|---|---|
| **A1** | The file format, both bodies, the voting rule, the page, past winners, headlines and records | No |
| **A2** | The night, the race and its odds, gossip, board goals | No |
| **A3** | Campaigns, and everything in the table in section 6. Off | **Yes:** 300 or more paired games from 1985 and 2005, then the 2008 mod |
| **A4** | Real history for the private mod; an Awards section in the Database editor | No |

**Measured in A3:** profit with campaigns off, sensible and reckless; what winners' fees do to a studio that keeps winning;
whether prestige films stop being a sacrifice and become the best plan (they shouldn't).

## 9. Questions for you

1. **Real or invented award names in the 2008 mod?** Suggestion: real names, since the history is real, in the private mod only.
2. **The first night in the 2008 mod** honours real 2007 films. Let the game decide, or use the real winners? Suggestion: let the game decide.
3. **Should your own films' campaigns be able to backfire** (gossip about buying votes)? Suggestion: yes, rarely, and never for a real person's conduct.
4. **When?** Suggestion: A1 and A2 next, since they change no money; A3 after the tests now running.
