import { useEffect, useState } from 'react';
import { NumberInput } from '../app/NumberInput';
import { Link } from '../app/Link';
import { dropsPath } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { useT } from '../i18n';
import { IdbRosterStore } from '../roster/store';
import type { RosterDoc } from '../roster/types';
import { loadDetail, type EventDetail, type Forecast, type Live } from './atlas';
import { useFollow } from './follow';
import { date } from './format';
import { add, loadMats, missing, need, type Amount, type MatsData } from './mats';
import { stored } from './stored';

const HORIZON = 180 * 86400;
const rosters = new IdbRosterStore();
const choices = stored<{ target: number; roster: boolean }>('fgo-solver:mats', { target: 9, roster: true });

interface Row { id: number; name: string; when: string; mats?: EventDetail['mats'] }

/** What the coming events give of the materials that the followed servants, and the raised ones of the roster, still need. */
export function Materials({ live, data, now }: { live: Live | null; data: Forecast; now: number }) {
  const e = useT().events;
  const [open, setOpen] = useState(false);
  return (
    <details className="rounded-xl border border-gold-500/25 bg-night-900 p-3" onToggle={(x) => { if (x.currentTarget.open) setOpen(true); }}>
      <summary className="cursor-pointer font-semibold text-gold-300">{e.matsTitle}</summary>
      {open && <Body live={live} data={data} now={now} />}
    </details>
  );
}

function Body({ live, data, now }: { live: Live | null; data: Forecast; now: number }) {
  const t = useT(), e = t.events;
  const follow = useFollow(), { target, roster } = choices.use();
  const [mats, setMats] = useState<MatsData | null>(null);
  const [doc, setDoc] = useState<RosterDoc | null>(null);
  const [details, setDetails] = useState<Map<number, EventDetail | null>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const coming = data.items.filter((x) => x.kind === 'event' && x.end > now && x.at < now + HORIZON);
  const ids = coming.map((x) => x.id).join();

  useEffect(() => {
    let alive = true;
    loadMats().then((m) => { if (alive) setMats(m); }, (x: unknown) => { if (alive) setError(String(x)); });
    rosters.load('NA').then((d) => { if (alive) setDoc(d); }, () => { /* no roster: only the followed ones */ });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    for (const id of ids ? ids.split(',').map(Number) : []) {
      loadDetail('JP', id).catch(() => null).then((d) => { if (alive) setDetails((m) => new Map(m).set(id, d)); });
    }
    return () => { alive = false; };
  }, [ids]);
  if (error) return <p role="alert" className="mt-3 text-sm text-red-300">{e.failed(error)}</p>;
  if (!mats) return <p className="mt-3 text-sm text-night-400">{e.loading}</p>;

  const wanted = new Set(follow.servants.map((s) => s.id));
  const raised = data.all.flatMap((s) => {
    const o = doc?.servants.find((x) => x.collectionNo === s.collectionNo), m = mats.servants[s.collectionNo];
    if (!m || !(wanted.has(s.id) || (roster && o && o.lv >= 80))) return [];
    const list = need(m, s.rarity, o ?? { lv: 1, skillLv: [1, 1, 1] }, target);
    return list.size ? [{ s, list }] : [];
  });
  const total = new Map<number, number>(), have = doc?.items ?? {};
  for (const r of raised) add(total, [...r.list]);
  const lacking = missing(total, have);
  const setHave = (id: number, n: number) => {
    if (!doc) return;
    const next = { ...doc, items: { ...have, [id]: n } };
    setDoc(next);
    void rosters.save(next);
  };
  const rows: Row[] = [
    ...(live?.events ?? []).filter((x) => x.end > now && x.detail).map((x) => ({ id: x.id, name: x.name, when: x.start > now ? e.from(date(t, x.start)) : e.now, mats: x.detail!.mats })),
    ...coming.map((x) => ({ id: x.id, name: x.name, when: `~ ${date(t, Math.max(x.at, now), true)}`, mats: details.get(x.id)?.mats })),
  ];
  const useful = (l: Amount[] | undefined) => (l ?? []).filter(([id]) => lacking.has(id) && mats.items[id]).sort((a, b) => a[0] - b[0]);
  const given = new Map<number, number>();
  for (const r of rows) add(given, r.mats?.fixed ?? []);
  const shown = rows.map((r) => ({ ...r, fixed: useful(r.mats?.fixed), lottery: useful(r.mats?.lottery) })).filter((r) => r.fixed.length || r.lottery.length);
  const loading = coming.some((x) => !details.has(x.id)), failed = coming.filter((x) => details.get(x.id) === null).length;
  const items = (l: Amount[], note: (id: number, n: number) => string) => (
    <ul className="flex flex-wrap gap-2">{l.map(([id, n]) => (
      <li key={id} title={mats.items[id].name} className="flex items-center gap-1.5 rounded-md bg-night-800 pr-2 text-xs text-night-100">
        <FaceIcon face={mats.items[id].icon} name={mats.items[id].name} size={34} />{note(id, n)}
      </li>
    ))}</ul>
  );
  return (
    <div className="mt-3 space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-night-200">
        <label className="flex items-center gap-2">{e.matsTarget}
          <select value={target} onChange={(x) => choices.save({ target: Number(x.target.value) })} className="rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50">
            {[6, 9, 10].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={roster} onChange={(x) => choices.save({ roster: x.target.checked })} className="accent-gold-500" />{e.matsRoster}</label>
      </div>
      {raised.length > 0 && <p className="rounded-lg bg-night-950/60 px-3 py-2 text-night-200">{e.matsLegend(raised.length, target)}</p>}
      {!raised.length ? <p className="text-night-400">{e.matsNobody}</p> : <>
        <details>
          <summary className="cursor-pointer text-night-200">{e.matsFor(raised.length)}</summary>
          <p className="mt-2 text-night-300">{raised.map((r) => r.s.name).join(', ')}</p>
        </details>
        {shown.map((r) => (
          <section key={r.id} className="space-y-2">
            <h3 className="font-semibold text-night-50">{r.name} <span className="font-normal text-gold-300">{r.when}</span></h3>
            {items(r.fixed, (id, n) => `${n} / ${lacking.get(id)}`)}
            {r.lottery.length > 0 && <><p className="text-xs text-night-400">{e.matsLottery}</p>{items(r.lottery, (_, n) => `${n}`)}</>}
          </section>
        ))}
        {loading ? <p role="status" className="text-night-400">{e.loading}</p> : !shown.length && !failed && <p className="text-night-400">{lacking.size ? e.matsNothing : e.matsEnough}</p>}
        {failed > 0 && <p className="text-red-300">{e.matsFailed(failed)}</p>}
        <details>
          <summary className="cursor-pointer text-night-200">{e.matsAll}</summary>
          <p className="mt-2 text-xs text-night-400">{e.matsAllNote}</p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{[...total].filter(([id]) => mats.items[id]).sort((a, b) => a[0] - b[0]).map(([id, n]) => {
            const { name, icon } = mats.items[id], left = lacking.get(id) ?? 0;
            return (
              <li key={id} className="flex items-center gap-2 rounded-md bg-night-800 pr-2">
                <FaceIcon face={icon} name={name} size={40} />
                <div className="min-w-0 flex-1 text-xs text-night-400">
                  <p className="truncate text-sm">{id < 10000 ? <Link to={dropsPath(id)} title={t.where.find(name)} className="text-night-100 underline decoration-night-600 underline-offset-2 hover:text-gold-300">{name}</Link> : name}</p>
                  {e.matsRow(n, given.get(id) ?? 0)} · <span className={left ? 'text-gold-300' : 'text-emerald-400'}>{e.matsMissing(left)}</span>
                </div>
                <NumberInput value={have[id] ?? 0} min={0} max={99999} empty={0} onChange={(v) => setHave(id, v)} label={`${e.matsHave}: ${name}`}
                  className="w-16 shrink-0 rounded border border-night-700 bg-night-950 px-2 py-1 text-right text-base text-night-50" />
              </li>
            );
          })}</ul>
        </details>
      </>}
      <p className="text-xs text-night-400">{e.matsNote}</p>
    </div>
  );
}
