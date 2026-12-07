import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * The heading of a section of a page.
 *
 * One component serves two scales, because both are the same idea and were
 * written twice:
 *
 *  - `section` is a band on a public page — an eyebrow, a large headline and
 *    a sentence of supporting copy. Every band on the homepage follows the
 *    same three-part rhythm, and keeping that rhythm identical across the
 *    page is what makes a long page feel calm.
 *  - `panel` is a heading inside a screen — smaller and tighter, for the
 *    administrator's screens, where the heading sits above a table rather
 *    than above a page of copy.
 *
 * The two used to be separate components with separate prop names, which meant
 * a change to the spacing had to be made twice and was usually made once.
 */
export interface SectionHeadingProps {
  /** Small label above the title, e.g. "Fresh this week". */
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Right-hand slot, usually a link to a full listing page. */
  action?: React.ReactNode;
  /** Centres the heading and the copy. */
  align?: 'left' | 'center';
  /** The heading sits on a dark surface. */
  tone?: 'default' | 'inverse';
  /** Which scale the heading is drawn at. */
  size?: 'section' | 'panel';
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = 'left',
  tone = 'default',
  size = 'section',
  className,
}: SectionHeadingProps) {
  const inverse = tone === 'inverse';

  if (size === 'panel') {
    return (
      <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
        <div>
          <h2 className="font-display text-h4 font-bold text-ink-900">{title}</h2>
          {description ? <p className="mt-1 text-body-sm text-ink-500">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'mb-8 flex flex-col gap-3 sm:mb-10',
        align === 'center' ? 'items-center text-center' : 'items-start',
        action && 'sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div
        className={cn(
          'flex flex-col gap-2',
          align === 'center' ? 'items-center' : 'items-start',
          action && 'sm:max-w-2xl',
        )}
      >
        {eyebrow ? (
          <p
            className={cn(
              'text-[11px] font-bold uppercase tracking-[0.12em]',
              inverse ? 'text-emerald-300/80' : 'text-ink-400',
            )}
          >
            {eyebrow}
          </p>
        ) : null}

        <h2
          className={cn(
            'font-display text-h2 font-extrabold tracking-[-0.02em]',
            inverse ? 'text-white' : 'text-ink-900',
          )}
        >
          {title}
        </h2>

        {description ? (
          <p
            className={cn(
              'max-w-xl text-body',
              inverse ? 'text-emerald-100/80' : 'text-ink-500',
              align === 'center' && 'mx-auto',
            )}
          >
            {description}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
