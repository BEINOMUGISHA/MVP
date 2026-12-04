import * as React from 'react';

import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * Form fields.
 *
 * Every field on the public site is built from these three, so the label
 * sits above the control, the error sits below it, and the error is tied to
 * the control for a screen reader. Nothing here holds state — the parent
 * form owns the values.
 */
export interface FieldProps {
  id: string;
  label: string;
  /** Shown under the label, in a quieter tone. */
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
}

export function FieldShell({
  id,
  label,
  hint,
  error,
  required,
  className,
  children,
}: FieldProps & { children: React.ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-ink-800">
        {label}
        {required ? (
          <span className="ml-1 text-danger" aria-hidden>
            *
          </span>
        ) : null}
      </label>

      {hint ? <p className="text-[12px] leading-snug text-ink-500">{hint}</p> : null}

      {children}

      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[12px] font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A text input with a label and an error message. */
export function TextField({
  id,
  label,
  hint,
  error,
  required,
  className,
  invalid,
  ...props
}: FieldProps & React.ComponentProps<'input'> & { invalid?: boolean }) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <Input
        id={id}
        invalid={invalid ?? Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
    </FieldShell>
  );
}

/** A multi-line text input with a label and an error message. */
export function TextAreaField({
  id,
  label,
  hint,
  error,
  required,
  className,
  ...props
}: FieldProps & React.ComponentProps<'textarea'>) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <Textarea
        id={id}
        invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
    </FieldShell>
  );
}

/** A select with a label and an error message. */
export function SelectField({
  id,
  label,
  hint,
  error,
  required,
  className,
  options,
  ...props
}: FieldProps &
  React.ComponentProps<'select'> & {
    options: readonly { value: string; label: string; disabled?: boolean }[];
  }) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <Select
        id={id}
        invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        options={options}
        {...props}
      />
    </FieldShell>
  );
}
