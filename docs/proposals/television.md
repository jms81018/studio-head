# Proposal: television, and stories that cross between shows and films

> Status: **approved, in the order of section 8; T1 built, switched off (`tv.enabled`).** Selling to networks comes first; owning a network or a
> streaming service stays on the roadmap for later. The owner moved TV up from version three. It uses the node model in
> [universes.md](universes.md) and the characters in [character-pool.md](character-pool.md). Every number is a starting
> guess; none is switched on without 300 or more paired games and the owner's approval.

## The idea

You make shows and sell them to networks. A show is a long bet: steady work, a cast that grows with the audience, and little
profit until it has run for years. Films are one big night; shows are the weekly heartbeat between them.

## What exists and what's missing

- **Already there:** weekly turns, bookings by week, casts with parts, scripts and directors, gossip, board goals, a history
  book, property kind `tv_series`, and a universe design where a show's season is a node like a film.
- **Missing:** networks, shows and seasons, viewers, showrunners, contracts lasting several years, characters that survive a
  film, and any link between two productions.

## 1. Networks (`networks.json`, moddable)

| Field | Meaning |
|---|---|
| `kind` | broadcast, cable, premium, streaming (each with the years it exists) |
| `reach`, `audience` | How many homes, and who watches |
| `tastes` | Genres it wants, like studio specialties |
| `patience` | How long it keeps a weak show |
| `slots` | Nights and hours it fills, with lead-ins (not for streaming) |

- Networks are buyers, not opponents: you don't own one in this version. Owning a network or a service comes later.
- **Streaming** is only another kind of buyer from about 2013: it orders whole seasons, pays more up front, shares no viewing
  figures (you get a vague "they're happy") and leaves you no reruns to sell.

## 2. A show's life

| Stage | What you decide |
|---|---|
| **Pitch** | Concept, genre, characters, showrunner, half hour or hour, which networks to offer |
| **Pilot** | Cast the regulars, pick a pilot director, set the budget. The network says yes or no in May |
| **Season** | Order size (6, 10, 13 or 22 episodes), budget per episode, the season's big beats |
| **On the air** | One episode a week. Viewers move with quality, slot, lead-in, competition and word of mouth |
| **Mid-season** | More episodes ordered, a move to another night, or pulled early |
| **May** | **Renewed, cancelled or on the bubble.** You can lobby, cut your price, offer the show elsewhere, or end it on your terms |

- **Not episode by episode.** You book four to six moments a season (premiere, midseason twist, a death, a guest star, a
  crossover week, the finale), like story beats for films. The rest is simulated and shown as a line of viewers by week.
- **Quality drifts.** A season has its own script grade. Long runs tire; losing the showrunner or lead hurts; a good one can recover.
- **Ending well** (a planned finale) adds legacy and rerun value. Being cancelled on a cliffhanger leaves fans angry and stories open.

## 3. People

- **Showrunner:** a new role for producers and writers, the person type the player character step adds. They matter most to quality.
- **Regulars** sign for several seasons, with raises. That needs the contracts system.
- **Time:** a 22-episode season books a regular for about nine months, a 10-episode one for about five. Films fit in the summer break.
- **Fame:** a hit makes unknowns famous slowly and surely. Film stars cost far more than a show can usually pay.
- Guest stars and pilot directors are booked like cameos.

## 4. Money

- The network pays a fee per episode, usually less than the cost. **You carry the gap.**
- You earn it back from sales abroad, home video, and above all **reruns once a show passes about 88 episodes**.
- So season four is a real decision: losing money now for a payday later.
- Shows get their own lines in the Finances page, their own limit on how many you run at once by studio size, and board goals of their own.
- **A studio that makes no shows must play exactly as it does today.** Tested on identical games.

## 5. Stories that cross between shows and films

Every film and season in a universe is an entry on one timeline, tied to the same characters.

**What carries over**
- **Who:** the same character, played by the same actor. If they're busy or gone: recast, write them out, or use another version.
- **What happened to them:** alive, dead, changed sides, powers, relationships. A death in a show is a death in the films.
- **Open stories:** a setup in one (a season finale, a post-credits scene) waits to be paid off in another.

**Ways to connect two productions**

| Link | Example of use |
|---|---|
| **Guest spot** | A film character appears for an episode |
| **Crossover week** | Two or more of your shows tell one story over a few nights |
| **Spin-off** | A supporting character who breaks out gets their own show or film; it can be tried out inside a season |
| **Leads into** | A season sets up a film, or a film sets up a season |
| **Continues** | A film picks up a show's characters after it ends |

**How one affects the next, both ways**

| Effect | Rule of thumb |
|---|---|
| **Audience carries over** | A loved, widely seen lead-in lifts the next opening or premiere, a disliked one lowers it. Capped at about 15% either way |
| **Character popularity** | Rises or falls with each appearance, then feeds the next one |
| **Payoff** | Paying off a well-liked setup adds hype. Leaving it open for years loses it, and fans remember |
| **Homework** | You choose how much the next story depends on the last: *stands alone*, *better if you've seen it*, *essential*. Essential pleases fans most and puts off newcomers most, above all when few saw the show |
| **Timing** | If a film slips ahead of the season that sets it up, or the show is cancelled first, the setup is broken: rewrite, delay, or take the hit |

- A **Universe page** shows the timeline: entries in order, who is in each, open setups, and what breaks if a date moves.
- Shows and films from different studios can cross only with the rights to every borrowed character.
- Effects stay small and visible. A bad film with a great lead-in is still a bad film.

## 6. Screens

- **Projects** gets Films and Shows tabs; **Industry** gets Networks; **Calendar** shows seasons as bars above the weekends.
- A **show page**: viewers by week, seasons, cast, the network's mood, renewal odds in words.
- Hub: a weekly ratings top 10 beside the box office, and May renewals staged as an event, like opening weekend.

## 7. Packs, the importer and saves

- New files: `networks.json`, `shows.json` (with past seasons). Characters, arcs and universes are shared with films.
- The base game gets about ten invented networks and forty shows with a history.
- A replacement universe can bring its own. The importer would fetch networks, shows on the air at the start, and later shows as
  offers on roughly their real timing, like planned film slates. That data stays in the private pack.
- Saves keep a season as one line plus its weekly viewers, folded down after a few years. Thirty-year saves must stay under 2 MB.

## 8. Build order

| Step | What | Needs |
|---|---|---|
| **T1, built** (off; season moments, home video and board goals for shows still to come) | Networks, shows, seasons, viewers, renew or cancel, money | Producers (player character), contracts |
| **T2, built** (off; spin-offs tried out inside a season still to come) | Shared characters and crossovers across shows and films, the Universe page | T1, the character pool |
| **T3, built** (comes on with television; information only, so rivals' shows book nobody and don't compete with yours for viewers) | Rival studios' shows, ratings chart, May as an event | T1 |
| **T4, built** (`shows.json`; the importer writes it into the private mod) | Imported shows and networks | T1, planned slates |

T2's box office effects replace the separate "popularity and crossover effects" step of the character pool, so they are designed
and measured once.

**Where it fits:** box office fix, planned slates, break-even and fallout, player character, character pool (first half), contracts, then
T1 and T2, buying rights, T3 and T4, and after that release patterns and deeper production.

Contracts must therefore be designed for seasons as well as films from the start.

## Risks

- **Size.** This is the biggest addition since films themselves. Each step above is playable alone.
- **Time per week.** A weekly episode must not mean a weekly click: shows run themselves unless something needs you.
- **Economy.** Rerun money could make studios rich. It is measured with and without shows before anything is switched on.
