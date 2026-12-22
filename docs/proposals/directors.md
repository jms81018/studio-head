# Directors as real specialists

> **Status: measured, waiting for approval. Nothing here is on.** Drafts: `tools/data/director-specialties.json` (pack directors,
> not loaded by the game) and `config/balance.json` → `talent.directorSpread` (newcomers, `enabled: false`).

Today a typical director's best and worst genres are 6 points of handling apart, so the choice barely matters.

## Round 1: wider pack data, and double weight (300 paired ten-year games each, Ninth Circle, 1985, Normal)

| | Today | Wider data | Wider data + double weight |
|---|---|---|---|
| Best genre against worst | 6 | 19 | 38 |
| Margin | 27.6% | 35.0% (+7.4 ±2.6) | 46.2% (+18.7 ±3.0) |
| Profitable years | 68.0% | 71.4% (+3.5 ±1.6) | 75.9% (+7.9 ±1.7) |
| Critic score | 68.0 | 69.5 (+1.5 ±0.3) | 72.2 (+4.2 ±0.3) |

The bot always hires the right specialist, so films come out about 3.5 points better handled. Doubling is ruled out.

## Round 2: wider data with lower skill, and specialist newcomers (300 paired games each, 1985)

The pack directors' vision, craft and actor direction lowered by 3 or by 4 points; newcomers get the same spread.

| | Today | Skill −3 | Skill −4 |
|---|---|---|---|
| Margin | 27.6% | 30.2% (+2.6 ±2.9) | 27.0% (−0.6 ±2.9) |
| Profitable years | 68.0% | 69.0% (+1.0 ±1.7) | 68.0% (0.0 ±1.7) |
| Films losing money | 36.5% | 35.8% (−0.7 ±0.9) | 36.1% (−0.4 ±1.0) |
| Critic score | 68.0 | 68.3 (+0.3 ±0.3) | 67.8 (−0.2 ±0.3) |
| Handling as hired | 78.1 | 78.9 (+0.8 ±0.1) | 78.1 (−0.1 ±0.1) |
| Films to the top three directors | 69% | 62% | 62% |

**Cost of the wrong hire** (each film re-run with the same dice and another free director; change against the best):

| | Today | Skill −4 |
|---|---|---|
| Wrong specialist (similar general skill, weak in this genre): quality / critics | −2.5 / −3.0 | −8.2 / −8.6 |
| … profit per $100 of cost | −$12 | −$34 |
| … chance of losing money | +4 points | +13 points |
| Most skilled person free, ignoring genre: quality | −0.3 | −1.5 |
| … profit per $100 of cost | −$4 | −$8 |

Skill −4 is the candidate.

## Round 3: long games (300 paired ten-year games each, starting in 2005 after twenty years of newcomers)

By then about 27 of the 44 working directors are newcomers. Pack directors: wide data, skill −4 in both trial columns.

| | Today | Newcomers as today | Newcomers with the wide spread |
|---|---|---|---|
| Typical director, best genre against worst | 6 | 10.6 | 18.5 |
| Strong director-genre pairings at the end (genre value 16+) | 0 | 30 | 70 |
| Films the bot gives to newcomers | 42% | 43% (+0.5 ±1.0) | 56% (+13.8 ±1.6) |
| Films to the top three directors | 72% | 67% | 62% |
| Margin | 1.3% | 1.0% (−0.3 ±1.9) | 3.7% (+2.4 ±2.0) |
| Profitable years | 52.4% | 51.1% (−1.3 ±1.9) | 53.0% (+0.5 ±1.8) |
| Films losing money | 49.7% | 49.8% (+0.1 ±1.3) | 49.2% (−0.5 ±1.2) |
| Critic score | 65.6 | 65.3 (−0.3 ±0.4) | 65.7 (+0.1 ±0.4) |
| Wrong specialist: quality / critics | −1.9 / −2.3 | −3.0 / −3.2 | −7.0 / −7.3 |
| … profit per $100 of cost | −$7 | −$10 | −$22 |
| … chance of losing money | +4 points | +5 points | +12 points |

Without the newcomer spread, specialists thin out and the wrong hire stops costing much. With it they hold. The
margin rise is small but outside the noise (newcomers' general skill was not lowered), and inside the ±3 points allowed.

**Recommendation:** skill −4, wide pack data and wide newcomers, together. Waiting for the user's approval.
