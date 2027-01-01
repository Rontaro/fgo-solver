import { Fragment } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import { isJapanese } from '../events/atlas';
import type { TeamMember } from '../engine/state';
import type { HoldView } from './hold';
import type { TurnItem } from './members';
import { lookFor } from '../engine/looks';
import type { CompactMC } from '../data/types';
import { lookName } from './TeamBuilder';
import { useT } from '../i18n';

const NP_TYPE: Record<string, string> = { quick: 'bg-green-700 text-white', arts: 'bg-blue-700 text-white', buster: 'bg-red-700 text-white',
  quickUp: 'bg-green-700 text-white', artsUp: 'bg-blue-700 text-white', busterUp: 'bg-red-700 text-white' };

type Lookup = (key: string | undefined) => TeamMember | undefined;
/** Enemy name in a field slot at the start of turn t's wave, when known. */
type EnemyAt = (turn: number, slot: number) => string | undefined;

const badge = 'absolute -bottom-1 -right-1 rounded bg-night-950/90 px-1 text-[10px] font-bold leading-4 ring-1';

/** pos: where the servant stands, shown when the party has two of the same. */
function Unit({ m, size = 40, label, pos, tone = 'text-gold-300 ring-gold-700' }: { m: TeamMember | undefined; size?: number; label?: string; pos?: string; tone?: string }) {
  const name = m?.svt.name ?? '?';
  return (
    <span className="relative inline-block shrink-0">
      <FaceIcon face={m?.svt.face} name={name} size={size} />
      {label && <span className={`${badge} ${tone}`}>{label}</span>}
      {pos && <span className="absolute -left-1 -top-1 min-w-4 rounded-full bg-gold-300 px-1 text-center text-[11px] font-bold leading-4 text-night-950">{pos}</span>}
    </span>
  );
}

// NP step: a ring and glow in the colour of the NP's command card.
const NP_GLOW: Record<string, string> = {
  arts: 'ring-arts/70 shadow-[0_0_14px_rgba(79,140,255,0.45)]',
  buster: 'ring-buster/70 shadow-[0_0_14px_rgba(255,90,90,0.45)]',
  quick: 'ring-quick/70 shadow-[0_0_14px_rgba(63,209,122,0.45)]',
};

const Arrow = ({ children = '→' }: { children?: string }) => <span aria-hidden className="text-night-500">{children}</span>;

export function Item({ it, unit, enemy }: { it: TurnItem; unit: Lookup; enemy: (slot: number) => string | undefined }) {
  const t = useT().turns;
  const at = (k: string | undefined) => (k ? it.pos?.[k] : undefined);
  const who = (k: string | undefined) => (unit(k)?.svt.name ?? '?') + (at(k) ? ` (${at(k)})` : '');
  if (it.kind === 'target') {
    // The names of a node still to open on NA are in Japanese: the place says it better.
    const found = enemy(it.slot), name = found && !isJapanese(found) ? found : undefined;
    const text = name ? t.targetNamed(it.slot + 1, name) : t.targetPos(it.slot + 1);
    return (
      <span title={t.targetTitle(it.slot + 1)}
        className="inline-block h-6 max-w-48 truncate rounded-full bg-red-950/60 px-2 text-[11px] leading-6 text-red-200 ring-1 ring-red-800">
        {text}
      </span>
    );
  }
  if (it.kind === 'skill') {
    const target = unit(it.target);
    const label = t.skill(who(it.unit), it.num) + (it.opt ? t.starOpt : '') + (it.pick !== undefined ? `, ${t.npType(it.pick)}` : '') + (it.target ? t.on(who(it.target)) : '');
    return (
      <span className="flex items-center gap-1" title={label}>
        <Unit m={unit(it.unit)} pos={at(it.unit)} label={`S${it.num}${it.opt ? t.starOptShort : ''}`} />
        {it.pick !== undefined && <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${NP_TYPE[it.pick] ?? 'bg-night-800 text-night-100'}`}>{t.npType(it.pick)}</span>}
        {it.target && <><Arrow /><Unit m={target} pos={at(it.target)} size={28} /></>}
      </span>
    );
  }
  if (it.kind === 'mc') {
    const target = unit(it.target);
    return (
      <span className="flex items-center gap-1" title={t.mc(it.name ?? 'Mystic Code', it.num) + (it.target ? t.on(who(it.target)) : '')}>
        <span className="inline-flex h-10 items-center rounded-md bg-violet-900/60 px-2 text-xs font-bold text-violet-200 ring-1 ring-violet-700">MC {it.num}</span>
        {it.target && <><Arrow /><Unit m={target} pos={at(it.target)} size={28} /></>}
      </span>
    );
  }
  if (it.kind === 'swap') {
    return (
      <span className="flex items-center gap-1" title={`${t.orderChange}: ${who(it.out)} ⇄ ${who(it.inn)}`}>
        <Unit m={unit(it.out)} pos={at(it.out)} /><Arrow>⇄</Arrow><Unit m={unit(it.inn)} pos={at(it.inn)} />
      </span>
    );
  }
  return (
    <span className={`flex items-center gap-1 rounded-lg p-0.5 ring-1 ${NP_GLOW[unit(it.unit)?.svt.np?.card ?? 'buster']}`} title={`NP ${who(it.unit)}`}>
      <Unit m={unit(it.unit)} pos={at(it.unit)} label="NP" tone="text-gold-200 ring-gold-600" />
    </span>
  );
}

/** Between the two turns of a held wave: who is still standing, and what it means. */
export function Held({ hold }: { hold: HoldView }) {
  const tt = useT(), t = tt.turns, n = (x: number) => x.toLocaleString(tt.locale);
  return (
    <li className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2.5 text-xs text-amber-100">
      <p className="font-semibold">{t.heldTitle(hold.wave + 1)}</p>
      <ul>{hold.foes.map((f, i) => <li key={i}>{t.heldFoe(f.name, n(f.left), Math.max(1, Math.round(f.left / f.max * 100)))}</li>)}</ul>
      <p className="text-amber-200/80">{t.heldNote}{hold.risks.length > 0 && ` ${t.heldRisks(hold.risks.map((r) => t.risk[r]).join(', '))}`}</p>
    </li>
  );
}

/** One row of icon steps per turn. */
/** The servants whose bonuses hang on the art or costume they are shown in (engine/looks.ts). */
export function LookNotes({ team, mc, name }: { team: readonly (TeamMember | undefined)[]; mc: CompactMC | undefined; name: (key: string) => string }) {
  const t = useT().team, all = team.filter((m): m is TeamMember => !!m);
  if (!mc) return null;
  return (<>{all.map((m) => {
    const l = lookFor(m, all, mc);
    return l?.gains && m.svt.looks ? <p key={m.key} className="rounded border border-sky-400/40 bg-sky-950/30 px-2 py-1 text-xs text-sky-200">{t.lookUse(name(m.key), lookName(l.look, m.svt.looks, t))}</p> : null;
  })}</>);
}

export function TurnSteps({ turns, unit, enemyAt, hold }: { turns: TurnItem[][]; unit: Lookup; enemyAt?: EnemyAt; hold?: HoldView }) {
  const text = useT().turns;
  const twins = turns.some((items) => items.some((it) => it.pos));
  return (<>
    {twins && <p className="text-xs text-night-300">{text.pos}</p>}
    <ol className="space-y-2">
      {turns.map((items, t) => (
        <Fragment key={t}>
        {hold && t === hold.wave + 1 && <Held hold={hold} />}
        <li className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-lg border border-gold-500/15 bg-night-900/70 px-3 py-2.5">
          <span className="w-8 font-display text-base font-bold text-gold-300">T{t + 1}</span>
          {items.map((it, j) => (
            <Fragment key={j}>
              {j > 0 && items[j - 1].kind !== 'target' && <span aria-hidden className="text-night-700">·</span>}
              <Item it={it} unit={unit} enemy={(slot) => enemyAt?.(t, slot)} />
            </Fragment>
          ))}
          {hold && t === hold.wave + 1 && (hold.odds < 1 || !items.some((it) => it.kind === 'np')) && (
            <span className="inline-flex min-h-8 items-center rounded-md bg-night-800 px-2 text-xs text-night-100 ring-1 ring-night-600">
              {hold.odds < 1 ? text.cards(Math.floor(hold.odds * 100)) : text.cardsAny}
            </span>
          )}
        </li>
        </Fragment>
      ))}
    </ol>
  </>);
}

/**
 * Per-wave margin (damage dealt / wave HP, min over enemies; 1 = exact kill).
 * The bar fills with the overkill, full at +100%.
 */
export function MarginBars({ margins }: { margins: number[] }) {
  const t = useT().turns;
  return (
    <div className="flex flex-wrap gap-3" aria-label={t.margins}>
      {margins.map((m, i) => {
        const pct = Math.round(m * 100);
        const fill = Math.max(0.04, Math.min(1, m - 1));
        return (
          <span key={i} className="flex items-center gap-1 text-[11px] text-night-400" title={t.marginTitle(i + 1, pct)}>
            W{i + 1}
            <span className="h-1.5 w-14 overflow-hidden rounded-full bg-night-700" role="meter" aria-valuemin={0} aria-valuemax={200}
              aria-valuenow={pct} aria-label={t.marginLabel(i + 1)}>
              <span className="block h-full rounded-full bg-gold-500" style={{ width: `${fill * 100}%` }} />
            </span>
            <span className="tabular-nums">{pct}%</span>
          </span>
        );
      })}
    </div>
  );
}
