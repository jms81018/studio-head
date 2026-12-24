import { describe, expect, it } from 'vitest';
import {
  applyScenarios, characterLock, contextFor, decisionLine, defaultBalance, filmGrants, gameContext, playContext, readSaveFile, scenarioIssues, startGame, toSaveFile, withOwners,
} from '../engine';
import { scenarioProblems } from '../engine/content/scenarios';
import { loadBase } from './helpers';

const res = await loadBase();
const ME = 'base:studio.ninth_circle', RAIL = 'base:property.third_rail', BEAN = 'base:property.humphrey_bean';
const holder = res.db.properties[RAIL]!.holderId, was = res.db.properties[BEAN]!.holderId;
const scenario = (n: string, to: string, property = BEAN) => ({ id: `t:scenario.${n}`, name: n, about: '', changes: [{ do: 'owner' as const, property, to }] });
const db = { ...res.db, scenarios: { ...res.db.scenarios, ...Object.fromEntries([scenario('mine', ME), scenario('theirs', 'base:studio.gilded_mile'), scenario('rail', ME, RAIL)].map((s) => [s.id, s])) } } as typeof res.db;
const ctx = contextFor({ ...res, db }, defaultBalance);
const start = (...scenarios: string[]) => { const g = startGame(ctx, ME, 1985, 'own', undefined, { scenarios }); return { g, c: playContext(gameContext(ctx, g.world), g.play) }; };

describe('what if someone else owned it', () => {
  it('a scenario gives a work to us, and its characters with it', () => {
    const none = start(), { g, c } = start('t:scenario.mine');
    expect(characterLock(none.c, none.g.play, 'base:character.humphrey_bean')).toBeDefined();
    expect(characterLock(c, g.play, 'base:character.humphrey_bean')).toBeUndefined();
    expect(c.db.properties[BEAN]!.holderId).toBe(ME);
    expect(decisionLine(g.play.decisions![0]!)).toMatch(/belongs to Ninth Circle/);
    expect(g.play.cash).toBe(none.g.play.cash);
    const back = readSaveFile(JSON.parse(JSON.stringify(toSaveFile(g.play, res.packs, 't', 'l', g.world))), res.packs).save.play;
    expect(back.owners).toEqual({ [BEAN]: ME });
  });
  it('others’ licenses run on', () => {
    const { g, c } = start('t:scenario.rail');
    const before = filmGrants(ctx, start().g.play, RAIL).map((x) => x.studioId);
    expect(before.length).toBeGreaterThan(0);
    expect(filmGrants(c, g.play, RAIL).map((x) => x.studioId)).toEqual(before);
    expect(holder).not.toBe(ME);
  });
  it('two scenarios can’t give it to different owners, and mistakes are named', () => {
    expect(scenarioIssues(ctx, ['t:scenario.mine', 't:scenario.theirs']).join()).toMatch(/to someone else/);
    expect(scenarioIssues(ctx, ['t:scenario.mine', 't:scenario.rail'])).toEqual([]);
    const say = (to: string, p = BEAN) => scenarioProblems(db, scenario('x', to, p) as never).map((x) => `${x.severity} ${x.message}`).join();
    expect(say('base:studio.nobody')).toMatch(/error.*neither/);
    expect(say(ME, 'base:property.nothing')).toMatch(/unknown property/);
    expect(say(was)).toMatch(/warning.*already own/);
  });
  it('without one, the game is the pack’s own', () => {
    expect(applyScenarios(ctx, [], 1985, 's')).toBeUndefined();
    expect(withOwners(res.db, undefined)).toBe(res.db);
    expect(start().g.play.owners).toBeUndefined();
  });
});
