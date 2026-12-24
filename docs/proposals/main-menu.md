# Proposal: main menu, saves and the database editor

> **Status: proposal, not approved.** Nothing here is built. No economy or formula changes.

Today the game opens straight onto tabs (Studio, Film desk (old), Database, Mods) with one save slot.
TEW opens on a menu where you choose a save, edit the database or manage mods before anything runs.
This proposal adds that layer.

## 1. The main menu

The first screen. A column of big buttons on the left; on the right, a card for the most recent save
and a one-line mods status. It uses the 1985 skin's type and paper, like the hub, until a designer
takes over.

| Button | What it does |
|---|---|
| **Continue** | Loads the most recent save (by time saved). Greyed out when there are no saves. The card on the right shows what it will load: studio, date, cash and that save's last headline. |
| **New Game** | Start year, then studio, then difficulty (a fixed "Normal" until step 8), then a check of which mods are on, then the world build with its progress bar, then the hub. The same flow as today's start screen, in its own screen. |
| **Load Game** | The save list (section 2). |
| **Database editor** | Browse and edit actors, directors, studios and properties without starting a game (section 3). |
| **Mods** | Today's mod list: what's loaded, in what order, conflicts and broken mods. On desktop: open the mods folder, reload mods. |
| **Options** | Section 4. |
| **Credits** | The game's credits, then the author and version of every loaded mod (from each `pack.json`). |
| **Quit** | Desktop only: closes the app. There's nothing to lose, because the game autosaves; a game is never unsaved for more than a week of play. The browser build hides it. |

If a mod is broken, the menu shows a red line under the buttons with a link to Mods, as the hub does
today.

### In a game

A **Menu** button in the studio bar (and the Esc key) opens a small overlay: **Save**, **Save as…**,
**Load Game**, **Options**, **Main menu**, **Quit**. The in-game Database tab stays browse-only:
editing content while a game runs would change the game under the player. Editing happens from the
main menu, before a game starts.

The **Film desk (old)** tab is removed from the game's tabs: the hub now does everything it did. The
code stays in the repo until the live production steps replace the greenlight screens.

## 2. Saves and the Load screen

Multiple save slots move up from step 8, since a Load screen needs them.

- **One autosave per game,** updated as today (when a studio starts, when a film opens, and every few
  weeks of play), plus **named saves** from Save as….
- **The Load screen** lists every save, newest first, with **studio name, year, week and cash**, plus
  the save's name, when it was saved and how many films the studio has released. Choosing a row shows
  the full card (the last headline, the mods it was made with, and a warning if those mods have
  changed since).
- Each row has **Load**, **Export** (download as a file) and **Delete** (with a confirm). **Load a
  save file…** at the bottom brings an exported file back, as now.
- **Fast listing:** each save gets a small summary block (studio, date, cash, films, last headline)
  written beside the label, so the list reads only those few fields instead of opening every save.
  Saves from the current version have no summary yet; they're read once in full and get one the next
  time they're saved.
- Storage doesn't change: files in `Documents/Studio Head/Saves` on desktop, IndexedDB in the browser.

## 3. The database editor

A full-screen editor, opened from the main menu. No game is running.

**Layout:** a list on the left (searchable, sortable by name, age, draw, studio size and so on) with
tabs for **Actors, Directors, Studios, Properties**; the selected record's form on the right, laid out
like its profile page. Buttons: **New**, **Duplicate**, **Revert this record**, **Save mod**.

**The base pack is never touched.** Edits go into a mod of your own:

- When you first save, the editor asks for a mod name (default "My edits") and creates
  `Documents/Studio Head/Mods/my-edits/` with a `pack.json`.
- **Changing an existing record** (from the base pack or any other mod) writes only the fields you
  changed to that mod's `patches.json`, the patch format packs already use. So a later update to the
  base pack still reaches every field you didn't touch.
- **New records** (a new actor, a duplicated studio) go into the mod's own data files with ids in the
  mod's namespace.
- **Deleting** a base record isn't offered; you can retire an actor instead (`career.retireAge`). That
  keeps saves and film histories that refer to them valid.
- Your mod loads after the base pack, so its changes win, and the Mods screen lists each one as a
  change, the way it shows conflicts today.
- You can keep several edit mods and pick which one the editor writes to.

**Validation:** every form uses the same rules as the pack checker. Errors show beside the field (an
age out of range, a stat over 100, a studio with no genre specialties), and a record with errors
can't be saved.

**Hidden stats are shown** in the editor, since it's an editor. A notice at the top says so, for
players who'd rather not know.

**Portraits:** an actor or director can be given an image file; it's copied into the mod's `images`
folder. Without one, the layered placeholder portrait shows, as now.

**Browser build:** a browser can't write to a folder, so the edit mod is kept in the browser's
storage, loads like any other mod, and can be **downloaded as a mod folder (zip)** to share or move to
the desktop version. This is the same split as saves.

**Games already in progress:** a save remembers the mods it was made with. Loading it after editing
shows the existing "mods have changed" warning, and the game uses the edited data from then on.

This editor is also most of step 9's creation tools (create an actor, director, studio). Franchises,
characters, rights holders and arcs can join the same editor later, with the version 1.1 universe
work.

## 4. Options

Kept short for version one:

- **Sim until:** which events stop "sim until something needs me" (offers, problems on set, openings,
  results, money warnings).
- **Autosave:** every 4 weeks (default), every week, or only at key moments.
- **Interface:** text size (three steps), confirm before overwriting saves (on).
- **Folders** (desktop): show the saves and mods folders, with buttons to open them.
- **Tutorial:** "Talk me through my first film", also a tick on New Game (**built**, step 9).

Settings are stored outside saves, per computer. Game rules (difficulty, hidden stat visibility,
board patience) belong to each game and are set in New Game when step 8 adds difficulty.

## 5. Building it

1. Main menu, Options, Credits and the in-game menu; New Game moved to its own screen.
2. Multiple save slots, save summaries, the Load screen; Continue picks the newest.
3. The database editor (actors and directors first, then studios and properties), writing to a mod
   folder on desktop and browser storage plus zip download in the browser, with a test that edits a
   base actor, writes the mod to a real folder, reloads, and finds the change with the base pack
   untouched.

Then live production, in its three steps.

## Questions for the owner

1. **Autosave:** one rolling autosave per game, or keep the last three autosaves so a bad week can be
   undone? I recommend the last three: saves are small (a 40-year save is 0.4 MB).
2. **Retiring the old film desk:** may I remove the **Film desk (old)** tab now that the hub covers
   it?
