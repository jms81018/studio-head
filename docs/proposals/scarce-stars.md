# Scarce stars: a harder 2008 mod, on Hard only

**Status: approved, built and on for new Hard games in the 2008 mod only** (`difficulty.scarceStars` in balance.json; a pack can bring its own as `universe.scarceStars`, so no importer run is needed). Easy and Normal stay exactly as they are (owner). Results: see the end.

The 2008 mod has far more stars and good directors than films to put them in, so a good player earns a lot (docs/questions.md, 21). Cutting them for
everyone was too hard on beginners. This makes it part of Hard instead.

## What Hard would add, in this mod

- Actors' **draw above 50** moves halfway back to 50 (90 becomes 70). Nobody passes anybody.
- Directors' four **skills above 50**, the same.
- **Actors' fees 40% lower,** because they bring in less.
- People who arrive later get the same.

## How it would work

- The mod's files keep the full numbers. The game applies the cut when it prepares a Hard game's people, so one mod serves every difficulty.
- The numbers live in the mod's `pack.json` (`universe.scarceStars`: above, keep, fees), written by the importer. A pack without them, such as the base
  game, plays the same on Hard as today. Any mod maker can set their own.
- **New Game** gets one more line under Custom settings, "Stars: usual / scarce", shown only when the pack has the numbers. Hard picks "scarce". Then
  changing another slider on Hard doesn't quietly bring the stars back.
- The choice is kept in the save. **Games already begun, on any difficulty, never change.**
- The Talent pages show the cut numbers in such a game, since that is what those people are worth there. The Database editor shows the full ones.

## Undo

Three ways: pick "Stars: usual" for one game; set `difficulty.presets.hard.stars` to `usual` for all new games; or rebuild the mod without the block.

## Tests to write

Easy and Normal in the mod, and every difficulty in the base game, give identical games before and after. An older Hard save plays on unchanged. A Hard game's
numbers are the cut ones. Then the measurements below are repeated on the real build before it is switched on.

## Results

300 paired ten-year games each on Hard in the 2008 mod. "Fails" is fired or bankrupt within ten years; most failures are firings, and the bots don't react to the board's warnings.

| | Largest: fails | profitable years | Mini-major: fails | profitable years | Small: fails | profitable years |
|---|---|---|---|---|---|---|
| Beginner, Hard today | 73% | 55% | 85% | 37% | 92% | 26% |
| Beginner, scarce stars | 98% | 25% | 96% | 22% | 98% | 17% |
| Good player, Hard today | 12% | 90% | 38% | 70% | 66% | 47% |
| Good player, scarce stars | 43% | 73% | 65% | 53% | 78% | 39% |
| Expert, Hard today | 1% | 99% | 6% | 94% | 25% | 78% |
| Expert, scarce stars | 3% | 97% | 11% | 89% | 36% | 68% |

What a good player earns back on each dollar of film cost at the largest studio falls from 85 cents of profit to 45. An expert's falls from $1.80 to $1.17.

**Recommendation: build it and let Hard use it.** Hard at the largest studio is close to easy for a good player today. Scarce stars makes it a real challenge an expert still
wins. Beginners already fail there most of the time and have Easy and Normal, which don't change.

**Approved by the owner.** On for new Hard games in the 2008 mod.
