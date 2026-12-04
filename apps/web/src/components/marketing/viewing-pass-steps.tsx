import { CalendarCheck, FileCheck2, KeyRound, TicketCheck, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * One step in the viewing-pass journey.
 */
export interface ViewingPassStep {
  icon: LucideIcon;
  title: string;
  description: string;
}

/**
 * The four steps of a viewing pass.
 *
 * The point of the pass is that none of these steps requires an account, so
 * the copy says that at every turn.
 */
export const VIEWING_PASS_STEPS: ViewingPassStep[] = [
  {
    icon: TicketCheck,
    title: 'Pick a property',
    description:
      'Find a listing you like and request a viewing pass. You do not need an account, and browsing is always free.',
  },
  {
    icon: CalendarCheck,
    title: 'Choose a slot',
    description:
      'Tell the agency the date and time that suits you. Every pass request carries a preferred date, so nothing is lost in a message thread.',
  },
  {
    icon: FileCheck2,
    title: 'Get your code',
    description:
      'The agency confirms and issues a reference such as VP-7K2M-9QX4. No registration, no deposit, no paperwork to sign in advance.',
  },
  {
    icon: KeyRound,
    title: 'Turn up and look',
    description:
      'Show the code on arrival and view the property. The pass stays valid for seven days, so you can arrange a second visit if you need one.',
  },
];

/**
 * The viewing-pass explainer band.
 */
export interface ViewingPassStepsProps {
  steps?: ViewingPassStep[];
  className?: string;
}

export function ViewingPassSteps({ steps = VIEWING_PASS_STEPS, className }: ViewingPassStepsProps) {
  return (
    <ol className={cn('grid gap-5 sm:grid-cols-2 lg:grid-cols-4', className)}>
      {steps.map((step, index) => (
        <li
          key={step.title}
          className="group relative flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white p-6 transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
        >
          <span className="flex items-center justify-between">
            <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
              <step.icon className="size-5" aria-hidden />
            </span>
            <span className="font-display text-h3 font-extrabold tabular-nums text-ink-100">
              {String(index + 1).padStart(2, '0')}
            </span>
          </span>

          <h3 className="font-display text-h5 font-bold text-ink-900">{step.title}</h3>
          <p className="text-[13px] leading-relaxed text-ink-500">{step.description}</p>
        </li>
      ))}
    </ol>
  );
}
