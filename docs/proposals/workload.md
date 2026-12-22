# Proposal: actors on several films at once

> **Status: proposal, not approved; round 3 (at the end) is the current recommendation.** Nothing here is in the game. A prototype was built in a scratch
> copy only to measure it (numbers below). Every rule that changes money or quality is a formula
> question for the owner.

## Why

Today an actor on a film is booked from greenlight for about 20 weeks, whatever the part. Busy
actors in the real business make three to five films a year: a lead for most of a shoot, a
supporting part for a few weeks, a cameo for a day. Booking by role size makes schedules a real
planning problem (your first choice is free for a three-week supporting part but not for the lead)
and gives stars a reason to be choosy.

## 1. Booking by role size, on a calendar

Each role books only the weeks it needs, placed inside the film's schedule:

| Role | Weeks needed | Where in the schedule |
|---|---|---|
| Lead | A week of rehearsal, then the whole shoot | From the week before cameras roll to the wrap |
| Supporting | About half the shoot | A block in the middle of the shoot |
| Cameo | One week | Mid-shoot |
| Voice (animation) | Four weeks of sessions | Start of production |

An actor is available if the weeks a part needs don't overlap any other booking. The casting screen
shows each actor's calendar for the next year as a strip, the same way the production board shows a
film's schedule, so you can see that Kovac is free for a supporting part in March but not for a lead.

Press tours (step 8) will add a block of weeks before each release, so a lead's calendar fills up
both ends.

## 2. A workload cap

Each actor takes at most a number of films a year, from career stage and appetite:

| Career stage | Films a year (typical) |
|---|---|
| Star (draw 70+) | 3: they can afford to be picky |
| Name (draw 45–69) | 4 |
| Unknown or character actor | 5: they need the work |
| 65 and over | 2 |

Appetite moves that up or down by one. I'd add an optional `workRate` field to actors in content
packs (−1, 0 or +1), defaulting from professionalism, so modders can write a workaholic or a
recluse. Rivals and the player hit the same cap.

## 3. Overexposure

Doing many films in a year wears out the audience and the actor:

- **Draw:** every film an actor headlines beyond two in the twelve months before a release lowers
  their draw for that release (prototype: −5 per film beyond two). It doesn't stick, unless the films
  flop.
- **Quality risk:** back-to-back shoots (less than two weeks between them) raise the chance of a
  weaker performance (the consistency roll widens). Not prototyped.
- The casting screen warns: "Third release in nine months."

## 4. Rivals book the same way

Rival films book their cast by role size and respect the same caps. To make stars genuinely busy
(three to five films a year), rival films would need fuller casts: today a rival film hires one lead
and, half the time, one supporting player.

## What it does to star scarcity and the economy

Measured with the weekly game's simple bot at Ninth Circle from 1985, 150 ten-year games each,
same seeds. Two batches of 150 games of the same code differ by up to ±5 points of margin and ±3
points of profitable years by chance alone, so only bigger gaps are real.

| | Today (20-week bookings) | Role-size bookings + caps | + overexposure | + fuller rival casts |
|---|---|---|---|---|
| Mean margin | 34.0% | 44.6% | 43.7% | 40.0% |
| Profitable years | 70.1% | 73.5% | 73.7% | 72.0% |
| Films losing money | 35.2% | 32.5% | 32.6% | 32.9% |
| The 20 biggest draws: share free when you cast | 79% | 95% | 95% | 93% |
| The bot's first choice is free | 52% | 79% | 79% | 77% |
| Working stars: films a year (mean) | 1.2 | 1.4 | 1.4 | 1.6 |
| Working stars doing 3+ films a year | 0% | 7% | 7% | 13% |
| Leads hit by overexposure (per game) | — | — | 0.9 | 1.3 |

What this shows:

- **Booking by role size alone makes stars much easier to get**: the bot's first choice is free 79%
  of the time instead of 52%, and the margin rises about 10 points, past the noise. Left like this,
  it would make the game easier.
- **It doesn't yet make stars busy**: a working star still averages 1.4 films a year, because there
  aren't enough parts: about 130 rival films a year with one or two actors each, shared among
  250–400 working actors.
- **Overexposure as prototyped barely bites** (about one lead a game, under a point of margin),
  because almost nobody makes three films a year yet.
- **Fuller rival casts** (two more supporting players and sometimes a cameo per rival film) make people busier: working stars average 1.6 films a year, 13% of them make three or more, and 22% of working names do. Stars are still easy to get, though (the bot's first choice is free 77% of the time), and the margin stays 6 points above today. Rivals only hire for shoots starting this week, so a star's next months are usually open when you call.

## Recommendation

Don't switch this on as prototyped: it makes the game easier, which is the opposite of what availability should do. Next, I'd prototype the missing half and measure it before asking you to switch anything on:

1. **Rivals book ahead.** A rival film books its star when it's announced, months before the shoot (as real studios do), so the biggest names have their next year spoken for.
2. **Press tours** (step 8 already plans them) add two or three weeks before each release to a lead's calendar.
3. **Stars' cap at 2–3 films a year**, so the few people everyone wants stay scarce while character actors work constantly.

The target for that round: the bot's first choice free about as often as today (around 50%), stars making two or three films a year and busy character actors four or five, with margin and profitable years within the noise of today's.

## Formula questions for the owner

1. The role-size weeks and the workload caps above.
2. Overexposure: the draw penalty per film beyond two, and whether it should ever stick.
3. Fuller rival casts (more parts per rival film), which is what makes stars busy.
4. An optional `workRate` field for actors in content packs.

## Round 2 (prototype in a scratch copy, not switched on)

Added on top of booking by role size and fuller rival casts:
- **Rivals book leads and directors 16 weeks before the shoot** (variant C: 26 weeks).
- **Press tours:** every lead, ours and rivals', is booked for the 3 weeks before release.
- **A star cap:** at most 3 films (variant B: 2) starting within 26 weeks either side; names 4, unknowns 5, over-65s 2.

Weekly game, simple bot at Ninth Circle from 1985, **300 ten-year games per variant, same seeds**:

| | Today | A: cap 3, book 16 wk ahead | B: cap 2 | C: cap 3, 26 wk ahead |
|---|---|---|---|---|
| Bot's first choice free | 52% | 43% | 42% | 42% |
| The 20 biggest draws: share free | 78% | 62% | 61% | 61% |
| Mean margin | 35.0% | 26.6% | 28.6% | 25.0% |
| Margin change (paired, 95%) | — | −8.6 ±2.9 | −6.5 ±3.0 | −9.8 ±2.8 |
| Profitable years | 69.0% | 66.0% | 66.7% | 65.8% |
| Working stars: films a year (mean) | 1.2 | 1.5 | 1.5 | about 1.5 |
| Working stars making 3+ films a year | 0% | 9% | 7% | about 9% |
| Working names / unknowns making 3+ | 0% / 0% | 13% / 12% | 13% / 12% | — |

(Variant C's film counts come from the first run, which counted press tours as films; its availability and money numbers are unaffected.)

What this shows:
- **It overshoots on scarcity.** The first choice is free 42–43% of the time against today's 52%, and the margin falls 7–10 points, past the noise. The game would get harder, not just busier.
- **It still doesn't make stars busy.** A working star averages 1.5 films a year; only 7–9% make three or more. The cap barely binds (2 versus 3 changes almost nothing) because so few stars reach it.
- **The two targets pull against each other.** Stars making 3–5 films a year means more of them on rival sets at any moment, which makes them less available to you. With a 2–3 film cap, stars can't reach 3–5 anyway. Busy 3–5 film years fit character actors and names better than stars.
- Booking further ahead (C) adds nothing over A.

## Recommendation after round 2

Don't switch it on. If you want to pursue it, a round 3 would:
1. Aim for **stars at 1–3 films a year and character actors at 3–5**, rather than 3–5 for stars.
2. Lower the rivals' busy share for stars (today rivals keep about 30% of everyone busy) so your first choice gets back to about 52%. That's a formula change, which is your call.

## Round 3: the narrow rule (prototype in a scratch copy, not switched on)

The owner's narrower version: anyone with draw 60 or more is booked exactly as today, one job at a time.
For everyone else a lead only clashes with another lead, so supporting parts and cameos overlap, up to
two jobs at once. Variant F adds two more supporting parts and a cameo to every rival film, from non-stars.

Weekly game, simple bot at Ninth Circle from 1985, **300 paired ten-year games per variant**. Availability
by role comes from the first four years of the same 300 games.

| | Today | N: narrow rule | F: narrow rule + bigger rival casts |
|---|---|---|---|
| Best-fitting star free for a lead | 55.4% | 56.6% (+1.2 ±1.6) | 52.1% (−3.4 ±1.6) |
| First choice for a lead free (anyone) | 48.4% | 53.0% (+4.6 ±1.7) | 43.8% (−4.6 ±1.6) |
| First two choices for supporting free (non-stars) | 52.6% | 86.1% (+33.5 ±1.2) | 62.0% (+9.4 ±1.4) |
| Margin | 28.0% | +2.3 ±2.8 | +2.2 ±3.0 |
| Profitable years | 68.7% | +0.2 ±1.7 | +0.5 ±1.8 |
| Working actors with draw 40–59 making 3+ films a year | 0% | 6% | 47% |
| Working actors with draw 80+: films a year | 1.19 | 1.14 | 1.20 |

**Reading it.** N alone makes supporting players nearly always free, which takes the planning out of
casting them, and hardly anyone gets busier. F keeps stars slightly scarcer than today, makes supporting
parts a little easier to fill, and gives character actors the 3–5 film years that were the point. Neither
moves money beyond the noise.

**Recommendation: F, switched on together with bigger casts,** not before. The player's films had three
parts in this test. With 8 to 14 parts per film, demand for supporting players rises on both sides, so F
must be measured again with those casts before it goes on.
