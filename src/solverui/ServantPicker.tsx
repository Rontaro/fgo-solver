import { getSettings } from '../app/settings';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CompactServant } from '../data/types';
import { EMPTY_FILTERS, classLabel, classesOf, filterServants, toggle, type SvtType } from '../catalog/catalog';
import { Chip, Corner, ServantTile, TYPE_LABEL } from '../catalog/ServantTile';
import { isDefaultOwned } from '../roster/defaults';
import type { OwnedServant } from '../roster/types';
import { useT } from '../i18n';
import { Modal } from './Modal';
import { EFFECTIVE, RESISTED, type Advice } from '../solver/recommend';
import { isUsable, loadRecent, partialParts, sortForNode } from './picker';

export type PickerTab = 'roster' | 'support';

/** 'guest': servants missing from the roster, picked as the player's own to try them. */
export type Tab = PickerTab | 'guest';

/** Servant grid with roster / not owned / support tabs, search and class / type chips. */
export function ServantPicker({ title, initialTab, servants, owned, usedRoster, supportTaken, onPick, onClose, selected, advise, other }: {
  /** What else the slot can be (left to the solver, a list...), as buttons. */ other?: ReactNode;
  title: string; initialTab: Tab; servants: ReadonlyMap<number, CompactServant>; owned: readonly OwnedServant[];
  /** Roster servants already in another slot (one copy each). */
  usedRoster: ReadonlySet<number>;
  /** Another slot already holds the party's one support. */
  supportTaken: boolean;
  onPick: (tab: PickerTab, collectionNo: number) => void; onClose: () => void;
  /** Multi-select mode (list slot): the picks so far; onPick toggles one and the picker stays open. */
  selected?: readonly { tab: PickerTab; no: number }[];
  /** Who to pick on the chosen node, measured when the tab opens; absent = no node chosen. */
  advise?: (tab: Tab) => Advice | null;
}) {
  const tt = useT();
  const t = tt.picker;
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState('');
  const [classes, setClasses] = useState<string[]>([]);
  const [types, setTypes] = useState<SvtType[]>([]);
  const [recent] = useState(loadRecent);
  // After the first paint: on a phone it takes a moment. undefined = being measured.
  const [advised, setAdvised] = useState<Partial<Record<Tab, Advice | null>>>({});
  const advice = advise ? advised[tab] : null;
  const measuring = advice === undefined;
  useEffect(() => {
    if (!advise || !measuring) return;
    const id = setTimeout(() => setAdvised((a) => ({ ...a, [tab]: advise(tab) })), 30);
    return () => clearTimeout(id);
  }, [advise, measuring, tab]);

  const ownedBy = useMemo(() => new Map(owned.map((o) => [o.collectionNo, o])), [owned]);
  const ownedSet = useMemo(() => new Set(ownedBy.keys()), [ownedBy]);
  const list = useMemo(() => sortForNode(tab === 'roster'
    ? owned.flatMap((o) => { const s = servants.get(o.collectionNo); return s ? [s] : []; })
    : [...servants.values()].filter((s) => tab === 'support' || !ownedSet.has(s.collectionNo)), advice ?? null), [tab, owned, ownedSet, servants, advice]);
  const classOpts = useMemo(() => classesOf(list), [list]);
  const shown = useMemo(() => filterServants(list, { ...EMPTY_FILTERS, classes, types }, ownedSet, query),
    [list, classes, types, ownedSet, query]);
  const inList = useMemo(() => new Map(list.map((s) => [s.collectionNo, s])), [list]);
  const browsing = !query && !classes.length && !types.length;
  const pick = (nos: readonly number[]) => nos.flatMap((no) => { const s = inList.get(no); return s ? [s] : []; });
  const recentShown = browsing ? pick(recent) : [];

  const reason = (s: CompactServant): string | null =>
    !isUsable(s) ? t.unusable(s.unsupported.join(', '))
    : tab === 'support' && supportTaken ? t.supportTaken
    : tab !== 'support' && usedRoster.has(s.collectionNo) ? t.inTeam
    : null;
  const free = (s: CompactServant) => !reason(s);
  const rows = browsing && !(tab === 'support' && supportTaken) && list.length > 0 && (measuring || advice)
    ? [{ id: 'attackers', label: t.bestAttackers, list: pick(advice?.attackers ?? []).filter(free) }, { id: 'supports', label: t.bestSupports, list: pick(advice?.supports ?? []).filter(free) }] : [];

  const times = (x: number) => `×${x.toLocaleString(tt.locale, { maximumFractionDigits: 1 })}`;
  const slotTab: PickerTab = tab === 'support' ? 'support' : 'roster';
  const tile = (s: CompactServant) => {
    const why = reason(s), rel = advice?.classRel.get(s.collectionNo);
    const parts = partialParts(s);
    const o = tab === 'roster' ? ownedBy.get(s.collectionNo) : undefined;
    const partsText = parts.map((p) => (p.part === 'np' ? t.np : t.skill(p.num ?? 0))
      + (p.effects.length ? ` (${p.effects.join(', ')})` : '')).join('; ');
    return (
      <ServantTile key={s.collectionNo} s={s} disabled={!!why} title={why ? `${s.name}: ${why}` : s.name}
        onClick={() => onPick(slotTab, s.collectionNo)}
        corners={<>
          {selected?.some((x) => x.tab === slotTab && x.no === s.collectionNo)
            && <Corner pos="tl" cls="bg-quick !text-night-950" label={t.selected}>✓</Corner>}
          {tab === 'support' && ownedSet.has(s.collectionNo)
            && <Corner pos="tr" cls="bg-gold-500 !text-night-950" label={tt.catalog.inRoster}>✓</Corner>}
          {rel !== undefined && (rel >= EFFECTIVE || rel <= RESISTED)
            && <Corner pos="br" cls={rel >= EFFECTIVE ? 'bg-emerald-700' : 'bg-red-800'} label={t.classRel(times(rel))}>{times(rel)}</Corner>}
        </>}
        sub={(o || parts.length > 0) && (
          <span className="flex flex-col items-center gap-0.5">
            {o && <span>lv {o.lv} · NP{o.npLv}<br />{o.skillLv.join('/')}</span>}
            {o && isDefaultOwned(o) && (
              <span title={tt.team.defaultsTitle} className="rounded bg-night-700 px-1 text-[9px] text-night-200">{tt.team.defaults}</span>
            )}
            {parts.length > 0 && (
              <span title={t.partialTitle(partsText)} className="rounded bg-amber-800/70 px-1 text-[9px] text-amber-100">{t.partial}</span>
            )}
          </span>
        )} />
    );
  };

  return (
    <Modal title={title} onClose={onClose}>
      {selected && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gold-500/30 bg-night-950/60 px-3 py-2 text-sm">
          <span className="text-night-200">{t.listHelp(selected.length)}</span>
          <button type="button" onClick={onClose} className="btn-primary ml-auto px-3 py-1 text-xs">{t.done}</button>
        </div>
      )}
      {other && <div className="flex gap-2 overflow-x-auto pb-1 [&>*]:shrink-0">{other}</div>}
      <div className="flex rounded bg-night-800 p-0.5 text-sm" role="tablist">
        {(['roster', 'support', 'guest'] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex-1 rounded px-3 py-1.5 ${tab === k ? 'bg-gold-600 text-night-950' : 'text-night-400 hover:text-night-200'}`}>
            {k === 'roster' ? t.tabRoster : k === 'support' ? t.tabSupport : t.tabGuest}
          </button>
        ))}
      </div>
      <input type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder={tt.catalog.searchPlaceholder} aria-label={tt.catalog.searchLabel}
        className="w-full rounded border border-night-700 bg-night-800 px-3 py-2 text-sm text-night-100 placeholder:text-night-500 focus:border-gold-500 focus:outline-none" />
      <div className="flex flex-wrap gap-1.5">
        {(['aoe', 'st', 'support'] as const).map((k) => (
          <Chip key={k} on={types.includes(k)} onClick={() => setTypes(toggle(types, k))}>{TYPE_LABEL[k]}</Chip>
        ))}
        <span className="mx-1 w-px self-stretch bg-night-700" />
        {classOpts.map((c) => (
          <Chip key={c} on={classes.includes(c)} onClick={() => setClasses(toggle(classes, c))}>{classLabel(c)}</Chip>
        ))}
      </div>
      {tab === 'support' && supportTaken && <p className="text-sm text-amber-300">{t.supportTaken}</p>}
      {tab === 'guest' && <p className="text-xs text-night-500">{t.guestNote}</p>}
      {tab !== 'roster' && <p className="text-xs text-night-500">{((sup) => t.supportNote(sup.lv, sup.npLv, sup.skillLv.join('/'), sup.fou))(getSettings().support)}</p>}
      {rows.some((r) => measuring || r.list.length) && (
        <div className="space-y-2 rounded-lg border border-gold-500/30 bg-night-950/60 p-2" aria-busy={measuring}>
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-300">{t.bestHere}</p>
          {rows.map((r) => (measuring || r.list.length > 0) && (
            <div key={r.id} data-row={r.id}>
              <p className="mb-1 text-xs text-night-400">{r.label}</p>
              <div className={`flex gap-1 overflow-x-auto pb-1 pt-1 ${measuring ? 'h-36 animate-pulse rounded bg-night-800/60' : ''}`}>{r.list.map(tile)}</div>
            </div>
          ))}
        </div>
      )}
      {recentShown.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-night-400">{t.recent}</p>
          <div className="flex gap-1 overflow-x-auto pb-1">{recentShown.map(tile)}</div>
        </div>
      )}
      <p className="text-xs text-night-500">{t.count(shown.length)}</p>
      {tab === 'roster' && owned.length === 0
        ? <p className="text-sm text-night-400">{t.emptyRoster}</p>
        : shown.length === 0
          ? <p className="text-sm text-night-400">{tt.catalog.noMatch}</p>
          : <div className="flex flex-wrap gap-1">{shown.map(tile)}</div>}
    </Modal>
  );
}
