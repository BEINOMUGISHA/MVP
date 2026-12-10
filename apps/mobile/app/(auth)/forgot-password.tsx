import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { requestPasswordReset } from '@/lib/auth';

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
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    await requestPasswordReset(identifier);
    setBusy(false);
    setSent(true);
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

          {sent ? (
            <View className="gap-3">
              <Text className="text-sm text-foreground">
                If that account exists, a reset code is on its way. Check your messages and then
                sign in with your new password.
              </Text>
              <FullWidthButton onPress={() => router.replace('/sign-in')}>
                <Text className="font-medium text-primary-foreground">Back to sign in</Text>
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

              <FullWidthButton onPress={submit} disabled={busy}>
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
