import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchQuest } from './QuestPicker';

const stage = (names: string[]) => ({ wave: 1, enemies: names.map((name, i) => ({ deck: 'enemy', deckId: i + 1, name })) });
const answers = (by: Record<string, object | number>) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const a = by[/nice\/(\w+)/.exec(url)![1]!]!;
  return typeof a === 'number' ? { ok: false, status: a } : { ok: true, status: 200, json: async () => a };
}));
afterEach(() => vi.unstubAllGlobals());

describe('a node nobody has played in NA yet', () => {
  it('has the enemies of JP, and says so', async () => {
    answers({ NA: { stages: [stage([])] }, JP: { stages: [stage(['x'])] } });
    const q = await fetchQuest('NA', 1, 1);
    expect([q.jp, q.stages[0]!.enemies.length]).toEqual([true, 1]);
  });
  it('so does one NA does not list', async () => {
    answers({ NA: 404, JP: { stages: [stage(['x'])] } });
    expect((await fetchQuest('NA', 2, 1)).jp).toBe(true);
  });
  it('a node with its own data stays as it is, and one JP lacks too has none', async () => {
    answers({ NA: { stages: [stage(['a'])] }, JP: { stages: [stage(['x', 'y'])] } });
    const q = await fetchQuest('NA', 3, 1);
    expect([q.jp, q.stages[0]!.enemies.length]).toEqual([undefined, 1]);
    answers({ NA: 404, JP: 404 });
    await expect(fetchQuest('NA', 4, 1)).rejects.toThrow('404');
    answers({ NA: { stages: [stage([])] }, JP: 500 });
    expect((await fetchQuest('NA', 5, 1)).stages[0]!.enemies).toEqual([]);
  });
});
