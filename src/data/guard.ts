import type { Guard, TargetKind } from './types.ts';

/*
 * What keeps our side alive: healing, defence, evade, invincible, guts, taunt.
 * A 3T never needs any of it (no enemy ever attacks), so compact.ts leaves it out of
 * the effects; long battles (solver/story.ts) read it from here. Everything is helpful,
 * so what is not understood, conditioned or not certain is left out: the safe side.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const BUFF: Record<string, Guard['kind']> = {
  invincible: 'invincible', specialInvincible: 'invincible', avoidance: 'evade', avoidanceAttackDeathDamage: 'guts',
  upDefence: 'defUp', subSelfdamage: 'dmgCut', regainHp: 'regen', addMaxhp: 'maxHp', guts: 'guts', gutsRatio: 'gutsRatio', upHate: 'taunt',
};
const FUNC: Record<string, Guard['kind']> = { gainHp: 'heal', gainHpPer: 'healPer' };
const TARGET: Record<string, TargetKind> = { self: 'self', ptOne: 'ptOne', ptAll: 'ptAll', ptFull: 'ptAll', ptOther: 'ptOther', ptOtherFull: 'ptOther', enemy: 'enemy', enemyAll: 'enemyAll' };

export function guardsOf(functions: readonly any[] | undefined): Guard[] {
  const out: Guard[] = [];
  for (const f of functions ?? []) {
    if (f.funcTargetTeam === 'enemy' || f.functvals?.length || f.funcquestTvals?.length || f.overWriteTvalsList?.length) continue;
    const target = TARGET[f.funcTargetType], b = f.buffs?.[0], state = f.funcType === 'addState' || f.funcType === 'addStateShort';
    if (!target) continue;
    const foe = target === 'enemy' || target === 'enemyAll';
    const kind = foe ? (state ? (b?.type === 'downAtk' ? 'atkDown' as const : undefined) : f.funcType === 'delayNpturn' ? 'delay' as const : undefined) : state ? BUFF[b?.type] : FUNC[f.funcType];
    if (!kind || (state && (b.ckSelfIndv?.length || b.ckOpIndv?.length || b.script?.INDIVIDUALITIE))) continue;
    // a chance (Rate below 100%, or a pick among sets), an event's own effect, one that needs the function before it: not counted
    const svals: any[] = f.svals ?? [], sure = (v: any) => (v.Rate ?? 1000) >= 1000 && !v.ActSet && v.ActSelectIndex === undefined && !v.EventId && !v.DependFuncId;
    const flag = kind === 'invincible' || kind === 'evade' || kind === 'taunt';
    const values = svals.map((v) => (sure(v) ? (b?.type === 'avoidanceAttackDeathDamage' ? 1 : flag ? 1 : v.Value ?? 0) : 0));
    if (!values.some((v) => v > 0)) continue;
    const same = values.every((v) => v === values[0]);
    const turns = Math.min(...svals.map((v) => v.Turn ?? -1)), count = Math.min(...svals.map((v) => v.Count ?? -1));
    out.push({ kind, target, values: same ? [values[0]!] : values, turns: state ? turns : 0, count: state ? count : -1 });
  }
  return out;
}

/** The guard's value at a level (0-based). */
export const guardValue = (g: Guard, lv: number): number => g.values[Math.min(lv, g.values.length - 1)] ?? 0;
