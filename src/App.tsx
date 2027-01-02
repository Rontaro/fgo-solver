import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link } from './app/Link';
import { RegionDataProvider, useRegionData } from './app/RegionData';
import { ReloadButton } from './app/ReloadButton';
import { dropsItem, navigate, pageFor, PATHS, servantNo, storyWar, usePath, type Page } from './app/router';
import type { Region } from './data/types';
import { CatalogPage } from './catalog/CatalogPage';
import { RosterPage } from './roster/RosterPage';
import { ServantPage } from './servant/ServantPage';
import { SolverPage } from './solverui/SolverPage';
import { StoryPage } from './story/StoryPage';
import { DropsPage } from './events/DropsPage';
import { GoalsPage } from './goals/GoalsPage';
import { EventsPage } from './events/EventsPage';
import { I18nProvider, LANGS, useLang, useT } from './i18n';
import { AboutPage } from './pages/AboutPage';
import { Footer } from './pages/Footer';
import { PrivacyPage } from './pages/PrivacyPage';
import { LandingPage } from './pages/LandingPage';
import { SettingsPage } from './pages/SettingsPage';
import { TeamsPage } from './saved/TeamsPage';
import { ResultsPage } from './saved/ResultsPage';
import { AccountPage } from './sync/AccountPage';
import { useSession } from './sync/api';
import { startAutoSync, syncNow, useSyncStatus } from './sync/auto';
import { SyncNotice } from './sync/SyncNotice';
import { IdbRosterStore } from './roster/store';
import { forRoster, readTeam } from './saved/share';
import { inviteFromUrl } from './sync/invite';
import { InvestPage } from './invest/InvestPage';
import { Modal } from './solverui/Modal';
import type { SolverLoad } from './solverui/SolverPage';

type Tab = 'roster' | 'catalog' | 'solver' | 'invest' | 'teams' | 'results';
const REGIONS: Region[] = ['NA', 'JP'];
const DESKTOP: (Tab | Page)[] = ['solver', 'roster', 'catalog', 'story', 'events', 'drops', 'goals', 'invest', 'teams', 'results'];
/** What the bottom menu shows on phones; the rest is under "More". */
const BAR: (Tab | Page)[] = ['solver', 'roster', 'events', 'drops'];

/** The site's mark (also the favicon's shape). */
function Crest() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <path d="M16 2 L29 9 V23 L16 30 L3 23 V9 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M16 8 L22 16 L16 24 L10 16 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
    </svg>
  );
}

const icon = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const Gear = () => (
  <svg {...icon}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 7.2 19.7l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.2 14H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.3 7.2l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.2V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.8 10H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
);
const Person = () => <svg {...icon}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.9-4 3.9-6 7.5-6s6.6 2 7.5 6" /></svg>;
const ICONS: Partial<Record<Tab | Page | 'more', ReactNode>> = {
  solver: <svg {...icon}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>,
  roster: <svg {...icon}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.800c2 .7 3.200 2.400 3.500 5.200" /></svg>,
  events: <svg {...icon}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 2.500v4M16 2.500v4" /></svg>,
  drops: <svg {...icon}><path d="M12 2.500 20 8v8l-8 5.500L4 16V8Z" /><path d="M4 8l8 5 8-5M12 13v8.500" /></svg>,
  more: <svg {...icon}><path d="M4 7h16M4 12h16M4 17h16" /></svg>,
};

function Shell() {
  const { region, setRegion, data, loading, error } = useRegionData();
  const path = usePath(), page = pageFor(path), no = servantNo(path);
  // Kept here so the tab survives a trip to Home or About.
  const [tab, setTab] = useState<Tab>('solver');
  // A servant's page belongs to the catalog: that is where one goes back to. /servants alone is the catalog.
  useEffect(() => { if (page !== 'servant') return; setTab('catalog'); if (no === null) navigate(PATHS.app); }, [page, no]);
  const session = useSession();
  useEffect(startAutoSync, []);
  // On opening the site, and again after every login: what waited for it goes up then.
  useEffect(() => { void syncNow(true); }, [session?.token]);
  /** Pages keep what they read: when the sync replaces it they start again. */
  const { pulls } = useSyncStatus();
  // Invite links used to open the app: they go on to the page that takes them.
  useEffect(() => { if (inviteFromUrl() && page !== 'login') navigate(PATHS.login + window.location.search); }, [page]);
  // A team / node to load into the solver (Teams and Results tabs).
  const [load, setLoad] = useState<SolverLoad | null>(null);
  const openInSolver = (l: Omit<SolverLoad, 'n'>) => { setLoad({ ...l, n: Date.now() }); setTab('solver'); };
  // A shared team (#t=...): load it, then clean the address so a reload does not bring it back.
  useEffect(() => {
    const read = () => {
      const shared = readTeam(window.location.hash);
      if (!shared) return;
      window.history.replaceState(null, '', PATHS.app);
      setRegion(shared.region);
      void new IdbRosterStore().load(shared.region).then((d) => {
        openInSolver({ slots: forRoster(shared.slots, new Set(d.servants.map((s) => s.collectionNo))), mcId: shared.mcId, quest: shared.quest ?? undefined, shared: true });
      });
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onSolver = page === 'app' && tab === 'solver', [solverSeen, setSolverSeen] = useState(onSolver);
  if (onSolver && !solverSeen) setSolverSeen(true);
  const [more, setMore] = useState(false);
  /** The roster opens on the CEs: the guide sends there. */
  const [ces, setCes] = useState(false);
  const t = useT();
  useEffect(() => { if (page !== 'servant') document.title = page === 'about' ? t.titles.about : page === 'privacy' ? t.titles.privacy : page === 'events' ? t.titles.events : page === 'drops' ? t.titles.drops : page === 'story' ? t.titles.story : page === 'goals' ? t.titles.goals : page === 'settings' || page === 'login' ? `${page === 'login' ? t.nav.account : t.nav.settings} · FGO 3T Solver` : t.titles.default; }, [page, t]);
  const [lang, setLang] = useLang();
  const go = (to: Tab | Page) => { if (to in PATHS) navigate(PATHS[to as Page]); else { setTab(to as Tab); setCes(false); navigate(PATHS.app); window.scrollTo(0, 0); } setMore(false); };
  const at: Tab | Page = page === 'app' ? tab : page === 'servant' ? 'catalog' : page;
  const names: Partial<Record<Tab | Page, string>> = { ...t.app.tabs, events: t.nav.events, drops: t.nav.drops, story: t.nav.story, goals: t.nav.goals, landing: t.nav.home, about: t.nav.about, settings: t.nav.settings, login: session ? session.username : t.sync.login };
  const segCls = (on: boolean) => `min-h-9 px-2.5 text-sm ${on ? 'bg-gold-500 font-semibold text-night-950' : 'text-night-300 hover:text-gold-200'}`;
  const iconCls = (p: Page) =>
    `flex min-h-9 items-center gap-1.5 rounded-md border px-2 text-sm ${page === p ? 'border-gold-500 text-gold-200' : 'border-gold-500/35 text-night-300 hover:text-gold-200'}`;
  const langs = (
    <div className="flex overflow-hidden rounded-md border border-gold-500/35" role="group" aria-label={t.app.language}>
      {LANGS.map((l) => <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} lang={l} className={segCls(lang === l)}>{l.toUpperCase()}</button>)}
    </div>
  );
  const others: (Tab | Page)[] = ['story', 'goals', 'catalog', 'invest', 'teams', 'results', 'settings', 'login', 'landing', 'about'];

  return (
    <div className="flex min-h-dvh flex-col pb-[var(--nav-h)]">
      <header className="border-b border-gold-500/20 bg-night-950/70 lg:backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 lg:gap-4">
          <Link to={PATHS.landing} className="flex min-w-0 items-center gap-2.5 py-1 text-gold-400 hover:text-gold-200">
            <Crest />
            <span className="truncate font-display text-base font-bold tracking-wider sm:text-lg lg:hidden xl:inline">FGO 3T Solver</span>
          </Link>
          <nav aria-label={t.nav.label} className="hidden flex-1 lg:flex">
            {DESKTOP.map((k) => (
              <button key={k} type="button" onClick={() => go(k)} aria-current={at === k ? 'page' : undefined}
                className={`-mb-2 whitespace-nowrap border-b-2 px-2.5 pb-3 pt-2 text-sm xl:px-3.5 ${at === k ? 'border-gold-500 font-semibold text-gold-200' : 'border-transparent text-night-300 hover:text-gold-200'}`}>{names[k]}</button>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 gap-2">
            {page !== 'landing' && page !== 'about' && page !== 'privacy' && <div className="flex overflow-hidden rounded-md border border-gold-500/35" role="group" aria-label={t.app.region}>
              {REGIONS.map((r) => (
                <button key={r} type="button" onClick={() => setRegion(r)} aria-pressed={region === r} className={segCls(region === r)}>
                  {r}
                </button>
              ))}
            </div>}
            {/* On phones the language is under "More". */}
            <div className={page === 'landing' ? '' : 'hidden lg:block'}>{langs}</div>
            <Link to={PATHS.settings} className={`${iconCls('settings')} !hidden lg:!flex`} aria-current={page === 'settings' ? 'page' : undefined} aria-label={t.nav.settings} title={t.nav.settings}><Gear /></Link>
            <Link to={PATHS.login} className={iconCls('login')} aria-current={page === 'login' ? 'page' : undefined} aria-label={session ? `${t.nav.account}: ${session.username}` : t.sync.login} title={session ? session.username : t.sync.login}>
              <Person /><span className="hidden max-w-24 truncate xl:inline">{session ? session.username : t.sync.login}</span>
            </Link>
            <ReloadButton />
          </div>
        </div>
      </header>
      {/* The menu of phones and tablets, under the thumb. */}
      <nav aria-label={t.nav.label} className="fixed inset-x-0 bottom-0 z-30 flex h-[var(--nav-h)] border-t border-gold-500/25 bg-night-950 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {BAR.map((k) => (
          <button key={k} type="button" onClick={() => go(k)} aria-current={at === k ? 'page' : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${at === k ? 'font-semibold text-gold-300' : 'text-night-300'}`}>{ICONS[k]}{names[k]}</button>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog"
          className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${BAR.includes(at) ? 'text-night-300' : 'font-semibold text-gold-300'}`}>{ICONS.more}{t.nav.more}</button>
      </nav>
      {more && (
        <Modal title={t.nav.more} onClose={() => setMore(false)} small>
          <div className="grid grid-cols-2 gap-2">
            {others.map((k) => (
              <button key={k} type="button" onClick={() => go(k)} aria-current={at === k ? 'page' : undefined}
                className={`min-h-12 truncate rounded-lg border px-3 text-left text-sm ${at === k ? 'border-gold-500 text-gold-200' : 'border-night-700 bg-night-800/60 text-night-100'}`}>{names[k]}</button>
            ))}
          </div>
          <div className="flex items-center justify-between text-sm text-night-300">{t.app.language}{langs}</div>
        </Modal>
      )}

      <SyncNotice />
      {page === 'login' && <main className="flex-1"><AccountPage /></main>}
      <Fragment key={pulls}>
      {page === 'landing' && <main className="flex-1"><LandingPage /></main>}
      {page === 'servant' && no !== null && <main className="flex-1"><ServantPage key={no} no={no} /></main>}
      {page === 'events' && <main className="flex-1"><EventsPage key={region} region={region} onSolver={openInSolver} /></main>}
      {page === 'drops' && <main className="flex-1"><DropsPage key={region} region={region} item={dropsItem(path)} onSolver={openInSolver} /></main>}
      {page === 'story' && <main className="flex-1"><StoryPage key={region} region={region} war={storyWar(path)} onSolver={openInSolver} /></main>}
      {page === 'goals' && <main className="flex-1"><GoalsPage key={region} region={region} onAdvice={() => go('invest')} onSolver={openInSolver} /></main>}
      {page === 'settings' && <main className="flex-1"><SettingsPage /></main>}
      {page === 'about' && <main className="flex-1"><AboutPage /></main>}
      {page === 'privacy' && <main className="flex-1"><PrivacyPage /></main>}
      {page === 'app' && <main className={`mx-auto w-full space-y-4 px-4 ${onSolver ? 'max-w-7xl pt-6' : 'max-w-6xl flex-1 py-6'}`}>
        {data?.stale && (
          <div className="rounded border border-amber-900 bg-amber-950/50 px-3 py-2 text-sm text-amber-300">
            {t.app.stale(data.version.hash, new Date(data.version.timestamp * 1000).toLocaleDateString(t.locale))}
          </div>
        )}
        {error && (
          <div className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
            {t.app.loadError(region, error)}
          </div>
        )}
        {loading && <p className="text-night-400">{t.app.loading(region)}</p>}
        {data && tab !== 'solver' && (tab === 'roster' ? <RosterPage key={String(ces)} start={ces ? 'ces' : 'servants'} /> : tab === 'catalog' ? <CatalogPage />
          : tab === 'invest' ? <InvestPage key={region} onLoad={openInSolver} />
          : tab === 'teams' ? <TeamsPage onLoad={openInSolver} /> : <ResultsPage onLoad={openInSolver} />)}
        {/* Once opened it stays alive behind the other pages: the team and a search under way are still there on coming back. */}
      </main>}
      {data && solverSeen && <div hidden={!onSolver} className={onSolver ? 'mx-auto w-full max-w-6xl flex-1 px-4 pb-6 xl:max-w-7xl' : undefined}><SolverPage load={load} active={onSolver} onRoster={(c) => { go('roster'); setCes(c); }} /></div>}
      </Fragment>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <RegionDataProvider>
        <Shell />
      </RegionDataProvider>
    </I18nProvider>
  );
}
