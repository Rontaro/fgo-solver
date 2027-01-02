/// <reference types="node" />
// npm run laplace:cards (after npm run data): the recorded teams that play face cards, replayed card by card on our engine
// (cards.ts). Not the solver, which works with averages of them: this checks the numbers under those averages (damage by
// place, first card and chain, critical hits, NP charge with overkill, buffs used up). Says how many clear, and what stops the others.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lookup } from './lookup';
import { build, replayTeam, type CorpusTeam } from './replay';

/** 4,982 of 5,578 on 2027-01-02. Most of the others need quests, cards on everybody or event bonuses we do not read. */
const AT_LEAST = 0.88;
it('recorded teams with face cards', () => {
  const teams: CorpusTeam[] = JSON.parse(readFileSync('test/laplace/cards.json', 'utf8')).teams, l = lookup(), why = new Map<string, number>();
  let ok = 0;
  for (const t of teams) {
    let said: string;
    try {
      const b = build(t, l), r = 'skip' in b ? null : replayTeam(t, b, l.constants, l);
      if (r?.ok) { ok++; continue; }
      said = r ? r.reason.replace(/[\d.]+%/, 'N%').replace(/^\w\d /, '') : ('skip' in b ? b.skip : '').slice(0, 60);
    } catch (e) { said = (e as Error).message.slice(0, 60); }
    why.set(said, (why.get(said) ?? 0) + 1);
  }
  console.log([`${ok} of ${teams.length} clear`, ...[...why].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w, n]) => `${n}  ${w}`)].join('\n'));
  expect(ok / teams.length).toBeGreaterThan(AT_LEAST);
});
