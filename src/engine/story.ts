import type { CompactCE, CompactServant } from '../data/types';
import { waveHolds, type Risk, type Standing, type Why } from './enemy-turn';
import { fieldTraitsOf, questFromAtlas, UnsupportedQuestError, type RawEnemy, type RawQuest, type RawStage } from './quest';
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

/** One HP bar: the enemy while it lasts. */
export interface StoryBar {
  name: string; enemy: Enemy; atk: number;
  /** Chance of a critical hit (permille), turns to its NP (0 = none), attacks a turn at most. */
  crit: number; charge: number; acts: number;
  /** NP: on everybody or on one, damage in permille with the card's own factor in. */
  np: { aoe: boolean; mult: number } | null;
  /** What its skills add to the charge of the NP, and every how many turns; the NP cannot be delayed. */
  haste?: { by: number; every: number }[]; noDelay?: true;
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

function barOf(e: RawEnemy, enemy: Enemy): StoryBar {
  const hold = waveHolds({ stages: [{ wave: 1, enemies: [{ ...e, deck: 'enemy', deckId: 1 }] }] })[0]!;
  const td = e.noblePhantasm?.noblePhantasm, hit = td?.functions.find((f) => f.funcType.startsWith('damageNp')), lv = (e.noblePhantasm?.noblePhantasmLv ?? 1) - 1;
  const skills = [e.skills?.skill1, e.skills?.skill2, e.skills?.skill3, ...(e.aiSkills ?? [])];
  const atkUp = skills.flatMap((s) => s?.functions ?? []).filter((f) => f.funcTargetTeam !== 'player' && OWN.has(f.funcTargetType) && f.funcType.startsWith('addState') && (f.buffs?.[0]?.type === 'upAtk' || f.buffs?.[0]?.type === 'upDamage'))
    .reduce((n, f) => n + Math.max(0, ...(f.svals ?? []).map((v) => v.Value ?? 0)), 0);
  const haste = skills.flatMap((s) => (s?.functions ?? []).filter((f) => f.funcType === 'hastenNpturn' && f.funcTargetTeam !== 'player' && OWN.has(f.funcTargetType))
    .map((f) => ({ by: Math.max(0, ...(f.svals ?? []).map((v) => v.Value ?? 0)), every: Math.max(1, Math.min(...(s!.coolDown ?? []), 99)) }))).filter((h) => h.by > 0);
  const noDelay = [...(e.classPassive?.classPassive ?? []), ...(e.classPassive?.addPassive ?? [])].some((s) => s.functions.some((f) => f.buffs?.some((b) => /DelayNpturn/.test(b.type))));
  return {
    ...(haste.length && { haste }), ...(noDelay && { noDelay: true as const }),
    name: e.name, enemy, atk: e.atk ?? 0, crit: e.criticalRate ?? 0, charge: e.chargeTurn ?? 0, acts: Math.max(1, e.ai?.maxActNum || 3),
    np: hit ? { aoe: hit.funcTargetType === 'enemyAll', mult: (hit.svals?.[Math.min(lv, (hit.svals?.length ?? 1) - 1)]?.Value ?? 0) * (CARD[String(td!.card)] ?? 1) } : null,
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

/** A servant's HP at a level: it grows along the same curve as its ATK. */
export function hpAt(svt: CompactServant, lv: number): number {
  const top = svt.hpMax ?? 10_000, low = svt.hpBase ?? Math.floor(top / 7), a0 = svt.atkGrowth[0] ?? 0, a1 = svt.atkMax ?? svt.atkGrowth.at(-1) ?? 0;
  return Math.floor(low + (top - low) * (a1 > a0 ? ((svt.atkGrowth[lv - 1] ?? a1) - a0) / (a1 - a0) : 1));
}
const ceHp = (ce: CompactCE, lv: number): number => {
  if (!ce.hp) return 0;
  const n = ce.atkGrowth.length;
  return Math.floor(ce.hp[0] + (ce.hp[1] - ce.hp[0]) * (n > 1 ? (lv - 1) / (n - 1) : 1));
};
/** The HP a member starts with. HP fous are not in the roster: not counted. */
export const memberHp = (m: TeamMember): number => (m.hp ?? hpAt(m.svt, m.lv)) + (m.ce ? ceHp(m.ce, m.ceLv) : 0);
