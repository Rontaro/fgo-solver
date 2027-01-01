import { compactMC } from '../data/compact';
import type { CompactMC, Region } from '../data/types';
import type { RawEnemy, RawQuest, RawSkill } from '../engine/quest';

/* eslint-disable @typescript-eslint/no-explicit-any */
const API = 'https://api.atlasacademy.io/nice';
const cache = new Map<string, Promise<any>>();
/** Something of Atlas, asked for once; null when it is not there. */
export function ask(path: string): Promise<any | null> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`${API}/${path}`).then((r) => { if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}

/** The skills an enemy's AI casts on its own account: at a break, at the start of a turn... (the numbered ones are in the quest already). */
export const aiSkillsOf = (ai: { mainAis?: any[]; relatedAis?: any[] } | null): RawSkill[] => {
  const seen = new Set<number>();
  return [...(ai?.mainAis ?? []), ...(ai?.relatedAis ?? [])].flatMap((a) => {
    const k = a.aiAct?.skill;
    return k?.functions && !seen.has(k.id) ? (seen.add(k.id), [{ name: k.name, functions: k.functions } as RawSkill]) : [];
  });
};

const AT_ONCE = 4;
/** The quest with what each enemy's AI casts (RawEnemy.aiSkills); aiMissing when some could not be read. */
export async function withAi(region: Region, raw: RawQuest): Promise<RawQuest> {
  const stages = raw.whole ?? raw.stages, todo = [...new Set(stages.flatMap((s) => s.enemies.flatMap((e) => (e.ai?.aiId ? [e.ai.aiId] : []))))], got = new Map<number, RawSkill[]>();
  const lost: number[] = [];
  const queue = todo.slice();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try { const ai = await ask(`${raw.jp ? 'JP' : region}/ai/svt/${id}`); if (ai) got.set(id, aiSkillsOf(ai)); else lost.push(id); } catch { lost.push(id); }
    }
  }));
  const put = (e: RawEnemy): RawEnemy => { const k = got.get(e.ai?.aiId ?? 0); return k?.length ? { ...e, aiSkills: k } : e; };
  return { ...raw, whole: stages.map((s) => ({ ...s, enemies: s.enemies.map(put) })), ...(lost.length > 0 && { aiMissing: true as const }) };
}

/** The Mystic Code skills some story quests give in place of yours; null when yours stay, or when they cannot be read. */
export async function questMc(region: Region, raw: RawQuest): Promise<CompactMC | null> {
  const list = raw.extraDetail?.overwriteEquipSkills?.skills;
  if (!list?.length) return null;
  try {
    const skills = await Promise.all(list.map((x): Promise<any> => ask(`${region}/skill/${x.id}`)));
    if (skills.some((k) => !k)) return null;
    // their level is the quest's: one value each, whatever level the page asks for
    const at = (k: any, lv: number) => {
      const i = (a: any[]) => Array(10).fill(a[Math.min(lv, a.length) - 1]);
      return { ...k, coolDown: i(k.coolDown), functions: k.functions.map((f: any) => ({ ...f, svals: i(f.svals) })) };
    };
    return compactMC({ id: -1, name: skills.map((k: any) => k.name).join(' · '), skills: skills.map((k: any, n) => at(k, list[n]!.lv)) });
  } catch { return null; }
}
