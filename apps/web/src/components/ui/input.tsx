import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Text inputs.
 *
 * Every field shares one 44px control height (`md`) so stacked forms line up
 * cleanly. Focus is expressed with an emerald border *and* a soft ring, which
 * keeps the state visible without a hard outline jump.
 *
 * A field with a prefix or suffix is a flex container: the adornment takes
 * the space it needs and the input takes the rest. Positioning the adornment
 * absolutely would overlap the value whenever the adornment is wider than a
 * typical icon — "UGX" and "+256" both are.
 */

const fieldBase = [
  'w-full rounded-lg border bg-white text-sm text-ink-900',
  'placeholder:text-ink-400',
  'transition-[border-color,box-shadow,background-color] duration-150 ease-standard',
  'focus:outline-none focus:ring-[3px]',
  'disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400',
  'aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20',
  'aria-[invalid=true]:focus:ring-danger/25',
].join(' ');

export interface InputProps extends Omit<React.ComponentProps<'input'>, 'prefix'> {
  /** Shows an error message below the field and switches the border to red. */
  invalid?: boolean;
  /** Optional leading adornment — an icon or a short prefix such as "UGX". */
  prefix?: React.ReactNode;
  /** Optional trailing adornment — a suffix or an action button. */
  suffix?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', invalid, prefix, suffix, ...props }, ref) => {
    if (!prefix && !suffix) {
      return (
        <input
          type={type}
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(
            fieldBase,
            'h-11 px-3.5',
            'focus:border-emerald-600 focus:ring-emerald-600/25',
            !invalid && 'border-ink-200',
            className,
          )}
          {...props}
        />
      );
    }

    return (
      <div
        className={cn(
          'flex h-11 items-center rounded-lg border bg-white',
          'transition-[border-color,box-shadow] duration-150 ease-standard',
          'focus-within:ring-[3px]',
          'has-[input:disabled]:cursor-not-allowed has-[input:disabled]:bg-ink-50',
          invalid
            ? 'border-danger focus-within:ring-danger/25'
            : 'border-ink-200 focus-within:border-emerald-600 focus-within:ring-emerald-600/25',
        )}
      >
        {prefix ? (
          <span className="flex shrink-0 items-center pl-3.5 text-ink-400">{prefix}</span>
        ) : null}

        <input
          type={type}
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(
            'h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm text-ink-900',
            'placeholder:text-ink-400',
            'focus:outline-none focus:ring-0',
            'disabled:cursor-not-allowed disabled:text-ink-400',
            !prefix && 'pl-3.5',
          )}
          {...props}
        />

        {suffix ? (
          <span className="flex shrink-0 items-center pr-3.5 text-ink-400">{suffix}</span>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';

export interface TextareaProps extends React.ComponentProps<'textarea'> {
  invalid?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        fieldBase,
        'min-h-28 resize-y px-3.5 py-3 leading-relaxed',
        'focus:border-emerald-600 focus:ring-emerald-600/25',
        !invalid && 'border-ink-200',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
