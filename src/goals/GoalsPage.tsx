import { useEffect, useMemo, useState } from 'react';
import { Link } from '../app/Link';
import { NumberInput } from '../app/NumberInput';
import { useRegionData } from '../app/RegionData';
import { dropsPath, PATHS, servantPath } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { ServantSearch } from '../app/ServantSearch';
import { loadForecast, loadLive, type Forecast, type Live, type Servant } from '../events/atlas';
import { ServantStar } from '../events/FollowSection';
import { date, mainRateUps, rateUpsOf } from '../events/format';
import { RateUpList } from '../events/RateUpList';
import { loadMats, type MatsData } from '../events/mats';
import { useT } from '../i18n';
import { IdbRosterStore } from '../roster/store';
import type { Goal, Region, RosterDoc } from '../roster/types';
import type { SolverLoad } from '../solverui/SolverPage';
import { Farm } from './Farm';
import { History } from './History';
import { APPENDS, levelsOf, moved, newGoal, isReady, planGoals, type Plan, type Step } from './goals';

const rosters = new IdbRosterStore();
/** The banners of NA, known or expected. */
export interface Summons { data: Forecast; live: Live | null; now: number }
type Svt = Pick<Servant, 'id' | 'collectionNo' | 'name' | 'face' | 'className' | 'rarity'>;
const INPUT = 'w-14 rounded border border-night-700 bg-night-950 px-1.5 py-1 text-right text-base tabular-nums text-night-50';
const SMALL = 'min-h-9 min-w-9 rounded-md border border-night-700 px-2 text-sm text-night-200 hover:border-gold-400 disabled:opacity-30';

/** /goals: the servants to raise, in order, what they still take and where to get it. */
export function GoalsPage({ region, onSolver, onAdvice }: { region: Region; onAdvice: () => void; onSolver: (l: Omit<SolverLoad, 'n'>) => void }) {
  const t = useT(), g = t.goals;
  const { data, error: dataError } = useRegionData();
  const [mats, setMats] = useState<MatsData | null>(null);
  const [doc, setDoc] = useState<RosterDoc | null>(null);
  const [summons, setSummons] = useState<Summons | null>(null);
  const coming = useMemo(() => summons?.data.all ?? [], [summons]);
  const [noBanners, setNoBanners] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [asked, setAsked] = useState(() => Number(new URLSearchParams(window.location.search).get('add')) || null);

  useEffect(() => {
    let alive = true;
    const fail = (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); };
    loadMats().then((m) => { if (alive) setMats(m); }, fail);
    rosters.load(region).then((d) => { if (alive) setDoc(d); }, fail);
    // Servants that are out on JP only can be prepared for, and the next banners are known in advance on NA alone.
    // Without them the page still works; without the live ones the estimates are still worth showing.
    if (region === 'NA') Promise.all([loadForecast(), loadLive('NA').catch(() => null)]).then(
      ([forecast, live]) => { if (alive) setSummons({ data: forecast, live, now: Date.now() / 1000 }); }, () => { if (alive) setNoBanners(true); });
    return () => { alive = false; };
  }, [region]);

  const servants = useMemo(() => {
    const out = new Map<number, Svt>(coming.map((s) => [s.collectionNo, s]));
    for (const s of data?.servants.values() ?? []) out.set(s.collectionNo, s);
    return out;
  }, [coming, data]);
  const goals = useMemo(() => doc?.goals ?? [], [doc]);
  const plan = useMemo(() => (mats && doc ? planGoals(goals, doc.servants, mats, (no) => servants.get(no)?.rarity, doc.items) : null), [mats, doc, goals, servants]);

  const update = (next: RosterDoc) => { setDoc(next); void rosters.save(next); };
  const setGoals = (list: Goal[]) => { if (doc) update({ ...doc, goals: list }); };
  const addGoal = (no: number) => {
    const s = servants.get(no);
    if (!doc || !s) return;
    if (!goals.some((x) => x.collectionNo === no)) setGoals([...goals, newGoal(levelsOf(no, doc.servants), s.rarity)]);
    setEditing(no);
  };
  // "Add to the goals" on a servant's page leads here
  useEffect(() => {
    if (asked === null || !doc || !servants.has(asked)) return;
    window.history.replaceState(null, '', PATHS.goals);
    setAsked(null);
    addGoal(asked);
  }, [asked, doc, servants]); // eslint-disable-line react-hooks/exhaustive-deps

  const failed = error ?? dataError;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-gold-300">{g.title}</h1>
        <p className="text-sm text-night-300">{g.intro}</p>
      </header>
      {failed && <p role="alert" className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">{t.app.loadError(region, failed)}</p>}
      {!failed && (!plan || !data) && <p role="status" className="text-sm text-night-400">{t.events.loading}</p>}
      {plan && data && mats && doc && <>
        <ServantSearch items={[...servants.values()].filter((s) => mats.servants[s.collectionNo] && !goals.some((x) => x.collectionNo === s.collectionNo))} onPick={(s) => addGoal(s.collectionNo)} placeholder={g.add}
          sub={(s) => `${s.rarity}★ · ${!data.servants.has(s.collectionNo) ? g.coming(region) : doc.servants.some((o) => o.collectionNo === s.collectionNo) ? g.owned : g.notOwned}`} />
        {noBanners && <p className="text-sm text-amber-300">{g.noBanners}</p>}
        {summons && !summons.live && <p className="text-sm text-amber-300">{t.servant.noLive}</p>}
        {!goals.length && <p className="text-sm text-night-400">{g.empty}</p>}
        {doc.servants.length > 0 && <button type="button" onClick={onAdvice} className="text-sm text-gold-300 hover:underline">{g.advice} →</button>}
        <ol className="space-y-3">{plan.steps.map((s, i) => {
          const no = s.goal.collectionNo;
          return (
            <Card key={no} step={s} svt={servants.get(no)} summons={summons} mats={mats} first={i === 0} last={i === goals.length - 1} open={editing === no} out={data.servants.has(no)}
              onOpen={() => setEditing(editing === no ? null : no)} onMove={(by) => setGoals(moved(goals, no, by))} onRemove={() => setGoals(goals.filter((x) => x.collectionNo !== no))}
              onChange={(x) => setGoals(goals.map((y) => (y.collectionNo === no ? { ...y, ...x } : y)))} />
          );
        })}</ol>
        {goals.length > 0 && <Shopping plan={plan} mats={mats} have={doc.items ?? {}} onHave={(id, n) => update({ ...doc, items: { ...doc.items, [id]: n } })} />}
        {goals.length > 0 && <Farm region={region} lacks={plan.lacks} mats={mats} summons={summons} onSolver={onSolver} />}
        {doc.servants.length > 0 && <History history={doc.history ?? []} goals={goals} mats={mats} nameOf={(no) => servants.get(no)?.name ?? `#${no}`} />}
        {goals.length > 0 && <p className="text-xs text-night-400">{g.note}</p>}
      </>}
    </div>
  );
}

function Card({ step: s, svt, summons, mats, first, last, open, out, onOpen, onMove, onRemove, onChange }: {
  step: Step; svt: Svt | undefined; summons: Summons | null; mats: MatsData; first: boolean; last: boolean; open: boolean; out: boolean;
  onOpen: () => void; onMove: (by: 1 | -1) => void; onRemove: () => void; onChange: (x: Partial<Goal>) => void;
}) {
  const t = useT(), g = t.goals, { goal, now } = s, name = svt?.name ?? `#${goal.collectionNo}`;
  const changes = [
    ...(goal.lv > now.lv ? [`Lv ${now.lv} → ${goal.lv}`] : []),
    ...(goal.skillLv.some((l, i) => l > now.skillLv[i]!) ? [`${g.skills} ${now.skillLv.join('/')} → ${goal.skillLv.map((l, i) => Math.max(l, now.skillLv[i]!)).join('/')}`] : []),
    ...APPENDS.flatMap((k) => (goal[k] > now[k] ? [`${g.append(k[6]!)} ${now[k]} → ${goal[k]}`] : [])),
  ];
  const ready = isReady(s), short = s.hasCoins !== undefined && s.hasCoins < s.coins;
  const setSkill = (i: number, v: number) => onChange({ skillLv: goal.skillLv.map((l, j) => (j === i ? v : l)) as Goal['skillLv'] });
  return (
    <li className={`space-y-3 rounded-xl border bg-night-900 p-3 ${ready || s.done ? 'border-emerald-700' : 'border-gold-500/25'}`}>
      <div className="flex items-center gap-3">
        <FaceIcon face={svt?.face ?? ''} name={name} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-night-50">{out ? <Link to={servantPath(goal.collectionNo)} className="hover:text-gold-300">{name}</Link> : name}{!s.owned && <span className="ml-2 text-xs font-normal text-night-400">{g.notOwned}</span>}</p>
          <p className="text-sm text-night-300">{changes.join(' · ')}</p>
          <p className={`text-sm ${s.done || ready ? 'text-emerald-300' : 'text-amber-300'}`}>{s.done ? g.done : s.need === null ? g.unknown : ready ? g.ready : s.lacks.size ? g.lacks(s.lacks.size) : g.onlyCoins}</p>
        </div>
      </div>
      {s.lacks.size > 0 && <ul className="flex flex-wrap gap-1.5">{sorted(s.lacks, mats).map(([id, n]) => <li key={id}><Chip id={id} n={n} mats={mats} /></li>)}</ul>}
      {(s.grails > 0 || s.coins > 0) && !s.done && <p className="text-xs text-night-400">{[...(s.grails ? [g.grails(s.grails)] : []), ...(s.coins ? [s.hasCoins === undefined ? g.coins(s.coins) : short ? g.coinsShort(s.coins - s.hasCoins, s.hasCoins) : g.coinsEnough(s.coins, s.hasCoins)] : [])].join(' · ')}</p>}
      {svt && summons && <Banners svt={svt} summons={summons} owned={s.owned} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onOpen} aria-expanded={open} className={SMALL}>{open ? g.close : g.edit}</button>
        <button type="button" onClick={() => onMove(-1)} disabled={first} aria-label={g.up(name)} title={g.up(name)} className={SMALL}>↑</button>
        <button type="button" onClick={() => onMove(1)} disabled={last} aria-label={g.down(name)} title={g.down(name)} className={SMALL}>↓</button>
        <button type="button" onClick={onRemove} aria-label={g.remove(name)} className={`${SMALL} ml-auto`}>{g.removeShort}</button>
      </div>
      {open && <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-t border-night-800 pt-3 text-xs text-night-300">
        <label className="space-y-1"><span className="block">{g.level}</span><NumberInput value={goal.lv} min={1} max={120} onChange={(lv) => onChange({ lv })} className={INPUT} /></label>
        <fieldset className="space-y-1"><legend>{g.skills}</legend><div className="flex gap-1.5">{goal.skillLv.map((l, i) => <NumberInput key={i} value={l} min={1} max={10} onChange={(v) => setSkill(i, v)} label={`${g.skills} ${i + 1}`} className={INPUT} />)}</div></fieldset>
        {APPENDS.map((k) => <label key={k} className="space-y-1"><span className="block">{g.append(k[6]!)}</span><NumberInput value={goal[k]} min={0} max={10} empty={0} onChange={(v) => onChange({ [k]: v })} className={INPUT} /></label>)}
      </div>}
    </li>
  );
}

/** When to summon a servant: in sight for one that is not owned, one tap away for the copies of the others. */
function Banners({ svt, summons, owned }: { svt: Svt; summons: Summons; owned: boolean }) {
  const t = useT(), g = t.goals;
  const rows = rateUpsOf(t, svt.id, summons.live, summons.data, summons.now), last = summons.data.last.get(svt.id);
  const first = owned ? [] : mainRateUps(rows), rest = rows.filter((r) => !first.includes(r));
  const lastNote = <p className="text-xs text-night-400 first-letter:uppercase">{last ? t.events.lastOnNa(date(t, last, true)) : t.events.neverOnNa}</p>;
  if (owned && !rows.length) return null;
  return (
    <div className="space-y-2 text-sm">
      {!owned && <>
        <div className="flex items-center justify-between gap-2"><p className="font-semibold text-night-200">{g.nextBanners}</p><ServantStar servant={svt} /></div>
        {rows.length ? <RateUpList rows={first} /> : <p className="text-night-300">{t.events.notFound}</p>}
        {lastNote}
      </>}
      {rest.length > 0 && <details className="space-y-2"><summary className="cursor-pointer py-1 text-night-300">{owned ? g.bannersCount(rest.length) : g.moreBanners(rest.length)}</summary>
        {owned && lastNote}<RateUpList rows={rest} /></details>}
    </div>
  );
}

const sorted = (l: ReadonlyMap<number, number>, mats: MatsData) => [...l].filter(([id]) => mats.items[id]).sort(([a], [b]) => (mats.items[a]!.pri ?? a) - (mats.items[b]!.pri ?? b));
/** The best nodes for a material, with how many are wanted already written. Event items cannot be farmed any more. */
const farm = (id: number, n: number) => (id < 10000 ? `${dropsPath(id)}?need=${n}` : null);

function Chip({ id, n, mats }: { id: number; n: number; mats: MatsData }) {
  const t = useT(), { name, icon } = mats.items[id]!, to = farm(id, n);
  const cls = 'flex min-h-9 items-center gap-1.5 rounded-md bg-night-800 pr-2 text-xs tabular-nums text-night-100', inside = <><FaceIcon face={icon} name={name} size={32} />{n.toLocaleString(t.locale)}</>;
  return to ? <Link to={to} title={t.where.find(name)} className={`${cls} hover:text-gold-300`}>{inside}</Link> : <span title={name} className={cls}>{inside}</span>;
}

/** Everything the goals take, all together. */
function Shopping({ plan, mats, have, onHave }: { plan: Plan; mats: MatsData; have: Record<number, number>; onHave: (id: number, n: number) => void }) {
  const t = useT(), g = t.goals;
  const [all, setAll] = useState(false);
  const rows = sorted(all ? plan.total : plan.lacks, mats), n = (x: number) => x.toLocaleString(t.locale);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="rule-heading !text-xl">{g.listTitle}</h2>
        <label className="flex items-center gap-2 text-sm text-night-200"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="accent-gold-500" />{g.showAll}</label>
      </div>
      {!rows.length && <p className="text-sm text-emerald-300">{g.enough}</p>}
      <ul className="space-y-2">{rows.map(([id]) => {
        const { name, icon } = mats.items[id]!, lack = plan.lacks.get(id) ?? 0, to = lack ? farm(id, lack) : null;
        return (
          <li key={id} className="flex items-center gap-3 rounded-lg bg-night-900 p-2">
            <FaceIcon face={icon} name="" size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-night-50">{name}</p>
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-night-400">
                <NumberInput value={have[id] ?? 0} min={0} max={99999} empty={0} onChange={(v) => onHave(id, v)} label={g.have(name)} className="w-16 rounded border border-night-700 bg-night-950 px-1.5 py-0.5 text-right text-sm tabular-nums text-night-50" />
                / {n(plan.total.get(id) ?? 0)} <span className={lack ? 'font-semibold text-gold-300' : 'text-emerald-400'}>{lack ? g.missing(n(lack)) : g.ok}</span>
              </p>
            </div>
            {to && <Link to={to} title={t.where.find(name)} className="btn-ghost shrink-0 px-3 py-1.5 text-sm">{g.farm}</Link>}
          </li>
        );
      })}</ul>
    </section>
  );
}
