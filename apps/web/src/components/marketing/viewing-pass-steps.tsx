import {
  CalendarCheck,
  KeyRound,
  Search,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { VIEWING_JOURNEY_STEPS, type ViewingJourneyStep } from '@webinfo-net/shared';

import { cn } from '@/lib/utils';

/**
 * One step in the viewing-pass journey.
 */
export type ViewingPassStep = ViewingJourneyStep;

const STEP_ICONS: Record<ViewingJourneyStep['icon'], LucideIcon> = {
  search: Search,
  calendar: CalendarCheck,
  wallet: Wallet,
  key: KeyRound,
};

/** The platform-wide copy is shared with the Expo application. */
export const VIEWING_PASS_STEPS = VIEWING_JOURNEY_STEPS;

/**
 * The viewing-pass explainer band.
 */
export interface ViewingPassStepsProps {
  steps?: readonly ViewingPassStep[];
  className?: string;
}

export function ViewingPassSteps({ steps = VIEWING_PASS_STEPS, className }: ViewingPassStepsProps) {
  return (
    <ol className={cn('grid gap-5 sm:grid-cols-2 lg:grid-cols-4', className)}>
      {steps.map((step, index) => {
        const Icon = STEP_ICONS[step.icon];

        return (
          <li
            key={step.title}
            className="group relative flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white p-6 transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
          >
            <span className="flex items-center justify-between">
              <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="font-display text-h3 font-extrabold tabular-nums text-ink-100">
                {String(index + 1).padStart(2, '0')}
              </span>
            </span>

            <h3 className="font-display text-h5 font-bold text-ink-900">{step.title}</h3>
            <p className="text-[13px] leading-relaxed text-ink-500">{step.description}</p>
          </li>
        );
      })}
    </ol>
  );
}
