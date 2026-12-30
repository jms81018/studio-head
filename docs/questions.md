# Questions for the owner

Nothing here blocks the queue. Answered questions move to `DECISIONS.md`.

1. **Career totals in the 2008 mod.** Film history starts in 1998, so career box office records are too low for older stars. Label them "since 1998", or import career totals to add on top? Suggestion: label them now, import totals later.

2. **Switch on the real 2008 to 2010 films?** About 295 paired five-year games per studio, simple bot, 2008 mod, approved box office rules.

   | | Largest studio, off | on, new film limit (18) | on, old limit (6) | Mid-sized, off | on | Small, off | on |
   |---|---|---|---|---|---|---|---|
   | Films made | 42 | 57 | 41 | 17 | 25 | 2 | 6 |
   | Films that lose money | 37% | 55% | 56% | 40% | 62% | 50% | 90% |
   | Profitable years | 58% | 56% | 40% | 43% | 54% | 22% | 27% |
   | Gain in real position | $1.67B | $660M | $544M | $316M | −$4M | $8M | −$55M |
   | Games that came out ahead | 96% | 86% | 85% | 75% | 37% | 30% | 1% |
   | Board goals met | 57% | 48% | 43% | 57% | 48% | 22% | 22% |
   | Rival films in 2008, then 2011 | 146, 150 | 180, 157 | 178, 157 | 142, 143 | 181, 147 | 140, 140 | 184, 143 |

   The new film limits help the largest studio. Its lowest cash falls to about $76M on average, from $302M. The bot makes its own films without judging them, so these are worst cases for a player who picks.
   **Why a small studio's own films lose so often** (8 games looked at film by film, so a diagnosis, not a measurement):
   - **Reach.** The importer rates reach from films released before the start. A company that had barely begun gets the second lowest
     reach in the mod, so films that cost about $30M open at $4M to $6M.
   - **Average films.** Planned films score about 45 with critics. That is what an average film gets, and an average film loses money
     here. The bot does better with its own films because it picks the best scripts.
   - **The bot skips the big ones.** It never made the studio's largest planned films: it spends at most 30% of its cash on one, and the
     two films already finished cost it about $35M in losses first. A player can choose otherwise.

   Suggestion: switch it on with the new limits, and let the importer rate reach from a studio's planned releases too. That changes
   mod data only, and needs one importer run.

3. **Should promises to audiences change the opening?** A tease that is kept would add up to 8 hype points and a broken one take 5. Built and off (`story.promises.enabled`); not measured yet.

4. **Should the hidden match and fans' first reaction count?** Built and off. 300 paired ten-year games from 1985:

   | | Profit margin | Profitable years | Change in profit over ten years |
   |---|---|---|---|
   | Today | 29.2% | 70.6% | – |
   | Hidden match on, bot ignores it | 30.0% | 70.1% | +$12M (±47) |
   | Hidden match on, bot pays for screen tests | 31.9% | 70.7% | +$55M (±52) |
   | Fans' first reaction on | 29.0% | 70.7% | −$3M (±36) |

   Neither moves money for a studio that ignores it. Screen tests pay for themselves, by a little. **Suggestion: switch both on.**

5. **Should story choices count toward quality?** Built and off. 300 paired ten-year games each from 1985, 2005 and 2008. First, every style from 1985:

   | How the story is booked | Margin | Profitable years | Profit over ten years |
   |---|---|---|---|
   | Script's own draft (as today) | 29.2% | 70.6% | |
   | At random | 29.3% | 69.9% | +$6M (±43) |
   | For the crowd | 31.1% | 70.6% | +$40M (±49) |
   | For critics | 26.1% | 68.7% | −$64M (±45) |
   | For shock | 27.7% | 68.8% | −$28M (±47) |
   | For a series | 32.1% | 71.5% | +$63M (±47) |
   | Carefully, best of many | 44.5% | 76.9% | +$328M (±53) |

   Then today's way against careful booking, by start:

   | Start | Margin, own draft | Margin, careful | Profitable years | Profit over ten years |
   |---|---|---|---|---|
   | 1985 | 29.2% | 44.5% | 70.6% → 76.9% | +$328M (±53) |
   | 2005 | 3.4% | 13.3% | 50.4% → 58.7% | +$466M (±91) |
   | 2008 mod | 33.8% | 43.5% | 72.9% → 76.2% | +$694M (±178) |

   Careful booking is worth too much everywhere; booking at random changes nothing. Suggestion: about half strength (`story.score.scale` 0.25).

   At half strength (same 300 paired games):

   | Start | Margin | Profitable years | Profit over ten years |
   |---|---|---|---|
   | 1985 | 29.2% → 36.8% | 70.6% → 73.9% | +$166M (±51) |
   | 2005 | 3.4% → 8.9% | 50.4% → 55.4% | +$245M (±78) |
   | 2008 mod | 33.8% → 38.3% | 72.9% → 74.5% | +$301M (±163) |

   **ON at half strength in the base game and the 2008 mod (owner).**

   A player who books carelessly (any allowed moment, ignoring the notes) against one who leaves the script's own story alone, which plays exactly as with scoring off. 300 paired ten-year games each:

   | Start | Booking | Margin | Profitable years | Profit over ten years | Ended early |
   |---|---|---|---|---|---|
   | 1985 | quick fill at random | 26.5% → 25.2% | 68.7% → 67.3% | −$31M (±48) | 2 → 2 |
   | 1985 | careless | 26.5% → 21.0% | 68.7% → 64.9% | −$118M (±48) | 2 → 3 |
   | 1985 | always the worst moments | 26.5% → 11.6% | 68.7% → 59.0% | −$309M (±43) | 2 → 4 |
   | 2005 | careless | 2.9% → −0.4% | 50.3% → 47.9% | −$114M (±60) | 23 → 37 |
   | 2008 mod | careless | 33.7% → 28.4% | 71.6% → 69.4% | −$353M (±153) | 3 → 1 |

   No change suggested. The 2005 start is the thin one: look at it again if more is ever added that costs money there.

6. **Contracts: ON for you and for rivals (owner).** Being checked at two small studios now, together with television. 300 paired ten-year games from 1985:

   | Who the bot signs | Margin | Profitable years | Profit over ten years |
   |---|---|---|---|
   | Nobody (as today) | 29.2% | 70.6% | |
   | Regulars | 31.6% | 71.0% | +$45M (±41) |
   | Rising people | 30.6% | 69.8% | +$33M (±46) |
   | Stars at their peak | 37.6% | 73.8% | +$197M (±50) |

   **The stars' gain is better casting, not the contract.** A bot that casts the same kind of stars without signing them makes just as much
   (298 games: signing them is worth −$42M, ±43, against it). So contracts are a choice about who is available and at what price, not free
   money.

   **Rivals signing people too, measured** (300 paired games from 1985): no real change for you.

   | Rivals | Margin | Profitable years | Your profit over ten years |
   |---|---|---|---|
   | Don't sign (as today) | 29.2% | 70.6% | |
   | Sign, you don't | 30.5% | 70.8% | +$24M (±51) |
   | Sign, and you sign regulars | 30.8% | 70.9% | +$26M (±53) |

   Suggestion: switch on signing for you and for rivals.

7. **Television: ON (owner).** Two small studios are being tested now. Measured at a major: 300 paired games, a major making four shows at a time, 1985 to 1996.

   | Over the whole game | Shows, cash so far | Still to come from reruns and sales abroad | Shows in all | Games where shows end ahead | Studio profit against no television |
   |---|---|---|---|---|---|
   | Careful choices | −$40M (±14) | +$182M (±10) | +$143M (±15) | 84% | −$82M (±84) |
   | Careless choices | −$69M (±10) | +$92M (±8) | +$23M (±14) | 56% | −$57M (±81) |

   Shows cost first and pay late. The studio's own profit doesn't clearly change.
8. **Shows and films that affect each other** (`tv.links.enabled`): built, off, **measured, waiting for a yes.** 300 paired ten-year games
   at each of two studios from 1985, with today's settings; the bot puts known characters in nearly every film and in its shows. ± is the 95% range.

   | | Ninth Circle: margin | Ten-year profit | Silver Harbor: margin | Ten-year profit |
   |---|---|---|---|---|
   | Off | 21.2% | - | 27.6% | - |
   | On, nothing chosen | 21.7% | +$18M ±45 | 28.2% | +$24M ±47 |
   | On, used sensibly | 21.4% | +$8M ±49 | 29.0% | +$55M ±46 |
   | On, always "you need to have seen it" | 21.0% | −$8M ±50 | 28.1% | +$22M ±45 |

   Critic and audience scores don't move. Per game about 33 films are helped by an earlier title and 24 hurt. Suggestion: on in the base game only,
   listed in `universes.systems`, and measured in the 2008 mod before it goes on there.

9. **Buying rights, and what a known character sells** (`rights.deals.enabled`, `characters.pull.enabled`): **ANSWERED: ON in the base game at 0.15 with the plan's prices, the "tired" rule included (owner).** In a three-game
   probe the plan's starting numbers were far too generous: a license cost under $2M a film and the bot's profit roughly doubled, so
   these can't go on as planned. Two changes are in the 300-game test: prices up to five times higher, and a hero who sells
   less after each recent film ("tired", 0.5 a film over three years). The second isn't in the approved plan and needs the owner's yes.
   **Results, 300 paired ten-year games (Ninth Circle from 1985, a bot that puts a known character in every film):** margin 29% with none; 47% with the studio's own
   characters (+$386M ±$52M); 43% licensing at the plan's price (+$335M ±$55M); 23% at five times the price (−$48M ±$55M). Known characters sell too well
   even when they're the studio's own, so price alone can't fix it. **Stays off.** **At `pull.strength` 0.15 instead of 0.4, same 300 seeds:** own
   characters 35.5% (+$142M ±$48M); licensing at the plan's price 29.5% (+$32M ±$50M, about $89M paid over ten years); at twice the price 24.4% (−$63M ±$50M).
   **Suggestion:** 0.15 with the plan's prices, base game only (the mod has no characters yet and is already rich). Approved.

10. **Rivals dealing in rights** (`rights.rivals.enabled`), **loans and shared deals** (`rights.sharing.enabled`), **television rights** (`rights.television.enabled`) and **co-productions** (`rights.coproduction.enabled`): built and off. Measured after question 9 settles the prices.
    First guesses to approve or change: a loan costs a third of a license, a shared deal 40% up front plus 10% of what the film earns, and a studio that alone may release a work takes 8%.

11. **How audiences take public domain films** (`rights.versions.enabled`): built and off, with the plan's numbers: +15% on the opening of the
    first free version, halved for each one after within two years; up to −8 audience points for a clashing genre, +4 from its own fans; ±5% against
    the owner's last film; "the official one" costs 10% of the marketing for up to +8%. In four eight-year test games rivals made 11 to 21 free
    versions. The 300-game test comes after question 9.

12. **Owning whole studios:** scenarios only, buying a rival's library, or buying the studio itself? Proposal at the end of
    `docs/proposals/what-if.md`. Suggestion: the first two, and the third later together with owning a network.

13. **Release patterns** (`patterns.enabled`), **festivals** (`festivals.enabled`, **ANSWERED: ON in the base game, owner**), **overseas timing and holding screens** (`run.enabled`): the other two are built and off,
    being measured. With nothing chosen, a game is identical to today's.
    **Release patterns, 300 paired ten-year games each from 1985:** a bot that opens small only when it looks right (plain genre, good script, no big name; about
    one film in five) does a little worse than always opening wide: Ninth Circle 29.2% → 26.3% (−$86M ±$52M), Sable & Finch 28.2% → 26.5% (−$70M ±$50M). Opening every
    film small is ruinous (40 games each: −3% and 5%). **Stays off:** a good use of it should at least break even. 
    **Festivals, 300 paired ten-year games (Ninth Circle from 1985):** never entering 29.2%; entering every film a festival might like 30.8% (+$30M ±$46M, 6.5
    entries in ten years); only the ones with good scripts 30.2% (+$15M ±$45M). No measurable effect on money. **Suggestion: switch on** in the base game (the mod
    has no festivals until the importer brings them). Overseas timing and holding screens aren't measured yet.

**A test thrown away.** The 300-game test of rivals changing the plan (Historical, Realistic, Chaos) finished, but a fault spoiled it: when a
rival made one of the later "possible" films, our own film limit fell to a normal major's (6 instead of 18). The fault is fixed and tested.

**Results, 300 paired five-year games as the big major with the real slate on (an older private build, so compare the columns, not the levels):** against
Historical, the studio's position after five years moves −$23M ±$74M on Realistic and +$192M ±$81M on Chaos; profitable years 57 / 55 / 55%; board goals met
48 / 48 / 49%; first choice of lead free 44 / 46 / 47%. Chaos releases about 11% fewer films a year (138 against 155). **Suggestion:** Realistic as the
default once the real slate is on. It does nothing without the slate, so it waits for that decision.

## 14. Deeper production: script work, choices before the shoot, the edit

**ANSWERED: ON in the base game (owner).**

Built and switched off: reader's notes and rewrites (`production.depth.scripts`), location, effects and rehearsal (`.prep`), and the
director's cut, the studio's cut and trimming for a rating (`.edit`). Being measured over 300 paired games at a major. The target is that
choosing sensibly is worth no more than about 3 points of margin for all three together, and choosing at random loses.

**Results, 300 paired ten-year games each (Ninth Circle from 1985):**

| | Margin | Change in ten-year profit | Critics |
|---|---|---|---|
| Not used | 29.2% | | 67.4 |
| Script work only | 28.1% | −$22M ±$55M | 67.0 |
| Choices before the shoot only | 26.5% | −$38M ±$53M | 69.5 |
| The edit only | 29.9% | +$17M ±$40M | 68.9 |
| All three, sensibly | 26.2% | −$46M ±$51M | 70.5 |
| All three, at random | 15.2% | −$292M ±$49M | 64.1 |

Inside the target: sensible use buys about 3 points of reviews for no clear change in profit, and careless use costs a lot. **Suggestion: switch on.** With
nothing chosen, a game is identical to today's.
**Question when it is done:** switch them on?

## 15. Co-financing

**ANSWERED: ON in the base game (owner).**

Built and switched off (`cofinance.enabled`): share your film with another studio, or buy into a rival's.
**Result (300 paired ten-year games each, base game from 1985; change in ten-year profit):**

| | Sable & Finch margin | change | Ninth Circle margin | change |
|---|---|---|---|---|
| Not used (today) | 28.2% | | 29.2% | |
| Share half of any film costing over a third of the cash | 32.8% | +$17M (±50) | 31.0% | -$21M (±50) |
| Share half of every film | 41.8% | -$92M (±39) | 38.6% | -$167M (±42) |
| Buy into rivals' films only when the forecast is strong | 27.9% | +$1M (±16) | 28.7% | -$2M (±23) |
| Buy into nearly everything | 17.0% | -$132M (±30) | 16.6% | -$166M (±40) |

Sharing is safety, not free money. Margin rises because the partner pays half the cost, but profit does not. The average lowest cash
in a career goes from $7M to $17M and from $10M to $26M. Careers ending early are too rare here to compare (0 to 2 in 300).
Not tested in the 2008 mod. **Question: switch it on in the base game?** (suggested: yes)

## 16. Awards season

The first two stages are built and on (information only). Open:

- **Winning too often: voters now tire of a studio that keeps winning (owner), rivals included.** 1.5 points off its films per award won there
  last year, less for the two years before, 12 at most. It helps, but not enough: on four Silver Harbor games it went from 9.4 to 7.2 awards a year out of
  20, and Best Picture from nearly every year to about every second. Twice the strength only reaches 6.5. The cause is the films: the bot's
  average 71 with critics, rivals' 51. **Prestige films for rivals: ON, and voters weigh the film more: ON (owner).** About five rival films a year, mostly dramas, get reviews around 84. First finding: better reviews alone
  move no money but hardly help, because most wins are for people, and only 12% of rivals' films have a named director. So these films also get first call on good
  directors and on leads who suit the genre. That can take people you want, so it runs over 300 paired games (`boxOffice.rivalPrestige`).
  Another lever, information only: voters who weigh the film more than the person's skill (`awards.performance` 0.65, trying 0.5 and 0.35).
  **Result, 300 paired ten-year games at Silver Harbor from 1985:** awards a year (of 20) 7.8 → 6.6, Best Director 1.8 → 1.1, Best Picture hardly
  moves (0.41 → 0.38). It costs money: margin 37.9% → 34.2%, -$118M (±60) over ten years; profitable years 72% → 71%, nobody goes broke.
  Voters who weigh the film more (0.35) move no money: 7.8 → 6.6 alone, 5.5 with the prestige films, but Best Picture wins rise (0.41 → 0.51 alone, 0.48 with both).
  Both switched on. Two small studios checked with both on (300 paired ten-year games each, from 1985, before → after):
  Sable & Finch margin 28.0% → 22.3% (-$103M ±44), fired 1.3% → 1.0%, awards a year 6.4 → 4.3; Cobblestone margin 24.0% → 21.7% (-$55M ±43),
  fired 2.0% → 3.3% (±2.0), awards a year 5.4 → 3.1. Nobody went bankrupt; 99% of careers win something; years without a win 3-4% → 14-24%.
  Same check in the 2008 mod, two small studios (300 paired games each): weakest one margin 11.5% → 10.7% (-$35M ±91), fired 5.0% → 4.3%,
  awards a year (of 16) 4.0 → 2.2; most respected one 16.4% → 15.3% (-$67M ±110), fired 4.0% → 3.3%, awards 4.6 → 2.7. Nobody went
  bankrupt; 95-96% of careers win something; years without a win 10-13% → 33-40%.
- **The board's awards goal** (`awards.goals`, off): at three wins a year Silver Harbor would never miss it, so I stopped its test. New targets
  and 300 paired games are next.
- **The first night in 2008:** I went with my suggestion, so the game decides it, and it can differ from real life.
- **Campaigns (stage 3):** should one be able to backfire? Suggestion: yes, but rarely. Nothing that moves money is built.

## 17. Star casts, film size and small parts (2008 playtest)

Checked against about 1,060 real films from 1998 to 2007 with known budgets. At the same budget, genre and reviews, a much better known lead added
only about 8% to the takings (give or take 8), and three famous co-stars about 3% (give or take 7). So the pull of stars is about right.
What is wrong is size: a real budget includes the stars, but in our game their fees raise the cost and not the size of the film. A modest script with
five stars costs like an event film and opens like a small one.

- **Fees count toward a film's size** (`boxOffice.openingLed.countFees`, 2008 mod only): built, off. `usualFees` 0.45 is what a film usually pays in
  fees against its budget: a dearer cast makes the film bigger, a cheaper one smaller. 0 (every fee adds), 0.25 and 0.45 are being measured over 300 paired games.
- **Big names in small parts** (`casting.bigNames`): built, off. Someone whose lead fee is a fifth of the dearest there is refuses ensemble parts; from an eighth
  they ask three times the usual for one, and never give the bulk discount of a big cast. Being measured in the same games.
- **Done already, moves no money:** "Cast the rest" judges how big a name is by price as well as fame, so it no longer offers them small parts;
  Balanced picks one name and fits around them; voters hardly ever put animation up for the main prizes; the Shows screen has expected rerun money.

  **Result, 300 paired ten-year games at the largest studio in the 2008 mod** (margin, profitable years, profit over ten years):

  | | Margin | Profitable years | Profit |
  |---|---|---|---|
  | Today | 49.3% | 77% | |
  | Every fee adds to the size | 85.9% | 82% | +$3,907M (±248) |
  | Only fees above 25% of the budget | 62.3% | 79% | +$1,405M (±219) |
  | Only fees above 45% of the budget | 45.9% | 76% | -$340M (±179) |
  | Big names refuse or charge more for small parts | 49.5% | 76% | +$25M (±201) |

  None of the three size settings is right. "Above 45%" barely moves a Stars cast (openings $22.8M → $22.0M over 44 scripts) because it also
  shrinks every film with a cheap cast by about 13%. Only films whose fees come near the whole script budget gain (about a quarter).
  **The same rule without the shrinking** (dear casts add size, nothing else changes), 300 paired games against today's 49.3%:

  | | Margin | Profitable years | Profit | Average opening ($26.1M today) |
  |---|---|---|---|---|
  | Fees above 45% of the budget add size | 54.0% | 79% | +$508M (±181) | $27.7M |
  | Fees above 35% of the budget add size | 58.4% | 79% | +$968M (±203) | $28.6M |

  Both make star casts open bigger, and both hand the richest studio more money in a universe that is already generous.
  **Suggestion: leave film size as it is** unless star-led films still feel too small in play; then use 45% together with something that takes the money back, measured first.
  **Small parts rule:** no effect on money here; not measured in the base game yet.

## 18. Lengths of films and seasons

`docs/proposals/lengths.md`, approved. **Film length is ON (owner).** **Asking for episodes and the three renewal rules are ON in the base game and the 2008 mod (owner).**

First results for single shows (about 200 to 390 shows each, one network, paired dice; not a decision yet):

- **Back nine, judged like a renewal:** about 1 show in 4 stops at 13; −$1.5M a show (give or take 1.3) from 1985.
- **Goodbye season:** costs $0.7M to $1.3M a show from 1985. It buys a proper ending, not profit.
- **Two seasons at once:** no difference beyond the noise.

### Episodes and renewals: finished

300 paired games per studio. Money is television alone, reruns still owed included, against today's rules.

| | Major, 1985 | Indie, 1985 | Major, 2008 mod |
|---|---|---|---|
| Random number of episodes | -$47M (±11M) | -$10M (±5M) | -$45M (±19M) |
| Well chosen number | +$9M (±10M) | +$2M (±4M) | +$27M (±16M) |
| Renewal rules (back nine, goodbye season, two seasons) | -$13M (±7M) | -$3M (±3M) | +$6M (±28M) |
| Well chosen number and renewal rules | -$1M (±10M) | +$1M (±4M) | +$32M (±28M) |
| Studio margin, today to both on | 23.8% to 24.0% | 20.6% to 20.6% | 36.1% to 35.2% |
| Games that end early, today to both on | 1 to 0 | 26 to 22 | 0 to 0 |

- No version moves the studio's total profit beyond the noise.
- **ON (owner):** `tv.asks`, `tv.backNine`, `tv.farewell`, `tv.twoSeasons`.
- **2005 start (300 paired games each): nothing changes beyond the noise.** Well chosen number and all rules on, against off: major margin 9.7% to 10.5%,
  television alone +$14M (±29M), games that end early 14 to 13; indie 1.3% to 1.4%, +$7M (±12M), 60 to 58. Asking for random numbers costs a major $110M (±31M)
  and an indie $21M (±13M) of television money over ten years, as in the other starts.
- **Rivals' shows follow the same renewal rules** (`tv.rivals.renewals`). Over 30 years from 1985 (four games): a show lasts 3.9 seasons
  instead of 3.6, about the same number are on the air, and two in three new broadcast shows get their back nine (the rest stop at 13 or are pulled sooner).
  They are still information only. The one way they touch you is titles: about one show idea in ten is dropped because a rival's show has its
  name (127 of 1,200 before, 114 after), which reshuffles luck. **Confirmed over 300 paired games each: luck only.**
  Major from 1985: profit +$19M (±29M), margin 24.0% to 24.5%, 145 games identical, 77 better, 78 worse. Major in the 2008 mod: -$14M (±84M),
  35.2% to 35.1%, 220 identical, 39 better, 41 worse.

### Film length: ON (owner)

300 paired ten-year games per start. "Casual" picks a length between 20 minutes under and 30 over the usual without looking; "careful" follows the greenlight forecast.

| Margin | Usual (as today) | Careful | Casual | Always 25 short | Always 45 long |
|---|---|---|---|---|---|
| 1985 | 26.5% | 27.0% | 20.2% | 18.8% | 6.1% |
| 2008 mod | 33.7% | 34.7% | 27.4% | | |
| 2005 | 2.9% | 2.1% | | | |

- Careful choices: no difference beyond the noise (+$10M ±37M, +$62M ±131M, -$27M ±52M over ten years).
- Casual choices: -$134M (±48M) from 1985, -$415M (±168M) in the 2008 mod. Harsher than intended for being slightly off.
- Always 45 minutes long: 39 of 300 games end early, against 2.
- **Gentler numbers tested, not applied:** `thin` 1.5 to 1.2, `patience.low.per10` 1 to 0.6, `patience.middle.per10` 0.5 to 0.3.
  300 paired games: casual choices still cost $96M (±49M) from 1985 and $416M (±177M) in the 2008 mod.
  Always short: -$104M (±48M), was -$177M. On single films a little over half the cost is reviews and about 40% the
  budget, but full games lose about three times as much.
- **Where the career cost comes from** (300 more paired games from 1985, gentler numbers, one cost removed at a time, against casual choices with
  all of them): reviews +$74M (±43M), budget -$17M (±39M), shoot -$22M (±44M). The weaker reviews are nearly all of it.
- **Third version, ON (owner).** The first 10 minutes either way play exactly as the usual length (`grace`: no cost, no
  saving) and only minutes beyond count, at the gentler numbers. 300 paired ten-year games each, against today:

  | | 1985: profit, margin (26.5% today) | 2008 mod: profit, margin (33.7% today) |
  |---|---|---|
  | Careful | +$14M (±42M), 27.4% | -$2M (±146M), 33.4% |
  | Casual | -$85M (±52M), 22.6% | -$95M (±162M), 32.1% |
  | Always 25 short | -$95M (±47M), 22.4% | |

  Reading the forecast costs nothing and is no free bonus. Not reading it still costs something from 1985, about a third less than in the first version. Games that end
  early: no more than today. Always 45 minutes long was not run again at these numbers.
  Making the first 15 minutes nearly free was tried on single films and dropped: always going a little short then paid.

## 19. Television at small studios: finished

300 paired twelve-year games each, from 1985, with contracts on. "Careful" makes the best idea on the desk for the network that likes it most.

| | Cobblestone, no shows | Cobblestone, careful | Sable & Finch, no shows | Sable & Finch, careful |
|---|---|---|---|---|
| Margin | 25.3% | 20.8% | 26.7% | 22.7% |
| Profitable years | 65% | 64% | 68% | 66% |
| Fired by the board | 9 of 300 | 28 of 300 | 7 of 300 | 14 of 300 |
| Films made | 53.0 | 48.0 | 54.5 | 51.6 |
| Profit, against no shows | | −$92M (±$50M) | | −$69M (±$58M) |
| The same with rerun money still owed | | −$50M (±$51M) | | −$27M (±$58M) |

- Nobody went bankrupt: every game that ended early was a firing.
- Contracts alone cost these studios nothing beyond the noise.
- **Board and reruns:** the owner asked for a rule that counts rerun money when it is sold (`board.rerunsWhenSold`). Built, OFF. Measured over 300 paired
  careers per studio from 1985; it hardly changes anything, so it **stays off (owner)**. Every game that ended early was a firing.

  | Careers ending in a firing, of 300 | Cobblestone | Sable & Finch |
  |---|---|---|
  | No television | 12 | 8 |
  | Careful television, today / with the rule | 34 / 34 | 27 / 27 |
  | Careless television, today / with the rule | 22 / 22 | 13 / 14 |

  Most television firings (39 of 61 careful, 29 of 35 careless) come before any reruns are sold, so the rule has nothing to count. It does not hide a careless
  player's losses in practice: of 600 careless careers one was saved, two were newly fired and five were fired later. It does move the books: 57 losing years
  read as profitable and 64 profitable years read as losses.

## 20. Fan casting: answered, FC1 built and on

Approved: information only first, after film length is settled; no effect on fees for now; films only. The money effect stays off until its test is shown.

## 21. The 2008 mod is too easy for its largest studio: cause found, the fix is too hard on beginners, nothing applied

The largest studio earns 49% on everything it spends (300 games, simple bot, no television). Owner: too easy, find the cause and suggest a fix, change nothing yet.

- **Cause:** too many stars and good directors for the number of films. The mod has 512 working actors in 2008 and 30 with a draw of 70 or more; the base game
  in 2008 has 166 and 14. Directors: 64 against 21. The importer matched the *share* of stars, not the number, while rivals make as many films in both worlds.
  So about 25 stars are free in an average week (base 10), and the bot's leads average a draw of 71 (base 49).
- **Not the cause:** the opening-led rules (a base studio under them makes 2%), the studio's size (a mini-major does as well).

48 paired ten-year games each, margin on everything spent (scripts, films, marketing, overhead):

| Version | Margin | Ten-year profit against today |
|---|---|---|
| Today | 45% | |
| Star fees up by two thirds | 34% | -$0.9B (±0.6) |
| Rivals chase bigger stars | 44% | no clear change |
| Fame above 50 cut by 35% | 31% | -$1.5B (±0.4) |
| Director skill above 50 cut by 30% | 36% | -$1.0B (±0.5) |
| All of the last three | 27% | -$1.9B (±0.5) |
| Base game's major from 2008, for comparison | 9% | |

300 paired games each (no change applied):

| Version | Largest: margin | profitable years | ended early | Small: margin | profitable years | ended early |
|---|---|---|---|---|---|---|
| Today | 50% | 77% | 0 | 13% | 51% | 16 |
| Fame and directors | 30% | 70% | 1 | -1% | 42% | 57 |
| Stronger cut of both | 21% | 65% | 9 | -6% | 38% | 93 |

| Fame and directors, actor fees 25% lower | 36% | 74% | 0 | 5% | 49% | 20 |
| **Stronger cut of both, actor fees 40% lower** | **30%** | **69%** | **2** | **5%** | **48%** | **21** |

Without lower fees the cuts are too harsh on the small studio. Fame alone does too little for the largest (48 games: 52% against 55%), and a lighter cut without
lower fees still hurts the small one.

**Approved by the owner on condition that a beginner doesn't fail a lot more. It does, so it is not applied.** Beginner bot, Normal, 300 paired ten-year games
(the lighter cut: 100 games). Every failure is a firing. On Easy nobody is fired in any version.

| Fired within ten years | Largest | Mini-major | Small |
|---|---|---|---|
| Today | 11% | 38% | 57% |
| Approved cut (half, fees 40% lower) | 61% | 62% | 78% |
| Lighter cut (stars 20%, directors 15%, fees 20% lower) | 28% | 51% | 67% |

With the lighter cut the ordinary bot's margin at the largest studio goes from 55% to 47%, and at the small one from 13% to 8% (48 games). The approved cut: 35% and 4%.
**Answered by the owner: neither version on Easy or Normal. Measure the approved cut on Hard only.** Done (300 paired games):
a good player at the largest studio fails 43% of the time instead of 12%, an expert 3% instead of 1%, a beginner 98% instead of 73%. Full table and design:
`docs/proposals/scarce-stars.md`. **ANSWERED: built, for new Hard games in the 2008 mod only (owner).**

## 22. Rivals in the 2008 mod: how many films, and who directs them

From a three-year playtest. Two switches are built and **off**: `boxOffice.rivalStudios.producersAsBefore` (companies that release through a bigger studio
make about as many films as they did in the ten years before the game, in their own genres; today one of them made 12 films in 2008) and `rivalCasting.directorGenre`
(rivals prefer a director who suits the genre). Both change who is free for the player, so they need 300 paired games first. **Each alone, 300 paired ten-year games** (margin before → after; change in
ten-year profit, 95% range): film counts, a major in the mod 50.0% → 49.8% (−$15M ±$230M); directors, the same major 50.0% → 49.6% (−$47M ±$220M); directors, the base game
from 1985 35.8% → 35.1% (−$20M ±$60M). Nobody was fired in any of them. Both together: the major 50.0% → 50.2%
(+$17M ±$252M, no firings); a small studio in the mod 11.2% → 14.3% (+$110M ±$83M, games that ended early 24 → 25 of 300). **ANSWERED: both ON, base game and 2008 mod (owner).**

## Other start years (docs/proposals/any-start-year.md)

- Which first, 2000 or 2015? Is 2015 worth playing before streaming income exists? May the game invent newcomers once real debuts run out?

## 24. The 2008 mod with its planned films and known characters (largest studio finished, two more running)

Paired five-year games at the largest studio, 2008 to 2012, simple bot, 300 games. "Picky" passes on its own planned films graded C or lower.

| | Margin | Profit over five years | Films | Critics |
|---|---|---|---|---|
| Before | 22.6% | +$1.78B | 43.8 | 70 |
| Planned films, picky | -2.4% | -$0.21B | 59.3 | 61 |
| + characters, rights, shared characters, ignored | -1.2% | -$0.10B | 61.0 | 62 |
| + characters, used | -1.8% | -$0.16B | 59.5 | 61 |

- Characters, rights and shared characters don't clearly make the studio richer: switched on but ignored +$105M (±$96M), used +$51M (±$110M), both against planned films alone. Games that ended early: 0 before, 3 to 5 of 300 after.
- The planned films cost about $2.0B (±$0.16B): five start the game already paid for, and they come with their own director and cast, reviewed about 9 points lower than films picked from the open desk.
- Two more large studios follow. **Question: keep the planned films as they are, or ease them?** Nothing is changed until the owner decides.
- "Cast the rest" reading a part's name, base game, 150 paired five-year games at each of two studios: +$8M (±$16M) and -$1M (±$20M). No effect on money.

## Correction to 24: the test of known characters

The bot in that test ordered scripts about known characters but never filmed one: it only picked from the regular desk. "Characters used" therefore measured the fees, not the films.
The bot now films them, and the comparison runs again on 300 paired games, with second drafts, fans' reaction and hits raising popularity.

## Any start year, 1999 to 2026

Proposal: docs/proposals/any-start-year.md, with six questions at the end. Nothing is built.
