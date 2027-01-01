import { useEffect, useMemo, useState } from 'react';
import { useRegionData } from '../app/RegionData';
import type { QuestEntry, QuestWar, Region } from '../data/types';
import { loadCuts, loadDrops } from './atlas';
import { stored } from './stored';
import { readNodes, type Cut, type Node, type RawNode } from './where';

/** The hardest node the user plays, and whether those that take Storm Pods count. */
export const choices = stored<{ max: string; pods: boolean }>('fgo-solver:where', { max: '', pods: true });
export type Quests = ReadonlyMap<number, { quest: QuestEntry; war: QuestWar }>;
const MAX_EVENT_NODES = 60, YEAR = 365 * 86400;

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
const eventNodes = (wars: readonly QuestWar[], now: number) => wars.filter((w) => w.eventId > 0).flatMap((w) => w.quests.filter((q) => q.type !== 'main'))
  .filter((q) => q.type === 'event' && q.openedAt <= now && q.closedAt > now && q.closedAt < now + YEAR && q.phases.length > 0)
  .sort((a, b) => b.openedAt - a.openedAt).slice(0, MAX_EVENT_NODES);

/** Every node that can be farmed now, with the AP campaigns. `events` are among `all` too. */
export function useNodes(region: Region) {
  const { data } = useRegionData();
  const [nodes, setNodes] = useState<Node[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cuts, setCuts] = useState<Cut[] | null>(null);
  const [cutsFailed, setCutsFailed] = useState(false);
  const [live, setLive] = useState<Map<number, Node | null>>(new Map());
  const [now] = useState(() => Date.now() / 1000);
  useEffect(() => {
    let alive = true;
    const on = <T,>(p: Promise<T>, ok: (x: T) => void, no: (e: unknown) => void) => { p.then((x) => { if (alive) ok(x); }, (e: unknown) => { if (alive) no(e); }); };
    on(loadNodes(region), setNodes, (e) => setError(e instanceof Error ? e.message : String(e)));
    on(loadCuts(region), (c) => setCuts(c.cuts), () => { setCuts([]); setCutsFailed(true); });
    return () => { alive = false; };
  }, [region]);
  const quests: Quests = useMemo(() => new Map((data?.quests ?? []).flatMap((war) => war.quests.map((quest) => [quest.id, { quest, war }] as const))), [data]);
  const open = useMemo(() => eventNodes(data?.quests ?? [], now), [data, now]);
  useEffect(() => {
    let alive = true;
    for (const q of open) {
      const phase = q.phases[q.phases.length - 1]!;
      loadDrops(region, q.id, phase).catch(() => null).then((d) => { if (alive) setLive((m) => new Map(m).set(q.id, d && { ...d, id: q.id, phase })); });
    }
    return () => { alive = false; };
  }, [region, open]);
  const events = useMemo(() => [...live.values()].flatMap((n) => (n && quests.has(n.id) ? [n] : [])), [live, quests]);
  const always = useMemo(() => (nodes ?? []).filter((n) => !live.get(n.id) && quests.has(n.id)), [nodes, live, quests]);
  const all = useMemo(() => [...events, ...always], [events, always]);
  return { ready: !!nodes && !!cuts && !!data, error, cuts: cuts ?? [], cutsFailed, quests, events, always, all, reading: open.length - live.size, now };
}
