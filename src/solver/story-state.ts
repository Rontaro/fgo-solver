import { guardValue } from '../data/guard';
import type { CompactMC, Constants, Guard } from '../data/types';
import { memberHp, type StoryBar, type StoryQuest } from '../engine/story';
import type { Risk } from '../engine/enemy-turn';
import type { Dot } from '../engine/dots';
import { endTurn, initBattle, nextWave, type BattleState, type Enemy, type EnemyDebuff, type Quest, type TeamMember, type Unit, type WaveLayout } from '../engine/state';
import { given, startCrits, type Crits } from './hold';
import { stepBattle, type Step } from './solve';

/* Long battles (see story.ts): where a battle stands, and what our skills do for the party's HP. */

export interface Active { kind: Guard['kind']; value: number; turns: number; count: number }
export interface Body { hp: number; max: number; guards: readonly Active[] }
export interface Foe { bar: number; hp: number; charge: number; /** turns it has had with this bar */ acted: number; down: readonly { value: number; turns: number }[]; /** what we put on it, with the turns left */ debuffs?: readonly EnemyDebuff[]; dots?: readonly Dot[] }
export type Bodies = Readonly<Record<string, Body>>;
export interface State { s: BattleState; bodies: Bodies; foes: readonly Foe[]; wave: number; /** enemies still to come in, when they wait for the next turn */ reserve: readonly number[]; turns: readonly StoryTurn[]; deaths: number; /** critical damage ups, until the turn (0-based) they last */ crits: Crits }

export interface FoeView { name: string; bar: number; bars: number; hp: number; max: number }
export interface StoryTurn {
  wave: number; steps: Step[];
  /** The enemy the cards (and single-target NPs) go to first, when there is a choice; big: it is the one with more HP. */ focus?: string; big: boolean;
  /** Enemies on the field as the turn starts, and what is left of them after our attacks. */ foes: FoeView[]; left: FoeView[];
  /** Average damage of the face cards, and how many of them are played. */ cards: number; played: number;
  /** Bars broken this turn, by enemy name. */ breaks: string[];
  /** After the enemies' turn: HP of everybody on the field, by member key; absent when nobody is left to attack. */ party?: { key: string; hp: number; max: number }[];
  /** Enemies whose NP is due this turn. */ nps: string[];
  /** Members who fall on average; who would if everything went at them. */ deaths: string[]; atRisk: string[];
}
export interface StorySolution { turns: StoryTurn[]; deaths: number; /** lowest share of HP anybody is left with (0..1) */ lowest: number; /** turns with somebody at risk */ risky: number }
export interface StoryResult { solutions: StorySolution[]; /** how far the best line went, whoever plays: 0 = won, below = what is left to do */ reach: number; /** without a win: how far the best line went */ far?: { wave: number; foes: FoeView[]; turns: StoryTurn[]; wiped: boolean }; risks: Risk[]; ms: number }

export const barOf = (q: StoryQuest, st: Pick<State, 'wave' | 'foes'>, i: number): StoryBar => q.waves[st.wave]!.foes[i]!.bars[st.foes[i]!.bar]!;
export const moreBars = (q: StoryQuest, wave: number, f: Foe, i: number) => f.bar < q.waves[wave]!.foes[i]!.bars.length - 1;
/** What is left at the end of the enemies' turn of something that lasts its turns. */
export const later = <T extends { readonly turns?: number }>(xs: readonly T[] | undefined): T[] => (xs ?? []).flatMap((x) => (x.turns === undefined || (x.turns >= 0 && x.turns <= 1) ? [] : [x.turns < 0 ? x : { ...x, turns: x.turns - 1 }]));
export const tick = (gs: readonly Active[]): Active[] => gs.flatMap((g) => (g.turns < 0 ? [g] : g.turns > 1 ? [{ ...g, turns: g.turns - 1 }] : []));

function guardOn(b: Body, g: Guard, value: number): Body {
  if (b.hp <= 0 || value <= 0) return b;
  if (g.kind === 'heal') return { ...b, hp: Math.min(b.max, b.hp + value) };
  if (g.kind === 'healPer') return { ...b, hp: Math.min(b.max, b.hp + Math.floor(b.max * value / 1000)) };
  if (g.kind === 'maxHp') return { ...b, max: b.max + value, hp: b.hp + value };
  return { ...b, guards: [...b.guards, { kind: g.kind, value, turns: g.turns, count: g.count }] };
}

/** What a skill or NP does to keep the party alive (and to the enemies' ATK). */
export function applyGuards(st: { bodies: Bodies; foes: readonly Foe[] }, s: BattleState, guards: readonly Guard[] | undefined, lv: number, caster: string | null, target?: string, bars: readonly StoryBar[] = []): { bodies: Bodies; foes: readonly Foe[] } {
  let { bodies, foes } = st;
  if (!guards?.length) return { bodies, foes };
  const front = s.front.flatMap((u) => (u ? [u.key] : []));
  for (const g of guards) {
    const value = guardValue(g, lv);
    if (g.kind === 'atkDown' || g.kind === 'delay') {
      const living = s.field.filter((ei) => ei >= 0 && s.enemies[ei]!.hp > 0), hit = g.target === 'enemyAll' ? living : living.length === 1 ? living : [];
      if (g.kind === 'delay') foes = foes.map((f, i) => (hit.includes(i) && !bars[i]?.noDelay ? { ...f, charge: Math.max(0, f.charge - value) } : f));
      else foes = foes.map((f, i) => (hit.includes(i) && !s.enemies[i]!.noDebuff ? { ...f, down: [...f.down, { value, turns: g.turns }] } : f));
      continue;
    }
    const on = g.target === 'ptAll' ? front : g.target === 'self' ? (caster ? [caster] : []) : g.target === 'ptOther' ? front.filter((k) => k !== caster) : g.target === 'ptOne' && target ? [target] : [];
    if (on.length) bodies = { ...bodies, ...Object.fromEntries(on.map((k) => [k, guardOn(bodies[k]!, g, value)])) };
  }
  return { bodies, foes };
}

const lvOf = (st: State, step: Step, mcLv: number): number => (step.kind === 'mc' ? mcLv : st.s.front.find((x) => x?.key === step.unit)!.skillLv[step.num! - 1]!) - 1;

/** One of our moves, with what it does for our HP. null: it cannot be made. */
export function move(q: StoryQuest, st: State, step: Step, mc: CompactMC, mcLv: number): State | null {
  let s: BattleState | string;
  try { s = stepBattle(st.s, step, mc, mcLv); } catch { return null; }
  if (typeof s === 'string') return null;
  const u = step.unit ? st.s.front.find((x) => x?.key === step.unit) : null;
  const guards = step.kind === 'mc' ? mc.skills[step.num! - 1]?.guard : step.kind === 'skill' ? u?.svt.skills.find((k) => k.num === step.num)?.guard : (u?.svt.np ?? u?.svt.supportNp)?.guard;
  const lv = step.kind === 'mc' ? mcLv - 1 : step.kind === 'skill' ? u!.skillLv[step.num! - 1]! - 1 : u!.npLv - 1;
  const k = step.kind === 'mc' ? mc.skills[step.num! - 1] : step.kind === 'skill' ? u?.svt.skills.find((x) => x.num === step.num) : undefined, front = st.s.front.flatMap((x) => (x ? [x] : []));
  const crits = k?.crit?.length ? [...st.crits, ...k.crit.flatMap((c) => given(c, lvOf(st, step, mcLv), st.turns.length, step.unit, step.target, front))] : st.crits;
  return { ...st, s, crits, ...applyGuards(st, s, guards, lv, step.unit ?? null, step.target, st.foes.map((_, i) => barOf(q, st, i))) };
}

export interface Played { st: State; turn: StoryTurn; won: boolean; waveOver: boolean; foes: readonly Foe[] }

const enemyNow = (b: StoryBar, f: Foe): Enemy => {
  const ours = { ...(f.debuffs?.length && { debuffs: f.debuffs }), ...(f.dots?.length && { dots: f.dots }) };
  if (!f.acted) return { ...b.enemy, hp: f.hp, ...ours };
  const defUp = (b.enemy.defUp ?? 0) + b.after.defUp, dmgCut = (b.enemy.dmgCut ?? 0) + b.after.dmgCut;
  return { ...b.enemy, hp: f.hp, ...(defUp > 0 && { defUp }), ...(dmgCut > 0 && { dmgCut }), ...ours };
};
export const newWave = (q: StoryQuest, w: number): Foe[] => q.waves[w]!.foes.map((f) => ({ bar: 0, hp: f.bars[0]!.enemy.hp, charge: 0, acted: 0, down: [] }));
/** Empty places taken by who is waiting. */
function enter(field: readonly number[], reserve: readonly number[], foes: readonly Foe[], refill: readonly number[]): { field: number[]; reserve: number[] } {
  const f = field.slice(), r = reserve.slice();
  for (const slot of refill) if (r.length && (f[slot]! < 0 || foes[f[slot]!]!.hp <= 0)) f[slot] = r.shift()!;
  return { field: f, reserve: r };
}

/** The next turn of our side, or null when everybody has fallen. */
export function advance(q: StoryQuest, p: Played, constants: Constants): State | null {
  const st = p.st, dead = (u: Unit | null) => !u || st.bodies[u.key]!.hp <= 0;
  const ended = endTurn({ ...st.s, reserve: [], enemies: st.s.enemies.map((e) => ({ ...e, hp: 0 })) });
  const s = { ...ended, front: ended.front.map((u) => (dead(u) ? null : u)) };
  if (s.front.every((u) => !u) && !s.back.length) return null;
  const w = p.waveOver ? st.wave + 1 : st.wave, wave = q.waves[w]!, foes = p.waveOver ? newWave(q, w) : p.foes;
  // a new wave starts as it is: who waits comes in from its second turn
  const at = p.waveOver ? { field: wave.field, reserve: wave.reserve } : enter(st.s.field, wave.immediate ? st.s.reserve : st.reserve, foes, wave.refill);
  const enemies = wave.foes.map((f, i) => enemyNow(f.bars[foes[i]!.bar]!, foes[i]!));
  const lay: WaveLayout = { field: at.field, reserve: wave.immediate ? at.reserve : [], refill: wave.refill, retarget: wave.foes.map((_, i) => i) };
  const waves: (readonly Enemy[])[] = [], layouts: WaveLayout[] = [];
  waves[s.wave + 1] = enemies; layouts[s.wave + 1] = lay;
  return { ...st, s: nextWave(s, { waves, layouts }, constants), foes, wave: w, reserve: at.reserve, turns: [...st.turns, p.turn], crits: st.crits.filter((c) => c.until > st.turns.length) };
}

export function startStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants): State {
  const wave = q.waves[0]!, foes = newWave(q, 0), at = enter(wave.field, wave.reserve, foes, wave.refill);
  const quest: Quest = { waves: [wave.foes.map((f) => f.bars[0]!.enemy)], layouts: [{ field: at.field, reserve: wave.immediate ? at.reserve : [], refill: wave.refill, retarget: wave.foes.map((_, i) => i) }], fieldTraits: q.fieldTraits, eventId: q.eventId };
  // never "the last turn": skills that need it have effects we cannot follow
  const s = { ...initBattle(team, mc, mcLv, quest, constants), lastWave: Number.MAX_SAFE_INTEGER, noDots: true as const };
  let bodies: Bodies = Object.fromEntries(team.map((m) => { const hp = memberHp(m); return [m.key, { hp, max: hp, guards: [] }]; }));
  for (const m of team) bodies = applyGuards({ bodies, foes }, s, (m.ceMlb ? m.ce?.guardMlb : m.ce?.guard)?.filter((g) => g.target === 'self' || s.front.some((u) => u?.key === m.key)), 0, m.key).bodies;
  return { s, bodies, foes, wave: 0, reserve: at.reserve, turns: [], deaths: 0, crits: startCrits(s, team) };
}
