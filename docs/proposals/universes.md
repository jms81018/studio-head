# Proposal: source material, characters and shared universes

> **Status: approved (December 2026)** with this split: step 7 builds the data groundwork only; version 1.1
> builds properties, rights, persistent characters, fidelity (the specific list, with the stance as a
> shortcut; the UI shows the top few sacred elements) and basic sequel and setup tracking; version 2 builds
> rival bidding, phases and crossovers. Nothing beyond step 7's groundwork is built yet. Numbers are starting guesses
> to tune with the balance tools, like every other number in `balance.json`.

The goal: modders can run large shared universes built on source material (comics, novels, games,
true stories, remakes), with a continuity web across films and, later, shows. The player should feel
the weight of it: rights that run out, fans who remember, characters who stay dead, and a five-film
plan that can unravel when one star walks away.

What exists today and is reused:
- `franchises.json`: a studio-owned film series with a `fanbase` (0–100). Sequels get
  `× (1 + franchiseWeight × fanbase / 100)` on the opening.
- `characters.json`: name, `franchiseId`, `archetype`, `popularity`.
- Story beats with `fanReaction`, `sequelSetup` and `requiresFranchise`.
- The permanent history book (`FilmRecord`, with `franchiseId` and credits).

Everything below extends those rather than replacing them.

---

## 1. Properties (source material)

A **property** is anything a film can be based on. An original film is a property too, so an original
hit can later be licensed, remade or turned into a universe.

### Rights holders (`rights_holders.json`)

The people you negotiate with.

| Field | Meaning |
|---|---|
| `kind` | `publisher`, `author`, `estate`, `game_company`, `studio`, `life_rights` (a real-life subject or their family), `public_domain` |
| `temperament` | `protective` (cares about fidelity, may refuse), `mercenary` (cares about money), `hands_off` (sells and forgets), `collaborative` (gives better terms to studios with good fidelity records) |
| `fidelityDemand` | 0–100: how much the holder pushes back on changes. Can be written into a deal as approval rights. |
| `relationships` | Mood toward each studio (save-side state, starts neutral, moves with deals, fidelity and broken promises). |

### Properties (`properties.json`)

| Field | Meaning |
|---|---|
| `kind` | `comic_series`, `novel`, `novel_series`, `game`, `true_story`, `play`, `film` (for remakes), `tv_series` (for later), `toy_line`, `original` |
| `holderId` | Rights holder. |
| `firstYear` and `popularity` | Popularity curve over time: `{ "1963": 40, "1978": 75, "1990": 55 }`, interpolated, so properties rise and fade by era. Era trend shifts (deferred) can bend it later. |
| `fanbase` | `size` (how many fans, 0–100) and `intensity` (how much they care, 0–100). Separate because 'many casual fans' plays differently from 'few fanatics'. |
| `awareness` | 0–100: how well the general public knows the name. A pre-sold title. |
| `prestige` | 0–100: what critics think of the source. |
| `sourceQuality` | 0–100: how good the underlying story is. Hidden like script quality, hinted by coverage. |
| `genres` | Genre affinities, like actors'. |
| `characters` | References to characters (see section 2). |
| `arcs` | References to story arcs (below). |
| `iconic` | The elements fans hold sacred, each with a `sacredness` 0–100 (see Fidelity below). |
| `continuityStrictness` | 0–100: how much this fanbase cares about continuity. Comic and game fans high, remake audiences low. |

**Story arcs** (`arcs.json`) are the adaptable stories inside a property: "The Long Dark", "The
Cartographer War". Each arc has:
- the characters it needs and the beats it supplies (a villain reveal, a death);
- `fanDemand`: how much fans want to see it;
- `scale`: one film, two-parter or event.

Adapting an arc spends it. Adapting it again is a retread: fans compare it with the earlier version.

**Kind modifiers** live in `balance.json`, not in code. That covers the critic bias against game
adaptations, the critic bonus for true stories, and remake nostalgia. Modders and eras can change them.

### Rights deals (save-side state)

| Deal | Cost | Terms |
|---|---|---|
| **Option** | Cheap, about 10% of the purchase price | Exclusive for N years (default 2). Production must start before the option ends, or the rights revert. One paid extension. |
| **License** | Full price, scaled by property heat, holder temperament and the studio's relationship | Covers N films or N years (default 7). Includes a **use-it-or-lose-it clause**: rights revert if no film is released for M years (default 5). May include holder approval rights, a cheaper price in exchange for fidelity promises. |
| **Purchase** | Very expensive, rare | Permanent ownership. Some holders never sell. |
| **Public domain** | Free and non-exclusive | Anyone can adapt it, so rivals may release a competing version in the same year. |

**Deadlines drive the game.** The in-tray warns at 18, 12, 6 and 3 months before an option or license
lapses ("Rights to *Sixty-Four* revert to Lodestar in six months. No film is in production."). That creates
TEW-style pressure to book something, even something cheap, to keep the rights. Rushed 'rights-keeper'
films are a real strategy with a real reputation cost: holders and fans notice.

Until rival studios run their own slates (version two), rival interest is abstract. Each available
property has a weekly chance that "the market" options it, based on heat. A rival's option can lapse
back to the market, which is how the base pack's 1985 opportunity below works.

### Fidelity and fan reaction to changes

When adapting, the player sets:
1. **A fidelity stance:** `faithful`, `adapted` or `in name only`.
2. **Specific changes**, picked from a menu built from the property's `iconic` list:
   change the origin, change the ending, cut or merge a character, change a defining trait of a
   character, shift the tone, move the setting, or invent a new character.

How it plays:
- **Faithful:** the script's hidden quality is pulled toward the source's quality, with low variance.
  Fans are happy. Great source plus faithful is the safe route; weak source plus faithful is faithfully
  weak.
- **Adapted or loose:** more variance, and the director's skill matters more. A great director can beat
  the source; a weak one loses what made it work.
- **Each change costs fan reaction** = sacredness × fan intensity × weight. A change can also earn
  general audience appeal or quality if it suits the genre, the era or the director, with variance.
  "Fans hated the trailer, the film was great" has to be possible.
- **Fans forgive a great film.** After release, a high audience score refunds part of the backlash for
  the next film and for the property's long-term mood.
- **True stories** use *accuracy* instead of fidelity. Changes raise drama but risk a controversy event
  if a living subject objects (it depends on life rights). Critics reward accuracy.
- **Remakes** take as source any `FilmRecord` in the history book, including the player's own old
  films. Nostalgia rises with the original's legacy and the years since, peaking around 20 to 30 years.
  Critics compare the remake's score against the original's.

---

## 2. Persistent characters

Characters are separate from actors and outlive them.

### Character data (`characters.json`, extended)

| Field | Meaning |
|---|---|
| `propertyId` | Replaces `franchiseId` as the main link (`franchiseId` stays valid). |
| `archetype`, `popularity` | As today. |
| `traits` | Canonical traits fans expect, used for casting fit: age range, build, tone (`brooding`, `wisecracking`), skills (`action`), and `iconic` flags. |
| `playingAge` | `{ min, max }`: the character's apparent age. Actors outside the range lose fit. |
| `startState` | `alive`, `dead`, `missing` or `unknown`, plus starting relationships. |

### Character state (save-side, `CharacterState`)

- **Status:** alive, dead (with the film where they died), missing, imprisoned, secret identity revealed,
  powers lost. Any status flag a beat or arc can set.
- **Relationships:** `ally`, `enemy`, `romance`, `family`, `mentor`, `rival`, each with a strength.
  Beats change them ("Harrow and Voss: romance, set in *Ironclad II*").
- **Portrayals:** for each actor, the films, years and how the role was received.
  - The best-received portrayal becomes the **definitive** one.
  - **Fan attachment** to that actor grows with each well-received film.
- **Popularity:** moves with the films. A breakout supporting character can earn a spin-off ("Fans want
  her own film" becomes a real demand in the in-tray).

### Recasting

Recasting happens when the actor won't return (ego, money, career), has aged out of the playing range,
or is unavailable. Deaths and recasting were deferred features; this design is where they will plug in.

- **Recast penalty** = fan attachment to the previous actor × the character's popularity × weight.
- **Ways to soften it:**
  - an in-story explanation beat (halves the penalty);
  - a time jump or alternate timeline;
  - a **legacy handoff**: someone new takes up the mantle, with a smaller penalty and a new attachment to
    build;
  - recasting with a bigger star (draw partly offsets it).
- **A recast that fans approve of** (very good fit) can turn positive: "the role they were born for".
  This uses the same against-type variance as casting does today.

### Death and resurrection

Killing a character is a beat: hype and quality now, a lost character later. Bringing a character back
is possible, with a fan hype bonus, but each resurrection lowers the universe's **canon trust** ("death
means nothing here"). After a few resurrections, deaths stop earning hype at all.

---

## 3. Universes and continuity

### Universes (`universes.json`)

A universe groups properties and franchises under one canon. Its fields:
- the properties and franchises it includes;
- an owner (a studio or a rights holder);
- `continuityStrictness`, taken from its properties;
- one or more **continuities**: the original, a 2009 reboot, an alternate timeline. Each continuity has
  its own facts and character states.

A reboot starts a new continuity. It wipes out continuity debt, but resets fan attachment and costs
canon trust with long-time fans.

### Nodes and edges

Every film (and, from version three, every show season or special) in a universe is a **node**:
- release date and in-universe timeline position (a year or an era label);
- which continuity it belongs to;
- characters and portrayals, the arcs it adapted, the facts it established, the setups it made and the
  setups it paid off.

**Edges:** `sequel_of`, `prequel_of`, `spinoff_of`, `crossover_of` (more than one parent),
`remake_of`, `reboot_of`, `pays_off` (setup → payoff) and `cameo_in`. The node's `kind`
(`film | series_season | special | short`) keeps TV in the model now without building it.

### Setups and payoffs

Setups come from the beats that already exist (post-credits scene, sequel setup, cameo, villain tease)
plus a new `mystery` beat. A setup records:
- what it points to (a character, an arc, a crossover);
- its strength;
- the date it was made.

Then:
- **Anticipation:** open setups add to the universe's anticipation pool, which feeds hype for any film
  that pays them off.
- **Decay:** setups lose about 15% of their strength a year as audiences forget.
- **Dangling threads:** a setup unpaid for 6 years becomes a dangling thread, a small permanent drag on
  canon trust. Fans remember the post-credits scene that went nowhere.
- **Payoff:** a film that pays off a setup gets hype and legacy scaled by the setup's strength after
  decay. A setup that pays off in the next film is worth less than one patiently built over three.

### Established facts

Facts are simple records: `{ subject, property, value, node }`, for example:
- *Kessler · status · dead · Ironclad II*
- *Voss · knows identity of · Harrow*
- *Port Meridian · mayor · Ada Crane*

They come from pack canon, beats and arcs. When a new film's choices contradict a fact (casting a dead
character with no resurrection beat, an arc that needs Kessler alive), that's a **continuity break**:
- **Severity** depends on how central the fact is.
- **Cost** = severity × universe strictness × fan intensity, taken from fan reaction and canon trust.
  Critics care a little.
- **Ways to soften it:** an explicit retcon beat (halves it), a different continuity, or a reboot.

The greenlight screen shows any break *before* you commit, the same way it shows busy actors today.
Breaks are a choice, not a trap.

### Crossovers

A crossover is a film with characters from two or more properties or franchises.
- **Rights:** it needs rights to all of them.
- **Fan turnout:** the combined fanbase, not simply the sum, because fans overlap (`fanbaseOverlap`).
- **Event status:** an event hype bonus.
- **Cost:** every returning star is expensive.
- **Crowding:** past about 6 major characters, each extra one costs quality, like the beat crowding rule
  today.

### Homework fatigue

Each node has a **required viewing** count: the earlier films it leans on (paid-off setups, crossover
characters, an arc started elsewhere). The first 2 are free. After that:
- the general audience shrinks for each extra film (fans don't care);
- critics dock a little for "not standalone".

Separately, **universe saturation** tracks how many universe films came out in the last year. Each film
adds fatigue, and fatigue fades over time. This is the franchise fatigue feature from the deferred list,
designed here.

### Phase planning

The player can draft a **phase plan**: an ordered set of planned films (not greenlit) with intended
setups, payoffs, crossovers, characters and target dates. The plan is a planning tool, and it changes
the game in four ways:
- **Announcing** a phase (optional, at a moment the player picks) turns part of the plan's anticipation
  into hype now, and raises the board's expectations.
- **Cancelling or reshuffling** announced films costs canon trust and board patience.
- **Advance warnings:** the plan flags rights that lapse before a planned date, actors whose contracts
  run out, playing-age problems, and continuity breaks the plan would cause.
- **A UI view:** the plan appears as a timeline with nodes and edges, in the design system's slate style.

### Multi-film contracts

Today actors are paid per film. Universes need deals over several films:
- **Multi-film deals:** N films within Y years for a named character. Cheaper per film up front
  (`multiFilmDiscount`), with an escalator for each film.
- **Options:** studio options on further films (the studio's choice) and actor outs (the actor's).
- **Leverage after a hit:** a hit raises the actor's leverage, so expect renegotiation demands. How hard
  they push depends on ego. An actor can refuse to return, and the chance depends on ego,
  professionalism, how the last film went and their career heat. Refusals lead to recasting.
- **Directors** can sign multi-film deals the same way.

---

## 4. How it feeds the game

All of this plugs into the multipliers the box office and quality models already have. In plain
English:

1. **Pre-sold title.** A well-known property makes marketing work harder: awareness from marketing is
   raised by up to 35% for a fully known name. A famous name needs less advertising.
2. **Fans are the floor.** Fan turnout adds to the opening in proportion to fanbase size. Today's
   `franchise` factor is replaced by a `property` factor. The base pack's numbers for existing
   franchises stay the same, so nothing in the current economy moves until we decide it should.
3. **Fan reaction amplifies.** Every film has a **fan reaction score** from −100 to +100, built before
   release from:
   - casting fit against the character's traits;
   - recasts against fan attachment;
   - fidelity choices against sacredness;
   - beats (killing a beloved character);
   - continuity breaks;
   - setups being paid off;
   - leaks and rumors.

   Fan turnout is multiplied by (1 + reaction × intensity). Intense fans react more in both directions.
   Part of the reaction (30%) spills into general hype, because loud fans move the press. Fans already
   react to casting in step 8, so this is where that feature lands.
4. **Fans front-load.** The bigger the fan share of the audience, the bigger the opening and the
   shorter the run: legs shrink by up to 25% for a fan-driven film.
5. **Source sets the script's starting point.** An adapted script's hidden quality is drawn toward the
   source's quality, more strongly the more faithful the adaptation. Loose adaptations widen the spread,
   and the director's execution decides which way it goes. The quality model stays: script, then
   director, then cast and budget. The source shifts where the script starts.
6. **Critics.** A per-kind bias (novels +3, true stories +4, games −4, remakes −3 before the comparison
   with the original), the property's prestige, small continuity penalties, and the homework
   penalty.
7. **Universe meters.** Each universe tracks **canon trust** (0–100), **fatigue** (0–100) and
   **anticipation** (the pool from open setups).
   - Trust scales how much fans give you the benefit of the doubt: fan reaction is shifted by
     (trust − 50) / 10.
   - Fatigue cuts the opening by 0.4% per point.
   - Anticipation feeds the hype of films that pay off setups.
8. **Legacy.** Paying off long-built setups, beloved definitive portrayals and successful crossovers
   add legacy. Records gain a "universe" column.

### Worked example (made-up numbers to show the mechanics)

*Third Rail* (1989), from Lodestar Comics: fanbase size 55 and intensity 80, awareness 60.
- The player casts a strong action lead slightly outside the character's playing age, changes the
  origin (sacredness 70) and kills the mentor (a fan-favourite).
- Fan reaction: casting −8, origin change −22, mentor death −10, mystery setup +4, giving −36.
- With intensity 80, fan turnout falls to 1 − 0.36 × 0.8 = about 71% of normal. About 30% of the
  reaction spills into general hype (about −11%).
- The pre-sold title still helps marketing (+21%).
- If the director is strong, the loose adaptation can land well above the source. A high audience
  score then refunds half the backlash before the sequel, and the post-credits setup waits to be paid
  off.

### Proposed `balance.json` block (starting guesses)

```json
"properties": {
  "_readme": "Source material. Opening × property factor; script quality pulled toward source quality.",
  "awarenessToMarketing": 0.35,
  "fanTurnoutWeight": 0.6,
  "fanReactionIntensity": 1.0,
  "fanReactionToHype": 0.3,
  "fanFrontload": 0.25,
  "sourcePull": { "faithful": 0.5, "adapted": 0.3, "in_name_only": 0.1 },
  "fidelityVariance": { "faithful": 0.7, "adapted": 1.0, "in_name_only": 1.4 },
  "changeCost": 0.35,
  "forgiveness": { "fromAudience": 75, "share": 0.5 },
  "kinds": {
    "comic_series": { "critic": -1 }, "novel": { "critic": 3 }, "game": { "critic": -4 },
    "true_story": { "critic": 4 }, "film": { "critic": -3, "nostalgiaPeakYears": 25, "nostalgia": 0.4 },
    "original": { "critic": 0 }
  }
},
"rights": {
  "optionShare": 0.1, "optionYears": 2, "optionExtensions": 1,
  "licenseYears": 7, "useItOrLoseItYears": 5,
  "warnMonths": [18, 12, 6, 3],
  "marketOptionChancePerWeek": 0.004,
  "approvalRightsDiscount": 0.25
},
"characters": {
  "recastAttachment": 0.4, "explainedRecast": 0.5, "legacyHandoff": 0.6,
  "attachmentPerFilm": 12, "playingAgeTolerance": 6,
  "resurrection": { "trustCost": 8, "hype": 6, "hypeLostPerUse": 2 }
},
"continuity": {
  "setupDecayPerYear": 0.15, "danglingAfterYears": 6, "danglingTrust": 3,
  "payoffHypePerStrength": 0.08, "payoffLegacyPerStrength": 0.5,
  "breakFanReactionPerSeverity": 6, "breakTrustPerSeverity": 5, "retconDiscount": 0.5, "breakCritic": 0.5,
  "homework": { "free": 2, "generalPerFilm": 0.06, "floor": 0.6, "criticPerFilm": -1.5 },
  "fatigue": { "perFilm": 12, "decayPerYear": 15, "freePerYear": 1, "openingPerPoint": 0.004 },
  "crossover": { "fanbaseOverlap": 0.5, "eventHype": 10, "freeCharacters": 6, "crowdingPerCharacter": 1.5 },
  "trustToFanReaction": 0.1,
  "announcement": { "hypeShare": 0.4, "cancelTrust": 6, "cancelBoard": 4 }
},
"contracts": {
  "multiFilmDiscount": 0.15, "escalatorPerFilm": 0.2,
  "leveragePerHitRoi": 0.25, "refuseReturnBase": 0.05, "refuseReturnPerEgo": 0.004
}
```

The balance report gains a universe section: 20-year bot runs with a universe-building bot, checking
that a well-run universe beats standalone films but can still collapse from fatigue, broken trust or a
lost star.

---

## 5. Content pack format additions

New files, all optional, merged and patched like the others (so the conflict log and Mods screen work
unchanged):

```
rights_holders.json   publishers, authors, estates, game companies, life rights
properties.json       source material
arcs.json             story arcs inside properties
universes.json        universes, continuities, canon facts
characters.json       (extended) propertyId, traits, playingAge, startState, relationships
films.json            (extended) history films can carry propertyId, universe node data, portrayals,
                      facts, setups, payoffs, so pre-start history has continuity
```

**Large shared universes across packs:**
- A universe pack can reference properties from other packs (with dependencies).
- One pack can add an arc or character to another pack's property with an ordinary record and a
  reference, and change canon with patches.
- A "canon pack" can patch a universe's facts. The conflict log already reports who changed what.
- Save cost stays small: the save holds only deals, character states, facts added during play and
  setup states. Pack canon isn't copied.

### The fictional example: Lodestar Comics (base pack)

A fictional publisher founded in 1952 in the fictional Port Meridian. It's protective of its characters,
and it was burned by a cheap 1981 film. All names are original; the details are about tone and
mechanics, not imitation.

```json
// rights_holders.json
[{ "id": "base:holder.lodestar", "name": "Lodestar Comics", "kind": "publisher", "founded": 1952,
   "temperament": "protective", "fidelityDemand": 70,
   "description": "Port Meridian's comic house. Still angry about the 1981 Third Rail film." }]

// properties.json (one shown)
[{ "id": "base:property.third_rail", "name": "Third Rail", "kind": "comic_series",
   "holderId": "base:holder.lodestar", "firstYear": 1963,
   "popularity": { "1963": 45, "1975": 70, "1985": 62, "1995": 50 },
   "fanbase": { "size": 55, "intensity": 80 }, "awareness": 60, "prestige": 45, "sourceQuality": 72,
   "genres": { "base:genre.action": 10, "base:genre.fantasy": 6 }, "continuityStrictness": 75,
   "characters": ["base:character.third_rail", "base:character.old_cass", "base:character.madame_vellum"],
   "arcs": ["base:arc.the_long_dark", "base:arc.vellum_ledger"],
   "iconic": [
     { "id": "origin", "label": "Struck by the third-rail lightning in the Meridian subway", "sacredness": 70 },
     { "id": "mentor", "label": "Old Cass, the retired signalman who trains him", "sacredness": 60 },
     { "id": "watch", "label": "Old Cass's stopped signalman's watch", "sacredness": 50 }
   ] }]
```

The line-up:

| Property | Kind | Since | Notes |
|---|---|---|---|
| **Third Rail** | comic series | 1963 | Night-shift subway engineer charged by the third rail, who keeps the tunnels under Port Meridian lit. Flagship. |
| **Sixty-Four** | comic series | 1979 | Ex-con chess hustler who sees three moves ahead. Antihero; small, intense fanbase. |
| **Nightdial** | comic series | 1971 | Late-night radio host who hears the city's thoughts as interference. |
| **Hollowmoor** | horror anthology | 1958 | A lighthouse keeper's ledger of the things the tide brings in. Cult, high prestige. |
| **The Late Watch** | team book | 1981 | The others band together against **the Cartographer**, who redraws the city's map overnight. The natural crossover. |

Arcs include **The Long Dark** (Third Rail loses his spark), **The Vellum Ledger** (Sixty-Four
against Madame Vellum, a crime boss who folds contracts into weapons), **Dead Air** (Nightdial), and the
event arc **The Cartographer War** (kills Old Cass; needs all four leads).

Pre-1985 history (in `films.json`):
- 1978: *Hollowmoor* B-movie, a low-budget cult hit.
- 1981: *Third Rail*, made by a rival on a cheap budget. It changed the origin and flopped.
  - The rival's license has a use-it-or-lose-it clause, so **the rights revert to Lodestar in
    1987.**
  - A 1985 start opens with a trade item about it. The player can court Lodestar, whose mood depends on
    their fidelity record, and land the reversion.

Lodestar also shows the other kinds of source:
- one prestige novel from a fictional author's estate;
- one true story with life rights;
- the existing **Ironclad** franchise, refiled as an `original` property owned by Ninth Circle.

---

## 6. Roadmap

The version one scope you set defers shared-universe continuity, franchise fatigue, chemistry, deaths
and recasting, and rival slates. This proposal respects that, but **step 7 should shape the data now**.
Authoring 300 actors' filmographies twice, once without characters and again with them, would waste
the most expensive work in the project.

**Changes to step 7 (if approved):**
1. **Schemas and loading** for `rights_holders`, `properties`, `arcs` and `universes`, plus the
   extended `characters` and `films`. The pack checker validates the references. The Database screen
   gets browse views. No new game rules yet.
2. **History authored with characters:** franchise films in the pre-1985 history record who played whom
   (portrayals), their property, and simple facts and setups. All of it is optional fields, so the
   cost is small at authoring time.
3. **Lodestar and the other example properties** go in the base pack.
4. **One tiny rule change:** today's `franchise` factor reads from the film's property or franchise
   fanbase, with the same numbers, so the economy doesn't move (and nothing changes in the economy
   without asking you).

**After version one (proposed order):**
- **Version 1.1, Properties and rights:**
  - Options, licenses and deadlines, plus abstract market interest.
  - Fidelity, changes and fan reaction to them.
  - Persistent character state and recasting.
  - Multi-film contracts.
  - Turning original hits into properties.
- **Version 2, with rival slates, Universes:** continuity nodes, setups and payoffs, facts and breaks,
  crossovers, homework and fatigue, phase plans, reboots and continuities. Rival studios bidding for
  rights and raiding contracts make the rights game real, so universes belong with rival slates.
- **Version 3, with TV and streaming:** series and seasons as nodes in the same web.
