# Content pack format (formatVersion 1)

A content pack is a folder. The base game (`packs/base`) uses exactly this format, so anything the
base game can do, a pack can do.

```
my-pack/
├─ pack.json            required: the manifest
├─ actors.json          a JSON array of records…
├─ actors/              …or a folder of files, each an array or a single record (merged)
├─ directors.json
├─ executives.json       producers and studio bosses
├─ studios.json
├─ networks.json         who buys television shows
├─ festivals.json        film festivals
├─ awards.json           who gives awards, when, and for what
├─ shows.json            television shows running at the start or due later
├─ genres.json
├─ franchises.json
├─ characters.json
├─ character_types.json the kinds of characters original scripts have (detective, usurper, nosy neighbor…)
├─ films.json           historical films (careers and records before the start year)
├─ planned_films.json   films studios are due to release after the start (see "Planned films")
├─ critics.json         named critics with biases, tastes and signature quotes
├─ gossip_sources.json  columnists and tipsters for the gossip column
├─ agents.json          talent agents who write to the player with offers
├─ board_goals.json     goals the board can set each year
├─ people_records.json  records people and studios can hold
├─ story_beats.json     bookable story moments (twists, deaths, cameos…)
├─ story_combos.json    story moments that lift or spoil each other
├─ story_kinds.json     kinds of story across genres (heist, superhero, slasher…)
├─ rating_rules.json    ratings and the content each allows, by era
├─ titles.json          word lists (merged across packs): film title patterns and words
├─ loglines.json        word lists: logline templates, heroes, goals, threats
├─ quotes.json          word lists: review quotes by tier (rave, positive, mixed, pan)
├─ headlines.json       word lists: trade paper headlines and in-tray memos (see below)
├─ eras.json            era skins: how the game looks in a span of years (see below)
├─ backgrounds.json     word list: what a studio head did before (`studio_head`)
├─ names.json           word lists: first and last names for generated people, and names to avoid
├─ rights_holders.json  publishers, authors, estates, game companies, life rights (source material)
├─ properties.json      source material: comics, novels, games, true stories, remakes
├─ arcs.json            storylines inside a property that a film can adapt
├─ universes.json       shared universes: properties and franchises with one canon
├─ patches.json         field-level changes to records from any pack
└─ images/              portraits, logos (png, jpg, webp, gif, svg), fonts (woff2, woff, ttf, otf)
```

Reserved for later steps (accepted now, not read yet): `content_tags`, `rating_rules`, `events`.
Other `.json` files produce a warning.

**Word lists** (`titles`, `loglines`, `quotes`, `names`, `headlines`) are JSON objects of string arrays.
Unlike records, they merge: every pack's words are added to the pool. Templates use `{placeholders}`.

## pack.json

| field | | |
|---|---|---|
| `id` | required | lowercase letters, digits, `_`, `-`. Prefix for this pack's record ids |
| `name`, `version` | required | version is semver, e.g. `1.0.0` |
| `formatVersion` | required | `1` |
| `author`, `description` | optional | |
| `dependencies` | optional | pack ids that must be present; they load first |
| `loadAfter` | optional | pack ids that load first *if present* |
| `currencyYear` | optional, default 1985 | which year's dollars salaries, cash and typical budgets use |
| `historyThroughYear` | optional | last year covered by `films.json` |
| `universe` | optional | makes the pack a replacement universe (see below) |
| `ext` | optional | free-form extension data |

## Ids

`<pack>:<type>.<slug>`, e.g. `base:actor.dana_whitlock`, `my_mod:studio.nova_pictures`.
The type must match the file (`actor` in actors, `film` in films…). New records use your own pack
id; to **replace** a record from another pack, reuse its id exactly.

## Load order and merge rules

1. Packs with missing dependencies are skipped (and so are packs depending on them).
2. Order: dependencies and `loadAfter` first; ties → `base` first, then alphabetical by id.
3. Each pack's records load, then its `patches.json`.
4. A record with an existing id **replaces** the earlier one entirely.
5. A patch changes only the listed fields (dotted paths like `"stats.draw"`). The patched record is
   re-validated; an invalid patch is rejected and the record stays as it was.
6. `{ "target": "...", "remove": true }` deletes a record. Dangling references are reported.

Every replace, patch and removal is logged and shown in the in-game Mods tab. If two packs other
than the record's owner change the same record (or the same field), it is flagged as a **conflict**.

## Replacement universes

A pack with a `universe` block replaces the base universe instead of adding to it:

```json
"dependencies": ["base"],
"universe": { "startYear": 2008, "lastStartYear": 2025, "inventNewcomers": false, "rollHidden": true }
```

- **One universe is loaded at a time.** The player picks it in New Game, and every save remembers its own. The base
  universe is the default.
- **What is dropped from the base pack:** actors, directors, studios, films, franchises, characters, rights holders,
  properties, arcs and universes. **What is kept:** genres, character types, story beats, rating rules, board goals,
  era skins, word lists, and the invented critics, gossip sources and agents.
- `startYear`: the first year a game can start. `films.json` covers the years before it; nothing is simulated up to it.
- `startWeek`: the week a game opens in, 1 to 52. Left out, it is 10 (early March), as in the base game; 1 is the first week of January.
  Later start years (up to `lastStartYear`) play the years in between, as in the base game. Slow-earned fame and early exits apply to
  people who debut from `startYear` on (from 1985 in the base game).
- `boxOffice`: `"opening_led"` makes films earn as they did from the 2000s on: more of the same total on the first weekend, bigger
  openings for films made on a big scale, and less pull from stars and quality (`boxOffice.openingLed` in `balance.json`). Left out,
  the base game's rules apply. Stars are worth less under it, so price them lower than the going rate.
- `inventNewcomers`: `false` means only the pack's own people arrive, in their `debutYear`.
- `rollHidden`: hidden traits left at exactly 50 are rolled for each save; any other value is kept.
- `systems`: features that are on in the base game but stay off in another universe unless it asks for them, because they were balanced for the base game:
  any of `"cofinance"`, `"production_depth"`, `"festivals"` (bring your own `festivals.json`) and `"known_characters"` (buying rights, and what famous characters sell). Three more are off in the base game and on only for a pack that names them:
  `"shared_characters"` (films and shows with the same characters help or hurt each other), `"rights_market"` (rivals buy rights, and studios lend, share and sell theirs) and
  `"planned_films"` (the pack's own upcoming films, below).
- `scarceStars`: `{ "above": 50, "keep": 0.5, "fees": 0.6 }` makes big names rarer in games that ask for it (Hard, or "Stars: scarce" in Custom settings): fame and director
  skill above 50 count half, and actors' fees are 40% lower. Left out, an `"opening_led"` pack that starts in 2008 uses the numbers in `balance.json`; any other pack has no such choice.
- `tone`: how the game writes about the pack's people. `"neutral"` (used when it is left out) is for real people: headlines,
  memos, rumors and shoot problems talk about schedules, contracts, insurance and creative differences, never tantrums, injuries,
  private life or made-up quotes. `"full"` uses the base game's livelier voice; choose it only for invented people. The neutral
  lines are the `neutral.<key>` lists in the base pack's `headlines.json`; each replaces the list it is named after. Lines your
  own pack adds are always used as written.
- **Other packs belong to the universe they depend on.** A mod with `"dependencies": ["base"]` sits out when another
  universe is played; one with no dependencies loads everywhere. Mods made in the database editor belong to the
  universe they were made in and load last, so rebuilding a pack never overwrites them.
- Check one with `npm run validate-pack -- packs path/to/Mods --universe my_world`.

## Records

All stats are integers 1–100. Every record accepts an optional `ext` object for data the engine
doesn't use yet (future features, other mods); unknown keys are ignored.

### Actor

```json
{
  "id": "base:actor.dana_whitlock",
  "name": { "first": "Dana", "last": "Whitlock", "billing": "optional poster name" },
  "gender": "female",                       // female | male | nonbinary
  "birthYear": 1952,
  "debutYear": 1974,
  "nationality": "US",
  "portrait": "images/actors/dana_whitlock.png",  // optional; placeholder if missing
  "bio": "…",
  "career": { "curve": "steady", "peakAge": 38 }, // early_bloomer | steady | late_bloomer; peakAge optional; retireAge optional (else drawn, see balance.json retirement)
  "salary": { "base": 1400000 },            // asking fee at peak, in currencyYear dollars
  "genres": { "base:genre.comedy": 10 },    // comfort zones, -50..50
  "tags": ["everyman", "wholesome"],        // persona tags; brand fit reads these
  "stats":  { "range": 72, "charisma": 81, "draw": 74, "action": 40, "comedy": 86, "drama": 70 },
  "hidden": { "consistency": 66, "ego": 35, "leakRisk": 12, "professionalism": 84 }
}
```

`stats` are **peak** values. The engine derives the value at any date from the career curve
(tuned in `config/balance.json → aging`) plus permanent stat changes recorded during play.

### Director

Like an actor, with
`"stats": { "vision", "craft", "actorDirection", "commercial" }` and
`"hidden": { "consistency", "ego", "budgetDiscipline", "professionalism" }`.

### Festival (`festivals.json`)

```json
{ "id": "mypack:festival.night_market", "name": "Night Market Film Festival", "shortName": "Night Market", "week": 33, "from": 1980,
  "tastes": { "base:genre.horror": 8, "base:genre.romance": -8 }, "standard": 68, "prize": "Paper Lantern", "bio": "…" }
```

- `week` is the week of the year it is held. `from` and `to` are optional years.
- (Lines from a film's set are in `headlines.json` too: `set_easy`, `set_businesslike`, `set_tense`, `set_poisonous`. Fourteen each keeps a long shoot from repeating.)
- `standard` is about the critics' score a film needs to be picked. `tastes` move that a few points by genre.
- Films are sold in headlines as "the {prize} at the {festival}", so choose names that read well after "the".
- A replacement universe brings its own. Without any, its games have none. Headlines: `festival_prize`, `festival_good`, `festival_bad`, `festival_rival`.

### Dying, and playing a character

- A person can have `"died": { "year": 2004, "week": 12 }`. From then on nobody can hire them, fans stop asking for them and awards skip them; a film
  they had finished still opens with them in it. `retireAge` still ends a career earlier.
- A film credit can name its `characterId`, and a character's earlier faces go in `playedBy`, with an optional `role` (`lead`, `co_lead`, `supporting`).
- A property can list `people`: names from its world. They fill the smaller parts of films about it, instead of invented names.
- Shared review lines (`quotes.json`) can start with `[long]`, `[short]` or `[lavish]` so they are only used for films that are, and can use `{length}`.

### Award body (`awards.json`)

```json
{ "id": "mypack:award.harbor", "name": "Harbor Awards", "shortName": "the Harbors", "trophy": "Harbor", "from": 1930,
  "closes": 52, "nominations": 4, "week": 11, "nominees": 5, "past": true, "tastes": { "base:genre.drama": 3 },
  "weights": { "audience": 0.25, "scale": 2, "late": 2.5, "owed": 1.5, "owedMax": 5, "recentWin": 5, "swept": 1.5, "sweptMax": 12, "luck": 4.5, "swing": 5.5 },
  "categories": [
    { "id": "picture", "name": "Best Picture", "for": "picture" },
    { "id": "lead_actress", "name": "Best Actress", "for": "lead", "gender": "female" },
    { "id": "animated", "name": "Best Animated Picture", "for": "picture", "genre": "base:genre.animation", "least": 3 }
  ], "bio": "…" }
```

- **Calendar:** films that opened in the 52 weeks up to week `closes` count. `nominations` and `week` are the weeks nominees and winners are
  named; a week after `closes` is in the same year, an earlier one in the next. Leave `nominations` out for a body that only names winners.
- **What a vote weighs:** the critics' score, moved toward the audience's by `audience` (0 to 1), plus points for `scale` (big films), `late`
  (opened in the last quarter) and `tastes` (the base voters give animation -15, so it is almost never up for the main prizes; categories with a `genre` ignore tastes). For people, also `owed` points per earlier nomination without a win, up to `owedMax`, less
  `recentWin` for someone who won lately. A studio's films lose `swept` points for each award it won here last year (two thirds of that the year
  after, then a third), up to `sweptMax`. `luck` is spread in who gets named, `swing` how far a race can still turn. All are points out of 100.
- **Categories:** `for` is `picture`, `director`, `lead`, `supporting`, `newcomer`, `script` or `popular`. `gender`, `genre`, `from` and `to`
  are optional; `least` skips a year with fewer films or people than that.
- Real winners from before the game go in `past_awards.json`: `{ "id", "awardId", "category", "year", "won": true, "filmId" or "film", "personId" or "person" }`.
  Use the ids when the film or person is in the pack, and the name when they aren't. They win over anything worked out by rule.
- `past: true` works out winners for the years before the game from the pack's own films, by the same rule. Use `false` for a real body, so no
  winner is ever made up for it.
- Write `shortName` so that "at {shortName}" reads well. A replacement universe brings its own bodies; without any, it has no awards season.
  Headlines: `awards_nominations`, `awards_snub`, `awards_race`, `awards_picture`, `awards_upset`, `awards_person`; gossip: `gossip_award`.

### Network (`networks.json`)

```json
{ "id": "mypack:network.channel_x", "name": "Channel X", "shortName": "X", "kind": "cable", "from": 1983, "to": 2010,
  "reach": 70, "patience": 60, "tastes": { "base:genre.horror": 12, "base:genre.romance": -8 }, "bio": "…" }
```

- `kind`: `broadcast`, `cable`, `premium` or `streaming`. It sets the episodes in a season, what they pay, how many are expected
  to watch and when they decide (`tv.kinds` in `config/balance.json`).
- `reach` 70 is usual for its kind. `patience` is how long it stands by a weak show. `tastes`: genres it wants (or doesn't, below zero).
- A replacement universe brings its own. Without any, its games have no television.
- Rival studios fill each network's schedule: `tv.rivals.slots` in `config/balance.json` says how many shows each kind runs. A show's studio follows the studio's size and `genreSpecialties`, its genre the network's `tastes`. Longer word lists mean fewer titles that sound alike.
- Show titles and premises are word lists: `tv_pattern`, `tv_place`, `tv_thing`, `tv_name` in `titles.json`, `tv_hour` and `tv_half` in `loglines.json`.

### Show (`shows.json`)

```json
{ "id": "mypack:show.harbor", "title": "Harbor Lights", "networkId": "mypack:network.channel_x", "studioId": "mypack:studio.x",
  "genre": "base:genre.drama", "minutes": 60, "premise": "…", "year": 1983, "week": 38, "viewers": 14.5,
  "cast": [{ "personId": "mypack:actor.someone", "name": "Some One" }, { "name": "A Guest" }] }
```

- `year` and `week` are its first episode. Shows from before the start are on the air when the game opens; later ones arrive when due. How each
  one does is rolled in every save. Those due within 17 weeks of the start are already ordered.
- `studioId` left out: an independent company makes it. If you play its studio, a running show is yours and a later one is offered to you first.
- `viewers` (millions, optional) sets how strong a running show is at the start. `cast` is in billing order; `personId` only for people in your pack.
- Generated shows fill the slots left over. A replacement universe gets none until its own shows run out.

### Producer or executive (`executives.json`)
One record type for both, because people move between the jobs. Information only: they have no skills or fees.

```json
{ "id": "mypack:executive.someone", "name": { "first": "Some", "last": "One" }, "gender": "female", "birthYear": 1941,
  "debutYear": 1966, "nationality": "US", "bio": "…", "roles": ["producer", "executive"],
  "jobs": [{ "studioId": "mypack:studio.x", "title": "President", "from": 1979, "to": 1988 }], "genres": { "base:genre.horror": 8 } }
```

- `jobs`: the latest one running makes them the studio's head. Leave out `to` while they still hold it.
- `genres`: what they are known for, in words only. Pictures go in `images/executives/`.
- A film names its producers with `producers` (a list of these ids). They count for producers' records.
- Players can be anyone here, or any actor or director, who is an adult and working in the start year.

### Studio

```json
{
  "id": "base:studio.silver_harbor", "name": "Silver Harbor Pictures", "shortName": "Silver Harbor",
  "founded": 1921, "tier": "major",          // major | mini_major | indie
  "playable": true,
  "colors": { "primary": "#1d2b4f", "secondary": "#c0c7d1" },
  "logo": "images/studios/silver_harbor.png",
  "logos": [{ "from": 2001, "month": 6, "image": "images/studios/silver_harbor_2001.png" }],
  "bio": "…",
  "cash": 120000000, "prestige": 78,
  "distribution": { "domestic": 85, "international": 75 },
  "brand": { "familyFriendly": 50, "prestige": 85, "edgy": 25, "blockbuster": 60 },
  "genreSpecialties": { "base:genre.drama": 15 },
  // optional: which scripts reach this studio (default: genreSpecialties as weights)
  "scriptFocus": { "genres": { "base:genre.drama": 3, "base:genre.romance": 1 }, "hard": false },
  // optional: the submissions setting a player starts with here: on | focus | off
  "submissions": "on"
}
```

`scriptFocus.genres` weights the genres of scripts sent to the studio. With `"hard": true` only those
genres arrive and only those can be commissioned, whatever the player's setting, which suits a
single-genre universe mod. Without `scriptFocus`, the studio's `genreSpecialties` are the weights.
`submissions: "off"` starts the player with no unsolicited scripts, so everything is commissioned.
Neither changes how good scripts are.

### Genre

```json
{
  "id": "base:genre.action", "name": "Action", "color": "#d7402b", "posterFont": "Impact",
  "audienceSize": 1.15, "internationalAppeal": 1.3, "familyAppeal": 25,
  "criticBias": -8, "legs": 0.9, "typicalBudget": 18000000, "spectacle": 0.9,
  "volatility": 1.4, "breakout": 0.8,
  "castWeights": { "action": 0.6, "charisma": 0.2, "drama": 0.1, "comedy": 0.1, "range": 0 }
}
```

`volatility` (0.2–3, default 1) scales box office luck: higher means more surprise hits and bombs.
`breakout` (−1 to 2, default 0) sets how far a loved film runs beyond its opening: positive for
high-risk, high-reward genres, negative for safe genres whose results stay near the middle.

Content (step 8b): `"content": { "violence": 2, "language": 2, "sex": 0, "drugs": 0 }` is the genre's
usual content, 0–3 per tag. The rating it gets is the genre's usual rating, and every rating effect is
measured against it, so a film at its usual content plays exactly as it would with no ratings.
`"fanContent": { "violence": 2 }` is what genre fans expect at least: each level short costs audience
score (`ratings.fanPenalty` in balance.json).

### Franchise, character

```json
{ "id": "base:franchise.ironclad", "name": "Ironclad", "ownerStudioId": "base:studio.ninth_circle",
  "genre": "base:genre.action", "foundedYear": 1979, "fanbase": 68, "description": "…" }

{ "id": "base:character.jack_harrow", "name": "Jack Harrow", "franchiseId": "base:franchise.ironclad",
  "archetype": "hero", "popularity": 82, "description": "…" }
```
Archetypes: `hero, villain, antihero, sidekick, mentor, love_interest, comic_relief, other`.

Characters can also carry `propertyId` (the source material), `traits` (what fans expect, such as
`"wisecracking"`), `playingAge` (`{ "min": 22, "max": 42 }`), `fanCasts` (actors fans have long wanted in the part; the game adds its own), `firstAppearance` (a year) and
`startState`: `{ "status": "alive", "relationships": [{ "characterId": "…", "kind": "ally", "strength": 60 }] }`.
Characters exist apart from the actors who play them; films record who played whom (see Film).

### Profiles (`ext.profile`)

Actors, directors and studios can carry a short profile that the Database and profile screens show:

```json
"ext": { "profile": {
  "specialty": "Practical-effects action",              // directors and studios
  "signature": "Real stunts, real explosions, and a hero who is limping by the last reel.",
  "reputation": "Bankable. Studios hand her the summer picture and stop worrying."
} }
```
A reputation is what the town says, not the truth: hidden stats are still found out through results.
In the base pack the top 40 actors (by 1985 draw), every director and every studio have one.

### Source material: rights holders, properties, arcs, universes

**Data only in version one:** the game loads, checks and shows these, but no rule reads them yet.
Rights deals, fidelity and character state arrive in version 1.1. The full design, with what every
field will do, is in [proposals/universes.md](proposals/universes.md).

```json
{ "id": "base:holder.lodestar", "name": "Lodestar Comics", "kind": "publisher", "founded": 1952,
  "temperament": "protective", "fidelityDemand": 70, "description": "…" }
```
Holder kinds: `publisher, author, estate, game_company, studio, life_rights, public_domain`.
Temperaments: `protective, mercenary, hands_off, collaborative`.

```json
{ "id": "base:property.third_rail", "name": "Third Rail", "kind": "comic_series",
  "holderId": "base:holder.lodestar",                   // a rights holder, or a studio for its own originals
  "firstYear": 1963,
  "popularity": { "1963": 45, "1975": 70, "1985": 62 }, // interpolated between years
  "fanbase": { "size": 55, "intensity": 80 }, "awareness": 60, "prestige": 45,
  "sourceQuality": 72,                                  // hidden, like script quality
  "genres": { "base:genre.action": 10 }, "continuityStrictness": 75,
  "characters": ["base:character.third_rail"], "arcs": ["base:arc.the_long_dark"],
  "iconic": [{ "id": "origin", "label": "Charged by the third rail in a subway storm", "sacredness": 70, "kind": "origin" }],
  "sourceFilmId": "base:film.…",                        // remakes only
  "startingRights": [{ "studioId": "base:studio.redwood_crown", "kind": "license", "from": 1979, "until": 1987 }]
}
```
`iconic` lists what fans hold sacred; the interface shows only the top few. Element kinds:
`origin, ending, character, trait, tone, setting, item, other`.

```json
{ "id": "base:arc.the_long_dark", "name": "The Long Dark", "propertyId": "base:property.third_rail",
  "characters": ["…"], "beats": ["base:beat.plot_twist"], "fanDemand": 78, "scale": "one_film" }

{ "id": "base:universe.lodestar", "name": "The Lodestar Universe", "ownerId": "base:holder.lodestar",
  "properties": ["…"], "franchises": [], "continuityStrictness": 75,
  "continuities": [{ "id": "main", "name": "Lodestar canon" }, { "id": "film_1981", "name": "The 1981 film", "startYear": 1981 }],
  "facts": [{ "subject": "base:character.old_cass", "property": "status", "value": "alive" }] }
```
Arc scales: `one_film, two_parter, event`. A fact can name the film that established it (`filmId`) and
its `continuity` (default `main`).

### Film (history before the start year)

```json
{
  "id": "base:film.ironclad", "title": "Ironclad", "year": 1979, "week": 24,
  "studioId": "base:studio.ninth_circle", "genre": "base:genre.action", "rating": "R",
  "budget": 11000000, "opening": 15000000,              // release-year dollars; opening optional
  "gross": { "domestic": 68000000, "international": 52000000 },
  "criticScore": 61, "audienceScore": 78,
  "franchiseId": "base:franchise.ironclad",
  "credits": [
    { "personId": "base:actor.cole_brannigan", "role": "lead", "characterId": "base:character.jack_harrow" },
    { "personId": "base:director.rosa_kincaid", "role": "director" }
  ],
  "tagline": "One man. One suit. No surrender."
}
```
Roles: `lead, supporting, cameo, voice, director`. Ratings: `G, PG, PG-13, R, NC-17, X, NR`.

Films can also carry universe fields (data only in version one): `kind` (`film` by default),
`propertyId`, `universeId`, `continuity`, `timeline` (a position in the universe's story order),
`arcIds`, `links` (`[{ "kind": "sequel_of", "filmId": "…" }]`; kinds `sequel_of, prequel_of, spinoff_of, remake_of, reboot_of, crossover_of`), `setups`
(`[{ "id": "kessler_alive", "kind": "post_credits", "target": "base:character.kessler", "strength": 70 }]`),
`paysOff` (`["base:film.ironclad#kessler_alive"]`) and `facts` it establishes.

### Critic

```json
{
  "id": "base:critic.harriet_vance", "name": "Harriet Vance", "outlet": "The Coastal Ledger",
  "bio": "…", "activeFrom": 1958, "activeUntil": 2010,
  "harshness": -6,                         // added to every score
  "influence": 1.5,                        // weight in the headline critic score
  "genreBias": { "base:genre.horror": -8 },
  "tastes": { "auteur": 8, "spectacle": -4, "starVehicle": -3, "boldCasting": 0, "family": 0 },
  "volatility": 5,                         // personal random swing
  "ratingBias": { "R": -4, "G": 3 },       // step 8b: points by rating, applied relative to the genre's usual rating
  "quotes": { "rave": ["{title} is the rare film that trusts its audience."], "pan": ["…"] }
}
```

### Gossip source

```json
{
  "id": "mypack:source.velvet_rope",
  "name": "The Velvet Rope", "outlet": "a nightclub newsletter", "bio": "Hears everything after midnight.",
  "activeFrom": 1980, "activeUntil": 1999,
  "reliability": 50, "fixed": false,
  "beats": ["sets", "rivals", "casting"],
  "leanings": { "base:studio.gilded_mile": 1, "base:studio.ninth_circle": -1 },
  "intros": ["The Velvet Rope hears that", "After hours:"]
}
```

- `reliability` (20–90 in the shipped config) is the chance a rumor is true. Players never see it, only
  the source's track record. It drifts a little each year (`gossip.driftSd`, bounded by
  `gossip.minReliability`/`maxReliability`) unless `fixed` is true.
- `beats` are the kinds of story the source covers: `sets` (trouble on your productions), `rivals`
  (rival films' quality), `casting` (rival casting), `behaviour` (who is difficult, a pro or
  unreliable) and `dates` (your films running behind).
- `leanings` (−1 to 1 per studio): a source talks its favourites up and its targets down, sometimes at
  the expense of the truth (`gossip.leanTilt`).
- `intros` set the voice. An intro ending in a word ("hears that") runs into the sentence; one ending
  in `:` or `!` starts a new one. Leaks, which are written as headlines, only use the second kind.

Rumor bodies come from `headlines.json` keys `gossip_set_clash`, `gossip_set_injury`,
`gossip_set_walkout`, `gossip_set_overage`, `gossip_set_overrun`, `gossip_rival_bad`,
`gossip_rival_good`, `gossip_casting`, `gossip_behaviour_difficult`, `gossip_behaviour_pro`,
`gossip_behaviour_unreliable` (`{star}`, `{role}`) and `gossip_date_slip`; notes when a rumor settles use `gossip_called` and
`gossip_missed` (`{source}`, `{what}`). True and false rumors use the same templates. The column's
title is `trade.gossipTitle` in the era skin.

### Agent

```json
{
  "id": "mypack:agent.sal_winterbourne",
  "name": "Sal Winterbourne", "agency": "Winterbourne & Co", "bio": "Never forgets a favour.",
  "activeFrom": 1975, "activeUntil": 2005,
  "honesty": 70, "pushes": "package",
  "clients": ["mypack:actor.someone"],
  "intros": ["One minute of your time."]
}
```

- `honesty` (0–100) is how often what they say about a client's temperament is true. Players never see it, only how
  often the agent's word has held up.
- `pushes` is the letter they send twice as often: `client`, `part`, `newcomer`, `package` or `script`.
- Everyone working has an agent, shared out among those active that year. `clients` pins people to this one.
- `intros` open their letters. The rest comes from `headlines.json`: `memo_agent_<kind>`, `title_agent_<kind>` and
  `agent_claim_<trait>` (`professionalism`, `consistency`, `ego`, `leakRisk`). Placeholders: `{client}`, `{other}`,
  `{studio}`, `{agency}`, `{genre}` ("action picture"), `{aGenre}` ("an action picture"), `{AGenre}`, `{genreName}`,
  `{title}`, `{logline}`, `{price}`, `{fee}`, `{grade}`, `{draw}`, `{age}`.

### Board goal

```json
{
  "id": "mypack:goal.awards_bait", "kind": "prestige", "group": "brand", "weight": 6, "brand": "prestige",
  "target": { "indie": 80, "mini_major": 80, "major": 82 },
  "text": "Win the critics over: one picture at {target} or better."
}
```

- `kind`: `profit` and `cash` (money, in 1985 dollars, scaled to the year), `slate` (releases),
  `hit` (best domestic gross), `prestige` (best critic score), `genre_profit` (profitable films in
  `genres`), `genre_hit` (best domestic gross in `genres`), `rival` (open bigger than the rival's typical
  opening; `{rival}` names it), `award` (awards won at the ceremonies held that year; only proposed when `awards.goals` is on).
- `group`: each year the board proposes one `money`, one `output` and one `brand` goal plus one more,
  never two of the same kind. `brand` limits a goal to studios scoring 60+ on that brand axis.
- `weight` is how much confidence the goal is worth, met or missed.
- `{target}` and `{genres}` are filled in.

### Story beat

```json
{
  "id": "base:beat.plot_twist", "name": "Plot twist", "category": "twist", "description": "…",
  "quality": { "base": 0.5, "skill": 4, "sd": 4 },   // base + skill × (director execution − 60) / 40 ± sd
  "hype": 2, "audience": 2, "fanReaction": 0, "sequelSetup": 0,
  "requiresFranchise": false, "genres": ["base:genre.thriller"],   // genres optional
  "tags": { "violence": 1 }                           // content this beat needs: raises the film's level to at least this
}
```
Categories: `twist, death, cameo, villain, post_credits, sequel_setup, romance, ending, other`.

### Rating rule (`rating_rules.json`)

```json
{
  "id": "base:rating.pg13", "rating": "PG-13", "order": 3, "from": 1984,
  "max": { "violence": 2, "language": 2, "sex": 1, "drugs": 1 },
  "youth": 0.8,      // share of the under-17 audience that can still buy a ticket
  "screens": 1,      // share of screens that will play it
  "family": 0.4, "edge": 0.4,   // how the rating reads, for studio brand fit
  "merch": 0.8,      // merchandise potential multiplier (recorded for later versions)
  "text": "Strong violence without gore, one strong word, suggestive but no sex scene."
}
```
A film gets the mildest rating in force that year (`from`/`until`) whose `max` holds every content
tag. Two rules may share an `order` to give one rating different limits in different eras (the base
pack's PG before 1984 allowed what PG-13 later took). Ratings: `G, PG, PG-13, R, NC-17, X, NR`.
Content levels are 0 none, 1 mild, 2 strong, 3 graphic or explicit; their names are in balance.json
(`ratings.levels`).

### Era skin (`eras.json`)

The weekly hub, the opening-weekend event and the results screens are drawn by one set of components.
They have one look in every era. An era skin supplies the words and the poster fonts: the trade paper's name, the
gossip column's title, what the in-tray is called, the five crowd heat zones, and the labels of the opening weekend.
`palette`, `texture`, `case`, `fonts` and the `event` colours are still read and checked but no longer drawn. The skin whose `years`
contain the current year is used, otherwise the nearest one. The base pack ships one skin, the 1980s
(`base:era.1980s`); add a skin for another decade, or replace the 1980s one, in your own pack.

```jsonc
{
  "id": "my_mod:era.1990s", "name": "Fax and multiplex", "years": [1990, 1999],
  "fonts": { "masthead": "'My Masthead', Georgia, serif", "headline": "…", "body": "…", "note": "…", "hand": "…" },
  "fontFiles": [ { "family": "My Masthead", "path": "images/fonts/MyMasthead.woff2", "weight": "400" } ],
  "palette": { "ground": "#2b2b33", "groundDark": "#16161b", "paper": "#f2efe6", "ink": "#121212",
               "accent": "#d0302a", "mute": "#6a6357", "good": "#1f6b2b", "bad": "#c8231b",
               "board": "#9aa3ad", "brass": "#c9a24f" },
  "texture": "newsprint",            // or "clean"
  "case": "uppercase",               // heading case: "uppercase" or "none"
  "trade": { "name": "The Daily Slate", "chartTitle": "Weekend box office", "price": "75¢" },
  "panels": {
    "heat":   { "label": "Exhibitor heat", "style": "dial" },     // dial | trend (trend: later)
    "inbox":  { "label": "Fax tray", "style": "memos" },          // memos | email (email: later)
    "slate":  { "label": "The slate", "style": "cork" },          // cork | tracker (tracker: later)
    "ticker": { "label": "Wire" }
  },
  "heatZones": [ { "name": "Dead", "color": "#6b6b6b" }, … five, lowest first ],
  "words": { "homeVideo": "cassette" },
  "event": {
    "title": "Opening Weekend",
    "fonts": { "display": "…", "title": "…", "label": "…", "readout": "…" },
    "palette": { "bg": "#1a0b2e", "bgDeep": "#07030f", "glow": "#ff3d8b", "glow2": "#29e3ff",
                 "ink": "#f6f0ff", "home": "#ff3d8b", "away": "#29e3ff" },
    "grid": true, "scanlines": true,
    "meterLabel": "Crowd reaction", "feudLabel": "Bad blood"
  }
}
```

Fonts: put the files under `images/fonts/` and list them in `fontFiles`. A family named in `fonts` but not
listed falls back to the next font in its stack, and a listed file that is missing is reported by the
checker and dropped. The base pack's fonts are all under the SIL Open Font License (`images/fonts/OFL.txt`).
Only the 1980s skin exists so far; the `trend`, `email` and `tracker` panel styles are for later decades.

### Running times

- **A film** (`films.json`) or planned film can say how long it runs: `"minutes": 131`. It is shown with the film. For a planned film it is
  also the usual length when the player makes it. Left out: the genre's usual, or nothing at all for a finished film in a replacement universe.
- **A genre** can say what its films usually run, by year: `"minutes": { "1985": 100, "2015": 112 }`. Left out: `length.usual` in `config/balance.json`.

### Planned films (`planned_films.json`)

A universe's own upcoming releases. In every year the file covers, rival studios release these instead of invented films; other
years are generated as usual. Off unless the pack's `universe.systems` names `"planned_films"`, and new games only.

```json
[{ "id": "mypack:film.next_one", "title": "The Next One", "studioId": "mypack:studio.big", "year": 2009, "week": 20,
   "genre": "base:genre.action", "budget": 60000000, "rating": "PG-13", "partners": ["mypack:studio.partner", "Some Finance Co"],
   "credits": [{ "personId": "mypack:actor.lead", "name": "Pat Lead", "role": "lead" }, { "name": "Sam Outside", "role": "director" }] }]
```

- It says what is planned, never how it turns out: quality, reviews and grosses are rolled in every save.
- `credits`: leave out `personId` for someone who isn't in your people files. They are named on that film only and can't be hired.
- People in your files are booked for the shoot. If the player has hired the lead or director, the rival casts someone else.
- `budget` is in the film's own year's dollars. Without it, a normal one is rolled; without `rating`, the genre's usual one is used.
- The player's own studio's films stay off the rivals' calendar. They are the player's instead:
  - Films opening within `own.inheritWeeks` (35) of the start are already made: the biggest first, up to the studio's limit and
    `own.maxShareOfCash` (60%) of its starting cash. The player pays `own.madeShare` (half) of what they cost; the rest was paid before. The player can move, re-market or shelve them.
  - Later ones arrive `own.arriveWeeks` (52) ahead as projects with a script, director and cast attached. The player can make them as they
    are, change anything (title too), or pass. One left undecided 26 weeks past its date falls through.
  - A script's quality is rolled per save. `own.scriptShift` makes these films as good on average as when a rival makes them.
  - `budget` covers the people as well: the fees come out of it, but at least 60% goes on production. The film's size
    is still the whole budget's, as for a rival's film (`needShare` on the script).
- `propertyId` names the work a film is made from, and `characterId` on a credit who they play. If somebody else gets the film rights, a film that hasn't started shooting stops.
- Credits without a `personId` may give `gender` and `birthYear`. On the player's films such people can be kept but never hired for
  another film. Their abilities are unknown, so each save gives them an ordinary working person's.
- Films change hands (`boxOffice.plannedFilms.market`, `engine/play/market.ts`):
  - One you pass on, let lapse or cancel before its shoot is picked up by a rival three times in four, by size and specialty, 8 to 20
    weeks later than planned. A film from another studio goes back to that studio. Finished films you can't carry at the start go to rivals on their own dates.
  - About three rival films a month open to bids, 42 to 60 weeks ahead, for six weeks. Films in a `series` never do. Offers are 70%, 100% or
    140% of the asking price (1.5 times the script's price), with a 35%, 75% or 95% chance, answered the next week. Reloading never changes an answer.
  - While the slate covers the coming year, invented scripts stay off the desk and out of agents' letters. Commissions still work, and the
    submissions setting applies to bids: off hides them, and a hard focus shows only its genres.
- The limit on films at once grows with a studio's slate: 70% of its planned films a year (at most 20), never below the usual limit.

**Producing companies.** A studio with `"producer": { "releasedBy": "mypack:studio.big", "owns": true }` makes films another studio
releases. With `owns` its films are its own. Without it, it is a financing partner: its films belong to the releasing studio, which names
it, and it releases nothing unless you play it.

### Headlines (`headlines.json`)

Templates for the trade paper and the in-tray, merged across packs like the other word lists. Each key
is a moment (`number_one`, `big_opening`, `bomb`, `showdown`, `memo_campaign`, `memo_results`…), and each
entry is a template with `{placeholders}` such as `{title}`, `{studio}`, `{rival}`, `{gross}`. The base
pack's `_readme` key lists every moment and its placeholders.

- The game never shows the same memo text twice in one in-tray, and avoids repeating a headline within
  8 weeks. Give each key many variants (the base pack has 6–12): templates whose wording pattern hasn't
  been used yet are picked first.
- A template is skipped when one of its placeholders has no value that week (for example `{rival}` when
  nothing opens against the film), so you can write templates that only fit some situations.
- If every template would repeat, the game adds a sentence from `<key>_tail` or `tail`.
- `staff.<kind>` lists the named people who sign memos (`welcome`, `scripts`, `production`, `campaign`,
  `opening`, `results`, `money`, `board`).
- Live production (when switched on): `memo_incident_clash`, `memo_incident_injury`, `memo_incident_walkout`,
  `memo_incident_overage` and `memo_incident_dailies` are the memos for problems during a shoot, and
  `leak_<same kinds>` the trade headlines when one reaches the press. `{star}` is the person involved
  and `{amount}` an overrun's cost.

`exit_poll_good`, `exit_poll_mixed` and `exit_poll_bad` are what the lobby says on Friday night of your
opening weekend. They can use `{star}` and `{title}`.

### Names (`names.json`)

`names.first.male`, `names.first.female` and `names.last` feed generated people (newcomers during play).
`names.avoid` lists famous real full names that a generated person must never get; add to it freely.
The base pack also gives every one of its own people a different surname (checked by a test).

### Titles (`titles.json`)

Shared lists `titles.pattern`, `titles.adjective`, `titles.noun`, `titles.place`, `titles.city`, `titles.name`, plus per
genre `titles.genre.<genre>.noun`, `.adjective`, `.phrase` (whole ready-made titles) and `.pattern`.
Patterns use `{adjective}`, `{noun}`, `{place}`, `{name}`, `{name2}` and `{thing}`. `{place}` draws from
both `titles.place` (common places, which get "the": *Escape from the Island*) and `titles.city`
(proper names, which never do: *Escape from Paris*). Titles on one pitch desk,
and in one year's rival releases, re-roll to avoid reusing a word, so bigger lists mean fewer odd
combinations. Keep titles original: no real film titles or close copies. `titles.taken` lists titles real films use
(without "The"); when one comes up, a phrase from `titles.twist` is added (*The Verdict at Low Tide*).

Titles for scripts about known characters are the lists `about.solo`, `about.sequel`, `about.reboot`, `about.team_up` and `about.crossover`. `{a}` and `{b}` are the first two
characters and `{world}` where the first comes from. The same keys in `loglines.json` give the one-line summary, where `{names}` is everyone.

## Where mods go

In the desktop app, put each mod in its own folder in **Documents/Studio Head/Mods** (the **Mods folder**
button opens it), then press **Reload mods** on the Mods screen. Inside the game a mod's folder shows as
`mods:<folder>`, so it never clashes with a bundled pack, and image paths in it work the same as in the
base pack. A folder without `pack.json`, bad JSON, or a bad record is reported on the Mods screen with the
file and path; the rest loads. The browser build loads the bundled `packs/` folder plus mods made with
the database editor, which it keeps in the browser's storage.

## Mods made by the database editor

The in-game database editor (main menu) saves ordinary packs, marked as its own in `pack.json`:

```json
{ "id": "my_edits", "name": "My edits", "version": "1.0.0", "formatVersion": 1, "author": "me",
  "dependencies": ["base"], "currencyYear": 1985, "ext": { "editor": true } }
```

- Changes to records from other packs go in `patches.json`, one patch per record with only the changed
  fields (`{ "target": "base:actor.cole_brannigan", "set": { "stats.charisma": 91 } }`).
- New records go in `actors.json`, `directors.json`, `studios.json` or `properties.json`, with the
  mod's id prefix (`my_edits:actor.juniper_okafor`). Portraits go in `images/actors/` and so on.
- You can edit these files by hand too; the editor keeps patches it doesn't manage (for example a
  `remove` patch) as they are. It only ever writes into a new folder or one marked `"editor": true`,
  so it never overwrites a mod you wrote yourself.

## How films really did (`reality.json`)

Optional, for universes based on something that happened. `{ "<film id>": { "opening": 25000000, "gross": 90000000 } }`, in the dollars
of the film's year. Only History's **Timeline** tab reads it, and hides each film until its date has passed. It is kept out of the
game's content, so it can't influence a result.

## Scenarios (What If)

The easy way is the game's own **Database editor → Scenarios** tab: pick what goes differently from lists, read what a player will see, and save. It writes the file below into your mod, which you can share like any other.

`scenarios.json` (or one file each in `scenarios/`) lists other starting points, offered at New Game:

```json
[{
  "id": "mypack:scenario.other_lead",
  "name": "Someone else in the mask",
  "about": "What if the understudy had got the part?",
  "startYear": 1985,
  "changes": [
    { "do": "cast", "film": "mypack:film.mask", "part": "lead", "person": "mypack:actor.understudy" },
    { "do": "cast", "film": "mypack:film.mask", "replaces": "mypack:actor.old_villain", "person": "mypack:actor.new_villain" },
    { "do": "crew", "film": "mypack:film.mask", "person": "mypack:director.someone" },
    { "do": "project", "film": "mypack:film.sequel", "to": "move", "year": 1986, "week": 20 },
    { "do": "project", "film": "mypack:film.spinoff", "to": "studio", "studio": "mypack:studio.rival" },
    { "do": "project", "film": "mypack:film.reboot", "to": "cancel" },
    { "do": "project", "film": "mypack:film.lost_sequel", "to": "make", "year": 1987, "week": 25 },
    { "do": "owner", "property": "mypack:property.mask", "to": "mypack:studio.rival" }
  ]
}]
```

- **Films** can be finished (`films.json`), planned (`planned_films.json`) or only an idea (`film_ideas.json`, written like a planned film; it is on nobody's calendar until something makes it). A finished film can be recast, given another director or cancelled, but not moved.
- **`part`** is the first credit with that role (`lead` if left out). `replaces` names whose part it is, by person id or by name.
- **A finished film with a new lead or director gets new results**, rolled in each save like a rival's film of its budget. A new supporting actor only changes the credits. The people on it gain or lose the difference in fame. Nothing else in history moves.
- **`owner`** gives a property to another studio or rights holder. What the old owner could do as the owner ends; licenses others hold run on.
- **`startYear`** is optional. Scenarios start in the universe's first year.
- **Several can be picked at once.** Two clash when they decide the same thing differently, or one cancels a film the other changes; the player has to drop one.
- The save keeps the changed films, so it loads without the mod. The pack checker reports missing people and films, contradictions, and changes that do nothing.

## Art packs

Portraits, film posters and studio logos can live in a pack of their own, apart from what they show. Mark the pack with `"ext": { "art": true }` and name each file after the person:

```
Mods/my-faces/
  pack.json
  images/people/q123.jpg                       the person's source id (ext.source), the same in every pack that has them
  images/people/base__actor.dana_whitlock.png  or the record id, with ":" written "__"
  images/posters/base__film.dead_reckoning.jpg a film's or planned film's record id
  images/logos/base__studio.meridian.png       a studio's record id
  images/logos/base__studio.meridian.from-2001-06.png  the logo it uses from June 2001 (or .from-2001)
  credits.json                                 { "q123": { "name", "author", "license", "licenseUrl", "source" } }
```

- PNG, JPEG or WebP. Portraits upright 4:5 (480 × 600 is plenty), posters upright 2:3 (300 wide), logos any shape on a transparent or light background: they sit on a light plate.
- The picture shows everywhere the person does: Talent, their page, casting, posters and news. The credit shows on their page.
- A planned film's poster goes once it has been retitled or its lead recast; films and studios without a picture keep the drawn poster and the coloured name.
- A portrait or logo that a data pack sets itself stays. Between art packs, the later one wins.
- `Mods/my-pictures` is written by the game's Pictures screen and beats every other pack. An entry with `"hidden": true` turns down another pack's picture.

## Checking a pack

```bash
npm run validate-pack -- packs path/to/your/mods
```
Errors give the file and the exact path, e.g. `actors.json › [12].stats.charisma: Too big: expected number to be <=100`.
A bad record is skipped; the rest of the pack still loads.

## Campaign headlines (step 8c)

`headlines.json` keys for a film's campaign, each a list of templates: `hype_cast_love`,
`hype_cast_backlash`, `hype_trailer_good`, `hype_trailer_flat`, `hype_trailer_late`, `hype_tour_charm`,
`hype_tour_flat`, `hype_tour_ego`, `hype_tour_spoil_good`, `hype_tour_spoil_bad`. They can use `{title}`,
`{star}` (for tours, the person touring), `{director}`, `{studio}`, `{genre}` and `{date}`. The numbers are
in `config/balance.json` under `hype`.

## Story moments (`story_beats.json`, `story_kinds.json`, `story_combos.json`)

What can go in a film's story card. One moment:

```json
{ "id": "mypack:beat.bridge_duel", "name": "Duel on the bridge", "category": "other", "group": "Fantasy", "storyOnly": true,
  "description": "Nobody else can cross.", "segments": ["setpiece", "climax"], "home": ["base:genre.fantasy"], "kinds": ["quest"],
  "skill": "action", "styles": ["crowd"], "roles": [{ "key": "a", "want": "hero" }, { "key": "b", "want": "villain" }],
  "ways": ["{a} beats {b} on the bridge", "{b} throws {a} from the bridge"], "tags": { "violence": 1 } }
```

- **segments:** `opening`, `middle`, `setpiece`, `climax`, `ending`, `credits`.
- **home / kinds:** genres and story kinds it belongs to. Leave both out for any film. Elsewhere it can be booked by hand, marked a gamble. `genres` forbids it outright everywhere else.
- **roles / ways:** each way is a sentence; `{a}` is replaced by the character's name. A way needs only the people it names. `want` (`hero`, `villain`, `other`, `support`, `cameo`) guides who is suggested. `"adult": true` keeps young characters out; every role of a `romance` must have it.
- **dies / returns:** roles who are dead afterwards, or who may come back from the dead.
- **fights:** moments no draft or quick fill puts in the same film.
- **storyOnly:** told, and scored only when story scoring is on (`story.score.enabled` in `balance.json`, off for now). Leave it out, and give `quality`, `hype`, `audience`, for a moment that always changes the film.
- **needs:** moments that set this one up earlier in the film; without any of them it comes from nowhere. **risk:** how far it can go either way.

A combination has `beats` (two or more that must all be in the film), `points` (below zero for a clash), a `line` for the results screen, and `"known": true` if players should know it from the start. Critics can carry `loves` and `hates` (moment ids); without them the game picks some.

A story kind has a `key` (what `kinds` uses), a `name`, its `genres`, and `words` that mark a script as that kind when its title or logline has them.
Character types can carry `"side": "villain"`.

## Character types (`character_types.json`)

Original scripts draw their characters from this file. Add your own to change who a genre's films are about.

```json
{ "id": "mymod:chartype.space_monk", "name": "Space monk", "genres": ["base:genre.scifi"],
  "roles": ["co_lead", "supporting"], "gender": "any", "age": { "min": 40, "max": 75 },
  "traits": ["calm", "stubborn"], "suits": ["serious", "drama"], "names": ["Brother {last}", "{first} {last}"] }
```

- `genres`: empty means any genre. `roles`: `lead` (also voice leads), `co_lead`, `supporting`, `ensemble`, `cameo`.
- `suits`: actor tags that suit the part. `names`: patterns; `{first}` and `{last}` come from `names.json`.

## People's records (`people_records.json`)

Which records actors, directors, producers and studios can hold. A pack can add, patch or remove them; a replacement universe
keeps the base list unless it changes it. Records only inform: nothing in the simulation reads them.

```json
{ "id": "mypack:record.horror_run", "label": "Longest run of hits, any part", "short": "hit streak record",
  "holder": "actor", "measure": "streak", "roles": ["lead", "co_lead", "supporting"], "hitAt": 3, "order": 80 }
```

- `holder`: `actor`, `director`, `producer` or `studio`. Actors' and directors' records are also kept for women and for men.
  A `producer` record counts a film for its `producers`, and the player's films for the player. A universe with no
  `executives.json` people has no producers' records.
- `measure`: `weekend` (all their films in one weekend, at home), `career` and `year` (worldwide, finished runs), `fee`
  and `fee_year` (what they were paid), `films_year`, `streak` (hits in a row).
- `roles`: which credits count for actors. `hitAt`: a hit takes this many times its budget worldwide (default 2.5).
- `label` heads the list; `short` is how headlines put it ("the women's hit streak record"). `nearShare` (default 0.93):
  how close a career or yearly total must be before the papers notice.
- Headlines: `people_record`, `people_record_pay`, `people_record_raised` and `people_record_near` in `headlines.json`.

Totals start at the first film in the history book, and pay starts with the game; the screens say so.

## Characters in play

Everyone in `characters.json` can be put into any part from the casting step.

- `propertyId` decides who owns them: the property's `holderId`, or a studio with `startingRights` covering the year. With no property or
  franchise, or a holder of kind `public_domain`, they are free to everyone.
- `firstAppearance` keeps them out of the pool until that year. `gender` (`male`, `female`) is who the part is written for; leave it out for anyone.
- `popularity` is where they stand when a game opens. Films move it from there. It is shown only and changes no result
  (`balance.json` → `characters`).
- They can be edited in the Database editor. Characters made during a game live in that save.

## Rights and the public domain

Who may film a character comes from three places: the property's `holderId`, its `startingRights` (film), and `rights.json`.

```json
{ "id": "my_pack:right.fox_tv", "propertyId": "my_pack:property.fox", "studioId": "my_pack:studio.north",
  "media": ["television", "animation"], "kind": "license", "from": 1983, "until": 1992, "useItOrLoseItYears": 5,
  "characters": [], "source": "where you read it", "confidence": "sourced" }
```

- `media`: `film`, `television`, `animation`, `games`, `merchandise`. Only `film` is used in play so far; the map shows the rest.
- `kind`: `owned`, `license`, `option`, `shared`, `distribution` (releases films but can't make them).
- `characters`: only these. Empty means the whole property.
- `exclusive`: `false` when the owner still licenses the work to others. Left out: nobody else can have it while this lasts.
- `useItOrLoseItYears`: the rights go back unless a film starts shooting within that many years of the last one.
- `confidence`: `unclear` shows a "?" on the map.

**Public domain.** A work is free the January after its term ends, by `firstYear` and the terms in `balance.json` (`rights.publicDomain`:
95 years now, 75 before 1999). `publicFrom` on a property sets the exact year and wins. A character first seen later than their
property has their own date. `versions` on a character lists what was added when, each with its own date:

```json
"versions": [{ "name": "Name, lantern and night watchman", "year": 1931 }, { "name": "Silver mask", "year": 1938, "publicFrom": 2034 }]
```

### What a moment leaves behind

Three optional fields in `story_beats.json`, for what later films remember:

- `leaves`: `{ "kind": "enemy", "of": ["a", "b"] }` sets how two of its people stand (`ally`, `enemy`, `romance`, `family`, `mentor`, `rival`, `parted`).
- `promise`: `true` tells audiences there is more to come. They wait `story.promises.weeks` (four years) for a film with any of its characters.
- `byHand`: `true` keeps it out of scripts, quick fills and directors' suggestions. Use it for returns from the dead.
