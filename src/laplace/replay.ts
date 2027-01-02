/**
 * Replays a team shared on Chaldea (its Laplace simulator recorded it as a
 * clear) on our engine: the corpus of scripts/laplace-corpus.mjs, run by
 * corpus.laplace.ts. The servants are compacted from the JP Atlas data pinned
 * to the skill and NP versions the team used (Chaldea simulates on JP data).
 */
import { compactServant, type PartDrops, type TriggerLookup } from '../data/compact';
import { atkOf } from '../data/costumes';
import { FORM_HIDES, formOfLimit, inForm } from '../data/forms';
import type { Card, CompactCE, CompactMC, CompactServant, Constants, Effect } from '../data/types';
import { fireNp } from '../engine/np';
import { questFromAtlas, type RawQuest } from '../engine/quest';
import {
  chooseTarget, endTurn, initBattle, livingSlots, nextWave, skillEffects, refillField, useMc, useSkill,
  type BattleState, type Quest, type TeamMember, type WaveLayout,
} from '../engine/state';
import { afterDots, dotOf } from '../engine/dots';
import { noteStep, startCrits } from '../solver/hold';
import type { Step } from '../solver/solve';
import { chainOf, playCard, startChain } from './cards';

export interface CorpusSvt {
  svtId: number; limitCount: number; skillIds: (number | null)[]; skillLvs: number[]; appendLvs?: number[];
  tdId?: number; tdLv: number; lv: number; atkFou: number;
  equip: { id: number; limitBreak?: boolean; lv?: number } | null; support?: string;
}
export interface CorpusAction {
  type: 'skill' | 'attack' | 'base'; svt?: number | null; skill?: number;
  attacks?: { svt: number; isTD: boolean; critical: boolean; /** its name, or Atlas's card id */ cardType?: string | number }[];
  options?: { playerTarget?: number; enemyTarget?: number };
}
export interface CorpusTeam {
  id: number; questId: number; phase: number; up: number; down: number; appVer?: string;
  options?: { disableEvent?: boolean; mightyChain?: boolean };
  team: { mysticCode?: { mysticCodeId?: number; level?: number }; svts: (CorpusSvt | null)[] };
  delegate: { skillActSelectSelections?: (number | null)[]; replaceMemberIndexes?: number[][] };
  actions: CorpusAction[];
}

export interface Lookup {
  rawServant(id: number): any;
  rawQuest(id: number, phase: number): RawQuest | null;
  ce(id: number): CompactCE | undefined;
  mc(id: number): CompactMC | undefined;
  eventOf(questId: number): number;
  constants: Constants;
  triggers: TriggerLookup;
}

export interface Built {
  team: TeamMember[]; mc: CompactMC; mcLv: number; quest: Quest;
  /** member key -> skill nums whose Atlas skill shows a choice dialog (SelectAddInfo). */
  selectSkills: Map<string, Set<number>>;
  /** member key -> the helpful effects the compaction dropped (compact.ts drop audit). */
  drops: Map<string, PartDrops[]>;
}

/** No Mystic Code (Chaldea mysticCodeId null): no skills. */
const NO_MC: CompactMC = { id: 0, name: 'none', skills: [], unsupported: [] };

/** With the traits (and attribute) of the ascension or costume it is shown in. */
function lookOf(raw: any, s: CorpusSvt): any {
  const at = (x: any) => x?.ascension?.[s.limitCount] ?? x?.costume?.[s.limitCount];
  const traits = at(raw.ascensionAdd?.individuality), attribute = at(raw.ascensionAdd?.attribute);
  // Nothing left to choose (engine/looks.ts).
  return { ...raw, ascensionAdd: undefined, ...(traits?.length && { traits }), ...(attribute && { attribute }) };
}

/** Keeps the skill and NP versions the team used (as chaldea-golden.test.ts pins them). */
function pin(raw: any, s: CorpusSvt): any {
  // A servant with forms (data/forms.ts) keeps both kits: the ids of the other form are not in the team.
  if (FORM_HIDES[raw.id]) return raw;
  const skills = raw.skills.filter((k: any) => {
    const id = s.skillIds[k.num - 1];
    if (!id) return true;
    return k.id === id || !raw.skills.some((x: any) => x.num === k.num && x.id === id);
  });
  // The other NPs a skill can change it to stay too, after it (a skill that picks the NP type).
  const mine = s.tdId ? raw.noblePhantasms.find((n: any) => n.id === s.tdId) : undefined;
  const types: number[] = mine?.script?.tdTypeChangeIDs ?? [];
  const nps = mine ? [{ ...mine, priority: 999 }, ...raw.noblePhantasms.filter((n: any) => n !== mine && types.includes(n.id))] : raw.noblePhantasms;
  // The ids are those of what it wore: nothing left to choose by costume (data/costumes.ts).
  const free = (x: any) => ({ ...x, skillSvts: undefined, npSvts: undefined });
  return { ...lookOf(raw, s), skills: skills.map(free), noblePhantasms: nps.map(free) };
}

/** The servant its NP turns it into (Aozaki Aoko), when cached. */
function turnsInto(raw: any, l: Lookup): Map<number, any> {
  const ids: number[] = raw.noblePhantasms.flatMap((n: any) => n.functions).filter((f: any) => f.funcType === 'transformServant').map((f: any) => f.svals[0].Value);
  return new Map(ids.filter((id) => id !== raw.id).flatMap((id) => { const x = l.rawServant(id); return x ? [[id, x] as const] : []; }));
}

/** Our team, Mystic Code and quest for a corpus team, or the reason it cannot be built. */
export function build(t: CorpusTeam, l: Lookup): Built | { skip: string } {
  const rawQuest = l.rawQuest(t.questId, t.phase);
  if (!rawQuest) return { skip: 'quest not on Atlas JP' };
  // Our team is packed (initBattle: the first 3 members are the front line): an
  // empty front slot would pull a back-line servant forward.
  if (t.team.svts.slice(0, 3).some((s) => !s) && t.team.svts.slice(3).some((s) => s)) return { skip: 'empty front slot with a back line' };
  const eventId = t.options?.disableEvent ? 0 : l.eventOf(t.questId);
  let quest: Quest;
  try {
    quest = questFromAtlas(eventId ? { ...rawQuest, eventId } : rawQuest);
  } catch (e) {
    return { skip: `quest: ${(e as Error).message}` };
  }
  const mcId = t.team.mysticCode?.mysticCodeId;
  const mc = mcId ? l.mc(mcId) : NO_MC;
  if (!mc) return { skip: `Mystic Code ${mcId} not found` };
  const mcLv = Math.min(10, Math.max(1, t.team.mysticCode?.level ?? 10));
  const team: TeamMember[] = [];
  const selectSkills = new Map<string, Set<number>>();
  const drops = new Map<string, PartDrops[]>();
  t.team.svts.forEach((s, i) => {
    if (!s) return;
    const raw = l.rawServant(s.svtId);
    if (!raw) throw new Error(`servant ${s.svtId} not cached`);
    // Artoria is there for her growth curve (the Paladin's).
    const pinned = pin(atkOf(raw, s.limitCount, [l.rawServant(100100)].filter((x) => x)), s);
    const key = `${i < 3 ? 'f' : 'b'}${i < 3 ? i : i - 3}`;
    selectSkills.set(key, new Set(pinned.skills.filter((k: any) => k.script?.SelectAddInfo?.length).map((k: any) => k.num)));
    const parts: PartDrops[] = [];
    const svt0: CompactServant = compactServant(pinned, l.triggers, parts, turnsInto(pinned, l));
    // Stars its NP gives at a gauge level are modelled on their own (NoblePhantasm.levels).
    drops.set(key, svt0.np?.levels?.stars ? parts.map((p) => (p.part === 'np' ? { ...p, drops: p.drops.filter((d) => d !== 'cond:gainStar') } : p)).filter((p) => p.drops.length) : parts);
    const svt = svt0.forms && !svt0.formLocked ? inForm(svt0, FORM_HIDES[s.svtId]?.low.tds.includes(s.tdId!) ? 'high' : FORM_HIDES[s.svtId] ? 'low' : formOfLimit(s.limitCount)) : svt0;
    const ce = s.equip?.id ? l.ce(s.equip.id) ?? null : null;
    if (s.equip?.id && !ce) throw new Error(`CE ${s.equip.id} not found`);
    team.push({
      key, svt, lv: Math.min(s.lv, svt.atkGrowth.length), npLv: Math.min(5, Math.max(1, s.tdLv)),
      skillLv: [0, 1, 2].map((k) => Math.min(10, Math.max(1, s.skillLvs[k] ?? 10))) as [number, number, number],
      append2Lv: Math.min(s.appendLvs?.[1] ?? 0, svt.append2.length), fou: s.atkFou ?? 0, ...(s.support === 'friend' && { support: true as const }),
      ...(svt.append5 && s.appendLvs?.[4] && { append5Lv: Math.min(10, s.appendLvs[4]) }),
      ...(svt.append3 && s.appendLvs?.[2] && { append3Lv: Math.min(10, s.appendLvs[2]) }),
      ce, ceLv: ce ? Math.min(Math.max(1, s.equip!.lv ?? 1), ce.atkGrowth.length) : 1, ceMlb: !!s.equip?.limitBreak,
    });
  });
  return { team, mc, mcLv, quest, selectSkills, drops };
}

export type ReplayResult =
  | { ok: true; margins: number[]; turns: Step[][] }
  | { ok: false; wave: number; reason: string; missing?: number; margins: number[]; turns: Step[][] };

const COLOURS: Record<string, Card> = { 1: 'arts', 2: 'buster', 3: 'quick', arts: 'arts', buster: 'buster', quick: 'quick' };
const colourOf = (x: string | number | undefined): Card | undefined => COLOURS[String(x)];

const allDead = (s: BattleState) => s.enemies.every((e) => e.hp <= 0);

/** Replays the team's recorded actions; margins as solve.ts's (damage dealt / wave HP, min over enemies). */
export function replayTeam(t: CorpusTeam, b: Built, constants: Constants, l?: Lookup): ReplayResult {
  const { mc, mcLv } = b;
  let quest = b.quest;
  const sel = [...(t.delegate.skillActSelectSelections ?? [])];
  const swaps = [...(t.delegate.replaceMemberIndexes ?? [])];
  const turns: Step[][] = [[]];
  const margins: number[] = [];
  let s = initBattle(b.team, mc, mcLv, quest, constants);
  const crits = startCrits(s, b.team);
  // Laplace slots count empty ones; our lines are packed (see build).
  const svts = t.team.svts;
  const fi = (slot: number) => slot - svts.slice(0, slot).filter((x) => !x).length;
  // Chaldea keeps the empty back slots of who came forward: past our last one, it is the last one.
  const bi = (slot: number) => Math.max(0, Math.min(slot - svts.slice(3, 3 + slot).filter((x) => !x).length, s.back.length - 1));
  const keyAt = (slot: number | undefined) => s.front[fi(slot ?? 0)]?.key;
  const fail = (reason: string, missing?: number): ReplayResult =>
    ({ ok: false, wave: s.wave + 1, reason, ...(missing !== undefined && { missing }), margins, turns });
  // The target the player picked, before the turn's first NP (Chaldea enemyTarget: a field slot).
  const aim = (slot: number | undefined): number | undefined => {
    if (s.npsFired > 0 || slot === undefined) return undefined;
    const ei = s.field[slot] ?? -1;
    return ei >= 0 && s.enemies[ei].hp > 0 ? slot : undefined;
  };
  try {
    for (const a of t.actions) {
      const cur = turns[turns.length - 1];
      if (a.type === 'skill') {
        const slot = aim(a.options?.enemyTarget);
        if (slot !== undefined) s = chooseTarget(s, slot);
        // Shown only where it matters: with one enemy there is nothing to choose.
        const aim1 = (es: readonly Effect[]) => (slot !== undefined && livingSlots(s).length > 1 && es.some((e) => e.target === 'enemy' || e.kind === 'ownClass') ? slot : undefined);
        if (a.svt === null || a.svt === undefined) {
          const skill = mc.skills[a.skill ?? 0];
          if (!skill) return fail(`MC skill ${(a.skill ?? 0) + 1} missing`);
          const target = skill.effects.some((e) => e.target === 'ptOne') ? keyAt(a.options?.playerTarget) : undefined;
          const sw = skill.effects.some((e) => e.kind === 'orderChange') ? swaps.shift() as [number, number] | undefined : undefined;
          const swap: [number, number] | undefined = sw && [fi(sw[0]), bi(sw[1])];
          const foe = aim1(skill.effects);
          noteStep(s, { kind: 'mc', num: (a.skill ?? 0) + 1, target: keyAt(a.options?.playerTarget) }, mc, mcLv, turns.length - 1, crits, { fired: [], out: new Set() });
          s = useMc(s, a.skill ?? 0, mc, mcLv, target, swap, foe);
          cur.push({ kind: 'mc', num: (a.skill ?? 0) + 1, ...(foe !== undefined && { aim: foe }), ...(target && { target }), ...(swap && { swap }) });
        } else {
          const u = s.front[fi(a.svt)];
          if (!u) return fail(`no servant in slot ${a.svt}`);
          const num = ((a.skill ?? 0) + 1) as 1 | 2 | 3;
          const skill = u.svt.skills.find((k) => k.num === num);
          if (!skill) return fail(`${u.svt.name} has no skill ${num}`);
          let opt = false, type: string | undefined;
          if (b.selectSkills.get(u.key)?.has(num)) {
            const pick = sel.shift();
            if (skill.npPick) type = (u.svt.npBase ?? u.svt).npTypes?.find((x) => x.slot === pick)?.pick;
            if (skill.options) type = skill.options[pick ?? -1]?.pick;
            if (pick === 1 && !skill.starOption && type === undefined) return fail(`${u.svt.name} S${num}: choice not modelled`);
            opt = pick === 1 && type === undefined;
          }
          const effects = opt ? skillEffects(skill) : skill.effects;
          const target = effects.some((e) => e.target === 'ptOne') ? keyAt(a.options?.playerTarget) : undefined;
          const foe = aim1(effects);
          noteStep(s, { kind: 'skill', unit: u.key, num, target: keyAt(a.options?.playerTarget) }, mc, mcLv, turns.length - 1, crits, { fired: [], out: new Set() });
          s = useSkill(s, u.key, num, target, opt, type, foe);
          cur.push({ kind: 'skill', unit: u.key, num, ...(foe !== undefined && { aim: foe }), ...(target && { target }), ...(opt && { opt: true as const }), ...(type !== undefined && { pick: type }) });
        }
        continue;
      }
      if (a.type !== 'attack') continue;
      const wave = quest.waves[s.wave];
      const faces = a.attacks?.some((c) => !c.isTD) ? chainOf(a.attacks.map((c) => { const u = s.front[fi(c.svt)]; return { key: u?.key ?? '', card: c.isTD ? (u?.svt.np ?? u?.svt.supportNp)?.card : colourOf(c.cardType), np: c.isTD }; }), t.options?.mightyChain ?? true) : null;
      if (faces) { s = startChain(s, faces); const at = aim(a.options?.enemyTarget); if (at !== undefined) s = { ...s, target: s.field[at]! }; }
      for (const [place, c] of (a.attacks ?? []).entries()) {
        if (allDead(s)) break; // the wave died earlier in the chain
        const u = s.front[fi(c.svt)];
        if (!u) return fail(`no servant in slot ${c.svt}`);
        if (!c.isTD) {
          s = playCard(s, u.key, place, faces!, { card: colourOf(c.cardType), crit: c.critical, crits, turn: turns.length - 1, hits: l!.rawServant(u.svt.id)?.hitsDistribution });
          cur.push({ kind: 'np', unit: `${u.key}:${c.cardType}${c.critical ? '!' : ''}` });
          continue;
        }
        const targetIndex = aim(a.options?.enemyTarget);
        s = fireNp(s, u.key, targetIndex).state;
        cur.push({ kind: 'np', unit: u.key, ...(targetIndex !== undefined && { targetIndex }) });
      }
      if (faces?.extra && !allDead(s)) s = playCard(s, faces.extra, 3, faces, { crit: false, crits, turn: turns.length - 1, hits: l!.rawServant(s.front.find((u) => u?.key === faces.extra)!.svt.id)?.hitsDistribution });
      if (l) s = { ...s, enemies: afterDots(s, s.enemies) };
      let m = Infinity, left = 0;
      s.enemies.forEach((e, i) => {
        m = Math.min(m, (wave[i].hp - e.hp) / wave[i].hp);
        left = Math.max(left, Math.max(0, e.hp) / wave[i].hp);
      });
      if (!allDead(s)) {
        if (!l || turns.length + quest.waves.length - 1 - s.wave >= t.actions.filter((x) => x.type === 'attack').length) return fail(`wave not cleared, ${(left * 100).toFixed(1)}% HP left`, left);
        // The record has turns to spare: the wave goes on (enemies do nothing in Laplace, unless told to).
        const f = refillField(s), lay: WaveLayout = { field: f.field, reserve: f.reserve, refill: f.refill, retarget: f.retarget }, w = s.wave, again = <T,>(x: readonly T[], y: T) => [...x.slice(0, w + 1), y, ...x.slice(w + 1)];
        quest = { ...quest, waves: again(quest.waves, f.enemies.map((e) => ({ ...e, hp: Math.max(0, e.hp - dotOf(e.dots)) }))), ...(quest.layouts && { layouts: again(quest.layouts, lay) }) };
        s = nextWave(endTurn({ ...f, lastWave: f.lastWave + 1, enemies: f.enemies.map((e) => ({ ...e, hp: 0 })) }), quest, constants);
        turns.push([]);
        continue;
      }
      margins.push(m);
      if (s.wave === quest.waves.length - 1) return { ok: true, margins, turns };
      s = nextWave(endTurn(s), quest, constants);
      turns.push([]);
    }
    return fail('the recorded actions end before the last wave');
  } catch (e) {
    return fail((e as Error).message);
  }
}
