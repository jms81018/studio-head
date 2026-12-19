# Proposal: production as a live process

> **Status: proposal, not approved.** Nothing here is built. The economy stays as it is: every rule
> below is either timing, or turns an existing hidden roll into something the player can see and act
> on. Anything that would move money or quality on average is marked **(formula question)** and waits
> for the owner's answer.

## Why

Today a film is one roll. You greenlight it, wait 30 weeks, and the result arrives with a hidden
"troubled production" (−12 quality) or "lightning in a bottle" (+12) already baked in. TEW's shows are
built segment by segment; our films should be built week by week, with small decisions that have
visible results, and stories the paper can print.

## 1. Stages, and several films at once

Every film the studio owns sits in one of five stages. The hub's slate board becomes a production
board with one lane per stage, so you can see your whole operation at a glance.

| Stage | What happens | Typical length | Money |
|---|---|---|---|
| **Development** | You've bought the script. Optional rewrites, and you can attach a director or star with a hold. | Open-ended (a script can sit) | Script price paid on purchase |
| **Pre-production** | Greenlit. Budget committed, cast and crew booked, locations and sets. | 6 weeks (as today) | Budget and fees, paid as today |
| **Shooting** | The main event of production. A weekly status light: on schedule, behind, over budget. | 6–16 weeks by scope and genre (action and fantasy longer, comedy and horror shorter) | — |
| **Post-production** | Editing, effects, score, a test screening. | 6–20 weeks (effects-heavy genres and animation longer) | — |
| **Release** | Campaign, opening weekend, the run. | Campaign 4 weeks before, run up to 16 weeks | Marketing as today |

Default timings are chosen so a film greenlit today still opens about 30 weeks later on average, the
same lead time as now. That keeps the economy and the bots' slates where they are.

**Development is new.** Today a script either gets greenlit or leaves the desk. In the new flow you can
buy a script and hold it: commission a rewrite (costs weeks and a writer's fee, moves hidden script
quality up or down with some variance), attach a director, then greenlight when the cast is free. The
total cost of a film doesn't change; the script is simply paid when bought instead of at greenlight.
A held script slowly goes stale (its coverage grade can slip after a year or two), so the shelf can't
become a free warehouse.

### The limit on what a studio can run

Two caps, both in `balance.json`, both scaled by studio size:

| | Indie | Mini-major | Major |
|---|---|---|---|
| Scripts in development | 4 | 6 | 10 |
| Films between greenlight and release | 3 | 4 | 6 |

The second cap leaves room for the film counts the economy was tuned on: bots make up to 3 films a
year at an indie, 5 at a mid-size studio and 8 at a major. With 30-week lead times that's about 2, 3
and 5 films in progress at once on average. Releasing a film frees a slot the week it opens.

## 2. Schedules and delays

Each production gets a schedule at greenlight: start and end of shooting, end of post, a "ready by"
date, and the release date you picked. The gap between "ready by" and release is your **slack**. The
production board shows it as a coloured bar.

- Problems during the shoot and in post add weeks. Slack absorbs them silently.
- When delays eat all the slack, a memo asks what to do:
  - **Move the release.** Pick a new date. If the campaign has already started, the spend so far is
    lost and part of the hype goes with it.
  - **Rush post.** Keep the date, lose some quality (more for effects-heavy films).
  - **Overtime.** Keep the date and the quality, pay to run extra crews **(formula question: costs
    money)**.
- A director with low professionalism runs late more often; high consistency means fewer surprises.
  Delays are one of the ways hidden stats reveal themselves.

## 3. People booked elsewhere

Today a person is booked from greenlight for 20 weeks. In the new flow:

- **Actors** are booked for pre-production and shooting only, then they're free (press tours later
  pull them back for the release, in step 8).
- **Directors** stay through post-production.
- **Holds in development:** attaching someone to a script in development reserves them only from a
  planned start date, and the hold lapses if you don't greenlight by then. Rival films can take them in
  the meantime, so a hold is a plan, not a guarantee.

Conflicts come from delays. If your shoot overruns into an actor's next booking (usually a rival film,
since rivals hire real people), you get a memo:

- **Pay to keep them.** Their next producer gets a buyout, and the actor's relationship with you goes up
  **(formula question: costs money)**.
- **Shoot around them.** Finish their scenes first with doubles and rewrites. Small quality loss,
  larger for leads.
- **Let them go and recast.** Costs a new fee and two or three weeks of reshoots; fans react to the
  recast like any casting news.

The same rule works the other way: the casting screen already shows who is busy and when they're free,
and it will start showing holds and likely delays ("Kovac's current shoot is running long").

## 4. Problems during the shoot

These replace the hidden troubled-production roll. The **chance** of each comes from the same inputs
the troubled roll uses today (the worst ego against professionalism among the director and leads),
plus genre for injuries. Each problem arrives as a memo with two to four choices. Every memo has a
**default** (the line producer's call) that applies if you ignore it for a week, so "sim until" and
several films at once stay manageable.

| Problem | Where it comes from | Your choices |
|---|---|---|
| **Injury** | Stunt-heavy genres (action, fantasy, sci-fi) and the lead's age; a low-professionalism star skips the safety briefing | Shut down until they heal (weeks of delay); use a double (small quality loss, bigger in action); rewrite the part smaller (quality loss, no delay); recast (fee, reshoots, fan reaction) |
| **Over budget days** | Weather, slow setups, effects that don't work; more likely with an inexperienced or inconsistent director | Approve the overage **(formula question)**; cut scenes (quality loss, may drop a story beat); lean on the director (fast, but a high-ego director may walk); add weeks to the schedule |
| **Clash on set** | Two high-ego people, or a star and a director with opposite styles | Back the director; back the star; bring in a mediator (a week lost); fire one of them (the director is replaced or the star recast) |
| **A star walks** | A blow-up, a scandal, or a better offer for a big star whose fee has fallen behind their draw | Meet their demands (fee raise, script changes, ego goes up); talk them down (depends on relationship); replace them (recast and reshoot); write them out (quality loss, large for a lead) |
| **Reshoots** | A poor test screening in post, or dailies that look wrong | Full reshoots (weeks; recovers most of the gap to the film's potential); targeted pickups (cheaper, partial); a new ending (swaps a story beat, fans may react); release as is |
| **Great dailies** | Today's "lightning in a bottle" roll, made visible early | Lean in: more marketing, an earlier date, a festival push (step 8 hooks); or keep quiet and let it surprise |

How this keeps the economy unchanged:

- A film where you accept every default ends up, on average, with the same quality and cost as today.
  The quality loss from an unattended problem is the existing troubled penalty, split across the
  problems that actually happened.
- Good choices recover part of that loss at a price in time or money; bad choices make it worse. That
  is where a skilled player gains, the same way they gain from casting and release dates today.
- The bots learn the same choices: the beginner takes defaults, competent bots pick sensible fixes,
  experts pick the best fix for each film. Before anything ships I'd rerun the balance report and
  show you that the film mix and profitable years haven't moved for default play.

Each problem reveals something: how a star handles an injury shows professionalism, a clash shows ego,
a leaked set photo shows leak risk. Discovery stays core.

## 5. How this feeds the gossip column later

Every problem, decision and outcome is written to a short **production log** on the film (a few
compact lines each, trimmed to a summary at release so 40-year saves stay small). Each line carries:

- **What happened** (an injury, a clash, a walk-out, great dailies, a delay).
- **Who** was involved.
- **Who knows**: only the studio, the crew, or the press. Whether a line escapes the set depends on the
  leak risk of everyone involved, and on what you chose (a mediator keeps things quiet; firing someone
  makes headlines).

The gossip column will read this log: true stories that leaked, garbled versions, and pure invention
from unreliable sources. Learning which columnist is right becomes the skill. Rival films get the same
log in a lighter form, so the column has rumours about everyone's sets, not just yours. Until the
column exists, leaked lines go to the trade headlines and the ticker.

## 6. Building it

Three small steps, each playable and measured:

1. **Stages and schedules.** Development, per-film shoot and post lengths, the caps, bookings by stage,
   the production board. Timing only, no economy change.
2. **Problems and decisions.** Injuries, overruns, clashes, walk-outs and dailies, with defaults and bot
   policies, replacing the hidden troubled and lightning rolls. Balance report before and after.
3. **Post-production and delays.** Test screenings, reshoots, slack, moving a release, and booking
   conflicts after a delay.

## Questions for the owner

1. **Studio caps:** a hard limit (3, 4 or 6 films between greenlight and release by studio size), or a
   soft limit where extra films rent outside stages at a premium? I recommend the hard limit first; a
   soft limit costs money and so needs a formula decision.
2. **Money in incidents:** overages, overtime and buyouts need money from somewhere. I'd hold back a
   **contingency** of about 10% inside each production budget, paid at greenlight as today; problems
   draw on it, and whatever is left comes back after the shoot. The contingency would be set so the
   average film costs what it costs today, measured with the bots, and shown to you before it's
   switched on. The alternative is that problems cost only time and quality, never cash.
