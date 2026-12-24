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

Each performance is compared with **60** (a typical working professional).
**Bad performances hurt more than good ones help:** each point below 60 costs **0.35** quality,
each point above earns **0.2**. Actors are averaged within their role group (leads, supporting,
voice, cameo), and the groups are averaged with leads dominating (lead 1.0, voice 0.8,
supporting 0.35, cameo 0.05). So a terrible lead can't be hidden behind a good supporting cast.

**A great cast can't fully lift a weak story.** Positive cast effects are scaled down when the story
is below 70: a story of 35 gets only half the bonus. A bad cast always hurts in full, down to a floor of
**−18** however badly things stack.

**Casting against type is a gamble.** An actor whose fit is below 45 in a real role is cast against type.
Usually it goes worse than their fit suggests (−5 and a wide ±12 swing). But sometimes it's inspired:
the chance is 6% plus up to 12% more for high **range** (an actor's versatility), capped at 22%.
An inspired turn plays well above a typical professional, and critics and fans will make noise about it.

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
| …same, prestige drama actress miscast as lead | 56 | 47–66 |
| …same at double the budget | 68 | 61–75 |
| …same at half the budget | 47 | 40–55 |
| Bad script, great director, strong cast | 51 | 43–58 |
| Bad script, weak director, strong cast | 39 | 32–46 |
| Bad romance script, two big stars | 38 | 31–46 |
| Bad romance script, journeyman cast | 37 | 30–44 |

### Casting against type (average action script, 20,000 runs each)

| Lead | Quality | Inspired | When inspired | Otherwise |
|---|---|---|---|---|
| Cole Brannigan (action star, fit 68) | 64 | – | – | 64 |
| Agnes Thorley (54, drama, range 93, fit 36) | 54 | 16% | 67 | 52 |
| Same, director with no actor handling | 48 | 16% | 61 | 45 |
| A lead and supporting cast with every stat at 1 | 40 | 0% | – | 40 (cast hits the −18 floor) |

Reproduce with `npx tsx tools/dev/quality-scenarios.ts` and `npx tsx tools/dev/miscast.ts`.

## The hidden match (built, off)

`casting.match`: each actor has a hidden match with each part, rolled per save, `sd` quality points either way. Nothing in anybody's
history counts, so there is no right answer to look up. The cast's matches are weighed like their performances. Part of the luck
(`quality.noiseSd`) is taken away to make room, so films cast without looking are spread exactly as before. A few screen tests a film
read the match with some error; the results screen says who was born to play the part and who never found it.
