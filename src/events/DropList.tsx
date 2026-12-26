import { useEffect, useState } from 'react';
import { Link } from '../app/Link';
import { dropsPath } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import type { Region } from '../data/types';
import { useT } from '../i18n';
import { loadItem } from './atlas';
import { iconOf, isOwn, type Drops, type ShopGroup } from './drops';
import { loadMats } from './mats';

type Names = Record<string, string>;
/** The materials' names; the page works without them. */
function useNames(): Names {
  const [names, setNames] = useState<Names>({});
  useEffect(() => {
    let alive = true;
    loadMats().then((m) => { if (alive) setNames(Object.fromEntries(Object.entries(m.items).map(([id, x]) => [id, x.name]))); }, () => { /* icons only */ });
    return () => { alive = false; };
  }, []);
  return names;
}

/** An event's own item gets its picture from the shop's currencies, or from Atlas when it is not one of them. */
export function Icon({ region, svt = false, id, name, size, shop }: { region: Region; svt?: boolean; id: number; name: string; size: number; shop: readonly ShopGroup[] }) {
  const known = isOwn(svt, id) ? shop.find((g) => g.id === id)?.icon : iconOf(region, svt, id);
  const [got, setGot] = useState<{ name: string; icon: string } | null>(null);
  useEffect(() => {
    if (known) return;
    let alive = true;
    loadItem(region, id).catch(() => ({ name: '', icon: iconOf(region, false, id) })).then((x) => { if (alive) setGot(x); });
    return () => { alive = false; };
  }, [known, region, id]);
  return <FaceIcon face={known ?? got?.icon} name={name || got?.name || ''} size={size} />;
}

/** What one run gives on average: "×28" of an item, or the chance when it is less than one. */
export function DropList({ drops, region, shop = [] }: { drops: Drops; region: Region; shop?: readonly ShopGroup[] }) {
  const t = useT(), known = useNames();
  if (!drops.list.length) return <p className="text-xs text-night-400">{t.events.noDrops}</p>;
  const names: Names = { ...known };
  for (const g of shop) { names[g.id] = g.name; for (const i of g.items) names[i.id] = i.name; }
  const show = (n: number) => (n >= 1 ? `×${n.toLocaleString(t.locale, { maximumFractionDigits: n < 10 ? 1 : 0 })}` : `${(n * 100).toLocaleString(t.locale, { maximumFractionDigits: n < 0.1 ? 1 : 0 })}%`);
  return (
    <ul className="flex flex-wrap gap-1.5" title={t.events.dropRuns(drops.runs)}>{drops.list.map((d) => (
      <li key={`${d.svt}${d.id}-${d.num}`} className="flex items-center gap-1 rounded-md bg-night-800 pr-1.5 text-xs tabular-nums text-night-100">
        {!d.svt && known[d.id] ? <Link to={dropsPath(d.id)} title={t.where.find(known[d.id])} aria-label={t.where.find(known[d.id])}><FaceIcon face={iconOf(region, false, d.id)} name={known[d.id]} size={26} /></Link>
          : <Icon region={region} svt={d.svt} id={d.id} name={names[d.id] ?? ''} size={26} shop={shop} />}{show(d.num * d.times)}
      </li>
    ))}</ul>
  );
}
