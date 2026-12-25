import { useEffect, useRef, useState } from 'react';
import { Link } from '../app/Link';
import { PATHS } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { useT } from '../i18n';
import { fetchWatch, getAdminSession, putWatch, SyncAuthError, SYNC_ENABLED, testWatch } from '../sync/api';
import type { Forecast, Live } from './atlas';
import { getFollow, joinServer, refreshPin, setFollow, setTelegram, toggleServant, togglePin, useFollow, watchDoc, type Pin } from './follow';
import { date, itemName, rateUpsOf, type Found, type Sheet } from './format';

/** Follow / unfollow, as a star. */
export function StarButton({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={onToggle}
      className={`shrink-0 rounded-md px-2 py-1 text-xl leading-none ${on ? 'text-gold-400' : 'text-night-400 hover:text-gold-300'}`}>{on ? '★' : '☆'}</button>
  );
}

export function ServantStar({ servant }: { servant: { id: number; name: string } }) {
  const t = useT().events;
  const on = useFollow().servants.some((s) => s.id === servant.id);
  return <StarButton on={on} label={on ? t.unfollow(servant.name) : t.follow(servant.name)} onToggle={() => toggleServant(servant)} />;
}

const LIST = 'flex w-full min-w-0 items-center gap-3 rounded-lg border border-night-700 px-3 py-2 text-left hover:border-gold-400';

/** Keeps the followed list on the server, which sends the Telegram alerts, whenever it or the estimates change. */
function Telegram({ data }: { data: Forecast }) {
  const tt = useT(), t = tt.events;
  const follow = useFollow();
  const [note, setNote] = useState<string | null>(null);
  const [session, setSession] = useState(getAdminSession);
  const [joined, setJoined] = useState(false);
  const sent = useRef('');

  useEffect(() => {
    if (!session) return;
    let alive = true;
    const fail = (e: unknown) => {
      if (!alive) return;
      if (e instanceof SyncAuthError) setSession(null); else setNote(t.telegramError(e instanceof Error ? e.message : String(e)));
    };
    if (!joined) {
      fetchWatch(session).then(({ watch }) => {
        if (!alive) return;
        setFollow(joinServer(getFollow(), watch));
        setJoined(true);
      }, fail);
    } else if (follow.updatedAt) {
      const doc = watchDoc(follow, data, (x) => itemName(tt, x)), body = JSON.stringify(doc);
      if (body !== sent.current) putWatch(session, doc).then(() => { sent.current = body; if (alive) setNote(null); }, fail);
    }
    return () => { alive = false; };
  }, [session, joined, follow, data, tt, t]);

  if (!session) return <p className="text-sm text-night-400">{t.telegramLogin} <Link to={PATHS.app} className="text-gold-300 underline">{tt.app.tabs.settings}</Link></p>;
  const test = () => { setNote(t.telegramSending); testWatch(session).then(() => setNote(t.telegramSent), (e: unknown) => setNote(t.telegramError(e instanceof Error ? e.message : String(e)))); };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <label className="flex items-center gap-2 text-night-200">
        <input type="checkbox" checked={follow.telegram} disabled={!joined} onChange={(e) => setTelegram(e.target.checked)} className="accent-gold-500" />{t.telegram}
      </label>
      {follow.telegram && joined && <button onClick={test} className="text-gold-300 underline">{t.telegramTest}</button>}
      {note && <span role="status" className="text-night-400">{note}</span>}
    </div>
  );
}

/** The followed servants with what comes next, and the followed rate-ups with the date known now. */
export function FollowSection({ live, data, now, onOpen }: { live: Live | null; data: Forecast; now: number; onOpen: (s: Sheet) => void }) {
  const t = useT();
  const follow = useFollow();
  const servants = follow.servants.map((s) => {
    const rows = rateUpsOf(t, s.id, live, data, now);
    // a rate-up of its own first, then the GSSR; a rotation only when there is nothing else
    const main = [rows.find((r) => r.type === 'banner'), rows.find((r) => r.type === 'gssr')].filter((r): r is Found => !!r);
    return { s, face: data.all.find((x) => x.id === s.id)?.face ?? '', next: main.length ? main : rows.slice(0, 1) };
  });
  const sheetOf = (p: Pin): Sheet | null => {
    const banner = live?.banners.find((b) => p.ids.includes(b.id));
    if (banner) return { kind: 'banner', banner };
    const gssr = live?.gssr.find((g) => g.pools.some((x) => p.ids.includes(x.id)));
    if (gssr) return { kind: 'gssr', gssr };
    const item = data.items.find((x) => x.kind !== 'event' && (x.pools ? x.pools.some((q) => p.ids.includes(q.id)) : p.ids.includes(x.id)));
    return item ? { kind: 'expected', item } : null;
  };
  const empty = !follow.servants.length && !follow.pins.length;
  return (
    <section className="space-y-3">
      <h2 className="rule-heading !text-xl">{t.events.followed}</h2>
      {empty && <p className="text-sm text-night-400">{t.events.followHelp}</p>}
      <ul className="space-y-2">
        {servants.map(({ s, face, next }) => (
          <li key={s.id} className="space-y-2 rounded-xl border border-gold-500/25 bg-night-900 p-3">
            <div className="flex items-center gap-2">
              <FaceIcon face={face} name={s.name} size={40} />
              <p className="min-w-0 flex-1 font-semibold text-night-50">{s.name}</p>
              <ServantStar servant={s} />
            </div>
            {!next.length && <p className="text-sm text-night-400">{t.events.notFound}</p>}
            {next.map((r) => (
              <button key={r.key} onClick={() => onOpen(r.sheet)} className={LIST}>
                <span className="w-20 shrink-0 text-sm font-semibold text-gold-300">{r.at}</span>
                <span className="min-w-0"><span className="line-clamp-2 break-words text-sm text-night-100">{r.what}</span><span className="text-xs text-night-400">{r.note}</span></span>
              </button>
            ))}
          </li>
        ))}
        {follow.pins.map((saved) => {
          const p = refreshPin(saved, live, data), sheet = sheetOf(p);
          return (
            <li key={`p${p.ids[0]}`} className="flex items-center gap-2 rounded-xl border border-gold-500/25 bg-night-900 p-3">
              <button disabled={!sheet} onClick={() => sheet && onOpen(sheet)} className={LIST}>
                <span className="w-20 shrink-0 text-sm font-semibold text-gold-300">{p.margin ? '~ ' : ''}{date(t, p.at, true)}</span>
                <span className="min-w-0"><span className="line-clamp-2 break-words text-sm text-night-100">{p.name}</span>
                  <span className="text-xs text-night-400">{p.margin ? t.events.estimated(p.margin) : t.events.confirmed}</span></span>
              </button>
              <StarButton on label={t.events.unfollow(p.name)} onToggle={() => togglePin(saved)} />
            </li>
          );
        })}
      </ul>
      {SYNC_ENABLED && <Telegram data={data} />}
    </section>
  );
}
