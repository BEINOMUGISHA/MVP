import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { requestPasswordReset, resetPassword } from '@/lib/auth';

/**
 * Asking for a password reset.
 *
 * The answer never says whether the account exists — telling a stranger that
 * an address is registered is a way of enumerating the platform's users — so
 * the screen says the same thing either way.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [sent, setSent] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await requestPasswordReset(identifier);
      if (result.ok) setSent(true);
      else setError(result.error ?? 'Unable to send a reset code right now.');
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await resetPassword(identifier, code, newPassword);
      if (result.ok) setCompleted(true);
      else setError(result.error ?? 'Unable to reset your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
          <View className="gap-1">
            <SectionTitle>Reset your password</SectionTitle>
            <Caption>
              Tell us the email address or phone number on the account and we will send you a code.
            </Caption>
          </View>

          {error ? <Text className="text-sm text-destructive">{error}</Text> : null}

          {completed ? (
            <View className="gap-3">
              <Text className="text-sm text-foreground">
                Your password has been changed. Sign in with your new password.
              </Text>
              <FullWidthButton onPress={() => router.replace('/sign-in')}>
                <Text className="font-medium text-primary-foreground">Back to sign in</Text>
              </FullWidthButton>
            </View>
          ) : sent ? (
            <View className="gap-3">
              <Text className="text-sm text-foreground">
                If that account exists, a reset code is on its way to its email address.
              </Text>

              <Input
                label="Reset code"
                value={code}
                onChangeText={setCode}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="number-pad"
                placeholder="Enter the code from your email"
              />
              <Input
                label="New password"
                value={newPassword}
                onChangeText={setNewPassword}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="Enter a new password"
              />
              <FullWidthButton onPress={submitReset} disabled={busy}>
                <Text className="font-medium text-primary-foreground">
                  {busy ? 'Changing password…' : 'Set new password'}
                </Text>
              </FullWidthButton>
            </View>
          ) : (
            <>
              <Input
                label="Email address or phone number"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="name@example.com"
              />

              <FullWidthButton onPress={requestCode} disabled={busy}>
                <Text className="font-medium text-primary-foreground">
                  {busy ? 'Sending…' : 'Send the reset code'}
                </Text>
              </FullWidthButton>

              <Button variant="ghost" onPress={() => router.back()}>
                <Caption className="font-medium text-foreground">Cancel</Caption>
              </Button>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
