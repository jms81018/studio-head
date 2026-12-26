# Design: release patterns, festivals and international timing

> **Status: F2, festivals, on in the base game (owner). F1 and F3 built, switched off** (`patterns.enabled`, `run.enabled`). Each is measured over 300 or more paired games, and switched on only when the owner
> approves. A standard wide release, opening everywhere at once, must give exactly today's numbers.

**Why:** today every film lives or dies on one weekend. Small, good films need another way to win.

## 1. How a film opens

You choose on the campaign screen, and can change it until the campaign starts, four weeks before release. A platform release starts three weeks before the booked date.

| Pattern | What happens | Good for | Risk |
|---|---|---|---|
| **Wide** | Today's release | Stars, spectacle, known names | One weekend decides it |
| **Platform** | A few cities first. After three weeks you decide: go wide, grow slowly, or stop | Films critics and audiences will love | Weak reviews end it before most people could see it |
| **Limited** | A small release that stays small | Films you already doubt | Small whatever happens |

**In plain English:**

- A film's drawing power is worked out as today, with the same luck. The pattern then decides how much of it turns into tickets.
- **Platform** plays a few cities for three weeks before the booked date. The reviews come out then. The whole campaign is set aside; about
  two thirds of it comes back if you don't expand. The money from those first cities is small and counted with the rest of the run.
- **If you say nothing,** the distribution desk decides on the booked date: wide from 66, small from 56, otherwise stop. The memo says which.
- **Expanding** depends on reviews and word of mouth instead of stars. Average reviews earn **less** than opening wide would have; very good
  ones earn more. The break-even is about 72 from critics and audiences together, so it rewards knowing what you have.
- **Stopping** keeps the unspent campaign money. That is the real safety: a flop costs less.
- **Growing slowly** opens at about a tenth of a wide opening and ends at about 40% of its run, more with great reviews.
- **Limited** sells about 15% of a wide run for a quarter of the campaign.
- Spectacle loses most from a platform release, because its audience comes on the first weekend.

## 2. Festivals

Four fictional festivals in pack data (`festivals.json`), so mods can bring their own.

| Festival | When | Taste |
|---|---|---|
| A winter festival | January | First films, small dramas and horror |
| A spring festival on the coast | May | Prestige drama, big premieres |
| An early autumn festival | September | Films hoping for a long run |
| A genre convention | July | Horror, sci-fi, fantasy, action |

- **Entering** needs a finished film and a small fee. A festival picks a few; its taste, your prestige and what early viewers thought decide.
- **The premiere** publishes the reviews early. Good ones add hype and help a platform release; bad ones cost hype, and everyone has read them.
- **A prize** adds three legacy points, a little extra hype and a line on the film's results. No money. (A studio's prestige never changes during a game, so it can't add that yet.)
- **How much:** a premiere moves hype by up to 7 points either way, about 7% on the opening at most.
- **What you learn:** the real critics' score, weeks before you must commit the campaign.
- Rivals enter too: news and prizes only.

## 3. Overseas

| Choice | What happens |
|---|---|
| **Same day** (today) | Today's numbers |
| **Later** | Six weeks after. Overseas moves with how the film did at home (the opening against tracking, and the audience score): a hit gains up to 10%, a flop loses up to 15%. The overseas money comes six weeks later too |

## 4. Holding screens

From week three a tick box on the Projects page keeps a film in theaters, for 8% of the week's gross. It shows what next week would cost and bring in.
It pays only while audiences love the film (about 80 and up), and each week held helps less than the last.

## 5. What must stay true

- Off, or on with every film wide and same day: identical to today, to the dollar. A test holds this.
- **Choosing well should help small, good films, not everyone.** Target for a bot that chooses sensibly: no more than about 3 points of margin
  for a major, more for an indie, and no pattern that is always best.
- A bot that opens everything on a platform must do worse than one that opens everything wide.

## 6. Stages

| Stage | What |
|---|---|
| **F1** | Wide, platform and limited; the week-three decision; results that explain it; bots; measurement |
| **F2** | Festivals in pack data, with news and prizes |
| **F3** | Overseas timing and holding screens |

Later: a second test screening with an audience you choose, and rivals' small films opening on platforms.
