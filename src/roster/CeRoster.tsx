import { useMemo, useState } from 'react';
import { NumberInput } from '../app/NumberInput';
import { FaceIcon } from '../app/ServantIcon';
import { FARM_KINDS } from '../app/settings';
import type { CompactCE, FarmKind } from '../data/types';
import { useT } from '../i18n';
import { applyCeFilter, CE_GROUPS, describeCe, emptyCeFilter, type CeGroup } from '../solverui/ceFilter';
import { filterCes } from '../solverui/picker';
import { copiesOf, setCopies, setCopyLevel } from './ceCopies';
import { Stepper } from './KeyCes';
import type { OwnedCE } from './types';

const PAGE = 30;
const chip = (on: boolean) => `min-h-9 rounded-full border px-3 text-xs ${on ? 'border-gold-500 bg-gold-900/60 text-gold-200' : 'border-night-700 bg-night-800 text-night-300 hover:border-night-500'}`;

/** Every CE of the game with how many copies the user has, by name or by what it does: the user's own first. */
export function CeRoster({ ces, owned, onChange }: { ces: readonly CompactCE[]; owned: readonly OwnedCE[]; onChange: (next: OwnedCE[]) => void }) {
  const tt = useT(), t = tt.roster;
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<CeGroup | null>(null);
  const [farm, setFarm] = useState<FarmKind | null>(null);
  const [mine, setMine] = useState(false);
  const [max, setMax] = useState(PAGE);
  // The order follows the copies as they were when the list was made: a tile must not move under the finger that ticks it.
  const [first, setFirst] = useState(() => new Set(owned.map((o) => o.collectionNo)));
  const again = () => { setFirst(new Set(owned.map((o) => o.collectionNo))); setMax(PAGE); };
  const found = useMemo(() => {
    const list = applyCeFilter(filterCes(ces, query), { ...emptyCeFilter(), groups: group ? [group] : [], sort: 'value', farm, owned: mine }, true, first);
    return list.sort((a, b) => Number(first.has(b.collectionNo)) - Number(first.has(a.collectionNo)));
  }, [ces, query, group, farm, mine, first]);
  return (
    <div className="space-y-3">
      <p className="text-xs text-night-300">{t.cesAbout}</p>
      <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); again(); }} placeholder={tt.picker.ceSearch} aria-label={tt.picker.ceSearchLabel}
        className="w-full rounded border border-night-700 bg-night-800 px-3 py-2 text-sm text-night-100 placeholder:text-night-500 focus:border-gold-500 focus:outline-none sm:w-96" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tt.picker.ceFilters}>
        <button type="button" aria-pressed={mine} className={chip(mine)} onClick={() => { setMine(!mine); again(); }}>{t.cesMine}</button>
        {CE_GROUPS.map((g) => (
          <button key={g} type="button" aria-pressed={group === g} className={chip(group === g)} onClick={() => { setGroup(group === g ? null : g); again(); }}>{tt.picker.ceGroups[g]}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tt.picker.ceFarm}>
        <span className="text-xs text-night-400">{tt.picker.ceFarm}</span>
        {FARM_KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={farm === k} className={chip(farm === k)} onClick={() => { setFarm(farm === k ? null : k); again(); }}>{tt.solver.farmKinds[k]}</button>
        ))}
      </div>
      <p className="text-xs text-night-400">{tt.picker.ceFound(found.length)} · {t.cesHave(first.size)}</p>
      {found.length === 0 && <p className="text-sm text-night-400">{mine && !first.size ? t.cesNone : tt.picker.ceNoMatch}</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {found.slice(0, max).map((c) => {
          const n = copiesOf(owned, c.collectionNo), have = n.mlb + n.plain;
          return (
            <li key={c.collectionNo} className={`flex items-start gap-3 rounded-lg border p-2 ${have ? 'border-gold-500/60' : 'border-night-700'}`}>
              <FaceIcon face={c.face} name={c.name} size={48} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm">{c.name}</p>
                <p className="text-xs text-night-300">{c.unsupported.length ? t.unsupportedBadge : describeCe(c, !n.plain || n.mlb > 0, tt.picker, tt.solver.farmKinds)}</p>
                <Stepper ce={c.name} label="MLB" value={n.mlb} onChange={(v) => onChange(setCopies(owned, c, true, v))} />
                <Stepper ce={c.name} label={t.notMlb} value={n.plain} onChange={(v) => onChange(setCopies(owned, c, false, v))} />
                {have > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-night-300">
                    {owned.filter((o) => o.collectionNo === c.collectionNo).map((o, i) => (
                      <label key={i} className="flex items-center gap-1">{o.mlb ? 'MLB lv' : 'lv'}
                        <NumberInput min={1} max={c.atkGrowth.length} value={o.lv} label={`${c.name}, ${t.level} ${i + 1}`}
                          onChange={(lv) => { if (Number.isInteger(lv)) onChange(setCopyLevel(owned, c.collectionNo, i, Math.min(c.atkGrowth.length, Math.max(1, lv)))); }}
                          className="w-14 rounded border border-night-700 bg-night-800 px-1.5 py-1 text-night-100 focus:border-gold-500 focus:outline-none" />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {found.length > max && <button type="button" onClick={() => setMax(max + PAGE)} className="min-h-11 w-full rounded border border-night-700 bg-night-800 text-sm text-night-200 hover:border-night-500">{t.cesMore(found.length - max)}</button>}
    </div>
  );
}
