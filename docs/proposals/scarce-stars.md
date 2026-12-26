# Scarce stars: a harder 2008 mod, on Hard only

**Status: proposal. Not built into the game, nothing changed.** Easy and Normal stay exactly as they are (owner). Results: see the end.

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

Being measured over 300 paired ten-year games on Hard: beginner, competent and expert bots at a major, a mini-major and a small studio.
