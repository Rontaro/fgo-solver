/**
 * A team (and its node) as a link: everything is in the part after "#", which
 * browsers never send to a server. Readable on purpose:
 *   /app#t=NA.20.93030214-3.r300:34:20_s215:48:100m__s316
 * region . mystic code . quest-phase . slots, joined by "_" (empty = no servant).
 * A slot: r roster, s support, f any of the roster, a any support, l a list
 * (l r300+s215); then "h" / "o" for the high / low starting form, "c" and a number for the art shown, then
 * :CE:level and "m" for MLB, then * and the levels typed by hand (slotStats.ts).
 */
import type { Region } from '../data/types';
import { readStats, statsCode } from '../solverui/slotStats';
import { oneSupport } from '../solverui/picker';
import { emptySlot, type SlotState } from '../solverui/TeamBuilder';

export interface SharedTeam { region: Region; mcId: number | null; quest: { id: number; phase: number } | null; slots: SlotState[] }

const KINDS = { r: 'roster', s: 'support', f: 'free', a: 'supportAuto', l: 'list' } as const;
const letter = (k: SlotState['kind']) => (Object.keys(KINDS) as (keyof typeof KINDS)[]).find((x) => KINDS[x] === k) ?? '';
const FORMS = { h: 'high', o: 'low' } as const;

const slotCode = (s: SlotState): string => {
  if (s.kind === 'empty') return '';
  const who = s.kind === 'list' ? (s.list ?? []).map((x) => `${x.tab === 'roster' ? 'r' : 's'}${x.no}`).join('+') : s.collectionNo ?? '';
  const form = s.form === 'high' ? 'h' : s.form === 'low' ? 'o' : '';
  const look = s.look === undefined ? '' : `c${s.look}`;
  return `${letter(s.kind)}${who}${form}${look}${s.ceNo === null ? '' : `:${s.ceNo}:${s.ceLv}${s.ceMlb ? 'm' : ''}`}${s.stats ? `*${statsCode(s.stats)}` : ''}`;
};

export const teamHash = (t: SharedTeam): string =>
  `#t=${t.region}.${t.mcId ?? ''}.${t.quest ? `${t.quest.id}-${t.quest.phase}` : ''}.${t.slots.map(slotCode).join('_')}`;
export const teamLink = (t: SharedTeam): string => `${window.location.origin}/app${teamHash(t)}`;

function readSlot(code: string): SlotState | null {
  if (!code) return emptySlot();
  const m = /^([rsfal])((?:[rs]\d{1,5}\+?)*|\d{0,5})([ho]?)(?:c(\d{1,8}))?(?::(\d{1,5}):(\d{1,3})(m?))?(?:\*([\d-]+))?$/.exec(code);
  if (!m) return null;
  const stats = m[8] ? readStats(m[8]) : undefined;
  if (stats === null) return null;
  const kind = KINDS[m[1] as keyof typeof KINDS];
  const list = kind === 'list' ? m[2].split('+').filter(Boolean).map((x) => ({ tab: x[0] === 'r' ? 'roster' as const : 'support' as const, no: Number(x.slice(1)) })) : null;
  const one = kind === 'roster' || kind === 'support';
  if (one !== /^\d+$/.test(m[2]) || (list && !list.length)) return null;
  return {
    ...emptySlot(), kind, ...(one && { collectionNo: Number(m[2]) }), ...(list && { list }),
    ...(m[3] && { form: FORMS[m[3] as keyof typeof FORMS] }),
    ...(m[4] && { look: Number(m[4]) }),
    ...(m[5] && { ceNo: Number(m[5]), ceLv: Math.min(100, Math.max(1, Number(m[6]))), ceMlb: m[7] === 'm' }),
    ...(stats && one && { stats }),
  };
}

/** The team of a link's "#t=..." part, or null when there is none or it is damaged. */
export function readTeam(hash: string): SharedTeam | null {
  const m = /^#t=(NA|JP)\.(\d{0,6})\.(?:(\d{1,9})-(\d{1,2}))?\.([^.]*)$/.exec(decodeURIComponent(hash.replace(/%(?![\da-f]{2})/gi, '%25')));
  if (!m) return null;
  const slots = m[5].split('_').map(readSlot);
  if (slots.length !== 6 || slots.some((s) => !s)) return null;
  return { region: m[1] as Region, mcId: m[2] ? Number(m[2]) : null, quest: m[3] ? { id: Number(m[3]), phase: Number(m[4]) } : null, slots: slots as SlotState[] };
}

/**
 * The sender's servants, for someone else: the ones missing from this roster stay in their slot as not owned (support
 * stats). Links made before the one-support rule keep one support.
 */
export const forRoster = (slots: readonly SlotState[], owned: ReadonlySet<number>): SlotState[] => oneSupport(slots, owned);

/** Shares with the phone's own menu, or copies the link; true when it was copied. */
export async function shareTeam(t: SharedTeam, title: string): Promise<boolean> {
  const url = teamLink(t);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url }); return false; } catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  await navigator.clipboard.writeText(url);
  return true;
}
