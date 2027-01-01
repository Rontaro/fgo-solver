import type { QuestEntry, QuestWar } from '../data/types';

/** The chapters of the main story, in order, and how far the user is in each. Their battles only: phases with nothing but dialogue are not in the data. */

export interface Battle { quest: QuestEntry; phase: number; /** "id-phase", what the progress remembers */ key: string; /** n-th battle of `of` in the same section of the map (or quest, when it has none) */ n: number; of: number }
export interface Chapter { id: number; name: string; battles: Battle[] }

export function chaptersOf(wars: readonly QuestWar[]): Chapter[] {
  return wars.filter((w) => !w.eventId).flatMap((w) => {
    // the map lists quests by place; their numbers follow the story
    const quests = w.quests.filter((q) => q.type === 'main').sort((a, b) => a.id - b.id);
    const section = (q: QuestEntry) => q.sec ?? `#${q.id}`, flat = quests.flatMap((quest) => quest.phases.map((phase) => ({ quest, phase })));
    const battles = flat.map(({ quest, phase }, i): Battle => {
      const same = (x: { quest: QuestEntry }) => section(x.quest) === section(quest);
      return { quest, phase, key: `${quest.id}-${phase}`, n: flat.slice(0, i + 1).filter(same).length, of: flat.filter(same).length };
    });
    return battles.length ? [{ id: w.warId, name: w.warName, battles }] : [];
  }).sort((a, b) => a.id - b.id);
}

/** Chapter id -> key of the last battle won. The story is a line: everything before it is won too. */
export type Progress = Readonly<Record<string, string>>;

/** How many battles of the chapter are done. */
export function doneIn(c: Chapter, p: Progress): number {
  const at = p[c.id];
  if (!at) return 0;
  const i = c.battles.findIndex((b) => b.key === at);
  if (i >= 0) return i + 1;
  // a battle the data no longer has: up to where it was
  const [quest, phase] = at.split('-').map(Number) as [number, number];
  return c.battles.filter((b) => b.quest.id < quest || (b.quest.id === quest && b.phase <= phase)).length;
}

/** Marks a battle won (and all before it), or takes it back with all after it. Returns what to save. */
export function mark(c: Chapter, p: Progress, i: number): Progress {
  const done = doneIn(c, p), to = i < done ? i : i + 1;
  return { [c.id]: to ? c.battles[to - 1]!.key : '' };
}

/** Where the user is: the last chapter they started and have not finished, else the first after the last finished one; null when there is nothing left. */
export function current(chapters: readonly Chapter[], p: Progress): Chapter | null {
  const open = chapters.filter((c) => { const n = doneIn(c, p); return n > 0 && n < c.battles.length; }).at(-1);
  if (open) return open;
  const last = chapters.findLastIndex((c) => doneIn(c, p) >= c.battles.length);
  return chapters[last + 1] ?? null;
}
