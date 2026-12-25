import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import { FaceIcon } from '../app/ServantIcon';
import { ServantSearch } from '../app/ServantSearch';
import type { Region } from '../data/types';
import { useRegionData } from '../app/RegionData';
import { navigate, PATHS } from '../app/router';
import { useT } from '../i18n';
import { IdbRosterStore } from '../roster/store';
import { lastPhase } from '../solverui/questSearch';
import type { SolverLoad } from '../solverui/SolverPage';
import {
  loadDetail, loadDrops, loadForecast, loadLive, loadNp, nextReset, small,
  type Banner, type EventDetail, type ExpectedItem, type Forecast, type GameEvent, type Gssr, type GssrPool, type Live, type NoblePhantasm, type Servant,
} from './atlas';
import { downloadIcs, type CalendarEntry } from './calendar';
import { DropList } from './DropList';
import { Shop } from './Shop';
import type { Drops } from './drops';
import { pinOf, samePin, togglePin, useFollow, type Pin } from './follow';
import { FollowSection, ServantStar, StarButton } from './FollowSection';
import { bannerName, className, date, dateTime, itemName, rateUpsOf, timeLeft, type Sheet } from './format';
import { poolName } from './pools';
import { Materials } from './Materials';
import { QuartzCalc } from './QuartzCalc';
import { QuartzPlan } from './QuartzPlan';

type OpenSolver = (l: Omit<SolverLoad, 'n'>) => void;

const MONTHS_STEP = 3;
const CARD_BG = { arts: 'bg-blue-700', buster: 'bg-red-700', quick: 'bg-green-700' };

/** Seconds, updated every 30 s and as soon as the page is looked at again. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000);
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

/** `load`'s result; asked again every 6 hours the page stays open (the loaders keep their own copy). */
function useLoad<T>(load: () => Promise<T>, slot: number): { data: T | null; error: string | null; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const ref = useRef(load);
  useEffect(() => {
    let alive = true;
    ref.current().then(
      (d) => { if (alive) { setData(d); setError(null); } },
      (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { alive = false; };
  }, [slot, n]);
  return { data, error, retry: () => { setError(null); setN((x) => x + 1); } };
}

/** An Atlas picture through the resizer, else the original, else nothing (a few event banners do not exist). */
function Picture({ url, width, className: cls }: { url: string; width: number; className: string }) {
  const [step, setStep] = useState(0);
  if (step > 1) return null;
  return <img src={step ? url : small(url, width)} alt="" loading="lazy" decoding="async" onError={() => setStep(step + 1)} className={cls} />;
}

const Stars = ({ n }: { n: number }) => <span className="text-gold-400" aria-label={`${n}★`}>{'★'.repeat(n)}</span>;

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="rule-heading !text-xl">{children}</h2>;
}

function BannerCard({ banner: b, now, onOpen }: { banner: Banner; now: number; onOpen: () => void }) {
  const t = useT();
  const soon = b.start > now;
  return (
    <button onClick={onOpen} className="overflow-hidden rounded-xl border border-gold-500/25 bg-night-900 text-left transition hover:border-gold-400">
      <Picture url={b.img} width={800} className="aspect-[2.33] w-full bg-night-800 object-cover" />
      <div className="space-y-2 p-3">
        <p className="line-clamp-2 text-sm font-semibold text-night-50">{bannerName(t, b.name, b.servants)}</p>
        <div className="flex items-center gap-1.5">
          {b.servants.map((s) => <FaceIcon key={s.id} face={s.face} name={s.name} size={32} />)}
          <span className={`ml-auto text-right text-sm font-semibold ${soon ? 'text-emerald-300' : 'text-gold-300'}`}>
            {soon ? t.events.from(dateTime(t, b.start)) : t.events.left(timeLeft(t, b.end, now))}
          </span>
        </div>
      </div>
    </button>
  );
}

function EventCard({ event: e, now, big, onOpen }: { event: GameEvent; now: number; big?: boolean; onOpen: () => void }) {
  const t = useT();
  const servants = e.detail?.servants ?? [];
  return (
    <button onClick={onOpen} className="block w-full overflow-hidden rounded-xl border border-gold-500/25 bg-night-900 text-left transition hover:border-gold-400">
      {e.detail?.banner && <Picture url={e.detail.banner} width={big ? 1000 : 640} className="w-full bg-night-800" />}
      <div className="space-y-1.5 p-3">
        <p className={`font-semibold text-night-50 ${big ? 'text-lg' : 'text-sm'}`}>{e.name}</p>
        <p className="text-sm text-night-400">
          <span className={`font-semibold text-gold-300 ${big ? 'text-2xl' : ''}`}>{timeLeft(t, e.start > now ? e.start : e.end, now)}</span>
          {' '}{e.start > now ? t.events.toStart(dateTime(t, e.start)) : t.events.until(dateTime(t, e.end))}
        </p>
        {servants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {servants.slice(0, 6).map((s) => <FaceIcon key={s.id} face={s.face} name={s.name} size={32} />)}
            {servants.length > 6 && <span className="text-xs text-night-400">+{servants.length - 6}</span>}
          </div>
        )}
      </div>
    </button>
  );
}

function Chips({ list, now, onOpen }: { list: GameEvent[]; now: number; onOpen: (e: GameEvent) => void }) {
  const t = useT();
  return (
    <ul className="space-y-2">
      {list.map((e) => (
        <li key={e.id}>
          <button onClick={() => onOpen(e)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-night-700 bg-night-900 px-3 py-2 text-left text-sm hover:border-gold-500/50">
            <span className="min-w-0 break-words">{e.name}</span>
            <span className="shrink-0 text-night-400">{e.start > now ? t.events.from(date(t, e.start)) : t.events.left(timeLeft(t, e.end, now))}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ExpectedRow({ item: x, now, onOpen }: { item: ExpectedItem; now: number; onOpen: () => void }) {
  const t = useT();
  const event = x.kind === 'event', gssr = x.kind === 'gssr';
  return (
    <button onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left hover:border-gold-400 ${event || gssr ? 'border-gold-500/40 bg-night-800/60' : 'border-night-700 bg-night-900'}`}>
      <span className="w-14 shrink-0 text-center text-sm font-semibold text-gold-300">{x.at < now ? t.events.anyDay : `~ ${date(t, x.at)}`}</span>
      <span className="min-w-0 flex-1">
        <span className={`line-clamp-2 break-words text-sm ${event || gssr ? 'font-semibold text-night-50' : 'text-night-200'}`}>{gssr ? t.events.gssr : bannerName(t, x.name, x.servants)}</span>
        <span className="text-xs text-night-400">{event ? t.events.event : gssr ? t.events.pools(x.pools!.length) : x.rotation ? t.events.rotation : t.events.banner} · {t.events.onJp(date(t, x.jpAt, true))}</span>
      </span>
      {x.servants.length > 0 && <span className="flex shrink-0 -space-x-2">{x.servants.slice(0, 3).map((s) => <FaceIcon key={s.id} face={s.face} name={s.name} size={32} />)}</span>}
    </button>
  );
}

function ForecastSection({ slot, now, onOpen }: { slot: number; now: number; onOpen: (x: ExpectedItem) => void }) {
  const t = useT();
  const { data, error, retry } = useLoad<Forecast>(loadForecast, slot);
  const [shown, setShown] = useState(MONTHS_STEP);
  const [eventsOnly, setEventsOnly] = useState(false);
  const row = (x: ExpectedItem) => <ExpectedRow key={`${x.kind}${x.id}`} item={x} now={now} onOpen={() => onOpen(x)} />;
  // the rate-ups of an event are listed under it
  const byEvent = new Map<number, ExpectedItem[]>();
  const months = new Map<string, ExpectedItem[]>();
  for (const x of data?.items ?? []) {
    if ((eventsOnly && x.kind !== 'event') || x.rotation || x.end < now || (x.kind === 'banner' && x.at < now)) continue;
    if (x.eventId) { byEvent.set(x.eventId, [...(byEvent.get(x.eventId) ?? []), x]); continue; }
    const key = new Date(Math.max(x.at, now) * 1000).toLocaleDateString(t.locale, { month: 'long', year: 'numeric' });
    months.set(key, [...(months.get(key) ?? []), x]);
  }
  return (
    <section className="space-y-4">
      <Heading>{t.events.expected}</Heading>
      <p className="text-sm text-night-400">{t.events.expectedNote}</p>
      <label className="flex items-center gap-2 text-sm text-night-300">
        <input type="checkbox" checked={eventsOnly} onChange={(e) => setEventsOnly(e.target.checked)} className="accent-gold-500" />
        {t.events.eventsOnly}
      </label>
      {error && <Failed error={error} retry={retry} />}
      {!data && !error && <p className="text-night-400">{t.events.loading}</p>}
      {data?.stale && <Stale at={data.at} />}
      {[...months].slice(0, shown).map(([month, items]) => (
        <div key={month} className="space-y-2">
          <h3 className="font-display font-semibold capitalize text-gold-300">{month}</h3>
          {items.map((x) => {
            const during = byEvent.get(x.id);
            return (
              <div key={`${x.kind}${x.id}`} className="space-y-2">
                {row(x)}
                {x.kind === 'event' && during && (
                  <details className="ml-4 border-l border-gold-500/30 pl-3">
                    <summary className="cursor-pointer py-1 text-sm text-gold-300">{t.events.during(during.length)}</summary>
                    <div className="space-y-2 pt-1">{during.map(row)}</div>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {months.size > shown && <button className="btn-ghost w-full" onClick={() => setShown(shown + MONTHS_STEP)}>{t.events.moreMonths}</button>}
    </section>
  );
}

const FOUND_STEP = 8;

/** Is a servant on a rate-up now, announced or expected on NA? Also looks in the rotations and in the GSSR pools. */
function ServantFinder({ live, data, now, onOpen }: { live: Live | null; data: Forecast; now: number; onOpen: (s: Sheet) => void }) {
  const t = useT();
  const [svt, setSvt] = useState<Servant | null>(null);
  const [shown, setShown] = useState(FOUND_STEP);
  const rows = svt ? rateUpsOf(t, svt.id, live, data, now) : [];
  const last = svt && data.last.get(svt.id);
  return (
    <section className="space-y-3" aria-label={t.events.find}>
      <ServantSearch items={data.all} onPick={(s) => { setSvt(s); setShown(FOUND_STEP); }} placeholder={t.events.find} className="max-w-xl" />
      {svt && (
        <div className="space-y-2 rounded-xl border border-gold-500/40 bg-night-900 p-3">
          <div className="flex items-center gap-3">
            <FaceIcon face={svt.face} name={svt.name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-night-50">{svt.name}</p>
              <p className="text-xs text-night-400">{className(svt.className)} · {last ? t.events.lastOnNa(date(t, last, true)) : t.events.neverOnNa}</p>
            </div>
            <ServantStar servant={svt} />
            <button onClick={() => setSvt(null)} className="shrink-0 rounded-md bg-night-700 px-3 py-1.5 text-sm">{t.common.close}</button>
          </div>
          {!rows.length && <p className="text-sm text-night-300">{t.events.notFound}</p>}
          <ul className="space-y-2">
            {rows.slice(0, shown).map((r) => (
              <li key={r.key}>
                <button onClick={() => onOpen(r.sheet)} className="flex w-full items-center gap-3 rounded-lg border border-night-700 px-3 py-2 text-left hover:border-gold-400">
                  <span className="w-24 shrink-0 text-sm font-semibold text-gold-300">{r.at}</span>
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 break-words text-sm text-night-50">{r.what}</span><span className="text-xs text-night-400">{r.note}</span></span>
                </button>
              </li>
            ))}
          </ul>
          {rows.length > shown && <button className="btn-ghost w-full" onClick={() => setShown(rows.length)}>{t.events.others(rows.length - shown)}</button>}
        </div>
      )}
    </section>
  );
}

function GssrCard({ gssr: g, now, onOpen }: { gssr: Gssr; now: number; onOpen: () => void }) {
  const t = useT();
  return (
    <button onClick={onOpen} className="block w-full overflow-hidden rounded-xl border border-gold-500/25 bg-night-900 text-left transition hover:border-gold-400 sm:max-w-md">
      <Picture url={g.img} width={800} className="aspect-[2.33] w-full bg-night-800 object-cover" />
      <div className="flex items-center justify-between gap-3 p-3 text-sm">
        <span className="font-semibold text-night-50">{t.events.pools(g.pools.length)}</span>
        <span className="font-semibold text-gold-300">{g.start > now ? t.events.from(dateTime(t, g.start)) : t.events.left(timeLeft(t, g.end, now))}</span>
      </div>
    </button>
  );
}

const rosters = new IdbRosterStore();

/** A guaranteed summon's pools; with a roster saved in the App, how many of each pool's servants are missing. */
function Pools({ pools }: { pools: GssrPool[] }) {
  const t = useT();
  const follow = useFollow();
  const [owned, setOwned] = useState<Set<number> | null>(null);
  const [byMissing, setByMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    rosters.load('NA').then((r) => { if (alive && r.servants.length) setOwned(new Set(r.servants.map((s) => s.collectionNo))); }, () => { /* no roster: names only */ });
    return () => { alive = false; };
  }, []);
  const missing = (p: GssrPool) => p.servants.filter((s) => !owned?.has(s.collectionNo)).length;
  const share = (p: GssrPool) => (p.servants.length ? missing(p) / p.servants.length : 0);
  const list = owned && byMissing ? [...pools].sort((a, b) => share(b) - share(a) || missing(b) - missing(a)) : pools;
  return <>
    <p className="text-xs text-night-400">{t.events.gssrNote}</p>
    {owned ? (
      <label className="flex items-center gap-2 text-sm text-night-300">
        <input type="checkbox" checked={byMissing} onChange={(e) => setByMissing(e.target.checked)} className="accent-gold-500" />{t.events.byMissing}
      </label>
    ) : <p className="text-xs text-night-400">{t.events.rosterHint}</p>}
    <ul className="space-y-2">{list.map((p) => (
      <li key={p.id} className="rounded-lg bg-night-800/60 p-2">
        <p className="flex justify-between gap-3 text-sm font-semibold text-gold-300">{poolName(p.name)}
          {owned && p.servants.length > 0 && <span className="shrink-0 font-normal text-night-200">{t.events.missing(missing(p), p.servants.length)}</span>}</p>
        <ul className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">{p.servants.map((s) => (
          <li key={s.id} className="flex items-center gap-2 text-sm"><FaceIcon face={s.face} name={s.name} size={32} />
            <span className={`min-w-0 ${owned?.has(s.collectionNo) ? 'text-night-400' : ''}`}>{follow.servants.some((f) => f.id === s.id) && <span className="text-gold-400">★ </span>}{s.name}{owned?.has(s.collectionNo) && ` · ${t.events.owned}`}</span></li>
        ))}</ul>
      </li>
    ))}</ul>
  </>;
}

/** The event's farming nodes in the site's data, with what they drop (one tap opens a node in the solver), and its shop. */
function EventFarm({ event, region, now, onSolver }: { event: GameEvent; region: Region; now: number; onSolver: OpenSolver }) {
  const t = useT();
  const nodes = (useRegionData().data?.quests ?? []).filter((w) => w.eventId === event.id).flatMap((w) => w.quests);
  const shop = event.detail?.shop ?? [];
  const [drops, setDrops] = useState<Map<number, Drops | null>>(new Map());
  const [wanted, setWanted] = useState(false);
  const ids = nodes.map((q) => `${q.id}:${lastPhase(q) ?? 1}`).join();
  useEffect(() => {
    if (!wanted || !ids) return;
    let alive = true;
    for (const [id, phase] of ids.split(',').map((x) => x.split(':').map(Number))) {
      loadDrops(region, id!, phase!).catch(() => null).then((d) => { if (alive) setDrops((m) => new Map(m).set(id!, d)); });
    }
    return () => { alive = false; };
  }, [wanted, ids, region]);
  const known = new Map([...drops].flatMap(([id, d]) => (d ? [[id, d] as const] : [])));
  const open = (id: number) => { onSolver({ quest: { id, phase: lastPhase(nodes.find((q) => q.id === id)!) ?? 1 } }); navigate(PATHS.app); };
  return <>
    {nodes.length > 0 && (
      <details className="rounded-lg border border-gold-500/40 p-3" onToggle={(e) => { if (e.currentTarget.open) setWanted(true); }}>
        <summary className="cursor-pointer text-sm font-semibold text-gold-300">{t.events.nodes(nodes.length)}</summary>
        <p className="mt-2 text-xs text-night-400">{t.events.nodesHint}</p>
        <ul className="mt-2 space-y-1.5">{nodes.map((q) => {
          const d = drops.get(q.id);
          return (
            <li key={q.id} className="space-y-2 rounded border border-night-700 p-2">
              <button onClick={() => open(q.id)}
                className="flex w-full items-center gap-3 rounded px-1 py-1 text-left text-sm hover:text-gold-300">
                <span className="min-w-0 flex-1">{q.name}</span>{!!d?.ap && <span className="shrink-0 text-xs text-night-400">{d.ap} AP</span>}<LevelBadge lv={q.lv} /></button>
              {d ? <DropList drops={d} region={region} shop={shop} /> : <p className="px-1 text-xs text-night-400">{d === null ? t.events.dropsFailed : t.events.loading}</p>}
            </li>
          );
        })}</ul>
        <p className="mt-2 text-xs text-night-400">{t.events.dropNote}</p>
      </details>
    )}
    <Shop id={event.id} shop={shop} region={region} nodes={nodes} drops={known} loading={wanted && drops.size < nodes.length}
      seconds={event.end - Math.max(event.start, now)} onOpen={() => setWanted(true)} onNode={open} />
  </>;
}

/** Where to read more: Atlas Academy has the event's own page, the wiki and the web are searched by name (they also know the Japanese one). */
function MoreInfo({ id, name, region }: { id: number; name: string; region: Region }) {
  const t = useT().events;
  const links = [
    [t.infoAtlas, `https://apps.atlasacademy.io/db/${region}/event/${id}`],
    [t.infoWiki, `https://fategrandorder.fandom.com/wiki/Special:Search?query=${encodeURIComponent(name)}`],
    [t.infoWeb, `https://www.google.com/search?q=${encodeURIComponent(`FGO ${name}`)}`],
  ];
  return (
    <div className="space-y-2 border-t border-gold-500/15 pt-3 text-sm">
      <h3 className="font-semibold text-gold-300">{t.moreInfo}</h3>
      <ul className="flex flex-wrap gap-2">{links.map(([label, href]) => (
        <li key={href}><a href={href} target="_blank" rel="noreferrer" className="inline-block rounded-lg border border-gold-500/50 px-3 py-2 text-gold-300 hover:border-gold-400">{label} ↗</a></li>
      ))}</ul>
    </div>
  );
}

/** Follow this rate-up and / or put it in the calendar. */
function Actions({ pin, entry }: { pin?: Pin; entry: CalendarEntry }) {
  const t = useT();
  const on = useFollow().pins.some((p) => pin && samePin(p, pin));
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {pin && <span className="flex items-center"><StarButton on={on} label={on ? t.events.unfollow(pin.name) : t.events.follow(pin.name)} onToggle={() => togglePin(pin)} />{on ? t.events.followingThis : t.events.followThis}</span>}
      <button onClick={() => downloadIcs(entry)} className="btn-ghost px-3 py-1.5 text-sm">{t.events.calendar}</button>
    </div>
  );
}

function Failed({ error, retry }: { error: string; retry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
      {t.events.failed(error)} <button onClick={retry} className="font-semibold underline">{t.events.retry}</button>
    </div>
  );
}

function Stale({ at }: { at: number }) {
  const t = useT();
  return <p className="rounded border border-amber-900 bg-amber-950/50 px-3 py-2 text-sm text-amber-300">{t.events.stale(dateTime(t, at))}</p>;
}

/** A featured servant with its Noble Phantasm, read when the sheet opens. */
function ServantCard({ servant: s, region }: { servant: Servant; region: Region }) {
  const t = useT();
  const [np, setNp] = useState<NoblePhantasm | null>(null);
  useEffect(() => {
    let alive = true;
    // a servant expected from JP can already be on NA, where its text is in English
    const np = region === 'JP' ? loadNp('NA', s.id).catch(() => loadNp('JP', s.id)) : loadNp(region, s.id);
    np.then((x) => { if (alive) setNp(x); }, () => { /* the card stays without it */ });
    return () => { alive = false; };
  }, [region, s.id]);
  const attributes: Record<string, string> = t.events.attributes;
  return (
    <div className="flex gap-3 rounded-lg bg-night-800/60 p-2">
      <Picture url={s.art} width={240} className="h-36 w-24 shrink-0 rounded-md bg-night-800 object-cover object-top" />
      <div className="min-w-0 space-y-1 text-sm">
        <p className="flex items-start justify-between gap-2 font-semibold text-night-50">{s.name}{region === 'NA' && <ServantStar servant={s} />}</p>
        <p className="text-xs text-night-400">{className(s.className)} · <Stars n={s.rarity} /></p>
        {np && <>
          <p className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {np.card && <span className={`rounded px-2 py-0.5 text-white ${CARD_BG[np.card]}`}>{t.events.cards[np.card]}</span>}
            <span className="rounded bg-night-700 px-2 py-0.5">{t.events.targets[np.target]}</span>
          </p>
          <p className="text-gold-300">{np.name} {np.rank}</p>
          {np.effect && <p className="text-xs text-night-300">{np.effect}</p>}
        </>}
        <p className="text-xs text-night-400">{attributes[s.attribute] ?? s.attribute} · ATK {s.atk.toLocaleString(t.locale)} · HP {s.hp.toLocaleString(t.locale)}</p>
      </div>
    </div>
  );
}

function DetailBody({ detail: d, region }: { detail: EventDetail; region: Region }) {
  const t = useT();
  const facts = [d.missions && t.events.missionCount(d.missions), d.lottery && t.events.lottery,
    d.points && t.events.points, d.tower && t.events.tower, d.warBoard && t.events.warBoard].filter((x): x is string => !!x);
  return <>
    {facts.length > 0 && <ul className="flex flex-wrap gap-1.5 text-xs">{facts.map((f) => <li key={f} className="rounded bg-night-700 px-2 py-1">{f}</li>)}</ul>}
    {d.text && <p className="text-sm text-night-300">{d.text}</p>}
    {d.servants.length > 0 && <h3 className="font-semibold text-gold-300">{t.events.eventServants}</h3>}
    {d.servants.length <= 4
      ? d.servants.map((s) => <ServantCard key={s.id} servant={s} region={region} />)
      : <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{d.servants.map((s) => (
        <li key={s.id} className="flex items-center gap-2 text-sm"><FaceIcon face={s.face} name={s.name} size={36} /><span className="min-w-0">{s.name} <Stars n={s.rarity} /></span></li>
      ))}</ul>}
  </>;
}

/** An event that only JP has: its banner and contents are read when the sheet opens. */
function JpDetail({ id }: { id: number }) {
  const t = useT();
  const { data, error, retry } = useLoad(() => loadDetail('JP', id), 0);
  if (error) return <Failed error={error} retry={retry} />;
  if (!data) return <p className="text-sm text-night-400">{t.events.loading}</p>;
  return <>
    {data.banner && <Picture url={data.banner} width={1000} className="w-full rounded-lg" />}
    <Shop id={id} shop={data.shop} region="JP" />
    <DetailBody detail={data} region="JP" />
  </>;
}

function SheetDialog({ sheet, region, now, onSolver, onClose }: { sheet: Sheet; region: Region; now: number; onSolver: OpenSolver; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    document.body.style.overflow = 'hidden';
    // not closed here: that would fire onClose, and the element goes away anyway
    return () => { document.body.style.overflow = ''; };
  }, []);
  const when = (start: number, end: number) => (
    <p className="text-sm text-night-400">
      <b className="text-gold-300">{start > now ? t.events.startsIn(timeLeft(t, start, now)) : t.events.endsIn(timeLeft(t, end, now))}</b><br />
      {dateTime(t, start)} → {dateTime(t, end)}
    </p>
  );
  const title = sheet.kind === 'event' ? sheet.event.name
    : sheet.kind === 'banner' ? bannerName(t, sheet.banner.name, sheet.banner.servants)
    : sheet.kind === 'gssr' ? t.events.gssr : itemName(t, sheet.item);
  const na = region === 'NA';
  const real = (uid: string, start: number, end: number): CalendarEntry => ({ uid, title: `FGO: ${title}`, start, end, allDay: false, note: 'https://fgo.rontaro.com/events' });
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-label={title}
      className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-xl border border-gold-500/40 bg-night-900 p-0 text-night-100 backdrop:bg-black/70">
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-lg font-semibold text-night-50">{title}</h2>
          <button onClick={onClose} className="shrink-0 rounded-md bg-night-700 px-3 py-1.5 text-sm">{t.common.close}</button>
        </div>
        {sheet.kind === 'event' && <>
          {sheet.event.detail?.banner && <Picture url={sheet.event.detail.banner} width={1000} className="w-full rounded-lg" />}
          {when(sheet.event.start, sheet.event.end)}
          <Actions entry={real(`event-${sheet.event.id}`, sheet.event.start, sheet.event.end)} />
          <EventFarm event={sheet.event} region={region} now={now} onSolver={onSolver} />
          {sheet.event.detail ? <DetailBody detail={sheet.event.detail} region={region} /> : <p className="text-sm text-night-300">{t.events.campaignNote(region)}</p>}
          <MoreInfo id={sheet.event.id} name={sheet.event.name} region={region} />
        </>}
        {sheet.kind === 'banner' && <>
          <Picture url={sheet.banner.img} width={1000} className="w-full rounded-lg" />
          {when(sheet.banner.start, sheet.banner.end)}
          <Actions entry={real(`banner-${sheet.banner.id}`, sheet.banner.start, sheet.banner.end)}
            pin={na ? { ids: [sheet.banner.id], kind: 'banner', name: title, at: sheet.banner.start, margin: 0, svtIds: sheet.banner.servants.map((s) => s.id) } : undefined} />
          <QuartzCalc servants={sheet.banner.servants} until={sheet.banner.end} now={now} />
          {sheet.banner.servants.map((s) => <ServantCard key={s.id} servant={s} region={region} />)}
        </>}
        {sheet.kind === 'gssr' && <>
          <Picture url={sheet.gssr.img} width={1000} className="w-full rounded-lg" />
          {when(sheet.gssr.start, sheet.gssr.end)}
          <Actions entry={real(`gssr-${sheet.gssr.id}`, sheet.gssr.start, sheet.gssr.end)}
            pin={na ? { ids: sheet.gssr.pools.map((p) => p.id), kind: 'gssr', name: title, at: sheet.gssr.start, margin: 0, svtIds: [] } : undefined} />
          <Pools pools={sheet.gssr.pools} />
        </>}
        {sheet.kind === 'expected' && <>
          <p className="text-sm text-night-400">
            <b className="text-gold-300">{t.events.around(date(t, sheet.item.at, true), sheet.item.margin)}</b><br />
            {t.events.onJp(`${date(t, sheet.item.jpAt, true)} → ${date(t, sheet.item.jpAt + sheet.item.end - sheet.item.at, true)}`)}
          </p>
          <p className="text-xs text-night-400">{sheet.item.kind === 'event' ? t.events.eventCaveat : sheet.item.kind === 'gssr' ? t.events.gssrCaveat : t.events.bannerCaveat}</p>
          <Actions pin={sheet.item.kind === 'event' ? undefined : pinOf(sheet.item, title)}
            entry={{ uid: `expected-${sheet.item.id}`, title: `FGO: ${title} (${t.events.estimated(sheet.item.margin)})`, start: sheet.item.at, end: sheet.item.end, allDay: true, note: t.events.bannerCaveat }} />
          {sheet.item.kind === 'banner' && <QuartzCalc servants={sheet.item.servants} until={sheet.item.end} now={now} />}
          {sheet.item.kind === 'event' ? <JpDetail id={sheet.item.id} /> : sheet.item.pools ? <Pools pools={sheet.item.pools} /> : sheet.item.servants.map((s) => <ServantCard key={s.id} servant={s} region="JP" />)}
          {sheet.item.kind === 'event' && <MoreInfo id={sheet.item.id} name={sheet.item.name} region="JP" />}
        </>}
      </div>
    </dialog>
  );
}

function LiveSections({ data, now, onOpen }: { data: Live; now: number; onOpen: (s: Sheet) => void }) {
  const t = useT();
  const open = (event: GameEvent) => onOpen({ kind: 'event', event });
  const events = data.events.filter((e) => e.end > now);
  const running = events.filter((e) => e.start <= now && e.detail?.banner);
  // the newest one, not the monthly Recollection Quest
  const main = running.filter((e) => !/Recollection Quest/i.test(e.name)).sort((x, y) => y.start - x.start)[0] ?? running[0];
  const others = running.filter((e) => e !== main);
  const campaigns = events.filter((e) => e.start <= now && !e.detail?.banner);
  const soon = events.filter((e) => e.start > now).sort((a, b) => a.start - b.start);
  const banners = data.banners.filter((b) => b.end > now);
  const bannersNow = banners.filter((b) => b.start <= now), bannersSoon = banners.filter((b) => b.start > now);
  const gssr = data.gssr.filter((g) => g.end > now);
  const missions = data.missions && data.missions.end > now ? data.missions : null;
  const grid = (list: Banner[]) => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((b) => <BannerCard key={b.id} banner={b} now={now} onOpen={() => onOpen({ kind: 'banner', banner: b })} />)}
    </div>
  );
  return <>
    {data.stale && <Stale at={data.at} />}
    <section className="space-y-3">
      <Heading>{t.events.now}</Heading>
      {main ? <EventCard event={main} now={now} big onOpen={() => open(main)} /> : <p className="text-night-400">{t.events.noEvents}</p>}
      {others.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{others.map((e) => <EventCard key={e.id} event={e} now={now} onOpen={() => open(e)} />)}</div>}
    </section>
    <section className="space-y-3">
      <Heading>{t.events.summons}</Heading>
      {bannersNow.length ? grid(bannersNow) : <p className="text-night-400">{t.events.noBanners}</p>}
    </section>
    {bannersSoon.length > 0 && <section className="space-y-3"><Heading>{t.events.summonsSoon}</Heading>{grid(bannersSoon)}</section>}
    {gssr.length > 0 && <section className="space-y-3"><Heading>{t.events.gssr}</Heading>{gssr.map((g) => <GssrCard key={g.id} gssr={g} now={now} onOpen={() => onOpen({ kind: 'gssr', gssr: g })} />)}</section>}
    {soon.length > 0 && <section className="space-y-3"><Heading>{t.events.soon}</Heading><Chips list={soon} now={now} onOpen={open} /></section>}
    {campaigns.length > 0 && <section className="space-y-3"><Heading>{t.events.campaigns}</Heading><Chips list={campaigns} now={now} onOpen={open} /></section>}
    {missions && (
      <details className="rounded-xl border border-gold-500/25 bg-night-900 p-4">
        <summary className="cursor-pointer font-semibold text-night-50">{t.events.missions} <span className="font-normal text-gold-300">· {t.events.left(timeLeft(t, missions.end, now))}</span></summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-night-300">{missions.list.map((m, i) => <li key={i}>{m}</li>)}</ol>
      </details>
    )}
  </>;
}

/** The servant search and what the user follows. */
function Personal({ live, slot, now, onOpen }: { live: Live | null; slot: number; now: number; onOpen: (s: Sheet) => void }) {
  const { data } = useLoad<Forecast>(loadForecast, slot);
  if (!data) return null;
  return <>
    <ServantFinder live={live} data={data} now={now} onOpen={onOpen} />
    <FollowSection live={live} data={data} now={now} onOpen={onOpen} />
    <QuartzPlan live={live} data={data} now={now} />
    <Materials live={live} data={data} now={now} />
  </>;
}

/** Events and rate-ups now, announced and (on NA) expected from JP. Mounted again when the region changes. */
export function EventsPage({ region, onSolver }: { region: Region; onSolver: OpenSolver }) {
  const t = useT();
  const now = useNow();
  const slot = Math.floor(now / (6 * 3600));
  const { data, error, retry } = useLoad<Live>(() => loadLive(region), slot);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-3xl font-bold tracking-wide text-gold-400">{t.events.title(region)}</h1>
        <p className="text-sm text-night-400">{t.events.reset} <b className="text-gold-300">{timeLeft(t, nextReset(region, now * 1000), now)}</b></p>
      </header>
      {region === 'NA' && <Personal live={data} slot={slot} now={now} onOpen={setSheet} />}
      {error && <Failed error={error} retry={retry} />}
      {!data && !error && <p className="text-night-400">{t.events.loading}</p>}
      {data && <LiveSections data={data} now={now} onOpen={setSheet} />}
      {region === 'NA' && <ForecastSection slot={slot} now={now} onOpen={(item) => setSheet({ kind: 'expected', item })} />}
      {sheet && <SheetDialog sheet={sheet} region={region} now={now} onSolver={onSolver} onClose={() => setSheet(null)} />}
    </div>
  );
}
