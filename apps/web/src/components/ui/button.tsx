import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Button — the primary interaction surface of the product.
 *
 * Variants map to intent, not colour:
 *   primary  deep emerald — the brand default (sign in, publish, save)
 *   action   action green — conversion moments (get started, book a viewing)
 *   gold     warm gold    — premium tiers and highlights
 *   outline  quiet secondary actions on light surfaces
 *   ghost    tertiary actions inside dense layouts
 *   danger   destructive confirmation
 *
 * `action` and `gold` are reserved. A screen should never show more than one
 * action-green button, otherwise nothing reads as the primary action.
 */
const buttonVariants = cva(
  [
    'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap',
    'font-sans font-semibold tracking-[-0.01em] leading-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-standard',
    'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
    'disabled:pointer-events-none disabled:opacity-55 disabled:shadow-none',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: 'bg-emerald-900 text-white shadow-sm hover:bg-emerald-800 active:bg-emerald-950',
        action: 'bg-green-600 text-white shadow-sm hover:bg-green-700 active:bg-green-800',
        gold: 'bg-gold-500 text-emerald-950 shadow-sm hover:bg-gold-400 active:bg-gold-600',
        outline:
          'border border-ink-200 bg-white text-ink-900 shadow-xs hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900',
        secondary: 'bg-ink-100 text-ink-900 hover:bg-ink-200',
        ghost: 'bg-transparent text-ink-700 hover:bg-ink-100 hover:text-ink-900',
        link: 'bg-transparent text-emerald-700 underline-offset-4 hover:underline hover:text-emerald-900',
        danger: 'bg-danger text-white shadow-sm hover:bg-danger-dark',
      },
      size: {
        xs: 'h-8 gap-1.5 rounded-md px-2.5 text-xs [&_svg]:size-3.5',
        sm: 'h-9 gap-1.5 rounded-md px-3.5 text-[13px] [&_svg]:size-4',
        md: 'h-11 gap-2 rounded-lg px-5 text-sm [&_svg]:size-4',
        lg: 'h-12 gap-2 rounded-lg px-6 text-[15px] [&_svg]:size-[18px]',
        xl: 'h-14 gap-2.5 rounded-xl px-8 text-base [&_svg]:size-5',
        icon: 'size-10 rounded-lg [&_svg]:size-[18px]',
        'icon-sm': 'size-9 rounded-md [&_svg]:size-4',
        'icon-lg': 'size-12 rounded-lg [&_svg]:size-5',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Render the child element instead of a `<button>`. */
  asChild?: boolean;
  /** Shows a spinner, disables the button and keeps the label width stable. */
  loading?: boolean;
  /** Text shown while `loading` is true. Falls back to the children. */
  loadingText?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, loadingText, children, ...props },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';

    if (asChild) {
      // Slot cannot host a spinner, so the loading affordance is dropped.
      return (
        <Comp
          className={cn(buttonVariants({ variant, size }), className)}
          ref={ref}
          aria-busy={loading || undefined}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size }), className)}
        ref={ref}
        disabled={loading || props.disabled}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            {loadingText ?? children}
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
