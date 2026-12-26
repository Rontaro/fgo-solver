import { useEffect, useState } from 'react';
import { Link } from './app/Link';
import { RegionDataProvider, useRegionData } from './app/RegionData';
import { ReloadButton } from './app/ReloadButton';
import { dropsItem, navigate, pageFor, PATHS, servantNo, usePath, type Page } from './app/router';
import type { Region } from './data/types';
import { CatalogPage } from './catalog/CatalogPage';
import { RosterPage } from './roster/RosterPage';
import { ServantPage } from './servant/ServantPage';
import { SolverPage } from './solverui/SolverPage';
import { DropsPage } from './events/DropsPage';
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
import { IdbRosterStore } from './roster/store';
import { forRoster, readTeam } from './saved/share';
import { inviteFromUrl } from './sync/invite';
import { InvestPage } from './invest/InvestPage';
import type { SolverLoad } from './solverui/SolverPage';

type Tab = 'roster' | 'catalog' | 'solver' | 'invest' | 'teams' | 'results';
const REGIONS: Region[] = ['NA', 'JP'];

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

function Shell() {
  const { region, setRegion, data, loading, error } = useRegionData();
  const path = usePath(), page = pageFor(path), no = servantNo(path);
  // Kept here so the tab survives a trip to Home or About.
  const [tab, setTab] = useState<Tab>('solver');
  // A servant's page belongs to the catalog: that is where one goes back to. /servants alone is the catalog.
  useEffect(() => { if (page !== 'servant') return; setTab('catalog'); if (no === null) navigate(PATHS.app); }, [page, no]);
  const session = useSession();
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
  const t = useT();
  useEffect(() => { if (page !== 'servant') document.title = page === 'about' ? t.titles.about : page === 'privacy' ? t.titles.privacy : page === 'events' ? t.titles.events : page === 'drops' ? t.titles.drops : page === 'settings' || page === 'login' ? `${page === 'login' ? t.nav.account : t.nav.settings} · FGO 3T Solver` : t.titles.default; }, [page, t]);
  const [lang, setLang] = useLang();
  const segCls = (on: boolean) => `px-3 py-1 text-sm ${on ? 'bg-gold-500 font-semibold text-night-950' : 'text-night-300 hover:text-gold-200'}`;
  const tabCls = (t: Tab) =>
    `flex-auto border-b-2 px-0.5 py-2.5 text-xs sm:flex-none sm:px-4 sm:text-sm ${tab === t ? 'border-gold-500 font-semibold text-gold-200' : 'border-transparent text-night-300 hover:text-gold-200'}`;
  const navCls = (p: Page) =>
    `border-b pb-0.5 text-sm tracking-wide ${page === p ? 'border-gold-500 text-gold-200' : 'border-transparent text-night-300 hover:text-gold-200'}`;
  const iconCls = (p: Page) =>
    `flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm ${page === p ? 'border-gold-500 text-gold-200' : 'border-gold-500/35 text-night-300 hover:text-gold-200'}`;
  const navItems: [Page, string][] = [['landing', t.nav.home], ['app', t.nav.app], ['events', t.nav.events], ['drops', t.nav.drops], ['about', t.nav.about]];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gold-500/20 bg-night-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
            <Link to={PATHS.landing} className="flex items-center gap-2.5 text-gold-400 hover:text-gold-200">
              <Crest />
              <span className="font-display text-lg font-bold tracking-wider">FGO 3T Solver</span>
            </Link>
            <nav aria-label={t.nav.label} className="flex gap-4 sm:gap-6">
              {navItems.map(([p, label]) => (
                <Link key={p} to={PATHS[p]} className={navCls(p === 'app' && page === 'servant' ? page : p)} aria-current={page === p ? 'page' : undefined}>{label}</Link>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap gap-2">
            {(page === 'app' || page === 'servant' || page === 'events' || page === 'drops' || page === 'settings' || page === 'login') && <div className="flex overflow-hidden rounded-md border border-gold-500/35" role="group" aria-label={t.app.region}>
              {REGIONS.map((r) => (
                <button key={r} onClick={() => setRegion(r)} aria-pressed={region === r} className={segCls(region === r)}>
                  {r}
                </button>
              ))}
            </div>}
            <div className="flex overflow-hidden rounded-md border border-gold-500/35" role="group" aria-label={t.app.language}>
              {LANGS.map((l) => (
                <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} lang={l} className={segCls(lang === l)}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <Link to={PATHS.settings} className={iconCls('settings')} aria-current={page === 'settings' ? 'page' : undefined} aria-label={t.nav.settings} title={t.nav.settings}><Gear /></Link>
            <Link to={PATHS.login} className={iconCls('login')} aria-current={page === 'login' ? 'page' : undefined} aria-label={session ? `${t.nav.account}: ${session.username}` : t.sync.login} title={session ? session.username : t.sync.login}>
              <Person /><span className="hidden max-w-32 truncate sm:inline">{session ? session.username : t.sync.login}</span>
            </Link>
            <ReloadButton />
          </div>
        </div>
        {page === 'app' && <nav className="mx-auto flex max-w-6xl px-2 sm:px-4">
          <button className={tabCls('roster')} onClick={() => setTab('roster')}>{t.app.tabs.roster}</button>
          <button className={tabCls('catalog')} onClick={() => setTab('catalog')}>{t.app.tabs.catalog}</button>
          <button className={tabCls('solver')} onClick={() => setTab('solver')}>{t.app.tabs.solver}</button>
          <button className={tabCls('invest')} onClick={() => setTab('invest')}>{t.app.tabs.invest}</button>
          <button className={tabCls('teams')} onClick={() => setTab('teams')}>{t.app.tabs.teams}</button>
          <button className={tabCls('results')} onClick={() => setTab('results')}>{t.app.tabs.results}</button>
        </nav>}
      </header>

      {page === 'landing' && <main className="flex-1"><LandingPage /></main>}
      {page === 'servant' && no !== null && <main className="flex-1"><ServantPage key={no} no={no} /></main>}
      {page === 'events' && <main className="flex-1"><EventsPage key={region} region={region} onSolver={openInSolver} /></main>}
      {page === 'drops' && <main className="flex-1"><DropsPage key={region} region={region} item={dropsItem(path)} onSolver={openInSolver} /></main>}
      {page === 'settings' && <main className="flex-1"><SettingsPage /></main>}
      {page === 'login' && <main className="flex-1"><AccountPage /></main>}
      {page === 'about' && <main className="flex-1"><AboutPage /></main>}
      {page === 'privacy' && <main className="flex-1"><PrivacyPage /></main>}
      {page === 'app' && <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-6">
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
        {data && (tab === 'roster' ? <RosterPage /> : tab === 'catalog' ? <CatalogPage /> : tab === 'solver' ? <SolverPage load={load} />
          : tab === 'invest' ? <InvestPage key={region} onLoad={openInSolver} />
          : tab === 'teams' ? <TeamsPage onLoad={openInSolver} /> : <ResultsPage onLoad={openInSolver} />)}
      </main>}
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
