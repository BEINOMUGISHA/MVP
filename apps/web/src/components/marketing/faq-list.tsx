'use client';

import { ChevronDown } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * A single question and answer.
 */
export interface FaqItem {
  question: string;
  answer: string;
}

/**
 * The FAQ list.
 *
 * Rendered as a native disclosure pattern: each answer is a `<button>` with
 * `aria-expanded` controlling the panel, so it works with a keyboard and is
 * announced correctly by a screen reader. Only one answer is open at a time,
 * which keeps the section from turning into a wall of text.
 */
export interface FaqListProps {
  items: FaqItem[];
  className?: string;
  /** The question shown open when the page loads. */
  defaultOpen?: number;
}

export function FaqList({ items, className, defaultOpen = 0 }: FaqListProps) {
  const [openIndex, setOpenIndex] = React.useState<number | null>(defaultOpen);

  return (
    <div
      className={cn(
        'divide-y divide-ink-200 overflow-hidden rounded-2xl border border-ink-200/80 bg-white',
        className,
      )}
    >
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const panelId = `faq-panel-${index}`;
        const buttonId = `faq-button-${index}`;

        return (
          <div key={item.question}>
            <h3>
              <button
                type="button"
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
                className={cn(
                  'flex w-full items-center justify-between gap-4 px-5 py-4 text-left',
                  'transition-colors hover:bg-emerald-50/60 focus-visible:outline-none',
                  'focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-green-600/30',
                )}
              >
                <span
                  className={cn(
                    'font-display text-[15px] font-bold leading-snug',
                    isOpen ? 'text-emerald-900' : 'text-ink-900',
                  )}
                >
                  {item.question}
                </span>
                <ChevronDown
                  className={cn(
                    'size-5 shrink-0 text-ink-400 transition-transform duration-200 ease-standard',
                    isOpen && 'rotate-180 text-emerald-700',
                  )}
                  aria-hidden
                />
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="px-5 pb-5 pr-12"
            >
              <p className="text-body-sm leading-relaxed text-ink-600">{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
