# People's records: career totals before the book begins

People's records are built (`people_records.json`, `engine/world/peopleRecords.ts`). One question is open.

**The problem.** Career totals add up the films in the history book. A replacement universe whose book starts in 1998 misses
everything its older stars made before that, so its career record would go to the wrong person. For now every career list says
which year it counts from.

**Proposal.** An optional block on a person: `"careerBefore": { "until": 1997, "films": 24, "worldwide": 1900000000, "estimated": true }`.
- The ledger starts that person's career total there. Nothing else reads it.
- The importer fills it by adding up the grosses of that person's earlier films from the sources it already uses. Films with no
  listed gross are counted but not guessed at, and the total is flagged `estimated` when any are missing.
- Studios get the same block. Weekends, years and runs of hits are not back-filled: sources rarely have them.
- Cost: one longer importer run, because older films need looking up once. Results are cached.
