# STUDIO HEAD: design

Working title. This file is the source of truth for what the game is. Decisions and their reasons are
in [DECISIONS.md](DECISIONS.md); the order of work is in [ROADMAP.md](ROADMAP.md). Neither this file nor
those depend on any chat history.

## Vision

A PC simulation where the player runs a movie studio in an open-ended sandbox, in the spirit of
Total Extreme Wrestling (TEW):

- **A deep database:** actors, directors, studios, genres, franchises, critics, all with histories going
  back before the start year.
- **Booking decisions that matter:** which script, which director, who to cast, how much to spend, which
  story beats, when to release, how much marketing.
- **Hidden stats:** scripts have a hidden quality; people have hidden consistency, ego, leak risk and
  professionalism. The player learns them from results, never directly.
- **Weekly progression:** time moves a week at a time, with a "sim until something needs my attention"
  button.
- **Heavy moddability:** all content is data. The base game is itself a content pack, and anything it does
  a mod can do.

**Tone:** loud, confident show business, not quiet office software. The game should feel lively, not like
charts and menus. It is dense and information rich like TEW and Football Manager, with the atmosphere of
the film business (Hollywood Animal), and the presentation of wrestling sims: event posters, crowd heat,
rivalry graphics, entrance-style profile cards, title and award histories. Opening weekend should feel like
a main event.

## Core architecture

- **Engine and interface are separate.** The simulation is pure TypeScript with no UI, DOM or Node imports,
  so it can be tested and balanced headless. The UI holds a snapshot of the game and owns no rules.
- **All content lives in data files:** actors, directors, studios, genres, franchises, characters, awards,
  critics, events, names, headlines, era skins, images and fonts. The base game ships a fully fictional
  universe of original actors, studios and franchises. Anything else loads through the same format as
  user content packs.
- **Content packs:** a folder of JSON files plus an `images/` folder. The game loads the base pack and any
  extra packs in order. When two packs replace the same record, the conflict is logged and shown in the
  Mods screen. Format: [docs/content-packs.md](docs/content-packs.md).
- **Every tunable number lives in one file:** `config/balance.json`.
- **Saves stay fast for 30+ year games.** A save stores which packs it used, the seed and only what changed
  during play. The history book (films, awards, box office records, filmographies) is kept forever;
  weekly detail is rolled up into yearly summaries. Details: [docs/saves.md](docs/saves.md).
- **Desktop:** Electron, for its proven Steam path (Workshop, achievements, cloud saves).
- **Sound:** hooks for later; no audio in version one.

## Version one scope

1. **Time:** weekly turns, plus "sim until something needs my attention". Start year selectable, default 1985.
2. **Studios:** the player picks one. Studios have cash, prestige, genre specialties, distribution reach and
   a brand reputation (family friendly, prestige, edgy and so on).
3. **Database:** about 300 original fictional actors with ages, careers and film histories going back before
   the start year, about 30 directors, about 12 studios, and the genres action, comedy, drama, horror,
   sci-fi, fantasy, thriller, romance and animation.
4. **Actors:** visible stats (acting range, charisma, box office draw, action, comedy, drama) and hidden stats
   (consistency, ego, leak risk, professionalism). Hidden stats are discovered through results, as ranges
   that narrow. Actors age along a career curve, and permanent changes (fame after hits and flops,
   injuries, scandals, comebacks) sit on top of the curve.
5. **Movie pipeline:** pitch, script, cast, director, budget, story beats, marketing, release date, release,
   results.
6. **Story beats:** key moments, not scene by scene (plot twists, deaths, cameos, villain reveals,
   post-credits scenes, sequel setups). Each affects quality, hype, rating and fan reaction.
7. **Content tags and ratings:** every booked beat carries tags (violence, language, sexual content, drugs).
   Ratings (G, PG, PG-13, R, NC-17) come from the totals with real-world style rules: one strong word stays
   PG-13, a sex scene pushes to R. The rating affects audience size, merchandise potential and critics.
8. **Scripts have a hidden quality.** A great script with a bad director plays differently from the reverse.
9. **Marketing:** trailer timing, spend and release window, which drive hype and the opening weekend.
10. **Results:** critic score and audience score (separate), opening weekend, total box office, domestic and
    international split, home video and TV revenue as its own line, profit and legacy points. Critics are
    named fictional people with biases and their own voice.
11. **Hype and press tours:** actors can do press tours. A high leak-risk actor can spoil the plot, which can
    hurt or help hype. Fans react to casting before release.
12. **Scores and difficulty:** profit, prestige and legacy on one dashboard. Difficulty presets (Easy,
    Normal, Hard, Custom) with sliders for studio cash, rival aggression, random events, deaths and
    scandals, board patience and hidden-stat visibility. A Free Play mode with no firing and no goals.
13. **Creation tools:** create an actor, director, studio and franchise in game, saved in the content pack
    format. Actors can have a portrait image (a user-supplied file, with a generated placeholder).

**Interface:** one look on every screen, in the manner of Total Extreme Wrestling: near-black panels, solid theater red heading bars, gold accent, losses in orange,
black lists, one yellow accent, real photos. A weekly hub with an in-tray, the next opening, our films, the box office
and the headlines; posters built from fonts and colours; named critics with review quotes. Only opening weekends and
records (awards later) get the big photo banner. An era supplies words and poster fonts, not a different look. A short
interactive tutorial for the first film.

**Balance tooling:** a headless report that runs bot players and thousands of films and breaks results down
by genre, budget, star power, rating and era. Outcomes should be believable: great casts don't guarantee
hits, flops make sense, and lucky outliers are rare but possible.

## Deferred to later versions

The data model leaves room for all of these; none is built in version one.

- **Version 1.1 (approved, immediately after version one):** properties and rights, persistent
  characters and recasting, fidelity, multi-film contracts, basic sequel and setup tracking. Design:
  [docs/proposals/universes.md](docs/proposals/universes.md). Step 7 lays the data groundwork.
- **Version two (approved):** rival studio slates and rights bidding, phase plans and crossovers, the full
  continuity web.
- **Version two candidates:** rival studios running their own slates and decisions (poaching talent,
  release date fights; also the natural brake on a snowballing expert player), talent scouting and a
  talent pipeline, awards shows, chemistry between actors, franchise fatigue,
  era trend shifts, random actor deaths, writer relationships that improve the pitch desk.
- **Television, and stories that cross between shows and films:** moved up by the owner, see
  [docs/proposals/television.md](docs/proposals/television.md).
- **Version three candidates:** owning a network, streaming (the shrinking home video line after the DVD
  peak sets this up), merchandise and theme parks.
- **After version one, on desktop:** Steamworks (achievements, cloud saves, Workshop upload and download).
- **Art:** a commissioned portrait and poster parts set (see DECISIONS.md: not started yet).
- **Era skins for decades other than the 1980s.**
