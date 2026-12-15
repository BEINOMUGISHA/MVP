import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';

import { FullWidthButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';
import { signUp } from '@/lib/auth';
import { useSession } from '@/providers/session-provider';
import { dashboardDestinationForRole } from '@webinfo-net/shared';

/**
 * Creating an account.
 *
 * The role a person picks is limited to the ones that carry no authority
 * inside an agency — the same rule the backend applies, so the form cannot
 * offer somebody a role they will not be given.
 */
export default function SignUpScreen() {
  const router = useRouter();
  const { refresh } = useSession();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);

    const result = await signUp({ fullName, email, phone, password });

    setBusy(false);

    if (!result.ok) {
      setError(result.error ?? 'Those details were not accepted.');
      return;
    }

    await refresh();
    const destination = dashboardDestinationForRole(result.user?.role);
    router.replace(destination === '/dashboard' ? '/workspace' : '/(tabs)');
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
          <View className="gap-1">
            <SectionTitle>Create an account</SectionTitle>
            <Caption>It takes a minute, and it saves what you are looking at.</Caption>
          </View>

          <Input
            label="Full name"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            textContentType="name"
            placeholder="Grace Nakato"
          />

          <Input
            label="Email address"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="name@example.com"
          />

          <Input
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            placeholder="+256 772 000 010"
          />

          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
            placeholder="At least eight characters"
            error={error ?? undefined}
          />

          <FullWidthButton onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Creating your account…' : 'Create the account'}
            </Text>
          </FullWidthButton>

          <Link href="/sign-in" asChild>
            <Caption className="text-primary">Already have an account? Sign in.</Caption>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
