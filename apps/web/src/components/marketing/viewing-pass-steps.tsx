import { CalendarCheck, KeyRound, Search, Wallet, type LucideIcon } from 'lucide-react';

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
 * The four steps of the viewing journey.
 *
 * The point of the journey is that none of these steps requires an account, so
 * the copy says that at every turn. It is also the whole of the customer's
 * time: pick a listing, pick a slot, pay if there is anything to pay, and go.
 */
export const VIEWING_PASS_STEPS: ViewingPassStep[] = [
  {
    icon: Search,
    title: 'Find a property',
    description:
      'Search every listing without an account. Filter by district, area, type and budget, and browse the photographs and videos.',
  },
  {
    icon: CalendarCheck,
    title: 'Choose a slot',
    description:
      'Pick a real time the agent has open. Nothing is lost in a message thread, and no slot that somebody else has taken is ever offered.',
  },
  {
    icon: Wallet,
    title: 'Pay and unlock',
    description:
      'Where the agency charges an arrangement fee, pay it by mobile money — it is shown on the listing before you commit. The address opens the moment it clears.',
  },
  {
    icon: KeyRound,
    title: 'Turn up and look',
    description:
      'You get a reference code and turn-by-turn directions to the door. No registration, no paperwork to sign in advance, no deposit.',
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
