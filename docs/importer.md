# The importer: a private universe from open data

`npm run import:world` builds a [replacement universe](content-packs.md#replacement-universes) of real studios, people and films up
to a start year (2008 by default) and puts it in your own `Documents/Studio Head/Mods` folder.

**It is for private use.** This repo is public, so no data, names or images the importer downloads may go in it. The
command refuses to write inside any git checkout, `.gitignore` covers its folders, and `tests/importer.test.ts` fails if a
tracked file holds imported records.

## Using it

1. `npm run import:world`. The first run downloads for 30 to 60 minutes. Stop it whenever you like: what it
   has is kept, and running it again carries on. A rerun with everything cached takes seconds.
2. Read `Documents/Studio Head/Importer/who-made-the-cut.txt` (who is in, who just missed) and `ratings.txt`.
3. To add people, type their names in `Importer/always-include.txt` and run the command again. A minus in front leaves someone out; `, director` after a name asks for the directing half of someone who also acts; `, producer` asks for a producer or studio boss.
4. To choose studios yourself, or merge several labels under one, rename `studios-suggested.json` to `studios.json` and edit it.
5. The importer starts by printing the settings folder it reads and how many studios and names it found. If `studios.json` or `always-include.txt` is missing, empty or misnamed (Windows can hide a second ending, as in `studios.json.txt`), it prints a boxed warning at the start and again at the end. A `studios.json` it can't parse stops the run before anything is replaced.
5. Change numbers in the game's Database editor, not in the mod's files: a rerun rewrites the files, while the editor's
   changes live in their own mod and load on top.

A film is kept when one of your studios released it. If old films are missing, their distributor probably went by another name then: add that name to the studio's `aliases` in `studios.json`.

Options: `--start 2008`, `--actors 650`, `--directors 75`, `--executives 80`, `--out <folder>`.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Wikidata | CC0 (public domain), no key | films, credits, dates, genres, scores, awards, people |
| English Wikipedia infoboxes | CC BY-SA 4.0, no key; for private use | budget, takings, running time, billing order, American distributor, who ran each studio (from the page as it stood that January) |

Ids are Wikidata's (`real_2008:actor.q123`), so a person keeps one id in every pack made this way.

## Who gets in

Films: American films and co-productions covered by at least 10 Wikipedia languages; no television films, shorts or documentaries.
A film counts from when it first came out: an older one shown again later is left out.

- **Barred:** no birth date in the source; born less than 19 years before the start year (so nobody is under 18 at any
  time in the first year); died before the start; no film before the start.
- **Fame**, as of the last day before the start, is mostly box office: 86% box office, 10% how widely known the films are, 4% major
  acting awards. For directors it is 40 / 35 / 25, because few people buy a ticket for a director's name.
  - Each film counts by **billing** (first 1, second 0.55, third 0.4, then 0.2; further down 0.12, unbilled 0.03). The leading man and leading woman carry a
    film together: after the first-billed, the next of the other sex counts 0.95 if billed second, 0.8 if third.
  - Its **takings** are the square root of American box office in the start year's dollars, times how far it **outdid its cost** (worldwide takings / budget,
    against the usual 2.5; 0.5 to 1.7). Without this, people mostly cast in cheaper films, which in practice means women and comedians, score too low.
  - Hits **fade**: 57% of a film's weight halves every 5 years, the other 43% every 20.
  - **Reliable beats lucky**: the best nine count, each adding 7% less than the one before, and no film proves more than $325M would for its star.
  - The public **forgets**: from the fourth year without selling a film ($25M or more in one of the top parts), 5% less for each year.
  - A **series** sells itself. Only the best film of each of up to three series counts, at 90%, and it proves at most $160M however big the brand is.
    Someone known for one series and nothing else gets 1.6 times its best film instead, if that is more.
  - A voice part counts 60%.
- **Places:** the always-include list, then the most famous with three billed films and a billed live-action one in the last five years. One in five
  actor places goes to people whose fame grows most in the four years after the start: names about to break out. They need
  only one earlier film, and must be 32 or younger or within 14 years of their first film here.
- Someone who acts and directs is in as both if each career earns a place (two records, one source id). A director who only takes small parts is in once.

### The second batch

People whose careers begin after the start arrive during the game, up to the last full year of real films. After that nobody new comes: the mod never invents people.

- **When:** the year of their first billed film, or the January after they turn 18 if that is later. Someone who only worked as a child before the start comes back
  as an adult. Someone who had only unbilled bits before the start arrives with their first billed part.
- **Who:** 15 actors and 3 directors a year (`--new-actors`, `--new-directors`), those who became most famous by the measure above, with at least two billed films and no older than 60 on arrival. Anyone on the
  always-include list comes whatever their fame. They count from their first film as an adult, even one too small for the data.
- **Promise:** how far they really went, compared with people who arrived within two years of them, gives each a rank. The rank gets the peak draw it has among the newcomers the base
  game invents (most around 45, about one in twelve a star in the making). They start small and have to earn it, so nobody is sure to become who they did in real life.
- Skills, genre fit and tags follow the tables below, from their whole career, ranked among the second batch.

### Producers and studio bosses

About 80 people in `executives.json`, for information and the player character only: they have no skills or fees.

- **Bosses:** `heads` on a studio in `studios.json` (`[{ "person": "Pat Smith (executive)", "title": "President", "from": 2005 }]`: an
  exact article title or Q number; `from` is optional). Without it, up to three "key people" from the studio's Wikipedia page as it stood in the
  first January, if they work in business or film. The importer lists the studios it found nobody for.
- **Producers:** those asked for by name, then the ones whose films took the most over the last ten years, with at least three producer credits on
  films in the mod. People already in as actors or directors aren't added twice unless they run a studio or you ask.
- The same age rules as everyone else, except that a boss with no birth date in the source is taken to be 48. An age, job or first year the source doesn't date is estimated and flagged.
- Producers who began after the start don't arrive yet.

## Numbers

Each stat is a ranking. People are ranked on the measure below, and each rank gets the value it has among the base
pack's working people in 1985. The order comes from the data and the spread from the game, so stars, names and unknowns are as common as in the base game.
`share` is a genre's part of someone's billed work; `rank` is their place among those chosen.

| Actors | Measure |
|---|---|
| Draw | fame |
| Range | 45% awards, 30% reviews of their films, 25% variety of genres |
| Charisma | 45% fame, 30% share of leads, 25% audience scores |
| Drama | 45% drama share (with some thriller and romance), 35% awards, 20% reviews |
| Comedy | 75% comedy share, 15% audience scores, 10% fame |
| Action | 75% screen action (film by film: action, some sci-fi and thriller; little in comedies and fairy tales, none in voice parts), 15% fame, less from age 45 |

| Directors | Measure |
|---|---|
| Vision | 50% reviews, 35% awards, 15% audience scores |
| Craft | 35% audience scores, 30% number of films, 20% reviews, 15% box office |
| Actors | 45% drama share and reviews, 40% awards, 15% number of films |
| Commercial | 60% box office, 30% takings against budget, 10% audience scores |

- Films in one series together weigh as much as one and a half, in every rating.
- **Genre fit**, all nine: how much of the work is in the genre compared with everyone else's (work in a neighbouring genre counts a little), more for what they make most, moved by how those films
  were received. About 13 points from weakest to strongest for an actor. Directors get up to 45 (half of it counts in a film), as in the base pack; less for short careers.
- **Career curve and peak age:** the age the box office centres on (under 30 early, over 42 late). The stored stats are the
  peak ones, worked back so that the first year shows the ranked values. Someone of 40 or less whose fame grows afterwards gets a peak
  60% of the way there, still ahead of them.
- **Fees:** the game's own going rate, up to 15% either way for a hot or cold last three years.
- **Persona tags:** from kinds of films and size of parts only.
- **Hidden traits** (ego, professionalism, leak risk and the rest) are never worked out from anything. They are left unset, and every
  save rolls its own.
- **Studios:** size by share of American takings over five years (7% major, 1.5% mini-major), then cash, reach, brand and
  specialties from their last ten years of films, on the base pack's scale for that size. Colours are made up.

## Estimates

A value the source lacks is worked out by a fixed rule and listed in the record's `ext.estimated`:

| Missing | Estimated from |
|---|---|
| Budget | takings divided by the genre's usual return; without takings, 70% of the genre's usual cost that year |
| Takings | budget times the genre's usual return |
| Running time | never estimated: a film without one shows none |
| American share | real for films on Wikipedia's list of the biggest American grosses (first run only); otherwise the year's usual split between America and abroad |
| Opening weekend | real for films that opened at number one from 1982 (Wikipedia's yearly lists); otherwise the genre's usual share of American takings, at the level known openings around that year show, and never above that weekend's number one |
| Critic or audience score | the other score, else the genre's middle score |
| Rating | the genre's most common |

Debut year is the first film in the source, or a recorded start of work up to eight years before it.

The mod opens in the first week of January (`startWeek: 1`), so nothing from the start year has happened yet.

## Posters and logos

```
npm run import:posters
```

Run it after `import:world`. English Wikipedia's articles name a logo for each studio and a poster for most films.

- **Private.** Most posters are copyrighted. These are small copies (300 pixels wide) for your own play on this PC. They go to `Mods/real-2008-posters`, marked "NOT FREE" in its `CREDITS.txt`. Never share that folder or put it in a repository; the importer refuses to write into one.
- **Order:** logos, then upcoming films, then past films from the newest back. It is slow on purpose, because Wikipedia limits how fast it can be read. Stop whenever you like and run it again: it carries on. `-- --films 700` stops after the first 700.
- **Logos by date:** a studio's article shows today's logo. To use the one it had at the time, name the files in `studios.json`: `"logos": [{ "from": "1994", "file": "Some logo.svg" }, { "from": "2020-08", "file": "Newer logo.svg" }]`. Each is used from its date until the next, so logos change as the years pass.
- **Wide posters:** British cinema posters are wider than tall. They count when the article calls the picture a poster; stills and title cards don't. A rerun fetches only what is still missing.
- **No picture?** The game draws its own poster, in lists too, and shows the studio's name in its colours.
- **Changed films:** a planned film's poster is used until you retitle the film or recast its lead. Then the game draws a new one.

## Pictures

```
npm run import:pictures
```

Run it after `import:world`. For each person, Wikidata names a photo and Wikimedia Commons supplies it with its author and licence.

- **Only free licences** are taken (public domain, CC0, CC BY, CC BY-SA and similar). A "non-commercial" or "no changes" photo is left alone and listed.
- **Kept apart:** the photos go to `Mods/real-2008-portraits`, matched by source id, so rebuilding the universe never touches them. Authors and licences are in its `CREDITS.txt`.
- **Reruns** only fetch who is still missing.
- **`Importer/missing-portraits.txt`** lists who has no picture, most famous first.

To add your own, use the main menu's **Pictures** screen: import a folder of files named after people, or go one person at a time with a search link, paste or drop, crop, next. Yours are kept in `Mods/my-pictures` and always win.

For films that came back to theaters, the worldwide total is the first run stated in the film's own article; without one, only the American reissue money is taken off.

Streaming services are never counted as distributors of films from before the start: the source lists today's services on old films they only carry.

## Television

Written to `networks.json` and `shows.json` in the mod. Television itself is switched on in the game, not here.

- **Which shows:** American scripted series known in at least 12 languages, on the air when the game opens or starting later. Children's,
  reality, talk, sketch, sports, documentary and limited series are left out. The best known fit first: about 11 at the start on a broadcast
  network, 6 on cable, 5 on premium, then half as many new ones a year.
- **Which networks:** American ones with eight such shows. Cable and premium can't be told apart for certain.
- **As they stood at the start:** cast and companies come from the article's version of that month. A show that came back years later counts as
  two runs. Audiences for the season's top 30 are real (share of homes × homes with television); the rest are rolled.
- **Estimated and flagged:** reach (from how many shows a network has), patience, tastes (its mix of genres against everyone's).
- **People:** those in the mod can be hired; others are names only, and only if they were adults.

`Importer/networks.json` is optional. `television.txt` in the same folder lists the networks found and companies without a studio.

```json
{ "networks": [{ "name": "Channel One", "shortName": "One", "called": "Channel 1", "kind": "premium", "reach": 75, "skip": false }],
  "makers": { "Pine Pictures": ["Tall Pine Television"] },
  "skipShows": ["A Show To Leave Out"] }
```

## Awards

`Importer/awards.json` is optional: who gives awards in this world, in the pack format (see "Award body" in content-packs.md). The importer
copies it into the mod and names none itself. It always sets `past: false`, so no winner is made up for the years before the start. Without
the file the mod has no awards season.

A category can carry `"source": ["Q…"]`, the award's Wikidata numbers. The importer then looks up who really won for the years before the start and
writes them to `past_awards.json`. A year Wikidata doesn't know stays empty; nothing is guessed.

## Characters and franchises

`Importer/franchises.json` is optional: which characters and franchises exist, and who held the film rights at the start. You write it, because the open sources
don't keep rights in a usable form; the importer names none itself. Without it, the mod has no known characters. In `always-include.txt`, a line can be a Wikidata number with a note, such as `Q123  # Ada Quill`.

```json
{ "holders": [{ "key": "moth", "name": "Moth Books", "kind": "publisher", "temperament": "mercenary" }],
  "works": [{ "name": "Moth Knight", "kind": "comic_series", "holder": "moth", "firstYear": 1950, "genres": ["action", "fantasy"],
    "series": ["Moth Knight film series"], "films": ["Moth Knight Begins (2004)"],
    "rights": [{ "studio": "Big Studio", "from": 1999, "until": 2012, "source": "The article it comes from" }],
    "characters": [{ "name": "Moth Knight", "type": "hero", "gender": "male", "ages": [25, 45], "traits": ["brooding"], "aliases": ["Ed Lamb"], "article": "Moth Knight" }] }] }
```

- `holder` is a holder's key, or a studio's name when the studio owns it. Left out, it is the studio that released the last film, marked as unsure.
- `rights` can say `"exclusive": false` (the owner still licenses to others), `"kind": "distribution"`, `"useItOrLoseItYears"` and `"unclear": true`.
- `series` are series as Wikidata names them; `films` single titles. From those films' cast lists on Wikipedia the importer reads who played whom. Flashback children are left out.
- **Popularity is an estimate** for the month the game opens: 22 + 14 × ln(1 + Wikipedia languages covering the character then), plus up to 14 points for the best takings of
  their films in the ten years before (40% of that when they weren't among the first two billed), between 15 and 92. `"languages": 40` skips looking the number up. A first-named character without an article
  of their own counts a third of the languages of the work's `article` (or, left out, its last film's).
- A holder can carry `"studio": "Big Studio"` when that studio is its own film arm: its characters then read "Ours" there, not "Licensed to us".
- The character a work is named after is the lead in its films, whatever the cast list's order. Jokes and cameos
  ("himself as …") are not castings. Side characters never rank above the one the work is named after.
- Supporting names found in the cast lists are kept with the work, and fill the smaller parts of new films about it.
- Everything unsure is listed in `Importer/franchises-report.txt`.

## Planned films and producing companies

- The three years from the start are written to `planned_films.json`: title, studio, date, genre, budget, rating, director and the first
  six billed. Real grosses, reviews and awards are not. Films from studios that aren't in the mod are left out.
- `film_ideas.json` holds the 40 best known films of each later year, up to last year. They are on nobody's calendar until a scenario or a
  rival makes one.
- `reality.json` holds published grosses, and openings for films that opened at number one. Nothing in it is estimated, and only the
  Timeline tab reads it.
- **Their directors.** A director who isn't among the 75 but made a film before the start is rated on that record with the measures above, against the 61, whose
  own numbers don't change. A short record is pulled toward an ordinary director (half at two films), and with one film it is flagged as
  estimated. They come with their own planned films (`attachedTo`) and can't be hired for others. A first-time director is left as a name, and the game gives them ordinary numbers in each save.
- Cast members who weren't adults the year before release, or whose age is unknown, are left out.
- When the structured source gives only a year, the date comes from the article: the American one if marked, else one without a
  place (a place alone is usually a festival), else the last.
- In `studios.json`, `"role": "producer"` marks a company whose films another studio releases:
  `releasedBy` (that studio), `owns` (true if its films are its own), `titles` (films to add that the source doesn't credit to it) and
  `onlyTitles` (use just that list). `tier` sets its size.
- A producing company reaches as far as the studio that releases its films. One with fewer than four films in the last ten years is
  judged on its next three years of plans as well, and its numbers are listed in `ext.estimated`.
- A planned film with no reported budget gets the cheaper quarter of its genre's known budgets, flagged in `ext.estimated`: such films
  are mostly small. People who aren't in the mod carry their gender and birth year, when known, on the film's credits.
