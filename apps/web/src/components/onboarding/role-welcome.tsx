import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import Link from 'next/link';

import type { UserRole } from '@webinfo-net/shared';
import { ROLE_GUIDANCE } from '@webinfo-net/shared';

/** A calm dashboard landing for accounts that have not built up activity yet. */
export function RoleWelcome({
  role,
  name,
  description,
  action,
}: {
  role: UserRole;
  name?: string;
  description?: string;
  action?: { label: string; href: string };
}) {
  const guidance = ROLE_GUIDANCE[role] ?? ROLE_GUIDANCE.customer;
  const primary = action ?? guidance.firstAction;

  return (
    <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-emerald-800">
            <Compass className="size-4" aria-hidden /> {guidance.title}
          </p>
          <h2 className="mt-2 font-display text-h4 font-bold text-ink-900">
            Welcome{name ? `, ${name.split(' ')[0]}` : ''}.
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-600">
            {description ?? guidance.summary}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <Link
            href={primary.href}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
          >
            {primary.label} <ArrowRight className="ml-2 size-4" aria-hidden />
          </Link>
          <Link
            href="/getting-started"
            className="inline-flex min-h-10 items-center gap-2 px-2 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
          >
            <Sparkles className="size-4" aria-hidden /> Quick guide
          </Link>
        </div>
      </div>
    </section>
  );
}
