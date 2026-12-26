import { describe, it, expect } from 'vitest';
import type { CompactCE } from '../data/types';
import type { Quest } from '../engine/state';
import { altria, kaleidoscope, mcCombat, constants, member } from '../engine/test-helpers';
import type { Solution } from '../solver/solve';
import { friendNeed } from './friendNeed';

const foe = (hp: number) => ({ hp, className: 'lancer', attribute: 'earth', traits: [], tdRate: 1000 });
const quest: Quest = { waves: [[foe(5000)]] };
const ce = (id: number, over: Partial<CompactCE> = {}): CompactCE => ({ ...kaleidoscope, id, collectionNo: id, ...over });
const kal = { ce: ce(34), lv: 100, mlb: true }, weak = { ce: ce(99, { effects: [], effectsMlb: [] }), lv: 100, mlb: true }, twin = { ce: ce(35), lv: 100, mlb: true };
const friend = member(altria, 'p2@s', { ce: kal.ce, ceLv: 100, ceMlb: true });
const node = { mc: mcCombat, mcLv: 10, quest, constants };
const line = (steps: Solution['turns'][number]): Solution => ({ turns: [steps], margins: [2], actions: 0, usesSwap: false });
const np = { kind: 'np' as const, unit: 'p2@s' };

describe('friendNeed', () => {
  it('names the CEs the line works with when the NP hangs on their charge', () => {
    const need = friendNeed([friend], 'p2@s', [kal, weak, twin], node, line([np]));
    expect(Array.isArray(need) && need.map((c) => [c.ce.id, c.mlb])).toEqual([[34, true], [35, true]]);
  });
  it('any CE when the line works without one', () => {
    // Altria S3 is her own charge; with 100% from the start nothing is left to the CE.
    const own = member({ ...altria, passives: [...altria.passives, ...kaleidoscope.effectsMlb.filter((e) => e.kind === 'gainNp')] }, 'p2@s', { ce: kal.ce, ceLv: 100, ceMlb: true });
    expect(friendNeed([own], 'p2@s', [kal], node, line([np]))).toBe(true);
  });
  it('nothing to say about a friend without a CE', () => {
    expect(friendNeed([member(altria, 's0')], 's0', [kal], node, line([np]))).toBeNull();
  });
});
