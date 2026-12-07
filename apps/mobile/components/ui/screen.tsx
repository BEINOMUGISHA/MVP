import { View } from 'react-native';
import type { ScrollViewProps, ViewProps } from 'react-native';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { twMerge } from 'tailwind-merge';

export interface ScreenProps extends ViewProps {
  children?: React.ReactNode;
}

/**
 * The frame every screen sits in.
 *
 * The safe area is handled once here, so no screen has to think about the
 * notch, the status bar or the gesture bar.
 */
export function Screen({ children, className, ...props }: ScreenProps) {
  return (
    <SafeAreaView className={twMerge('flex-1 bg-background', className)} edges={['top']} {...props}>
      {children}
    </SafeAreaView>
  );
}

export interface ScrollScreenProps extends ScrollViewProps {
  children?: React.ReactNode;
  /** The space below the content, so a list is not cut off by the tab bar. */
  footerSpace?: number;
}

/**
 * A screen whose content scrolls.
 */
export function ScrollScreen({
  children,
  className,
  contentContainerClassName,
  footerSpace = 32,
  ...props
}: ScrollScreenProps) {
  return (
    <Screen>
      <ScrollView
        className={twMerge('flex-1', className)}
        contentContainerClassName={twMerge('gap-4 p-4', contentContainerClassName)}
        {...props}
      >
        {children}
        <View style={{ height: footerSpace }} />
      </ScrollView>
    </Screen>
  );
}
