import SolverWorker from '../solver/worker?worker&inline';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import { useRegionData } from '../app/RegionData';
import { FaceIcon } from '../app/ServantIcon';
import { ALIASES, normalize } from '../data/search';
import type { Card } from '../data/types';
import type { TeamMember } from '../engine/state';
import { questFromAtlas } from '../engine/quest';
import { useT } from '../i18n';
import { IdbRosterStore } from '../roster/store';
import { withBoards } from '../roster/boards';
import { SkillPlan } from '../roster/SkillPlan';
import type { RosterDoc } from '../roster/types';
import { investKey, rankInvests, type Invest, type InvestResult } from '../solver/invest';
import type { InMsg, InvestPayload, OutMsg } from '../solver/worker-handler';
import { cePoolFor, eventPicksFor } from '../solverui/eventCes';
import { defaultMc, ownedToMember, supportMember } from '../solverui/members';
import { fetchQuest } from '../solverui/QuestPicker';
import { loadFavs, loadPlan, loadRecent, savePlan, type RecentNode } from '../solverui/questPrefs';
import { lastPhase, questIndex, searchQuests, type QuestItem } from '../solverui/questSearch';
import type { SolverLoad } from '../solverui/SolverPage';
import { ServantSearch } from '../app/ServantSearch';
import { loadRegionData } from '../data/load';
import type { CompactServant } from '../data/types';
import { MAX_LV } from '../events/mats';
import { GoalButton } from '../goals/GoalButton';
import { goalOf, levelsOf, newGoal, withGoal } from '../goals/goals';
import type { Goal } from '../roster/types';
import { emptySlot, type SlotState } from '../solverui/TeamBuilder';

const store = new IdbRosterStore();
const MAX_NODES = 8, NODE_MS = 45_000, CHECK_MS = 15_000, MC_LV = 10;
/** The usual support of each card, and who helps it, best first (nicknames of data/aliases.json). */
const FRIEND: Record<Card, string> = { arts: 'castoria', buster: 'koyanskaya light', quick: 'skadi' };
const HELPERS: Record<Card, string[]> = {
  arts: ['castoria', 'oberon', 'waver', 'merlin'], buster: ['koyanskaya light', 'oberon', 'merlin', 'waver'], quick: ['skadi', 'summer skadi', 'oberon', 'waver'],
};
const noOf = (nick: string) => ALIASES.get(normalize(nick));

type Status = 'wait' | 'run' | 'done' | 'unsupported' | 'error';
interface Row { status: Status; result?: InvestResult; payload?: InvestPayload }
interface Found { node: number; invest: Invest; no: number }

/** One worker per call; stop() ends them all. */
function ask(payload: InvestPayload, live: Set<Worker>): Promise<Extract<OutMsg, { type: 'invest' }>> {
  return new Promise((resolve, reject) => {
    const w = new SolverWorker();
    live.add(w);
    const end = () => { w.terminate(); live.delete(w); };
    w.onmessage = (e: MessageEvent<OutMsg>) => {
      if (e.data.type === 'invest') { end(); resolve(e.data); }
      else if (e.data.type === 'error') { end(); reject(new Error(e.data.message)); }
    };
    w.onerror = (e) => { end(); reject(new Error(e.message || 'worker error')); };
    w.postMessage({ type: 'solve', id: 1, payload } satisfies InMsg);
  });
}
/** Runs the jobs a few at a time: each one keeps a core busy. */
async function inTurn<T>(jobs: readonly T[], run: (j: T) => Promise<void>) {
  const left = [...jobs], lanes = Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  await Promise.all(Array.from({ length: lanes }, async () => { for (let j = left.shift(); j !== undefined; j = left.shift()) await run(j); }));
}

const slotsOf = (team: readonly TeamMember[]): SlotState[] => Array.from({ length: 6 }, (_, i) => {
  const m = team[i];
  return m ? { kind: m.key.startsWith('r') ? 'roster' : 'support', collectionNo: m.svt.collectionNo, ceNo: m.ce?.collectionNo ?? null, ceLv: m.ceLv, ceMlb: m.ceMlb } : emptySlot();
});

export function InvestPage({ onLoad }: { onLoad: (l: Omit<SolverLoad, 'n'>) => void }) {
  const { region, data } = useRegionData();
  const tt = useT(), t = tt.invest;
  const [doc, setDoc] = useState<RosterDoc | null>(null);
  const [nodes, setNodes] = useState<RecentNode[]>(() => loadPlan(region).slice(0, MAX_NODES));
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [phase, setPhase] = useState<'idle' | 'nodes' | 'check' | 'done'>('idle');
  const [jp, setJp] = useState<ReadonlyMap<number, CompactServant> | null>(null);
  const [guest, setGuest] = useState<CompactServant | null>(null);
  const [helped, setHelped] = useState<{ node: number; team: TeamMember[] }[]>([]);
  const live = useRef(new Set<Worker>()), run = useRef(0);

  const stop = () => { run.current++; for (const w of live.current) w.terminate(); live.current.clear(); };
  useEffect(() => { let alive = true; void store.load(region).then((d) => { if (alive) setDoc(d); }); return () => { alive = false; }; }, [region]);
  // Servants that are out on JP only can be tried too
  useEffect(() => { let alive = true; if (region === 'NA') loadRegionData('JP').then((d) => { if (alive) setJp(d.servants); }, () => { /* only those of NA */ }); return () => { alive = false; }; }, [region]);
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
  const index = useMemo(() => questIndex(data?.quests ?? []), [data]);
  const byId = useMemo(() => new Map(index.map((it) => [it.quest.id, it])), [index]);
  if (!data || !doc) return null;

  const change = (next: RecentNode[]) => { stop(); setNodes(next); savePlan(region, next); setRows(null); setFound([]); setHelped([]); setPhase('idle'); };
  const has = (id: number) => nodes.some((n) => n.id === id);
  const add = (it: QuestItem) => { const p = lastPhase(it.quest); if (p !== null && !has(it.quest.id) && nodes.length < MAX_NODES) change([...nodes, { id: it.quest.id, phase: p }]); };
  const quick = [...new Set([...loadFavs(region), ...loadRecent(region).map((r) => r.id)])].flatMap((id) => { const it = byId.get(id); return it && !has(id) ? [it] : []; }).slice(0, 8);
  const hits = searchQuests(index, query, 12);
  const usable = (no: number) => data.servants.get(no)?.unsupported.length === 0;
  const roster = doc.servants.filter((o) => usable(o.collectionNo));
  const wanted = new Set((doc.goals ?? []).map((g) => g.collectionNo));
  /** On the saved roster, which may have changed since this page was opened. */
  const saveGoal = async (goal: Goal) => { const next = withGoal(await store.load(region), goal); await store.save(next); setDoc(next); };
  const strangers = [...new Map([...(jp ?? []), ...data.servants]).values()].filter((s) => s.collectionNo > 0 && !s.unsupported.length && !doc.servants.some((o) => o.collectionNo === s.collectionNo));
  const mc = defaultMc(data.mcs);
  const busy = phase === 'nodes' || phase === 'check';

  const start = async () => {
    if (!mc) return;
    stop();
    const me = run.current, mine = () => run.current === me;
    const members = withBoards(roster, doc.classScore, data.servants, data.constants).map((o) => ownedToMember(o, data.servants.get(o.collectionNo)!, `r${o.collectionNo}`));
    const friends: InvestPayload['friends'] = {}, helpers: InvestPayload['helpers'] = {};
    for (const card of ['arts', 'buster', 'quick'] as const) {
      const no = noOf(FRIEND[card]);
      if (no !== undefined && usable(no)) friends[card] = supportMember(data.servants.get(no)!, `s${no}`);
      helpers[card] = HELPERS[card].flatMap((n) => noOf(n) ?? []);
    }
    const now: Row[] = nodes.map(() => ({ status: 'wait' }));
    const put = (i: number, r: Row) => { now[i] = r; if (mine()) setRows([...now]); };
    const all: Found[] = [];
    setRows([...now]); setFound([]); setHelped([]); setPhase('nodes');
    await inTurn(nodes.map((_, i) => i), async (i) => {
      if (!mine()) return;
      put(i, { status: 'run' });
      try {
        const eventId = byId.get(nodes[i]!.id)?.war.eventId ?? 0;
        const got = await fetchQuest(region, nodes[i]!.id, nodes[i]!.phase), rawQuest = eventId ? { ...got, eventId } : got;
        try { questFromAtlas(rawQuest); } catch { put(i, { status: 'unsupported' }); return; }
        if (!mine()) return;
        const payload: InvestPayload = { kind: 'invest', rawQuest, eventId, mc, mcLv: MC_LV, constants: data.constants, roster: members, friends, helpers, maxMs: NODE_MS,
          pool: { ...cePoolFor(data.ces, eventPicksFor(data.ces, rawQuest, eventId), doc.ces, []), rest: [] } };
        const { result } = await ask(payload, live.current);
        put(i, { status: 'done', result, payload });
        if (result) for (const o of result.options) all.push({ node: i, ...o });
        if (mine()) setFound([...all]);
      } catch { put(i, { status: 'error' }); }
    });
    if (!mine()) return;
    // What opens one node may open the others too.
    setPhase('check');
    await inTurn(now.flatMap((r, i) => (r.result && !r.result.ready ? [i] : [])), async (i) => {
      const seen = new Set(all.filter((f) => f.node === i).map((f) => investKey(f.invest)));
      const invests = [...new Map(all.map((f) => [investKey(f.invest), f.invest])).entries()].filter(([k]) => !seen.has(k)).map(([, v]) => v);
      if (!mine() || !invests.length) return;
      try {
        const { checked } = await ask({ ...now[i]!.payload!, maxMs: CHECK_MS, check: { tried: now[i]!.result!.tried, invests } }, live.current);
        checked?.forEach((no, n) => { if (no !== null) all.push({ node: i, invest: invests[n]!, no }); });
        if (mine()) setFound([...all]);
      } catch { /* this node keeps its own answers */ }
    });
    if (!mine() || !guest) { if (mine()) setPhase('done'); return; }
    // What if the user had this servant: it must be in the team, as the one that clears or as the first helper
    const extra: TeamMember = { ...ownedToMember({ collectionNo: guest.collectionNo, lv: MAX_LV[guest.rarity] ?? 90, npLv: 1, skillLv: [10, 10, 10], append2Lv: 0, fou: 1000 }, guest, `w${guest.collectionNo}`) };
    const hits = !!guest.np?.aoe && !guest.np.noDamage;
    const withGuest = [extra, ...members.filter((m) => !(hits && m.svt.np?.aoe && !m.svt.np.noDamage))];
    const first = Object.fromEntries((['arts', 'buster', 'quick'] as const).map((c) => [c, [guest.collectionNo, ...(helpers[c] ?? [])]]));
    await inTurn(now.flatMap((r, i) => (r.result && !r.result.ready ? [i] : [])), async (i) => {
      if (!mine()) return;
      try {
        const { result } = await ask({ ...now[i]!.payload!, roster: withGuest, helpers: first }, live.current);
        if (mine() && result?.ready?.some((m) => m.key === extra.key)) setHelped((h) => [...h, { node: i, team: result.ready! }]);
      } catch { /* this node stays as it is */ }
    });
    if (mine()) setPhase('done');
  };

  const svt = (no: number) => data.servants.get(no), ceOf = (no: number) => data.ces.find((c) => c.collectionNo === no);
  const label = (i: Invest) => (i.kind === 'newCe' ? `${ceOf(i.ceNo)?.name ?? i.ceNo}${i.mlb ? ' MLB' : ''}` : `${svt(i.no)?.name ?? i.no}: ${i.kind === 'all' ? t.all : tt.solver.upgrade[i.kind](i.npLv ?? i.skill ?? 0)}`);
  const ranked = rankInvests(found), shut = rows?.filter((r) => r.result && !r.result.ready).length ?? 0;
  const nodeName = (i: number) => byId.get(nodes[i]!.id)?.quest.name ?? String(nodes[i]!.id);
  const where = (it: QuestItem) => it.war.warName + (it.quest.spot ? ` · ${it.quest.spot}` : '');

  return (
    <div className="space-y-4">
      <section className="panel space-y-3">
        <h2 className="panel-title">{t.heading}</h2>
        <p className="text-sm text-night-300">{t.intro}</p>
        {!roster.length && <p className="text-sm text-amber-300">{t.noRoster}</p>}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tt.quest.searchPlaceholder} aria-label={tt.quest.searchLabel} disabled={nodes.length >= MAX_NODES}
          className="w-full rounded border border-night-700 bg-night-800 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-gold-500 disabled:opacity-50" />
        {nodes.length >= MAX_NODES && <p className="text-xs text-night-400">{t.full(MAX_NODES)}</p>}
        {query.trim() && nodes.length < MAX_NODES && (hits.length === 0 ? <p className="text-sm text-night-500">{tt.quest.noResults}</p> : (
          <ul className="max-h-72 overflow-auto rounded border border-night-800">
            {hits.map((it) => (
              <li key={it.quest.id}>
                <button type="button" disabled={has(it.quest.id)} onClick={() => { add(it); setQuery(''); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-night-800 disabled:opacity-40">
                  <span className="min-w-0 flex-1"><span className="block truncate">{it.quest.name}</span><span className="block truncate text-xs text-night-500">{where(it)}</span></span>
                  <LevelBadge lv={it.quest.lv} />
                </button>
              </li>
            ))}
          </ul>
        ))}
        {!query.trim() && quick.length > 0 && nodes.length < MAX_NODES && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-night-500">{t.quick}</span>
            {quick.map((it) => (
              <button key={it.quest.id} type="button" onClick={() => add(it)} title={where(it)}
                className="max-w-full truncate rounded-full border border-night-700 bg-night-800 px-2.5 py-1 text-xs hover:border-gold-600">+ {it.quest.name}</button>
            ))}
          </div>
        )}
        {nodes.length > 0 && (
          <ul className="space-y-2">
            {nodes.map((n, i) => {
              const it = byId.get(n.id), row = rows?.[i], ready = row?.result?.ready;
              return (
                <li key={n.id} className="space-y-2 rounded-lg border border-gold-500/25 bg-night-950/60 p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{nodeName(i)}</span>{it && <span className="block truncate text-xs text-night-400">{where(it)}</span>}</span>
                    <LevelBadge lv={it?.quest.lv} />
                    <button type="button" onClick={() => change(nodes.filter((x) => x.id !== n.id))} aria-label={t.remove(nodeName(i))} className="px-2 py-1 text-night-400 hover:text-red-300">✕</button>
                  </div>
                  {row && (
                    <p role="status" className={`text-xs ${ready ? 'text-emerald-300' : row.status === 'done' ? 'text-amber-300' : 'text-night-400'}`}>
                      {row.status !== 'done' ? t.status[row.status] : ready ? t.ready : row.result!.options.length ? t.missing : t.nothing}
                    </p>
                  )}
                  {ready && (
                    <div className="flex flex-wrap items-center gap-2">
                      {ready.map((m) => (
                        <span key={m.key} className="flex items-center">
                          <FaceIcon face={m.svt.face} name={m.key.startsWith('s') ? t.friend(m.svt.name) : m.svt.name} size={32} className={m.key.startsWith('s') ? 'ring-1 ring-gold-400' : ''} />
                          {m.ce && <FaceIcon face={m.ce.face} name={m.ce.name} size={24} />}
                        </span>
                      ))}
                      <button type="button" onClick={() => onLoad({ slots: slotsOf(ready), mcId: mc?.id, quest: n })} className="btn-ghost ml-auto px-3 py-1.5 text-xs">{t.open}</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="space-y-2 rounded-lg border border-night-700 p-3 text-sm">
          <p className="font-medium text-night-100">{t.whatIf}</p>
          {guest ? <div className="flex items-center gap-3"><FaceIcon face={guest.face} name={guest.name} size={40} /><span className="min-w-0 flex-1">{guest.name}<span className="block text-xs text-night-400">{t.whatIfAs}</span></span>
            <button type="button" disabled={busy} onClick={() => { setGuest(null); setHelped([]); }} aria-label={t.remove(guest.name)} className="px-2 py-1 text-night-400 hover:text-red-300 disabled:opacity-40">✕</button></div>
            : <ServantSearch items={strangers} onPick={(s) => { setGuest(s); setHelped([]); if (phase === 'done') setPhase('idle'); }} placeholder={t.whatIfPick} sub={(s) => `${s.rarity}★${data.servants.has(s.collectionNo) ? '' : ` · ${tt.goals.coming(region)}`}`} />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void start()} disabled={busy || !nodes.length || !roster.length} className="btn-primary min-h-11 px-6">{t.start}</button>
          {busy && <button type="button" onClick={() => { stop(); setPhase('done'); setRows((r) => r?.map((x) => (x.status === 'wait' || x.status === 'run' ? { status: 'error' } : x)) ?? null); }} className="btn-ghost min-h-11">{tt.solver.stop}</button>}
          {busy ? <span className="text-sm text-gold-400">{phase === 'check' ? t.checking : t.running}</span> : !nodes.length && <span className="text-sm text-night-400">{t.pick}</span>}
        </div>
      </section>

      {guest && rows && (helped.length > 0 || phase === 'done') && (
        <section className="panel space-y-3">
          <h2 className="panel-title">{t.withGuest(guest.name)}</h2>
          <p className={`text-sm ${helped.length ? 'text-emerald-300' : 'text-night-300'}`}>{!shut ? t.allReady : helped.length ? t.guestOpens(helped.length, shut) : t.guestNothing}</p>
          <ul className="space-y-2">{helped.map((h) => (
            <li key={h.node} className="space-y-2 rounded-lg border border-gold-500/25 bg-night-950/60 p-3 text-sm">
              <p className="font-medium">{nodeName(h.node)}</p>
              <div className="flex flex-wrap items-center gap-2">{h.team.map((m) => <FaceIcon key={m.key} face={m.svt.face} name={m.key.startsWith('s') ? t.friend(m.svt.name) : m.svt.name} size={32} className={m.key.startsWith('s') ? 'ring-1 ring-gold-400' : ''} />)}
                {data.servants.has(guest.collectionNo) && <button type="button" onClick={() => onLoad({ slots: slotsOf(h.team), mcId: mc?.id, quest: nodes[h.node]! })} className="btn-ghost ml-auto px-3 py-1.5 text-xs">{t.open}</button>}</div>
            </li>
          ))}</ul>
          <GoalButton on={wanted.has(guest.collectionNo)} onClick={() => void saveGoal(newGoal(levelsOf(guest.collectionNo, doc.servants), guest.rarity))} label={tt.goals.addNamed(guest.name)} />
          <p className="text-xs text-night-400">{t.guestNote}</p>
        </section>
      )}
      {rows && (ranked.length > 0 || phase === 'done') && (
        <section className="panel space-y-3">
          <h2 className="panel-title">{t.results}</h2>
          {ranked.length === 0 && <p className="text-sm text-night-300">{shut ? t.noOption : t.allReady}</p>}
          <ul className="space-y-2">
            {ranked.slice(0, 12).map((r) => {
              const goal = r.invest.kind === 'newCe' ? null : goalOf(r.invest, levelsOf(r.invest.no, doc.servants), svt(r.invest.no)?.atkGrowth.length ?? 120);
              const i = r.invest, ce = i.kind === 'newCe' ? ceOf(i.ceNo) : undefined, who = [...new Set(r.nodes.map((x) => x.no))];
              return (
                <li key={investKey(i)} className="flex items-start gap-3 rounded-lg border border-gold-500/25 bg-night-950/60 p-3 text-sm">
                  <FaceIcon face={ce ? ce.face : i.kind !== 'newCe' ? svt(i.no)?.face : undefined} name={label(i)} size={40} />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block font-medium text-night-50">{label(i)}</span>
                    {i.kind === 'newCe' && <span className="block text-xs text-night-400">{doc.ces.some((c) => c.collectionNo === i.ceNo) ? tt.solver.ceUpgrade : tt.solver.ceMissing} · {tt.solver.ceOn(who.map((n) => svt(n)?.name ?? n).join(', '))}</span>}
                    <span className="block text-xs text-gold-300">{t.opens(r.nodes.length, shut)}: {r.nodes.map((x) => nodeName(x.node)).join(', ')}</span>
                  </span>
                  {goal && <GoalButton on={wanted.has(goal.collectionNo)} onClick={() => void saveGoal(goal)} label={tt.goals.addNamed(label(i))} />}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-night-400">{t.note}</p>
        </section>
      )}
      {roster.length > 0 && <SkillPlan roster={roster} servants={data.servants} wanted={wanted} onGoal={(no, steps) => {
        const now = levelsOf(no, doc.servants), skillLv = now.skillLv.map((l, i) => steps.find((s) => s.num === i + 1 && s.why.length)?.to ?? l) as Goal['skillLv'];
        void saveGoal({ ...now, skillLv });
      }} />}
    </div>
  );
}
