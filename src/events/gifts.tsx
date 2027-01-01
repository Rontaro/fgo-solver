import { useEffect, useState } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import { useT } from '../i18n';
import { loadDetail, type EventDetail, type Forecast, type Live } from './atlas';
import { date } from './format';
import { add, type Amount, type MatsData } from './mats';

const HORIZON = 180 * 86400;
interface Row { id: number; name: string; when: string; mats?: EventDetail['mats'] }
export interface Gifts { rows: Row[]; /** in full, lotteries left out */ given: Map<number, number>; loading: boolean; failed: number }

/** What the events of NA give in the next six months, as they were on JP. */
export function useGifts(live: Live | null, data: Forecast | null, now: number): Gifts {
  const t = useT(), e = t.events;
  const [details, setDetails] = useState<Map<number, EventDetail | null>>(new Map());
  const coming = (data?.items ?? []).filter((x) => x.kind === 'event' && x.end > now && x.at < now + HORIZON);
  const ids = coming.map((x) => x.id).join();
  useEffect(() => {
    let alive = true;
    for (const id of ids ? ids.split(',').map(Number) : []) {
      loadDetail('JP', id).catch(() => null).then((d) => { if (alive) setDetails((m) => new Map(m).set(id, d)); });
    }
    return () => { alive = false; };
  }, [ids]);
  const rows: Row[] = [
    ...(live?.events ?? []).filter((x) => x.end > now && x.detail).map((x) => ({ id: x.id, name: x.name, when: x.start > now ? e.from(date(t, x.start)) : e.now, mats: x.detail!.mats })),
    ...coming.map((x) => ({ id: x.id, name: x.name, when: `~ ${date(t, Math.max(x.at, now), true)}`, mats: details.get(x.id)?.mats })),
  ];
  const given = new Map<number, number>();
  for (const r of rows) add(given, r.mats?.fixed ?? []);
  return { rows, given, loading: coming.some((x) => !details.has(x.id)), failed: coming.filter((x) => details.get(x.id) === null).length };
}

/** The events that give something of what is lacking. */
export function GiftList({ gifts, lacking, mats }: { gifts: Gifts; lacking: ReadonlyMap<number, number>; mats: MatsData }) {
  const e = useT().events;
  const useful = (l: Amount[] | undefined) => (l ?? []).filter(([id]) => lacking.has(id) && mats.items[id]).sort((a, b) => a[0] - b[0]);
  const shown = gifts.rows.map((r) => ({ ...r, fixed: useful(r.mats?.fixed), lottery: useful(r.mats?.lottery) })).filter((r) => r.fixed.length || r.lottery.length);
  const items = (l: Amount[], note: (id: number, n: number) => string) => (
    <ul className="flex flex-wrap gap-2">{l.map(([id, n]) => (
      <li key={id} title={mats.items[id]!.name} className="flex items-center gap-1.5 rounded-md bg-night-800 pr-2 text-xs text-night-100">
        <FaceIcon face={mats.items[id]!.icon} name={mats.items[id]!.name} size={34} />{note(id, n)}
      </li>
    ))}</ul>
  );
  return <>
    {shown.map((r) => (
      <section key={r.id} className="space-y-2">
        <h3 className="font-semibold text-night-50">{r.name} <span className="font-normal text-gold-300">{r.when}</span></h3>
        {items(r.fixed, (id, n) => `${n} / ${lacking.get(id)}`)}
        {r.lottery.length > 0 && <><p className="text-xs text-night-400">{e.matsLottery}</p>{items(r.lottery, (_, n) => `${n}`)}</>}
      </section>
    ))}
    {gifts.loading ? <p role="status" className="text-night-400">{e.loading}</p> : !shown.length && !gifts.failed && <p className="text-night-400">{lacking.size ? e.matsNothing : e.matsEnough}</p>}
    {gifts.failed > 0 && <p className="text-red-300">{e.matsFailed(gifts.failed)}</p>}
  </>;
}
