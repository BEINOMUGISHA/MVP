import { RefreshControl } from 'react-native';
import type { RefreshControlProps } from 'react-native';

import { colors } from '@/lib/colors';

/**
 * The pull-to-refresh control.
 *
 * A property market changes while it is being looked at, so pulling down to
 * ask again is the gesture people expect. The control is tinted with the
 * brand colour, so it belongs to the product rather than to the platform.
 */
export function PullToRefresh({
  refreshing,
  onRefresh,
  tintColor = colors.brand,
  ...props
}: RefreshControlProps) {
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={tintColor}
      colors={[tintColor]}
      progressBackgroundColor={colors.card}
      {...props}
    />
  );
}
