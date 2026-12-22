# Proposal: ensembles, characters and genre skills

> **Status: on** (owner approved, round 4 at the end). Characters, the new casting screen, "Cast the rest"
> and bigger casts are all live. Where the text differs from round 4, round 4 is right. Settings: `config/balance.json` → `casting`.
>
> Built differently from the text below: event films have one lead and one or two co-leads (never two full
> leads); fees below the lead shrink so a full cast costs what two supporting players do today, except that
> stars (draw 60 and up) never discount, or an unknown lead with a star co-lead would be cheap star power;
> stars won't take ensemble parts; ensemble parts are booked 8 weeks and cameos 2 under the overlap rule.

## Today

Every film casts three slots: a lead and two supporting players (two voices and one supporting in
animation). Slots have no character. Cast fees come to about 30% of the production budget, and the two
supporting players together cost about 84% of the lead's fee.

## 1. Ensemble size follows the film's scope

Scripts already have a scope (0.4 to 2.5; 1 is the usual size for the genre). Parts you must cast:

| Scope | Lead | Co-lead | Supporting | Ensemble | Cameo (optional) | You cast |
|---|---|---|---|---|---|---|
| Small (under 0.8) | 1 | – | 2 | – | 0–1 | 3 |
| Standard (0.8–1.3) | 1 | 0–1 | 2–3 | 1–2 | 0–1 | 4–7 |
| Big (1.3–1.8) | 1 | 1 | 3 | 3 | 0–2 | 8 |
| Event (over 1.8) or franchise | 1–2 | 1–2 | 4 | 4–6 | 0–3 | 10–14 |

Fourteen picks must not become a chore. **"Cast the rest"** fills any empty part with the casting
director's suggestion, inside a budget you set. You choose the parts you care about.

## 2. Role tiers

| Tier | What it does | Weight on quality today → proposed | Fee (share of a lead's) |
|---|---|---|---|
| Lead | Carries the film, sells the opening | 1.0 → 1.0 | 100% |
| Co-lead | Second name on the poster; counts toward star power at half weight | new, 0.6 | 70% |
| Supporting | Colors the film | 0.35 → 0.35 | 45% |
| Ensemble | Texture; as a group they matter, one alone barely | new, 0.15 | 15% |
| Cameo | Buzz only | 0.05 → 0.05 | 10% |

Quality already averages people *within* a tier, so a big cast doesn't automatically score higher.
**The new weights, the co-lead's share of star power and the new fees are formula changes.** They must
follow the usual rule: a typical cast reproduces today's quality, star power and cast cost on average,
measured over 300 or more paired games before switching on. The main risk is money: four to ten
extra fees on a big film. The fix I'd measure first is scaling the fees below lead so that a full cast
costs what today's three-person cast does.

## 3. Characters

Each script comes with named characters, so you cast someone *as* somebody:

> **Detective Ruth Calloway** · lead · female · 38–50 · driven, dry, haunted
> **Eddie Marsh** · co-lead · male · 25–35 · charming, reckless
> **The Commissioner** · supporting · any · 55+ · imposing

- **Fields:** name, tier, type (hero, villain, mentor, love interest, comic relief, authority...), gender
  (male, female or any), playing age, two or three traits, and importance.
- **Fit gets specific.** The casting table shows how someone suits *this character*: genre skill, age
  range, gender where the part asks for one, and type against the actor's persona tags.
- **Going outside the part is allowed.** Wrong age or type is a casting gamble under the existing
  against-type rule (more variance, occasionally inspired), not a wall. Changing a character's gender
  is a free rewrite for original scripts; for adapted characters it goes through the fidelity rules.
- **Data:** character templates by genre in a pack file (`character_types.json`), so mods can write their
  own. The film record already stores who played whom (`characterId` on each credit).
- **Later (version 1.1):** an adapted script takes its characters from the property (the `characters`
  file from step 7a), with their state, history and previous actors. Same screen, same slots.

Age and type fit would change quality, so they are a **formula question** too. I'd centre them so a
sensible pick scores what it does today.

## 4. Genre skills on screen

**Directors do have genre stats**: a comfort bonus or penalty per genre, on all 30. Actors have them too
(38 of the 300 have none listed). The engine already turns them into a 0–100 fit for any genre; the
screens only show the current film's.

**Display (no formula change):** on the casting and director screens and in the Database, all nine genres
per person as a compact strip, with the best two marked as strengths and anything clearly below their
own average as a weakness, sortable by any genre.

**What the strip will reveal.** Measured on everyone working in 1985, best genre against worst:

| | Median gap | Largest |
|---|---|---|
| Actors | 17.5 points | 58 |
| Directors | **6 points** | 12.5 |

A director's genre hardly matters today, so honest bars will look flat. If you want specialists to
feel like specialists, I'd double the director genre weight (`quality.director.genreAffinityPoints`,
0.5 → 1.0) and fill in more weaknesses in the data. That's a **formula change**: it needs your OK and a
paired measurement.

## Build order

1. Genre strips (display only).
2. Characters on scripts and bigger casts with "Cast the rest", with new parts at zero effect.
3. Measure weights, fees and character fit at neutral, then ask to switch on.

Bigger casts need the availability rule in [workload.md](workload.md) first, or fourteen people per film
will lock up the talent pool.

## Questions for the owner

1. Is "Cast the rest" the right answer to big casts, or should every part be hand-picked?
2. Should directors' genre skills matter more, as above?

## Measurement, round 1 (300 paired ten-year games each, Ninth Circle, 1985): two flaws found

| | Today | Normal size mix | Every film 8–14 roles |
|---|---|---|---|
| Best star free for a lead | 52.9% | 54.3% | 56.8% |
| First choice for a lead free | 47.7% | 44.2% | 34.6% |
| Top 20 names free for a lead | 78.7% | 80.6% | 90.5% |
| First two supporting choices free (non-stars) | 54.6% | 59.2% | 24.5% |
| Margin | 28.0% | 22.5% (−5.5 ±3.1) | 16.0% (−12.1 ±3.0) |
| Profitable years | 68.7% | 66.6% (−2.0 ±1.9) | 60.6% (−8.0 ±1.9) |

- A co-lead less famous than the lead was averaged in, so adding one lowered the film's star power. Now a co-lead
  can only add.
- The rivals' hiring share counted the extra parts of full casts, so they hired fewer stars as leads (12 a year at
  work instead of 24 with 8–14 roles everywhere). Now it counts only the hires it made before.

Round 2 re-measures with both fixed. Everything stays off.

## Measurement, round 2: both flaws fixed (300 paired ten-year games each)

| | Today | Normal size mix | Every film 8–14 roles |
|---|---|---|---|
| Best star free for a lead | 52.9% | 52.2% (−0.8 ±1.3) | 41.0% (−12.0 ±1.3) |
| First choice for a lead free | 47.7% | 42.8% (−4.8 ±1.2) | 27.1% (−20.5 ±1.2) |
| Top 20 names free for a lead | 78.7% | 76.4% (−2.3 ±0.3) | 64.2% (−14.5 ±0.4) |
| First two supporting choices free (non-stars) | 54.6% | 58.0% (+3.4 ±1.0) | 20.3% (−34.3 ±1.0) |
| Mid-level actors (draw 40–59): films a year | 1.2 | 3.6 | 5.8 |
| Margin | 28.0% | 31.2% (+3.2 ±3.5) | 33.4% (+5.4 ±3.3) |
| Profitable years | 68.7% | 70.1% (+1.5 ±1.8) | 69.6% (+0.9 ±1.9) |
| Critic score | 68.1 | 67.9 (−0.2 ±0.3) | 66.8 (−1.3 ±0.4) |

Recommendation: switch on the normal size mix. Making every film 8–14 roles is a stress test, not a setting: about
230 working actors can't fill it. Waiting for the owner.

**Save size** (one 40-year game each): 0.69 MB compressed today, 0.96 MB with full casts; loading stays at about 0.1 to 0.3 seconds (goal: under 2 MB and 1 second).

## Round 3: bigger casts and director specialties together (300 paired games each)

Normal mix of sizes, narrow availability, bigger rival casts, plus the approved director change. The owner's limits:
margin and profitable years within about 3 points of today, first choice for a lead at most about 6 points less often free.

| | 1985 today | 1985 both | 2005 today | 2005 both |
|---|---|---|---|---|
| Margin | 28.0% | 33.8% (+5.8 ±3.3) | 1.4% | 1.4% (0.0 ±2.7) |
| Profitable years | 68.7% | 71.3% (+2.7 ±1.9) | 53.0% | 51.9% (−1.1 ±2.2) |
| First choice for a lead free | 47.7% | 42.6% (−5.1 ±1.1) | 52.3% | 47.0% (−5.4 ±1.2) |
| Best star free for a lead | 52.9% | 51.8% (−1.1 ±1.2) | 66.8% | 67.4% (+0.6 ±1.5) |
| First two supporting choices free | 54.6% | 58.4% (+3.8 ±0.9) | 54.7% | 64.1% (+9.4 ±1.0) |
| Films a year, draw 40-59 | 1.2 | 3.6 | 1.2 | 3.3 |
| Critic score | 68.1 | 67.6 (−0.5 ±0.3) | 65.4 | 65.2 (−0.2 ±0.5) |

**The 1985 margin misses the limit, so both stay off.** Cost per film is unchanged there; openings are 3.4% bigger. Main
suspect: a co-lead adds star power and never lowers it. Being tested: co-leads adding none, and directors alone.

**Follow-up (1985, the same 300 games, margin against today's 28.0%):** directors alone +0.6 ±2.9 (profitable years
−0.2 ±1.5, critics −0.5 ±0.3); bigger casts alone +3.2 ±3.5; both, with co-leads adding no star power, +3.0 ±3.2. So the
co-lead bonus is worth about 2.8 ±2.1 points. The rest fits a second flaw: a bigger cast was meant to cost what three
people do, but fees come out about 9% lower. Being tested: co-lead share 0.25 and the shared supporting fees x2.2, which
in a 24-game calibration should bring fees level with today.

## Round 4: the adjusted version (300 paired games each, director change included)

Co-lead star power share 0.25 (was 0.5); shared supporting fees x2.2, never above someone's full rate.

| | 1985 today | 1985 adjusted | 2005 today | 2005 adjusted |
|---|---|---|---|---|
| Margin | 28.0% | 30.3% (+2.3 ±3.1) | 1.4% | 1.8% (+0.4 ±2.6) |
| Profitable years | 68.7% | 68.9% (+0.3 ±1.9) | 53.0% | 52.4% (−0.6 ±2.1) |
| First choice for a lead free | 47.7% | 43.4% (−4.3 ±1.2) | 52.3% | 47.3% (−5.0 ±1.3) |
| Best star free for a lead | 52.9% | 52.7% (−0.2 ±1.2) | 66.8% | 66.9% (+0.2 ±1.5) |
| First two supporting choices free | 54.6% | 60.3% (+5.8 ±1.0) | 54.7% | 65.0% (+10.3 ±1.0) |
| Films a year, draw 40-59 | 1.2 | 3.6 | 1.2 | 3.3 |
| Critic score | 68.1 | 67.4 (−0.7 ±0.3) | 65.4 | 65.5 (+0.1 ±0.6) |

**Every limit is met.** Correction to the follow-up above: the higher fees did NOT bring total fees level with today (still
about 2 points less of a film's cost in 1985); the bot hires cheaper supporting players instead, and the 24-game calibration was noise.
For the same people, the parts below the lead now cost about twice the first version: full rate on a small or standard film,
about 79% on a big one and 55% on an event film. Approved and switched on.
