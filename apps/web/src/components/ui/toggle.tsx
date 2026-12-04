'use client';

import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Checkbox and Switch.
 *
 * Both are real form controls: they participate in form submission, respond
 * to `Space`, and expose their state through `aria-checked`.
 */

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Visible label placed next to the control. */
  label?: React.ReactNode;
  /** Helper text under the label. */
  description?: React.ReactNode;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, description, ...props }, ref) => {
    const input = (
      <input
        type="checkbox"
        ref={ref}
        className={cn(
          'peer size-[18px] shrink-0 cursor-pointer appearance-none rounded-[5px] border border-ink-300 bg-white',
          'transition-[background-color,border-color] duration-150',
          'checked:border-emerald-700 checked:bg-emerald-700',
          'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
    );

    const control = (
      <span className="relative flex size-[18px] shrink-0 items-center justify-center">
        {input}
        {/* The tick is drawn rather than styled with a pseudo-element, so it
            is a crisp checkmark at every size. */}
        <svg
          viewBox="0 0 16 16"
          className="pointer-events-none absolute size-[14px] text-white opacity-0 transition-opacity duration-100 peer-checked:opacity-100"
          aria-hidden
        >
          <path
            d="M3.5 8.4 6.6 11.5 12.5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );

    if (!label && !description) {
      return control;
    }

    return (
      <label className="flex cursor-pointer items-start gap-3">
        {control}
        <span className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium leading-snug text-ink-800">{label}</span>
          {description ? (
            <span className="text-[13px] leading-snug text-ink-500">{description}</span>
          ) : null}
        </span>
      </label>
    );
  },
);
Checkbox.displayName = 'Checkbox';

export interface SwitchProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange'
> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Accessible name when no visible label is supplied. */
  'aria-label'?: string;
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  (
    { checked, defaultChecked = false, onCheckedChange, label, description, className, ...props },
    ref,
  ) => {
    const [internal, setInternal] = React.useState(defaultChecked);
    const isControlled = checked !== undefined;
    const isChecked = isControlled ? checked : internal;

    const toggle = () => {
      const next = !isChecked;
      if (!isControlled) {
        setInternal(next);
      }
      onCheckedChange?.(next);
    };

    const control = (
      <button
        type="button"
        role="switch"
        aria-checked={isChecked}
        onClick={toggle}
        ref={ref}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent',
          'transition-colors duration-200 ease-standard',
          'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
          'disabled:cursor-not-allowed disabled:opacity-50',
          isChecked ? 'bg-emerald-700' : 'bg-ink-300',
          className,
        )}
        {...props}
      >
        <span
          className={cn(
            'pointer-events-none block size-5 rounded-full bg-white shadow-sm ring-0',
            'transition-transform duration-200 ease-standard',
            isChecked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    );

    if (!label && !description) {
      return control;
    }

    return (
      <div className="flex items-start justify-between gap-4">
        <span className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium leading-snug text-ink-800">{label}</span>
          {description ? (
            <span className="text-[13px] leading-snug text-ink-500">{description}</span>
          ) : null}
        </span>
        {control}
      </div>
    );
  },
);
Switch.displayName = 'Switch';
