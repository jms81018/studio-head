# Proposal: fame that peaks, fades and comes back

> **Status: proposal, not approved. Built as a trial that is switched off** (`aging.fameLife` in `config/balance.json`).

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

Nothing else changes: the same draw feeds the same fee and box office formulas.

## Measured: eight games, 2008 to 2025

| | Today | Proposed |
|---|---|---|
| Of the ten biggest stars, still in the top ten after 6 / 12 / 17 years | 8.6 / 7.2 / 5.6 | 1.5 / 0.2 / 0.2 |
| Top 20 who began below 45, after 6 / 12 / 17 years | 0 / 0 / 0 | 7.2 / 9.8 / 10.6 |
| Actors at 80 or more, at the start and after 6 / 12 / 17 years | 3.4% / 2.0 / 1.4 / 1.2% | 3.4% / 3.9 / 3.4 / 2.2% |
| Actors at 60 to 79, same years | 12.8% / 14.6 / 13.4 / 13.0% | 12.8% / 14.0 / 14.4 / 13.7% |
| Comebacks a game | 0 | 4.5 |
| How far one star's draw differs between games after 10 years (standard deviation) | 2.4 | 6.3 |

## Still open

- The effect on money has to be measured over 300 paired games before it is switched on.
- Turnover at the very top may be a little fast: `cool` and `breakout` set the pace.
- A star's change should make the trade headlines (breakouts, comebacks); not built.
