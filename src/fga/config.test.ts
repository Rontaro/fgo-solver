import { describe, expect, it } from 'vitest';
import { castoria, altria, kaleidoscope, member } from '../engine/test-helpers';
import type { Solution } from '../solver/solve';
import { toFgaConfig } from './config';

const sol: Solution = { turns: [[{ kind: 'np', unit: 'a' }], [{ kind: 'np', unit: 'a' }], [{ kind: 'np', unit: 'a' }]], margins: [], actions: 3, usesSwap: false };
const team = [member(altria, 'a'), member(castoria, 's1', { ce: kaleidoscope, ceMlb: true })];

const party = { region: 'NA', mc: { id: 20, name: 'Chaldea Combat Uniform' } };

describe('toFgaConfig', () => {
  it('writes the battle config with JSON types FGA imports', () => {
    const cfg = JSON.parse(toFgaConfig(sol, team, ' Prison Ruins ', { collectionNo: 284, ceCollectionNo: 34, ceMlb: true }));
    expect(cfg).toEqual({
      autoskill_name: '3T Prison Ruins',
      autoskill_cmd: '4,#,4,#,4',
      autoskill_notes: expect.any(String),
      autoskill_party: '-1',
      support_mode: 'Preferred',
      support_pref_servant_list: ['Artoria (Caster)'],
      support_skill_max_1: true, support_skill_max_2: true, support_skill_max_3: true,
      support_pref_ce_list: ['Kaleidoscope.png'],
      support_pref_ce_mlb: true,
    });
    expect(cfg.autoskill_notes).toContain('Altria Caster (Caster) [Kaleidoscope, MLB]');
  });
  it('the notes say who is the support and which Mystic Code', () => {
    const notes: string = JSON.parse(toFgaConfig(sol, team, 'Q', null, undefined, party)).autoskill_notes;
    expect(notes.match(/\[support\]/g)).toHaveLength(1);
    expect(notes).toContain('Mystic Code: Chaldea Combat Uniform');
  });
  it('adds the event drop CEs only when there are some', () => {
    const slots = (drops?: number[]) => JSON.parse(JSON.parse(toFgaConfig(sol, team, 'Q', null, undefined, { ...party, drops })).fgo_solver_team);
    expect(slots([5, 3]).drops).toEqual([5, 3]);
    expect(slots([])).not.toHaveProperty('drops');
  });
  it('carries the team as a string, by number, with the support only as a place', () => {
    const own = [member(altria, 'a', { ce: kaleidoscope, ceMlb: false }), member(castoria, 's1', { ce: kaleidoscope, ceMlb: true })];
    const data: unknown = JSON.parse(toFgaConfig(sol, own, 'Q', null, undefined, party)).fgo_solver_team;
    expect(typeof data).toBe('string');
    expect(JSON.parse(data as string)).toEqual({
      v: 1, region: 'NA', mc: party.mc,
      slots: [
        { pos: 1, no: altria.collectionNo, name: altria.name, cls: altria.className, ce: { no: 34, name: 'Kaleidoscope', mlb: false } },
        { pos: 2, support: true },
      ],
    });
  });
  it('leaves the support out when FGA has no image for it', () => {
    const cfg = JSON.parse(toFgaConfig(sol, team, 'Q', { collectionNo: 2, ceMlb: false }));
    expect(Object.keys(cfg).sort()).toEqual(['autoskill_cmd', 'autoskill_name', 'autoskill_notes', 'autoskill_party']);
  });
  it('a 4-turn solution is named 4T', () => {
    expect(JSON.parse(toFgaConfig({ ...sol, turns: [[], [], [], []] }, team, 'Q', null)).autoskill_name).toBe('4T Q');
  });
});
