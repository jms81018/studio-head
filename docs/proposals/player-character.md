# Who are you? A player character, and producers and executives

Status: **approved** (build after people's records), except the last section. Nothing here changes a formula.

## New Game
A new step 3, "Who are you?", between the year and the studio:
- **Create my own:** name, photo (any image file, cropped like the Pictures screen), age and a background (from a list packs can extend).
- **Play as someone:** search actors, directors, producers and executives; filter by type; the person's photo and record beside the list.
  Only adults who are alive and working in the start year.
- **Random:** draws a person, with "Draw again".

Picking an executive highlights the studio they run at the start, but any studio can still be chosen.

## Producers and executives as data
One new file, `executives.json`. One record type covers both, because people move between the jobs:

| Field | Meaning |
|---|---|
| id, name, born, debut, retires, gender, nationality, portrait, bio | As for actors and directors |
| roles | `producer`, `executive`, or both |
| jobs | List of { studio, title, from, to } |
| genres | What they are known for (words only) |

- Film credits get a `producer` role, so past films count toward a producer's record.
- The base pack gets about 25 invented people: a head for each studio and a dozen producers.
- Editable in the Database editor, on the Pictures screen, and patchable by mods like every other record.
- Replacement universes import theirs from open data (producer credits on films already in the pack, and studio chief
  positions), with an "always include" list. Nobody is written in from memory. Output stays outside the repo, and the test that
  guards against imported data covers the new file.

## In the game
- **Profile page:** photo, background, studio, years in the job, films released, hits and flops, total box office, best and worst film,
  records held, board verdicts by year, and any earlier career as an actor, director or producer.
- **News:** headlines and gossip can name you (your appointment, records, a big hit or a bad year, being fired).
- **Records:** you count in the producer and studio head lists.
- **Saves:** a small `player` block. Saves made before this get a plain "Studio head" that can be named from the profile page.
- If you play as an existing person, rivals can't hire them.

## Proposed, not to be built without the owner's approval
**Background bonuses** (all small, each with a cost, off until measured over 300 paired games):

| Background | Helps | Costs |
|---|---|---|
| Former agent | Agents' offers last two weeks longer | Agents write more often |
| Former critic | See script grades a little more accurately | Critics who disliked you start colder |
| Former director | Learn directors' hidden stats faster | The board expects one well reviewed film a year |
| Finance | Slightly cheaper bank interest | Stars start wary |
| Family business | The board starts more patient | It expects more in year three |

**Casting yourself** (if you play as an actor or director): allowed at your normal stats, with no fee, since you pay yourself. To
stop that from being free star power, the film is charged your usual fee as a cost, the press covers it as a vanity project when it
flops, and you are booked like anyone else. Under this rule money works out as if you had hired a stranger with the same stats.

## Build order
*All four steps are built. Bonuses and casting yourself are not.*
1. `executives.json`, the base pack's people, the editor and Pictures screens.
2. The New Game step, the save block and the profile page.
3. News and records.
4. The importer's producers and executives, for replacement universes.
