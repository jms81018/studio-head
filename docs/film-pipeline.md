# From pitch to results

How one film moves through the simulation. Quality has its own page: [quality-model.md](quality-model.md).
Every number lives in `config/balance.json`. Try it: `npx tsx tools/dev/one-film.ts [seed] [lead] [genre]`.

## 1. Pitch

A pitch is a title, logline, genre and scale (how big a production it needs) with a **hidden quality**.
The player sees a script reader's **coverage grade** (A to F): the true quality plus noise. A good script
usually gets good coverage, but not always.

Scripts cost money: a share of the budget the script needs, from about 2% for a D to 22% for an A.
Well-reviewed writers ask for more, so a great script is a real investment.

**The pitch desk** (`pitch.desk` in balance.json) shows four pitches, at most one per genre. So that a
desk rarely feels hopeless, when none of the four is decent (true quality 60 or more) there's an 85%
chance the worst is swapped for a decent script in the same genre. Studio prestige shifts every script's
quality by up to ±4 points (prestige 100 gives +4, prestige 0 gives −4): good writers bring their work to
prestigious lots. Result: about 9 desks in 10 have something worth making, and about 1 in 10 is still
grim. Writer relationships will shift the odds later.

## 2. Casting costs real money

Every actor has a **market rate** that rises steeply with their *current* draw. A draw-90 star costs more
than four times a draw-50 actor. Their quoted fee (from the data) follows their draw up and down, but it
can never fall below 60% of market rate. So a big name is never cheap, even if a mod says so. Ego adds a
premium. Leads pay full fee, voice roles 60%, supporting 45%, cameos 10%. Directors are priced the same
way from their reputation.

**Cheap skill.** The market prices what it has seen. An actor's fee is based on draw plus, once they
have a track record, their acting skill; a newcomer is priced on fame alone. Directors start priced as
journeymen and move to their real level over about ten years. So a gifted unknown costs what an unknown
costs, and finding one is a real edge.

Fees are paid **on top of** the production budget. Stars don't eat into the money on screen, but they
eat into profit.

## 3. Story beats

The player books key moments: twists, deaths, cameos, villain reveals, post-credits scenes, sequel bait,
ambiguous endings, love stories. Each beat changes quality depending on the director: a twist lands
with a skilled director and falls flat with a weak one. Beats also change hype, audience score and
franchise fans' reaction. Up to 3 beats are free; each one beyond that costs quality (an overstuffed
story). Beats carry content tags for the ratings system (step 8).

## 4. Critics and audiences

**Critics** are named people with tastes: the highbrow who hates horror, the TV populist who loves
action, the auteurist who rewards visionary directors, the family-values reviewer, the contrarian who
swings wildly. Each critic's score is the film's quality bent by their biases, plus a quote in their voice.
The headline critic score weights critics by influence.

**Audiences** start from quality too, but forgive more: they reward charisma, a director's commercial
instincts, spectacle, and stars they like. A crowd-pleasing star vehicle can score 15+ points higher
with audiences than with critics.

An **inspired against-type performance** gives critics +5, audiences +6 and 10% opening buzz.

## 5. Release and box office

**Opening weekend** = a baseline for the era, multiplied by:
- **Season:** summer and the holidays are big, January and September quiet.
- **Genre audience size.**
- **Star power:** draw 80 ≈ ×1.4, draw 30 ≈ ×0.8. *This is where stars earn their fee.*
- **Franchise fans** for sequels, adjusted by beats that please or upset them.
- **Reviews:** a little.
- **Marketing:** with diminishing returns. Double the usual spend buys about 30% more, not 100%.
  Spending nothing is crippling.
- **Spectacle:** big-budget action looks big in trailers.
- **The studio's domestic distribution reach.**
- **Hype from story beats.**
- **Competition:** rival films in the same and nearby weeks. A crowded weekend hurts.
- **Luck:** the occasional sleeper or inexplicable bomb. Spectacle genres are luckier and unluckier
  (genre `volatility`).
- **Market size:** wide releases grew the audience a film can reach over the eras.

**Legs** (total domestic ÷ opening weekend) come mostly from **audience score** (word of mouth), then
reviews and later competition. A star on a bad script opens big and then collapses.

**Breakout:** a loved spectacle film keeps running far past its opening (genre `breakout`), while a
drama's results stay close to the middle. Big-budget spectacle is high risk, high reward; drama and
horror are the safe, low-ceiling choice.

**International** gross is a share of domestic that grows by era (international markets were smaller in
1985 than in 2015), adjusted by genre, international distribution and star power abroad.

**Background releases:** rival studios' films fill the calendar around every release (about 2.5 a week,
more in summer). They compete for screens and go into the history book. Rival studios planning real
slates comes after version one.

## 6. Money

The studio keeps 50% of the domestic gross and 40% of international, plus **home video and TV**, a share
of the domestic gross that changes by era: small in the 1970s, big in the VHS and DVD years, smaller
again later. Total cost = script + production budget + fees + marketing. Studios also pay yearly
running costs by size; those come out of the studio's profit, not each film's.

ROI = studio revenue ÷ total cost. Verdicts: **Smash** ≥ 2.5, **Hit** ≥ 1.5, **Modest success** ≥ 1.05,
**Disappointment** ≥ 0.75, **Flop** below.

## 7. Aftermath

- **Draw falls after flops and rises, by less, after hits.** A flop costs the leads 2 to 8 draw (worse the
  deeper the flop). A hit earns 1 to 4. Supporting players get half, cameos nothing. An inspired
  against-type turn adds +3 whatever the result. These are permanent stat changes in the save, so they
  also change what the actor charges next time.
- **Legacy points:** critic acclaim above 70, audience love above 70, box office well above the era's
  typical hit, plus bonuses for inspired turns and lightning-in-a-bottle productions.
- **Hidden stats get discovered.** After every film, the ranges for the cast's and director's consistency
  narrow, along with the leads' and director's professionalism. A troubled production exposes ego
  and professionalism much faster. The truth stays at a random spot inside each range.

## Why it did what it did

The results screen gives up to three plain reasons, built by `explainResult` (engine/sim/explain.ts)
from the box office factors: an unknown lead ("Opened small: nobody knew the lead."), a star who sold
it, thin marketing, crowded weekends, the season, word of mouth, a breakout, harsh critics, a troubled
shoot, a thin budget on screen, miscasting, fees eating the profit, and home video rescuing a theatrical
loss. Reasons that match the outcome come first (why a flop flopped, why a hit hit).
