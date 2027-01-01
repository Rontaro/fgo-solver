import { classLabel } from '../catalog/catalog';

/** Atlas's number of each class with an icon of its own. */
const ICON: Record<string, number> = {
  saber: 1, archer: 2, lancer: 3, rider: 4, caster: 5, assassin: 6, berserker: 7, shielder: 8, ruler: 9, alterEgo: 10, avenger: 11, moonCancer: 23, foreigner: 25, pretender: 28, beast: 33, unBeastOlgaMarie: 40,
};

/** The game's icon of a class; its name when it has none. */
export function ClassIcon({ name, size = 20 }: { name: string; size?: number }) {
  const no = ICON[name], label = classLabel(name);
  return no === undefined ? <span className="shrink-0 text-xs text-night-400">{label}</span>
    : <img src={`https://static.atlasacademy.io/JP/ClassIcons/class3_${no}.png`} alt={label} title={label} width={size} height={size} loading="lazy" decoding="async" className="shrink-0" style={{ width: size, height: size }} />;
}
