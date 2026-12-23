# Openings against tracking: taming luck for action, sci-fi and fantasy

Status: **on** at 1.0 (owner approved). Owner's question: is luck (`luckSigma` 0.5 x `volatility` 1.4) too wild for these genres?

**Yes.** How the player's openings land against tracking (weekly game, simple bot, Ninth Circle from 1985):

| | Films | Double or more | Half or less | Within a quarter below to a third above |
|---|---|---|---|---|
| Action, sci-fi, fantasy today (1.4) | 482 | 19% | 14% | 32% |
| At 1.0 | 175 | 10% | 6% | 43% |
| At 0.8 | 180 | 4% | 2% | 57% |
| Every other genre, for comparison | 1,611 | 7% | 5% | 48% |

Lower luck also lowers the average opening a little, because lucky doubles are worth more than unlucky halves cost. Each trial
raises the genres' `audienceSize` to put that back (x1.13 at 1.0, x1.18 at 0.8).

Money, 300 paired ten-year careers per cell (competent bot, Ninth Circle):

| | Margin 1985 | Margin 2005 | Profitable years 1985 | 2005 | Big films losing money 1985 | 2005 | Big films at 4x cost 1985 | 2005 |
|---|---|---|---|---|---|---|---|---|
| Today (1.4) | 77.3% | 35.3% | 86.3% | 62.5% | 38% | 44% | 12.0% | 9.4% |
| **1.0** | +1.6 ±5.5 | -2.4 ±4.9 | +2.4 ±1.8 | +4.2 ±3.4 | 30% | 38% | 10.2% | 6.3% |
| 0.8 | -1.2 ±5.1 | -6.0 ±4.9 | +3.1 ±1.7 | -1.1 ±3.5 | 27% | 34% | 9.4% | 6.0% |

**Proposal: 1.0**, with `audienceSize` x1.13 for the three genres. Tracking becomes about as reliable as for other genres, the
margin stays within the noise in both eras, and big films keep the fattest top end. 0.8 makes tracking safer still but costs
margin in 2005. `breakout` (loved spectacle runs on) is untouched, so quality still decides the biggest hits.
