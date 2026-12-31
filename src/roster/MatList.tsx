import { Link } from '../app/Link';
import { dropsPath } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import type { MatsData } from '../events/mats';
import { useT } from '../i18n';

/** Materials with how many are missing; those that nodes drop lead to them. */
export function Mats({ list, mats }: { list: ReadonlyMap<number, number>; mats: MatsData }) {
  const tt = useT();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {[...list].filter(([id]) => mats.items[id]).sort((a, b) => a[0] - b[0]).map(([id, n]) => {
        const { name, icon } = mats.items[id]!, in_ = <><FaceIcon face={icon} name={name} size={32} />{n.toLocaleString(tt.locale)}</>;
        const cls = 'flex min-h-9 items-center gap-1.5 rounded-md bg-night-800 pr-2 text-xs tabular-nums text-night-100';
        return <li key={id} title={name}>{id < 10000 ? <Link to={dropsPath(id)} title={tt.where.find(name)} className={`${cls} hover:text-gold-300`}>{in_}</Link> : <span className={cls}>{in_}</span>}</li>;
      })}
    </ul>
  );
}
