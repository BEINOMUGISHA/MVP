'use client';

import { Download, WifiOff } from 'lucide-react';
import { usePathname } from 'next/navigation';
import * as React from 'react';

/**
 * The installable app.
 *
 * App installation and connection status across browsers that provide native
 * install events, plus manual installation steps on browsers that do not.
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

type InstallPlatform = 'ios' | 'safari-desktop' | 'other' | null;

/** Where the dismissal is remembered. */
const DISMISSED_KEY = 'webinfo-install-dismissed';

/** The pages the prompt is offered on. */
const PROMPT_PATHS = ['/', '/listings'];

export function PwaManager() {
  const pathname = usePathname();

  const [installEvent, setInstallEvent] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [installPlatform, setInstallPlatform] = React.useState<InstallPlatform>(null);
  const [showInstallHelp, setShowInstallHelp] = React.useState(false);
  const [installDismissed, setInstallDismissed] = React.useState(false);
  const [isInstalled, setIsInstalled] = React.useState(false);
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
   * The browser fires this only when the site can genuinely be installed. The
   * install card also provides manual steps for browsers without this event.
   */
  React.useEffect(() => {
    const userAgent = navigator.userAgent;
    const isIOS =
      /iPhone|iPad|iPod/i.test(userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSafari =
      /Safari/i.test(userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS/i.test(userAgent);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    setInstallPlatform(isIOS ? 'ios' : isSafari ? 'safari-desktop' : 'other');
    setIsInstalled(standalone);

    try {
      setInstallDismissed(window.localStorage.getItem(DISMISSED_KEY) === 'yes');
    } catch {
      // The install guidance remains available when storage is blocked.
    }

    const onDisplayModeChange = (event: MediaQueryListEvent) => setIsInstalled(event.matches);
    const displayMode = window.matchMedia('(display-mode: standalone)');
    displayMode.addEventListener?.('change', onDisplayModeChange);

    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallEvent(null);
    };
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      displayMode.removeEventListener?.('change', onDisplayModeChange);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  React.useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();

      try {
        if (window.localStorage.getItem(DISMISSED_KEY) === 'yes') return;
      } catch {
        // A browser with local storage blocked gets the prompt every time.
        // That is a small price for the visitor being able to install it.
      }

      setInstallDismissed(false);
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
    if (!installEvent) {
      setShowInstallHelp((visible) => !visible);
      return;
    }

    await installEvent.prompt();
    const choice = await installEvent.userChoice;

    if (choice.outcome === 'accepted') setIsInstalled(true);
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
    setInstallDismissed(true);
    setShowInstallHelp(false);
  }

  const onAPromptPage = PROMPT_PATHS.includes(pathname);
  const showPrompt =
    !isInstalled &&
    !installDismissed &&
    onAPromptPage &&
    (Boolean(installEvent) || installPlatform !== null);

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
        <div className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:bottom-6 sm:pb-0">
          <div className="rounded-2xl border border-ink-200/80 bg-white p-4 shadow-lg">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                <Download className="size-4.5" aria-hidden />
              </span>

              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-bold text-ink-900">
                  {installEvent ? 'Add WEB INFO-NET to your device' : 'Use WEB INFO-NET like an app'}
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-ink-500">
                  Install it for quick access from your home screen or apps menu.
                </p>
              </div>

              <div className="flex shrink-0 flex-col gap-2">
                <button
                  type="button"
                  onClick={install}
                  aria-expanded={!installEvent && showInstallHelp}
                  className="rounded-lg bg-green-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-green-700"
                >
                  {installEvent ? 'Install' : showInstallHelp ? 'Hide steps' : 'Show install steps'}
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

            {showInstallHelp ? (
              <div className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-3 text-[13px] leading-relaxed text-emerald-950">
                {installPlatform === 'ios' ? (
                  <p>
                    In Safari, tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>,
                    then tap <strong>Add</strong>.
                  </p>
                ) : installPlatform === 'safari-desktop' ? (
                  <p>
                    In Safari, open the <strong>File</strong> menu and choose <strong>Add to Dock</strong>{' '}
                    if it is available on your macOS version.
                  </p>
                ) : (
                  <p>
                    Open your browser menu and, if available, choose <strong>Install app</strong> or{' '}
                    <strong>Add to Home Screen</strong>.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
