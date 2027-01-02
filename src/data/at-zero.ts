/**
 * Aozaki Touko S3 (2748650): takes 20% NP from her, for NP damage up when it was all there; then at 0% she can fire her NP
 * anyway this turn (and gains no NP until she does), or with something left she gives the others 30% and goes to 0%.
 */
import type { Effect, LevelVal, Skill } from './types';

/** The skill in the effects it can have, as the searches see it (at 0% her NP is ready: a charge of 100%), and what it takes (Skill.atZero). */
export function atZeroOf(s: any): Pick<Skill, 'effects' | 'atZero'> | null {
  const fs = (s.functions as any[]).filter((f) => f.funcTargetTeam !== 'enemy'), one = (p: (f: any) => boolean) => fs.find(p), type = (t: string) => one((f) => f.buffs?.[0]?.type === t);
  const loss = fs.filter((f) => f.funcType === 'lossNp' && f.funcTargetType === 'self'), takes = loss[0]?.svals[0]?.Value;
  const dmg = one((f) => f.buffs?.[0]?.type === 'upNpdamage' && f.svals[0].TriggeredFuncPosition === 2), give = one((f) => f.funcType === 'gainNp' && f.funcTargetType === 'ptOther');
  const ranges = loss.map((f) => f.svals[0].TriggeredTargetNpRange).join();
  if (!dmg || !give || !type('bufftype252') || !type('limitMaxNp') || !one((f) => f.funcType === 'setNp' && f.svals.every((v: any) => v.Value === 0))
    || loss.length !== 2 || ranges !== `<=${takes / 100 - 1},${takes / 100}<=` || !loss.every((f) => f.svals.every((v: any) => v.Value === takes))) return null;
  const lv = (f: any): LevelVal[] => f.svals.map((v: any) => ({ value: v.Value, turns: v.Turn ?? -1, count: v.Count ?? -1 }));
  const fx: Effect[] = [
    { kind: 'npDmgUp', target: 'self', lv: lv(dmg), buffTraits: [3030] },
    { kind: 'gainNp', target: 'self', lv: lv(give).map((v) => ({ ...v, value: 10_000 })) },
    { kind: 'gainNp', target: 'ptOther', lv: lv(give) },
  ];
  return { effects: fx, atZero: takes };
}
