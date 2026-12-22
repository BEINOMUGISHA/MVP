import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { signUp } from '@/lib/auth';
import { useSession } from '@/providers/session-provider';
import { emailSchema, fullNameSchema, ugandanPhoneSchema } from '@webinfo-net/validation';
import { READY_APP_LOCALES } from '@webinfo-net/shared';
import { useLocale } from '@/providers/locale-provider';
import type { AppLocale } from '@webinfo-net/shared';

const ROLE_OPTIONS = [
  {
    value: 'customer',
    title: 'Find a home',
    detail: 'Browse, save and book viewings.',
    icon: 'search',
  },
  {
    value: 'buyer',
    title: 'Buy a property',
    detail: 'Compare homes and follow a purchase.',
    icon: 'home',
  },
  {
    value: 'property-seeker',
    title: 'Explore properties',
    detail: 'Search rentals or homes for sale.',
    icon: 'map-pin',
  },
  {
    value: 'tenant',
    title: 'Manage my tenancy',
    detail: 'See rent and lease updates.',
    icon: 'key',
  },
  {
    value: 'landlord',
    title: 'Manage my property',
    detail: 'Follow properties linked by your agency.',
    icon: 'briefcase',
  },
  {
    value: 'agent',
    title: 'Work as an agent',
    detail: 'Join your agency to manage listings.',
    icon: 'users',
  },
] as const;

type SelfServiceRole = (typeof ROLE_OPTIONS)[number]['value'];

/** Three touch-friendly steps, validated by the same shared rules as the web and server. */
export default function SignUpScreen() {
  const router = useRouter();
  const { refresh, setAccount } = useSession();
  const { locale, setLocale, t } = useLocale();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<SelfServiceRole>('customer');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nextDetails = () => {
    const checks = [
      fullNameSchema.safeParse(fullName.trim()),
      emailSchema.safeParse(email.trim()),
      ugandanPhoneSchema.safeParse(phone.trim()),
    ];
    const issue = checks.find((result) => !result.success);
    if (issue && !issue.success) {
      setError(issue.error.issues[0]?.message ?? 'Check your details and try again.');
      return;
    }
    setError(null);
    setStep(3);
  };

  const submit = async () => {
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the terms to create your account.');
      return;
    }

    setBusy(true);
    setError(null);
    const result = await signUp({
      fullName,
      email,
      phone,
      password,
      role,
      preferredLanguage: locale,
      acceptedTerms: true,
    });
    setBusy(false);

    if (!result.ok) {
      setError(
        result.error ?? 'We could not create your account. Check your details and try again.',
      );
      return;
    }

    if (result.user) setAccount(result.user, result.dashboard ?? null);
    else await refresh();
    // Show the optional tour first. Its skip and finish actions use the same
    // backend-selected destination that sign-in uses.
    router.replace('/guide');
  };

  const requirements = [
    { label: '8 or more characters', met: password.length >= 8 },
    { label: 'Lowercase letter', met: /[a-z]/.test(password) },
    { label: 'Uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'Number', met: /[0-9]/.test(password) },
  ];

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-5 p-4 pb-10"
        >
          <View className="gap-1">
            <SectionTitle>Create an account</SectionTitle>
            <Caption>
              Step {step} of 3 ·{' '}
              {step === 1
                ? 'Choose what you need'
                : step === 2
                  ? 'Your details'
                  : 'Secure your account'}
            </Caption>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={`Registration progress, step ${step} of 3`}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary"
            >
              <View
                className="h-full rounded-full bg-primary"
                style={{ width: `${(step / 3) * 100}%` }}
              />
            </View>
          </View>

          {step === 1 ? (
            <View className="gap-2">
              {ROLE_OPTIONS.map((option) => {
                const selected = role === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setRole(option.value)}
                    className={`min-h-16 flex-row items-center gap-3 rounded-xl border p-3 ${selected ? 'border-primary bg-accent' : 'border-input bg-card'}`}
                  >
                    <View
                      className={`size-10 items-center justify-center rounded-lg ${selected ? 'bg-primary' : 'bg-secondary'}`}
                    >
                      <Feather
                        name={option.icon}
                        size={18}
                        color={selected ? '#FFFFFF' : '#52615C'}
                      />
                    </View>
                    <View className="flex-1 gap-0.5">
                      <Text className="text-sm font-semibold text-foreground">{option.title}</Text>
                      <Caption>{option.detail}</Caption>
                    </View>
                    {selected ? <Feather name="check-circle" size={19} color="#0F6A4F" /> : null}
                  </Pressable>
                );
              })}
              <SectionTitle>{t('language')}</SectionTitle>
              <View className="flex-row flex-wrap gap-2">
              {READY_APP_LOCALES.map((entry) => (
                  <Button
                    key={entry.id}
                    variant={locale === entry.id ? 'default' : 'outline'}
                    onPress={() => setLocale(entry.id as AppLocale)}
                  >
                    <Text
                      className={
                        locale === entry.id ? 'text-primary-foreground' : 'text-foreground'
                      }
                    >
                      {entry.label}
                    </Text>
                  </Button>
                ))}
              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View className="gap-4">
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
                label="Phone number · Uganda +256"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                placeholder="0772 123 456"
                hint="Use your Ugandan mobile number."
              />
            </View>
          ) : null}

          {step === 3 ? (
            <View className="gap-4">
              <Input
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                textContentType="newPassword"
                placeholder="Create a password"
                hint="Protect your account with a password only you know."
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword((value) => !value)}
                className="self-start px-1 py-1"
              >
                <Text className="text-sm font-semibold text-primary">
                  {showPassword ? 'Hide password' : 'Show password'}
                </Text>
              </Pressable>
              <View className="flex-row flex-wrap gap-x-3 gap-y-1">
                {requirements.map((item) => (
                  <View key={item.label} className="flex-row items-center gap-1">
                    <Feather
                      name={item.met ? 'check-circle' : 'circle'}
                      size={13}
                      color={item.met ? '#16805D' : '#75827D'}
                    />
                    <Caption>{item.label}</Caption>
                  </View>
                ))}
              </View>
              <Input
                label="Confirm password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                textContentType="newPassword"
                placeholder="Type it again"
              />
              <View className="min-h-12 flex-row items-start gap-3 py-2">
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Accept the Terms of Service and Privacy Policy"
                  accessibilityState={{ checked: acceptedTerms }}
                  onPress={() => setAcceptedTerms((value) => !value)}
                  className="h-8 w-8 items-center justify-center"
                >
                  <Feather
                    name={acceptedTerms ? 'check-square' : 'square'}
                    size={20}
                    color={acceptedTerms ? '#0F6A4F' : '#66736E'}
                  />
                </Pressable>
                <Text className="flex-1 text-sm leading-5 text-foreground">
                  I accept the{' '}
                  <Text
                    accessibilityRole="link"
                    onPress={() => router.push('/terms')}
                    className="font-semibold text-primary underline"
                  >
                    Terms of Service
                  </Text>{' '}
                  and{' '}
                  <Text
                    accessibilityRole="link"
                    onPress={() => router.push('/privacy')}
                    className="font-semibold text-primary underline"
                  >
                    Privacy Policy
                  </Text>{' '}
                  and allow updates about my saved listings.
                </Text>
              </View>
            </View>
          ) : null}

          {error ? (
            <Card className="border-destructive/40 bg-destructive/10">
              <CardContent className="flex-row items-start gap-2 py-3">
                <Feather name="alert-circle" size={17} color="#B42318" />
                <Text accessibilityRole="alert" className="flex-1 text-sm text-destructive">
                  {error}
                </Text>
              </CardContent>
            </Card>
          ) : null}

          <View className="flex-row gap-3">
            {step > 1 ? (
              <Button
                variant="outline"
                onPress={() => {
                  setError(null);
                  setStep((value) => value - 1);
                }}
              >
                <Text className="font-semibold text-foreground">Back</Text>
              </Button>
            ) : null}
            {step < 3 ? (
              <FullWidthButton
                className="flex-1"
                onPress={() => {
                  setError(null);
                  if (step === 1) setStep(2);
                  else nextDetails();
                }}
              >
                <Text className="font-semibold text-primary-foreground">Continue</Text>
                <Feather name="arrow-right" size={17} color="#FFFFFF" />
              </FullWidthButton>
            ) : (
              <FullWidthButton className="flex-1" onPress={() => void submit()} disabled={busy}>
                <Text className="font-semibold text-primary-foreground">
                  {busy ? 'Creating account…' : 'Create account'}
                </Text>
              </FullWidthButton>
            )}
          </View>

          <Link href="/sign-in" asChild>
            <Pressable className="min-h-11 items-center justify-center">
              <Text className="text-sm font-semibold text-primary">
                Already have an account? Sign in
              </Text>
            </Pressable>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
