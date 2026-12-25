import { Link } from '../app/Link';
import { REPO_URL, REPORT_URL } from '../app/links';
import { PATHS } from '../app/router';
import { useT } from '../i18n';

export function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-gold-500/20 bg-night-950/80">
      <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-xs text-night-400">
        <p>{t.footer.disclaimer}</p>
        <p>{t.footer.credits}</p>
        <p><Link to={PATHS.about} className="text-gold-400 hover:text-gold-200 hover:underline">{t.footer.about}</Link>
          {' · '}<Link to={PATHS.privacy} className="text-gold-400 hover:text-gold-200 hover:underline">{t.footer.privacy}</Link>
          {' · '}<a href={REPORT_URL} target="_blank" rel="noreferrer" className="text-gold-400 hover:text-gold-200 hover:underline">{t.footer.report}</a>
          {' · '}<a href={REPO_URL} target="_blank" rel="noreferrer" className="text-gold-400 hover:text-gold-200 hover:underline">{t.footer.source}</a></p>
      </div>
    </footer>
  );
}
