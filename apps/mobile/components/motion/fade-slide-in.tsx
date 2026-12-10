import type { ViewProps } from 'react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * The entrance animation.
 *
 * Content arrives by fading up a short distance, so a screen reads as
 * settling into place rather than appearing all at once. Lists stagger it,
 * one item after another, which turns a wall of rows into a sequence.
 *
 * The movement is short on purpose. Anything longer reads as decoration and
 * makes the phone feel slow.
 *
 * The animated element is a plain wrapper rather than the styled element
 * itself, because the styling comes from Tailwind classes and the animation
 * comes from the native thread, and the two are kept apart on purpose. Use
 * it in a column: the wrapper sizes itself to what it holds.
 */
export interface FadeSlideInProps extends ViewProps {
  /** Milliseconds to wait before the entrance begins. */
  delay?: number;
  /** How long the entrance takes. */
  duration?: number;
}

export function FadeSlideIn({
  delay = 0,
  duration = 300,
  children,
  style,
  ...props
}: FadeSlideInProps) {
  const reduced = usePrefersReducedMotion();

  if (reduced) {
    return (
      <View {...props} style={style}>
        {children}
      </View>
    );
  }

  return (
    <Animated.View entering={FadeInDown.duration(duration).delay(delay)} style={styles.wrapper}>
      <View {...props} style={style}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'stretch',
  },
});
