/**
 * Builds a 40-year save from the real simulation, to measure what saves will weigh and how long
 * they take to load. Used by tests/save40.test.ts and by `npx tsx tools/dev/save-size.ts`.
 *
 * Real (from the simulation): a studio run by the competent bot for 40 years with generated
 * talent: its films, every rival release, every person generated, every permanent stat change.
 *
 * Projected (what step 6 adds, until the weekly loop exists): rival films get real casts, so their
 * people's draw rises and falls the way the player's people's does; the player has discovered
 * ranges for everyone they worked with; and a full news chronicle (6 headlines and inbox items a
 * week) compacted every year. These are generous, so the numbers err on the heavy side.
 */
import {
  compactChronicle, createChronicle, defaultBalance, logWeekly, newPlaySave, Rng, runStudio,
  toSaveFile, type LoadResult, type MadeFilm, type PlaySave, type SaveFile, type SaveWorld, type SimContext, type StatChange,
} from '../../engine';

const HIDDEN = ['consistency', 'ego', 'leakRisk', 'professionalism'] as const;

export interface FortyYearSave {
  save: SaveFile;
  /** Counts, for reports. */
  counts: { films: number; playerFilms: number; people: number; statChanges: number; discovered: number; weeklyLog: number };
}

export function buildFortyYearSave(res: LoadResult, years = 40, startYear = 1985): FortyYearSave {
  const base: SimContext = { cfg: defaultBalance, db: res.db, currencyYears: res.currencyYears };
  const studioId = 'base:studio.silver_harbor';
  const run = runStudio(base, new Rng('forty-year-save'), {
    studioId, skill: 'competent', startYear, years, keepWorld: true,
    generatedTalent: { actors: 250, directors: 30, newActorsPerYear: 12, newDirectorsPerYear: 1 },
  });
  const rng = new Rng('forty-year-save:projection');
  const w = run.world!;
  const { actors, directors } = w;
  const playerFilms = w.films.filter((f) => f.source === 'player');
  const statChanges: StatChange[] = [...w.statChanges];

  // Projection 1: rival films get casts, and fame moves for their people as often as for the player's.
  const changesPerFilm = statChanges.length / Math.max(1, playerFilms.length);
  const films = w.films.map((f) => {
    if (f.source !== 'background') return f;
    const alive = actors.filter((a) => a.birthYear + 18 <= f.year && a.birthYear + 75 >= f.year);
    const dirs = directors.filter((d) => d.birthYear + 28 <= f.year);
    const cast = [rng.pick(alive), rng.pick(alive), rng.pick(alive)];
    const credits = [
      { personId: rng.pick(dirs).id, role: 'director' as const },
      { personId: cast[0]!.id, role: 'lead' as const },
      { personId: cast[1]!.id, role: 'supporting' as const },
      { personId: cast[2]!.id, role: 'supporting' as const },
    ];
    const n = Math.floor(changesPerFilm) + (rng.chance(changesPerFilm % 1) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const hit = f.domestic + f.international > f.budget * 2;
      statChanges.push({
        personId: cast[i % 3]!.id, date: { year: f.year, week: f.week }, stat: 'draw', delta: hit ? rng.int(1, 3) : -rng.int(1, 4),
        kind: 'fame', reason: `${f.title} was ${hit ? 'a hit' : 'a flop'}`, sourceId: f.id,
      });
    }
    return { ...f, credits };
  });

  // Projection 2: discovered ranges for everyone the player worked with.
  const discovered: PlaySave['discovered'] = {};
  for (const f of playerFilms) {
    for (const c of f.credits) {
      discovered[c.personId] ??= Object.fromEntries(HIDDEN.map((k) => {
        const lo = rng.int(10, 60);
        return [k, { lo, hi: lo + rng.int(8, 40) }];
      }));
    }
  }

  // Projection 3: the news chronicle, compacted at every year end like the real game.
  const chronicle = createChronicle();
  for (let year = startYear; year < startYear + years; year++) {
    for (let week = 1; week <= 52; week++) {
      for (let k = 0; k < 6; k++) {
        const f = rng.pick(films);
        logWeekly(chronicle, {
          date: { year, week }, kind: k < 3 ? 'headline' : 'inbox',
          text: `${f.title} ${k < 3 ? 'tops the weekend with' : 'agent asks about'} $${Math.round(f.opening / 1e5) / 10}M as rivals regroup`,
          refs: [f.id],
        });
      }
    }
    compactChronicle(defaultBalance, chronicle, year + 1);
  }

  const play: PlaySave = {
    ...newPlaySave(base, studioId, startYear, 'forty-year-save'),
    date: { year: startYear + years, week: 1 },
    cash: run.years.at(-1)?.cash ?? 0,
    statChanges,
    discovered,
    films: playerFilms.map((f, i): MadeFilm => {
      const r = run.films[i]!;
      return {
        title: f.title, genre: f.genre, release: { year: f.year, week: f.week },
        leadIds: f.credits.filter((c) => c.role === 'lead').map((c) => c.personId),
        directorId: f.credits.find((c) => c.role === 'director')!.personId,
        criticScore: f.criticScore, audienceScore: f.audienceScore, openingWeekend: f.opening,
        worldwide: f.domestic + f.international, cost: r.cost, profit: r.profit, roi: r.roi, verdict: r.verdict, legacy: f.legacy,
      };
    }),
    pitchCounter: playerFilms.length * 6,
  };
  const world: SaveWorld = { people: { actors, directors }, films: films as SaveWorld['films'], awards: [], chronicle };
  const save = toSaveFile(play, res.packs, '2026-01-01T00:00:00.000Z', `Silver Harbor, ${startYear + years}`, world);
  return {
    save,
    counts: {
      films: films.length, playerFilms: playerFilms.length, people: actors.length + directors.length,
      statChanges: statChanges.length, discovered: Object.keys(discovered).length,
      weeklyLog: chronicle.weekly.length,
    },
  };
}
