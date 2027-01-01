import { useEffect, useMemo, useState } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import { Link } from '../app/Link';
import { NumberInput } from '../app/NumberInput';
import { useRegionData } from '../app/RegionData';
import { dropsPath, navigate, PATHS } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { matchesAll, normalize, queryWords } from '../data/search';
import type { QuestEntry, QuestWar, Region } from '../data/types';
import { useT, type Messages } from '../i18n';
import { IdbRosterStore } from '../roster/store';
import type { RosterDoc } from '../roster/types';
import type { SolverLoad } from '../solverui/SolverPage';
import { loadCuts, loadDrops } from './atlas';
import { DropList } from './DropList';
import { hardness } from './farm';
import { date } from './format';
import { loadMats, matGroups, rosterLacks, type MatsData } from './mats';
import { stored } from './stored';
import { bestNodes, daysOf, opensOn, priceOf, readNodes, weekday, type Cut, type Node, type RawNode, type Spot } from './where';

const rosters = new IdbRosterStore();
const choices = stored<{ max: string; pods: boolean }>('fgo-solver:where', { max: '', pods: true });
const PAGE = 10, MAX_EVENT_NODES = 60, YEAR = 365 * 86400;

const files = new Map<Region, Promise<Node[]>>();
function loadNodes(region: Region): Promise<Node[]> {
  const got = files.get(region) ?? fetch(`/data/${region}/drops.json`).then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return readNodes((await r.json()) as RawNode[]);
  });
  files.set(region, got);
  got.catch(() => files.delete(region));
  return got;
}

/** The nodes of the events open now, one request each: the site's own file has only the nodes that are always open. */
const eventNodes = (wars: readonly QuestWar[], now: number) => wars.filter((w) => w.eventId > 0).flatMap((w) => w.quests)
  .filter((q) => q.type === 'event' && q.openedAt <= now && q.closedAt > now && q.closedAt < now + YEAR && q.phases.length > 0)
  .sort((a, b) => b.openedAt - a.openedAt).slice(0, MAX_EVENT_NODES);

/** Pick an item, get the nodes that drop it with the least AP. */
export function DropsPage({ region, item, onSolver }: { region: Region; item: number | null; onSolver: (l: Omit<SolverLoad, 'n'>) => void }) {
  const t = useT(), w = t.where;
  const { data } = useRegionData();
  const [mats, setMats] = useState<MatsData | null>(null);
  const [nodes, setNodes] = useState<Node[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cuts, setCuts] = useState<Cut[] | null>(null);
  const [cutsFailed, setCutsFailed] = useState(false);
  const [doc, setDoc] = useState<RosterDoc | null>(null);
  const [live, setLive] = useState<Map<number, Node | null>>(new Map());
  const [now] = useState(() => Date.now() / 1000);

  useEffect(() => {
    let alive = true;
    const on = <T,>(p: Promise<T>, ok: (x: T) => void, no: (e: unknown) => void) => { p.then((x) => { if (alive) ok(x); }, (e: unknown) => { if (alive) no(e); }); };
    const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
    on(loadMats(), setMats, fail);
    on(loadNodes(region), setNodes, fail);
    on(loadCuts(region), (c) => setCuts(c.cuts), () => { setCuts([]); setCutsFailed(true); });
    on(rosters.load(region), setDoc, () => { /* no roster: no numbers on the icons */ });
    return () => { alive = false; };
  }, [region]);
  const quests = useMemo(() => new Map((data?.quests ?? []).flatMap((war) => war.quests.map((quest) => [quest.id, { quest, war }] as const))), [data]);
  const open = useMemo(() => eventNodes(data?.quests ?? [], now), [data, now]);
  useEffect(() => {
    let alive = true;
    for (const q of open) {
      const phase = q.phases[q.phases.length - 1]!;
      loadDrops(region, q.id, phase).catch(() => null).then((d) => { if (alive) setLive((m) => new Map(m).set(q.id, d && { ...d, id: q.id, phase })); });
    }
    return () => { alive = false; };
  }, [region, open]);
  const lacks = useMemo(() => {
    if (!mats || !doc || !data) return new Map<number, number>();
    return rosterLacks(mats, doc.servants, (no) => data.servants.get(no)?.rarity, doc.items);
  }, [mats, doc, data]);
  const all = useMemo(() => {
    const events = [...live.values()].flatMap((n) => (n ? [n] : []));
    return [...events, ...(nodes ?? []).filter((n) => !live.get(n.id))];
  }, [nodes, live]);

  const openNode = (n: Node) => { onSolver({ quest: { id: n.id, phase: n.phase } }); navigate(PATHS.app); };
  const mat = item === null ? undefined : mats?.items[item];
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-gold-300">{w.title}</h1>
        {!mat && <p className="text-sm text-night-300">{w.intro}</p>}
      </header>
      {error && <p role="alert" className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">{t.app.loadError(region, error)}</p>}
      {!error && (!mats || !nodes || !cuts || !data) && <p role="status" className="text-sm text-night-400">{t.events.loading}</p>}
      {!mat && nodes && cuts && <CutNow nodes={all.filter((n) => quests.has(n.id))} cuts={cuts} now={now} quests={quests} region={region} onNode={openNode} />}
      {mats && !mat && <Items mats={mats} lacks={lacks} known={nodes && new Set(all.flatMap((n) => n.list.filter((d) => !d.svt).map((d) => d.id)))} />}
      {mats && mat && nodes && cuts && data && (
        <Best key={item} region={region} item={item!} name={mat.name} icon={mat.icon} lack={lacks.get(item!) ?? 0} now={now} quests={quests}
          spots={bestNodes(item!, all.filter((n) => quests.has(n.id)), cuts, now)} reading={open.length - live.size} cutsFailed={cutsFailed}
          onNode={openNode} />
      )}
    </div>
  );
}

type Quests = ReadonlyMap<number, { quest: QuestEntry; war: QuestWar }>;
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The nodes that cost less AP right now, with what they drop. */
function CutNow({ nodes, cuts, now, quests, region, onNode }: { nodes: readonly Node[]; cuts: readonly Cut[]; now: number; quests: Quests; region: Region; onNode: (n: Node) => void }) {
  const t = useT(), w = t.where;
  const list = nodes.map((node) => ({ node, ...priceOf(node, cuts, now) })).filter((x) => x.ap < x.node.ap);
  if (!list.length) return null;
  const end = Math.min(...list.map((x) => x.end!));
  return (
    <details className="rounded-xl border border-emerald-900 bg-night-900 p-3">
      <summary className="cursor-pointer font-semibold text-emerald-300">{w.cutNow(list.length)}{end < now + YEAR && <span className="font-normal text-night-300"> · {w.until(date(t, end))}</span>}</summary>
      <ul className="mt-3 space-y-2">{list.map(({ node, ap }) => {
        const { quest, war } = quests.get(node.id)!;
        return (
          <li key={node.id} className="space-y-2 rounded border border-night-700 p-2">
            <button type="button" onClick={() => onNode(node)} className="flex w-full items-center gap-3 text-left text-sm hover:text-gold-300">
              <span className="min-w-0 flex-1">{clean(quest.name)}<span className="block text-xs text-night-400">{war.warName}{node.also && ` · ${w.also(node.also.name, node.also.n)}`}</span></span>
              <span className="shrink-0 text-xs tabular-nums text-night-200"><s className="mr-1 text-night-500">{node.ap}</s>{ap} AP</span><LevelBadge lv={quest.lv} /></button>
            <DropList drops={node} region={region} />
          </li>
        );
      })}</ul>
    </details>
  );
}

/** Every material, in the game's groups; the number is what the roster lacks of it. */
function Items({ mats, lacks, known }: { mats: MatsData; lacks: ReadonlyMap<number, number>; known: ReadonlySet<number> | null }) {
  const t = useT(), w = t.where;
  const [query, setQuery] = useState('');
  const words = queryWords(query);
  const groups = matGroups(mats.items).map(([g, l]) => [g, l.filter((x) => (!known || known.has(x.id)) && matchesAll(words, normalize(x.name)))] as const).filter(([, l]) => l.length);
  return (
    <div className="space-y-4">
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={w.search} aria-label={w.search}
        className="w-full rounded border border-night-700 bg-night-950 px-3 py-2 text-base text-night-50" />
      {lacks.size > 0 && <p className="text-xs text-night-400">{w.lackingNote}</p>}
      {!groups.length && <p className="text-sm text-night-400">{w.none}</p>}
      {groups.map(([g, l]) => (
        <section key={g} className="space-y-2">
          <h2 className="text-sm font-semibold text-gold-300">{w.groups[g]}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-2">{l.map((x) => {
            const n = lacks.get(x.id);
            return (
              <li key={x.id}>
                <Link to={dropsPath(x.id)} title={x.name} aria-label={n ? `${x.name}, ${w.lacking(n)}` : x.name}
                  className="relative flex aspect-square items-center justify-center rounded-lg border border-night-700 bg-night-900 hover:border-gold-400">
                  <FaceIcon face={x.icon} name="" size={48} />
                  {!!n && <span aria-hidden className="absolute bottom-0.5 right-0.5 rounded bg-night-950/90 px-1 text-xs font-semibold tabular-nums text-gold-300">{n}</span>}
                </Link>
              </li>
            );
          })}</ul>
        </section>
      ))}
    </div>
  );
}

const dayNames = (t: Messages, days: number) => daysOf(days).map((d) => new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString(t.locale, { weekday: 'short', timeZone: 'UTC' })).join(', ');

function Best({ region, item, name, icon, lack, spots, quests, reading, cutsFailed, now, onNode }: {
  region: Region; item: number; name: string; icon: string; lack: number; spots: readonly Spot[]; quests: Quests;
  reading: number; cutsFailed: boolean; now: number; onNode: (n: Node) => void;
}) {
  const t = useT(), w = t.where;
  const { max, pods } = choices.use();
  // The goals say how many they take; the number for the whole roster would only confuse there
  const [asked] = useState(() => Number(new URLSearchParams(window.location.search).get('need')) || null);
  const [typed, setTyped] = useState<number | null>(asked);
  const [shown, setShown] = useState(PAGE);
  const want = typed ?? lack;
  const lvOf = (s: Spot) => quests.get(s.node.id)?.quest.lv;
  const levels = [...new Set(spots.flatMap((s) => lvOf(s) ?? []))].sort((a, b) => hardness(b) - hardness(a));
  const list = spots.filter((s) => (!max || hardness(lvOf(s)) <= hardness(max)) && (pods || !s.node.also));
  const today = weekday(region, now);
  const n = (x: number, digits = 0) => x.toLocaleString(t.locale, { maximumFractionDigits: digits });
  // The level kept from another item may not be in this list
  const options = max && !levels.includes(max) ? [...levels, max].sort((a, b) => hardness(b) - hardness(a)) : levels;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-gold-500/40 bg-night-900 p-3">
        <FaceIcon face={icon} name="" size={56} eager />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-night-50">{name}</h2>
          {asked ? <Link to={PATHS.goals} className="text-sm text-gold-300 hover:underline">← {t.goals.title}</Link> : lack > 0 && <p className="text-sm text-gold-300">{w.lacking(lack)}</p>}
        </div>
        <Link to={PATHS.drops} className="btn-ghost shrink-0 px-3 py-1.5 text-sm">{w.other}</Link>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-night-200">
        <label className="flex items-center gap-2">{w.need}
          <NumberInput value={want} min={0} max={9999} empty={0} onChange={setTyped} className="w-20 rounded border border-night-700 bg-night-950 px-2 py-1 text-right text-base tabular-nums text-night-50" /></label>
        {options.length > 1 && <label className="flex items-center gap-2">{w.max}
          <select value={max} onChange={(e) => choices.save({ max: e.target.value })} className="rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50">
            <option value="">{w.any}</option>{options.map((l) => <option key={l} value={l}>Lv {l}</option>)}
          </select></label>}
        {spots.some((s) => s.node.also) && <label className="flex items-center gap-2">
          <input type="checkbox" checked={pods} onChange={(e) => choices.save({ pods: e.target.checked })} className="accent-gold-500" />{w.pods}</label>}
      </div>
      {cutsFailed && <p className="text-xs text-amber-200">{w.cutsFailed}</p>}
      {reading > 0 && <p role="status" className="text-xs text-night-400">{w.events(reading)}</p>}
      {!list.length && !reading && <p className="text-sm text-night-300">{spots.length ? w.nowhereMax : w.nowhere}</p>}
      <ol className="space-y-2">{list.slice(0, shown).map((s, i) => {
        const { quest, war } = quests.get(s.node.id)!, { days, also } = s.node, isToday = opensOn(days, today);
        const tag = (text: string, cls: string, title?: string) => <span title={title} className={`rounded px-1.5 py-0.5 text-xs ${cls}`}>{text}</span>;
        return (
          <li key={s.node.id} className={`space-y-2 rounded-xl border p-3 ${isToday ? 'border-night-700 bg-night-900' : 'border-night-800 bg-night-900/50'}`}>
            <div className="flex items-start gap-3">
              <span className="w-6 shrink-0 pt-0.5 text-center font-display text-lg font-bold text-gold-400">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-night-50">{clean(quest.name)}</h3>
                <p className="text-xs text-night-400">{[war.warName, quest.spot && clean(quest.spot) !== clean(quest.name) ? quest.spot : ''].filter(Boolean).join(' · ')}</p>
              </div>
              <LevelBadge lv={quest.lv} />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 pl-9 text-sm tabular-nums">
              <b className="text-base text-gold-300">{s.ap ? w.each(n(s.each, s.each < 100 ? 1 : 0)) : w.free}</b>
              <span className="text-night-200">{s.gives >= 1 ? w.gives(n(s.gives, 2)) : w.chance(n(s.gives * 100, 1))}</span>
              <span className="text-night-200">{s.ap < s.node.ap && <s className="mr-1 text-night-500">{s.node.ap}</s>}{s.ap} AP</span>
              {want > 0 && <span className="text-night-200">{w.plan(n(Math.ceil(want / s.gives)), n(Math.ceil(want / s.gives) * s.ap))}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pl-9">
              {s.end !== undefined && tag(s.end < now + YEAR ? w.cut(date(t, s.end)) : w.cutOpen, 'bg-emerald-950 text-emerald-300')}
              {quest.type === 'event' && days === undefined && quest.closedAt < now + YEAR && tag(w.event(date(t, quest.closedAt)), 'bg-gold-900/60 text-gold-300')}
              {also && tag(w.also(also.name, also.n), 'bg-night-700 text-night-100')}
              {days !== undefined && (isToday ? tag(w.today(dayNames(t, days)), 'bg-night-700 text-night-100') : tag(w.notToday(dayNames(t, days)), 'bg-amber-950 text-amber-200'))}
              {s.few && tag(w.few, 'bg-amber-950 text-amber-200', w.fewHint)}
            </div>
            <div className="flex flex-wrap items-start gap-3 pl-9">
              <button type="button" onClick={() => onNode(s.node)} className="btn-ghost shrink-0 px-3 py-1.5 text-sm">{w.solver}</button>
              {s.node.list.some((d) => d.id !== item) && <details className="w-full text-sm sm:w-auto sm:flex-1 sm:pt-1.5">
                <summary className="cursor-pointer text-night-300">{w.others}</summary>
                <div className="mt-2"><DropList drops={{ ...s.node, list: s.node.list.filter((d) => d.id !== item) }} region={region} /></div>
              </details>}
            </div>
          </li>
        );
      })}</ol>
      {list.length > shown && <button type="button" onClick={() => setShown(shown + PAGE * 2)} className="btn-ghost w-full px-3 py-2 text-sm">{w.more(list.length - shown)}</button>}
      <p className="text-xs text-night-400">{w.note}</p>
    </div>
  );
}
