# Proposal: character rights and the public domain

> Status: **approved in these stages.** **R3, buying, is on in the base game** (`rights.deals.enabled`, owner). **R6 is built and off** (curiosity, tone, comparison, the official one, rivals' free versions; `rights.versions.enabled`). Trademark letters aren't built. **R5 is built and off** (loans, shared deals and release-only rights; `rights.sharing.enabled`). Options and creative approval are still to come. **R4 is built and off** (rivals license, bid, rush a film out, ask for ours and lend their own; `rights.rivals.enabled`). Selling a whole work of ours waits for What If W8. **R3 is built and off** (licenses, purchases, holders' views; `rights.deals.enabled`), and is measured together with what a known character sells (`characters.pull.enabled`). Options, a share of the gross and creative approval wait for R5. **R1 and R2 are built:** the rights map, the lock, both New Game options, deadlines, warnings, reversion and the public domain with its two lists. No money changes hands yet. A greenlit film that isn't shooting when rights lapse goes ahead with the script's own character instead of stopping. It replaces section 4 of [character-pool.md](character-pool.md) and extends the rights part of
> [universes.md](universes.md). Every number is a starting guess. Nothing that touches money is switched on without the owner's approval.
> Examples are invented. Real rights and dates belong in private mods only.

# Part one: rights

## 1. What can be owned

A **property** is a comic, novel, game, play, film, show or true story. Rights cover one of these:

| Scope | Example |
|---|---|
| Whole property | Everything in *Third Rail* |
| Character family | Third Rail, his villains and his supporting cast |
| One character | Old Cass alone |
| One work | A single novel or story arc |
| Life rights | A real person's own story, in their telling |

- **A character belongs to one family.** Someone shared by two families is listed under both, and either holder may use them.
- **Each medium is separate:** film, television, animation, games and merchandise can sit with different holders.
- **Three jobs are separate too:** who may *make* it, who *releases* it, and who *sells the merchandise*.
- The screen shows exactly which characters a deal includes and leaves out. Nothing is left to small print.

## 2. Ways to hold rights

| Kind | What you get | How it ends |
|---|---|---|
| **Owned** | Everything, for good | Sold, or it becomes public domain |
| **License** | A number of films or years, one or more media | Used up, expired or reverted |
| **Option** | Nobody else can take it while you develop | Used, extended once, or lapses |
| **Shared deal** | Two studios use the character under agreed terms: who makes it, who pays, who keeps what | Agreed film count, or either side walks away at a break point |
| **One-off loan** | One character, one film, one size of part | That film opens |
| **Co-production** | Two studios make one film and split cost and income | That film closes. Needs real co-financing |
| **Distribution only** | You release and take a cut, but can't make it alone | Its own term. The maker must offer you each solo film first |

Distribution rights matter in ensemble films: a character whose solo films another studio releases can still join a team film.

## 3. Reversion

- A license can carry **use it or lose it**: start shooting by a date, or the rights go back. Starting the shoot is what saves
  them, unless a pack sets release as the test.
- **Warnings** arrive 24, 12, 6 and 3 months ahead, then weekly in the last month. Each says what would save the rights and whether
  there's still time to do it.
- **Rush a film to keep them:** a small, quick film is allowed. It counts for the deadline, but quality suffers under today's rules for
  thin budgets and rushed work. The holder and the fans remember a rights-keeper.
- **Or pay for more time,** if the holder is willing. A film already shooting is always safe.
- When rights revert, planned films stop. **A film already shooting can always be finished and released.**
- Creators' heirs reclaiming rights early is left to What If scenarios.

## 4. Deals

You can **buy, sell, trade, lend, renew, bid or refuse.** One offer screen handles all of them.

| Term | Notes |
|---|---|
| Up-front fee | Paid on signing |
| Share of gross | Paid as money comes in |
| Term | Films, years, or both |
| Deadline | Longer costs more |
| Creative approval | None, consult, or the holder must approve script and lead. Approval lowers the price and can block changes |
| Merchandise split | Recorded now, worth money when merchandise exists |
| Characters | Included, excluded, or "supporting parts only" |
| First refusal | Who must be asked first at renewal or for a sequel |

- An offer gets **yes, no or a counter** within one to three weeks, with the reason in plain words. At most three rounds.
- **Auctions:** a wanted property goes to sealed bids over a few weeks. You see who is interested, not their number.
- **Refusing is safe.** Saying no to a rival costs nothing unless you promised otherwise.

## 5. Rivals

Rivals use the same deals and pay the same prices.

- **They buy** what fits their genres, size and gaps in their calendar, and never beyond what they can afford.
- **They keep hits.** The asking price rises with the last film's profit and with films in progress. A property with a hit in the last
  five years isn't for sale outright; a loan or a shared deal may be.
- **Flops loosen them.** After a flop, or two idle years, the price falls and shared deals become welcome.
- **Deadlines push them** to rush a film, pay for time or sell while there's something left to sell.
- **They come to you** to borrow a character, propose a shared deal or bid for what you hold.
- Each decision keeps its reason, so gossip and the rights map can explain it.

## 6. How holders feel about you

A 0 to 100 attitude per holder and studio, starting at 50 unless pack data says otherwise.

| Raises it | Lowers it |
|---|---|
| Films that pleased the fans | Changing what fans hold sacred |
| Hits, and paying on time | Rights-keepers, or sitting on the rights |
| Keeping promises on approval | Overruling them, or letting an option lapse twice |

- **Temperament decides what counts.** A protective estate weighs faithfulness; a mercenary one weighs money.
- Attitude moves the price about 25% either way, and a very low one means no deal at any price.
- It drifts slowly back toward 50. The holder's page lists what moved it.

## 7. Screens

- **Rights map** (new tab on Industry): properties by holder, medium and studio, with end dates, colour for "ends within two years",
  and filters for mine, rivals', available, expiring and going public.
- **Offer screen:** terms on the left; on the right their attitude, their reasons, the last films made and what you'd gain.
- **On casting:** a locked character says who holds them and offers **Ask for a loan**.
- **Alerts** go to the in-tray, with dates on the Calendar. **Gossip** covers talks, lapses, bidding and rushed films, with the usual
  right-or-wrong record. In a mod with real people it sticks to business.

## 8. New Game: Character rights on or off

- **On:** everything here. **Off:** any studio uses any character free; no fees, deadlines, deals or map. The save remembers it.
- Off makes the game easier, and New Game says so.

## 9. Private mods

- A new file, `rights.json`, lists grants: what, who, medium, job, kind, dates, deadline, **source** and **confidence** (`sourced`,
  `unclear`). Unclear entries show a "?" on the map.
- Rights aren't in open databases in a usable form, so each real entry is hand-checked against an article and never filled in from
  memory. Anything without a source is left out, and the property's owner is treated as holding it.
- The importer copies a private list from the Importer folder. The public repo's tests refuse real entries.

## 10. Connections

- **Crossovers** need permission for every borrowed character. Loans and shared deals are how you get it.
- **Television** needs the television right. A film-only license can't make a show, so a show and a film can legally clash.
- **Contracts:** an actor's "three films as this character" needs an answer when the rights go. Default: the option lapses, unpaid.
- **What If:** scenarios can move rights, change a deadline or cancel a deal. The timeline lists each change of hands.
- **Character pool:** a character you create is owned by your studio and can be licensed out.

# Part two: the public domain

## 11. When things become free

- **Rule for pre-1978 works in the US:** protected for 95 years from publication, free on 1 January of the next year. Published 1930,
  free on 1 January 2026.
- **The law changed.** Before the 1998 extension the term was 75 years, so in 1985 a 1909 work was already free. The extension then
  stopped new arrivals from 1999 to 2018. The rule is therefore a small table by year in pack data.
- **Exceptions are common:** missed renewals, court rulings, first publication abroad. A pack can set an exact date, and that wins.
- Works from 1978 on last longer by other rules and won't expire inside a normal game.

## 12. Only the original version is free

Each character lists **traits with the year each first appeared**: name, look, powers, companions, catchphrases, setting. Every trait
gets its own free date.

Invented example, **the Lamplighter** (first published 1931, free in 2027):

| Trait | First seen | Free from |
|---|---|---|
| Name, lantern, night watchman | 1931 | 2027 |
| Silver mask | 1938 | 2034 |
| Partner Wick | 1944 | 2040 |
| Flight | 1961 | 2057 |

- The greenlight sheet shows two lists: **You can use** and **Still owned**. Owned traits can't be ticked.
- **Trademarks don't expire** while they're used. A free character can be in the story, but the owner's logo, title style and
  merchandise stay off limits, and marketing can't look official. A title with a marked name needs a clear "not from the owner" line or
  a different title. Ignoring that risks a legal letter: change it, or pay.
- This is a game rule based on published summaries, not legal advice.

## 13. Anyone can use them

- From that January every studio may use the free version in any genre, without asking. No fee.
- **Offers follow:** cheap horror first, then straight adaptations. Both can land on your desk.
- Several versions can be in production at once. The rights map lists them all with dates.

## 14. How audiences react

- **Curiosity:** the first version gets attention, more so if the genre is a shock.
- **Quality decides the rest.** A bad shock version opens and collapses. A good one can start its own series.
- **Too many:** each further version within two years gets less curiosity, and weak ones tire people of the character.
- **The owner's version** sets expectations. Being compared with a beloved recent film hurts; following a stale one helps.
- **Tone:** turning a children's character into horror angers its fans and thrills horror fans. Headlines and gossip cover both.
- The character's popularity moves for everyone, so your cheap version can hurt or help the owner.

## 15. What the owner can do

- Release a film of their own first, in the last protected years or against yours.
- Lean on **traits still protected**, which free versions can't use.
- Market theirs as **the official one**. It costs money and works better the more people like their recent films.
- License newer traits to someone else, or sell early while the property still has a price.
- If you own it, you get the same choices in a memo.

## 16. Warnings and the upcoming list

- For anything you own or license: memos **five, three and one years** ahead, with those choices.
- **Going public** is a list on the rights map: date, character, what becomes free, what doesn't, today's owner. Rivals' too.
- A license price falls as the date nears, and no deal is offered beyond it without saying so.

## 17. Rivals plan around it

- Owners time a big film for the last protected years, or sell. Small studios prepare cheap versions for that January.
- Not everyone jumps: genre, size and how crowded it looks all count, so some characters are ignored.

## 18. Data and the New Game option

- **Base game:** about a dozen invented characters first published between 1909 and 1945, with traits and dates, so there are arrivals
  in the 1980s and 1990s and again from 2019.
- **Real ones** only in private mods. Mods set dates, traits and the rule itself.
- **Public domain: follow or freeze.** Freeze means nothing new becomes free after your start date; what was already free stays free.
- With Character rights off this makes no difference, so the option is greyed out.
- **What If:** "the 1998 extension never passed" becomes a simple scenario.

# Money (needs approval)

| Piece | Starting guess |
|---|---|
| License for one film | 3 to 10% of a normal budget for that genre, by popularity |
| Option | 10% of that a year |
| Share of gross | 0 to 5%, traded against the fee |
| Loan | A third of a license |
| Public domain | No fee. Curiosity +15% on the first version's opening, halved for each one after within two years |
| Fan anger at a clashing tone | Up to −8 audience points, and +4 with the new genre's fans |
| "Official" campaign | 10% more marketing cost, for up to +8% on the opening |

The aim is that **fees cost about what the name earns**, so rights pay off through good films.

**Measuring, 300 or more paired games each, base game from 1985 and 2005, then the 2008 mod:**
1. Everything present but unused: must match today exactly.
2. Licenses at low, middle and high prices: margin, profitable years, share of licensed films that make money.
3. Rivals dealing: how often hits change hands (target: almost never within five years), and how many rights lapse.
4. Rights off against on: how much easier it is.
5. Rights-keepers: rushing must not beat paying for time on average.
6. Public domain on against frozen: margin within the noise, a cheap version profitable about as often as other cheap films, and no
   January flood (target: at most four versions of one character in two years).
7. Beginner bots, so deadlines don't ruin a new player.

# Build stages

| Stage | What | Needs first | Money? |
|---|---|---|---|
| **R1** | `rights.json`, families, media, traits and dates; the rights map; the lock; both New Game options | Character pool, first half | No |
| **R2** | Deadlines on starting rights, warnings, reversion; characters becoming free, with the two lists | R1 | No new formula |
| **R3** | Buying: license, option, purchase, renewal; holder attitude | Contracts (shared offer screen) | **Yes** |
| **R4** | Rivals buying, selling, bidding, rushing | R3 | **Yes** |
| **R5** | Loans, shared deals, distribution only | R4, crossovers | **Yes** |
| **R6** | Public domain audience effects, owner responses, rival plans | R4 | **Yes** |
| **R7** | Television rights in deals; co-production (**built, off**; section 11) | TV shows; real co-financing | **Yes** |
| **R8** | Real rights and dates in the private mod | R1; can grow at any time | No |

R1 and R2 ride with the character pool's first half. R3 to R6 are the "buying rights" step after television and crossovers, so the
approved order doesn't change.

## 11. R7 as built (off)

- **Television rights** (`rights.television`). Switched on, film rights no longer cover shows. A deal covers one show from the
  work, for as long as it runs, for half of a one-film license; the years are for getting the pilot shot. Whoever owns the work
  has them already. Making a pilot with one of its characters uses the deal up, and guests from the work need it too. Nobody
  bids against us for them yet, and rivals' shows don't use real works.
- **Co-production** (`rights.coproduction`, needs co-financing). The studio that holds a work makes one film of it with us: a
  small fee (a tenth of a license), then it pays half of everything planned and takes half of the income. Overruns and later
  spending are ours. It takes the place of any other partner on that film. Holders that aren't studios don't make films.
- **Prices are first guesses.** Co-production is measured once question 9 in `docs/questions.md` settles what rights cost, with R4 to R6.
