/* What skills and NPs do to our HP, read from Atlas, for the buffs that ask for little of it (engine/low-hp.ts). */
import type { CompactServant, Effect, HpChange } from './types';

const TARGETS: Record<string, HpChange['target']> = { self: 'self', ptOne: 'ptOne', ptAll: 'ptAll', ptOther: 'ptOther', ptFull: 'ptAll', ptOtherFull: 'ptOther', ptselectOneSub: 'ptAll' };
const heals = (f: any): boolean => typeof f?.funcType === 'string' && f.funcType.startsWith('gainHp');
const state = (f: any): string | undefined => (f?.funcType === 'addState' || f?.funcType === 'addStateShort' ? f.buffs?.[0]?.type : undefined);

/**
 * Losses only when they are certain and under no condition; heals whatever they ask for, and healing that goes on (a
 * state, or a skill another buff sets off) for everybody it may reach.
 */
export function hpChanges(functions: readonly any[], triggers?: ReadonlyMap<number, any>): HpChange[] {
  const out: HpChange[] = [];
  for (const f of functions ?? []) {
    const target = TARGETS[f.funcTargetType], svals: any[] = f.svals ?? [], t = state(f);
    if (f.funcTargetTeam === 'enemy' || !svals.length) continue;
    const inner: any[] = t && t.endsWith('Function') ? triggers?.get(svals[0].Value)?.functions ?? [] : [];
    const own = svals.map((v) => v.Value ?? 0), sure = svals.every((v) => Math.abs(v.Rate ?? 1000) >= 1000 && !('ActSet' in v) && !('ActSelectIndex' in v));
    if (t === 'addMaxhp' && target) out.push({ does: 'more', target, lv: own });
    if (heals(f)) out.push({ does: 'heal', target: target ?? 'ptAll', lv: [1] });
    else if (t === 'regainHp' || inner.some((g) => heals(g) || state(g) === 'regainHp')) out.push({ does: 'mend', target: inner.length ? 'ptAll' : target ?? 'ptAll', lv: [1] });
    else if ((f.funcType === 'lossHpSafe' || f.funcType === 'lossHp') && target && sure && (svals[0].Rate ?? 1000) > 0 && !f.functvals?.length && !f.funcquestTvals?.length && own.every((v) => v > 0)) out.push({ does: 'hurt', target, lv: own });
    else if (t === 'reduceHp' && target && sure && (svals[0].Rate ?? 1000) > 0 && !f.functvals?.length && !f.funcquestTvals?.length && own.every((v) => v > 0) && svals.every((v) => v.Turn === svals[0].Turn && !v.OnField)) out.push({ does: 'bleed', target, lv: own, wait: svals[0].Turn ?? -1 });
    // Guts, then its own death (Cú Chulainn (Caster) S3): back with what the guts gives.
    const guts = inner.find((g) => state(g) === 'guts');
    if (t === 'delayFunction' && target === 'self' && sure && guts && inner.some((g) => g.funcType === 'forceInstantDeath' && g.funcTargetType === 'self')) {
      out.push({ does: 'guts', target, lv: svals.map((v) => (guts.svals[(v.Value2 ?? 1) - 1] ?? guts.svals[0]).Value), wait: svals[0].Turn });
    }
  }
  return out;
}

/** A buff for low HP among them. */
export const asksLowHp = (es: readonly Effect[] | undefined): boolean => !!es?.some((e) => e.hpBelow !== undefined);
const known = new WeakMap<CompactServant, boolean>();
/** Somebody who gives a buff for low HP, or whose NP is stronger with it. */
export function hasLowHp(svt: CompactServant): boolean {
  let r = known.get(svt);
  if (r === undefined) known.set(svt, r = svt.skills.some((k) => asksLowHp(k.effects)) || !!svt.np?.low || asksLowHp(svt.np?.extra) || asksLowHp(svt.supportNp?.extra));
  return r;
}
