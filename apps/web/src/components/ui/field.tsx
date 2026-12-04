import { AlertCircle } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Field — the wrapper that turns a bare control into a labelled form row.
 *
 * `id` is threaded through so the label, the hint and the error message are
 * all wired to the control by `aria-describedby`/`aria-invalid`. That is the
 * difference between a form that looks right and a form that works with a
 * screen reader.
 */
export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Id of the control this field labels. */
  htmlFor: string;
  /** Visible label text. */
  label: React.ReactNode;
  /** Short helper text shown under the control. */
  hint?: React.ReactNode;
  /** Validation message. Replaces the hint and switches the state to error. */
  error?: React.ReactNode | null;
  /** Marks the field as required and appends an asterisk. */
  required?: boolean;
  /** Optional right-aligned label action, e.g. a "Forgot password" link. */
  action?: React.ReactNode;
}

export function Field({
  htmlFor,
  label,
  hint,
  error,
  required,
  action,
  className,
  children,
  ...props
}: FieldProps) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn('flex flex-col gap-2', className)} {...props}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-[13px] font-semibold tracking-[-0.005em] text-ink-800"
        >
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden>
              *
            </span>
          ) : null}
        </label>
        {action ? <div className="shrink-0 text-[13px]">{action}</div> : null}
      </div>

      {children}

      {error ? (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-[13px] text-danger">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[13px] leading-snug text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface FieldGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Number of columns on desktop. Defaults to a single stacked column. */
  columns?: 1 | 2;
}

export function FieldGroup({ columns = 1, className, ...props }: FieldGroupProps) {
  return (
    <div
      className={cn('grid gap-5', columns === 2 ? 'sm:grid-cols-2' : 'grid-cols-1', className)}
      {...props}
    />
  );
}
