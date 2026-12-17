'use client';

import { ArrowLeft, ArrowRight, Building2, Compass, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import type { RoleGuidance } from '@webinfo-net/shared';
import { Button } from '@/components/ui/button';

/** A short, reusable first-use tour. The same page stays available from the account menu. */
export function RoleGuide({
  guidance,
  dashboardHref,
}: {
  guidance: RoleGuidance;
  dashboardHref: string;
}) {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const steps = [
    {
      title: `Welcome, ${guidance.title.toLowerCase()}`,
      text: guidance.summary,
      icon: Building2,
    },
    {
      title: 'Start with one simple action',
      text: `Your recommended first step is to ${guidance.firstAction.label.toLowerCase()}. You can come back to this guide any time.`,
      icon: Compass,
    },
    {
      title: 'Your shortcuts are close by',
      text: 'Use these links now, or open your account menu to find this guide again.',
      icon: Sparkles,
    },
  ];
  const current = steps[step] ?? steps[0]!;
  const Icon = current.icon;

  function finish() {
    router.replace(dashboardHref);
  }

  return (
    <main className="container-page flex min-h-[65vh] items-center py-10 sm:py-16">
      <section className="mx-auto w-full max-w-2xl rounded-3xl border border-ink-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">
            Your quick start · {step + 1} of {steps.length}
          </p>
          <button
            type="button"
            onClick={finish}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-500 underline-offset-4 hover:text-ink-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            Skip tour
          </button>
        </div>
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-100"
          role="progressbar"
          aria-label="Quick start progress"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
        >
          <div
            className="h-full rounded-full bg-emerald-700 transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div key={step} className="mt-10 motion-safe:animate-[hero-rise_320ms_ease-out_both]">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <Icon className="size-8" aria-hidden />
          </span>
          <h1 className="mt-6 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            {current.title}
          </h1>
          <p className="mt-3 max-w-xl text-body-lg leading-relaxed text-ink-600">{current.text}</p>
        </div>

        {step === 1 ? (
          <Link
            href={guidance.firstAction.href}
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
          >
            {guidance.firstAction.label} <ArrowRight className="ml-2 size-4" aria-hidden />
          </Link>
        ) : null}

        {step === 2 ? (
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {guidance.shortcuts.map((shortcut) => (
              <li key={shortcut.href + shortcut.label}>
                <Link
                  href={shortcut.href}
                  className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-ink-200 px-4 py-3 text-sm font-semibold text-ink-700 transition-colors hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                >
                  {shortcut.label} <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-5">
          <Button
            type="button"
            variant="outline"
            disabled={step === 0}
            onClick={() => setStep((value) => Math.max(0, value - 1))}
          >
            <ArrowLeft aria-hidden /> Back
          </Button>
          {step < steps.length - 1 ? (
            <Button type="button" variant="action" onClick={() => setStep((value) => value + 1)}>
              Next <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button type="button" variant="action" onClick={finish}>
              Go to my dashboard <ArrowRight aria-hidden />
            </Button>
          )}
        </div>
      </section>
    </main>
  );
}
