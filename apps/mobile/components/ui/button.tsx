import { Pressable } from 'react-native';
import type { PressableProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

type Variant = 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive';
type Size = 'default' | 'sm' | 'lg';

const base = 'items-center justify-center rounded-md flex-row gap-2 active:opacity-80';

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
