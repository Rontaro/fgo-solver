/**
 * Beni-Enma (Berserker): S1 serves a different dish at each use, to who is not full, and fills them (Atlas battle point
 * 705300: +2 of 4, 8 for a giant; her NP +4 for 5 turns). Its versions are in the servant's script (SkillRankUp); the
 * number of uses is the whole battle's. What she takes off when somebody attacks is not counted: fuller is worse.
 */
import type { Effect } from './types';

export const FULLNESS = 705300;
/** A trait of ours for the mark of her NP (addMaxBattlePoint): +4 on what one can eat. */
export const BIG_EATER = 990700;
export const MEALS_FULL = 4, MORE_ROOM = 4, GIANT = 2076;
const SVALS = ['svals', 'svals2', 'svals3', 'svals4', 'svals5'];
const sets = (f: any): any[] => SVALS.flatMap((k) => f[k] ?? []);

/** A function for who is at most so full (permille), without that condition. */
export function ifHungry(f: any): { f: any; fed: number } | null {
  const of = (v: any): number | null => { const r = v.TriggeredTargetBattlePointRateRange; const m = r?.length === 1 && r[0].battlePointId === FULLNESS && r[0].range?.length === 1 ? /^<=(\d+)$/.exec(r[0].range[0]) : null; return m ? Number(m[1]) : null; };
  const all = sets(f), fed = all.length ? of(all[0]) : null;
  if (fed === null || !all.every((v) => of(v) === fed)) return null;
  return { f: { ...f, ...Object.fromEntries(SVALS.filter((k) => f[k]).map((k) => [k, f[k].map(({ TriggeredTargetBattlePointRateRange: _, ...v }: any) => v)])) }, fed };
}

/** What fills or empties them, and the room her NP makes; null = something else. */
export function mealEffect(f: any): Effect | null {
  const all = sets(f), target = f.funcTargetType;
  if (!all.length || !all.every((v) => v.BattlePointId === FULLNESS && (v.Rate ?? 1000) >= 1000) || (target !== 'self' && target !== 'ptAll')) return null;
  const lv = (value: (v: any) => number) => f.svals.map((v: any) => ({ value: value(v), turns: v.Turn ?? -1, count: -1 }));
  if (f.funcType === 'addBattlePoint' || f.funcType === 'subBattlePoint') return { kind: 'feed', target, lv: lv((v) => (f.funcType === 'addBattlePoint' ? v.BattlePointValue : -v.BattlePointValue)) };
  return f.buffs?.[0]?.type === 'addMaxBattlePoint' && all.every((v) => v.Value === MORE_ROOM) ? { kind: 'mark', target, lv: lv(() => 1), buffTraits: [BIG_EATER] } : null;
}

/** The functions of one dish that always happen: of the very rare first one (5%) only what the usual one does too. */
export const dishOf = (functions: readonly any[]): any[] => functions
  .filter((f) => !(sets(f)[0]?.ActSet > 1) && f.buffs?.[0]?.type !== 'skillRankUp' && !(f.funcType === 'subState' && f.funcTargetType === 'ptFull') && !(f.buffs?.[0]?.type === 'addIndividuality' && sets(f).every((v) => v.Value === 0)))
  .map((f) => ({ ...f, ...Object.fromEntries(SVALS.filter((k) => f[k]).map((k) => [k, f[k].map(({ ActSet: _a, ActSetWeight: _w, ...v }: any) => v)])) }));
/** S1 by its functions. */
export const serves = (functions: readonly any[]): boolean => functions.some((f) => f.funcType === 'addBattlePoint' && f.funcTargetType === 'ptAll' && sets(f)[0]?.BattlePointId === FULLNESS);
