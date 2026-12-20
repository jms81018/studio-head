# Proposal: where scripts come from

> **Status: approved** by the owner (70% of submissions follow the focus; commissioning by genre and director; writers wait for talent scouting). Built; the soft focus is on, capped at 45% of submissions per genre from learning (themes are not built yet). The script quality distribution
> stays exactly as it is (normal, mean 50, sd 17, clamped 5–97, shifted by prestige on the desk);
> anything that would change it is marked as a formula question for the owner.

## Why

Today four scripts land on the desk every few weeks, each in a genre picked at random from all nine.
That's fine for a general studio, but a player running a horror shop gets romances, and a modder
building a superhero universe gets small-town dramas. Script supply should follow what the studio
is, and a player should be able to go and get the script they want instead of waiting for it.

## 1. Submissions follow the studio's focus

Each studio gets a **script focus**: a weight per genre, plus optional **themes** (see below).

- **Default focus** comes from the studio's existing `genreSpecialties`: a genre the studio is known
  for is sent more often. A studio with no specialties gets the even spread it gets today.
- **Soft focus** (the default): about 70% of submissions come from the focus, 30% from anywhere, so
  a horror shop still sees the odd comedy it could gamble on.
- **Hard focus**: 100% from the focus. Set by a pack or mod on a studio, or by the player in New
  Game for their own studio.
- **Learns from you**: after each greenlight, the focus drifts a little toward that genre (agents
  send what you buy). Off under a hard focus.

Only the genre (and theme) of a submission changes. Its quality is drawn exactly as today, so the
quality of scripts arriving is unchanged; the prestige shift and the "most desks have one decent
script" rule apply as now.

**Themes** solve the superhero case. Genres are coarse (a superhero film is action, sci-fi or
fantasy), so a pack can define themes: `superhero`, `spy`, `sports`, `period`, `creature feature`.
A theme carries its own title words and logline parts (the same list format as `titles.json` and
`loglines.json`, keyed `titles.theme.superhero…`) and the genres it fits. A studio with a hard focus
on `superhero` only gets scripts that use that theme's titles and loglines, so they read as
superhero scripts. Themes are pure data; the base pack would ship a handful.

Pack format (on a studio, patchable like any field):

```json
"scriptFocus": {
  "genres": { "base:genre.action": 3, "base:genre.scifi": 2, "base:genre.fantasy": 1 },
  "themes": ["mymod:theme.superhero"],
  "hard": true
}
```

## 2. Commissioning a script

A new button in the development lane: **Commission a script.** You set:

| Choice | Effect |
|---|---|
| Genre (and theme, if any) | What you get |
| Scope (small / standard / big) | The scope the script is written to, so the budget it will need |
| A director to develop it with (optional) | The script is written for them: it arrives with that director attached and their fee locked, and it takes a few weeks longer |
| A writer (optional, see question 2) | Who writes it |
| Fee | Paid up front: the script price for the scope, at a middling grade |

The script arrives **8–14 weeks later** (longer for big scope) with a coverage grade, and goes into
development like a bought script. It takes a development slot while it's being written. Quality is
drawn from the same distribution as submissions, with the desk's prestige shift: commissioning gets
you **the script you asked for, not a better one**. You can still pass on it when it arrives; the fee
is gone. That keeps commissioning a planning tool (fill the summer slot with an action picture)
rather than a quality lever, and leaves room for a rewrite step (already on the roadmap after live
production step 2) to be the quality lever.

Bots and rival studios can commission the same way once rival studios run real slates (version 2).

## 3. Scripts from properties and continuity (version 1.1 and 2)

Once properties exist (version 1.1, docs/proposals/universes.md):

- **Owning or optioning a property** adds it as a source: you can commission a script *from* it
  (choosing an arc, if the property has arcs), and the script carries the property, its characters
  and the fidelity choices.
- **Sequels and setups**: a released film with a sequel setup or an open arc offers a "develop the
  sequel" commission, with the cast and characters carried over.
- **Property-backed submissions**: rights holders occasionally pitch you their own properties
  (a publisher shopping a comic around), weighted by your relationship with them.
- **Continuity (version 2)**: the universe's phase plan can request scripts for its planned slots
  (a team-up film, a solo origin) as commissions with the slot's constraints pre-filled.

A modder's superhero universe would then run on themed submissions plus property commissions, with
nothing unrelated arriving.

## 4. A setting to turn random submissions off

In New Game (and Options for the current game): **Script submissions: On / Focus only / Off.**

- **On**: today's behaviour plus the focus above.
- **Focus only**: a hard focus on your studio's focus.
- **Off**: no unsolicited scripts. You commission everything (and, from version 1.1, develop your
  properties). The desk memo is replaced by a "writers' room" memo when commissions are delivered.

A pack can set the default for its studios (`"submissions": "off"` in `pack.json` or on a studio),
so a universe mod can start players in the right mode.

## What it touches

- **Engine**: `offerPitches` picks genre and theme from the focus; `generatePitch` takes a theme;
  a commission is a development item with a delivery week. No change to `qualityMean`, `qualitySd`,
  the prestige shift or the decent-desk rule.
- **Data**: `scriptFocus` on studios, `themes.json` (optional) with theme title and logline lists,
  `submissions` setting. All optional, so existing packs and saves keep working.
- **Balance**: focus doesn't change money directly, but a studio that only sees its best genres may
  do better. I'd measure with 300+ paired games (focus on vs off) before switching it on.

## Questions for the owner

1. **Soft focus share**: 70% focus / 30% anywhere as the default, or another split?
2. **Writers**: there are no writers in the data today. Options:
   - **a.** Commission by genre and director only in version one; writers come with talent scouting
     (version 3).
   - **b.** Add a light writer record now (name, genres, fee, a hidden *reliability* that narrows or
     widens how far quality strays from the average, with the average itself unchanged). That keeps
     the overall distribution the same but means some writers are safer bets. It's a formula
     change, so it needs your OK.
