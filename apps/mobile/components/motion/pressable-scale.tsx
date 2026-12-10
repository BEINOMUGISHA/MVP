import * as React from 'react';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * Something that gives a little under the finger.
 *
 * The opacity change on a press tells somebody the control noticed. The
 * spring tells them the screen noticed too, and it is the spring that makes
 * a phone feel alive rather than merely responsive.
 *
 * The animated element is a plain wrapper rather than the styled element
 * itself, because the styling comes from Tailwind classes and the animation
 * comes from the native thread, and the two are kept apart on purpose.
 */
export interface PressableScaleProps extends PressableProps {
  /** How far the control travels when it is pressed. */
  scaleTo?: number;
  children?: React.ReactNode;
}

export function PressableScale({
  scaleTo = 0.94,
  style,
  onPressIn,
  onPressOut,
  children,
  ...props
}: PressableScaleProps) {
  const reduced = usePrefersReducedMotion();
  const [pressed, setPressed] = React.useState(false);
  const scale = useSharedValue(1);

  /*
   * The spring is driven by the pressed state rather than by the press
   * event itself, so the animated value is only ever written from an
   * effect and never during a render.
   */
  React.useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }

    scale.value = withSpring(pressed ? scaleTo : 1, { damping: 18, stiffness: 320 });
  }, [pressed, reduced, scale, scaleTo]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  // The animated style is a native handle rather than a plain view style,
  // so it is combined here rather than being handed to the pressable as-is.
  const resolvedStyle = [style, animatedStyle] as unknown as StyleProp<ViewStyle>;

  return (
    <Animated.View style={[styles.wrapper, animatedStyle]}>
      <Pressable
        {...props}
        onPressIn={(event) => {
          setPressed(true);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          setPressed(false);
          onPressOut?.(event);
        }}
        style={resolvedStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'stretch',
  },
});
