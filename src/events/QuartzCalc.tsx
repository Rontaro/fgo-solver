import { useState } from 'react';
import { useT } from '../i18n';
import type { Servant } from './atlas';
import { chance, INCOME, PITY, quartzAt, summons, usualRate } from './quartz';
import { savings } from './stored';

export function Num({ label, value, step = 1, max = 99999, onChange }: { label: string; value: number; step?: number; max?: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-night-300">{label}
      <input type="number" inputMode="decimal" min={0} max={max} step={step} value={value || ''} placeholder="0"
        onChange={(e) => onChange(Math.min(max, Math.max(0, Number(e.target.value) || 0)))}
        className="w-full rounded border border-night-700 bg-night-950 px-2 py-1.5 text-base text-night-50 focus:outline-none focus:ring-1 focus:ring-gold-500" />
    </label>
  );
}

/** One tap for who does not know what they earn in a month. */
export function IncomePresets() {
  const t = useT().events;
  const { monthly } = savings.use();
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-night-400">{t.incomeHelp}
      {([['all', INCOME.all], ['base', INCOME.base]] as const).map(([k, n]) => (
        <button key={k} type="button" aria-pressed={monthly === n} onClick={() => savings.save({ monthly: n })}
          className={`rounded-md border px-2 py-1.5 ${monthly === n ? 'border-gold-500 text-gold-300' : 'border-night-700 text-night-200 hover:border-gold-400'}`}>{t.income[k]} ~{n}</button>
      ))}
    </div>
  );
}

/** Quartz by the rate-up's last day and the chance to get a servant with all of it. */
export function QuartzCalc({ servants: featured, until, now }: { servants: Servant[]; until: number; now: number }) {
  const t = useT().events;
  const servants = [...featured].sort((a, b) => b.rarity - a.rarity);
  const s = savings.use();
  const [id, setId] = useState(servants[0]?.id);
  const [typed, setTyped] = useState<number | null>(null);
  const svt = servants.find((x) => x.id === id) ?? servants[0];
  if (!svt) return null;
  const sharing = servants.filter((x) => x.rarity === svt.rarity).length;
  const rate = typed ?? usualRate(svt.rarity, sharing);
  const quartz = quartzAt(s, until - now), n = summons(quartz, Math.floor(s.tickets));
  const pity = svt.rarity >= 5 && sharing === 1;
  return (
    <details className="rounded-lg border border-night-700 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-gold-300">{t.quartzTitle}</summary>
      <div className="mt-3 space-y-3">
        {servants.length > 1 && (
          <select value={svt.id} onChange={(e) => { setId(Number(e.target.value)); setTyped(null); }} aria-label={t.quartzServant}
            className="w-full rounded border border-night-700 bg-night-950 px-2 py-1.5 text-base text-night-50">
            {servants.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.rarity}★)</option>)}
          </select>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Num label={t.quartzNow} value={s.quartz} onChange={(quartz) => savings.save({ quartz })} />
          <Num label={t.quartzTickets} value={s.tickets} onChange={(tickets) => savings.save({ tickets })} />
          <Num label={t.quartzMonthly} value={s.monthly} onChange={(monthly) => savings.save({ monthly })} />
          <Num label={t.quartzRate} value={rate} step={0.1} max={100} onChange={setTyped} />
        </div>
        <IncomePresets />
        <p className="text-sm text-night-200">{t.quartzResult(quartz, n)} <b className="text-lg text-gold-300">{(chance(n, rate, pity) * 100).toFixed(1)}%</b></p>
        <p className="text-xs text-night-400">{t.quartzNote}{pity ? ` ${t.quartzPity(PITY)}` : ''}</p>
      </div>
    </details>
  );
}
