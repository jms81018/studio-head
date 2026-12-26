# Proposal: the character pool

> Status: **what a known character sells is on in the base game at 0.15, with audiences tiring of anyone seen too often (owner).** **Approved, in the order below** (section 5 and license prices still need their own approval and measurements). **The first half (sections 1 to 3, and ownership and the lock from section 4) is built;** the rest is not. Not built yet: saving a character made in a game into a mod, and marking crossovers in the records. It brings part of [universes.md](universes.md) forward: persistent characters and
> simple crossovers. Every number is a starting guess, and none is switched on without the owner's approval.

## What exists today

- `characters.json` holds a name, archetype, popularity, traits, playing age, starting status and relationships. The base pack has 14.
- Every script part already has a made-up person to play (name, type, age, traits), used once and forgotten.
- Film credits have a place for a character link. The history book uses it; the weekly game never fills it.
- Missing: choosing a character for a part, any memory of what happens to them, any rights rule, and franchises or sequels for
  the player's own films. Characters aren't in the Database editor.

## 1. Any character, any part

- On the greenlight's casting step each part gets **Change character**: a searchable list of the whole pool, with filters for
  source, type, alive or dead, whether you have the rights, and popularity. Keep the script's own character, pick one, or create one.
- Any character fits any part: a hero can be this film's villain. The part keeps its tier (lead, supporting...), so fees and
  bookings don't change. Playing age and type come from the character, as information, like today.
- Characters from two or more sources make the film a **crossover**, marked on the sheet, poster line, headlines and records.
- A dead character can be used with a reason: prequel, back from the dead, or another version of them.

## 2. Creating characters

- **While greenlighting:** name, type, gender, playing age, traits, a line of description. Saved with the game and owned by your
  studio. "Also keep for future games" writes them to your Database editor mod.
- **In the Database editor:** a Characters tab with the same form, plus source, popularity and relationships.
- **From a hit:** any part in one of your films can be promoted to the pool, so an original can grow into a series.

## 3. The profile

A page per character, linked from casting, film pages and people's pages:
- films in order, with part, gross and scores;
- who played them, and which portrayal was received best;
- popularity over time;
- status (alive, dead, missing) and the film that changed it;
- source, owner, and who may use them now.

A death only happens if you say who dies when you book the death beat. Popularity starts from the pack and moves after each film:
up when many people saw it and liked it, down after a disliked one, slowly fading when unused. It is **shown only** until section 5 is approved.

Saves keep only changes: status, popularity by year, and created characters. The film list is worked out from credits.

## 4. Rights

> Expanded in [rights.md](rights.md), which also covers the public domain. That plan is approved.

| Whose character | With rights on |
|---|---|
| Your studio's own, or one you created | Free |
| Public domain | Free, for everyone |
| Covered by a license you hold | Free until it ends |
| A rights holder's or another studio's | Locked until you have a deal |

- **New Game option: "Character rights" on or off.** Off means every character is free to use for the whole game. The save remembers it.
- **First version:** ownership, starting licenses from pack data and the lock. **Second version:** buying: a license for one film or
  several years, with a price and an end date. A crossover needs rights to every borrowed character.
- License prices are new costs, so they need approval and measurement.

## 5. Box office (proposal only, needs approval)

**A known character sells tickets like a known title.** Opening x (1 + 0.4 x pull / 100).
- Pull is the most popular character's popularity in a lead, co-lead or supporting part, plus a quarter of the others', up to 100.
  A supporting part counts half, a cameo a tenth. A new or script-made character has none, so **today's films don't change**.
- Example: a hero at 82 in the lead gives about +33% on the opening. A sequel with a fan base of 82 gives +66% under today's rule.
- A film in a franchise uses the larger of the two boosts, never both, or the same fans would be counted twice.

**Crossovers** are a gamble, not a bonus:
- The best character from each further source counts half instead of a quarter, because they bring different fans.
- The first meeting is news: extra hype. Each repeat of the same pairing earns half as much as the one before.
- Fans expect more: audiences score a crossover about 3 points harder, and a disliked one lowers the popularity of everyone in it.
- Quality is untouched: a famous character never improves a film, the same principle as stars.

**Dead characters:** a return earns hype the first time; each one after that weakens later deaths and returns.

**Keeping the economy level:** license fees should cost roughly what an average film gains, so rights pay off only when the film is
good. With rights off there is no fee, so the game gets easier, and New Game would say so. Measured over 300 or more paired games
each: no pool characters (must match today exactly), licensed characters, crossovers, and rights off.

## 6. What needs contracts first

| Piece | Needs talent contracts? |
|---|---|
| Any character in any part, creating them, profiles, crossovers, rights on or off | No |
| Buying rights from a holder or studio | No. It is a deal with a company and can be built alone |
| Popularity and crossover effects | No, but they should wait for rights prices |
| Signing an actor to play a character for several films | **Yes** |
| Recasting that costs fans, and an actor's option running out | **Yes** |
| Multi-film plans with the same cast | **Yes** |

Contracts should be designed knowing characters exist, so a deal can say "three films as this character".

## 7. Private mods

- The public repo gets the feature and invented characters only. Tests use invented ones.
- The importer would write real characters to the private mod folder, like people: name, source, owner, and who played them where the
  sources say. Popularity would come from fame before the start year by a written formula, flagged as estimated. Coverage of "who
  played whom" is unknown until tested, and owners will often need correcting by hand.

## 8. Build order

1. Main menu, then the player character (approved).
2. **Pool, first half:** choose, create, promote, profiles, editor tab, rights lock and the New Game option. No effect on money.
3. **Contracts**, able to name a character.
4. **Pool, second half:** buying rights, then popularity and crossover effects, measured together.
5. Real characters in the private mod: any time after 2.
6. Release and production work. Recasting penalties, continuity and rival crossovers stay in versions 1.1 and 2.

## Decided

- The order above.
- With rights on, other studios' characters stay locked until buying exists. New Game can turn rights off.
