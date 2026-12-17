'use client';

export function SkipLink() {
  return (
    <a
      href="#main-content"
      onClick={(event) => {
        event.preventDefault();
        window.history.replaceState(null, '', '#main-content');
        document.getElementById('main-content')?.focus();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-emerald-950 focus:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/40"
    >
      Skip to main content
    </a>
  );
}
