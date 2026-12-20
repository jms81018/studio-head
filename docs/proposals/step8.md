# Proposal: step 8 — difficulty, the safety net, ratings, marketing and hype

> **Status: approved** with changes (see DECISIONS.md): Easy never fires; Normal fires only after a
> "thin ice" warning year; Hard fires at zero confidence; Free Play never; a separate "job security"
> toggle in New Game. Every part is measured over 300+ paired games before it is switched on.

## The rule that keeps the economy stable

Everything new in step 8 is **neutral at the typical choice**. A genre's usual content, a normal
campaign and the Normal difficulty reproduce today's numbers exactly. Choices away from the typical
trade one thing for another: a softer rating widens the audience but disappoints genre fans, a
bigger campaign buys hype at a price. That's the same rule the contingency followed, and every part
gets a 300-game measurement (default play, on against off) before it's switched on.

## Build order (three parts, each playable)

### 8a. Difficulty, board patience and the safety net (first: it uses what already exists)

- **New Game: Easy / Normal / Hard / Custom, plus Free Play.** Stored in the save, shown in Options
  (read only once the game starts, except hidden-stat visibility).
- **Sliders** (Normal = today):

  | Slider | Range | What it changes |
  |---|---|---|
  | Starting cash | ×0.5 – ×2 | the studio's opening cash |
  | Rival aggression | low / normal / high | how many rival releases there are and how big they are |
  | Random events | ×0.5 – ×1.5 | how often shoot problems and delays happen |
  | Scandals | off / normal / high | walk-outs and on-set clashes (deaths and recasting stay in version 2; the slider is there for them) |
  | Board patience | patient / normal / impatient | how fast confidence falls and when the board acts |
  | Hidden stats | wide / normal / narrow / shown | how wide the first ranges are; "shown" reveals true values |

- **Presets:**
  - **Easy:** cash ×1.5, low rivals, events ×0.75, patient board, narrow ranges, a big safety net.
  - **Normal:** today's numbers, the standard safety net.
  - **Hard:** cash ×0.75, high rivals, events ×1.25, impatient board, wide ranges, no safety net.
- **Free Play:** no goals, no firing, the safety net always on.
- **Board confidence starts to matter.** At the January verdict, confidence below a threshold
  brings a warning memo; at zero the board fires you (game over, with a career summary). Patience
  sets the thresholds. Free Play never fires.
- **The safety net (Easy and Normal):**
  - **A bank credit line:** when cash goes below zero, the studio borrows automatically up to a limit
    by tier, paying interest weekly. Repayments come out of revenue first.
  - **A board bailout,** once the line is used up: fresh capital in exchange for a big confidence
    hit, at most once every few years.
  - **On Hard, and once the net is used up:** eight weeks below zero means bankruptcy, game over.
- **Bot targets to measure:**
  - The beginner bot survives on Easy and makes a modest profit.
  - Competent bots on Normal go broke at most about 5% (counted as needing a bailout).
  - The 2005 broke rate and the indie rerun on the pack's own cast, at 300+ careers per setting.

### 8b. Content and ratings

- **Content levels at greenlight:** violence, language, sex and drugs, each none, mild or strong.
  They start at the genre's usual level, with tags from story beats added on top (beats already
  carry tags in the pack format).
- **Ratings from pack rules** (`rating_rules.json`, a reserved file name already):
  - One strong word keeps a film at PG-13; more makes it R.
  - A sex scene means R; explicit content means NC-17.
  - Rules carry eras, so PG-13 exists only from 1984.
- **Effects, measured against the genre's usual rating:**
  - **Audience reach:** an R film loses its under-17 audience, which costs a family genre far more
    than horror; NC-17 loses most screens.
  - **Genre fans:** a horror film with no violence disappoints them, which lowers its audience score.
  - **Critics:** a small bias per critic (pack data).
  - **Studio brand:** an R film moves a family studio's brand reputation and helps an edgy one.
  - **Merchandise potential:** stored on the result for version 2's merch system.

### 8c. Marketing, hype and press tours

- **A hype meter per film,** 0–100 each week from greenlight to opening, decaying a little every week.
- **What moves it:**
  - **Casting news:** fans react to the lead. Big draw and good fit raise hype; a miscast star brings
    a backlash headline.
  - **The trailer:** you choose early, standard or late. A strong film's trailer lands better.
  - **Press tours:** send leads in the last weeks before release. Charisma adds hype, ego sometimes
    costs it, and a high leak-risk actor may spoil the plot, which can hurt or help.
  - **Gossip leaks** from your sets.
- **Opening weekend** reads the hype at release instead of today's fixed hype from story beats.
  A typical campaign gives today's multiplier.
- **After greenlight,** you can change the campaign spend or move the release date. Marketing already
  spent on the old date is lost, as delays already do.

## Questions for the owner

1. **Neutral at typical:** is the rule above right? It means a genre's usual rating, a normal campaign
   and Normal difficulty reproduce today's numbers, and every new choice is a trade-off rather than
   a free bonus.
2. **The safety net and firing:** I propose an automatic bank credit line with interest on Easy and
   Normal (bigger and cheaper on Easy), then one board bailout that costs heavy confidence, and
   bankruptcy after eight weeks below zero on Hard or once the net is exhausted. Firing happens at the
   January verdict when confidence hits zero, on every difficulty except Free Play. Is that the
   shape you want, or should Normal not fire at all?
