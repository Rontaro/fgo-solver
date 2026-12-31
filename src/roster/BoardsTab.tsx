import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ClassIcon } from '../app/ClassIcon';
import { FaceIcon } from '../app/ServantIcon';
import type { RegionData } from '../data/load';
import { NO_SCORE, SCORE_KINDS, type ClassBoard, type ClassScore, type GrandGroup, type ScoreKind } from '../data/boards';
import { add, loadMats, missing, type MatsData } from '../events/mats';
import { useT } from '../i18n';
import { grandNeed, grandPicks, isReady, setGrand, type GrandNeed, type GrandPick } from './boards';
import { ClassMaps } from './ClassMaps';
import { Mats } from './MatList';
import type { OwnedServant, RosterDoc } from './types';

const PICKS = 3;
const card = 'min-w-0 rounded-lg border border-gold-500/25 bg-night-950/60 p-3';
const select = 'min-h-11 w-full rounded border border-night-700 bg-night-800 px-2 text-base sm:text-sm';
const Icons = ({ classes }: { classes: readonly string[] }) => <span className="flex flex-wrap items-center gap-1">{classes.map((c) => <ClassIcon key={c} name={c} size={24} />)}</span>;

/** Class Score and Grand servants of the roster, each with what to do first. */
export function BoardsTab({ doc, data, onChange, status }: { doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void; status: ReactNode }) {
  const t = useT().boards;
  return (
    <div className="space-y-4">
      <ScoreSection doc={doc} data={data} onChange={onChange} />
      <section className="panel space-y-3">
        <h2 className="panel-title">{data.constants.grand?.length ? t.grand : t.plan}</h2>
        <GrandSection doc={doc} data={data} onChange={onChange} />
      </section>
      <p className="text-xs text-night-500">{status}</p>
    </div>
  );
}

function ScoreSection({ doc, data, onChange }: { doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const t = useT().boards, boards = data.constants.boards ?? [];
  const put = (b: ClassBoard, s: ClassScore, full = false) => {
    const { [b.id]: _, ...rest } = doc.classScore ?? {}, { [b.id]: __, ...squares } = doc.boardSquares ?? {};
    onChange({ ...doc, classScore: SCORE_KINDS.some((k) => s[k] > 0) ? { ...rest, [b.id]: s } : rest, boardSquares: full ? { ...squares, [b.id]: Object.keys(b.squares).map(Number) } : squares });
  };
  return (
    <>
      <ClassMaps key={doc.region} doc={doc} data={data} onChange={onChange} />
      <section className="panel space-y-3">
        <h2 className="panel-title">{t.score}</h2>
        <p className="text-sm text-night-300">{t.scoreAbout}</p>
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {boards.map((b) => {
            const now = doc.classScore?.[b.id] ?? NO_SCORE, full = SCORE_KINDS.every((k) => now[k] >= b.max[k]), marked = !!doc.boardSquares?.[b.id];
            return (
              <li key={b.id} className={`${card} space-y-2`}>
                <div className="flex items-center justify-between gap-2">
                  <Icons classes={b.classes} />
                  <button type="button" className="btn-ghost min-h-11 px-3 py-1 text-sm" onClick={() => (full ? put(b, NO_SCORE) : put(b, b.max, true))}>{full ? t.clear : t.complete}</button>
                </div>
                {marked ? <>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-night-100">{SCORE_KINDS.map((k) => <span key={k}><span className="text-night-400">{t.kinds[k]}</span> {now[k] / 10}%</span>)}</p>
                  <p className="text-xs text-night-400">{t.fromMap}</p>
                </> : (
                  <div className="grid grid-cols-4 gap-2">
                    {SCORE_KINDS.map((k) => <ScoreSelect key={k} board={b} kind={k} value={now[k]} onChange={(v) => put(b, { ...now, [k]: v })} />)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function ScoreSelect({ board, kind, value, onChange }: { board: ClassBoard; kind: ScoreKind; value: number; onChange: (v: number) => void }) {
  const t = useT().boards, step = board.step[kind] || 1;
  const values = Array.from({ length: Math.floor(board.max[kind] / step) + 1 }, (_, i) => i * step);
  // A value from an older data set stays as it was.
  if (!values.includes(value)) values.push(value);
  return (
    <label className="space-y-1 text-xs text-night-300">{t.kinds[kind]}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={select}>
        {values.map((v) => <option key={v} value={v}>{v / 10}%</option>)}
      </select>
    </label>
  );
}

function GrandSection({ doc, data, onChange }: { doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const t = useT().boards;
  // Where they are not out yet the same choice is a plan, that no fight counts.
  const out = !!data.constants.grand?.length, groups = out ? data.constants.grand! : GRAND_PREVIEW, key = out ? 'grand' : 'grandPlan';
  const picks = useMemo(() => groups.map((g) => grandPicks(doc.servants, data.servants, g)), [groups, doc.servants, data]);
  const [mats, setMats] = useState<MatsData | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (out) return;
    let alive = true;
    loadMats().then((m) => { if (alive) setMats(m); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [out]);
  const needs = out ? [] : groups.map((g) => doc.servants.flatMap((o) => { const s = data.servants.get(o.collectionNo); return o.grandPlan && s && g.classes.includes(s.className) ? [grandNeed(o, s, g, mats)] : []; }));
  return (
    <>
      <p className="text-sm text-night-300">{out ? t.grandAbout : t.planAbout}</p>
      {!out && <Summary needs={needs} groups={groups} uncovered={groups.filter((_, i) => !picks[i]!.length)} mats={mats} failed={failed} have={doc.items} />}
      <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {groups.map((g, i) => (
          <li key={g.classes.join()} className={`${card} space-y-3`}>
            <Icons classes={g.classes} />
            <GrandSelect group={g} doc={doc} data={data} onChange={onChange} field={key} />
            {needs[i]?.map((n) => <NeedCard key={n.owned.collectionNo} need={n} group={g} mats={mats} have={doc.items} />)}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-gold-300">{t.best}</h3>
              {picks[i]!.length === 0 ? <p className="text-sm text-night-400">{t.nobody}</p> : (
                <ol className="space-y-2">
                  {picks[i]!.filter((p, n) => n < Math.max(PICKS, g.slots) || p.owned.grandPlan).map((p) => (
                    <PickRow key={p.svt.collectionNo} pick={p} group={g}
                      onChoose={p.owned[key] ? undefined : () => onChange({ ...doc, servants: setGrand(doc.servants, p.svt.collectionNo, true, g, data.servants, key) })} />
                  ))}
                </ol>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-night-400">{t.grandNote}</p>
    </>
  );
}

/** How far the whole plan is: chosen, ready, classes with nobody, and all that is missing. */
function Summary({ needs, groups, uncovered, mats, failed, have }: { needs: GrandNeed[][]; groups: GrandGroup[]; uncovered: GrandGroup[]; mats: MatsData | null; failed: boolean; have: RosterDoc['items'] }) {
  const t = useT().boards, all = needs.flat(), places = groups.reduce((a, g) => a + g.slots, 0);
  const total = new Map<number, number>();
  for (const n of all) add(total, [...n.mats ?? []]);
  const lacks = missing(total, have), grails = all.reduce((a, n) => a + n.grails, 0);
  return (
    <div className={`${card} space-y-2 text-sm`}>
      <p className="font-semibold text-gold-200">{t.planCount(all.length, places, all.filter(isReady).length)}</p>
      {uncovered.length > 0 && <p className="flex flex-wrap items-center gap-2 text-amber-300">{t.uncovered}<Icons classes={uncovered.flatMap((g) => g.classes)} /></p>}
      {all.length > 0 && grails > 0 && <p className="text-night-200">{t.grails(grails)}</p>}
      {all.length > 0 && (failed ? <p className="text-red-300">{t.matsFailed}</p> : mats && (lacks.size > 0
        ? <><p className="text-night-200">{have ? t.matsLeft : t.matsAll}</p><Mats list={lacks} mats={mats} /></>
        : <p className="text-emerald-300">{t.matsEnough}</p>))}
    </div>
  );
}

function NeedCard({ need: n, group, mats, have }: { need: GrandNeed; group: GrandGroup; mats: MatsData | null; have: RosterDoc['items'] }) {
  const t = useT().boards, o = n.owned, lacks = missing(n.mats ?? new Map(), have);
  const row = (ok: boolean, text: string) => <li className={ok ? 'text-emerald-300' : 'text-amber-300'}>{ok ? '✓' : '✗'} {text}</li>;
  return (
    <div className="space-y-2 rounded-md bg-night-900 p-3 text-sm">
      <div className="flex items-center gap-2"><FaceIcon face={n.svt.face} name={n.svt.name} size={40} /><span className="min-w-0 truncate font-medium text-night-50">{n.svt.name}</span></div>
      <ul className="space-y-0.5">
        {row(!n.lv, n.lv ? t.needLv(o.lv, group.lv) + (n.grails ? ` (${t.grails(n.grails)})` : '') : t.lvOk(o.lv))}
        {row(!n.skills, n.skills ? t.needSkills(o.skillLv.join('/'), group.skillLv) : t.skillsOk)}
      </ul>
      {mats && lacks.size > 0 && <details><summary className="min-h-9 cursor-pointer py-1 text-night-200">{t.matsOne(lacks.size)}</summary><Mats list={lacks} mats={mats} /></details>}
    </div>
  );
}

/** The groups as JP has them, to plan where the region has none yet. */
const GRAND_PREVIEW: GrandGroup[] = [
  ...['saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker'].map((c) => ({ classes: [c], slots: 1, lv: 100, skillLv: 10 })),
  { classes: ['shielder', 'ruler', 'alterEgo', 'avenger', 'moonCancer', 'foreigner', 'pretender', 'beast', 'beastEresh', 'unBeastOlgaMarie'], slots: 2, lv: 100, skillLv: 10 },
];

/** One menu per place: any servant of the classes, also one that does not attack. */
function GrandSelect({ group, doc, data, onChange, field }: { field: 'grand' | 'grandPlan'; group: GrandGroup; doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const t = useT().boards;
  const mine = doc.servants.flatMap((o) => { const s = data.servants.get(o.collectionNo); return s && group.classes.includes(s.className) ? [{ o, s }] : []; })
    .sort((a, b) => b.s.rarity - a.s.rarity || a.s.name.localeCompare(b.s.name));
  const chosen = mine.filter((x) => x.o[field]).map((x) => x.o.collectionNo);
  const change = (old: number | undefined, no: number | null) => {
    let next: OwnedServant[] = doc.servants;
    if (old !== undefined) next = setGrand(next, old, false, group, data.servants, field);
    if (no !== null) next = setGrand(next, no, true, group, data.servants, field);
    onChange({ ...doc, servants: next });
  };
  // One place more is offered as the ones before are taken.
  return (
    <div className="space-y-2">
      {Array.from({ length: Math.min(group.slots, chosen.length + 1) }, (_, i) => (
        <select key={i} aria-label={t.choose(i + 1)} value={chosen[i] ?? ''} className={select} disabled={!mine.length}
          onChange={(e) => change(chosen[i], e.target.value ? Number(e.target.value) : null)}>
          <option value="">{field === 'grand' ? t.none : t.planNone}</option>
          {mine.filter((x) => x.o.collectionNo === chosen[i] || !x.o[field]).map(({ o, s }) => <option key={o.collectionNo} value={o.collectionNo}>{s.name} · lv {o.lv} NP{o.npLv}</option>)}
        </select>
      ))}
    </div>
  );
}

function PickRow({ pick: { svt, owned, gain, needLv, needSkills }, group, onChoose }: { pick: GrandPick; group: GrandGroup; onChoose?: () => void }) {
  const tt = useT(), t = tt.boards;
  const need = [...(needLv ? [t.needLv(owned.lv, group.lv)] : []), ...(needSkills ? [t.needSkills(owned.skillLv.join('/'), group.skillLv)] : [])];
  return (
    <li className="flex items-center gap-2">
      <FaceIcon face={svt.face} name={svt.name} size={40} />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block truncate font-medium text-night-50">{svt.name}</span>
        <span className="block text-xs text-gold-300">NP{owned.npLv} · {t.gain(gain.toLocaleString(tt.locale, { maximumFractionDigits: 1 }))}</span>
        <span className={`block text-xs ${need.length ? 'text-amber-300' : 'text-emerald-300'}`}>{need.length ? t.missing(need.join(', ')) : t.ready}</span>
      </span>
      {owned.grand ? <span className="rounded bg-gold-500/20 px-2 py-1 text-xs font-semibold text-gold-200">Grand</span>
        : owned.grandPlan && !onChoose ? <span className="rounded bg-gold-500/20 px-2 py-1 text-xs font-semibold text-gold-200">{t.planned}</span>
        : onChoose && <button type="button" onClick={onChoose} className="btn-ghost min-h-11 px-3 py-1 text-sm">{t.pick}</button>}
    </li>
  );
}
