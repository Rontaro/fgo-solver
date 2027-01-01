import { useEffect, useMemo, useState } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import type { Region } from '../data/types';
import { useT } from '../i18n';
import { hardness } from './farm';
import { date, timeLeft } from './format';
import { planMissions, readFoes, type Foes, type Mission, type RawFoes } from './missions';
import { stored } from './stored';
import { choices, useNodes } from './useNodes';
import { daysOf, type Node } from './where';

/** The missions the user has ticked as done (ids change every week: the old ones just stay unused). */
const ticked = stored<{ done: number[] }>('fgo-solver:missions', { done: [] });
const files = new Map<Region, Promise<Foes>>();
function loadFoes(region: Region): Promise<Foes> {
  const got = files.get(region) ?? fetch(`/data/${region}/foes.json`).then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return readFoes((await r.json()) as RawFoes);
  });
  files.set(region, got);
  got.catch(() => files.delete(region));
  return got;
}
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The week's master missions; on request, where to do them all for the least AP. */
export function Missions({ region, missions, now, onNode }: { region: Region; missions: { end: number; list: Mission[] }; now: number; onNode: (n: Node) => void }) {
  const t = useT(), m = t.events.missionPlan, { done } = ticked.use(), [asked, setAsked] = useState(false);
  const isDone = (id: number) => done.includes(id);
  const toggle = (id: number) => ticked.save({ done: isDone(id) ? done.filter((x) => x !== id) : [...done.filter((x) => missions.list.some((y) => y.id === x)), id] });
  const number = new Map(missions.list.map((x, i) => [x.id, i + 1]));
  return (
    <details className="rounded-xl border border-gold-500/25 bg-night-900 p-4">
      <summary className="cursor-pointer font-semibold text-night-50">{t.events.missions} <span className="font-normal text-gold-300">· {t.events.left(timeLeft(t, missions.end, now))}</span></summary>
      <ol className="mt-3 space-y-0.5 text-sm text-night-300">{missions.list.map((x) => (
        <li key={x.id}>
          <label className={`flex min-h-9 cursor-pointer items-start gap-2 py-1 ${isDone(x.id) ? 'text-night-500 line-through' : ''}`}>
            {x.all ? <span aria-hidden className="w-4 shrink-0" /> : <input type="checkbox" checked={isDone(x.id)} onChange={() => toggle(x.id)} aria-label={m.done(x.text)} className="mt-0.5 h-4 w-4 shrink-0 accent-gold-500" />}
            <span>{number.get(x.id)}. {x.text}</span>
          </label>
        </li>
      ))}</ol>
      {asked ? <Plan region={region} todo={missions.list.filter((x) => !x.all && !isDone(x.id))} number={number} now={now} end={missions.end} onNode={onNode} />
        : <button type="button" onClick={() => setAsked(true)} className="btn-primary mt-3 min-h-11 w-full px-4 font-semibold sm:w-auto">{m.ask}</button>}
    </details>
  );
}

function Plan({ region, todo, number, now, end, onNode }: { region: Region; todo: readonly Mission[]; number: ReadonlyMap<number, number>; now: number; end: number; onNode: (n: Node) => void }) {
  const t = useT(), m = t.events.missionPlan, w = t.where, { ready, error, cuts, cutsFailed, quests, always } = useNodes(region);
  const { max } = choices.use(), [foes, setFoes] = useState<Foes | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadFoes(region).then((f) => { if (alive) setFoes(f); }, (e: unknown) => { if (alive) setFailed(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [region]);
  const lvOf = (n: Node) => quests.get(n.id)?.quest.lv;
  const levels = useMemo(() => [...new Set(always.flatMap((n) => quests.get(n.id)?.quest.lv ?? []))].sort((a, b) => hardness(b) - hardness(a)), [always, quests]);
  const plan = useMemo(() => (foes ? planMissions(todo, foes, always.filter((n) => !max || hardness(quests.get(n.id)?.quest.lv) <= hardness(max)), cuts, region, now, end) : null),
    [foes, todo, always, max, quests, cuts, region, now, end]);
  if (error ?? failed) return <p role="alert" className="mt-3 text-sm text-red-300">{t.app.loadError(region, (error ?? failed)!)}</p>;
  if (!ready || !plan) return <p role="status" className="mt-3 text-sm text-night-400">{t.events.loading}</p>;
  const nums = (ids: Iterable<number>) => [...ids].map((id) => number.get(id)!).sort((a, b) => a - b).join(', ');
  const unread = todo.filter((x) => !x.goal).map((x) => x.id), runs = plan.runs.reduce((n, r) => n + r.times, 0);
  return (
    <div className="mt-4 space-y-3 border-t border-night-700 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gold-300">{runs ? m.total(runs, plan.ap) : m.nothing}</h3>
        <label className="flex items-center gap-2 text-sm text-night-200">{w.max}
          <select value={max} onChange={(e) => choices.save({ max: e.target.value })} className="rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50">
            <option value="">{w.any}</option>{(max && !levels.includes(max) ? [max, ...levels] : levels).map((l) => <option key={l} value={l}>Lv {l}</option>)}
          </select></label>
      </div>
      <ol className="space-y-2">{plan.runs.map((r) => {
        const { quest, war } = quests.get(r.node.id)!;
        return (
          <li key={r.node.id} className="space-y-2 rounded-lg border border-night-700 bg-night-950/40 p-3">
            <div className="flex items-start gap-3">
              <b className="shrink-0 font-display text-lg text-gold-400">×{r.times}</b>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-night-50">{clean(quest.name)}</p>
                <p className="text-xs text-night-400">{[war.warName, quest.spot && clean(quest.spot) !== clean(quest.name) ? quest.spot : ''].filter(Boolean).join(' · ')}</p>
              </div>
              <LevelBadge lv={lvOf(r.node)} />
            </div>
            <p className="text-sm tabular-nums text-night-200">
              {r.ap < r.node.ap && <s className="mr-1 text-night-500">{r.node.ap}</s>}{r.ap} AP{r.end !== undefined && r.end < end && ` (${w.cut(date(t, r.end))})`} · {m.each} {[...r.gives].sort((a, b) => number.get(a[0])! - number.get(b[0])!).map(([id, n]) => m.gives(number.get(id)!, n)).join(', ')}
              {r.node.days !== undefined && <span className="text-amber-200"> · {w.notToday(daysOf(r.node.days).map((d) => new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(t.locale, { weekday: 'short', timeZone: 'UTC' })).join(', '))}</span>}
            </p>
            <button type="button" onClick={() => onNode(r.node)} className="btn-ghost min-h-9 px-3 py-1.5 text-sm">{w.solver}</button>
          </li>
        );
      })}</ol>
      {plan.missing.length > 0 && <p className="text-sm text-amber-200">{m.missing(nums(plan.missing))}</p>}
      {unread.length > 0 && <p className="text-sm text-amber-200">{m.unread(nums(unread))}</p>}
      {cutsFailed && <p className="text-xs text-amber-200">{w.cutsFailed}</p>}
      <p className="text-xs text-night-400">{m.note}</p>
    </div>
  );
}
