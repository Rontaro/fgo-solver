import type { Constants, Guard } from '../data/types';
import { canNp, canSkill, type BattleState, type Unit } from '../engine/state';
import type { StoryBar, StoryNp } from '../engine/story';

/*
 * The enemy NP that is about to come: the search (solver/story.ts) plays one turn at a time, and
 * without this it spends an invincible on ordinary attacks the turn before the one that matters.
 */

export interface Kept { hp: number; max: number; guards: readonly { kind: Guard['kind']; value: number; turns: number; count: number }[] }
/** An enemy standing, its charge and how much its ATK is changed (permille). */
export interface Charging { bar: StoryBar; charge: number; /** turns it has had */ acted: number; atkMod: number }

/** ATK x this x class x attribute is the damage of an attack (Atlas attackRate 230). */
const RATE = 0.23;
export function plainHit(b: StoryBar, u: Unit, constants: Constants, atkMod: number): number {
  const rel = constants.classRel[b.enemy.className]?.[u.svt.className] ?? 1000, attr = constants.attrRel[b.enemy.attribute]?.[u.svt.attribute] ?? 1000, cls = constants.classAtk[b.enemy.className] ?? 1000;
  return b.atk * RATE * (rel / 1000) * (attr / 1000) * (cls / 1000) * Math.max(0, 1 + atkMod / 1000);
}

/** Its charge after the skills that bring the NP nearer: taken as used as soon as they are ready, before it decides whether to fire. */
export const hastened = (b: StoryBar, charge: number, acted: number): number => (b.charge > 0 ? (b.haste ?? []).reduce((c, h) => (acted % h.every === 0 ? Math.min(b.charge, c + h.by) : c), charge) : charge);

const AHEAD = 2;
/** In how many enemy turns the NP comes (1 = the next one), up to AHEAD. */
function npDue({ bar, charge, acted }: Charging): number {
  let c = charge;
  for (let n = 1; n <= AHEAD; n++) { c = hastened(bar, c, acted + n - 1); if (c >= bar.charge) return n; c++; }
  return AHEAD + 1;
}
const SAVES = new Set<Guard['kind']>(['invincible', 'evade', 'guts', 'gutsRatio']);
/** Whether a protection stops this NP: not when it takes the buffs off first, or goes through it. */
const saves = (g: Pick<Guard, 'kind' | 'count'>, np: StoryNp) => SAVES.has(g.kind) && g.count !== 0 && !np.before && !np.through?.[g.kind as 'evade' | 'invincible'];

/** Who can still be saved by a skill or NP that will be ready in `due` of our turns. */
function coverable(s: BattleState, bodies: Readonly<Record<string, Kept>>, due: number, foe: StoryNp): { all: boolean; self: Set<string>; one: number } {
  const self = new Set<string>();
  let all = false, one = 0;
  const count = (gs: readonly Guard[] | undefined, key: string) => {
    const g = gs?.filter((x) => saves(x, foe)) ?? [];
    if (g.some((x) => x.target === 'ptAll')) all = true;
    else if (g.some((x) => x.target === 'ptOne')) one++;
    else if (g.some((x) => x.target === 'self')) self.add(key);
  };
  for (const u of s.front) {
    if (!u || !(bodies[u.key]!.hp > 0)) continue;
    // a cooldown goes down by one before each of our turns
    if (canSkill(u)) for (const k of u.svt.skills) if (u.cd[k.num - 1]! <= due && !k.unsupported?.length && !k.lastTurnOnly?.length) count(k.guard, u.key);
    const np = u.svt.np ?? u.svt.supportNp;
    if (np && u.gauge >= 10000 && canNp(u) && !np.unsupported?.length) count(np.guard, u.key);
  }
  return { all, self, one };
}

/**
 * Servants (as a number, 1 each) the next enemy NPs would take with nothing left to stop them, nearer ones more.
 * bodies: after the enemies' turn.
 */
export function npThreat(foes: readonly Charging[], s: BattleState, bodies: Readonly<Record<string, Kept>>, constants: Constants): number {
  let n = 0;
  for (const f of foes) {
    const { bar, atkMod } = f;
    if (!bar.np || bar.charge <= 0) continue;
    const due = npDue(f);
    if (due > AHEAD) continue;
    const ready = coverable(s, bodies, due, bar.np);
    if (ready.all) continue;
    const lost = s.front.flatMap((u) => {
      const b = u && bodies[u.key];
      if (!u || !b || b.hp <= 0 || ready.self.has(u.key) || b.guards.some((g) => saves(g, bar.np!) && (g.turns < 0 || g.turns >= due))) return [];
      const def = bar.np!.before || bar.np!.through?.def ? 0 : b.guards.reduce((x, g) => x + (g.kind === 'defUp' && (g.turns < 0 || g.turns >= due) ? g.value : 0), 0) / 1000;
      return [Math.min(1, plainHit(bar, u, constants, atkMod) * (bar.np!.mult / 1000) * Math.max(0, 1 - def) / b.hp)];
    }).sort((a, b) => b - a);
    // one at a time: the worst off is covered first
    const open = lost.slice(ready.one).reduce((a, b) => a + b, 0);
    n += (bar.np.aoe ? open : open / Math.max(1, lost.length)) / due;
  }
  return n;
}
