# Fan casting

**Status: FC1 is built and ON: information only, films only** (`engine/play/fanCasting.ts`, `characters.fanCasting`). It moves no hype, money, fee or
quality; a test plays the same film with it on and off and compares the books. Being the fans' favorite does not raise a fee. FC2 and FC3 (the money effect)
are not built and wait for a test the owner has seen.

As built: the campaign runs in the news for a script we hold once its character is **announced** from the cast screen (weeks 1, 4 and, for the best loved, 8).
Cast at once and the names still show; there is just no campaign first. Only characters in the pool count, so a universe without any (the private 2008 mod
today) has fan casting only for characters made or kept during the game.

Before you cast a character people already know, fans push a few names. You can give them what they want, or not. Then the film
opens, and either of you can turn out to be wrong.

## 1. What already exists

Most of the machinery is there. What is missing is the part *before* you cast.

| In the game today | Where | Fan casting uses it for |
|---|---|---|
| Characters who last, with a popularity and a list of who played them | Character pool | Who is worth arguing about |
| How well someone suits a character on paper: genre fit, age, type | Casting screen | Finding the perfect fits and the long shots |
| Fans' first reaction to a casting (love, warm, split, backlash), with attachment to the last actor | `play/portrayal.ts`; its effect on the opening is **off** | The answer to your choice |
| Fans' verdict after opening, and whether they changed their minds | Same file, on, information only | Proving someone wrong |
| Headlines for love, backlash, a recast, fans won over or lost | `headlines.json` | The same style of news, earlier |
| Hype meter and its limits | Campaign | The only road to money |
| Hidden match between an actor and a part, with screen tests | Built, **off** | Why the fans' choice isn't automatically right |

## 2. When it happens

- **A known character** in a lead, co-lead or supporting part: from the pool, from a sequel, or from a property you adapt.
- **Popularity decides the noise.** Below about 30 nobody campaigns. Around 50 there is a list. Above 70 it is a story for weeks.
- It starts when the script reaches you, so there is time to read about it before you cast. If you put a known character into a script
  while greenlighting, the list is there at once, without the news beforehand.
- An original character in an original film gets none of this.

## 3. The names

Three to five, each with a share of the noise:

| Kind | How many | How fans find them |
|---|---|---|
| **The one they had** | 0 or 1 | A sequel, and they liked the last actor in the part. Usually the loudest |
| **Stars** | 1 or 2 | Big draw, roughly right for the part |
| **Perfect fits** | 1 or 2 | Best on paper for age, type and genre, whatever their fame |
| **A long shot** | 0 or 1 | Unknown, or cast against type, with a small loud following |

- Fans use **only what everyone can see**. They never know the hidden match or anybody's hidden traits, so they can be wrong for honest reasons.
- They don't care whether someone is busy, expensive or under contract to a rival. The screen tells you that part.
- The list is rolled once per project and stays put. Looking again never changes it.
- A pack can name its own favorites for a character (`fanCasts`), otherwise the game picks.

## 4. Your choice

| You cast | Fans |
|---|---|
| Their front-runner | Delighted. The best first reaction there is |
| Another name on the list | Pleased, with some grumbling from the losing camp |
| Someone else who clearly fits | A shrug, or curiosity. Not a punishment |
| Someone else who doesn't, while a loud favorite was there to be had | Backlash |
| Someone else because the favorite was booked | Milder: they know it wasn't up to you |

This **replaces part of** today's first reaction instead of being added on top, so nothing is counted twice.

## 5. The film decides

| | The film and the performance work | They don't |
|---|---|---|
| **You listened** | "They were right all along" | "Be careful what you wish for" |
| **You didn't** | "We take it back" | "They told you so" |

- The next film starts from this verdict, as it does today.
- The project page keeps the argument: who they wanted, whom you cast, how it ended.
- Your studio gets a record: "Fans have been right about 4 of your 9 castings." It tells you how far to trust them.
- If the one you passed over has a hit elsewhere soon after, the paper reminds you.

## 6. Where you see it

- **News and gossip:** the campaign starting, a new front-runner, the day you cast, the verdict.
- **Cast screen:** a "Fans want" strip above the table with each name, photo, kind, share of the noise, fee, and whether they are free.
  One click puts them in the part. The same people carry a small mark in the table.
- **Person page:** "Fans want them as ...".
- **Cast the rest** ignores the campaign. It marks a fan favorite it happened to pick.

In universes with real people the fans are the game's own crowd: no quotes from real people or outlets, and nothing drawn from
anyone's private life. Real names live only in private mods.

## 7. Money

- The only effect is on hype, and so on the opening. Quality, reviews and fees don't change.
- It stays inside today's limit for fans' first reaction: 10 hype points for a character everyone loves, worth about 10% of the opening.
- The switch is `characters.fans.enabled`, already off, plus a new one for fan casting. Off means talk only, and a game must be
  **identical to the dollar**.

**The test, before asking to switch on:**

1. 300 paired ten-year games, base game from 1985 and the 2008 mod, with bots that make sequels and use known characters. Ordinary bots
   rarely do, and would show nothing.
2. Four ways to play: ignore the fans, always take the front-runner, always take their best fit, cast carefully and use the list as one input.
3. **Good result:** the average casting moves nothing beyond the noise; always obeying doesn't beat casting carefully; ignoring them costs
   something on a beloved character and nothing on a minor one.
4. Also reported: how often fans turn out right. Aim for a little better than half, so the list is worth reading and not worth obeying.

The hidden match matters here. While it is off, fans judge on the same facts that decide quality, so they are right too often. The test runs with it off and on.

## 8. Stages and order

| Stage | What | Needs |
|---|---|---|
| **FC1** | The list, the cast screen, the news. Information only | Nothing new |
| **FC2** | Fans answer your choice; the verdict, the record, the one who got away. Money effect built, off | FC1 |
| **FC3** | The test, then the question to the owner | FC2, and free machine time |
| Later | Shows, and arguments about rivals' castings | FC2 |

**Suggested place:** next to be built once film length is settled. It is small, touches no formula until FC3, and gives the open question about
fans' first reaction and the hidden match (`docs/questions.md`, 4) something to do.

## 9. Questions, answered by the owner

1. **Should being the fans' favorite raise someone's price?** **No, for now.** It is realistic, but it is a second money effect and would hide the first.
2. **Films only at first, or shows too?** **Films only at first.**
