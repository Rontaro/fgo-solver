import { inCostume } from '../data/costumes';
import { DEFAULT_FORM, inForm, type FormName } from '../data/forms';
import { getSettings } from '../app/settings';
import type { CompactCE, CompactMC, CompactServant } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { OwnedServant } from '../roster/types';
import type { Step } from '../solver/solve';
import type { RawQuest } from '../engine/quest';
import type { Messages } from '../i18n';

const clampLv = (svt: CompactServant, lv: number) => Math.max(1, Math.min(lv, svt.atkGrowth.length));

export interface CeChoice { ce: CompactCE | null; lv: number; mlb: boolean }
const NO_CE: CeChoice = { ce: null, lv: 1, mlb: false };

export function ownedToMember(o: OwnedServant, svt0: CompactServant, key: string, ce: CeChoice = NO_CE, form?: FormName, look?: number): TeamMember {
  // A servant with forms starts in the chosen form (default DEFAULT_FORM);
  // a locked one (Aoko) always in its top-level form.
  const worn = inCostume(svt0, look), svt = worn.forms && !worn.formLocked ? inForm(worn, form ?? DEFAULT_FORM) : worn;
  return {
    svt, lv: clampLv(svt, o.lv), npLv: o.npLv, skillLv: o.skillLv,
    append2Lv: Math.min(o.append2Lv, svt.append2.length), fou: o.fou,
    ...(svt.append3 && o.append3Lv && { append3Lv: o.append3Lv }),
    ...(svt.append5 && o.append5Lv && { append5Lv: o.append5Lv }),
    ...(o.grand && { grand: true as const }), ...(o.bond5 && svt.points?.bond && { bond5: true as const }), ...(o.score && { score: o.score }),
    ce: ce.ce, ceLv: ce.ce ? Math.min(ce.lv, ce.ce.atkGrowth.length) : 1, ceMlb: ce.mlb, key,
    ...(look !== undefined && svt.looks?.some((l) => l.ids.includes(look)) && { look }),
    // The friend's, by its key (s, p or l and a number: SolverPage), in the saved teams too.
    ...(/^[spl]\d/.test(key) && { support: true as const }),
  };
}

/** A support at lv 90, NP1, skills 10/10/10, fou 1000. */
/** A friend support, with the stats of the Settings page (getSettings().support). */
export function supportMember(svt: CompactServant, key: string, ce: CeChoice = NO_CE, form?: FormName, look?: number): TeamMember {
  const d = getSettings().support;
  const lv = Math.min(d.lv, svt.atkGrowth.length);
  return ownedToMember({ collectionNo: svt.collectionNo, lv, npLv: d.npLv, skillLv: [...d.skillLv], append2Lv: 0, fou: d.fou }, svt, key, ce, form, look);
}

/** Who a friend may lend: every servant the solver can use, none left out however many there are. */
export const friendPool = (servants: Iterable<CompactServant>): TeamMember[] =>
  [...servants].filter((s) => !s.unsupported.length).map((s) => supportMember(s, `p${s.collectionNo}`));

/** The Mystic Code to start with: the user's choice (settings), else Decisive Battle, else the Combat Uniform. */
export function defaultMc(mcs: CompactMC[], chosen: number | null = getSettings().mcId): CompactMC | undefined {
  return mcs.find((m) => m.id === chosen) ?? mcs.find((m) => m.id === 210) ?? mcs.find((m) => m.id === 20) ?? mcs[0];
}

/** Whether something of it that matters to a 3T is not computed: taking debuffs off the party never decides one. */
export const mcPartial = (m: CompactMC) => m.unsupported.some((u) => u !== 'func:subState');
/** The other codes with Order Change: where one finds nothing, the buffs of another may do. */
export const otherSwapMcs = (mcs: readonly CompactMC[], tried: readonly number[]): CompactMC[] =>
  mcs.filter((m) => !tried.includes(m.id) && !mcPartial(m) && m.skills.some((k) => k.effects.some((e) => e.kind === 'orderChange')));

/** One rendered step of a turn; unit keys refer to TeamMember.key. */
export type TurnItem = {
  /** Only for servants the party has more than once: where each of them stands when the step comes, "1" to "3" from the left or "B1" to "B3". */
  pos?: Record<string, string>;
} & (
  | { kind: 'skill'; unit: string | undefined; num: number; target?: string; opt?: true; pick?: string }
  | { kind: 'mc'; num: number; name?: string; target?: string }
  | { kind: 'swap'; out: string | undefined; inn: string | undefined }
  | { kind: 'np'; unit: string | undefined }
  /** The turn's enemy target: a field slot (0-based, FGA t1..t3), once per turn, before the NPs. */
  | { kind: 'target'; slot: number }
);

/** Steps per turn, resolving order changes to the units swapped. front/back are the starting unit keys, `who` tells which servant a key is. */
export function describeTurns(turns: Step[][], front: (string | null)[], back: (string | null)[], mc: CompactMC | undefined,
  who: (key: string) => number | undefined = () => undefined): TurnItem[][] {
  const f = front.slice(), b = back.slice();
  const party = [...front, ...back].flatMap((k) => (k ? [{ k, no: who(k) }] : []));
  const twins = party.filter((x) => x.no !== undefined && party.some((y) => y !== x && y.no === x.no)).map((x) => x.k);
  const place = (k: string) => { const i = f.indexOf(k); return i >= 0 ? `${i + 1}` : `B${b.indexOf(k) + 1}`; };
  return turns.map((steps) => steps.flatMap((s) => {
    // One of the back line that acts has taken the place of a servant who left the field: which one is not known here.
    const entered = (k: string) => (k === s.unit || k === s.target) && b.includes(k);
    const pos = twins.length ? { pos: Object.fromEntries(twins.filter((k) => !entered(k)).map((k) => [k, place(k)])) } : {};
    return items(s).map((it) => ({ ...it, ...pos }));
  }));
  function items(s: Step): TurnItem[] {
    // The engine records the turn's single enemy target on the turn's first NP step.
    if (s.kind === 'np') return s.targetIndex !== undefined
      ? [{ kind: 'target', slot: s.targetIndex }, { kind: 'np', unit: s.unit }] : [{ kind: 'np', unit: s.unit }];
    return [...(s.aim !== undefined ? [{ kind: 'target' as const, slot: s.aim }] : []), one(s)];
  }
  function one(s: Step): TurnItem {
    if (s.kind === 'skill') return { kind: 'skill', unit: s.unit, num: s.num ?? 1, ...(s.target && { target: s.target }), ...(s.opt && { opt: true as const }), ...(s.pick !== undefined && { pick: s.pick }) };
    if (s.who) return { kind: 'swap', out: s.who[0], inn: s.who[1] };
    if (s.swap) {
      const [i, j] = s.swap;
      const out = f[i], inn = b[j];
      f[i] = inn; b[j] = out;
      return { kind: 'swap', out: out ?? undefined, inn: inn ?? undefined };
    }
    const name = (mc?.skills[(s.num ?? 1) - 1] as { name?: string } | undefined)?.name;
    return { kind: 'mc', num: s.num ?? 1, ...(name && { name }), ...(s.target && { target: s.target }) };
  }
}

/**
 * Enemy name in each field slot at the start of each wave (wave order): a
 * wave has enemyFieldPosCount slots (default 3) and the enemy with deckId d
 * starts in slot d - 1, as in the engine's layout. undefined = slot not
 * trivially known (empty at wave start, filled later by a reinforcement).
 */
export function slotEnemyNames(raw: RawQuest): (string | undefined)[][] {
  return [...raw.stages].sort((a, b) => a.wave - b.wave).map((st) => {
    const slots = st.enemyFieldPosCount ?? 3;
    const enemies = st.enemies.filter((e) => e.deck === 'enemy');
    return Array.from({ length: slots }, (_, i) => enemies.find((e) => e.deckId === i + 1)?.name);
  });
}

/** One line per turn, e.g. "T1: A S1 → B · MC 2 · NP A". front/back are the starting unit keys. */
export function formatTurns(turns: Step[][], front: (string | null)[], back: (string | null)[],
  nameOf: (key: string | undefined) => string, mc: CompactMC | undefined, msg: Messages['turns'], who?: (key: string) => number | undefined): string[] {
  return describeTurns(turns, front, back, mc, who).map((items, t) => `T${t + 1}: ` + items.map((s) => {
    const name = (k: string | undefined) => nameOf(k) + (k && s.pos?.[k] ? ` (${s.pos[k]})` : '');
    const to = 'target' in s && s.target ? ` → ${name(s.target)}` : '';
    if (s.kind === 'np') return `NP ${name(s.unit)}`;
    if (s.kind === 'target') return msg.target(s.slot + 1);
    if (s.kind === 'skill') return `${name(s.unit)} S${s.num}${s.opt ? ` ${msg.starOptShort}` : ''}${s.pick !== undefined ? ` (${msg.npType(s.pick)})` : ''}${to}`;
    if (s.kind === 'swap') return `${msg.orderChange}: ${name(s.out)} ↔ ${name(s.inn)}`;
    return `${s.name ?? `MC ${s.num}`}${to}`;
  }).join(' · '));
}
