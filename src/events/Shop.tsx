import { FaceIcon } from '../app/ServantIcon';
import { LevelBadge } from '../app/LevelBadge';
import { NumberInput } from '../app/NumberInput';
import type { Region } from '../data/types';
import { useT } from '../i18n';
import { Icon } from './DropList';
import type { Drops, ShopGroup, ShopItem } from './drops';
import { farmPlan, hardness } from './farm';
import { stored } from './stored';

export interface FarmNode { id: number; name: string; lv?: string }
/** What the user said about one event: absent = everything with a limit, nothing owned, no bonus, every node. */
interface Choice { have?: Record<number, number>; bonus?: Record<number, number>; buy?: Record<number, number>; max?: string }
const EMPTY: Choice = {};
const KEEP = 8; // events remembered
const choices = stored<{ events: Record<string, Choice> }>('fgo-solver:shop', { events: {} });
const MAX_COUNT = 9999, AP_SECONDS = 300;

const wanted = (c: Choice, i: ShopItem) => Math.min(c.buy?.[i.key] ?? i.limit, i.limit || MAX_COUNT);
const input = 'rounded border border-night-700 bg-night-950 px-2 py-1 text-right text-base tabular-nums text-night-50';

/** An event's shop: what to buy, what one has, and the runs that pay for it. Without `nodes` (events still to come) only the list. */
export function Shop({ id, shop, region, nodes, drops, loading, seconds, onOpen, onNode }: {
  id: number; shop: readonly ShopGroup[]; region: Region; nodes?: readonly FarmNode[]; drops?: ReadonlyMap<number, Drops>; loading?: boolean;
  /** How long the event can still be farmed. */
  seconds?: number; onOpen?: () => void; onNode?: (id: number) => void;
}) {
  const t = useT(), e = t.events, name = `${region}.${id}`;
  const { events } = choices.use(), c = events[name] ?? EMPTY;
  if (!shop.length) return null;
  const save = (patch: Choice) => {
    const rest = Object.entries(events).filter(([k]) => k !== name).slice(1 - KEEP);
    choices.save({ events: { ...Object.fromEntries(rest), [name]: { ...c, ...patch } } });
  };
  const buy = (list: [ShopItem, number][]) => save({ buy: { ...c.buy, ...Object.fromEntries(list.map(([i, n]) => [i.key, n])) } });
  const n = (x: number) => x.toLocaleString(t.locale);
  const cost = (g: ShopGroup) => g.items.reduce((a, i) => a + wanted(c, i) * i.price, 0);
  const levels = [...new Set((nodes ?? []).flatMap((x) => (x.lv ? [x.lv] : [])))].sort((a, b) => hardness(b) - hardness(a));
  const max = c.max && levels.includes(c.max) ? c.max : levels[0];
  const can = new Map([...(drops ?? [])].filter(([k]) => hardness(nodes?.find((x) => x.id === k)?.lv) <= hardness(max)));
  const needs = shop.map((g) => ({ id: g.id, need: Math.max(0, cost(g) - (c.have?.[g.id] ?? 0)), bonus: c.bonus?.[g.id] ?? 0 }));
  const farmed = new Set([...(drops?.values() ?? [])].flatMap((d) => (d.ap ? d.list.filter((x) => !x.svt).map((x) => x.id) : [])));
  const planned = shop.some((g) => farmed.has(g.id));
  const plan = planned ? farmPlan(needs, can) : null;
  const short = plan ? shop.filter((g) => plan.missing.includes(g.id)) : [];

  return (
    <details className="rounded-lg border border-gold-500/40 p-3" onToggle={(x) => { if (x.currentTarget.open) onOpen?.(); }}>
      <summary className="cursor-pointer text-sm font-semibold text-gold-300">{nodes?.length ? e.shopPlan : e.shop(shop.reduce((a, g) => a + g.items.length, 0))}</summary>
      <div className="mt-3 space-y-4 text-sm">
        {loading && <p className="text-xs text-night-400">{e.loading}</p>}
        {plan && !loading && (
          <section className="space-y-2 rounded-lg bg-night-950/60 p-3" aria-live="polite">
            <h3 className="font-semibold text-night-50">{plan.runs.length ? e.planRuns(n(plan.runs.reduce((a, r) => a + r.times, 0)), n(plan.ap)) : short.length ? e.planStuck : e.planDone}</h3>
            {plan.runs.length > 0 && <ul className="space-y-1.5">{plan.runs.map((r) => {
              const node = nodes?.find((x) => x.id === r.node);
              return (
                <li key={r.node}><button type="button" onClick={() => onNode?.(r.node)} className="flex w-full items-center gap-2 rounded border border-night-700 px-2 py-1.5 text-left hover:border-gold-500">
                  <b className="min-w-12 shrink-0 tabular-nums text-gold-300">×{n(r.times)}</b><span className="min-w-0 flex-1">{node?.name}</span><LevelBadge lv={node?.lv} />
                </button></li>
              );
            })}</ul>}
            {plan.runs.length > 0 && seconds !== undefined && seconds > 0 && <p className="text-xs text-night-300">{e.planAp(n(Math.floor(seconds / AP_SECONDS)))}</p>}
            {short.length > 0 && <p className="text-xs text-amber-200">{e.planMissing(short.map((g) => g.name).join(', '))}</p>}
            {levels.length > 1 && (
              <label className="flex flex-wrap items-center gap-2 text-xs text-night-200">{e.planMax}
                <select value={max} onChange={(x) => save({ max: x.target.value })} className="rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50">
                  {levels.map((l) => <option key={l} value={l}>Lv {l}</option>)}
                </select>
              </label>
            )}
          </section>
        )}
        {shop.map((g) => (
          <section key={g.id} className="space-y-2">
            <h3 className="flex items-center gap-2 font-semibold text-night-50">
              <FaceIcon face={g.icon} name={g.name} size={34} />
              <span className="min-w-0 flex-1">{g.name}<span className="block text-xs font-normal text-night-300">{e.shopNeed} <b className="text-gold-300">{n(cost(g))}</b></span></span>
              {plan && <button type="button" onClick={() => buy(g.items.map((i) => [i, cost(g) ? 0 : i.limit]))} className="shrink-0 rounded border border-night-600 px-2 py-1 text-xs font-normal text-night-200 hover:border-gold-500">
                {cost(g) ? e.shopNone : e.shopEvery}</button>}
            </h3>
            {plan && (
              <p className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-night-200">
                <label className="flex items-center gap-2">{e.shopHave}
                  <NumberInput value={c.have?.[g.id] ?? 0} min={0} max={999999} empty={0} className={`${input} w-24`} onChange={(v) => save({ have: { ...c.have, [g.id]: v } })} /></label>
                {farmed.has(g.id) && <label className="flex items-center gap-2">{e.shopBonus}
                  <NumberInput value={c.bonus?.[g.id] ?? 0} min={0} max={99} empty={0} className={`${input} w-16`} onChange={(v) => save({ bonus: { ...c.bonus, [g.id]: v } })} /></label>}
              </p>
            )}
            <ul className="divide-y divide-night-800 rounded-lg bg-night-950/50 px-2">{g.items.map((i) => (
              <li key={i.key} className={`flex items-center gap-2 py-1.5 ${wanted(c, i) || !plan ? '' : 'opacity-60'}`}>
                <Icon region={region} svt={i.svt} id={i.id} name={i.name} size={32} shop={shop} />
                <span className="min-w-0 flex-1">{i.name}{i.set > 1 && ` ×${n(i.set)}`}
                  <span className="block text-xs text-night-400">{i.limit === 1 ? e.shopOnce(n(i.price)) : i.limit ? e.shopLimit(n(i.limit), n(i.price)) : e.shopNoLimit(n(i.price))}</span></span>
                {!plan ? i.limit > 0 && <span className="shrink-0 tabular-nums text-gold-300">{n(i.limit * i.price)}</span>
                  : i.limit === 1 ? <input type="checkbox" checked={wanted(c, i) > 0} aria-label={i.name} onChange={(x) => buy([[i, x.target.checked ? 1 : 0]])} className="mr-2 size-6 shrink-0 accent-gold-500" />
                    : <NumberInput value={wanted(c, i)} min={0} max={i.limit || MAX_COUNT} empty={0} label={i.name} className={`${input} w-16 shrink-0`} onChange={(v) => buy([[i, v]])} />}
              </li>
            ))}</ul>
          </section>
        ))}
        <p className="text-xs text-night-400">{plan ? e.shopNotePlan : e.shopNote}</p>
      </div>
    </details>
  );
}
