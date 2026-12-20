# Proposal: yearly board goals

> **Status: approved, built and on (calibration in DECISIONS.md). Free Play (step 8) runs without goals.**
> The board proposes four and you strike one; confidence is information only until step 8. Not built
> yet: trade stories about board patience. Consequences (firing, the safety net) arrive with
> difficulty in step 8.

## What it is

Every January the board sets the studio three goals for the year. They give each year a story ("we
need a hit by Christmas") and a reason to take or avoid a risk. Next January the board judges the year,
and its **confidence** in you goes up or down. In TEW terms: the owner's goals and the owner's mood.

## The goals

Goals are data, in a new pack file `board_goals.json`, so mods can add their own. Each template has a
kind, a target that scales with studio size and era, a weight, and text in the board's voice.

| Kind | Example | Measured by |
|---|---|---|
| Profit | "Finish the year at least $8M in the black." | The year's ledger (already exists) |
| Slate | "Release at least four pictures." | Your releases that year |
| Hit | "Give us a picture that grosses $40M at home." | Best domestic gross |
| Prestige | "One picture the critics love (75 or better)." | Best critic score |
| Brand | A family studio: "an animation or family comedy that turns a profit." An edgy one: "a horror or thriller that opens No. 1." | Genre and result, from the studio's brand |
| Cash | "Don't let cash fall below $10M at any point." | Weekly cash low |
| Rival | "Beat Silver Harbor's best opening this year." | The records the game already keeps |

- **Targets scale** with studio size (indie, mini-major, major), the era's money (the same inflation
  index the economy uses), and the studio's last three years, so a studio that keeps beating its goals
  is asked for more, and one that keeps missing is asked for less, inside bounds.
- **Three goals a year:** one money goal (profit or cash), one output or hit goal, and one that fits
  the studio's brand or a rival. The board picks from what fits; no two of the same kind.
- **You can push back once a year:** the board proposes four, you strike one, at a small confidence
  cost. A quick choice in January, not a negotiation screen.

## Judging the year

- **Confidence** runs 0–100, starting at 60. Each goal met adds its weight (about +6 to +10), each missed
  takes it away; a year with all three met adds a bonus, a loss-making year with none met takes more.
- **Progress shows all year:** a "Board goals" strip in the studio bar (three small bars), a July memo
  with where you stand, and the January verdict memo, which replaces today's "in the black / in the red"
  memo and keeps its numbers.
- **History:** each year's goals and verdicts are kept for good (a few numbers a year), so a 40-year save
  can show "met 71% of the board's goals".

## What confidence does (now, and in step 8)

- **Now:** information only. Memos change tone ("the board is restless"), and the trade notices
  ("Ninth Circle board said to be losing patience"). No money moves, nothing is blocked.
- **Step 8 (difficulty):** the board patience slider sets how fast confidence falls and where the line
  is. On Easy and Normal, falling under the line first triggers the safety net (a bank loan or a board
  bailout); repeated failure, or Hard with no net, ends the job. Free Play has no goals and no firing.

## Bots and measurement

The bots don't read goals (no economy change). The balance report adds how often each bot meets
them, to calibrate targets: aim for competent bots meeting about two of three a year, beginners about
one, experts about two and a half. I'd show you those numbers before switching goals on.

## Saves

About 20 numbers a year (goals, targets, results, confidence), folded into one line per year after it
is judged. Old saves get their first goals the next January.

## Build steps

1. Goals, targets, the January verdict and confidence, memos, the progress strip, pack file, tests.
2. The July check, striking a goal, rival goals, trade stories, and the calibration in the balance
   report.

## Two questions

1. **Push back:** should the board propose four goals so you strike one (my recommendation), or simply
   impose three?
2. **Before step 8:** keep confidence information only (my recommendation), or let it touch something
   small now, such as the board refusing greenlights above a budget when confidence is low?
