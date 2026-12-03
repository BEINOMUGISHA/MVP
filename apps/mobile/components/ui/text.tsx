import { Text as RNText } from 'react-native';
import type { TextProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

/**
 * A `Text` component whose `className` is merged with the NativeWind styles.
 */
export function Text({ className, ...props }: TextProps) {
  return <RNText className={twMerge(className)} {...props} />;
}
