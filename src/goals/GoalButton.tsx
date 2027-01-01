import { Link } from '../app/Link';
import { PATHS } from '../app/router';
import { useT } from '../i18n';

/** Puts a servant among the goals; once it is there, it leads to them. */
export function GoalButton({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  const g = useT().goals, cls = 'btn-ghost shrink-0 px-2.5 py-1.5 text-xs';
  return on ? <Link to={PATHS.goals} className={cls}>{g.inGoals}</Link> : <button type="button" onClick={onClick} aria-label={label} className={cls}>{g.toGoals}</button>;
}
