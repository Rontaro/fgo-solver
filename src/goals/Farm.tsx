import { useMemo, useState, type ReactNode } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import { navigate, PATHS } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { hardness } from '../events/farm';
import { date } from '../events/format';
import { GiftList, useGifts } from '../events/gifts';
import type { MatsData } from '../events/mats';
import { choices, useNodes } from '../events/useNodes';
import { weekday, type Node } from '../events/where';
import { useT } from '../i18n';
import type { Region } from '../roster/types';
import type { SolverLoad } from '../solverui/SolverPage';
import { AP_A_DAY, farmPlan } from './farmPlan';
import type { Summons } from './GoalsPage';

const YEAR = 365 * 86400, TODAY = 5, TRIPS = 8;
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** How to get everything the goals lack: what the events give, the best nodes of today, and the whole plan. */
export function Farm({ region, lacks, mats, summons, onSolver }: {
  region: Region; lacks: ReadonlyMap<number, number>; mats: MatsData; summons: Summons | null; onSolver: (l: Omit<SolverLoad, 'n'>) => void;
}) {
  const t = useT(), g = t.goals, w = t.where;
  const { ready, error, cuts, cutsFailed, quests, events, always, reading, now } = useNodes(region);
  const { max, pods } = choices.use();
  const gifts = useGifts(summons?.live ?? null, summons?.data ?? null, now);
  const [wait, setWait] = useState(false);
  const [allTrips, setAllTrips] = useState(false);
  const lvOf = (n: Node) => quests.get(n.id)?.quest.lv;
  const levels = useMemo(() => [...new Set([...always, ...events].flatMap((n) => quests.get(n.id)?.quest.lv ?? []))].sort((a, b) => hardness(b) - hardness(a)), [always, events, quests]);
  const giftKey = [...gifts.given].join(';');
  const plan = useMemo(() => {
    if (!ready) return null;
    // Event items are over, and what the events will give need not be farmed
    const wanted = new Map([...lacks].filter(([id]) => id < 10000).map(([id, n]) => [id, n - (wait ? gifts.given.get(id) ?? 0 : 0)] as const).filter(([, n]) => n > 0));
    const fits = (n: Node) => (!max || hardness(quests.get(n.id)?.quest.lv) <= hardness(max)) && (pods || !n.also);
    return farmPlan(wanted, always.filter(fits), events.filter(fits), cuts, now, weekday(region, now));
  }, [ready, lacks, wait, giftKey, max, pods, always, events, cuts, quests, now, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = (x: number, digits = 0) => x.toLocaleString(t.locale, { maximumFractionDigits: digits });
  if (!lacks.size) return null;
  if (error) return <p role="alert" className="text-sm text-red-300">{t.app.loadError(region, error)}</p>;

  const open = (x: Node) => { onSolver({ quest: { id: x.id, phase: x.phase } }); navigate(PATHS.app); };
  const row = (x: Node, gets: readonly (readonly [number, number])[], line: ReactNode, digits: number) => {
    const { quest, war } = quests.get(x.id)!;
    return (
      <li key={x.id} className="space-y-2 rounded-xl border border-night-700 bg-night-900 p-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1"><h3 className="font-semibold text-night-50">{clean(quest.name)}</h3>
            <p className="text-xs text-night-400">{[war.warName, quest.spot && clean(quest.spot) !== clean(quest.name) ? quest.spot : ''].filter(Boolean).join(' · ')}</p></div>
          <LevelBadge lv={lvOf(x)} />
        </div>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm tabular-nums text-night-200">{line}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {gets.filter(([id]) => mats.items[id]).map(([id, k]) => (
            <span key={id} title={mats.items[id]!.name} className="flex items-center gap-1 rounded-md bg-night-800 pr-2 text-xs tabular-nums text-night-100"><FaceIcon face={mats.items[id]!.icon} name={mats.items[id]!.name} size={28} />{n(k, k < 10 ? digits : 0)}</span>
          ))}
          <button type="button" onClick={() => open(x)} className="btn-ghost ml-auto px-3 py-1.5 text-sm">{w.solver}</button>
        </div>
      </li>
    );
  };
  const days = (x: Node) => x.days !== undefined && w.notToday([1, 2, 3, 4, 5, 6, 0].filter((d) => (x.days! >> (d + 1)) & 1).map((d) => new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(t.locale, { weekday: 'short', timeZone: 'UTC' })).join(', '));
  return (
    <section className="space-y-4">
      <h2 className="rule-heading !text-xl">{g.farmTitle}</h2>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-night-200">
        <label className="flex items-center gap-2">{w.max}
          <select value={max} onChange={(e) => choices.save({ max: e.target.value })} className="rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50">
            <option value="">{w.any}</option>{(max && !levels.includes(max) ? [max, ...levels] : levels).map((l) => <option key={l} value={l}>Lv {l}</option>)}
          </select></label>
        {summons && <label className="flex items-center gap-2"><input type="checkbox" checked={wait} onChange={(e) => setWait(e.target.checked)} className="accent-gold-500" />{g.waitEvents}</label>}
      </div>
      {wait && gifts.loading && <p role="status" className="text-sm text-night-400">{g.readingEvents}</p>}
      {cutsFailed && <p className="text-xs text-amber-200">{w.cutsFailed}</p>}
      {!plan ? <p role="status" className="text-sm text-night-400">{t.events.loading}</p> : <>
        {plan.ap > 0 && <p className="rounded-lg bg-night-900 px-3 py-2 text-sm text-night-100">{g.apTotal(n(plan.ap), n(Math.ceil(plan.ap / AP_A_DAY)))}</p>}
        {!plan.ap && !plan.nowhere.length && <p className="text-sm text-emerald-300">{g.eventsEnough}</p>}
        {plan.today.length > 0 && <div className="space-y-2">
          <h3 className="font-semibold text-gold-300">{g.todayTitle}</h3><p className="text-xs text-night-400">{g.todayNote}</p>
          {reading > 0 && <p role="status" className="text-xs text-night-400">{w.events(reading)}</p>}
          <ol className="space-y-2">{plan.today.slice(0, TODAY).map((x) => row(x.node, x.gets, <>
            <b className={x.value > 1.005 ? 'text-emerald-300' : 'text-gold-300'}>{g.value(Math.round(x.value * 100))}</b>
            <span>{x.ap < x.node.ap && <s className="mr-1 text-night-500">{x.node.ap}</s>}{x.ap} AP</span>
            {x.end !== undefined && x.end < now + YEAR && <span className="text-emerald-300">{w.cut(date(t, x.end))}</span>}
            {events.includes(x.node) && <span className="text-gold-300">{w.event(date(t, quests.get(x.node.id)!.quest.closedAt))}</span>}
            {x.node.also && <span>{w.also(x.node.also.name, x.node.also.n)}</span>}
          </>, 2))}</ol>
        </div>}
        {plan.trips.length > 0 && <div className="space-y-2">
          <h3 className="font-semibold text-gold-300">{g.planTitle(plan.trips.length)}</h3><p className="text-xs text-night-400">{g.planNote}</p>
          <ol className="space-y-2">{plan.trips.slice(0, allTrips ? undefined : TRIPS).map((x) => row(x.node, x.gets, <>
            <b className="text-gold-300">{w.plan(n(x.runs), n(x.ap))}</b>{days(x.node) && <span className="text-amber-200">{days(x.node)}</span>}
          </>, 0))}</ol>
          {plan.trips.length > TRIPS && !allTrips && <button type="button" onClick={() => setAllTrips(true)} className="btn-ghost w-full px-3 py-2 text-sm">{w.more(plan.trips.length - TRIPS)}</button>}
        </div>}
        {plan.nowhere.length > 0 && <p className="text-sm text-night-300">{g.nowhere(plan.nowhere.flatMap((id) => mats.items[id]?.name ?? []).join(', '))}</p>}
      </>}
      {summons && <details className="rounded-xl border border-gold-500/25 bg-night-900 p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-gold-300">{g.eventsTitle}</summary>
        <div className="mt-3 space-y-4"><p className="text-xs text-night-400">{g.eventsNote}</p><GiftList gifts={gifts} lacking={lacks} mats={mats} /><p className="text-xs text-night-400">{t.events.matsNote}</p></div>
      </details>}
    </section>
  );
}
