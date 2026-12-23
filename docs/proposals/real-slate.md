# Planned slates: a universe's own upcoming films

Status: **approved; step 1 (data, importer, rival calendars, producing companies) is built and switched off until it is measured.**
The owner asked for it to start before the box office fix is settled. Step 2 (your own
studio's films, passing, shelving, and the film limit scaled by slate size) is built and switched off too, and so is step 3 (films you let go, and bids for rivals' films). Next: step 4. Owner's decisions:
2010 is included; posters may be downloaded, into a private pack only; and the limit on films at once scales with studio size
so a major can run most of its own slate, with the effect shown from the same 300 paired games before it is switched on.

Asked for by the owner for the private 2008 mod. The feature is general: any
replacement universe can ship a `slate.json`. No real titles, names or images go in this repo, including here.

## What the owner asked for
- The importer pulls the 2008-09 slate (title, studio, date, genre, director, cast) into the private mod.
- Those films fill rival studios' calendars, with simulated results.
- Playing a studio, its films are yours to keep, change or cancel.
- Scripts offered to you are those films, near their real timing. Take, pass or change them; pass, and a rival can grab it.
- Logos and posters for studios and films, with a plain fallback.
- When the slate runs out, films are generated as now.

## What the sources hold (measured)
| | 2008 | 2009 | 2010 |
|---|---|---|---|
| Films from the mod's 18 studios | 168 | 172 | 144 |
| Budget known | 92% | 88% | 93% |
| Lead already in the mod | 74% | 65% | 80% |
| Director already in the mod | 15% | 16% | 22% |

- Exact release day: about 99% of articles dated 2008-09 (the structured source alone gives a bare year for about a third).
- Not in the mod yet: 301 directors and 401 of the top-three billed actors of 2008-09.
- Today's generator makes about 130 films a year.

## Data
`slate.json`: id, title, studio, year, week, genre, budget, director, billed cast, series, optional poster.
- **Attached-only people.** Directors and leads who aren't in the mod come in as people attached to their own film. They are
  credited, and you can keep them on that film, but they stay out of the hiring pool, so the number of people for hire
  and its prices don't move.
- Under-18 cast are left out, as everywhere in the mod.
- Nothing about how a film really did is imported: no grosses, scores or awards for slate films.

## Producing companies (owner's addition)
Some well-known studios make films but don't release them. Seven companies are added to the private mod, all playable. The names
stay in the owner's `studios.json`, never here.

- **A shared film stays with the releasing studio**, with the partner named on its page (owner). The source often leaves the
  releasing studio off the producer list, so "not listed" is not proof that a film was the partner's alone.
- **Exceptions (owner):** some companies own their films and franchises whoever releases them. `studios.json` marks them, with a
  list of titles for films where the source names no producer.
- **Financing partners (owner):** a partner's shared films become its own only in a game where you *play* that partner; the
  releasing studio loses them in that game. In every other game the partner is a name on the releasing studio's films and
  releases nothing itself. Real co-financing (pay half, keep half) comes after contracts.
- **Released through a partner:** the film shows both names. A producing company has no distribution of its own, so its reach is
  its usual partner's. The partner's cut is a new cost. **Proposed, shown to the owner before it is added:** 12% of the studio's
  income from theaters, home video and TV, with you paying the marketing. 8%, 12% and 15% are measured side by side.
- **Few past films:** one of the seven has none before the start and two have three or fewer. Their size, cash, prestige and
  specialties can't be measured from films, so they are estimated from the next few years' budgets and flagged.
- More studios means more rival films, so the 300 paired games use the full list of studios.

## Rivals
- A slate film replaces a generated one on that studio's calendar. Weeks the slate leaves thin are not topped up.
- Quality and luck are rolled per save, as for generated films. The budget is the film's own; the lead's draw is the real lead's
  draw in that save. Both are inputs the formula already has, but they change its results, so they are measured first.
- Rival films book their real cast and director for the shoot.

## Your studio
| Film opens | State when you start | You can |
|---|---|---|
| First eight months or so | Shot, or in post | Keep it, move the date, change the campaign, or cancel it. Cast and director are fixed |
| Later | A project with a script, director and cast attached | Keep, recast, change director, budget, title, date, or pass |

- You inherit no more finished films than your studio's normal limit (3, 4 or 6). Their budgets are charged as if you had
  greenlit them, so starting with films is not free money.
- The rest of your studio's films arrive as offers about a year before their real date. Limits on films in production stay
  as they are, so a major can't make its whole real slate and has to choose.
- Pass, let an offer lapse, or cancel before the shoot, and a rival can pick it up, weighted by size and specialty, a few
  months later than its real date.
- A few rival films a month are open to bids. Take one and it leaves the rival's calendar. This keeps the desk full for
  small studios with few films of their own.
- Script grades are rolled per save. Knowing how a film did in real life tells you nothing.

## Logos and posters
- **Logos:** 14 of 18 studios have one on Wikimedia Commons. Shown on studio pages, Industry, New Game and the Continue card.
- **Posters:** 541 of 543 articles dated 2008-09 name one. They are copyrighted; Wikipedia shows small copies under fair use. They would
  go in their own art pack beside the portraits, marked "not free", never in the repo, and never to be shared.
- Fallbacks: the generated poster and the studio's name in its colours.
- Downloads are resumable and run apart from the main import: slate films first, then past films from the newest back.

## Measuring before switching on
300 paired games: mod today against the slate for rivals only, then with your own films too. Margin, profitable years, crowding,
first choice for a lead free, board goals met. Anything that moves the economy comes back to the owner first.

## Build order
1. Slate data, importer and rival calendars. 2. Your own films at the start. 3. Offers, passing and rivals taking them.
4. Logos and posters. New games only; saves already in play keep generated films.
