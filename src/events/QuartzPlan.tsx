import { useT } from '../i18n';
import type { Forecast, Live, Servant } from './atlas';
import { samePin, useFollow } from './follow';
import { date, rateUpsOf, type Sheet } from './format';
import { inOrder, plan, type Goal } from './plan';
import { chance, summons, usualRate } from './quartz';
import { IncomePresets, Num } from './QuartzCalc';
import { savings, stored } from './stored';

/** A guaranteed featured 5★ costs 330 summons = 900 quartz. */
const FULL = 900;
const choices = stored<{ order: string[]; want: Record<string, number> }>('fgo-solver:plan', { order: [], want: {} });

interface Target extends Goal { name: string; note: string; rarity: number; sharing: number }
const target = (key: string, name: string, svt: Servant, all: Servant[], end: number, note: string, want: Record<string, number>): Target =>
  ({ key, name, end, note, rarity: svt.rarity, sharing: all.filter((x) => x.rarity === svt.rarity).length, want: want[key] ?? FULL });

/** The followed rate-ups in the order the user wants them, with the quartz left for each. */
export function QuartzPlan({ live, data, now }: { live: Live | null; data: Forecast; now: number }) {
  const t = useT(), e = t.events;
  const follow = useFollow(), s = savings.use(), { order, want } = choices.use();
  const found = [
    ...follow.servants.flatMap((f) => {
      const next = rateUpsOf(t, f.id, live, data, now).find((r) => r.type === 'banner')?.sheet;
      return next ? { key: `s${f.id}`, id: f.id, sheet: next } : [];
    }),
    // paid summons (GSSR) are out: they do not use the quartz earned
    ...follow.pins.filter((p) => p.kind === 'banner').flatMap((p) => {
      const banner = live?.banners.find((b) => p.ids.includes(b.id)), item = data.items.find((x) => x.kind === 'banner' && samePin(p, { ids: [x.id] }));
      const sheet: Sheet | null = banner ? { kind: 'banner', banner } : item ? { kind: 'expected', item } : null;
      return sheet ? { key: `p${p.ids[0]}`, id: null, sheet } : [];
    }),
  ].flatMap(({ key, id, sheet }) => {
    const b = sheet.kind === 'banner' ? { ...sheet.banner, margin: 0 } : sheet.kind === 'expected' ? sheet.item : null;
    const best = b && [...b.servants].sort((x, y) => y.rarity - x.rarity)[0], svt = b?.servants.find((x) => x.id === id) ?? best;
    return b && svt ? target(key, svt.name, svt, b.servants, b.end, `${b.margin ? '~ ' : ''}${date(t, b.end, true)}`, want) : [];
  });
  if (!found.length) return null;
  const goals = inOrder(found, order), quartz = plan(goals, s, now);
  const move = (i: number, by: number) => {
    const keys = goals.map((g) => g.key);
    [keys[i], keys[i + by]] = [keys[i + by], keys[i]];
    choices.save({ order: keys });
  };
  const ARROW = 'h-9 w-9 rounded-md border border-night-700 text-night-200 hover:border-gold-400 disabled:opacity-30';
  return (
    <details className="rounded-xl border border-gold-500/25 bg-night-900 p-3">
      <summary className="cursor-pointer font-semibold text-gold-300">{e.planTitle}</summary>
      <div className="mt-3 space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <Num label={e.quartzNow} value={s.quartz} onChange={(v) => savings.save({ quartz: v })} />
          <Num label={e.quartzTickets} value={s.tickets} onChange={(v) => savings.save({ tickets: v })} />
          <Num label={e.quartzMonthly} value={s.monthly} onChange={(v) => savings.save({ monthly: v })} />
        </div>
        <IncomePresets />
        <ol className="space-y-2">
          {goals.map((g, i) => {
            const n = summons(quartz[i], i ? 0 : Math.floor(s.tickets));   // tickets go to the first one
            const p = chance(n, usualRate(g.rarity, g.sharing), g.rarity >= 5 && g.sharing === 1);
            return (
              <li key={g.key} className="space-y-2 rounded-lg border border-night-700 p-3">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1"><span className="font-semibold text-night-50">{i + 1}. {g.name}</span> <span className="block text-xs text-night-400">{e.planBy(g.note)}</span></p>
                  <button className={ARROW} disabled={!i} onClick={() => move(i, -1)} aria-label={e.planUp(g.name)}>↑</button>
                  <button className={ARROW} disabled={i === goals.length - 1} onClick={() => move(i, 1)} aria-label={e.planDown(g.name)}>↓</button>
                </div>
                <div className="flex items-end gap-3">
                  <div className="w-28 shrink-0"><Num label={e.planWant} value={g.want} step={30} onChange={(v) => choices.save({ want: { ...want, [g.key]: v } })} /></div>
                  <p className="min-w-0 text-sm text-night-200">{e.planGets(quartz[i], n)} <b className={quartz[i] < g.want ? 'text-red-300' : 'text-gold-300'}>{Math.round(p * 100)}%</b></p>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-night-400">{e.planNote}</p>
      </div>
    </details>
  );
}
