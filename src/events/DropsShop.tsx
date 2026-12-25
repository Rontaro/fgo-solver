import { useEffect, useState } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import type { Region } from '../data/types';
import { useT } from '../i18n';
import { loadItem } from './atlas';
import { bestNode, iconOf, isOwn, type Drops, type ShopGroup } from './drops';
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
function Icon({ region, svt = false, id, name, size, shop }: { region: Region; svt?: boolean; id: number; name: string; size: number; shop: readonly ShopGroup[] }) {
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
        <Icon region={region} svt={d.svt} id={d.id} name={names[d.id] ?? ''} size={26} shop={shop} />{show(d.num * d.times)}
      </li>
    ))}</ul>
  );
}

/** The shop by currency: how much everything costs and, with the nodes' drops, how many runs that is. */
export function Shop({ shop, region, nodes, nodeName, onOpen }: {
  shop: readonly ShopGroup[]; region: Region; nodes?: ReadonlyMap<number, Drops>; nodeName?: (id: number) => string; onOpen?: () => void;
}) {
  const t = useT(), e = t.events;
  const [bonus, setBonus] = useState('');
  const extra = Math.max(0, Math.min(99, Math.floor(Number(bonus)) || 0));
  if (!shop.length) return null;
  const n = (x: number) => x.toLocaleString(t.locale);
  const farmable = nodes && shop.some((g) => bestNode(g.id, g.total, nodes, 0));
  return (
    <details className="rounded-lg border border-gold-500/40 p-3" onToggle={(x) => { if (x.currentTarget.open) onOpen?.(); }}>
      <summary className="cursor-pointer text-sm font-semibold text-gold-300">{e.shop(shop.reduce((a, g) => a + g.items.length, 0))}</summary>
      <div className="mt-3 space-y-4 text-sm">
        {farmable && (
          <label className="flex flex-wrap items-center gap-2 text-night-200">{e.shopBonus}
            <input type="number" inputMode="numeric" min={0} max={99} value={bonus} placeholder="0" onChange={(x) => setBonus(x.target.value)}
              className="w-16 rounded border border-night-700 bg-night-950 px-2 py-1 text-base text-night-50" />
          </label>
        )}
        {shop.map((g) => {
          const farm = g.total > 0 && nodes ? bestNode(g.id, g.total, nodes, extra) : null;
          return (
            <section key={g.id} className="space-y-2">
              <h3 className="flex items-center gap-2 font-semibold text-night-50">
                <FaceIcon face={g.icon} name={g.name} size={34} />
                <span className="min-w-0">{g.name}
                  {g.total > 0 && <span className="block text-xs font-normal text-night-300">{e.shopAll} <b className="text-gold-300">{n(g.total)}</b></span>}
                  {farm && <span className="block text-xs font-normal text-night-300">{e.shopRuns(n(farm.runs), nodeName?.(farm.node) ?? '', n(farm.ap))}</span>}
                </span>
              </h3>
              <ul className="divide-y divide-night-800 rounded-lg bg-night-950/50 px-2">{g.items.map((i, k) => (
                <li key={k} className="flex items-center gap-2 py-1.5">
                  <Icon region={region} svt={i.svt} id={i.id} name={i.name} size={32} shop={shop} />
                  <span className="min-w-0 flex-1">{i.name}{i.set > 1 && ` ×${n(i.set)}`}
                    <span className="block text-xs text-night-400">{i.limit === 1 ? e.shopOnce(n(i.price)) : i.limit ? e.shopLimit(n(i.limit), n(i.price)) : e.shopNoLimit(n(i.price))}</span></span>
                  {i.limit > 0 && <span className="shrink-0 tabular-nums text-gold-300">{n(i.limit * i.price)}</span>}
                </li>
              ))}</ul>
            </section>
          );
        })}
        <p className="text-xs text-night-400">{farmable ? e.shopNoteRuns : e.shopNote}</p>
      </div>
    </details>
  );
}
