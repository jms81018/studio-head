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
3. To add people, type their names in `Importer/always-include.txt` and run the command again. A minus in front leaves someone out.
4. To choose studios yourself, or merge several labels under one, rename `studios-suggested.json` to `studios.json` and edit it.
5. Change numbers in the game's Database editor, not in the mod's files: a rerun rewrites the files, while the editor's
   changes live in their own mod and load on top.

Options: `--start 2008`, `--actors 300`, `--directors 50`, `--out <folder>`.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Wikidata | CC0 (public domain), no key | films, credits, dates, genres, scores, awards, people |
| English Wikipedia infoboxes | CC BY-SA 4.0, no key; for private use | budget, takings, billing order, American distributor |

Ids are Wikidata's (`real_2008:actor.q123`), so a person keeps one id in every pack made this way.

## Who gets in

Films: American films and co-productions covered by at least 10 Wikipedia languages; no television films, shorts or documentaries.

- **Barred:** no birth date in the source; born less than 19 years before the start year (so nobody is under 18 at any
  time in the first year); died before the start; no film before the start.
- **Fame** = 60% box office + 25% how widely known the films are + 15% major acting or directing awards. Each film
  counts by billing (first 1, second 0.7, third 0.45, fourth 0.3, fifth 0.22, other billed 0.12, unbilled 0.03) and halves every 8 years.
  Only a person's best six films count, so hits make a star, not a long list of films. Takings are the square root of the start year's dollars, and count 60% in a film series, where the title sells tickets too.
- **Places:** the always-include list, then the most famous with three billed films and one in the last five years. One in five
  actor places goes to people whose fame grows most in the four years after the start: names about to break out. They need
  only one earlier film, and must be 32 or younger or within 14 years of their first film here.
- Someone who acts and directs is in once, as whichever they are better known for.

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
| Action | 75% action share (with some sci-fi, fantasy, thriller), 15% fame, less from age 45 |

| Directors | Measure |
|---|---|
| Vision | 50% reviews, 35% awards, 15% audience scores |
| Craft | 35% audience scores, 30% number of films, 20% reviews, 15% box office |
| Actors | 45% drama share and reviews, 40% awards, 15% number of films |
| Commercial | 60% box office, 30% takings against budget, 10% audience scores |

- **Genre fit**, all nine: how much of the work is in the genre compared with everyone else's, moved by how those films
  were received. About 13 points from weakest to strongest for an actor. Directors get up to 40 (half of it counts in a film), as in the base pack; less for short careers.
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
| American share | the year's usual split between America and abroad |
| Opening weekend (always) | a fixed share of American takings by genre |
| Critic or audience score | the other score, else the genre's middle score |
| Rating | the genre's most common |

Debut year is the first film in the source, or a recorded start of work up to eight years before it.
