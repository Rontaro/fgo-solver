import { expect, it } from 'vitest';
import morganRaw from '../../test/fixtures/morgan.json';
import koyanskayaRaw from '../../test/fixtures/koyanskaya-light.json';
import oberonRaw from '../../test/fixtures/oberon.json';
import questRaw from '../../test/fixtures/quest-pirate-hunt.json';
import skill966533 from '../../test/fixtures/skill-966533.json';
import skill960408 from '../../test/fixtures/skill-960408.json';
import skill966456 from '../../test/fixtures/skill-966456.json';
import skill966458 from '../../test/fixtures/skill-966458.json';
import { compactServant } from '../data/compact';
import { questFromAtlas, type RawQuest } from '../engine/quest';
import { constants, kaleidoscope, mcCombat } from '../engine/test-helpers';
import { solve } from '../solver/solve';
import { EXAMPLE } from './example';
import { supportMember } from './members';
import { takesSupport } from './picker';

it('the first-visit example gives a 3T with support stats', () => {
  const triggers = new Map<number, any>([skill966533, skill960408, skill966456, skill966458].map((k: any) => [k.id, k]));
  const kits = new Map([morganRaw, koyanskayaRaw, oberonRaw].map((r) => { const s = compactServant(r as any, triggers); return [s.collectionNo, s]; }));
  const team = EXAMPLE.slots.flatMap((s, i) => (s.collectionNo === null ? []
    : [supportMember(kits.get(s.collectionNo)!, `s${i}`, { ce: s.ceNo === kaleidoscope.collectionNo ? kaleidoscope : null, lv: s.ceLv, mlb: s.ceMlb })]));
  expect(team).toHaveLength(4);
  expect(EXAMPLE.slots.filter(takesSupport)).toHaveLength(1);
  expect(team[0].ce).toBe(kaleidoscope);
  expect([questRaw.id, questRaw.phase, mcCombat.id]).toEqual([EXAMPLE.quest.id, EXAMPLE.quest.phase, EXAMPLE.mcId]);
  const r = solve(team, mcCombat, 10, questFromAtlas(questRaw as unknown as RawQuest), constants, { maxMs: 10_000, maxSolutions: 1 });
  expect(r.solutions.length).toBeGreaterThan(0);
});
