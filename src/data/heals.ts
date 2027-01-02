/**
 * NP gained every time one is healed (Indra, Atlas functionedFunction 970722: +10% when he gets a heal or maximum HP up,
 * not from regeneration nor CEs; his S1 970723: another 10% for a turn). He holds a mark (HEALED, HEALED_NOW); the skills
 * and NPs that heal say how many times (Healing), and become an NP charge for him only in a party that has him (engine/heals.ts).
 */
import type { Effect, TargetKind } from './types';

/** Traits of ours for the two marks: the passive's and the skill's. */
export const HEALED = 990600, HEALED_NOW = 990601;
/** Trait of a maximum HP up (buffMaxHpUp), counted by Habetrot S3 (+10% NP damage for each on her, 5 at most): a buff to us only in a party with who counts it. */
export const MORE_HP = 3043;
/** What one heal gives (gainNp of both skills). */
export const HEAL_GAIN = 1000;
/** The heals and maximum HP up in a skill or NP: how many, by target. */
export interface Healing { target: TargetKind; times: number }

const IS_HEAL = new Set([2984, 2985]), TARGETS: Record<string, TargetKind> = { self: 'self', ptOne: 'ptOne', ptAll: 'ptAll', ptOther: 'ptOther' };
const sets = (f: any): any[][] => ['svals', 'svals2', 'svals3', 'svals4', 'svals5'].flatMap((k) => (f[k] ? [f[k]] : []));

/** The heals in these functions that always work: a later turn's (a trigger), a chance or a condition is not counted. */
export function healsOf(functions: readonly any[]): Healing[] {
  const out: Healing[] = [];
  for (const f of functions) {
    const target = TARGETS[f.funcTargetType], type = f.buffs?.[0]?.type;
    if (!target || f.funcTargetTeam === 'enemy' || !['gainHp', 'gainHpPer', 'addState', 'addStateShort'].includes(f.funcType) || (type && type !== 'addMaxhp')) continue;
    if (!(f.script?.funcIndividuality ?? []).some((t: any) => IS_HEAL.has(t.id)) || (f.functvals ?? []).length || (f.funcquestTvals ?? []).length) continue;
    if (!sets(f).flat().every((v) => v.Value > 0 && (v.Rate ?? 1000) >= 1000 && Object.keys(v).every((k) => ['Rate', 'Value', 'Turn', 'Count', 'HideMiss', 'HideNoEffect'].includes(k)))) continue;
    const same = out.find((h) => h.target === target);
    if (same) same.times++; else out.push({ target, times: 1 });
  }
  return out;
}

/** The mark of who gains NP when healed, from its buff; null = something else. */
export function healedMark(f: any, skillOf?: (id: number) => any): Effect | null {
  const b = f.buffs?.[0];
  if (b?.type !== 'functionedFunction' || f.funcTargetTeam === 'enemy' || f.funcTargetType !== 'self' || !(f.svals ?? []).length) return null;
  if (!f.svals.every((v: any) => (v.Rate ?? 1000) >= 1000 && (v.Count ?? -1) < 0 && v.Turn === f.svals[0].Turn && v.TargetFunctionIndividuality?.join() === '2984,2985' && v.TargetBuffIndividuality?.join() === '2986')) return null;
  const gives = (v: any) => { const g = (skillOf?.(v.Value)?.functions ?? []).filter((x: any) => x.funcTargetTeam !== 'enemy'); return g.length === 1 && g[0].funcType === 'gainNp' && g[0].funcTargetType === 'self' && g[0].svals[(v.Value2 ?? 1) - 1]?.Value >= HEAL_GAIN; };
  if (!f.svals.every(gives)) return null;
  const turns = f.svals[0].Turn ?? -1;
  return { kind: 'mark', target: 'self', lv: f.svals.map(() => ({ value: 1, turns, count: -1 })), buffTraits: [turns < 0 ? HEALED : HEALED_NOW] };
}
