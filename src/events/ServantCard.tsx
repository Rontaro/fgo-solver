import { useEffect, useState } from 'react';
import type { Region } from '../data/types';
import { useT } from '../i18n';
import { loadNp, small, type NoblePhantasm, type Servant } from './atlas';
import { ServantStar } from './FollowSection';
import { className } from './format';

export const CARD_BG = { arts: 'bg-blue-700', buster: 'bg-red-700', quick: 'bg-green-700' };

/** An Atlas picture through the resizer, else the original, else nothing (a few event banners do not exist). */
export function Picture({ url, width, className: cls, alt = '', box }: { url: string; width: number; className: string; alt?: string; /** a frame that keeps the place while it loads, where a broken picture is never shown */ box?: string }) {
  const [step, setStep] = useState(0), [there, setThere] = useState(false);
  if (step > 1) return null;
  const img = <img key={step} src={step ? url : small(url, width)} alt={alt} loading="lazy" decoding="async" onLoad={() => setThere(true)} onError={() => setStep(step + 1)} className={box && !there ? `${cls} opacity-0` : cls} />;
  return box ? <div className={box}>{img}</div> : img;
}

export const Stars = ({ n }: { n: number }) => <span className="text-gold-400" aria-label={`${n}★`}>{'★'.repeat(n)}</span>;

/**
 * A servant with its Noble Phantasm, read when the card opens. `npId`: which one (the first when missing); `known`: its
 * card and target when the caller has them, shown until the rest is read or when it cannot be.
 */
export function ServantCard({ servant: s, region, npId = s.id + 1, known }: {
  servant: Omit<Servant, 'collectionNo' | 'face'>; region: Region; npId?: number; known?: Pick<NoblePhantasm, 'card' | 'target'>;
}) {
  const t = useT();
  const [np, setNp] = useState<NoblePhantasm | null>(null);
  useEffect(() => {
    let alive = true;
    // a servant expected from JP can already be on NA, where its text is in English
    const np = region === 'JP' ? loadNp('NA', npId).catch(() => loadNp('JP', npId)) : loadNp(region, npId);
    np.then((x) => { if (alive) setNp(x); }, () => { /* the card stays without it */ });
    return () => { alive = false; };
  }, [region, npId]);
  const kind = np ?? known;
  const attributes: Record<string, string> = t.events.attributes;
  return (
    <div className="flex gap-3 rounded-lg bg-night-800/60 p-2">
      <Picture url={s.art} width={240} className="h-36 w-24 shrink-0 rounded-md bg-night-800 object-cover object-top" />
      <div className="min-w-0 space-y-1 text-sm">
        <p className="flex items-start justify-between gap-2 font-semibold text-night-50">{s.name}{region === 'NA' && <ServantStar servant={s} />}</p>
        <p className="text-xs text-night-400">{className(s.className)} · <Stars n={s.rarity} /></p>
        {kind && (
          <p className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {kind.card && <span className={`rounded px-2 py-0.5 text-white ${CARD_BG[kind.card]}`}>{t.events.cards[kind.card]}</span>}
            <span className="rounded bg-night-700 px-2 py-0.5">{t.events.targets[kind.target]}</span>
          </p>
        )}
        {np && <>
          <p className="text-gold-300">{np.name} {np.rank}</p>
          {np.effect && <p className="text-xs text-night-300">{np.effect}</p>}
        </>}
        <p className="text-xs text-night-400">{attributes[s.attribute] ?? s.attribute} · ATK {s.atk.toLocaleString(t.locale)} · HP {s.hp.toLocaleString(t.locale)}</p>
      </div>
    </div>
  );
}
