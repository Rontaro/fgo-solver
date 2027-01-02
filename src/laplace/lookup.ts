/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import type { CompactCE, CompactMC, Constants, QuestWar } from '../data/types';
import type { Lookup } from './replay';

const DIR = 'test/laplace', json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
/** What the recorded teams are built from: our JP data, and the Atlas files of npm run laplace:fetch. */
export function lookup(): Lookup {
  const ces: CompactCE[] = json('public/data/JP/ces.json');
  const mcs: CompactMC[] = json('public/data/JP/mcs.json');
  const wars: QuestWar[] = json('public/data/JP/quests.json');
  const events = new Map<number, number>();
  for (const w of wars) for (const q of w.quests) events.set(q.id, w.eventId);
  const trig = json('data-cache/trigger-skills-JP.json').skills as Record<string, any>;
  const triggers = new Map<number, any>(Object.entries(trig).filter(([, v]) => v).map(([k, v]) => [Number(k), v]));
  const raw = new Map<string, any>();
  const cached = (f: string) => {
    if (!raw.has(f)) raw.set(f, existsSync(f) ? json(f) : null);
    return raw.get(f);
  };
  return {
    rawServant: (id) => cached(`${DIR}/cache/servant-${id}.json`),
    rawQuest: (id, phase) => cached(`${DIR}/cache/quest-${id}-${phase}.json`),
    ce: (id) => ces.find((c) => c.id === id),
    mc: (id) => mcs.find((m) => m.id === id),
    eventOf: (q) => events.get(q) ?? 0,
    constants: json('public/data/JP/constants.json') as Constants,
    triggers,
  };
}
