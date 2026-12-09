'use client';

import { Download, WifiOff } from 'lucide-react';
import { usePathname } from 'next/navigation';
import * as React from 'react';

/**
 * The installable app.
 *
 * Two things a browser only offers to a native application: putting it on the
 * home screen, and telling the visitor when the connection has gone.
 *
 * ## Why the prompt is not on every page
 *
 * A banner that follows a customer around is a banner they dismiss without
 * reading. It appears on the two pages where somebody has just found
 * something they want — the home page and the listings — and nowhere else.
 *
 * ## Why the worker is registered in production only
 *
 * A service worker caches what it has seen, and a development build is
 * constantly changing. Serving a stale build to a developer is worse than not
 * having a worker at all, so it is left off outside production.
 */

/** The event the browser fires when the site can be installed. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Where the dismissal is remembered. */
const DISMISSED_KEY = 'webinfo-install-dismissed';

/** The pages the prompt is offered on. */
const PROMPT_PATHS = ['/', '/listings'];

export function PwaManager() {
  const pathname = usePathname();

  const [installEvent, setInstallEvent] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [online, setOnline] = React.useState(true);

  // The worker. Registered after the page has settled, so it never competes
  // with the first paint for the connection.
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // A browser that refuses the worker is a browser that does not support
        // it. The site works perfectly well without it.
      });
    };

    if (document.readyState === 'complete') {
      register();
      return;
    }

    window.addEventListener('load', register);
    return () => window.removeEventListener('load', register);
  }, []);

  /**
   * The install prompt.
   *
   * The browser fires this only when the site can genuinely be installed, and
   * only in the browser — so it is also the moment to ask whether the customer
   * has already said no. Reading the dismissal here rather than on mount keeps
   * the server's render and the browser's first render identical.
   */
  React.useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();

      try {
        if (window.localStorage.getItem(DISMISSED_KEY) === 'yes') return;
      } catch {
        // A browser with local storage blocked gets the prompt every time.
        // That is a small price for the visitor being able to install it.
      }

      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Whether the connection is there.
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);

    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  /** Install the app on the home screen. */
  async function install() {
    if (!installEvent) return;

    await installEvent.prompt();
    await installEvent.userChoice;

    setInstallEvent(null);
  }

  /** Do not ask again. */
  function dismiss() {
    setInstallEvent(null);

    try {
      window.localStorage.setItem(DISMISSED_KEY, 'yes');
    } catch {
      // Nothing to do: the prompt simply comes back.
    }
  }

  const onAPromptPage = PROMPT_PATHS.includes(pathname);
  const showPrompt = Boolean(installEvent) && onAPromptPage;

  return (
    <>
      {!online ? (
        <div
          role="status"
          className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-ink-900 px-4 py-2 text-[13px] font-medium text-white"
        >
          <WifiOff className="size-4" aria-hidden />
          You are offline. The listings and the map need a connection.
        </div>
      ) : null}

      {showPrompt ? (
        <div className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg px-4 pb-4 sm:bottom-6">
          <div className="flex items-start gap-3 rounded-2xl border border-ink-200/80 bg-white p-4 shadow-lg">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
              <Download className="size-4.5" aria-hidden />
            </span>

            <div className="min-w-0 flex-1">
              <p className="font-display text-[15px] font-bold text-ink-900">
                Add WEB INFO-NET to your home screen
              </p>
              <p className="mt-0.5 text-[12px] leading-snug text-ink-500">
                It opens like an app, full screen, and opens faster on a weak connection.
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2">
              <button
                type="button"
                onClick={install}
                className="rounded-lg bg-green-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-green-700"
              >
                Install
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-ink-500 hover:text-ink-900"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
