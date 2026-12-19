import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

/** State and visible feedback for one workspace mutation. */
export function useWorkspaceAction() {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const run = useCallback(
    async (
      key: string,
      action: () => Promise<unknown>,
      successMessage: string,
      errorMessage: string,
    ): Promise<boolean> => {
      setPendingKey(key);
      setError(null);
      setSuccess(null);

      try {
        await action();
        setSuccess(successMessage);
        return true;
      } catch (cause) {
        setError(cause instanceof Error && cause.message ? cause.message : errorMessage);
        return false;
      } finally {
        setPendingKey(null);
      }
    },
    [],
  );

  return { pendingKey, error, success, run };
}

/** A live, accessible notice shown after a workspace action. */
export function WorkspaceActionNotice({
  error,
  success,
}: {
  error: string | null;
  success: string | null;
}) {
  if (!error && !success) return null;

  return (
    <View className="gap-1 rounded-xl border border-border bg-card px-3 py-2.5">
      {error ? (
        <Text accessibilityRole="alert" className="text-sm font-medium text-destructive">
          {error}
        </Text>
      ) : null}
      {success ? (
        <Text accessibilityLiveRegion="polite" className="text-sm font-medium text-primary">
          {success}
        </Text>
      ) : null}
    </View>
  );
}
