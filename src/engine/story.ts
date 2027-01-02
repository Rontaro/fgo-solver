import { hpAt } from './low-hp';
import type { CompactCE } from '../data/types';
import { waveHolds, type Risk, type Standing, type Why } from './enemy-turn';
import { fieldTraitsOf, questFromAtlas, UnsupportedQuestError, type RawEnemy, type RawFunc, type RawQuest, type RawStage } from './quest';
import type { Enemy, TeamMember } from './state';

/*
 * A quest as a long battle (solver/story.ts): enemies may stay alive for turns, attack, and have
 * more than one HP bar.
 *
 * Break bars: Atlas lists, in enemyScript.shift, the npcIds of the "shift" deck that take the
 * enemy's place one after the other. When a bar is emptied the rest of that turn's damage is lost,
 * and the next bar stands, with all its HP, before the enemies' own turn. The charge of the NP and the
 * debuffs stay in the game; we keep the first and drop the second, the safe side for us.
 */

/** What its hit goes through: our defence ups, evades, invincibles. */
export interface Through { def?: true; evade?: true; invincible?: true }
/** Buffs a NP takes off everybody: the ones that protect, or all of them (the ones that raise damage count as all). */
export type Strip = 'defence' | 'all';
/**
 * An enemy NP. Only what is sure (Rate of 100% or more): on everybody, the buffs it takes off before and after the hit, the NP it
 * drains (0.01%) and the turns without skills, NPs or moving. On one servant, a strip before the hit counts as going through
 * the protections; the rest is in StoryBar.risks, as all that may fail.
 */
export interface StoryNp { aoe: boolean; mult: number; through?: Through; before?: Strip; after?: Strip; drain?: number; lock?: { kind: 'stun' | 'sealNp' | 'sealSkill'; turns: number }[] }

/** One HP bar: the enemy while it lasts. */
export interface StoryBar {
  name: string; enemy: Enemy; atk: number;
  /** Chance of a critical hit (permille), turns to its NP (0 = none), attacks a turn at most. */
  crit: number; charge: number; acts: number;
  /** NP: on everybody or on one, damage in permille with the card's own factor in. */
  np: StoryNp | null;
  /** NP our side gets from its hits, and what it adds to the chance of a star of ours (permille). */ tdAttack: number; starRate: number;
  /** What its skills add to the charge of the NP, and every how many turns; the NP cannot be delayed. */
  haste?: { by: number; every: number }[]; noDelay?: true;
  /** It has a skill or an NP that takes states off itself, or off its whole side. */ cleanse?: 'self' | 'all';
  /** ATK its skills may add (permille). */
  atkUp: number;
  /** What its skills may do for itself once it has had a turn, and to us. */
  after: Standing; risks: Risk[]; why?: Why;
}
export interface StoryFoe { bars: StoryBar[]; /** the battle is won when it falls */ leader?: true }
export interface StoryWave {
  foes: StoryFoe[]; /** field slot -> foe (-1 = empty) */ field: number[]; reserve: number[]; refill: number[];
  /** Reinforcements enter at once, not at the next turn. */ immediate: boolean; /** attacks of the whole side in a turn */ acts: number;
}
/** What the battle has that is not computed: summons, changes of enemy, a turn limit, passives (text), an AI that could not be read. */
export type StoryNote = { what: 'call' | 'change' | 'ai' | 'guest' } | { what: 'turns'; n: number } | { what: 'passive'; text: string };
export interface StoryQuest { waves: StoryWave[]; fieldTraits: number[]; eventId: number; notes: StoryNote[] }

const CARD: Record<string, number> = { '1': 1, '2': 1.5, '3': 0.8 };
const OWN = new Set(['self', 'ptAll', 'ptFull', 'ptOne']);

const LOCK: Record<string, 'stun' | 'sealNp' | 'sealSkill'> = { donotAct: 'stun', donotNoble: 'sealNp', donotSkill: 'sealSkill' };
/** Atlas traits of the buffs a subState takes off. */
const POSITIVE = 3004, RAISES_DEFENCE = 3007, RAISES_DAMAGE = 3006;
function npOf(fs: readonly RawFunc[], lv: number, card: string): StoryNp | null {
  const at = (f: RawFunc) => f.svals?.[Math.min(lv, (f.svals?.length ?? 1) - 1)] ?? {}, hitAt = fs.findIndex((f) => f.funcType.startsWith('damageNp')), hit = fs[hitAt];
  if (!hit) return null;
  const aoe = hit.funcTargetType === 'enemyAll', through: Through = hit.funcType === 'damageNpPierce' ? { def: true } : {}, lock: NonNullable<StoryNp['lock']> = [];
  let before: Strip | undefined, after: Strip | undefined, drain = 0;
  fs.forEach((f, i) => {
    const v = at(f), type = f.buffs?.[0]?.type ?? '', own = f.funcTargetTeam !== 'player';
    if (!own || (v.Rate ?? 1000) < 1000) return;
    if (OWN.has(f.funcTargetType) && i < hitAt) {
      if (type === 'pierceDefence') through.def = true;
      if (type === 'breakAvoidance' || type === 'pierceInvincible') through.evade = true;
      if (type === 'pierceInvincible') through.invincible = true;
      return;
    }
    if (f.funcTargetType !== 'enemyAll' && f.funcTargetType !== 'enemy') return;
    const all = f.funcTargetType === 'enemyAll', off = f.traitVals?.map((t) => t.id) ?? [];
    // Value2: only so many of them
    const strip = f.funcType !== 'subState' || v.Value2 ? undefined : off.includes(POSITIVE) || off.includes(RAISES_DAMAGE) ? 'all' : off.includes(RAISES_DEFENCE) ? 'defence' : undefined;
    if (strip && all) { if (i < hitAt) before = before === 'all' ? before : strip; else after = after === 'all' ? after : strip; }
    else if (strip && i < hitAt && !off.every((t) => t === RAISES_DAMAGE)) through.def = through.evade = through.invincible = true;
    if (!all) return;
    if (f.funcType === 'lossNp') drain += v.Value ?? 0;
    if (f.funcType.startsWith('addState') && LOCK[type]) lock.push({ kind: LOCK[type]!, turns: Math.max(1, v.Turn ?? 1) });
  });
  return { aoe, mult: (at(hit).Value ?? 0) * (CARD[card] ?? 1), ...(Object.keys(through).length && { through }), ...(before && { before }), ...(after && { after }), ...(drain && { drain }), ...(lock.length && { lock }) };
}

function barOf(e: RawEnemy, enemy: Enemy): StoryBar {
  const hold = waveHolds({ stages: [{ wave: 1, enemies: [{ ...e, deck: 'enemy', deckId: 1 }] }] })[0]!;
  const td = e.noblePhantasm?.noblePhantasm, lv = (e.noblePhantasm?.noblePhantasmLv ?? 1) - 1;
  const skills = [e.skills?.skill1, e.skills?.skill2, e.skills?.skill3, ...(e.aiSkills ?? [])];
  const atkUp = skills.flatMap((s) => s?.functions ?? []).filter((f) => f.funcTargetTeam !== 'player' && OWN.has(f.funcTargetType) && f.funcType.startsWith('addState') && (f.buffs?.[0]?.type === 'upAtk' || f.buffs?.[0]?.type === 'upDamage'))
    .reduce((n, f) => n + Math.max(0, ...(f.svals ?? []).map((v) => v.Value ?? 0)), 0);
  const haste = skills.flatMap((s) => (s?.functions ?? []).filter((f) => f.funcType === 'hastenNpturn' && f.funcTargetTeam !== 'player' && OWN.has(f.funcTargetType))
    .map((f) => ({ by: Math.max(0, ...(f.svals ?? []).map((v) => v.Value ?? 0)), every: Math.max(1, Math.min(...(s!.coolDown ?? []), 99)) }))).filter((h) => h.by > 0);
  const noDelay = [...(e.classPassive?.classPassive ?? []), ...(e.classPassive?.addPassive ?? [])].some((s) => s.functions.some((f) => f.buffs?.some((b) => /DelayNpturn/.test(b.type))));
  // whatever it takes off its own side, a debuff of ours may be among it
  const wipes = [...skills, td].flatMap((x) => x?.functions ?? []).filter((f) => f.funcType === 'subState' && f.funcTargetTeam !== 'player' && /^(self|pt)/.test(f.funcTargetType)).map((f) => f.funcTargetType !== 'self');
  return {
    ...(haste.length && { haste }), ...(noDelay && { noDelay: true as const }), ...(wipes.length && { cleanse: wipes.some((x) => x) ? 'all' as const : 'self' as const }),
    name: e.name, enemy, atk: e.atk ?? 0, crit: e.criticalRate ?? 0, charge: e.chargeTurn ?? 0, acts: Math.max(1, e.ai?.maxActNum || 3),
    tdAttack: e.serverMod?.tdAttackRate ?? 1000, starRate: e.serverMod?.starRate ?? 0,
    np: td ? npOf(td.functions, lv, String(td.card)) : null,
    atkUp: Math.min(atkUp, 1000), after: hold.after[0]!, risks: hold.risks, ...(hold.why && { why: hold.why }),
  };
}

/** How many HP bars the quest's enemies have, at most. */
export const barsIn = (raw: RawQuest): number => Math.max(1, ...(raw.whole ?? raw.stages).flatMap((s) => s.enemies.map((e) => 1 + (e.deck === 'enemy' ? e.enemyScript?.shift?.length ?? 0 : 0))));

/** The quest phase as Atlas gives it (RawQuest.whole when it was cut by splitRounds / bossTurns). Throws UnsupportedQuestError when its enemies are not known. */
export function storyFromAtlas(raw: RawQuest): StoryQuest {
  const notes: StoryNote[] = [], seen = new Set<string>();
  const note = (n: StoryNote) => { const k = JSON.stringify(n); if (!seen.has(k)) { seen.add(k); notes.push(n); } };
  const stages = [...(raw.whole ?? raw.stages)].sort((a, b) => a.wave - b.wave), missing: string[] = [];
  const waves = stages.map((st): StoryWave => {
    const first = st.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId);
    if (!first.length) missing.push(`wave ${st.wave}: Atlas Academy has no enemy data`);
    const shift = new Map(st.enemies.filter((e) => e.deck === 'shift').map((e) => [e.npcId, e]));
    const bars = first.map((e) => [e, ...(e.enemyScript?.shift ?? []).flatMap((id) => shift.get(id) ?? [])]);
    if (st.call?.length || st.enemies.some((e) => e.deck === 'call')) note({ what: 'call' });
    if (st.enemies.some((e) => !['enemy', 'shift', 'call'].includes(e.deck))) note({ what: 'change' });
    if (st.turn) note({ what: 'turns', n: st.turn });
    // every bar read together with the others of the wave: a passive may cover the whole side
    const most = Math.max(1, ...bars.map((b) => b.length)), read = Array.from({ length: first.length ? most : 0 }, (_, k) => {
      const stage: RawStage = { wave: st.wave, enemyFieldPosCount: first.length, enemies: bars.map((b, i) => ({ ...b[Math.min(k, b.length - 1)]!, deck: 'enemy', deckId: i + 1 })) };
      const warn: string[] = [], q = questFromAtlas({ stages: [stage] }, warn);
      for (const text of warn) note({ what: 'passive', text });
      return q.waves[0]!;
    });
    const slots = Math.max(1, st.enemyFieldPosCount ?? 3), field = Array.from({ length: slots }, () => -1), reserve: number[] = [], closed = new Set(st.NoEntryIds ?? []);
    first.forEach((e, i) => { if (e.deckId >= 1 && e.deckId <= slots && field[e.deckId - 1]! < 0) field[e.deckId - 1] = i; else reserve.push(i); });
    const order = st.originalScript?.enemyEntryOrder, at = field.map((_, i) => i).filter((i) => !closed.has(i + 1));
    return {
      foes: bars.map((b, i) => ({ bars: b.map((e, k) => barOf(e, read[k]![i]!)), ...(first[i]!.enemyScript?.leader && { leader: true as const }) })),
      field, reserve, refill: order ? at.sort((a, b) => (order[a] ?? a) - (order[b] ?? b) || a - b) : at,
      immediate: raw.flags?.includes('enemyImmediateAppear') ?? false, acts: st.enemyActCount ?? 3,
    };
  });
  if (!waves.length) missing.push('no battle in this phase');
  if (missing.length) throw new UnsupportedQuestError(missing);
  if (raw.extraDetail?.aiNpc || raw.extraDetail?.aiMultiNpc) note({ what: 'guest' });
  if (raw.aiMissing) note({ what: 'ai' });
  return { waves, fieldTraits: fieldTraitsOf(raw), eventId: raw.eventId ?? 0, notes };
}

export { hpAt };
const ceHp = (ce: CompactCE, lv: number): number => {
  if (!ce.hp) return 0;
  const n = ce.atkGrowth.length;
  return Math.floor(ce.hp[0] + (ce.hp[1] - ce.hp[0]) * (n > 1 ? (lv - 1) / (n - 1) : 1));
};
/** The HP a member starts with. HP fous are not in the roster: not counted. */
export const memberHp = (m: TeamMember): number => (m.hp ?? hpAt(m.svt, m.lv)) + (m.ce ? ceHp(m.ce, m.ceLv) : 0);
