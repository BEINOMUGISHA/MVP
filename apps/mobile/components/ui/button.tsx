import { Pressable } from 'react-native';
import type { PressableProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

type Variant = 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive';
type Size = 'default' | 'sm' | 'lg';

/*
 * The press feedback.
 *
 * The button dims and gives a little under the finger, and the transition
 * is what turns that into a movement rather than a jump.
 */
const base =
  'items-center justify-center rounded-md flex-row gap-2 transition duration-150 active:opacity-80 active:scale-[0.97] disabled:opacity-50';

const variants: Record<Variant, string> = {
  default: 'bg-primary',
  outline: 'border border-input bg-background',
  secondary: 'bg-secondary',
  ghost: 'bg-transparent',
  destructive: 'bg-destructive',
};

const sizes: Record<Size, string> = {
  default: 'h-10 px-4 py-2',
  sm: 'h-9 px-3',
  lg: 'h-12 px-6',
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
