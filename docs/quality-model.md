# How a film's quality is built

Quality is a hidden 1–100 score fixed when the film is shot. Critics and audiences react to it
later (their scores add their own biases). Every number below lives in `config/balance.json → quality`.

## 1. The script sets the starting point

Every script has a hidden quality. That's where the film starts.

## 2. The director pulls the film toward their own level

The director's **execution** for this film is a mix of craft (40%), vision (35%) and handling of
actors (25%), plus their comfort with the genre. Inconsistent directors swing a few points either
way from film to film.

The story then moves from the script's quality toward the director's execution:
- **Director better than the script:** the story gains **30%** of the gap. A great director polishes a weak script but can't transform it.
- **Director worse than the script:** the story loses **45%** of the gap. A bad director wastes a great script faster than a great one rescues a bad one.

Script 88 with a director at 54 → story 73. Script 28 with a director at 91 → story 47.
A great script with a poor director still beats a poor script with a great director, but both
fall well short of a great script with a great director.

## 3. The cast adds or subtracts on top

Each actor's **fit** is how their current stats match the genre (action films want action and
charisma, dramas want drama and range…), plus their comfort with the genre. Then:
- The director's handling of actors scales performances by up to ±15%.
- Inconsistent actors swing up or down from film to film.
- Leads count fully, supporting roles half, cameos barely.

The cast's average is compared with **60** (a typical working professional). Each point above or
below moves quality by **0.2**, so the cast's effect is usually between −8 and +8.

**A great cast can't fully lift a weak story.** Positive cast effects are scaled down when the story
is below 70: a story of 35 gets only half the bonus. A bad cast always hurts in full.

**Star power (draw) doesn't count toward quality at all.** Draw sells tickets; it doesn't make the
film better. Charisma does count where the genre wants it (romance, comedy, animation).

## 4. Money buys polish, not a better story

Each script needs a budget (the genre's typical budget × the script's scale, in that year's dollars).
- **Underfunded:** you lose points in proportion to the shortfall, much more for spectacle genres.
  Half the money costs an action film about −15 and a drama about −7.
- **Overfunded:** a small bonus that flattens out. Double the money adds about +5 to an action film
  and almost nothing to a drama.

## 5. Luck

- Everything else that goes right or wrong on a production: about ±5 points.
- **Lightning in a bottle (2%):** +12, unpredictably.
- **Troubled production:** −12. Base chance 2%, up to about 12% when the director or a lead
  combines high ego with low professionalism.

## What it produces (1985, the base pack's own people, 5,000 runs each)

| Setup | Avg | Usual range |
|---|---|---|
| Great script, great director, strong cast | 95 | 88–100 |
| Great script, weak director, strong cast | 79 | 72–86 |
| Great romance script, journeyman cast | 73 | 66–80 |
| Average action script, action director, action star | 62 | 55–70 |
| …same at double the budget | 68 | 61–75 |
| …same at half the budget | 47 | 40–55 |
| Bad script, great director, strong cast | 51 | 43–58 |
| Bad script, weak director, strong cast | 39 | 32–46 |
| Bad romance script, two big stars | 38 | 31–46 |
| Bad romance script, journeyman cast | 37 | 30–44 |

Reproduce with `npx tsx tools/dev/quality-scenarios.ts`.
