import { AlertOctagon, type LucideIcon } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Empty state — "there is nothing here yet".
 *
 * An empty state is a *design* opportunity, not an apology. It says what
 * belongs here, why it is missing, and gives one obvious next step.
 */
export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  /** Primary next step. */
  action?: { label: string; onClick?: () => void; href?: string };
  /** Secondary, lower-emphasis step. */
  secondaryAction?: { label: string; onClick?: () => void; href?: string };
  className?: string;
  /** `inline` sits inside a card; `page` fills a whole section. */
  layout?: 'inline' | 'page';
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  layout = 'inline',
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center',
        layout === 'page' ? 'justify-center gap-5 px-6 py-16' : 'gap-3 px-6 py-10',
        className,
      )}
    >
      <span
        className={cn(
          'flex items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700',
          layout === 'page' ? 'size-14' : 'size-11',
        )}
      >
        <Icon className={layout === 'page' ? 'size-6' : 'size-5'} aria-hidden />
      </span>

      <div className="flex flex-col gap-1.5">
        <h3
          className={cn(
            'font-display font-bold tracking-[-0.014em] text-ink-900',
            layout === 'page' ? 'text-h3' : 'text-h5',
          )}
        >
          {title}
        </h3>
        {description ? <p className="max-w-md text-body-sm text-ink-500">{description}</p> : null}
      </div>

      {action || secondaryAction ? (
        <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-3">
          {action ? (
            <Button size="sm" onClick={action.onClick} asChild={Boolean(action.href)}>
              {action.href ? <a href={action.href}>{action.label}</a> : action.label}
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={secondaryAction.onClick}
              asChild={Boolean(secondaryAction.href)}
            >
              {secondaryAction.href ? (
                <a href={secondaryAction.href}>{secondaryAction.label}</a>
              ) : (
                secondaryAction.label
              )}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Error state — something failed.
 *
 * Distinct from the empty state on purpose: an error is tinted with the
 * danger colour, states plainly that the request did not succeed, and always
 * offers a way to retry.
 */
export interface ErrorStateProps {
  title?: string;
  description?: React.ReactNode;
  /** Retry handler. Omit to hide the retry button. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Secondary escape hatch, e.g. "Contact support". */
  supportAction?: { label: string; href?: string; onClick?: () => void };
  className?: string;
  layout?: 'inline' | 'page';
  /** Technical detail, collapsed behind a disclosure. */
  detail?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this content. Check your connection and try again.',
  onRetry,
  retryLabel = 'Try again',
  supportAction,
  className,
  layout = 'inline',
  detail,
}: ErrorStateProps) {
  const Icon = AlertOctagon;

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center text-center',
        layout === 'page' ? 'justify-center gap-5 px-6 py-16' : 'gap-3 px-6 py-10',
        className,
      )}
    >
      <span
        className={cn(
          'flex items-center justify-center rounded-2xl bg-danger/10 text-danger',
          layout === 'page' ? 'size-14' : 'size-11',
        )}
      >
        <Icon className={layout === 'page' ? 'size-6' : 'size-5'} aria-hidden />
      </span>

      <div className="flex flex-col gap-1.5">
        <h3
          className={cn(
            'font-display font-bold tracking-[-0.014em] text-ink-900',
            layout === 'page' ? 'text-h3' : 'text-h5',
          )}
        >
          {title}
        </h3>
        {description ? <p className="max-w-md text-body-sm text-ink-500">{description}</p> : null}
      </div>

      {onRetry || supportAction ? (
        <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-3">
          {onRetry ? (
            <Button size="sm" variant="outline" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
          {supportAction ? (
            <Button size="sm" variant="ghost" asChild={Boolean(supportAction.href)}>
              {supportAction.href ? (
                <a href={supportAction.href}>{supportAction.label}</a>
              ) : (
                supportAction.label
              )}
            </Button>
          ) : null}
        </div>
      ) : null}

      {detail ? (
        <details className="mt-1 w-full max-w-md text-left">
          <summary className="cursor-pointer text-[13px] font-medium text-ink-500 hover:text-ink-700">
            Technical details
          </summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-50 p-3 text-[12px] leading-relaxed text-ink-600">
            {detail}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
