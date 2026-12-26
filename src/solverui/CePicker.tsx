import { FARM_KINDS } from '../app/settings';
import { NumberInput } from '../app/NumberInput';
import { useMemo, useState } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import type { CompactCE } from '../data/types';
import type { OwnedCE } from '../roster/types';
import { useT } from '../i18n';
import { Modal } from './Modal';
import { commonCes, filterCes } from './picker';
import type { Card } from '../data/types';
import {
  applyCeFilter, CE_GROUPS, describeCe, emptyCeFilter, fmtValue, groupUnit, groupValue, isFilterEmpty,
  type CeFilter, type CeGroup,
} from './ceFilter';

const CARDS: readonly Card[] = ['arts', 'buster', 'quick'];
const chip = (on: boolean) => `rounded-full border px-2.5 py-0.5 text-xs ${on
  ? 'border-gold-500 bg-gold-900/60 text-gold-200' : 'border-night-700 bg-night-800 text-night-300 hover:border-night-500'}`;

const MAX_SHOWN = 150;

export interface CeValue { ceNo: number | null; ceLv: number; ceMlb: boolean }

/**
 * CE grid with search and a "commonly used" row; level and MLB are set here
 * too. A CE of the roster (ownedCes) comes with its saved level and MLB.
 */
export function CePicker({ title, ces, value, onChange, onClose, ownedCes = [], eventCes = [], homeCes = [], auto = false }: {
  /** The user's CEs for bond, QP, friend points: first of all, for a place nobody needs. */ homeCes?: readonly CompactCE[];
  /** Without a CE the solver puts one of the user's. */ auto?: boolean;
  title: string; ces: readonly CompactCE[]; value: CeValue;
  onChange: (patch: Partial<CeValue>) => void; onClose: () => void; ownedCes?: readonly OwnedCE[];
  /** CEs with effects tied to the chosen quest (eventCesFor): shown first. */
  eventCes?: readonly CompactCE[];
}) {
  const tt = useT();
  const t = tt.picker;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CeFilter>(emptyCeFilter);
  const [showFilters, setShowFilters] = useState(false);
  const patchFilter = (p: Partial<CeFilter>) => setFilter((f) => ({ ...f, ...p }));
  const toggleGroup = (g: CeGroup) => setFilter((f) => {
    const groups = f.groups.includes(g) ? f.groups.filter((x) => x !== g) : [...f.groups, g];
    // The minimum belongs to the first group: reset it when that one changes.
    return { ...f, groups, min: groups[0] === f.groups[0] ? f.min : 0, cards: groups.includes('card') ? f.cards : [] };
  });
  const filtered = !isFilterEmpty(filter);
  const ownedNos = useMemo(() => new Set(ownedCes.map((o) => o.collectionNo)), [ownedCes]);
  const common = useMemo(() => commonCes(ces), [ces]);
  // Simulable CEs first; both lists come sorted and sort is stable.
  const found = useMemo(() => applyCeFilter(filterCes(ces, query), filter, value.ceMlb, ownedNos)
    .sort((a, b) => Number(a.unsupported.length > 0) - Number(b.unsupported.length > 0)), [ces, query, filter, value.ceMlb, ownedNos]);
  const first = filter.groups[0];
  // Tooltip: the effects the solver models, at this MLB state.
  const describe = (c: CompactCE) => describeCe(c, value.ceMlb, t, tt.solver.farmKinds);
  const shown = found.slice(0, MAX_SHOWN);

  const pick = (no: number | null) => {
    const o = no === null ? undefined : ownedCes.find((x) => x.collectionNo === no);
    onChange(o ? { ceNo: no, ceLv: o.lv, ceMlb: o.mlb } : { ceNo: no });
    onClose();
  };
  // Highest level of the chosen CE (its ATK table), 100 when none is chosen yet.
  const maxLv = ces.find((c) => c.collectionNo === value.ceNo)?.atkGrowth.length ?? 100;
  const setLv = (lv: number) => { if (Number.isInteger(lv)) onChange({ ceLv: Math.min(maxLv, Math.max(1, lv)) }); };
  const tile = (c: CompactCE) => {
    const bad = c.unsupported.length > 0;
    const on = c.collectionNo === value.ceNo;
    return (
      <button key={c.collectionNo} type="button" onClick={bad ? undefined : () => pick(c.collectionNo)}
        aria-disabled={bad || undefined} aria-pressed={on}
        title={bad ? `${c.name}: ${t.ceUnusable(c.unsupported.join(', '))}` : `${c.name}\n${describe(c)}`}
        className={`flex w-20 shrink-0 flex-col items-center gap-0.5 rounded p-1 text-center focus:outline-none ${on ? 'bg-gold-900/60 ring-1 ring-gold-500' : ''} ${bad
          ? 'cursor-not-allowed opacity-40' : 'hover:bg-night-800 focus:bg-night-800'}`}>
        <FaceIcon face={c.face} name={c.name} size={56} />
        <span className="line-clamp-2 text-[11px] leading-tight text-night-300">{c.name}</span>
        {first && <span className="text-[11px] font-semibold text-gold-300">{fmtValue(first, groupValue(c, value.ceMlb, first, filter))}</span>}
      </button>
    );
  };

  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-night-400">{t.ceLevel}</span>
        <NumberInput min={1} max={maxLv} value={value.ceLv} label={t.ceLevel} onChange={setLv}
          className="w-20 rounded border border-night-700 bg-night-800 px-2 py-1 text-sm text-night-100 focus:border-gold-500 focus:outline-none" />
        <div className="flex rounded bg-night-800 p-0.5" role="group" aria-label={t.ceLevel}>
          {[1, maxLv].map((lv) => (
            <button key={lv} type="button" aria-pressed={value.ceLv === lv} onClick={() => setLv(lv)}
              className={`rounded px-2.5 py-1 ${value.ceLv === lv ? 'bg-gold-600 text-night-950' : 'text-night-400 hover:text-night-200'}`}>{lv === 1 ? 'lv 1' : t.ceMax(lv)}</button>
          ))}
        </div>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={value.ceMlb} onChange={(e) => onChange({ ceMlb: e.target.checked })} /> MLB
        </label>
        <button type="button" onClick={() => pick(null)}
          className="ml-auto rounded border border-night-700 bg-night-800 px-3 py-1 text-night-200 hover:border-night-500">{auto ? tt.team.autoCe : tt.team.noCe}</button>
      </div>
      <div className="flex gap-2">
        <input type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t.ceSearch} aria-label={t.ceSearchLabel}
          className="min-w-0 flex-1 rounded border border-night-700 bg-night-800 px-3 py-2 text-sm text-night-100 placeholder:text-night-500 focus:border-gold-500 focus:outline-none" />
        <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}
          className={`shrink-0 rounded border px-3 py-1 text-sm ${filtered ? 'border-gold-500 text-gold-200' : 'border-night-700 text-night-200 hover:border-night-500'} bg-night-800`}>
          {t.ceFilters}{filtered ? ' •' : ''}
        </button>
      </div>
      {showFilters && (
        <div className="space-y-2 rounded border border-night-800 bg-night-900/60 p-2 text-sm">
          <div className="flex flex-wrap gap-1" role="group" aria-label={t.ceFilters}>
            {CE_GROUPS.map((g) => (
              <button key={g} type="button" aria-pressed={filter.groups.includes(g)} onClick={() => toggleGroup(g)} className={chip(filter.groups.includes(g))}>
                {t.ceGroups[g]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t.ceFarm}>
            <span className="text-xs text-night-400">{t.ceFarm}</span>
            {FARM_KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={filter.farm === k} onClick={() => patchFilter({ farm: filter.farm === k ? null : k })} className={chip(filter.farm === k)}>
                {tt.solver.farmKinds[k]}
              </button>
            ))}
          </div>
          {filter.groups.includes('card') && (
            <div className="flex flex-wrap gap-1" role="group" aria-label={t.ceGroups.card}>
              {CARDS.map((c) => (
                <button key={c} type="button" aria-pressed={filter.cards.includes(c)} className={chip(filter.cards.includes(c))}
                  onClick={() => patchFilter({ cards: filter.cards.includes(c) ? filter.cards.filter((x) => x !== c) : [...filter.cards, c] })}>
                  {t.ceCards[c]}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-1.5">
              <span className="text-night-400">{t.ceTarget}</span>
              <select value={filter.target} onChange={(e) => patchFilter({ target: e.target.value as CeFilter['target'] })}
                className="rounded border border-night-700 bg-night-800 px-2 py-1 text-night-100">
                {(['any', 'self', 'party'] as const).map((x) => <option key={x} value={x}>{t.ceTargets[x]}</option>)}
              </select>
            </label>
            {first && (
              <label className="flex items-center gap-1.5">
                <span className="text-night-400">{t.ceMin(t.ceGroups[first])}</span>
                <input type="number" inputMode="decimal" min={0} value={filter.min || ''} onChange={(e) => patchFilter({ min: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-20 rounded border border-night-700 bg-night-800 px-2 py-1 text-night-100 focus:border-gold-500 focus:outline-none" />
                {groupUnit(first) && <span className="text-night-400">{groupUnit(first)}</span>}
              </label>
            )}
            {first && (
              <label className="flex items-center gap-1.5">
                <span className="text-night-400">{t.ceSort}</span>
                <select value={filter.sort} onChange={(e) => patchFilter({ sort: e.target.value as CeFilter['sort'] })}
                  className="rounded border border-night-700 bg-night-800 px-2 py-1 text-night-100">
                  <option value="new">{t.ceSortNew}</option>
                  <option value="value">{t.ceSortValue}</option>
                </select>
              </label>
            )}
            <label className="flex items-center gap-1.5" title={t.ceAlwaysTitle}>
              <input type="checkbox" checked={filter.always} onChange={(e) => patchFilter({ always: e.target.checked })} /> {t.ceAlways}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={filter.bonus} onChange={(e) => patchFilter({ bonus: e.target.checked })} /> {t.ceBonus}
            </label>
            {ownedCes.length > 0 && (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={filter.owned} onChange={(e) => patchFilter({ owned: e.target.checked })} /> {t.ceOwned}
              </label>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-night-500">
            <span>{t.ceFound(found.length)} · {value.ceMlb ? t.ceMlbNote : t.ceBaseNote}</span>
            {filtered && <button type="button" onClick={() => setFilter(emptyCeFilter())} className="ml-auto text-gold-400 hover:text-gold-300">{t.ceReset}</button>}
          </div>
        </div>
      )}
      {!query && !filtered && homeCes.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-400">{t.homeCes}</p>
          <div className="flex gap-1 overflow-x-auto pb-1">{homeCes.map(tile)}</div>
        </div>
      )}
      {!query && !filtered && eventCes.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-400">{t.eventCes}</p>
          <div className="flex gap-1 overflow-x-auto pb-1">{eventCes.map(tile)}</div>
        </div>
      )}
      {!query && !filtered && common.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-night-400">{t.common}</p>
          <div className="flex gap-1 overflow-x-auto pb-1">{common.map(tile)}</div>
        </div>
      )}
      {shown.length === 0
        ? <p className="text-sm text-night-400">{t.ceNoMatch}</p>
        : <div className="flex flex-wrap gap-1">{shown.map(tile)}</div>}
      {found.length > shown.length && <p className="text-xs text-night-500">{t.ceMore(found.length - shown.length)}</p>}
    </Modal>
  );
}
