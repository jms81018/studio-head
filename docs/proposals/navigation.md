# Proposal: a TEW-style sidebar

> **Status: approved.** Calendar stays separate; Awards becomes an eleventh page with step 9; Projects and
> Talent come first. Layout and content only; it uses the current 1985 look and adds no
> rules. The hub stays as the landing page.

## The frame

- **Left sidebar, always there in game.** Ten pages, each with a live count or flag (Projects 3/6,
  Board "thin ice", News 4 new). Number keys 1–0 jump to a page.
- **Top strip, always there:** studio, date, cash, board mood, Next week, Sim until.
- **Everything is a link.** Any name, film or studio opens its profile, with Back and Forward. This does
  more for the TEW feel than any single page.
- **Every table** sorts on any column, filters, and keeps its settings.
- **Mods and Options** move into the Menu, so the sidebar holds only the game.

## The pages

| Page | What it shows | Data today |
|---|---|---|
| **Studio** | The current hub: front page, in-tray, opening soon, plus a slim slate strip | Ready |
| **Talent** | Every working actor and director: age, all nine genre skills, draw and trend, fee, what you know of hidden stats, free or booked until when, films made with you. Shortlist. Profile page with filmography and draw history | Ready, except the shortlist and draw history chart |
| **Projects** | Development, scripts, commissions, films in production, campaigns and hype, decisions waiting, released films. One row per film with its schedule, cost to date, tracking | Ready |
| **Industry** | The 12 studios: prestige, specialties, this year's releases and grosses, market share, biggest hit, who they've booked. Release calendar by studio. Head-to-head record against you | Ready. Rival cash and strategy wait for version 2 |
| **Finances** | Weekly and yearly books by line, cash chart, committed spending, money owed to you by film and week, credit line and interest, profit by genre and by star | Mostly ready; the weekly cash history is new in the save (small) |
| **Board** | Confidence over time, this year's goals with progress, past verdicts, what thin ice means at your difficulty | Ready |
| **Calendar** | Year grid: your shoots, trailers, tours and openings against rival releases, seasons and crowding | Ready |
| **News and gossip** | Full trade paper archive, The Whisper with source records, filters by studio, film and person | Ready for the last year; older news is kept as yearly summaries |
| **History** | Records and their lineage, all films ever made with search, year-by-year top tens, your filmography, later awards | Ready |
| **Database** | Read-only browse of every record. Editing stays in the main menu so a running game can't be changed by accident | Ready |

## What moves

The hub is trying to be five pages at once today. The full slate goes to Projects, Hottest names to
Talent, source cards to News and gossip, Records to History. The hub keeps a short version of each.

## Build order

1. Sidebar, routing, links and Back/Forward, with today's screens moved to their pages.
2. Projects, Talent and its profile pages (where you spend most of your time).
3. Calendar, Finances, Board.
4. Industry, News and gossip, History.

## Questions for the owner

1. Are these ten pages right, or should any two merge (Board into Studio, for example)?
2. At 1280 pixels wide, should the sidebar shrink to icons or stay in full?
