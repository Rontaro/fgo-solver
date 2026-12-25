import { describe, expect, it } from 'vitest';
import { emptySlot, type SlotState } from '../solverui/TeamBuilder';
import { forRoster, readTeam, teamHash, type SharedTeam } from './share';

const s = (x: Partial<SlotState>): SlotState => ({ ...emptySlot(), ...x });
const team: SharedTeam = {
  region: 'NA', mcId: 20, quest: { id: 93030214, phase: 3 },
  slots: [
    s({ kind: 'roster', collectionNo: 300, ceNo: 34, ceLv: 20 }), s({ kind: 'support', collectionNo: 215, ceNo: 48, ceLv: 100, ceMlb: true, form: 'high' }),
    s({ kind: 'free' }), s({ kind: 'supportAuto' }), emptySlot(),
    s({ kind: 'list', list: [{ tab: 'roster', no: 2 }, { tab: 'support', no: 316 }], form: 'low' }),
  ],
};

describe('team links', () => {
  it('round trip, also when a chat app escapes the link', () => {
    const h = teamHash(team);
    expect(h).toBe('#t=NA.20.93030214-3.r300:34:20_s215h:48:100m_f_a__lr2+s316o');
    expect(readTeam(h)).toEqual(team);
    expect(readTeam(`#${encodeURIComponent(h.slice(1))}`.replace('%3D', '='))).toEqual(team);
    const bare = { ...team, mcId: null, quest: null };
    expect(readTeam(teamHash(bare))).toEqual(bare);
  });
  it('refuses anything damaged', () => {
    for (const h of ['', '#x', '#t=NA.20..r300', '#t=EU.20..r1_____', '#t=NA.20..r_____', '#t=NA.20..z1_____', '#t=NA.20..r1:34_____', '#t=NA.20..l_____', '#t=%']) expect(readTeam(h)).toBeNull();
  });
  it('servants the reader does not own stay as not owned, old links keep one support', () => {
    const got = forRoster(team.slots, new Set([2]));
    expect(got[0]).toMatchObject({ kind: 'roster', collectionNo: 300, ceNo: 34 });
    expect(got.filter((x) => x.kind === 'support' || x.kind === 'supportAuto')).toHaveLength(1);
    expect(got[5].list).toEqual([{ tab: 'roster', no: 2 }, { tab: 'support', no: 316 }]);
  });
});
