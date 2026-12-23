/**
 * Later start years: the world quietly plays itself from the universe's first year (1985 in the base pack) up to the year before the chosen
 * start, with the same weekly game the player uses. Rival releases, rival casting, newcomers and
 * the history book all come from the real simulation, so every start year has a believable past.
 *
 * The build runs the weekly game for an observer: a stand-in studio that makes no films, so all
 * twelve real studios release films (the player's own studio included) and fill the history book.
 * Only the world survives the build; the observer's play state is thrown away.
 *
 * Pure and deterministic for (pack content, target year, seed). The UI runs it in slices so it can
 * show progress.
 */
import type { Studio } from '../model/entities';
import { absWeek } from '../ai/bots';
import type { SimContext } from '../sim/quality';
import type { StatChange } from '../model/world';
import type { SaveWorld } from '../save/save';
import { firstStartYear, lastStartYear } from '../world/universe';
import { newPlaySave } from './desk';
import { advanceWeek, emptyGameWorld, gameContext, type Game } from './week';


const OBSERVER_ID = 'world:studio.observer';

/** The pack content plus the stand-in studio. Cached so rival slates stay cached across weeks. */
const observerDbs = new WeakMap<SimContext, SimContext>();
function observerBase(packBase: SimContext): SimContext {
  let ctx = observerDbs.get(packBase);
  if (!ctx) {
    const any = Object.values(packBase.db.studios)[0];
    if (!any) throw new Error('no studios to build a world with');
    const observer: Studio = { ...any, id: OBSERVER_ID, name: 'The trade press', cash: 0 };
    // The observer reads no gossip and answers to no board: both are information only, so the past is
    // the same with them off, and building it is faster.
    const cfg = { ...packBase.cfg, gossip: { ...packBase.cfg.gossip, enabled: false }, agents: { ...packBase.cfg.agents, enabled: false }, board: { ...packBase.cfg.board, enabled: false }, pipeline: { ...packBase.cfg.pipeline, peopleRecords: false } };
    ctx = { ...packBase, cfg, db: { ...packBase.db, studios: { ...packBase.db.studios, [OBSERVER_ID]: observer } } };
    observerDbs.set(packBase, ctx);
  }
  return ctx;
}

/** What a built past hands to the new game: the world, and every permanent stat change made in it. */
export interface BuiltWorld {
  world: SaveWorld;
  statChanges: StatChange[];
}

export interface WorldBuilder {
  /** Plays up to `weeks` more weeks. Returns true once the world is ready. */
  step(weeks: number): boolean;
  /** 0 to 1. */
  progress(): number;
  /** The year being played. */
  year(): number;
  /** The finished world (only once step has returned true). */
  result(): BuiltWorld;
}

/**
 * A builder for the world as it stands at the start of `startYear`. For the first year there is nothing to
 * build. `seed` should be the new save's seed, so the same seed gives the same past.
 */
export function createWorldBuilder(packBase: SimContext, startYear: number, seed: string): WorldBuilder {
  const FIRST = firstStartYear(packBase);
  if (startYear < FIRST || startYear > lastStartYear(packBase)) throw new Error(`start year must be ${FIRST} to ${lastStartYear(packBase)}`);
  const base = observerBase(packBase);
  const play = newPlaySave(base, OBSERVER_ID, FIRST, `${seed}:world`);
  let game: Game = { play: { ...play, cash: 0 }, world: emptyGameWorld() };
  const first = absWeek(play.date);
  // Stop at the last week of the year before the start; the player's game opens a few weeks later (startWeek).
  const end = absWeek({ year: startYear - 1, week: 52 });
  const total = Math.max(1, end - first);
  const done = () => startYear === FIRST || absWeek(game.play.date) >= end;
  return {
    step(weeks) {
      for (let i = 0; i < weeks && !done(); i++) {
        const g = advanceWeek(gameContext(base, game.world), game).game;
        // The observer keeps no in-tray or money: only the world matters.
        game = { play: { ...g.play, inbox: [], flows: [], ledger: [], cash: 0, finance: undefined, cashLog: undefined }, world: g.world };
      }
      return done();
    },
    progress: () => (startYear === FIRST ? 1 : Math.min(1, (absWeek(game.play.date) - first) / total)),
    year: () => game.play.date.year,
    result() {
      if (!done()) throw new Error('the world is not built yet');
      return { world: game.world, statChanges: game.play.statChanges };
    },
  };
}

/** Builds the whole world in one go (tools, tests and the headless sim). */
export function buildWorld(packBase: SimContext, startYear: number, seed: string): BuiltWorld {
  const b = createWorldBuilder(packBase, startYear, seed);
  while (!b.step(520));
  return b.result();
}
