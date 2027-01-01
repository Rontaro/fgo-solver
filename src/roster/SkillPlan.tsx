import { useMemo, useState } from 'react';
import { Link } from '../app/Link';
import { servantPath } from '../app/router';
import { GoalButton } from '../goals/GoalButton';
import { FaceIcon } from '../app/ServantIcon';
import type { CompactServant } from '../data/types';
import { useT } from '../i18n';
import { rosterPlan, skillOrder, type SkillStep } from './skillPriority';
import type { OwnedServant } from './types';

const SHOWN = 8;

/** Its skills in the order to level them, and what each gives. */
function Steps({ steps }: { steps: readonly SkillStep[] }) {
  const tt = useT(), t = tt.skillPlan, num = (n: number) => n.toLocaleString(tt.locale, { maximumFractionDigits: 1 });
  return (
    <ol className="space-y-1 text-sm">
      {steps.map((s, i) => {
        const why = [...new Set(s.why.map((w) => t[w.gain](num(w.from), num(w.to), w.party)))];
        return (
          <li key={s.num} className={`flex flex-wrap items-baseline gap-x-2 ${why.length ? '' : 'text-night-400'}`}>
            <span className={`font-semibold ${why.length ? 'text-gold-200' : ''}`}>{i + 1}. {t.skill(s.num)}</span>
            {why.length > 0 && <span className="tabular-nums text-night-200">{t.to(s.from, s.to)}</span>}
            <span className="text-xs text-night-300">{why.join(' · ') || t.last}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** One servant, from level 1. */
export function SkillOrder({ svt }: { svt: CompactServant }) {
  const t = useT().skillPlan, steps = useMemo(() => skillOrder(svt), [svt]);
  if (!steps.some((s) => s.why.length)) return null;
  return (
    <div className="space-y-2 rounded-xl border border-gold-500/25 bg-night-900 p-3">
      <h3 className="text-sm font-semibold text-gold-300">{t.order}</h3>
      <Steps steps={steps} />
      <p className="text-xs text-night-400">{t.noteOne}</p>
    </div>
  );
}

/** The whole roster. */
export function SkillPlan({ roster, servants, onGoal, wanted }: {
  roster: readonly OwnedServant[]; servants: ReadonlyMap<number, CompactServant>; onGoal: (no: number, steps: readonly SkillStep[]) => void; /** already among the goals */ wanted: ReadonlySet<number>;
}) {
  const g = useT().goals;
  const t = useT().skillPlan, [shown, setShown] = useState(SHOWN);
  const plan = useMemo(() => rosterPlan(roster, servants), [roster, servants]);
  return (
    <section className="panel space-y-3">
      <h2 className="panel-title">{t.heading}</h2>
      <p className="text-sm text-night-300">{plan.length ? t.about : t.done}</p>
      <ol className="space-y-2">
        {plan.slice(0, shown).map(({ svt, steps }) => (
          <li key={svt.collectionNo} className="flex items-start gap-3 rounded-lg border border-gold-500/25 bg-night-950/60 p-3">
            <FaceIcon face={svt.face} name={svt.name} size={40} />
            <div className="min-w-0 flex-1 space-y-1">
              <Link to={servantPath(svt.collectionNo)} className="block truncate font-medium text-night-50 hover:text-gold-200">{svt.name}</Link>
              <Steps steps={steps} />
              <GoalButton on={wanted.has(svt.collectionNo)} onClick={() => onGoal(svt.collectionNo, steps)} label={g.addNamed(svt.name)} />
            </div>
          </li>
        ))}
      </ol>
      {plan.length > shown && <button type="button" className="btn-ghost" onClick={() => setShown(shown + SHOWN)}>{t.more(Math.min(SHOWN, plan.length - shown))}</button>}
      {plan.length > 0 && <p className="text-xs text-night-400">{t.note}</p>}
    </section>
  );
}
