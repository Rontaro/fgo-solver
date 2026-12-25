/** A quest's recommended level, as the game writes it ("90+", "90++"). */
export function LevelBadge({ lv }: { lv?: string }) {
  if (!lv) return null;
  return <span className="shrink-0 whitespace-nowrap rounded bg-gold-900/60 px-1.5 py-0.5 text-xs font-semibold text-gold-300">Lv {lv}</span>;
}
