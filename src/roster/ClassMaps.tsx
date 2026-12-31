import { useEffect, useMemo, useRef, useState } from 'react';
import { ClassIcon } from '../app/ClassIcon';
import { NumberInput } from '../app/NumberInput';
import { FaceIcon } from '../app/ServantIcon';
import type { Region } from '../data/types';
import type { RegionData } from '../data/load';
import { SCORE_KINDS, scoreOfSquares, type BoardMap, type ClassBoard, type ClassScore, type Square } from '../data/boards';
import { loadMats, type MatsData } from '../events/mats';
import { useT } from '../i18n';
import { costs, planBoard, QP, SAND, TORCHES, without, withPath, type PlanStep, type Saving } from './boardPlan';
import { boardWorth, goalWeight } from './boards';
import { Mats } from './MatList';
import type { RosterDoc } from './types';

const FIRST = 5;
// The game has no Italian: its names stay in English.
const TORCH_NAMES = ['Torch of Nova', 'Torch of the Morning Star', 'Torch of the Polar Star'];
const GOALS = ['mine', 'buster', 'arts', 'quick', 'all'] as const;
type Goal = (typeof GOALS)[number];
const CARDS = ['buster', 'arts', 'quick'] as const;
const box = 'min-w-0 rounded-lg border border-gold-500/25 bg-night-950/60 p-3';
const select = 'min-h-11 rounded border border-night-700 bg-night-800 px-2 text-base text-night-50 sm:text-sm';

const files = new Map<Region, Promise<BoardMap[]>>();
function loadMaps(region: Region): Promise<BoardMap[]> {
  const got = files.get(region) ?? fetch(`/data/${region}/boards.json`).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<BoardMap[]>;
  });
  files.set(region, got);
  got.catch(() => files.delete(region));
  return got;
}

/** The squares taken; null when only the totals are known. */
function takenOf(doc: RosterDoc, board: ClassBoard, squares: readonly Square[]): Set<number> | null {
  const ids = doc.boardSquares?.[board.id], score = doc.classScore?.[board.id];
  if (ids) return withPath(squares, ids);
  if (!score || SCORE_KINDS.every((k) => !score[k])) return new Set();
  return SCORE_KINDS.every((k) => score[k] >= board.max[k]) ? withPath(squares, Object.keys(board.squares).map(Number)) : null;
}

/** The class boards drawn, with the cheapest order to take their squares in. */
export function ClassMaps({ doc, data, onChange }: { doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const tt = useT(), t = tt.boards;
  const [maps, setMaps] = useState<BoardMap[] | null>(null), [mats, setMats] = useState<MatsData | null>(null), [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null), [by, setBy] = useState<Saving>('sand'), [goal, setGoal] = useState<Goal>('mine');
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    loadMaps(doc.region).then((m) => { if (alive) setMaps(m); }, (e: unknown) => { if (alive) setError(String(e)); });
    // Only names and icons: without them the plan still works.
    loadMats().then((m) => { if (alive) setMats(m); }, () => {});
    return () => { alive = false; };
  }, [doc.region]);
  const worth = useMemo(() => boardWorth(doc.servants, data.servants, data.constants), [doc.servants, data]);
  const all = useMemo(() => worth.flatMap((w) => {
    const squares = maps?.find((m) => m.id === w.board.id)?.squares;
    if (!squares) return [];
    const taken = takenOf(doc, w.board, squares);
    return [{ ...w, squares, taken: taken ?? new Set<number>(), known: !!taken }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [worth, maps, doc.boardSquares, doc.classScore]);
  const next = useMemo(() => all.filter((b) => b.known).flatMap((b) => planBoard(b.squares, b.taken, b.weight, by).map((step) => ({ b, step })))
    .sort((a, b) => b.step.worth / b.step.cost - a.step.worth / a.step.cost).slice(0, FIRST), [all, by]);
  if (error) return <section className="panel"><h2 className="panel-title">{t.map}</h2><p role="alert" className="text-sm text-red-300">{t.mapFailed(error)}</p></section>;
  if (!all.length) return null;

  const now = all.find((b) => b.board.id === (open ?? next[0]?.b.board.id)) ?? all[0]!;
  const put = (b: (typeof all)[number], ids: ReadonlySet<number>) => onChange({
    ...doc, boardSquares: { ...doc.boardSquares, [b.board.id]: [...ids].sort((x, y) => x - y) }, classScore: { ...doc.classScore, [b.board.id]: scoreOfSquares(b.board, ids) },
  });
  const unknown = all.filter((b) => !b.known && b.who.length);
  const weight = goal === 'mine' ? (now.who.length ? now.weight : goalWeight(CARDS)) : goalWeight(goal === 'all' ? CARDS : [goal]);
  return (
    <section className="panel space-y-4">
      <h2 className="panel-title">{t.map}</h2>
      <p className="text-sm text-night-300">{t.mapAbout}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-night-200">
        <label className="flex items-center gap-2">{t.save}
          <select value={by} onChange={(e) => setBy(e.target.value as Saving)} className={select}>{(['sand', 'qp'] as const).map((x) => <option key={x} value={x}>{t.saveBy[x]}</option>)}</select>
        </label>
        <label className="flex items-center gap-2">{t.sandHave}
          <NumberInput value={doc.items?.[SAND] ?? 0} min={0} max={999999} empty={0} onChange={(n) => onChange({ ...doc, items: { ...doc.items, [SAND]: n } })} label={t.sandHave}
            className="min-h-11 w-24 rounded border border-night-700 bg-night-950 px-2 text-right text-base text-night-50" />
        </label>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-gold-300">{t.nextAll}</h3>
        {next.length === 0 && <p className="text-sm text-night-400">{all.some((b) => b.who.length) ? !unknown.length && t.nextDone : t.noRoster}</p>}
        <ol className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {next.map(({ b, step }, i) => (
            <li key={`${b.board.id}-${step.ids[0]}`}>
              <button type="button" className={`${box} flex w-full items-center gap-2 text-left text-sm hover:border-gold-500/60`}
                onClick={() => { setOpen(b.board.id); setGoal('mine'); detail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                <span className="font-semibold text-gold-200">{i + 1}.</span>
                <span className="flex max-w-20 flex-wrap gap-0.5">{b.board.classes.slice(0, 4).map((c) => <ClassIcon key={c} name={c} size={22} />)}</span>
                <span className="min-w-0 flex-1"><Gives gives={step.gives} /><Cost step={step} /></span>
                <span className="flex shrink-0 gap-1">{b.who.slice(0, 2).map((w) => <FaceIcon key={w.collectionNo} face={w.face} name={w.name} size={28} />)}</span>
              </button>
            </li>
          ))}
        </ol>
        {unknown.length > 0 && <p className="flex flex-wrap items-center gap-1 text-xs text-amber-300">{t.unknownFor}{unknown.flatMap((b) => b.board.classes).map((c) => <ClassIcon key={c} name={c} size={20} />)}</p>}
      </div>

      <div ref={detail} className="scroll-mt-16 space-y-3">
        <div role="tablist" aria-label={t.map} className="flex flex-wrap gap-1.5">
          {all.map((b) => (
            <button key={b.board.id} type="button" role="tab" aria-selected={b === now} aria-label={b.board.classes.join(', ')} onClick={() => setOpen(b.board.id)}
              className={`flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-md border px-1.5 ${b === now ? 'border-gold-400 bg-gold-500/15' : 'border-night-700 bg-night-800'}`}>
              {b.board.classes.slice(0, 3).map((c) => <ClassIcon key={c} name={c} size={24} />)}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-night-200">{t.goal}
          <select value={goal} onChange={(e) => setGoal(e.target.value as Goal)} className={select}>{GOALS.map((g) => <option key={g} value={g}>{t.goals[g]}</option>)}</select>
        </label>
        {goal === 'mine' && !now.who.length && <p className="text-xs text-night-400">{t.noAttacker}</p>}
        {!now.known && <p className="text-sm text-amber-300">{t.unknown}</p>}
        <OneBoard key={now.board.id} squares={now.squares} taken={now.taken} weight={weight} by={by} mats={mats} have={doc.items?.[SAND] ?? 0} onTaken={(ids) => put(now, ids)} />
      </div>
      <p className="text-xs text-night-400">{t.mapNote}</p>
    </section>
  );
}

const short = (n: number, locale: string) => n.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 1 });

function Gives({ gives }: { gives: Partial<ClassScore> }) {
  const t = useT().boards;
  return <span className="flex flex-wrap gap-x-3 font-semibold">{SCORE_KINDS.filter((k) => gives[k]).map((k) => <span key={k} className={TEXT[k]}>{t.kinds[k]} +{gives[k]! / 10}%</span>)}</span>;
}

function Cost({ step }: { step: Pick<PlanStep, 'ids' | 'items'> }) {
  const tt = useT(), t = tt.boards;
  const parts = [t.squares(step.ids.length), t.sand((step.items.get(SAND) ?? 0).toLocaleString(tt.locale)), t.qp(short(step.items.get(QP) ?? 0, tt.locale)),
    ...TORCHES.flatMap((id, i) => (step.items.get(id) ? [`${step.items.get(id)} ${TORCH_NAMES[i]}`] : []))];
  return <span className="block text-xs tabular-nums text-night-300">{parts.join(' · ')}</span>;
}

function OneBoard({ squares, taken, weight, by, mats, have, onTaken }: {
  squares: readonly Square[]; taken: ReadonlySet<number>; weight: ClassScore; by: Saving; mats: MatsData | null; have: number; onTaken: (ids: ReadonlySet<number>) => void;
}) {
  const tt = useT(), t = tt.boards;
  const [full, setFull] = useState(false), [picked, setPicked] = useState<number | null>(null);
  const key = SCORE_KINDS.map((k) => weight[k]).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planBoard(squares, taken, weight, by), [squares, taken, key, by]);
  const stepOf = useMemo(() => new Map(plan.flatMap((s, i) => s.ids.map((id) => [id, i] as const))), [plan]);
  const total = costs(squares, new Set(stepOf.keys())), left = costs(squares, new Set(squares.filter((s) => !taken.has(s.id)).map((s) => s.id)));
  const num = (n: number) => n.toLocaleString(tt.locale);
  const sq = squares.find((s) => s.id === picked), way = sq && [...withPath(squares, [sq.id])].filter((id) => !taken.has(id));
  const running = plan.reduce<number[]>((l, s) => [...l, (l.at(-1) ?? 0) + (s.items.get(SAND) ?? 0)], []);
  return (
    <div className="space-y-3">
      {plan.length === 0 ? <p className="text-sm text-emerald-300">{t.nextDone}</p>
        : <p className="text-sm text-night-100">{t.sum(num(total.get(SAND) ?? 0), num(left.get(SAND) ?? 0), short(total.get(QP) ?? 0, tt.locale))}</p>}
      <Chart squares={squares} taken={taken} stepOf={stepOf} picked={picked} onPick={setPicked} />
      <p className="text-xs text-night-400">{t.legend}</p>
      {sq && way && (
        <div className={`${box} space-y-2 text-sm`} aria-live="polite">
          <p className="font-semibold text-night-50">{nameOf(t, sq)} <span className="font-normal text-night-400">· {taken.has(sq.id) ? t.isTaken : stepOf.has(sq.id) ? t.step(stepOf.get(sq.id)! + 1) : t.unused}</span></p>
          {!taken.has(sq.id) && <><p className="text-xs text-night-400">{t.pathCost}</p><Cost step={{ ids: way, items: costs(squares, new Set(way)) }} />{mats && <Mats list={costs(squares, new Set(way))} mats={mats} />}</>}
          {taken.has(sq.id)
            ? <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={() => onTaken(without(squares, taken, sq.id))}>{t.drop}</button>
            : <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={() => onTaken(new Set([...taken, ...way]))}>{t.take}</button>}
        </div>
      )}
      {plan.length > 0 && <h3 className="text-sm font-semibold text-gold-300">{t.route}</h3>}
      <ol className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {plan.slice(0, full ? undefined : FIRST + 1).map((s, i) => (
          <li key={s.ids[0]} className={`${box} space-y-2`}>
            <div className="flex items-start gap-2">
              <span className="font-semibold text-gold-200">{i + 1}.</span>
              <div className="min-w-0 flex-1 text-sm"><Gives gives={s.gives} /><Cost step={s} />
                <span className="block text-xs tabular-nums text-night-400">{t.running(num(running[i]!))}{have >= running[i]! && <span className="text-emerald-300"> · {t.enough}</span>}</span></div>
              {i === 0 && <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 py-1 text-sm" onClick={() => onTaken(new Set([...taken, ...s.ids]))}>{t.took}</button>}
            </div>
            {mats && <details><summary className="min-h-9 cursor-pointer py-1 text-xs text-night-200">{t.matsShow}</summary><Mats list={s.items} mats={mats} /></details>}
          </li>
        ))}
      </ol>
      {!full && plan.length > FIRST + 1 && <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={() => setFull(true)}>{t.showAll(plan.length)}</button>}
    </div>
  );
}

const TEXT = { buster: 'text-red-300', arts: 'text-sky-300', quick: 'text-emerald-300', np: 'text-gold-300' };
const COLOR: Partial<Record<Square['kind'], string>> = { buster: '#dc2626', arts: '#2563eb', quick: '#15803d', np: '#b45309' };
const LETTER: Record<Square['kind'], string> = { buster: 'B', arts: 'A', quick: 'Q', np: 'NP', crit: 'Crit', star: '★', extra: 'Ex', cs: 'CS', lock: '🔒', blank: '' };
type Copy = ReturnType<typeof useT>['boards'];
function nameOf(t: Copy, s: Square): string {
  const name = s.kind in t.kinds ? t.kinds[s.kind as keyof Copy['kinds']] : t.other[s.kind as keyof Copy['other']];
  return `${name}${s.card ? ` ${t.kinds[s.card]}` : ''}${s.value ? ` +${s.value / 10}%` : ''}`;
}

function Chart({ squares, taken, stepOf, picked, onPick }: { squares: readonly Square[]; taken: ReadonlySet<number>; stepOf: ReadonlyMap<number, number>; picked: number | null; onPick: (id: number) => void }) {
  const t = useT().boards, by = new Map(squares.map((s) => [s.id, s])), wrap = useRef<HTMLDivElement>(null);
  // Wider than a phone: it opens on the middle, where both trees start.
  useEffect(() => { const w = wrap.current; if (w) w.scrollLeft = (w.scrollWidth - w.clientWidth) / 2; }, []);
  const pad = 60, xs = squares.map((s) => s.x), ys = squares.map((s) => -s.y), x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const tone = (id: number) => (taken.has(id) ? 1 : stepOf.has(id) ? 0.95 : 0.4);
  return (
    <div ref={wrap} className="overflow-x-auto rounded-lg border border-night-700 bg-night-950">
      <svg viewBox={`${x0} ${y0} ${Math.max(...xs) + pad - x0} ${Math.max(...ys) + pad - y0}`} className="block w-full min-w-[920px] select-none" role="group" aria-label={t.map}>
        {squares.map((s) => {
          const p = s.prev === undefined ? undefined : by.get(s.prev);
          return p && <line key={s.id} x1={p.x} y1={-p.y} x2={s.x} y2={-s.y} strokeWidth={taken.has(s.id) ? 8 : 5} opacity={tone(s.id)} stroke={taken.has(s.id) ? '#fcd34d' : stepOf.get(s.id) === 0 ? '#f59e0b' : '#64748b'} />;
        })}
        {squares.map((s) => {
          const has = taken.has(s.id), step = stepOf.get(s.id), color = COLOR[s.kind] ?? '#475569', r = s.kind === 'blank' ? 14 : s.kind === 'lock' ? 26 : 37;
          const label = `${nameOf(t, s)}, ${has ? t.isTaken : step !== undefined ? t.step(step + 1) : t.unused}`;
          return (
            <g key={s.id} transform={`translate(${s.x} ${-s.y})`} role="button" tabIndex={0} aria-label={label} aria-pressed={picked === s.id} className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-white"
              onClick={() => onPick(s.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s.id); } }}>
              <title>{label}</title>
              <circle r={44} fill="transparent" />
              <circle r={r} fill={has ? color : '#0f172a'} stroke={picked === s.id ? '#ffffff' : step === 0 ? '#fbbf24' : has ? '#fcd34d' : color} strokeWidth={picked === s.id || step === 0 ? 8 : 5} opacity={tone(s.id)} />
              <g opacity={has || step !== undefined ? 1 : 0.55} fill="#f8fafc" textAnchor="middle" fontWeight="700" pointerEvents="none">
                <text y={s.kind in t.kinds ? -3 : 8} fontSize={s.kind === 'crit' ? 22 : 26}>{LETTER[s.kind]}</text>
                {s.kind in t.kinds && <text y={22} fontSize={21}>{s.value! / 10}%</text>}
              </g>
              {!has && step !== undefined && s.kind in t.kinds && <g pointerEvents="none" transform="translate(30 -30)"><circle r={17} fill="#fbbf24" /><text y={7} fontSize={20} fontWeight="700" textAnchor="middle" fill="#0f172a">{step + 1}</text></g>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
