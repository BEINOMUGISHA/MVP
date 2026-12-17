import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Link, useRouter } from 'expo-router';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { mobileRouteFor, signIn, verifyPrivilegedMfa } from '@/lib/auth';
import { useSession } from '@/providers/session-provider';
import { useLocale } from '@/providers/locale-provider';
import { APP_LOCALE_REGISTRY } from '@webinfo-net/shared';
import type { AppLocale } from '@webinfo-net/shared';

/**
 * Signing in.
 *
 * The rules are the shared ones — the same schemas the website and the
 * backend use — so a password the website accepts is a password the phone
 * accepts, and the message a person gets is the same message.
 */
export default function SignInScreen() {
  const router = useRouter();
  const { refresh } = useSession();
  const { locale, setLocale, t } = useLocale();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const submit = async () => {
    setBusy(true);
    setError(null);

    const result = mfaChallengeToken
      ? await verifyPrivilegedMfa(mfaChallengeToken, mfaCode)
      : await signIn(identifier, password);

    setBusy(false);

    if (!result.ok) {
      setError(result.error ?? 'Those details were not accepted.');
      return;
    }

    if (result.mfaRequired && result.mfaChallengeToken) {
      setMfaChallengeToken(result.mfaChallengeToken);
      setPassword('');
      return;
    }

    await refresh();
    // The backend says which dashboard this account belongs to. Opening the
    // public tabs instead would put a platform administrator and a buyer on
    // the same screen.
    router.replace(mobileRouteFor(result.dashboard));
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
          <View className="gap-1">
            <SectionTitle>Sign in</SectionTitle>
            <Caption>Use your email address or your phone number.</Caption>
          </View>

          <View className="gap-2">
            <SectionTitle>{t('language')}</SectionTitle>
            <View className="flex-row flex-wrap gap-2">
              {APP_LOCALE_REGISTRY.map((entry) => (
                <Button
                  key={entry.id}
                  variant={locale === entry.id ? 'default' : 'outline'}
                  onPress={() => setLocale(entry.id as AppLocale)}
                >
                  <Text
                    className={locale === entry.id ? 'text-primary-foreground' : 'text-foreground'}
                  >
                    {entry.label}
                    {entry.status === 'fallback-pending' ? ' (EN fallback)' : ''}
                  </Text>
                </Button>
              ))}
            </View>
          </View>

          {mfaChallengeToken ? (
            <>
              <Caption>
                Enter the administrator sign-in code sent to{' '}
                {identifier ? 'your account email' : 'your email'}.
              </Caption>
              <Input
                label="Administrator sign-in code"
                value={mfaCode}
                onChangeText={setMfaCode}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                placeholder="Enter your code"
                error={error ?? undefined}
              />
              <Button
                variant="outline"
                onPress={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                  setError(null);
                }}
              >
                <Text className="font-medium text-foreground">Start sign-in again</Text>
              </Button>
            </>
          ) : (
            <>
              <Input
                label="Email address or phone number"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                placeholder="name@example.com"
              />

              <Input
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                textContentType="password"
                placeholder="Your password"
                error={error ?? undefined}
              />
            </>
          )}

          <FullWidthButton onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy
                ? mfaChallengeToken
                  ? 'Verifying code…'
                  : 'Signing in…'
                : mfaChallengeToken
                  ? 'Verify code'
                  : 'Sign in'}
            </Text>
          </FullWidthButton>

          <Link href="/forgot-password" asChild>
            <Caption className="text-primary">Forgotten your password?</Caption>
          </Link>

          <Card>
            <CardContent className="gap-2">
              <Caption>New to WEB INFO-NET?</Caption>
              <Link href="/sign-up" asChild>
                <Button variant="outline">
                  <Text className="font-medium text-foreground">Create an account</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
