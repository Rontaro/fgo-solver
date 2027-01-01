import { compactCE, compactServant, triggerSkillIds } from '../data/compact';
import type { CompactCE, CompactServant } from '../data/types';
import type { TeamMember } from '../engine/state';

/*
 * The servants a story quest lends (Atlas supportServants): their own level, skills, NP and CE, not the friend's of the
 * Settings. Some are story-only versions no data set has: the kit is read from the quest itself.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Npc { id: number; svtId: number; svt: CompactServant; lv: number; npLv: number; skillLv: [number, number, number]; hp: number; ce: CompactCE | null; ceLv: number; ceMlb: boolean }

const ids = (s: any): string => `${s.id}`;
/** Atlas's support servant as the one servant compact.ts knows how to read. */
function asServant(s: any): any {
  const own = s.detail ?? s, sk = own.skills ?? {}, td = own.noblePhantasm?.noblePhantasm ?? s.noblePhantasm?.noblePhantasm;
  return {
    ...s.svt, collectionNo: s.svt.collectionNo ?? 0, name: s.name && s.name !== 'NONE' ? s.name : s.svt.name, rarity: s.svt.rarity ?? 0,
    traits: own.traits?.length ? own.traits : s.svt.traits ?? [], atkGrowth: Array(s.lv).fill(s.atk), atkMax: s.atk, hpMax: s.hp, hpBase: s.hp, cards: [],
    skills: [1, 2, 3].flatMap((num) => (sk[`skill${num}`] ? [{ ...sk[`skill${num}`], num, priority: 1 }] : [])),
    noblePhantasms: td ? [{ ...td, priority: 1 }] : [], classPassive: [], appendPassive: [], extraPassive: [],
  };
}

/** The supports of a quest phase. skill: how to get a skill run by another one (by id); null when there is none. */
export async function npcsOf(raw: { supportServants?: readonly unknown[] }, skill: (id: number) => Promise<any | null>): Promise<Npc[]> {
  const out: Npc[] = [], seen = new Set<string>();
  const triggers = new Map<number, any>();
  for (const s of (raw.supportServants ?? []) as any[]) {
    if (!s?.svt || s.flags?.includes('hideSupport') || seen.has(ids(s))) continue;
    seen.add(ids(s));
    try {
      const as = asServant(s);
      for (let depth = 0, fs = [...as.skills, ...as.noblePhantasms].flatMap((k: any) => k.functions ?? []); depth < 2 && fs.length; depth++) {
        const need = [...new Set<number>(fs.flatMap((f: any) => triggerSkillIds(f)))].filter((id) => !triggers.has(id));
        const got = (await Promise.all(need.map((id) => skill(id).catch(() => null)))).filter(Boolean);
        for (const k of got) triggers.set(k.id, { id: k.id, functions: k.functions });
        fs = got.flatMap((k) => k.functions ?? []);
      }
      const svt = { ...compactServant(as, triggers), ...(s.svt.face && { face: s.svt.face }) }, e = s.equips?.[0];
      let ce: CompactCE | null = null;
      // story servants often wear a nameless one with no picture (9200010): what it does is real (NP charged by half at the start)
      if (e?.equip) try { ce = compactCE(e.equip, triggers); if (!ce.name) ce = { ...ce, name: 'CE', face: '' }; } catch { /* without it */ }
      const lvOf = (n: number) => Math.max(1, Math.min(10, (s.detail?.skills ?? s.skills)?.[`skillLv${n}`] || 1));
      out.push({ id: s.id, svtId: s.svt.id, svt, lv: s.lv, npLv: Math.max(1, Math.min(5, s.noblePhantasm?.noblePhantasmLv || 1)), skillLv: [lvOf(1), lvOf(2), lvOf(3)], hp: s.hp,
        ce, ceLv: ce ? Math.max(1, Math.min(e.lv, ce.atkGrowth.length)) : 1, ceMlb: e?.limitCount === 4 });
    } catch { /* one that cannot be read is left out */ }
  }
  return out;
}

/** The same servant in the game's data: by id, else by name and class (story versions). */
export const npcBase = (n: Npc, servants: Iterable<CompactServant>): CompactServant | undefined => {
  const all = [...servants];
  return all.find((s) => s.id === n.svtId) ?? all.find((s) => s.name === n.svt.name && s.className === n.svt.className);
};

/** Its picture; a few story versions only have an enemy's one, which is not there: the servant's own. */
export const npcFace = (n: Npc, servants: Iterable<CompactServant>): string => (n.svt.face.includes('/Enemys/') ? undefined : n.svt.face) || npcBase(n, servants)?.face || n.svt.face;

/** As a member of the team. Passives and cards, which the quest does not give, are those of the servant everybody can have. */
export function npcMember(n: Npc, key: string, servants: Iterable<CompactServant>): TeamMember {
  const b = npcBase(n, servants);
  return {
    svt: { ...n.svt, collectionNo: b?.collectionNo ?? n.svt.collectionNo, face: npcFace(n, b ? [b] : []), passives: b?.passives ?? [], ...(b?.cards && { cards: b.cards }), ...(b?.cardHits && { cardHits: b.cardHits }), ...(b?.castBlockTraits && { castBlockTraits: b.castBlockTraits }) },
    lv: n.lv, npLv: n.npLv, skillLv: [...n.skillLv], append2Lv: 0, fou: 0, hp: n.hp, ce: n.ce, ceLv: n.ceLv, ceMlb: n.ceMlb, key,
  };
}
