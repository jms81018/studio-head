# Proposal: the gossip column

> **Status: approved; built.** Step 1: sources, set/rival/casting rumors, track records, drift, leaks in
> the column. Step 2: behaviour and date rumors, source cards, confirmed-rumor narrowing (built, measured,
> off until the owner decides; numbers in DECISIONS.md).
> No money, hype or box office effect: the economy is unchanged.

## What it is

A column on the trade paper's front page, three to five items a week, under a name from the era skin
("The Whisper" in the 1985 skin). Each item is a rumor credited to a **source**. Some rumors are true,
some are garbled, some are invented. Which sources to believe is something you learn by watching who
gets it right: reading the column is a skill, as in TEW.

## Sources

About six fictional sources in the base pack (moddable, `gossip_sources.json`): a columnist, a
"studio insider", an agent who talks too much, a crew-room regular, a fan newsletter, a tabloid.

Each has:
- **Reliability** (hidden, 0–100): the chance a rumor they run is true.
- **Beats**: what they hear about (casting, sets, deals, rival projects, people's behaviour).
- **Leanings**: a source can favour or needle particular studios or stars (a columnist who loves
  Silver Harbor and never has a good word for yours).

You never see the reliability number. You see a **track record**: "Called it 7 of 9 this year",
built from rumors that have been settled. It's the same idea as hidden stats: the truth narrows as
evidence comes in.

## What the rumors are about

Every rumor is a **claim that settles later**, so the track record is earned, not asserted:

| Rumor | Where the truth comes from | Settles when |
|---|---|---|
| Trouble on your set ("‘Redline’ is a mess, {director} and {star} not speaking") | Your production log: lines the press learned about (today these become trade headlines) | Already true; confirmed when the film opens |
| Trouble or buzz on a rival film ("Silver Harbor's ‘Starfall’ is in trouble") | The rival film's quality, already decided when its slate is generated | Its reviews come out |
| Rival casting ("Kovac in talks for Ninth Circle's next") | Rival bookings, made weeks before they happen | The booking appears, or the window passes |
| Behaviour ("Dana Whitlock is a nightmare on set") | The person's true hidden stats (ego, professionalism) | Next time you or the press see it (an incident, a results reveal) |
| Release moves ("‘Moonrise’ may slip to Christmas") | Your film's slack and delays (step 3) | The date holds or moves |

A true rumor comes from the real data. A false one is made from the same templates with the facts
flipped or invented (the wrong star, trouble that isn't there). How often a source runs each depends
on its reliability.

When a rumor settles, the column sometimes says so ("Last month we said ‘Starfall’ was in trouble. The
reviews agree."), and the source's track record updates.

## What it does in the game

- **For you: information.** A reliable source's rumor about a rival film's quality tells you whether
  to open against it. Rumors about behaviour are hints about hidden stats before you hire someone.
  Rumors about rival casting tell you who'll be busy.
- **No effect on money, hype or box office** in this step. Hype, spoilers from leak-prone stars and
  **planted rumors** (you feed a story to a columnist as marketing, and it can backfire) belong with
  marketing and press tours in step 8.
- **Leaks move here.** Leaked production-log lines (step 2 and 3) go to the column instead of the
  headlines, credited to whichever source "got the story".

## Presentation

- The column sits in the front page's side column: headline, one or two sentences, source name.
- Clicking a source opens a small card: name, beats, track record, last few calls with ✓ or ✗.
- Later (step 9, talent profiles): a "rumor file" on each person, listing what's been said about them
  and what turned out true.

## Data and saves

- Pack files: `gossip_sources.json` (sources, beats, leanings, reliability) and rumor templates in the
  existing headline-list format, so mods can add sources and voices.
- Saves keep open rumors and about a year of settled ones; older ones fold into each source's yearly
  record (called / missed), so 40-year saves stay small.

## Build steps

1. Sources, rumor generation from the production log, rival films and rival casting, settling and track
   records, the column on the front page, leaks moved into it.
2. Behaviour rumors and release-date rumors, source cards.
3. (Step 8) Planted rumors and hype effects.

## Questions for the owner

1. **Should a settled behaviour rumor narrow a hidden-stat range?** If a reliable source said Whitlock
   is difficult and an incident confirms it, the range narrows a little more than the incident alone.
   It speeds up discovery but touches no money. I recommend yes, but it changes discovery rules, so
   it's your call.
2. **Should source reliability drift over time** (a columnist gets lazy, a new insider gets good
   access) or stay fixed per source? I recommend a slow drift, so the track record never stops mattering.
