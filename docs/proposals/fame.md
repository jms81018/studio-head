# Proposal: fame that peaks, fades and comes back

> **Status: approved and on** in every universe, with the rarer-breakouts numbers (`aging.fameLife` in `config/balance.json`).

## What happens now

An actor's draw is their peak times a career curve, plus small changes from films: a flop costs a lead 2 to 8 points, a hit
earns 1 to 4, and rivals' films count at 30%. There is no cost for being in everything and nothing brings a faded star back.
Measured over eight games of 17 years in a universe of 500 actors, that is too flat: the same stars drift down by about a point a year in every
game, nobody who began below 45 ever reaches the top 20, and nobody comes back.

## The change

Once a year, in January, last year's films are reviewed:

- **Breaking out.** An actor under 42 with a hit may jump from obscurity to anywhere up to stardom. Bigger hits, bigger parts, youth and charisma
  help, and so does a hidden spark rolled for each save, so every game has different stars.
- **Cooling off.** Above 50, draw slips a little each year: slower when young, faster after 45, much slower after a hit. Now and then the
  public simply moves on (8 to 20 points), more often after a flop.
- **Overexposure.** More than two leads in a year costs 3 points for each extra one.
- **Comebacks.** A star who has fallen 15 points or more may win back 40 to 90% of it with a hit. What age took is gone for good.

- **Room for stars.** The public only has room for so many (about 15% of working actors at 60 or more). When there are too many, fewer break
  out and more fade; when there are too few, the other way round. Without this, small casts filled up with stars and the game got much easier.

Nothing else changes: the same draw feeds the same fee and box office formulas.

## Earlier version, measured over eight games, 2008 to 2025

The first version was too fast (1.5 of the ten biggest stars left after six years); this is the slower one the owner asked for.

| | Today | Proposed |
|---|---|---|
| Of the ten biggest stars, still in the top ten after 6 / 12 / 17 years | 8.6 / 7.2 / 5.6 | 4.2 / 1.4 / 1.0 |
| Top 20 who began below 45, after 6 / 12 / 17 years | 0 / 0 / 0 | 3.5 / 5.8 / 6.2 |
| Actors at 80 or more, at the start and after 6 / 12 / 17 years | 3.4% / 2.0 / 1.4 / 1.2% | 3.4% / 2.4 / 2.1 / 2.0% |
| Actors at 60 to 79, same years | 12.8% / 14.6 / 13.4 / 13.0% | 13.0% / 13.9 / 13.0 / 12.9% |
| Comebacks a game | 0 | 2.2 |
| How far one star's draw differs between games after 10 years (standard deviation) | 2.4 | 5.5 |

## What was switched on

Rarer breakouts (0.04), a firmer limit on the number of stars (`starShare` 0.135, `crowding` 8), gentler cooling (0.013) and fewer cold
spells (0.012). 300 paired ten-year games each, simple bot at a mini-major:

| | Base game, 1985: before | With it | Replacement universe, 2008: before | Newcomer roll | Both |
|---|---|---|---|---|---|
| Margin | 28.4% | 28.3% (-0.2 ±2.5) | 74.3% | 66.8% (-7.6 ±3.3) | 66.3% (-8.0 ±3.4) |
| Profitable years | 68.1% | 68.4% (+0.4 ±1.6) | 82.4% | 80.7% (-1.7 ±1.2) | 80.2% (-2.2 ±1.2) |
| Losing films | 35.7% | 36.0% (+0.3 ±0.9) | 27.1% | 29.0% (+1.9 ±0.8) | 29.4% (+2.4 ±0.8) |
| Original top ten left after 6 / 10 years | about 7 / 5 | 5.9 / 3.3 | 7.1 / 3.6 | 7.5 / 3.4 | 4.4 / 0.9 |
| Comebacks a game | 0 | 0.7 | 0 | 0 | 1.1 |

**Newcomer roll** (`aging.newcomerRoll`, replacement universes only): each save deals the later arrivals' peak draws out again within three-year
groups, by rank plus luck. Before it, the same six newcomers reached the top 20 in at least 92% of games; with it, nobody does in more than 42%.

## Notes

- **The earlier version made the base game easier.** 300 paired ten-year games from 1985 at a mini-major: margin 28.4% to 34.1% (+5.7 ±2.6), profitable years
  68.1% to 71.0% (+2.9 ±1.6), losing films 35.7% to 34.4% (-1.3 ±0.9), films made unchanged. Probable cause: more actors at 60 or more (19.8%
  against 15.6% by 1995, two games). Hence the rarer breakouts.
- A star's change should make the trade headlines (breakouts, comebacks); not built.
