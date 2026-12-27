# Other start years for the private mod: 2000 and 2015

Status: proposal only. Nothing is built.

## In short

The importer already takes any start year (`npm run import:world -- --start 2000`), and each year becomes its own mod. The people, films and calendar would mostly come out by themselves. What needs work is the settings files
(they describe January 2008), and checking the money, because the mod's box office rules were fitted to 2008.

**Suggestion: 2015 first if you want streaming and shared universes, 2000 first if you want the least risk. Do one, play it, then the other.**

## What works today for any year

- People's fame, skills and fees "as of" the start, film history before it, newcomers after it, real films for the first three years, ideas after that, posters and pictures.
- Pictures are kept per person, so most of what is downloaded for 2008 can be reused.
- The economy has numbers for every year from 1970 to 2025: ticket prices, costs, home video, overseas share, television.

## What each year needs

| | 2000 | 2015 |
|---|---|---|
| **studios.json** | New: several companies were separate or had other owners, and some in the 2008 file didn't exist | New: several from 2008 had closed or merged, and new small distributors had appeared |
| **Logos and studio heads** | Mostly the same logos; new heads | Newer logos; new heads |
| **networks.json** | New: some broadcast networks differ | New: streaming services become real buyers |
| **franchises.json (film rights)** | New: many comic characters were with other holders, or in dispute | New: the big shared universes were running, and some rights had gone back |
| **awards.json** | Same awards, small changes | Same awards, small changes |
| **always-include.txt** | New list of names about to break out | New list of names about to break out |
| **How much real future there is** | About 25 years of real debuts and films to draw on | About 10, so newcomers and film ideas run out much sooner. The mod never invents people |
| **Film history** | Good: 20 years behind it | Best covered of the three |
| **Television** | The schedule before it is well covered | Many more shows, so the choice of what to keep needs care |

## Code changes

1. **Settings per start year.** One folder of settings per year (`Importer/2000/`, `Importer/2015/`), so building one never overwrites another. Files you haven't made for a year fall back to the shared folder, with a warning.
2. **Film range.** The importer reads films from 1980. A 2015 start could begin at 1990 to save time; a 2000 start should keep 1980 so veterans have a past.
3. **Streaming, 2015 only.** The game has no streaming income for films, only home video and television. Without it a 2015 start works, but one of the period's biggest changes is missing. Owning or selling to a service is on the roadmap.
4. **Big names scarce on Hard** is tied to 2008 (`scarceStars.startYears`) and would need checking for each year.

## The money

- The rule that films earn most on their first weekend was fitted to real 2008 openings. In 2000 films opened smaller and held longer; by 2015 the biggest opened larger. Each year needs its openings compared with the real ones, by genre and budget, as was done for 2008.
- Star fees and the distributor's cut were also set for 2008.
- Each year then needs the usual 300 or more paired games at a large, a middle and a small studio. **Any new number is brought to you before it is switched on.**

## Order, if you say yes

1. Settings per year (code), with 2008 unchanged.
2. Research and write the year's settings files, with sources, and anything unsure flagged. They stay private.
3. Build it, check who is in and who isn't, and show you the top names.
4. Compare openings and margins with the real year, and bring you any fix.
5. Play the first year, then hand it over.

## Questions

1. Which year first?
2. For 2015: is it fine to play it before streaming income exists?
3. When real debuts run out, should the game stay without newcomers, or may it invent people from then on?
