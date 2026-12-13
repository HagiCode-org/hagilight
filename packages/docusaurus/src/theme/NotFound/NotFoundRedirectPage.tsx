import Head from '@docusaurus/Head';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useEffect, useState, type ReactElement } from 'react';
import {
  formatNotFoundCountdown,
  getNotFoundCopy,
  type ResolvedNotFoundRedirect,
} from '@hagicode/hagilight-core/not-found';
import { captureNotFoundViewed } from '@hagicode/hagilight-core/not-found-analytics';
// Imported here, not registered as a client module, so only the 404 route loads it.
import '../../../not-found.css';

/**
 * The redirect 404 page. The deadline is a clock time, so a background tab that throttles timers still
 * forwards on time when it wakes. The server render shows the full countdown and the "Go now" link, so the
 * static `404.html` works before JavaScript runs.
 */
export function NotFoundRedirectPage({ redirect }: { redirect: ResolvedNotFoundRedirect }): ReactElement {
  const { i18n } = useDocusaurusContext();
  const homeHref = useBaseUrl('/');
  const text = getNotFoundCopy(i18n.currentLocale);
  const [seconds, setSeconds] = useState(redirect.seconds);
  const [stayed, setStayed] = useState(false);

  useEffect(() => {
    // One event per view; silent without PostHog. The component remounts on each client navigation to the 404 route.
    captureNotFoundViewed();
  }, []);

  useEffect(() => {
    if (stayed) return undefined;
    const deadline = Date.now() + redirect.seconds * 1000;
    setSeconds(redirect.seconds);
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        window.location.replace(redirect.destination);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [stayed, redirect.seconds, redirect.destination]);

  return (
    <>
      <Head>
        <title>{text.title}</title>
        <meta name="robots" content="noindex,follow" />
      </Head>
      <main className="hagilight-not-found" data-hagilight-not-found>
        <p className="hagilight-not-found__code" aria-hidden="true">404</p>
        <h1>{text.heading}</h1>
        <p className="hagilight-not-found__message">{text.message}</p>
        {!stayed && (
          <p className="hagilight-not-found__message" role="status">
            {formatNotFoundCountdown(text.countdown, seconds)}
          </p>
        )}
        <div className="hagilight-not-found__actions">
          {stayed ? (
            <a className="hagilight-not-found__primary" href={homeHref}>{text.home}</a>
          ) : (
            <>
              <a className="hagilight-not-found__primary" href={redirect.destination}>{text.now}</a>
              <button className="hagilight-not-found__secondary" type="button" onClick={() => setStayed(true)}>{text.stay}</button>
            </>
          )}
        </div>
      </main>
    </>
  );
}
