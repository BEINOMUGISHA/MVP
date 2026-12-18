import { Pressable } from 'react-native';
import type { PressableProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

type Variant = 'default' | 'action' | 'gold' | 'outline' | 'secondary' | 'ghost' | 'destructive';
type Size = 'default' | 'sm' | 'lg';

/**
 * The base of every button.
 *
 * The height is never below 44 points, because that is the smallest target a
 * thumb can hit reliably; `sm` is a smaller button, not a smaller target.
 */
const base =
  'min-h-11 items-center justify-center rounded-lg flex-row gap-2 transition duration-150 active:opacity-80 active:scale-[0.97] disabled:opacity-50';

const variants: Record<Variant, string> = {
  default: 'bg-primary active:bg-emerald-800',
  action: 'bg-green-600 active:bg-green-700',
  gold: 'bg-gold-500 active:bg-gold-400',
  outline: 'border border-input bg-card active:bg-secondary',
  secondary: 'bg-secondary active:bg-ink-200',
  ghost: 'bg-transparent active:bg-secondary',
  destructive: 'bg-destructive active:bg-red-700',
};

const sizes: Record<Size, string> = {
  default: 'px-4 py-2',
  sm: 'px-3 py-1.5',
  lg: 'min-h-12 px-6',
};

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  variant?: Variant;
  size?: Size;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A pressable button styled with NativeWind.
 *
 * The accessible label comes from the child `<Text>`, so always render one.
 */
export function Button({
  variant = 'default',
  size = 'default',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      className={twMerge(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {children}
    </Pressable>
  );
}

/**
 * A button that fills the width of its row.
 *
 * The sign-in and sign-up forms both need one, and the full width is what
 * makes them feel like a form rather than a list of controls.
 */
export function FullWidthButton({
  variant = 'default',
  size = 'lg',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <Button variant={variant} size={size} className={twMerge('w-full', className)} {...props}>
      {children}
    </Button>
  );
}
