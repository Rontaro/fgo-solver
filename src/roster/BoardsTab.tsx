import { useMemo, type ReactNode } from 'react';
import { ClassIcon } from '../app/ClassIcon';
import { FaceIcon } from '../app/ServantIcon';
import type { RegionData } from '../data/load';
import { NO_SCORE, SCORE_KINDS, type ClassBoard, type ClassScore, type GrandGroup, type ScoreKind } from '../data/boards';
import { useT } from '../i18n';
import { grandPicks, scoreAdvice, setGrand, type GrandPick } from './boards';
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
        <h2 className="panel-title">{t.grand}</h2>
        <GrandSection doc={doc} data={data} onChange={onChange} />
      </section>
      <p className="text-xs text-night-500">{status}</p>
    </div>
  );
}

function ScoreSection({ doc, data, onChange }: { doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const tt = useT(), t = tt.boards, boards = data.constants.boards ?? [];
  const advice = useMemo(() => scoreAdvice(doc.servants, doc.classScore, data.servants, data.constants), [doc.servants, doc.classScore, data]);
  const num = (n: number) => n.toLocaleString(tt.locale, { maximumFractionDigits: 1 });
  const put = (b: ClassBoard, s: ClassScore) => {
    const { [b.id]: _, ...rest } = doc.classScore ?? {};
    onChange({ ...doc, classScore: SCORE_KINDS.some((k) => s[k] > 0) ? { ...rest, [b.id]: s } : rest });
  };
  return (
    <>
      <section className="panel space-y-3">
        <h2 className="panel-title">{t.scoreFirst}</h2>
        <p className="text-sm text-night-300">{advice.length ? t.scoreFirstAbout : doc.servants.length ? t.scoreDone : t.noRoster}</p>
        <ol className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {advice.map(({ board, steps }, i) => (
            <li key={board.id} className={`${card} space-y-2`}>
              <div className="flex items-center gap-2"><span className="font-semibold text-gold-200">{i + 1}.</span><Icons classes={board.classes} /></div>
              <ol className="space-y-1.5 text-sm">
                {steps.map((s) => (
                  <li key={s.kind} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-night-50">{t.kinds[s.kind]}</span>
                    <span className="tabular-nums text-night-200">{num(s.from / 10)} → {num(s.to / 10)}%</span>
                    <span className="text-xs text-gold-300">{t.gain(num(s.gain))}</span>
                    <span className="flex gap-1">{s.who.map((w) => <FaceIcon key={w.collectionNo} face={w.face} name={w.name} size={28} />)}</span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
        {advice.length > 0 && <p className="text-xs text-night-400">{t.scoreNote}</p>}
      </section>

      <section className="panel space-y-3">
        <h2 className="panel-title">{t.score}</h2>
        <p className="text-sm text-night-300">{t.scoreAbout}</p>
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {boards.map((b) => {
            const now = doc.classScore?.[b.id] ?? NO_SCORE, full = SCORE_KINDS.every((k) => now[k] >= b.max[k]);
            return (
              <li key={b.id} className={`${card} space-y-2`}>
                <div className="flex items-center justify-between gap-2">
                  <Icons classes={b.classes} />
                  <button type="button" className="btn-ghost min-h-11 px-3 py-1 text-sm" onClick={() => put(b, full ? NO_SCORE : b.max)}>{full ? t.clear : t.complete}</button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {SCORE_KINDS.map((k) => <ScoreSelect key={k} board={b} kind={k} value={now[k]} onChange={(v) => put(b, { ...now, [k]: v })} />)}
                </div>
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
  const out = !!data.constants.grand?.length, groups = data.constants.grand?.length ? data.constants.grand : GRAND_PREVIEW;
  const picks = useMemo(() => groups.map((g) => grandPicks(doc.servants, data.servants, g)), [groups, doc.servants, data]);
  return (
    <>
      {out ? <p className="text-sm text-night-300">{t.grandAbout}</p> : <p className="rounded border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">{t.notYet}</p>}
      <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {groups.map((g, i) => (
          <li key={g.classes.join()} className={`${card} space-y-3`}>
            <Icons classes={g.classes} />
            {out && <GrandSelect group={g} doc={doc} data={data} onChange={onChange} />}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-gold-300">{t.best}</h3>
              {picks[i]!.length === 0 ? <p className="text-sm text-night-400">{t.nobody}</p> : (
                <ol className="space-y-2">
                  {picks[i]!.slice(0, Math.max(PICKS, g.slots)).map((p) => (
                    <PickRow key={p.svt.collectionNo} pick={p} group={g}
                      onChoose={out && !p.owned.grand ? () => onChange({ ...doc, servants: setGrand(doc.servants, p.svt.collectionNo, true, g, data.servants) }) : undefined} />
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

/** The groups as JP has them, to plan where the region has none yet. */
const GRAND_PREVIEW: GrandGroup[] = [
  ...['saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker'].map((c) => ({ classes: [c], slots: 1, lv: 100, skillLv: 10 })),
  { classes: ['shielder', 'ruler', 'alterEgo', 'avenger', 'moonCancer', 'foreigner', 'pretender', 'beast', 'beastEresh', 'unBeastOlgaMarie'], slots: 2, lv: 100, skillLv: 10 },
];

/** One menu per place: any servant of the classes, also one that does not attack. */
function GrandSelect({ group, doc, data, onChange }: { group: GrandGroup; doc: RosterDoc; data: RegionData; onChange: (d: RosterDoc) => void }) {
  const t = useT().boards;
  const mine = doc.servants.flatMap((o) => { const s = data.servants.get(o.collectionNo); return s && group.classes.includes(s.className) ? [{ o, s }] : []; })
    .sort((a, b) => b.s.rarity - a.s.rarity || a.s.name.localeCompare(b.s.name));
  const chosen = mine.filter((x) => x.o.grand).map((x) => x.o.collectionNo);
  const change = (old: number | undefined, no: number | null) => {
    let next: OwnedServant[] = doc.servants;
    if (old !== undefined) next = setGrand(next, old, false, group, data.servants);
    if (no !== null) next = setGrand(next, no, true, group, data.servants);
    onChange({ ...doc, servants: next });
  };
  // One place more is offered as the ones before are taken.
  return (
    <div className="space-y-2">
      {Array.from({ length: Math.min(group.slots, chosen.length + 1) }, (_, i) => (
        <select key={i} aria-label={t.choose(i + 1)} value={chosen[i] ?? ''} className={select} disabled={!mine.length}
          onChange={(e) => change(chosen[i], e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t.none}</option>
          {mine.filter((x) => x.o.collectionNo === chosen[i] || !x.o.grand).map(({ o, s }) => <option key={o.collectionNo} value={o.collectionNo}>{s.name} · lv {o.lv} NP{o.npLv}</option>)}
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
        : onChoose && <button type="button" onClick={onChoose} className="btn-ghost min-h-11 px-3 py-1 text-sm">{t.pick}</button>}
    </li>
  );
}
