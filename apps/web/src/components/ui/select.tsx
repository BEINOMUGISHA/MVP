import { ChevronDown } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Select — a native `<select>` styled to match the input family.
 *
 * Native is deliberate: on mobile it opens the OS picker (which is what
 * Ugandan users on Android expect), it is keyboard accessible for free, and
 * it works inside forms without any JavaScript.
 */
export interface SelectProps extends React.ComponentProps<'select'> {
  invalid?: boolean;
  /** Rendered before the control as a static label. */
  label?: string;
  /** Options; `value` is what the form receives. */
  options?: readonly { value: string; label: string; disabled?: boolean }[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, invalid, options, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          'h-11 w-full appearance-none rounded-lg border bg-white px-3.5 pr-10 text-sm text-ink-900',
          'placeholder:text-ink-400',
          'transition-[border-color,box-shadow] duration-150 ease-standard',
          'focus:outline-none focus:ring-[3px] focus:border-emerald-600 focus:ring-emerald-600/25',
          'disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400',
          'aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20',
          !invalid && 'border-ink-200',
          className,
        )}
        {...props}
      >
        {options
          ? options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))
          : children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400"
        aria-hidden
      />
    </div>
  ),
);
Select.displayName = 'Select';
