import { NumberInput } from '../app/NumberInput';
import { DEFAULT_FORM } from '../data/forms';
import { getSettings } from '../app/settings';
import { useMemo, useState } from 'react';
import type { CompactCE, CompactMC, CompactServant, Look } from '../data/types';
import type { OwnedCE, OwnedServant } from '../roster/types';
import { isDefaultOwned } from '../roster/defaults';
import { FaceIcon } from '../app/ServantIcon';
import { useT } from '../i18n';
import { CePicker, type CeValue } from './CePicker';
import { addRecent, availablePresets, loadRecent, oneSupport, partialParts, PRESET_SLOTS, saveRecent, takesSupport } from './picker';
import { Modal } from './Modal';
import { StatsEditor } from './StatsEditor';
import { statsOf, type SlotStats } from './slotStats';
import { ServantPicker, type PickerTab, type Tab } from './ServantPicker';
import type { Advice } from '../solver/recommend';
import { mcPartial } from './members';
import { npcFace, type Npc } from './npc';

export type SlotKind = 'empty' | 'roster' | 'support' | 'free' | 'supportAuto' | 'list';
export interface SlotState {
  kind: SlotKind; collectionNo: number | null; ceNo: number | null; ceLv: number; ceMlb: boolean;
  /** Starting form of a servant with forms (data/forms.ts); absent = DEFAULT_FORM. */
  form?: 'low' | 'high';
  /** The art it is shown in, when it gives traits (Look.ids, engine/looks.ts); absent = the best of its ascensions. */
  look?: number;
  /** kind 'list': the servants to try in this slot, one by one (roster or support). */
  list?: { tab: 'roster' | 'support'; no: number }[];
  /** Levels typed by hand (kind roster or support); absent = the roster's, or the support ones of Settings. */
  stats?: SlotStats;
  /** kind 'support': a servant the chosen quest lends (Npc.id), with its own levels and CE. */
  npc?: number;
}
/** The empty slots left to the solver: one friend, if there is none yet, and the user's own. */
export function autoFilled(slots: SlotState[]): SlotState[] {
  const at = slots.some(takesSupport) ? -1 : [2, 5, 4, 3, 1, 0].find((i) => slots[i]!.kind === 'empty');
  return slots.map((s, i) => (s.kind !== 'empty' ? s : { ...emptySlot(), kind: i === at ? 'supportAuto' : 'free' }));
}
export const emptySlot = (): SlotState => ({ kind: 'empty', collectionNo: null, ceNo: null, ceLv: 100, ceMlb: false });

/** "2nd or 3rd art", "Costume 1": what to look for in the game's own appearance menu. */
export function lookName(l: Look, all: readonly Look[], t: { lookArt: (n: string) => string; lookCostume: (n: number) => string }): string {
  if (l.costume) return `${t.lookCostume(all.filter((x) => x.costume).indexOf(l) + 1)}${l.name ? ` (${l.name})` : ''}`;
  return t.lookArt([...new Set(l.ids.map((i) => (i === 0 ? 1 : Math.max(2, i))))].join(' / '));
}

const inp = 'rounded border border-night-700 bg-night-800 px-2 py-1 text-sm';
const KIND_CLS: Record<SlotKind, string> = {
  empty: 'text-night-500', roster: 'text-gold-300', support: 'text-emerald-300', free: 'text-amber-300', supportAuto: 'text-amber-300', list: 'text-quick',
};

interface Props {
  /** Classes that can have a Grand servant in this region. */
  grandClasses?: readonly string[];
  slots: SlotState[]; setSlots: (s: SlotState[]) => void;
  servants: Map<number, CompactServant>; ces: CompactCE[]; mcs: CompactMC[]; owned: OwnedServant[];
  mcId: number | null; setMcId: (id: number) => void; maxS: number; setMaxS: (s: number) => void;
  /** Some slot is "Any": the run is an autocomplete. */
  isAuto: boolean; defaultMaxS: number;
  /** Saves the current team (Teams tab); absent = no button. */
  onSaveTeam?: () => void;
  /** Shares the current team as a link; absent = no button. */
  onShareTeam?: () => void;
  /** CEs of the roster: picking one takes its level and MLB. */
  ownedCes?: readonly OwnedCE[];
  /** CEs tied to the chosen quest (eventCesFor). */
  eventCes?: readonly CompactCE[];
  /** The servants the chosen quest lends, and whether only they may be the support; its own Mystic Code, if it gives one. */
  npcs?: readonly Npc[]; npcOnly?: boolean; questMc?: CompactMC | null;
  /** Who to pick for a slot on the chosen quest; absent = no quest chosen. */
  advise?: (slot: number, tab: Tab) => Advice | null;
}

type Picking = { slot: number; what: 'slot' | 'servant' | 'ce' | 'list' | 'stats'; /** Opened from the slot's own window: closing goes back there. */ back?: true };

export function TeamBuilder({ slots, setSlots, servants, ces, mcs, owned, mcId, setMcId, maxS, setMaxS, isAuto, defaultMaxS, onSaveTeam, onShareTeam, ownedCes = [], eventCes = [], grandClasses = [], advise, npcs = [], npcOnly = false, questMc }: Props) {
  /** Without a CE of its own the solver may put one of the user's. */
  const autoCe = (s: SlotState) => s.kind === 'roster' && ownedCes.length > 0;
  const tt = useT();
  const t = tt.team;
  const sup = getSettings().support;
  const [picking, setPicking] = useState<Picking | null>(null);
  const ownedBy = useMemo(() => new Map(owned.map((o) => [o.collectionNo, o])), [owned]);
  const ceBy = useMemo(() => new Map(ces.map((c) => [c.collectionNo, c])), [ces]);
  const presets = useMemo(() => availablePresets(servants), [servants]);
  const pickSlot = picking?.slot;
  const adviseSlot = useMemo(() => (advise && pickSlot !== undefined ? (tab: Tab) => advise(pickSlot, tab) : undefined), [advise, pickSlot]);
  const label = (i: number) => (i < 3 ? t.front(i + 1) : t.back(i - 2));
  const update = (i: number, patch: Partial<SlotState>) => setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const applyPreset = (fill: (number | null)[]) => {
    const next = slots.slice();
    PRESET_SLOTS.forEach((si, k) => {
      const no = fill[k];
      next[si] = no === null ? emptySlot() : { ...emptySlot(), kind: 'support', collectionNo: no };
    });
    setSlots(oneSupport(next, new Set(ownedBy.keys())));
  };

  const pickServant = (i: number, tab: PickerTab, no: number) => {
    update(i, { kind: tab, collectionNo: no, stats: undefined });
    saveRecent(addRecent(loadRecent(), no));
    setPicking(null);
  };

  const usedRoster = (i: number) => new Set(slots.flatMap((s, j) =>
    (j !== i && s.kind === 'roster' && s.collectionNo !== null ? [s.collectionNo] : [])));

  const supportTaken = (i: number) => slots.some((s, j) => j !== i && takesSupport(s));

  const statsFor = (s: SlotState): SlotStats => {
    const o = s.kind === 'roster' && s.collectionNo !== null ? ownedBy.get(s.collectionNo) : undefined;
    return s.stats ?? statsOf(o ?? { ...sup, append2Lv: 0 });
  };

  /** Leaves a slot to the solver, empties it, or opens its list. */
  const setKind = (i: number, k: SlotKind) => {
    setSlots(slots.map((x, j) => (j === i ? { ...emptySlot(), kind: k, ...(k === 'list' && { list: [] }) } : x)));
    setPicking(k === 'list' ? { slot: i, what: 'list' } : null);
  };
  const fillAuto = () => setSlots(autoFilled(slots));
  const empties = slots.filter((s) => s.kind === 'empty').length;

  const npcOf = (s: SlotState) => (s.npc !== undefined ? npcs.find((n) => n.id === s.npc) : undefined);
  /** One of the quest's servants takes the support place: the one there is, else the last of the front line or the first empty one. */
  const putNpc = (n: Npc) => {
    const old = slots.findIndex(takesSupport), free = [2, 1, 0, 3, 4, 5].find((i) => slots[i]!.kind === 'empty'), i = old >= 0 ? old : free ?? 2;
    setSlots(slots.map((s, j) => (j === i ? { ...emptySlot(), kind: 'support', npc: n.id } : s)));
  };
  const tile = (s: SlotState, i: number) => {
    const lent = npcOf(s), v = lent ? { ...lent.svt, face: npcFace(lent, servants.values()) } : s.collectionNo !== null ? servants.get(s.collectionNo) : undefined;
    const o = s.kind === 'roster' && v ? ownedBy.get(v.collectionNo) : undefined;
    const locked = (s.kind === 'roster' || s.kind === 'support') && v;
    const auto = s.kind === 'free' || s.kind === 'supportAuto', list = s.kind === 'list' ? s.list ?? [] : null;
    const ce = lent ? lent.ce ?? undefined : s.ceNo !== null ? ceBy.get(s.ceNo) : undefined, st = lent ? { ...statsFor(s), lv: lent.lv, npLv: lent.npLv, skillLv: lent.skillLv } : statsFor(s);
    const guest = s.kind === 'roster' && !!v && !o;
    const warn = locked && (partialParts(v).length > 0 || (!!o && !s.stats && isDefaultOwned(o)));
    const tag = lent ? t.tagNpc : s.kind === 'support' ? t.tagSupport : guest ? t.notOwned : null;
    return (
      <div key={i} data-slot={i} className={`flex min-w-0 flex-col rounded-lg border ${i < 3 ? 'border-gold-500/40 bg-night-950/60' : 'border-gold-500/15 bg-night-950/30'}`}>
        <button type="button" onClick={() => setPicking({ slot: i, what: locked || list ? 'slot' : 'servant' })} aria-label={locked ? t.openSlot(label(i), v.name) : t.pickServant(label(i))}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-1.5 pb-1.5 pt-2 text-center hover:bg-night-700/50">
          <span className="relative">
            {locked ? <FaceIcon face={v.face} name={v.name} size={60} className={s.kind === 'support' ? 'ring-2 ring-emerald-400' : ''} />
              : list?.length ? (
                <span className="grid h-[60px] w-[60px] grid-cols-2 gap-0.5 overflow-hidden rounded-md">
                  {list.slice(0, 4).map((x) => { const lv = servants.get(x.no); return lv ? <FaceIcon key={`${x.tab}${x.no}`} face={lv.face} name={lv.name} size={29} /> : null; })}
                </span>
              ) : (
                <span className={`flex h-[60px] w-[60px] items-center justify-center rounded-md border-2 border-dashed text-2xl ${auto
                  ? 'border-amber-700 text-amber-400' : list ? 'border-quick/60 text-quick' : 'border-night-600 text-night-500'}`}>{auto ? '?' : '+'}</span>
              )}
            {warn && <span title={t.defaults} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-night-950">!</span>}
          </span>
          {locked ? (
            <>
              <span className="line-clamp-2 w-full break-words text-xs leading-tight text-night-50">{v.name}</span>
              <span className={`w-full text-[11px] leading-tight ${s.stats ? 'text-gold-200' : 'text-night-300'}`}>lv {Math.min(st.lv, v.atkGrowth.length)} · NP{st.npLv}<br />{st.skillLv.join('/')}</span>
              {tag && <span className={`text-[11px] leading-tight ${guest ? 'text-night-400' : 'text-emerald-300'}`}>{tag}</span>}
            </>
          ) : <span className={`text-xs leading-tight ${auto ? 'text-amber-200' : 'text-night-400'}`}>{s.kind === 'supportAuto' ? t.tileSupport : auto ? t.tileFree : list ? t.tileList(list.length) : label(i)}</span>}
        </button>
        {(locked || !!list?.length) && (
          <button type="button" disabled={!!lent} onClick={() => setPicking({ slot: i, what: 'ce' })} title={ce?.name} aria-label={`${t.pickCe(label(i))}${ce ? `: ${ce.name}` : ''}`}
            className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-b-lg border-t border-night-700/60 px-1.5 py-1 text-left hover:bg-night-700/50">
            {ce ? <FaceIcon face={ce.face} name={ce.name} size={28} /> : <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-dashed border-night-600 text-night-500">+</span>}
            <span className="min-w-0 flex-1 text-[11px] leading-tight text-night-300">
              {ce && <span className="line-clamp-1 hidden text-night-100 sm:block">{ce.name}</span>}
              {ce ? <span className={(lent ? lent.ceMlb : s.ceMlb) ? 'font-semibold text-gold-300' : ''}>{(lent ? lent.ceMlb : s.ceMlb) ? 'MLB' : tt.solver.notMlb}</span> : autoCe(s) ? t.tileAutoCe : t.noCe}
            </span>
          </button>
        )}
      </div>
    );
  };

  const row = 'flex min-h-12 w-full items-center gap-3 rounded-lg border border-night-700 bg-night-800/60 px-3 py-2 text-left text-sm hover:border-night-500';
  /** Everything about one slot. */
  const sheet = (s: SlotState, i: number) => {
    const lent = npcOf(s);
    if (lent) return (
      <Modal title={`${label(i)}: ${lent.svt.name}`} onClose={() => setPicking(null)} small>
        <p className="text-sm text-night-200">{t.npcAbout}</p>
        <div className="flex flex-wrap gap-2 border-t border-night-800 pt-3">{kindButtons(i, s.kind)}</div>
      </Modal>
    );
    const v = s.collectionNo !== null ? servants.get(s.collectionNo) : undefined, o = v && ownedBy.get(v.collectionNo);
    const ce = s.ceNo !== null ? ceBy.get(s.ceNo) : undefined, st = statsFor(s), parts = v ? partialParts(v) : [];
    const open = (what: Picking['what']) => setPicking({ slot: i, what, back: true });
    return (
      <Modal title={v ? `${label(i)}: ${v.name}` : label(i)} onClose={() => setPicking(null)} small>
        {s.kind === 'list' ? (
          <button type="button" className={row} onClick={() => open('list')}>
            <span className="flex flex-1 flex-wrap gap-1">{(s.list ?? []).map((x) => { const lv = servants.get(x.no); return lv ? <FaceIcon key={`${x.tab}${x.no}`} face={lv.face} name={lv.name} size={32} /> : null; })}<span className="basis-full text-xs text-night-400">{t.listHint((s.list ?? []).length)}</span></span>
            <span className="text-gold-300">{t.stats.edit}</span>
          </button>
        ) : v && (
          <button type="button" className={row} onClick={() => open('servant')}>
            <FaceIcon face={v.face} name={v.name} size={48} />
            <span className="min-w-0 flex-1"><span className="block text-night-50">{v.name}</span><span className={`block text-xs ${s.kind === 'roster' && !o ? 'text-night-400' : KIND_CLS[s.kind]}`}>{s.kind === 'roster' && !o ? t.notOwned : t.kinds[s.kind]}</span></span>
            <span className="text-gold-300">{t.change}</span>
          </button>
        )}
        {v && s.kind === 'roster' && !o && <p className="text-xs text-night-400">{t.notOwnedTitle}</p>}
        {v && s.kind === 'roster' && o && !s.stats && isDefaultOwned(o) && <p className="text-xs text-amber-200">{t.defaultsTitle}</p>}
        {parts.length > 0 && <p className="text-xs text-amber-200">{tt.picker.partialTitle(parts.map((x) => (x.part === 'np' ? tt.picker.np : tt.picker.skill(x.num ?? 0))).join(', '))}</p>}
        {v && (
          <button type="button" className={row} onClick={() => open('stats')} aria-label={t.stats.title(v.name)}>
            <span className={`flex-1 ${s.stats ? 'text-gold-200' : 'text-night-100'}`}>{t.supportStats(Math.min(st.lv, v.atkGrowth.length), st.npLv, st.skillLv.join('/'))}{st.append2Lv ? ` · A2 ${st.append2Lv}` : ''}</span>
            <span className="text-gold-300">{t.stats.edit}</span>
          </button>
        )}
        <button type="button" className={row} onClick={() => open('ce')}>
          {ce ? <FaceIcon face={ce.face} name={ce.name} size={40} /> : <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-night-600 text-night-500">+</span>}
          <span className="min-w-0 flex-1"><span className="block text-night-100">{ce ? ce.name : autoCe(s) ? t.autoCe : t.noCe}</span>
            <span className="block text-xs text-night-400">{ce ? `lv ${s.ceLv} · ${s.ceMlb ? 'MLB' : tt.solver.notMlb}` : autoCe(s) ? t.autoCeAbout : ''}</span></span>
          <span className="text-gold-300">{t.stats.edit}</span>
        </button>
        {v?.forms && !v.formLocked && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-night-300">{t.startForm}
            <select className={`${inp} min-h-10`} value={s.form ?? DEFAULT_FORM} onChange={(e) => update(i, { form: e.target.value as 'low' | 'high' })}>
              <option value="low">{t.formLow}</option>
              <option value="high">{t.formHigh}</option>
            </select>
          </label>
        )}
        {!!v?.looks?.length && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-night-300">{t.look}
            <select className={`${inp} min-h-10`} value={s.look ?? ''} onChange={(e) => update(i, { look: e.target.value === '' ? undefined : Number(e.target.value) })}>
              <option value="">{s.kind === 'support' ? t.lookFriend : t.lookAuto}</option>
              {v.looks.map((l) => <option key={l.ids[0]} value={l.ids[0]}>{lookName(l, v.looks!, t)}</option>)}
            </select>
            <span className="basis-full text-xs text-night-400">{t.lookAbout}{v.looks.some((l) => l.kit) && ` ${t.lookKit}`}</span>
          </label>
        )}
        <div className="flex flex-wrap gap-2 border-t border-night-800 pt-3">{kindButtons(i, s.kind)}</div>
      </Modal>
    );
  };
  /** What else a slot can be, as buttons. */
  const kindButtons = (i: number, now: SlotKind) => ([['free', t.makeFree], ['supportAuto', t.makeSupportAuto], ['list', t.makeList], ['empty', t.clear]] as [SlotKind, string][]).filter(([k]) => k !== now).map(([k, text]) => {
    const no = k === 'supportAuto' && supportTaken(i);
    return <button key={k} type="button" disabled={no} title={no ? tt.picker.supportTaken : undefined} onClick={() => setKind(i, k)}
      className={`min-h-10 rounded-lg border px-3 text-sm disabled:opacity-40 ${k === 'empty' ? 'border-red-500/40 text-red-300 hover:border-red-400' : 'border-amber-500/40 text-amber-200 hover:border-amber-400'}`}>{text}</button>;
  });

  const p = picking;
  const ps = p ? slots[p.slot] : null;
  /** Closes a picker: back to the slot's window when it was opened there. */
  const shut = () => setPicking(p?.back ? { slot: p.slot, what: 'slot' } : null);
  return (
    <section className="panel space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-baseline gap-3"><span className="panel-num" aria-hidden="true">II</span><span className="panel-title">{t.heading}</span></h2>
        {slots.some((s) => s.kind !== 'empty') && (
          <span className="ml-auto flex gap-2">
            {[[onShareTeam, tt.saved.share], [onSaveTeam, t.saveTeam]].map(([f, label]) => typeof f === 'function' && (
              <button key={String(label)} type="button" onClick={f} className="rounded-md border border-gold-500/40 px-2.5 py-1 text-xs text-gold-300 hover:border-gold-400">{String(label)}</button>
            ))}
          </span>
        )}
      </div>
      {!owned.length && <p className="text-sm text-night-300">{t.noRosterNeeded}</p>}
      {presets.length > 0 && (
        <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" title={t.presetTitle}>
          <span className="shrink-0 text-xs text-night-400">{t.presets}</span>
          {presets.map(({ preset, fill }) => (
            <button key={preset.id} type="button" onClick={() => applyPreset(fill)}
              className="min-h-9 shrink-0 rounded-full border border-gold-500/35 bg-night-950/70 px-3 text-xs text-night-100 hover:border-gold-400 hover:text-gold-200">
              {t.presetNames[preset.id as keyof typeof t.presetNames] ?? preset.id}
            </button>
          ))}
        </div>
      )}
      {npcs.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
          <p className="text-xs text-emerald-200">{npcOnly ? t.npcOnly : t.npcs}</p>
          <div className="flex flex-wrap gap-2">
            {npcs.map((n) => {
              const on = slots.some((s) => s.npc === n.id);
              return (
                <button key={n.id} type="button" aria-pressed={on} onClick={() => putNpc(n)}
                  className={`flex min-h-11 max-w-full items-center gap-2 rounded-lg border px-2 py-1 text-left text-xs ${on ? 'border-emerald-400 bg-emerald-900/40' : 'border-night-700 bg-night-800/70 hover:border-emerald-500'}`}>
                  <FaceIcon face={npcFace(n, servants.values())} name={n.svt.name} size={32} />
                  <span className="min-w-0"><span className="block truncate text-night-50">{n.svt.name}</span><span className="block text-night-400">{t.supportStats(n.lv, n.npLv, n.skillLv.join('/'))}</span></span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.18em] text-gold-500">{t.frontLine}</p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">{slots.slice(0, 3).map((s, i) => tile(s, i))}</div>
        <p className="pt-1 text-xs uppercase tracking-[0.18em] text-night-400">{t.backLine}</p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">{slots.slice(3).map((s, i) => tile(s, i + 3))}</div>
      </div>
      {empties > 0 && owned.length > 0 && <button type="button" onClick={fillAuto} className="btn-ghost min-h-11 w-full py-1.5 text-sm">{empties === 6 ? t.fillAll : t.fillRest}</button>}
      {isAuto && <p className="text-xs text-night-400">{t.notExhaustive}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-gold-500/15 pt-4 text-sm">
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{t.mysticCode}
          <select className={`${inp} min-w-0 max-w-full`} value={mcId ?? ''} onChange={(e) => setMcId(Number(e.target.value))}>
            {mcs.map((m) => <option key={m.id} value={m.id}>{m.name}{mcPartial(m) ? t.mcUnsupported : ''}</option>)}
          </select>
          <span className="text-night-400">lv 10</span>
        </label>
        {questMc && <p className="basis-full text-xs text-emerald-200">{t.questMc(questMc.skills.length ? questMc.name : '')}</p>}
        <label className="flex items-center gap-2">{t.maxTime}
          <NumberInput min={1} max={600} className={`${inp} w-20`} value={maxS} empty={defaultMaxS} onChange={setMaxS} />
        </label>
      </div>
      {p && ps && p.what === 'slot' && sheet(ps, p.slot)}
      {p && ps && p.what === 'stats' && ps.collectionNo !== null && servants.get(ps.collectionNo) && (
        <StatsEditor name={servants.get(ps.collectionNo)!.name} stats={statsFor(ps)} maxLv={servants.get(ps.collectionNo)!.atkGrowth.length} custom={!!ps.stats}
          grand={grandClasses.includes(servants.get(ps.collectionNo)!.className)}
          bond={ps.kind !== 'support' && !!servants.get(ps.collectionNo)!.points?.bond}
          onChange={(stats) => update(p.slot, { stats })} onReset={() => update(p.slot, { stats: undefined })} onClose={shut} />
      )}
      {p && ps && p.what === 'servant' && (
        <ServantPicker title={t.pickServant(label(p.slot))} servants={servants} owned={owned} usedRoster={usedRoster(p.slot)}
          supportTaken={supportTaken(p.slot)} advise={adviseSlot}
          initialTab={ps.kind === 'support' || ps.kind === 'supportAuto' ? 'support' : owned.length ? 'roster' : 'guest'}
          onPick={(tab, no) => pickServant(p.slot, tab, no)} onClose={shut} other={kindButtons(p.slot, ps.kind)} />
      )}
      {p && ps && p.what === 'list' && (
        <ServantPicker title={t.editList(label(p.slot))} servants={servants} owned={owned} usedRoster={usedRoster(p.slot)}
          supportTaken={supportTaken(p.slot)} advise={adviseSlot}
          initialTab={owned.length ? 'roster' : supportTaken(p.slot) ? 'guest' : 'support'} selected={ps.list ?? []}
          onPick={(tab, no) => {
            const cur = ps.list ?? [];
            const has = cur.some((x) => x.tab === tab && x.no === no);
            update(p.slot, { list: has ? cur.filter((x) => !(x.tab === tab && x.no === no)) : [...cur, { tab, no }] });
          }}
          onClose={() => setPicking(null)} />
      )}
      {p && ps && p.what === 'ce' && (
        <CePicker title={t.pickCe(label(p.slot))} ces={ces} value={ps as CeValue} ownedCes={ownedCes} eventCes={eventCes} auto={autoCe(ps)}
          onChange={(patch) => update(p.slot, patch)} onClose={shut} />
      )}
    </section>
  );
}
