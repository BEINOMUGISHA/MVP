import { Stack } from 'expo-router';

import { colors } from '@/lib/colors';

/**
 * The workspace.
 *
 * The screens here are the agency's own — its listings, its leads, its
 * tenants, its money — so they are kept apart from the public site and from
 * the customer's account.
 */
export default function WorkspaceLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
