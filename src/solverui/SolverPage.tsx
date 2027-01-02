import SolverWorker from '../solver/worker?worker&inline';
import { FARM_KINDS, getSettings, saveSettings } from '../app/settings';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRegionData } from '../app/RegionData';
import type { CompactServant, CompactMC, Constants, FarmKind } from '../data/types';
import type { TeamMember } from '../engine/state';
import { IdbRosterStore } from '../roster/store';
import { canBeGrand, withBoards } from '../roster/boards';
import type { OwnedCE, OwnedServant, RosterDoc } from '../roster/types';
import { type NearMiss, type Partial, type Solution, type SolveStats } from '../solver/solve';
import { equippedMember, type CeFill, type CeFillChoice, type Slot } from '../solver/autocomplete';
import type { InMsg, OutMsg, Progress } from '../solver/worker-handler';
import { poolSize, SolverPool } from '../solver/pool';
import { recommend, type Advice } from '../solver/recommend';
import { questFromAtlas } from '../engine/quest';
import { waveHolds } from '../engine/enemy-turn';
import { compareHolds, type HoldResult, type HoldSolution } from '../solver/hold';
import { holdNames, holdView } from './hold';
import { barsIn, storyFromAtlas, type StoryQuest } from '../engine/story';
import { compareStories, type StoryResult, type StorySolution } from '../solver/story';
import { npcMember } from './npc';
import { withAi } from './storyQuest';
import { StoryNotes, StorySummary, StoryTurns } from './StoryResults';
import type { UpgradeHints } from '../solver/upgrades';
import type { CeHint } from '../solver/ces';
import { defaultMc, describeTurns, formatTurns, otherSwapMcs, ownedToMember, slotEnemyNames, supportMember, SUPPORT_POOL_CAP, type CeChoice } from './members';
import { QuestPicker, type PickedQuest, type QuestPreset } from './QuestPicker';
import { cePoolFor, dropCes, eventCeFill, friendChoice, withFriendCes, usualCes, eventCesFor, eventPicksFor } from './eventCes';
import { compareFound, spreadTeams } from './order';
import { clearName } from '../catalog/catalog';
import { friendNeed, type FriendNeed } from './friendNeed';
import { farmIn, fillPlaces, homeCes, USUAL_COST, type Filled, type Pin } from './fill';
import { CePicker } from './CePicker';
import { ServantPicker } from './ServantPicker';
import { lineKey, partyCost, spareMembers } from './spare';
import { BonusChips, dropTotal, teamBonus } from './eventBonus';
import { shareTeam } from '../saved/share';
import { addResult, addTeam, type SavedQuest } from '../saved/store';
import { dataVersionOf, toSavedMember } from '../saved/verify';
import { EXAMPLE } from './example';
import { autoFilled, emptySlot, TeamBuilder, type SlotState } from './TeamBuilder';
import type { Tab } from './ServantPicker';
import { DEFAULT_MAX_S, isUsable, noSolutionKind, oneSupport, takesSupport } from './picker';
import { Guide, guideShown, hideGuide } from './Guide';
import { PlayMode } from './PlayMode';
import { LookNotes, MarginBars, TurnSteps } from './TurnSteps';
import { FaceIcon } from '../app/ServantIcon';
import { toFgaCommand } from '../fga/command';
import { toFgaConfig } from '../fga/config';
import { saveFga } from '../fga/save';
import { FGA_ENABLED } from '../fga/enabled';
import { useT } from '../i18n';
import type { Messages } from '../i18n';

const store = new IdbRosterStore();
const MC_LV = 10;
/** Team solves kept between autocomplete runs (see solveCache). */
const SOLVE_CACHE_CAP = 20_000;
const MAX_SHOWN = 50, MAX_HOLDS = 10, LIST_STEP = 8;
/** The 4-turn search has more to try than a 3T one: at least this long. */
const HOLD_MIN_S = 60;
/** A long battle has far more to try than a 3T; and how many teams (a list, or the quest's servants) share that time. */
const STORY_MIN_S = 30, STORY_SHOWN = 3;
/** Keys of the quest's servants in an automatic search: above any collection number. */
const NPC_KEY = 1_000_000;
/** The most "Search longer" goes up to. */
const LONGEST_S = 300;

interface Found { solution: Solution & { hold?: HoldSolution['hold'] }; team?: string[]; need?: FriendNeed | null;
  /** Members nobody needs in it (spare.ts), and the line apart from them. */ spare?: string[]; line?: string }
const isSupportKey = (k: string) => /^[spl]\d/.test(k);
/** Lines whose need of a friend's CE is worked out: a phone would feel thousands. */
const NEEDS_MAX = 300;
/** The same for the members nobody needs: far quicker to tell. */
const SPARE_MAX = 2000;
interface Run { kind: 'team' | 'autocomplete'; front: string[]; back: string[]; mc: CompactMC; quest: string; q: SavedQuest; slotNames: (string | undefined)[][] }

/** A team and / or node to load into the solver (from the Teams / Results tabs); n changes on every request. */
export interface SolverLoad { n: number; slots?: SlotState[]; mcId?: number | null; quest?: { id: number; phase: number };
  /** As a long battle, also where a 3T would do. */ long?: true;
  /** It comes from someone else's link. */ shared?: true }

/** Runs something once the page around it has been drawn with the new values. */
function Once({ run }: { run: () => void }) {
  useEffect(run, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function SolverPage({ load, active = true, onRoster = () => {} }: { /** Goes to the roster: servants, or CEs. */ onRoster?: (ces: boolean) => void; load?: SolverLoad | null; /** The page is on screen: it stays alive behind the others. */ active?: boolean }) {
  const { region, data } = useRegionData();
  const tt = useT();
  const t = tt.solver;
  const [roster, setRoster] = useState<Pick<RosterDoc, 'servants' | 'classScore' | 'maxCost'>>({ servants: [] });
  /** The user's servants, with their class score. */
  const owned = useMemo((): OwnedServant[] => (data ? withBoards(roster.servants, roster.classScore, data.servants, data.constants) : roster.servants), [roster, data]);
  const [ownedCes, setOwnedCes] = useState<OwnedCE[]>([]);
  const [quest, setQuest] = useState<PickedQuest | null>(null);
  const [slots, setSlots] = useState<SlotState[]>(() => Array.from({ length: 6 }, emptySlot));
  const [mcId, setMcId] = useState<number | null>(null);
  /** The Mystic Codes tried one after the other on the same search. */
  const [triedMcs, setTriedMcs] = useState<number[]>([]);
  // null = the default for the run kind (autocomplete gets more time).
  const [maxSOverride, setMaxS] = useState<number | null>(() => getSettings().maxTimeS);
  const [running, setRunning] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [stats, setStats] = useState<Progress | SolveStats | null>(null);
  const [best, setBest] = useState<Partial | null | undefined>(undefined);
  const [closest, setClosest] = useState<NearMiss | null>(null);
  /** Autocomplete without a 3T: the team that came closest, and where it stopped. */
  const [nearTeam, setNearTeam] = useState<{ team: string[]; best: Partial } | null>(null);
  const [ceHints, setCeHints] = useState<(CeHint & { team?: string[] })[]>([]);
  const [hinting, setHinting] = useState(false);
  const [upgrades, setUpgrades] = useState<UpgradeHints | null>(null);
  const [exhausted, setExhausted] = useState<boolean | null>(null);
  const [stoppedByUser, setStoppedByUser] = useState(false);
  const [error, setError] = useState<{ message: string; reasons?: readonly string[] } | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  // The 4-turn search, on request after a run without a 3T: null = not asked yet.
  const [holds, setHolds] = useState<{ found: { solution: HoldSolution; team: string[] }[]; done?: Omit<HoldResult, 'solutions'> } | null>(null);
  /** What the last run was about: the quest and the teams (keys) that came closest. */
  const lastRun = useRef<{ common: { mc: CompactMC; mcLv: number; constants: Constants; rawQuest: PickedQuest['raw'] }; teams: string[][] } | null>(null);
  /** A long battle instead of a 3T: null = as the node asks (only when it cannot be a 3T). */
  const [longOn, setLong] = useState<boolean | null>(null);
  const [story, setStory] = useState<{ q: StoryQuest; found: { s: StorySolution; team: string[] }[]; done?: Omit<StoryResult, 'solutions'>; team: string[] } | null>(null);
  const [showText, setShowText] = useState(false);
  /** What the CEs of the free places bring home first (kept in the settings), and the places filled so far, by solution. */
  const [farm, setFarm] = useState<FarmKind | null>(() => getSettings().farm);
  /** What the user picked for the free places of a solution, by the key of the member whose place it is; and the picker open now. */
  const [pins, setPins] = useState<ReadonlyMap<Found, ReadonlyMap<string, Pin>>>(new Map());
  const [filling, setFilling] = useState<{ f: Found; place: string; what: 'servant' | 'ce' } | null>(null);
  const fills = useRef(new WeakMap<Found, { with: readonly unknown[]; fill: Filled | null }>());
  const [byBonus, setByBonus] = useState(false), [byCost, setByCost] = useState(false);
  /** Cards opened or closed by hand, by id; the first one is open on its own. */
  const [opened, setOpened] = useState<Map<string, boolean>>(new Map());
  const [playing, setPlaying] = useState<Omit<Parameters<typeof PlayMode>[0], 'onClose'> | null>(null);
  const [guideOn, setGuide] = useState(guideShown), [loaded, setLoaded] = useState(false);
  /** Start asked while the team was being filled in: it goes as soon as the slots are there. */
  const [asked, setAsked] = useState(false);
  const [limit, setLimit] = useState(LIST_STEP);
  const results = useRef<HTMLElement>(null);
  const worker = useRef<{ terminate(): void; postMessage(m: InMsg): void } | null>(null);
  /** Complete autocomplete solves of this session, by scope (data, quest, MC) then teamKey. */
  const solveCache = useRef<{ scope: string; entries: Map<string, Solution[]> }>({ scope: '', entries: new Map() });
  const jobId = useRef(0);
  const members = useRef(new Map<string, TeamMember>());
  // The event CEs the last autocomplete run equipped (keys "<base>@<tag>", see equippedMember).
  const ceFillRef = useRef<CeFill | undefined>(undefined);
  /** The member a solution key names (also an autocomplete member wearing an event CE). */
  const memberAt = (k: string): TeamMember | undefined => {
    const m = members.current.get(k);
    if (m || !ceFillRef.current) return m;
    const e = equippedMember(k, (b) => members.current.get(b), ceFillRef.current);
    if (e) members.current.set(k, e);
    return e ?? undefined;
  };
  const [preset, setPreset] = useState<QuestPreset | null>(null);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  /** A message over the results, by name: it follows the language. */
  const [noteOf, setNote] = useState<((m: Messages) => string) | null>(null);
  const note = noteOf?.(tt);

  useEffect(() => {
    if (!load) return;
    // Teams saved before the one-support rule may hold several.
    if (load.slots) setSlots(oneSupport(load.slots, new Set(owned.map((o) => o.collectionNo))));
    if (load.mcId !== undefined && load.mcId !== null) setMcId(load.mcId);
    if (load.quest) setPreset({ ...load.quest, n: load.n });
    if (load.long) setLong(true);
    setNote(load.shared ? () => (m: Messages) => m.saved.sharedOpened : null);
  }, [load?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    // Again each time it comes back: the roster may have changed meanwhile.
    if (active) store.load(region).then((d) => { if (alive) { setRoster(d); setOwnedCes(d.ces); setLoaded(true); } });
    return () => { alive = false; };
  }, [region, active]);
  // Asked again inside: a link opened with the page has just set its own.
  useEffect(() => { if (data && mcId === null) setMcId((cur) => cur ?? defaultMc(data.mcs)?.id ?? null); }, [data, mcId]);
  /** Another code chosen in the settings: it takes the place of the old default, not of one picked here. */
  const startMc = useRef<number | null>(null);
  useEffect(() => {
    if (!data || !active) return;
    const next = defaultMc(data.mcs)?.id ?? null, old = startMc.current;
    startMc.current = next;
    if (old !== null && next !== old) setMcId((cur) => (cur === old ? next : cur));
  }, [data, active]);
  useEffect(() => () => worker.current?.terminate(), []);
  // Another node: its own kind of battle, and nobody lent by the last one.
  const questKey = quest && `${quest.id}-${quest.phase}`;
  useEffect(() => {
    if (!questKey) return;
    setLong(load?.long && questKey === `${load.quest?.id}-${load.quest?.phase}` ? true : null);
    setSlots((all) => (all.some((s) => s.npc !== undefined) ? all.map((s) => (s.npc !== undefined ? emptySlot() : s)) : all));
  }, [questKey]);
  /** The node as a long battle; null when its enemies are not known. */
  const battle = useMemo((): StoryQuest | null => { try { return quest ? storyFromAtlas(quest.raw) : null; } catch { return null; } }, [quest]);

  const sorted = useMemo(() => spreadTeams(found).slice(0, MAX_SHOWN), [found]);
  if (!data) return null;
  const chosenMc = quest?.mc ?? data.mcs.find((m) => m.id === mcId), mc = chosenMc;
  const long = !!battle && (longOn ?? !!quest?.unsupported), npcs = quest?.npcs ?? [], npcOnly = !!quest?.raw.isNpcOnly && npcs.length > 0;
  // Event bonus CEs of the chosen node, and the ones the team does not use yet (improvement hint).
  const eventCes = quest ? eventCesFor(data.ces, quest.raw, quest.eventId) : [];
  // With the ones for drops and points: to pick from, and first among the CEs suggested to a team without a 3T.
  const eventPicks = quest ? eventPicksFor(data.ces, quest.raw, quest.eventId) : [];
  const unusedEventCes = eventCes.filter((c) => !slots.some((s) => s.ceNo === c.collectionNo));

  const ceOf = (s: SlotState): CeChoice => ({ ce: s.ceNo === null ? null : data.ces.find((c) => c.collectionNo === s.ceNo) ?? null, lv: s.ceLv, mlb: s.ceMlb });
  const memberOf = (s: SlotState, i: number): TeamMember | null => {
    if (s.npc !== undefined) { const n = npcs.find((x) => x.id === s.npc); return n ? npcMember(n, `s${i}`, data.servants.values()) : null; }
    const svt = s.collectionNo !== null ? data.servants.get(s.collectionNo) : undefined;
    if (!svt) return null;
    if (s.kind !== 'support' && s.kind !== 'roster') return null;
    const o = owned.find((x) => x.collectionNo === s.collectionNo);
    // "r" = one of the user's own, "g" = one they do not have, "s" = the friend's.
    if (s.stats) return ownedToMember({ ...s.stats, collectionNo: svt.collectionNo, grand: canBeGrand(svt.className, data.constants) ? s.stats.grand : undefined, score: s.kind === 'roster' ? o?.score : undefined }, svt, s.kind === 'support' ? `s${i}` : `${o ? 'r' : 'g'}${svt.collectionNo}`, ceOf(s), s.form, s.look);
    if (s.kind === 'support') return supportMember(svt, `s${i}`, ceOf(s), s.form, s.look);
    return o ? ownedToMember(o, svt, `r${svt.collectionNo}`, ceOf(s), s.form, s.look) : supportMember(svt, `g${svt.collectionNo}`, ceOf(s), s.form, s.look);
  };

  const locked = slots.map(memberOf);
  /** Who to pick for a slot, by tab: with the user's own levels, or the support ones of Settings. */
  const advise = !quest || quest.unsupported || !mc ? undefined : (slot: number, tab: Tab): Advice | null => {
    const ownedNos = new Set(owned.map((o) => o.collectionNo));
    const pool = tab === 'roster'
      ? owned.flatMap((o) => { const s = data.servants.get(o.collectionNo); return s && isUsable(s) ? [ownedToMember(o, s, `r${o.collectionNo}`)] : []; })
      : [...data.servants.values()].filter((s) => isUsable(s) && (tab === 'support' || !ownedNos.has(s.collectionNo))).map((s) => supportMember(s, `p${s.collectionNo}`));
    // Only a help to choose: when a servant or the node cannot be measured the picker does without.
    try {
      return recommend({ pool, team: locked.flatMap((m, i) => (m && i !== slot ? [m] : [])), mc, mcLv: MC_LV, quest: questFromAtlas(quest.raw), constants: data.constants });
    } catch { return null; }
  };
  const keys = locked.flatMap((m) => (m ? [m.key] : []));
  const isAuto = slots.some((s) => s.kind === 'free' || s.kind === 'supportAuto' || s.kind === 'list');
  const maxS = maxSOverride ?? DEFAULT_MAX_S;
  /** Nothing chosen: the button leaves the whole team to the solver. */
  const blank = owned.length > 0 && slots.every((s) => s.kind === 'empty');
  const problem = !quest ? t.noQuest
    : quest.unsupported && !long ? t.unsupportedNode
    : !mc ? t.noMc
    : blank ? null
    : slots.filter(takesSupport).length > 1 ? t.oneSupport
    : new Set(keys).size !== keys.length ? t.dupServant
    : slots.some((s, i) => (s.kind === 'roster' || s.kind === 'support') && !locked[i]) ? t.incomplete
    : npcOnly && slots.some((s) => takesSupport(s) && s.kind !== 'supportAuto' && s.npc === undefined) ? tt.story.npcOnly
    : slots.some((s) => s.kind === 'list' && !(s.list ?? []).length) ? t.emptyList
    : !isAuto && keys.length === 0 ? t.emptyTeam
    : null;

  // Event bonus of each solution's party (event drop / point bonuses of the node's event).
  const withBonus = run ? found.map((f, i) => {
    const keysOf = f.team ?? [...run.front, ...run.back];
    const ms = keysOf.flatMap((k) => { const m = memberAt(k); return m ? [m] : []; });
    return { f, i, bonus: teamBonus(ms, run.q.eventId), cost: partyCost(ms, (k) => isSupportKey(k) || !!f.spare?.includes(k)) };
  }) : [];
  const maxCost = roster.maxCost ?? getSettings().maxCost, over = (c: number | null) => maxCost !== null && c !== null && c > maxCost;
  const hasBonus = withBonus.some((x) => x.bonus.length > 0);
  const shown = (byBonus && hasBonus
    ? [...withBonus].sort((a, b) => dropTotal(b.bonus) - dropTotal(a.bonus) || compareFound(a.f, b.f))
    : byCost ? [...withBonus].sort((a, b) => (a.cost ?? 999) - (b.cost ?? 999) || compareFound(a.f, b.f))
    : withBonus.filter((x) => sorted.includes(x.f)).sort((a, b) => sorted.indexOf(a.f) - sorted.indexOf(b.f)))
    // What the party screen would not take comes last.
    .sort((a, b) => Number(over(a.cost)) - Number(over(b.cost))).slice(0, MAX_SHOWN);

  const name = (k: string | undefined) => { const s = k && memberAt(k)?.svt; return s ? clearName(s, data.servants) : k ?? '?'; };
  const unit = (k: string | undefined) => (k ? memberAt(k) : undefined);

  /** The free places of a solution taken by the user's own servants, with CEs that bring something home. */
  const fillOf = (f: Found): Filled | null => {
    const l = lastRun.current;
    const mine = pins.get(f);
    if (!run || !l || f.solution.hold || (!owned.length && !mine)) return null;
    const deps = [mine, farm, maxCost, owned, ownedCes, data], had = fills.current.get(f);
    if (had && had.with.every((x, i) => x === deps[i])) return had.fill;
    const ms = (f.team ?? [...run.front, ...run.back]).flatMap((k) => { const m = memberAt(k); return m ? [m] : []; });
    // Somebody put there by hand with a CE is there on purpose.
    const spare = (f.spare ?? []).filter((k) => f.team || !memberAt(k)?.ce);
    let fill: Filled | null = null;
    try {
      fill = fillPlaces(ms, spare, isSupportKey, { servants: data.servants, owned, ces: new Map(data.ces.map((c) => [c.collectionNo, c])), ownedCes },
        { maxCost: maxCost ?? USUAL_COST, eventId: run.q.eventId, first: farm }, { ...l.common, quest: questFromAtlas(l.common.rawQuest) }, f.solution, mine);
    } catch { /* only a suggestion */ }
    fills.current.set(f, { with: deps, fill });
    return fill;
  };
  const pin = (f: Found, place: string, p: Pin) => setPins((all) => new Map(all).set(f, new Map(all.get(f)).set(place, { ...all.get(f)?.get(place), ...p })));
  /** "bond +10%, QP +2%": what a CE brings home on this node. */
  const farmText = (m: TeamMember) => {
    if (!m.ce || !run) return '';
    const drops = ((m.ceMlb ? m.ce.bonusMlb : m.ce.bonus) ?? []).filter((b) => b.eventId === run.q.eventId && run.q.eventId > 0);
    return [...(drops.length ? [t.farmEvent] : []), ...farmIn(m.ce, m.ceMlb, run.q.eventId).map((x) => `${t.farmKinds[x.kind]} +${x.flat ? x.value : `${x.value / 10}%`}`)].join(', ');
  };

  const start = (seconds = maxS, swapTo?: CompactMC) => {
    const mc = swapTo ?? chosenMc;
    if (problem || !quest || !mc) return;
    if (blank) { setSlots(autoFilled(slots)); setAsked(true); return; }
    if (long) { void startStory(seconds, mc); return; }
    setTriedMcs((l) => [...(swapTo ? l : []), mc.id]);
    worker.current?.terminate();
    const w = new SolverPool(() => new SolverWorker(), isAuto ? poolSize(navigator) : 1);
    worker.current = w;
    const id = ++jobId.current;
    const map = new Map<string, TeamMember>();
    const add = (m: TeamMember) => { map.set(m.key, m); return m; };
    const team = locked.flatMap((m) => (m ? [add(m)] : []));
    const common = { mc, mcLv: MC_LV, constants: data.constants, rawQuest: quest.raw, maxMs: seconds * 1000 };
    let msg: InMsg;
    let ceFill: CeFill | undefined;
    const rosterCes = slots.flatMap((s) => ((s.kind === 'roster' || s.kind === 'list') && s.ceNo !== null ? [s.ceNo] : []));
    if (isAuto) {
      const ok = (cn: number) => data.servants.get(cn)?.unsupported.length === 0;
      const roster = owned.filter((o) => ok(o.collectionNo)).map((o) => add(ownedToMember(o, data.servants.get(o.collectionNo)!, `r${o.collectionNo}`)));
      // The chosen ones keep their own CE and levels under their key.
      team.forEach(add);
      const supportPool = npcOnly ? npcs.map((n) => add(npcMember(n, `p${NPC_KEY + n.id}`, data.servants.values()))) : [...data.servants.values()].filter((s) => s.unsupported.length === 0).slice(0, SUPPORT_POOL_CAP)
        .map((s) => add(supportMember(s, `p${s.collectionNo}`)));
      // A list slot: its servants, each as a member (roster stats or support defaults), with the slot's CE and form.
      const listMembers = (s: SlotState, i: number): TeamMember[] => (s.list ?? []).flatMap(({ tab, no }) => {
        const svt = data.servants.get(no);
        const o = owned.find((x) => x.collectionNo === no);
        if (!svt) return [];
        return [add(tab === 'roster' && o ? ownedToMember(o, svt, `r${no}`, ceOf(s), s.form, s.look) : supportMember(svt, tab === 'roster' ? `g${no}` : `l${i}-${no}`, ceOf(s), s.form, s.look))];
      });
      const acSlots: Slot[] = slots.flatMap((s, i): Slot[] => (locked[i] ? [{ locked: locked[i]! }]
        : s.kind === 'free' ? [{ free: true }] : s.kind === 'supportAuto' ? [{ support: true }]
        : s.kind === 'list' ? [{ pool: listMembers(s, i) }] : []));
      // Event node: auto-picked members wear the event CEs (owned copies; the support the best one MLB).
      // The suggested teams can wear any other copy of the user's instead.
      const fill = eventCes.length ? eventCeFill(eventCes, ownedCes, rosterCes, quest.eventId) : { roster: [], support: null };
      ceFill = withFriendCes({ ...fill, usual: usualCes(data.ces, ownedCes, rosterCes) }, data.ces);
      // Same data, quest, MC and support stats: reuse the complete solves of earlier runs.
      const scope = JSON.stringify([dataVersionOf(data), quest.id, quest.phase, quest.eventId, mc.id, MC_LV, getSettings().support]);
      if (solveCache.current.scope !== scope) solveCache.current = { scope, entries: new Map() };
      msg = { type: 'solve', id, payload: { ...common, kind: 'autocomplete', slots: acSlots, roster, supportPool, ceFill,
        supportKeys: [...map.keys()].filter((k) => /^[sl]\d/.test(k)),
        cache: [...solveCache.current.entries],
        ownKeys: [...map.keys()].filter((k) => k.startsWith('r')), eventId: quest.eventId, cePool: cePoolFor(data.ces, eventPicks, ownedCes, rosterCes),
        maxPerTeam: Math.max(1000, Math.min(5000, common.maxMs / 10)) } };
    } else {
      const usual = usualCes(data.ces, ownedCes, rosterCes);
      ceFill = { roster: [], support: null, usual };
      msg = { type: 'solve', id, payload: { ...common, kind: 'team', team, usual, eventId: quest.eventId, cePool: cePoolFor(data.ces, eventPicks, ownedCes, rosterCes), ownKeys: team.filter((m) => m.key.startsWith('r')).map((m) => m.key) } };
    }
    members.current = map;
    lastRun.current = { common: { mc, mcLv: MC_LV, constants: data.constants, rawQuest: quest.raw }, teams: isAuto ? [] : [team.map((m) => m.key)] };
    ceFillRef.current = ceFill;
    const nodeQuest = questFromAtlas(quest.raw);
    const k = team.map((m) => m.key);
    setRun({ kind: isAuto ? 'autocomplete' : 'team', front: k.slice(0, 3), back: k.slice(3), mc, quest: quest.label,
      q: { id: quest.id, phase: quest.phase, label: quest.label, eventId: quest.eventId }, slotNames: slotEnemyNames(quest.raw) });
    setSavedKeys(new Set()); setPins(new Map()); setFilling(null); setOpened(new Map()); setLimit(LIST_STEP);
    setStory(null); setFound([]); setHolds(null); setStats(null); setBest(undefined); setClosest(null); setNearTeam(null); setCeHints([]); setHinting(false); setUpgrades(null); setExhausted(null); setStoppedByUser(false); setError(null); setRunning(true);

    let weighed = 0, looked = 0;
    const needOf = (solution: Solution, keysOf: readonly string[]): FriendNeed | null => {
      const friend = keysOf.find(isSupportKey), l = lastRun.current;
      if (!friend || !l || ++weighed > NEEDS_MAX) return null;
      const ms = keysOf.flatMap((x) => { const y = memberAt(x); return y ? [y] : []; }), fill = ceFillRef.current;
      try { return friendNeed(ms, friend, [...(fill?.support ? [fill.support] : []), ...(fill?.friend ?? [])], { ...l.common, quest: nodeQuest }, solution); } catch { return null; }
    };
    const spareOf = (solution: Solution, keysOf: readonly string[]): string[] => {
      const l = lastRun.current;
      if (!l || ++looked > SPARE_MAX) return [];
      const ms = keysOf.flatMap((x) => { const y = memberAt(x); return y ? [y] : []; });
      // In a team chosen by hand, whoever wears a CE for bond, QP or the event's items is there for that.
      const forGain = (y: TeamMember) => !isAuto && !!y.ce && (farmIn(y.ce, y.ceMlb, quest.eventId).length > 0 || teamBonus([{ ...y, svt: { ...y.svt, eventBonus: undefined } }], quest.eventId).length > 0);
      const stay = new Set(ms.filter((y) => isSupportKey(y.key) || forGain(y)).map((y) => y.key));
      try { return spareMembers(ms, (x) => stay.has(x), { ...l.common, quest: nodeQuest }, solution); } catch { return []; }
    };
    w.onmessage = ({ data: m }) => {
      if (m.id !== jobId.current) return;
      if (m.type === 'solution') {
        const all = m.team ?? k, need = needOf(m.solution, all), spare = spareOf(m.solution, all), line = spare.length ? lineKey(all.slice(0, 3), all.slice(3), spare, m.solution.turns) : undefined;
        // The same line with somebody else on a bench nobody leaves is no other solution.
        setFound((f) => (line && f.some((x) => x.line === line) ? f : [...f, { solution: m.solution, team: m.team, need, spare, line }]));
      }
      else if (m.type === 'progress') setStats(m.stats);
      else if (m.type === 'hints') setHinting(true);
      else if (m.type === 'ce') setCeHints((h) => [...h, { ...m.hint, team: m.team }]);
      else if (m.type === 'done') {
        if ('best' in m.result) { setBest(m.result.best); setClosest(m.result.closest ?? null); setUpgrades(m.result.upgrades ?? null); setStats(m.result.stats); }
        else setStats((s) => ({ triedTeams: (m.result as { triedTeams: number }).triedTeams, solutions: s && 'solutions' in s ? s.solutions : 0, ms: s?.ms ?? 0 }));
        if (m.near && lastRun.current) lastRun.current.teams = m.near;
        if (m.near?.[0] && m.far) setNearTeam({ team: m.near[0], best: m.far });
        if (m.cache) {
          const entries = solveCache.current.entries;
          for (const [k, v] of m.cache) entries.set(k, v);
          // Bounded: drop the oldest entries past the cap.
          for (const k of entries.keys()) { if (entries.size <= SOLVE_CACHE_CAP) break; entries.delete(k); }
        }
        setExhausted(m.result.exhausted); setRunning(false); w.terminate();
      } else if (m.type === 'error') { setError({ message: m.message, reasons: m.reasons }); setRunning(false); w.terminate(); }
    };
    w.onerror = (e) => { setError({ message: e.message || t.workerError }); setRunning(false); };
    w.postMessage(msg);
  };

  /** A long battle: the team as it is, or the likeliest ones for the places left to the solver; the quest's servants are lent too. */
  const startStory = async (seconds: number, mc: CompactMC) => {
    if (!quest || !battle) return;
    worker.current?.terminate();
    const w = new SolverPool(() => new SolverWorker(), poolSize(navigator)), id = ++jobId.current, map = new Map<string, TeamMember>();
    worker.current = w;
    const add = (m: TeamMember) => { map.set(m.key, m); return m; }, all = [...data.servants.values()], ok = (x: CompactServant | undefined): x is CompactServant => x?.unsupported.length === 0;
    const has = (k: SlotState['kind']) => slots.some((s) => s.kind === k);
    const roster = has('free') ? owned.flatMap((o) => { const x = data.servants.get(o.collectionNo); return ok(x) ? [add(ownedToMember(o, x, `r${o.collectionNo}`))] : []; }) : [];
    const lent = has('supportAuto') ? npcs.map((n) => add(npcMember(n, `p${NPC_KEY + n.id}`, all))) : [];
    const supportPool = [...lent, ...(has('supportAuto') && !npcOnly ? all.filter(ok).map((x) => add(supportMember(x, `p${x.collectionNo}`))) : [])];
    const team = locked.flatMap((m) => (m ? [add(m)] : []));
    const auto: Slot[] = slots.flatMap((s, i): Slot[] => (locked[i] ? [{ locked: locked[i]! }] : s.kind === 'free' ? [{ free: true }] : s.kind === 'supportAuto' ? [{ support: true }]
      : s.kind !== 'list' ? [] : [{ pool: (s.list ?? []).flatMap(({ tab, no }) => {
        const svt = data.servants.get(no), o = owned.find((x) => x.collectionNo === no);
        return svt ? [add(tab === 'roster' && o ? ownedToMember(o, svt, `r${no}`, ceOf(s), s.form, s.look) : supportMember(svt, tab === 'roster' ? `g${no}` : `l${i}-${no}`, ceOf(s), s.form, s.look))] : [];
      }) }]));
    const rosterCes = slots.flatMap((s) => ((s.kind === 'roster' || s.kind === 'list') && s.ceNo !== null ? [s.ceNo] : []));
    const fill = friendChoice(withFriendCes({ roster: [], support: null, usual: usualCes(data.ces, ownedCes, rosterCes) }, data.ces));
    members.current = map; ceFillRef.current = fill;
    setRun({ kind: 'team', front: team.slice(0, 3).map((m) => m.key), back: team.slice(3).map((m) => m.key), mc, quest: quest.label,
      q: { id: quest.id, phase: quest.phase, label: quest.label, eventId: quest.eventId }, slotNames: [] });
    setFound([]); setHolds(null); setStats(null); setBest(undefined); setClosest(null); setNearTeam(null); setCeHints([]); setHinting(false); setUpgrades(null); setExhausted(null); setStoppedByUser(false); setError(null); setRunning(true);
    setStory({ q: battle, found: [], team: [] });
    // what the enemies cast by themselves is not in the quest: asked for now
    let q = battle;
    try { q = storyFromAtlas(await withAi(region, quest.raw)); } catch { /* as it was */ }
    if (jobId.current !== id) return;
    setStory({ q, found: [], team: [] });
    w.onmessage = ({ data: m }) => {
      if (m.id !== jobId.current) return;
      if (m.type === 'progress') setStats(m.stats);
      else if (m.type === 'story') setStory((x) => x && { ...x, found: [...x.found, { s: m.solution, team: m.team }] });
      else if (m.type === 'storyDone') { setStory((x) => x && { ...x, done: m.result, team: m.team }); setRunning(false); w.terminate(); }
      else if (m.type === 'error') { setError({ message: m.message, reasons: m.reasons }); setRunning(false); w.terminate(); }
    };
    w.onerror = (e) => { setError({ message: e.message || t.workerError }); setRunning(false); };
    w.postMessage({ type: 'solve', id, payload: { kind: 'story', story: q, mc, mcLv: MC_LV, constants: data.constants, maxMs: Math.max(STORY_MIN_S, seconds) * 1000,
      // the page knows every member by its key: CEs put on by the search get the same keys as in a 3T
      ...(isAuto || (fill.usual?.length && team.some((m) => m.key.startsWith('r') && !m.ce)) ? { auto: { slots: auto, roster, supportPool, usual: fill.usual, friendCes: fill.friend, ownKeys: [...map.keys()].filter((k) => k.startsWith('r')) } } : { teams: [team] }) } } satisfies InMsg);
  };

  /** The search ran out of time: the same one, three times longer. */
  const longer = () => { const s = Math.min(LONGEST_S, maxS * 3); setMaxS(s); start(s); };

  /** The same search with another Mystic Code. */
  const withMc = (m: CompactMC) => { setMcId(m.id); start(maxS, m); };

  /** One turn more, for the team (or the teams) that found no 3T. */
  const startHold = () => {
    const l = lastRun.current;
    if (!l) return;
    const teams = l.teams.map((ks) => ks.flatMap((k) => { const m = memberAt(k); return m ? [m] : []; })).filter((x) => x.length);
    if (!teams.length) return;
    worker.current?.terminate();
    const w = new SolverWorker(), id = ++jobId.current;
    worker.current = w;
    setHolds({ found: [] }); setRunning(true); setHinting(false);
    w.onmessage = (e: MessageEvent<OutMsg>) => {
      const m = e.data;
      if (m.id !== jobId.current) return;
      if (m.type === 'hold') setHolds((h) => ({ ...h, found: [...(h?.found ?? []), { solution: m.solution, team: m.team }] }));
      else if (m.type === 'holdDone') { setHolds((h) => ({ found: h?.found ?? [], done: m.result })); setRunning(false); w.terminate(); }
      else if (m.type === 'error') { setError({ message: m.message, reasons: m.reasons }); setRunning(false); w.terminate(); }
    };
    w.onerror = (e) => { setError({ message: e.message || t.workerError }); setRunning(false); };
    w.postMessage({ type: 'solve', id, payload: { ...l.common, kind: 'hold', teams, maxMs: Math.max(HOLD_MIN_S, maxS) * 1000 } } satisfies InMsg);
  };

  const ceOn = (h: CeHint, key: string | undefined) => [h, ...(h.and ? [h.and] : [])].find((x) => x.key === key);
  /** Puts a team found by autocomplete in the slots it was tried in, with a suggested CE where there is one. */
  const putTeam = (team: readonly string[], h?: CeHint, at: (k: string) => TeamMember | undefined = memberAt) => {
    const keys = [...team];
    setSlots(slots.map((s, i) => {
      if (s.kind === 'empty') return s;
      const key = keys.shift(), m = key !== undefined ? at(key) : undefined;
      if (key === undefined || !m) return emptySlot();
      const npc = npcs.find((n) => key === `p${NPC_KEY + n.id}`);
      if (npc) return { ...emptySlot(), kind: 'support', npc: npc.id };
      if (locked[i]?.key === key) return putCe(m.ce && !locked[i]!.ce ? { ...s, ceNo: m.ce.collectionNo, ceLv: m.ceLv, ceMlb: m.ceMlb } : s, h, key);
      return putCe({ kind: isSupportKey(key) ? 'support' : 'roster', collectionNo: m.svt.collectionNo, ceNo: m.ce?.collectionNo ?? null, ceLv: m.ceLv, ceMlb: m.ceMlb, ...(s.form && { form: s.form }), ...(s.look !== undefined && { look: s.look }) }, h, key);
    }));
  };
  const putCe = (s: SlotState, h: CeHint | undefined, key: string | undefined): SlotState => {
    const c = h && ceOn(h, key);
    return c ? { ...s, ceNo: c.ceNo, ceLv: c.lv, ceMlb: c.mlb } : s;
  };
  /** Puts the suggested CEs on their servants. */
  const wearCe = (h: CeHint & { team?: string[] }) => (h.team ? putTeam(h.team, h) : setSlots(slots.map((s, i) => putCe(s, h, locked[i]?.key))));
  const ceFrom = (h: CeHint) => (h.from === 'own' ? t.ceOwn : isSupportKey(h.key) ? t.ceFriend
    : ownedCes.some((o) => o.collectionNo === h.ceNo) ? t.ceUpgrade : t.ceMissing);

  const fgaTeam = (keys: string[], at: (k: string) => TeamMember | undefined = memberAt) => keys.flatMap((k) => { const m = at(k); return m ? [m] : []; });
  const fgaRounds = () => lastRun.current?.common.rawQuest.stages.map((s) => s.round);
  const downloadFga = (f: Found, keys: string[], n: number, at?: (k: string) => TeamMember | undefined) => {
    if (!run) return;
    const team = fgaTeam(keys, at);
    // Support keys: s<slot> (locked support slot), p<collectionNo> (autocomplete pool) or l<slot>-<collectionNo> (list).
    const sup = team.find((m) => /^[spl]\d/.test(m.key));
    const json = toFgaConfig(f.solution, team, run.quest,
      sup ? { collectionNo: sup.svt.collectionNo, ceCollectionNo: sup.ce?.collectionNo, ceMlb: sup.ceMlb } : null, fgaRounds(), { region, mc: run.mc, drops: dropCes(data.ces, run.q.eventId) });
    void saveFga(json, `${f.solution.hold ? '4T' : '3T'}-${run.quest.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_')}-${n}.fga`);
  };
  const copyFga = (f: Found, keys: string[], at?: (k: string) => TeamMember | undefined) => {
    void navigator.clipboard?.writeText(toFgaCommand(f.solution, fgaTeam(keys, at), fgaRounds()));
  };

  const saveTeam = () => {
    const name = window.prompt(tt.saved.teamNamePrompt, quest?.label ?? '');
    if (name === null) return;
    void addTeam(region, { name: name.trim() || tt.saved.untitled, slots: slots.map((s) => ({ ...s })), mcId }).then(() => setNote(() => (m: Messages) => m.saved.teamSaved));
  };
  // For who has not put anything in yet; whoever has servants and CEs never sees it.
  const guide = guideOn && loaded && (!owned.length || !ownedCes.length) && !run && !holds;
  const canExample = !quest && !preset && slots.every((s) => s.kind === 'empty')
    && EXAMPLE.slots.every((s) => s.collectionNo === null || data.servants.has(s.collectionNo))
    && data.quests.some((w) => w.quests.some((q) => q.id === EXAMPLE.quest.id));
  const loadExample = () => {
    setSlots(EXAMPLE.slots.map((s) => ({ ...s })));
    setMcId(EXAMPLE.mcId);
    setPreset({ ...EXAMPLE.quest, n: Date.now() });
    setNote(() => (m: Messages) => m.solver.exampleLoaded);
  };
  const share = () => {
    void shareTeam({ region, mcId, quest: quest && { id: quest.id, phase: quest.phase }, slots }, quest?.label ?? tt.saved.untitled)
      .then((copied) => setNote(copied ? () => (m: Messages) => m.saved.linkCopied : null), () => setNote(() => (m: Messages) => m.saved.linkFailed));
  };
  const viewOf = (s: Found['solution']) => (s.hold && lastRun.current ? holdView(s.hold, lastRun.current.common.rawQuest, waveHolds(lastRun.current.common.rawQuest)) : undefined);
  /** Saves a found solution or the closest line (Results tab). */
  const saveResult = (id: string, keys: string[], front: string[], back: string[], x: { kind: 'solution'; s: Found['solution'] } | { kind: 'closest'; c: NearMiss }, at: (k: string) => TeamMember | undefined = memberAt) => {
    if (!run) return;
    const ms = keys.flatMap((k) => { const m = at(k); return m ? [toSavedMember(m, /^[spl]\d/.test(k))] : []; });
    const base = {
      name: run.quest, quest: run.q, members: ms, front, back, mcId: run.mc.id, dataVersion: dataVersionOf(data),
    };
    const rec = x.kind === 'solution'
      ? { ...base, kind: 'solution' as const, turns: x.s.turns, margins: x.s.margins, actions: x.s.actions, usesSwap: x.s.usesSwap, ...(x.s.chance !== undefined && x.s.chance < 1 && { chance: x.s.chance }), ...(viewOf(x.s) && { hold: viewOf(x.s) }) }
      : { ...base, kind: 'closest' as const, turns: x.c.turns, missingPct: x.c.missingPct,
        actions: x.c.turns.flat().filter((st) => st.kind !== 'np').length, usesSwap: x.c.turns.flat().some((st) => !!st.swap) };
    void addResult(region, rec).then(() => { setSavedKeys((p) => new Set(p).add(id)); setNote(() => (m: Messages) => m.saved.resultSaved); });
  };
  // A servant lent by the quest cannot be rebuilt from the game's data: nothing to save.
  const saveBtn = (id: string, onClick: () => void) => !slots.some((s) => s.npc !== undefined) && !npcOnly && (
    <button type="button" onClick={onClick} disabled={savedKeys.has(id)}
      className="min-h-9 rounded-md border border-gold-500/40 px-3 text-xs text-gold-300 hover:border-gold-400 disabled:opacity-50">
      {savedKeys.has(id) ? tt.saved.saved : tt.saved.saveResult}
    </button>
  );

  /** "Kaleidoscope (not MLB is fine) or The Black Grail MLB": each CE once, in the easiest version that does. */
  const ceList = (l: readonly CeFillChoice[]) => [...new Set(l.map((c) => c.ce.name))]
    .map((n) => (l.some((c) => c.ce.name === n && !c.mlb) ? `${n} (${t.notMlbToo})` : `${n} MLB`)).join(t.or);
  /** Every 3T found hangs on the friend's CE: the ones that do. */
  const onlyWith = found.length > 0 && found.every((f) => Array.isArray(f.need)) ? found.flatMap((f) => f.need as CeFillChoice[]) : null;
  /** The members with what they wear. friendAny: the friend does without the CE it was tried with. */
  const memberTiles = (team: readonly string[], friendAny = false, spare: readonly string[] = [], fill: Filled | null = null,
    /** Opens the picker for a place; canSeat: anybody can sit there, else only its CE is free. */ edit?: { open: (k: string, what: 'servant' | 'ce') => void; canSeat: (k: string) => boolean }) => (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {team.map((k) => {
        if (spare.includes(k)) return edit ? (
          <li key={k}>
            <button type="button" onClick={() => edit.open(k, 'servant')} className="flex w-full min-w-0 items-center gap-2 rounded-md text-left hover:bg-night-800/60">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-dashed border-sky-400/70 text-sky-300">+</span>
              <span className="min-w-0 flex-1 text-xs"><span className="block text-night-50">{t.spare}</span><span className="block text-sky-300">{t.spareTap}</span></span>
            </button>
          </li>
        ) : (
          <li key={k} className="flex min-w-0 items-center gap-2">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-dashed border-night-500 text-night-300">+</span>
            <span className="min-w-0 flex-1 text-xs"><span className="block text-night-50">{t.spare}</span><span className="block text-night-400">{t.spareNote}</span></span>
          </li>
        );
        const m = fill?.members.get(k) ?? unit(k), ce = friendAny && isSupportKey(k) ? null : m?.ce, farms = m && fill?.changed.includes(k) ? farmText(m) : '';
        const seat = edit?.canSeat(k), ceFree = !!edit && !isSupportKey(k) && (seat || !unit(k)?.ce);
        const who = m ? clearName(m.svt, data.servants) : name(k);
        return (
          <li key={k} className="flex min-w-0 items-center gap-2">
            {seat ? <button type="button" onClick={() => edit!.open(k, 'servant')} aria-label={t.changeWho(who)} className="shrink-0 rounded-md ring-1 ring-sky-400/70"><FaceIcon face={m?.svt.face} name={who} size={36} /></button>
              : <FaceIcon face={m?.svt.face} name={who} size={36} className={`shrink-0 ${isSupportKey(k) ? 'ring-1 ring-emerald-400' : ''}`} />}
            {ceFree ? <button type="button" onClick={() => edit!.open(k, 'ce')} aria-label={t.changeCe(who)} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-sky-300 ring-1 ring-sky-400/70">{ce ? <FaceIcon face={ce.face} name={ce.name} size={36} /> : '+'}</button>
              : ce && <FaceIcon face={ce.face} name={ce.name} size={28} className="shrink-0" />}
            <span className="min-w-0 flex-1 text-xs">
              <span className="block text-night-50">{who}{fill?.seated.includes(k) && <span className="text-sky-300"> · {t.filler}</span>}{m?.grand && <span className="text-gold-300"> · Grand</span>}{isSupportKey(k) && <span className="text-emerald-300"> · {t.friendTag}</span>}</span>
              {ce ? <span className="block text-night-300">{ce.name} <b className={`whitespace-nowrap ${m?.ceMlb ? 'text-gold-300' : 'text-night-200'}`}>{m?.ceMlb ? 'MLB' : t.notMlb}</b></span>
                : friendAny && isSupportKey(k) ? <span className="block text-emerald-300">{t.friendAny}</span>
                : <span className="block text-night-500">{t.anyCe}</span>}
              {farms && <span className="block text-sky-300">{farms}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
  const solutionCard = (f: Found, i: number, bonus: ReturnType<typeof teamBonus>, first = false, cost: number | null = null) => {
    if (!run) return null;
    const hold = viewOf(f.solution), id = hold ? `h${JSON.stringify(f.solution.turns)}` : `s${i}`;
    const full = fillOf(f), fill = f.team ? full : null;
    /** The card shows the party with its free places taken; a team chosen by hand stays as it is, with the proposal below. */
    const unit = (k: string | undefined) => (k ? fill?.members.get(k) ?? memberAt(k) : undefined);
    const tk = fill?.team ?? f.team ?? [...run.front, ...run.back], put = full?.team ?? f.team;
    const name = (k: string | undefined) => { const s = unit(k)?.svt; return s ? clearName(s, data.servants) : k ?? '?'; };
    const orig = f.team ?? [...run.front, ...run.back], placeOf = (k: string) => orig[(full?.team ?? orig).indexOf(k)] ?? k;
    const edit = hold ? undefined : { open: (k: string, what: 'servant' | 'ce') => setFilling({ f, place: placeOf(k), what }), canSeat: (k: string) => !!f.spare?.includes(placeOf(k)) };
    const useTeam = put && <button type="button" disabled={running} onClick={() => putTeam(put, undefined, (k) => full?.members.get(k) ?? memberAt(k))} className="min-h-9 rounded-md border border-gold-500/40 px-3 text-xs text-gold-300 hover:border-gold-400 disabled:opacity-40">{t.ceUseTeam}</button>;
    const front = f.team ? tk.slice(0, 3) : run.front, back = f.team ? tk.slice(3) : run.back;
    const open = opened.get(id) ?? first, sure = f.solution.chance === undefined || f.solution.chance >= 1;
    /** The CE worth showing: a friend that does without the one it was tried with shows none. */
    const worn = (k: string) => (f.need === true && isSupportKey(k) ? null : unit(k)?.ce);
    const steps = () => describeTurns(f.solution.turns, front, back, run.mc, (k) => unit(k)?.svt.collectionNo);
    const enemyAt = (tn: number, slot: number) => holdNames(run.slotNames, hold, tn, slot);
    return (
      <div key={id} className={`rounded-lg border bg-night-950/60 text-sm ${open ? 'border-gold-500/50' : 'border-gold-500/20'}`}>
        <button type="button" aria-expanded={open} onClick={() => setOpened((m) => new Map(m).set(id, !open))} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-night-800/50">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="flex">
              {tk.map((k) => (f.spare?.includes(k)
                ? <span key={k} title={t.spare} className="mr-1.5 grid h-[34px] w-[34px] place-items-center rounded-md border border-dashed border-night-500 text-sm text-night-300">+</span>
                : <span key={k} className="relative mr-1.5">
                  <FaceIcon face={unit(k)?.svt.face} name={name(k)} size={34} className={isSupportKey(k) ? 'ring-1 ring-emerald-400' : fill?.seated.includes(k) ? 'opacity-60' : ''} />
                  {f.team && worn(k) && <FaceIcon face={worn(k)!.face} name={worn(k)!.name} size={18} className="absolute -bottom-1 -right-1 ring-1 ring-night-950" />}
                </span>
              ))}
            </span>
            <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${sure ? 'bg-emerald-900/70 text-emerald-200' : 'bg-amber-900/60 text-amber-200'}`}>{sure ? t.sure : `${Math.floor(f.solution.chance! * 100)}%`}</span>
            <span className="text-xs text-night-300">{t.actions(f.solution.actions)}{f.solution.usesSwap ? t.orderChange : ''}</span>
            {cost !== null && <span className={`text-xs ${over(cost) ? 'font-semibold text-red-300' : 'text-night-300'}`}>{over(cost) ? t.costOver(cost, maxCost!) : t.cost(cost)}</span>}
          </span>
          <span aria-hidden className="chevron" />
        </button>
        {open && <div className="space-y-3 border-t border-night-800 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-night-400">
          <MarginBars margins={f.solution.margins} />
          {saveBtn(id, () => saveResult(id, tk, [...front], [...back], { kind: 'solution', s: f.solution }, unit))}
        </div>
        {(!sure || bonus.length > 0 || f.solution.dots) && <div className="flex flex-wrap items-center gap-2 text-xs">
          {!sure && <span className="rounded border border-amber-400/60 px-1.5 py-0.5 text-amber-200">{t.chance(Math.floor(f.solution.chance! * 100), f.solution.luck)}</span>}
          {f.solution.dots && <span className="rounded border border-amber-400/60 px-1.5 py-0.5 text-amber-200">{t.dots(f.solution.dots.join(', '))}</span>}
          <BonusChips lines={bonus} items={data.items} />
        </div>}
        {f.team && (
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-wider text-gold-300">{t.team}</p>
            {memberTiles(tk, f.need === true, f.spare, fill, edit)}
          </div>
        )}
        {!f.team && !!f.spare?.length && <p className="text-xs text-emerald-300">{t.spareAre(f.spare.map(name).join(', '))}</p>}
        {!f.team && full && (
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-wider text-gold-300">{t.fillTitle}</p>
            {memberTiles(full.changed, false, [], full, edit)}
          </div>
        )}
        {edit && (full || (f.team && !!f.spare?.length)) && (
          <p className="text-xs text-sky-300">{t.fillHint}{pins.has(f) && <button type="button" onClick={() => setPins((all) => { const n = new Map(all); n.delete(f); return n; })} className="ml-2 min-h-9 underline">{t.fillReset}</button>}</p>
        )}
        {full?.broken && <p role="status" className="rounded border border-red-400/50 bg-red-950/30 px-2 py-1 text-xs text-red-200">{t.fillBroken}</p>}
        {full && <p className={`text-xs ${full.cost > (maxCost ?? USUAL_COST) ? 'text-red-300' : 'text-night-300'}`}>{maxCost === null ? t.fillCostAbout(full.cost, USUAL_COST) : t.fillCost(full.cost, maxCost, cost)}</p>}
        {!full && cost !== null && !hold && <p className="text-xs text-night-300">{maxCost === null ? t.costAbout(cost) : over(cost) ? t.costTooMuch(cost - maxCost) : t.costLeft(maxCost - cost)}</p>}
        {f.need === true && !f.team && <p className="text-xs text-emerald-300">{name(tk.find(isSupportKey))}: {t.friendAny}</p>}
        {f.need && f.need !== true && (
          <p className="rounded border border-amber-400/50 bg-amber-950/30 px-2 py-1 text-xs text-amber-200">{t.friendNeeds(name(tk.find(isSupportKey)), ceList(f.need))}</p>)}
        <LookNotes team={tk.filter((k) => !f.spare?.includes(k)).map(unit)} mc={run.mc} name={name} />
        <TurnSteps turns={steps()} unit={unit} enemyAt={enemyAt} hold={hold} />
        <button type="button" onClick={() => setPlaying({ turns: steps(), unit, name, enemyAt, hold, mcName: run.mc.name, title: run.quest })} className="btn-primary min-h-11 w-full py-1.5 text-sm"><span aria-hidden className="play-icon" /> {tt.play.open}</button>
        {showText && (
          <div className="border-t border-night-700 pt-1 text-xs text-night-300">
            {formatTurns(f.solution.turns, front, back, name, run.mc, tt.turns, (k) => unit(k)?.svt.collectionNo).map((l, j) => <p key={j}>{l}</p>)}
          </div>
        )}
        {!FGA_ENABLED && useTeam}
        {FGA_ENABLED && (
          <div className="pt-1">
            <div className="flex flex-wrap gap-2">
              <button onClick={() => downloadFga(f, tk, i + 1, unit)} className="min-h-9 rounded-md border border-gold-500/40 px-3 text-xs text-gold-300 hover:border-gold-400">{t.downloadFga}</button>
              <button onClick={() => copyFga(f, tk, unit)} className="min-h-9 rounded-md border border-gold-500/40 px-3 text-xs text-gold-300 hover:border-gold-400">{t.copyCommand}</button>
              {useTeam}
            </div>
            <p className="mt-1 text-xs text-night-500">{t.fgaWarning}</p>
          </div>
        )}
        </div>}
      </div>
    );
  };

  /** The picker of a free place, over the page. */
  const fillPicker = () => {
    if (!filling || !run) return null;
    const { f, place, what } = filling, full = fillOf(f), orig = f.team ?? [...run.front, ...run.back], keys = full?.team ?? orig;
    const at = (k: string) => full?.members.get(k) ?? memberAt(k), here = at(keys[orig.indexOf(place)] ?? place), shut = () => setFilling(null);
    const others = keys.filter((k, i) => orig[i] !== place && !isSupportKey(k) && (full?.seated.includes(k) || !f.spare?.includes(orig[i]!)));
    const cur = pins.get(f)?.get(place)?.ce;
    const value = cur !== undefined ? { ceNo: cur?.ce?.collectionNo ?? null, ceLv: cur?.lv ?? 1, ceMlb: cur?.mlb ?? false } : { ceNo: here?.ce?.collectionNo ?? null, ceLv: here?.ceLv ?? 1, ceMlb: here?.ceMlb ?? false };
    return what === 'servant' ? (
      <ServantPicker title={t.spare} servants={data.servants} owned={owned} usedRoster={new Set(others.flatMap((k) => at(k)?.svt.collectionNo ?? []))} supportTaken
        initialTab={owned.length ? 'roster' : 'guest'} onPick={(_, no) => { pin(f, place, { no }); shut(); }} onClose={shut} />
    ) : (
      <CePicker title={here ? clearName(here.svt, data.servants) : t.spare} ces={data.ces} value={value} ownedCes={ownedCes} homeCes={homeCes(data.ces, ownedCes, run.q.eventId, farm)} eventCes={eventPicks} onClose={shut}
        onChange={(patch) => { const v = { ...value, ...patch }, ce = data.ces.find((c) => c.collectionNo === v.ceNo); pin(f, place, { ce: ce ? { ce, lv: v.ceLv, mlb: v.ceMlb } : null }); }} />
    );
  };

  const stop = () => {
    const w = worker.current;
    if (!w) return;
    if (!holds) setStoppedByUser(true);
    w.postMessage({ type: 'cancel', id: jobId.current } satisfies InMsg);
    const id = jobId.current;
    setTimeout(() => {
      if (worker.current === w && jobId.current === id) { w.terminate(); setRunning((r) => { if (r && !holds) setExhausted(false); return false; }); }
    }, 1000);
  };

  const doing = story ? tt.story.running : holds ? t.holdRunning : hinting ? t.runningHints : t.running;
  return (
    <div className="space-y-4 pb-20 lg:grid lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:items-start lg:gap-5 lg:space-y-0 lg:pb-0">
      <div className="space-y-4">
      {guide && <Guide servants={owned.length} ces={ownedCes.length} quest={!!quest} onRoster={onRoster} onExample={canExample ? loadExample : undefined} onClose={() => { setGuide(false); hideGuide(); }} />}
      <QuestPicker region={region} wars={data.quests} onChange={setQuest} preset={preset} />
      {quest?.raw.extraDetail?.isUseGrandBoard === 1 && <p className="rounded border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">{tt.boards.grandNode}</p>}
      {quest && battle && (
        <div className="panel space-y-2 !py-3">
          <div role="group" aria-label={tt.story.mode} className="grid grid-cols-2 gap-2 text-sm">
            {([false, true] as const).map((x) => (
              <button key={String(x)} type="button" aria-pressed={long === x} disabled={running || (!x && !!quest.unsupported)} onClick={() => setLong(x)}
                className={`min-h-11 rounded-lg border px-2 disabled:opacity-40 ${long === x ? 'border-gold-500 bg-gold-900/60 font-semibold text-gold-200' : 'border-night-700 bg-night-800 hover:bg-night-700'}`}>{x ? tt.story.long : tt.story.short}</button>
            ))}
          </div>
          {long && <p className="text-xs text-night-300">{barsIn(quest.raw) > 1 ? `${tt.story.hasBars(barsIn(quest.raw))} ` : ''}{tt.story.about}</p>}
          {(quest.raw.restrictions ?? []).map((r, i) => <p key={i} className="text-xs text-amber-200">{tt.story.restriction(r.dialogMessage || r.noticeMessage || r.title || r.restriction?.name || '')}</p>)}
        </div>
      )}
      <TeamBuilder slots={slots} setSlots={setSlots} servants={data.servants} ces={data.ces} mcs={data.mcs} owned={owned}
        npcs={npcs} npcOnly={npcOnly} questMc={quest?.mc} mcId={mcId} setMcId={setMcId} maxS={maxS} setMaxS={setMaxS} isAuto={isAuto} defaultMaxS={DEFAULT_MAX_S} onSaveTeam={saveTeam} onShareTeam={share} ownedCes={ownedCes} eventCes={eventPicks} advise={advise}
        grandClasses={data.constants.grand?.flatMap((g) => g.classes)} />
      {note && <p role="status" className="text-sm text-gold-300">{note}</p>}
      </div>
      <section ref={results} className={`panel scroll-mt-4 space-y-4 ${run || error ? '' : 'hidden lg:block'} ${sorted.length > 0 ? 'border-gold-500 shadow-[0_0_40px_rgba(217,184,108,0.12)]' : ''}`}>
        <h2 className="flex items-baseline gap-3"><span className="panel-num" aria-hidden="true">III</span><span className="panel-title">{t.heading}</span></h2>
        <div className="hidden flex-wrap items-center gap-3 lg:sticky lg:top-0 lg:z-20 lg:-mx-5 lg:flex lg:bg-night-900/95 lg:px-5 lg:py-3">
          <button onClick={() => start()} disabled={running || !!problem} className="btn-primary min-h-11 px-8 font-display text-base font-bold tracking-widest">{long ? tt.story.start : t.start}</button>
          <button onClick={stop} disabled={!running} className="btn-ghost min-h-11 disabled:opacity-40">{t.stop}</button>
          {problem && <span className="text-sm text-night-400">{problem}</span>}
          {running && <span className="text-sm text-gold-400">{doing}</span>}
        </div>
        {!run && !error && <p className="text-sm text-night-300">{long ? tt.story.here : t.resultsHere}</p>}
        {stats && (
          <p className="text-xs text-night-400">
            {(stats.ms / 1000).toFixed(1)} s
            {'nodes' in stats ? t.statsNodes(stats.nodes.toLocaleString(tt.locale), stats.memoHits.toLocaleString(tt.locale))
              : t.statsTeams(stats.triedTeams)}
            {t.statsSolutions(story ? story.found.length : found.length)}
            {exhausted !== null && (exhausted ? t.exhausted : t.interrupted)}
          </p>
        )}
        {error && (
          <div className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
            <p>{error.reasons ? t.unsupportedQuest : t.error(error.message)}</p>
            {error.reasons && <ul className="list-disc pl-5">{error.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
          </div>
        )}
        {run?.kind === 'autocomplete' && ceFillRef.current && (ceFillRef.current.roster.length > 0 || ceFillRef.current.support) && (
          <p className="text-xs text-gold-300">{eventCes.length ? t.autoEventCes : t.autoFriendCe(ceFillRef.current.support?.ce.name ?? '')}</p>
        )}
        {run && story && (
          <div className="space-y-3">
            {[...story.found].sort((a, b) => compareStories(a.s, b.s)).slice(0, STORY_SHOWN).map((f, i) => (
              <details key={JSON.stringify(f.s.turns.map((x) => x.steps))} open={i === 0} className="rounded-lg border border-gold-500/40 bg-night-950/50 p-3">
                <summary className="flex cursor-pointer items-center"><StorySummary s={f.s} /></summary>
                <div className="mt-3 space-y-3">{memberTiles(f.team)}
                  {f.team.some((k) => !keys.includes(k)) && <button type="button" disabled={running} onClick={() => putTeam(f.team)} className="min-h-11 rounded-md border border-gold-500/40 px-3 text-xs text-gold-300 hover:border-gold-400 disabled:opacity-40">{t.ceUseTeam}</button>}
                  <StoryTurns turns={f.s.turns} team={f.team} mc={run.mc} unit={unit} name={name} /></div>
              </details>
            ))}
            {!running && !story.found.length && !error && (
              <div className="space-y-3 rounded-lg border border-amber-500/40 bg-night-950/60 p-4 text-sm">
                <p className="font-semibold text-amber-200">{tt.story.none}</p>
                {story.done?.far && <><p className="text-xs text-night-300">{story.done.far.wiped ? tt.story.wiped(story.done.far.turns.length) : tt.story.notYet(story.done.far.turns.length)}</p>
                  <details><summary className="cursor-pointer text-xs text-gold-300">{tt.story.seeFar}</summary><div className="mt-3"><StoryTurns turns={story.done.far.turns} team={story.team} mc={run.mc} unit={unit} name={name} /></div></details></>}
              </div>
            )}
            {!running && <StoryNotes notes={story.q.notes} risks={story.done?.risks ?? []} />}
            <p className="text-xs text-night-400">{tt.story.estimate}</p>
          </div>
        )}
        {!running && run && !story && found.length === 0 && !error && (
          <p className="text-sm text-amber-300">
            {{ none: t.noSolution, timeLimit: t.noSolutionTimeLimit(maxS), stopped: t.noSolutionStopped }[noSolutionKind(exhausted, stoppedByUser)]}{' '}
            {/* The search's own shortfall is an optimistic bound: the closest real line below replaces it. */}
            {best && !closest ? (best.missingDamagePct !== undefined
              ? t.missingDamage(best.wave, (best.missingDamagePct * 100).toFixed(1))
              : t.npNotCharged(best.wave)) : ''}
          </p>
        )}
        {!running && run && found.length === 0 && !error && nearTeam && (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-night-950/60 p-4 text-sm">
            <p className="font-semibold text-amber-200">{t.nearTitle}</p>
            {memberTiles(nearTeam.team)}
            <p className="text-night-100">{nearTeam.best.missingDamagePct !== undefined ? t.nearDamage(nearTeam.best.wave, Math.max(1, Math.round(nearTeam.best.missingDamagePct * 100))) : t.npNotCharged(nearTeam.best.wave)}</p>
            <p className="text-xs text-night-300">{t.nearNote}</p>
            <button type="button" onClick={() => putTeam(nearTeam.team)} className="btn-ghost min-h-11">{t.ceUseTeam}</button>
          </div>
        )}
        {!running && run && !story && found.length === 0 && !error && !(holds?.found.length || holds?.done?.exhausted) && (
          <div className="flex flex-wrap items-center gap-3">
            {noSolutionKind(exhausted, stoppedByUser) === 'timeLimit' && maxS < LONGEST_S && (
              <button type="button" onClick={longer} className="btn-ghost min-h-11">{t.longer(Math.min(LONGEST_S, maxS * 3))}</button>
            )}
            {otherSwapMcs(data.mcs, [...triedMcs, run.mc.id]).map((m) => (
              <button key={m.id} type="button" onClick={() => withMc(m)} className="btn-ghost min-h-11">{t.otherMc(m.name.replace(/^(Mystic Code: |魔術礼装･)/, ''))}</button>
            ))}
            {!lastRun.current?.common.rawQuest.boss && <>
              <button type="button" onClick={startHold} className="btn-ghost min-h-11">{t.holdTry}</button>
              <span className="min-w-0 flex-1 basis-56 text-xs text-night-400">{t.holdAbout}</span>
            </>}
          </div>
        )}
        {run && holds && (holds.found.length > 0 || !running) && (
          <div className="space-y-3">
            {holds.found.length > 0 ? (
              <>
                <h3 className="font-display text-base font-bold text-gold-200">{t.holdTitle}</h3>
                <p className="text-xs text-amber-200">{t.holdWarn}</p>
                {[...holds.found].sort((a, b) => compareHolds(a.solution, b.solution)).slice(0, MAX_HOLDS)
                  .map((f, i) => solutionCard({ solution: f.solution, ...(run.kind === 'autocomplete' && { team: f.team }) }, i, [], i === 0))}
              </>
            ) : (
              <div className="space-y-1 text-sm text-amber-300">
                <p>{holds.done?.exhausted ? t.holdNone : t.holdNoneTime}</p>
                {holds.done?.blocked.map((b) => <p key={b.wave} className="text-xs text-night-300">{t.holdBlocked(b.wave + 1, b.why.name, t.holdWhat[b.why.what])}</p>)}
              </div>
            )}
          </div>
        )}
        {run && ceHints.length > 0 && (
          <div className="space-y-3 rounded-lg border border-gold-500/60 bg-night-950/60 p-4 text-sm">
            <p className="font-semibold text-gold-200">{ceHints.every((h) => h.and) ? t.cesPairTitle : t.cesTitle}</p>
            <ul className="space-y-3">
              {ceHints.map((h, n) => {
                const list = [h, ...(h.and ? [h.and] : [])].flatMap((x) => { const ce = data.ces.find((c) => c.collectionNo === x.ceNo); return ce ? [{ x, ce }] : []; });
                const at = (x: CeHint) => locked.find((m) => m?.key === x.key);
                const on = list.every(({ x }) => at(x)?.ce?.collectionNo === x.ceNo && at(x)!.ceMlb === x.mlb);
                return (
                  <li key={n} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 space-y-1.5">
                      {h.team && (
                        <span className="flex flex-wrap items-center gap-1">
                          {h.team.map((k) => <FaceIcon key={k} face={unit(k)?.svt.face} name={name(k)} size={24} />)}
                        </span>
                      )}
                      {list.map(({ x, ce }, i) => (
                        <span key={x.key} className="flex items-center gap-2">
                          <FaceIcon face={unit(x.key)?.svt.face} name={name(x.key)} size={36} />
                          <FaceIcon face={ce.face} name={ce.name} size={36} />
                          <span className="min-w-0 flex-1">
                            <span className="block">{i > 0 && <b className="text-gold-300">+ </b>}{ce.name}{x.mlb ? ' MLB' : ''} <span className="text-night-400">{t.ceOn(name(x.key))}</span></span>
                            <span className={`block text-xs ${x.from === 'own' ? 'text-emerald-300' : 'text-night-400'}`}>{ceFrom(x)}</span>
                          </span>
                        </span>
                      ))}
                    </span>
                    {(h.team || list.every(({ x }) => at(x))) && (
                      <button type="button" disabled={running || (!h.team && on)} onClick={() => wearCe(h)} className="btn-ghost shrink-0 px-3 py-1.5 text-xs disabled:opacity-40">
                        {h.team ? t.ceUseTeam : on ? t.ceWorn : t.ceWear}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-night-400">{t.cesNote}</p>
          </div>
        )}
        {!running && run && !story && found.length === 0 && !error && ceHints.length === 0 && unusedEventCes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold-500/30 bg-night-950/60 p-3 text-sm">
            <span className="text-gold-300">{t.eventCeHint}</span>
            {unusedEventCes.slice(0, 8).map((c) => <FaceIcon key={c.collectionNo} face={c.face} name={c.name} size={32} />)}
          </div>
        )}
        {!running && run && found.length === 0 && !error && upgrades && (upgrades.hints.length > 0 || upgrades.member || upgrades.several || upgrades.hopeless) && (
          <div className="space-y-2 rounded-lg border border-gold-500/30 bg-night-950/60 p-4 text-sm">
            <p className="font-semibold text-gold-200">{t.upgradesTitle}</p>
            {upgrades.hints.length > 0 && (
              <ul className="space-y-1">
                {upgrades.hints.map((u, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <FaceIcon face={unit(u.key)?.svt.face} name={name(u.key)} size={28} />
                    <span>{name(u.key)}: {t.upgrade[u.kind](u.npLv ?? u.skill ?? 0)}</span>
                  </li>
                ))}
              </ul>
            )}
            {upgrades.member && <p>{t.upgradeMember(name(upgrades.member))}</p>}
            {upgrades.several && <p>{t.upgradeSeveral}</p>}
            {upgrades.hopeless && <p className="text-night-300">{t.upgradeHopeless}</p>}
            <p className="text-xs text-night-400">{t.upgradesNote}</p>
          </div>
        )}
        {!running && run && found.length === 0 && !error && closest && (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-night-950/60 p-4 text-sm">
            <p className="font-semibold text-amber-200">{t.closestTitle((closest.missingPct * 100).toFixed(1))}</p>
            <p className="text-xs text-night-300">{t.closestNote}</p>
            {saveBtn('closest', () => saveResult('closest', [...run.front, ...run.back], run.front, run.back, { kind: 'closest', c: closest }))}
            <LookNotes team={[...run.front, ...run.back].map(unit)} mc={run.mc} name={name} />
            <TurnSteps turns={describeTurns(closest.turns, run.front, run.back, run.mc, (k) => unit(k)?.svt.collectionNo)} unit={unit}
              enemyAt={(tn, slot) => run.slotNames[tn]?.[slot]} />
          </div>
        )}
        {run && onlyWith && (
          <p role="status" className="rounded-lg border border-amber-400/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">{(running ? t.friendOnlySoFar : t.friendOnly)(ceList(onlyWith))}</p>
        )}
        {run && sorted.length > 0 && (
          <div className="flex flex-wrap items-center gap-4 text-xs text-night-400">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} /> {t.showText}
            </label>
            {hasBonus && (
              <label className="flex items-center gap-2 text-gold-300">
                <input type="checkbox" checked={byBonus} onChange={(e) => { setByBonus(e.target.checked); setByCost(false); }} /> {t.sortByBonus}
              </label>
            )}
            {withBonus.some((x) => x.cost !== null) && found.length > 1 && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={byCost} onChange={(e) => { setByCost(e.target.checked); setByBonus(false); }} /> {t.sortByCost}
              </label>
            )}
            {owned.length > 0 && (
              <label className="flex items-center gap-2">{t.farmFirst}
                <select value={farm ?? ''} onChange={(e) => { const k = FARM_KINDS.find((x) => x === e.target.value) ?? null; setFarm(k); saveSettings({ ...getSettings(), farm: k }); }}
                  className="rounded border border-gold-500/30 bg-night-950 px-2 py-1 text-xs text-night-50">
                  <option value="">{t.farmAuto}</option>
                  {FARM_KINDS.map((k) => <option key={k} value={k}>{t.farmKinds[k]}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        {run && shown.length > 0 && <div className="space-y-2">{shown.slice(0, limit).map(({ f, i, bonus, cost }, n) => solutionCard(f, i, bonus, n === 0, cost))}</div>}
        {run && shown.length > limit && <button type="button" onClick={() => setLimit(limit + LIST_STEP)} className="btn-ghost min-h-11 w-full py-1.5 text-sm">{t.moreResults(shown.length - limit)}</button>}
      </section>
      {/* On phones the button is always at hand, over the menu. */}
      <div className="fixed inset-x-0 bottom-[var(--nav-h)] z-30 !m-0 border-t border-gold-500/30 bg-night-950/95 px-4 py-2 lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <p role="status" className="min-w-0 flex-1 text-xs leading-tight text-night-200">
            {running ? <><span className="block text-gold-300">{doing}</span>{stats && <span className="block tabular-nums">{Math.round(stats.ms / 1000)} s{'triedTeams' in stats ? t.statsTeams(stats.triedTeams) : ''}</span>}</>
              : problem ?? (story ? (story.found.length ? tt.story.won : tt.story.none) : run ? (found.length || holds?.found.length ? t.foundN(found.length || holds!.found.length) : t.foundNone) : quest?.label)}
          </p>
          {run && (!running || found.length > 0) && <button type="button" onClick={() => results.current?.scrollIntoView({ behavior: 'smooth' })} className="btn-ghost min-h-11 px-3 py-1 text-sm">{running ? t.see(found.length) : t.seeAll}</button>}
          {running ? <button type="button" onClick={stop} className="btn-ghost min-h-11 px-4 py-1">{t.stop}</button>
            : <button type="button" onClick={() => start()} disabled={!!problem} className="btn-primary min-h-11 px-5 py-1 font-display font-bold tracking-wider">{long ? tt.story.start : t.start}</button>}
        </div>
      </div>
      {asked && !blank && <Once run={() => { setAsked(false); start(); }} />}
      {fillPicker()}
      {playing && <PlayMode {...playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
