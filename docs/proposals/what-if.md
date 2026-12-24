# Proposal: What If

> Status: **approved. W1 is built** (scenarios, the picker, the clash check and the log of decisions); the rest is not. Any real decision in film or TV history can go differently, and the
> world reacts. No real names in this file: they belong in the private pack. Every number is a starting guess, needs the owner's
> approval, and is measured over 300 or more paired games first.

**Owner's decisions:**
- Neutral wording about real people: **built** (`tone` in `docs/content-packs.md`), on for every replacement universe unless its pack asks for the full voice.
- Planned films run up to today as *possible* projects. None is ever forced to happen.
- Real results are imported for the comparison screen only. A film's results stay hidden until its date has passed in the game, and
  a test must show they never affect the simulation.
- A scenario may change films finished before the start: the film gets new results and the people involved have their fame moved by
  the difference. The rest of history is left alone.

## The idea in one paragraph

A game with a planned slate is a list of **decisions** somebody made: who plays the part, who directs, whether it gets made, when, by
whom. Today those decisions arrive as facts. What If turns each into something that can be changed: by you, by a rival, or by
a scenario picked at New Game. The game then plays on from the changed decision with its normal rules. Nothing knows how real life turned
out, except one screen that compares the two at your request.

## What already works, and what is missing

| Area | Works today | Planned already | Missing |
|---|---|---|---|
| Casting | Any actor in any part of your own film; fans react to casting before release | Characters who last, portrayals, recasting ([universes](universes.md), [character pool](character-pool.md)) | Changing a film that is already cast; bringing an actor back |
| Crew | You hire the director; a star or director can clash or walk out | Contracts; showrunners with [television](television.md) | Firing and replacing a director mid-film; writers |
| Projects | Greenlight, move a date, reshoot, let an offer lapse | Keep, change, cancel or pass on planned films ([slates](real-slate.md)) | Dead projects to revive; reboots; film to show |
| Ownership | Studios have owners' numbers only | Buying character rights | Studios being bought and sold |
| Universes | The data format: links, setups, continuities | Crossovers, phases, character deaths | All of the play |
| World | Rivals make films by size and specialty; careers rise and fall; each save rolls newcomers' potential | Rivals take films you pass on | Rivals choosing differently from history |
| Compare | Records and history of your own world | | A copy of real life to compare with |
| Scenarios | Replacement universes and mods load at New Game | | Scenario files |

**Already true:** quality never looks at real life. It comes from script, director, cast fit, budget and luck, and planned films roll
their script grade fresh in every save.

## 1. Decisions

Each planned film or show carries a few decision points. All use one record, so you, rivals and scenarios change things the same way and
everything lands in one log.

| Decision | Choices | When it can still change |
|---|---|---|
| `cast` | Anyone free, for any part | Until the shoot; after that it means reshoots |
| `crew` | Hire, fire, keep or bring back a director, writer or showrunner | Until post; after that, a different cut |
| `project` | Make, cancel, delay, revive, reboot, turn into a show or film | Until release |
| `owner` | Who owns a studio, a property or a character | When a sale is possible |
| `universe` | Join or split franchises, reorder a phase, kill or save a character | Until the film that settles it opens |

- **Projects in the air.** Films that happened later, and films that nearly happened, are kept as ideas with conditions (the rights
  holder, an earlier film, a person alive and working) and a rough window. They are never scheduled by force. If the conditions break, the
  idea waits, moves to someone else, or dies.
- **Already finished films** are fixed when you start, unless a scenario changes them.

## 2. What follows

**Quality: no answer key.** Each actor and character get a hidden match, rolled per save around what you can see: genre fit, age,
type, range and charisma. The historical choice gets no bonus. Screen tests, gossip and results reveal the match. Director, chemistry
(at most about four points either way, as agreed) and timing do the rest.

**Fans, in two beats**

| Beat | What moves it | Effect |
|---|---|---|
| **The announcement** | How well they fit the part on paper, how loved the character is, how attached fans are to the last actor, how the last one left | Hype up or down, and headlines |
| **After opening** | How good the film and the performance were | Fans change their minds. Backlash plus a great performance is the best publicity there is; a loved choice in a bad film sours |

Fans remember, so the second film starts from the verdict and not from the announcement.

**Careers**
- The part's fame goes to whoever plays it, through today's fame rules. Nobody is owed a career.
- Whoever lost it is free for those months, so another studio may cast them. A few are marked "what happened to" and followed in the news.
- A well-known later role is only an idea in the air: if the person is a star already, or was never discovered, it goes elsewhere.

**Undoing things costs**

| Change | Cost |
|---|---|
| Fire someone under contract | Their fee or a settlement; their goodwill and their friends' |
| Recast before the shoot | The new fee, some weeks |
| Recast during it | Reshoot the finished share, delay |
| New director in post | Reshoots or a new cut; quality can go either way |
| Bring back someone replaced | A higher price, unless you parted well |
| Cancel | Money spent so far, fans' trust, the board's patience |

## 3. The rest of the world

Rivals use the same decisions. How often they differ from history is a New Game setting:

| Setting | Decisions that differ (start) | Feels like |
|---|---|---|
| **Historical** | about 1 in 20, small ones | Real life, until you interfere |
| **Realistic** (default) | about 1 in 5, some big | A believable other world |
| **Chaos** | more than half, anything goes | Every save is another planet |

- **Knock-on changes are not counted.** If a star is busy with you, the rival has to choose again whatever the setting.
- A rival chooses for reasons it could have had: fit, price, who is free, its last results.
- **People leave jobs for professional reasons only:** schedule, money, creative differences.

## 4. Your timeline

A tab in History, **Your world and real life**:
- **Turning points:** each big difference in date order, who caused it (you, a rival, a scenario) and what it set off.
- **Who played whom**, side by side. **What got made**, only there, only here, moved, or changed hands. **Box office**, by film and year.
- **How far apart** the worlds are, in one line.
- A switch hides real life for things that haven't happened in your game, on by default.
- **News** calls out the big ones as stories in your world ("the part three actors turned down"), never by mentioning real life.

**Needs a change of an earlier decision.** The slate plan imports no real results. This screen needs them. They would sit in a separate
`reality.json` in the private pack that only this screen reads. A test makes sure the simulation gives the same game with and without it.

## 5. Scenarios

Files in `scenarios/` inside any pack, so mods can carry them:

```json
{
  "id": "mypack:scenario.other_lead",
  "name": "Someone else in the mask",
  "about": "What if the understudy had got the part?",
  "startYear": 1985,
  "changes": [
    { "do": "cast", "film": "mypack:film.mask", "part": "lead", "person": "mypack:actor.understudy" },
    { "do": "project", "film": "mypack:film.lost_sequel", "to": "make", "year": 1987 }
  ]
}
```

- **Pick several at New Game.** Each lists what it changes. Two clash when they change the same thing to different values, or one removes
  something another needs. You see which and why, and choose a winner or drop one.
- The save keeps its scenarios, so it still loads if the mod is gone.
- The pack checker reports missing people, impossible dates and changes that do nothing.
- **Before the first day:** a scenario may also change a finished film. That film gets new simulated results, and the fame
  of the people changed moves by the difference. The rest of history stays. It is a new opening position, not a replay of the past.
- The base game ships a few with its invented people. An in-game editor comes later, using the same file.

## Real people

- **No invented scandals or crimes**, and no invented private lives, health or addictions, in any pack with real people. No made-up quotes
  credited to them.
- Reasons for leaving are professional. Difficult-to-work-with stays a hidden number rolled per save, not a claim.
- **Found while writing this:** some of today's rumor and memo lines were written for invented people: "tantrums", "going through
  something", "turning up late, when turning up at all", and a few that put words in a director's mouth. In a universe of real people they
  break this rule. Fix: a universe can ask for `"tone": "professional"`, which swaps those lines for neutral ones (schedule,
  notes, creative differences). The base universe keeps its full voice.

## What touches money (each needs approval)

1. Fans' announcement and verdict on opening hype. 2. The hidden match on quality, replacing part of today's luck, so that the
overall spread stays the same. 3. Costs of firing, recasting and cancelling. 4. Rival drift, which changes who is free and what opens when.
5. Buying and selling studios.

With no scenario, no change by you and rivals on Historical at zero, a game must be identical to one without this system.

## Build order

| Step | What | Comes with |
|---|---|---|
| **W1** | Decision records and log, on planned films; the professional tone; scenario files (cast, crew, project) with the picker and clash check | Planned slates |
| **W2** | Rivals' drift and the three settings. **Built, off** (`plannedFilms.drift.enabled`) until measured and approved | Planned slates, last step |
| **W3** | Your timeline and news callouts. **Built** | After W2 |
| **W4** | Hidden match, the two fan beats, recasting between films. **Built**; the match (`casting.match`) and fans' effect on the opening (`characters.fans`) are off until measured and approved | Character pool |
| **W5** | Firing, bringing back, buyouts | Contracts |
| **W6** | Shows: turn into a show, showrunners, cancel and revive. **Built**, off with television (`tv.enabled`) | Television |
| **W7** | Universes: connect, split, phases, kill or save. **Built**; what carries over is off (`tv.links.enabled`) | Television step T2 |
| **W8** | Ownership of characters (**built**), then of studios (see below) | Buying rights |
| **W9** | Scenario editor: a Scenarios tab in the database editor. **Built** | Database editor work |

W1 to W3 come early because planned films need most of it anyway, and building the slate on decision records costs little now and a
rewrite later. The rest adds a layer to systems already in the approved order, so that order doesn't change.

## Risks

- **Size:** the widest system so far. Each step is playable alone.
- **How far ahead real films go.** The slate stops after three years. Famous later decisions need ideas for later years. More ideas means more
  attached people and a longer import.
- **Who played whom** is patchy in the structured source: it names the character for only 21% (2012) to 30% (2017) of listed
  cast members of well-known films. Articles' cast lists hold most of the rest and would need their own reader.
- **Thirty-year saves:** the log keeps only differences, one short line each.

# Owning studios: a proposal (nothing built)

Works can change hands now: in a scenario for free, and by sale once rivals deal in rights. Studios can't yet. Three sizes of the idea:

| Size | What you get | What it needs |
|---|---|---|
| **A. Scenarios only** | "What if this studio belonged to that one": the owned studio's works count as the owner's. It keeps making its own films | Little; no money rules |
| **B. Buy a rival's library** | Its works and characters come over in one deal. The studio carries on without them | A price, and a reason for it to sell |
| **C. Buy the whole studio** | Two sets of films, staff and budgets under you | Real accounts for rivals, a second slate to run, a new board goal. A big step |

Suggestion: **A** with the scenario editor and **B** after rivals' rights deals are measured. **C** stays on the roadmap, together with owning a
network, because both need rivals with real money.
