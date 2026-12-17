'use client';

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Search,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  APP_LOCALE_REGISTRY,
  ROLE_GUIDANCE,
  dashboardDestinationForRole,
} from '@webinfo-net/shared';
import { useLocale } from '@/providers/locale-provider';
import {
  emailSchema,
  fullNameSchema,
  registerSchema,
  ugandanPhoneSchema,
} from '@webinfo-net/validation';
import { cn } from '@/lib/utils';
import type { DashboardDestination } from '@webinfo-net/shared';

/**
 * The registration form.
 *
 * Self-service account types are offered for the people who use the platform:
 * customers and property seekers, tenants, landlords and agency staff. The
 * form says plainly that browsing does not require an account.
 */
export function RegisterForm({
  defaultRole = 'customer',
}: {
  defaultRole?: 'customer' | 'buyer' | 'property-seeker' | 'tenant' | 'landlord' | 'agent';
}) {
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [role, setRole] = React.useState<
    'customer' | 'buyer' | 'property-seeker' | 'tenant' | 'landlord' | 'agent'
  >(defaultRole as 'customer' | 'buyer' | 'property-seeker' | 'tenant' | 'landlord' | 'agent');
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);

  const [status, setStatus] = React.useState<'idle' | 'sending' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);
  const [step, setStep] = React.useState(1);
  const [created, setCreated] = React.useState(false);
  const [nextPath, setNextPath] = React.useState<string | null>(null);

  const passwordsMatch = confirmPassword.length === 0 || confirmPassword === password;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setStatus('error');
      setError('The two passwords do not match.');
      return;
    }

    if (!acceptedTerms) {
      setStatus('error');
      setError('You must accept the terms to continue.');
      return;
    }

    const parsed = registerSchema.safeParse({
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password,
      role,
      preferredLanguage: locale,
      acceptedTerms,
    });
    if (!parsed.success) {
      setStatus('error');
      setError(parsed.error.issues[0]?.message ?? 'Check your details and try again.');
      return;
    }

    setStatus('sending');

    try {
      const response = await fetch('/api/auth/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: parsed.data,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        dashboard?: DashboardDestination | null;
        user?: { role?: string };
      } | null;

      if (!response.ok) {
        throw new Error(
          payload?.error ?? 'We could not create your account. Check your details and try again.',
        );
      }

      // A new account opens on the dashboard that belongs to the role it was
      // created with, not on the public search page.
      setNextPath(payload?.dashboard?.web ?? dashboardDestinationForRole(payload?.user?.role));
      setCreated(true);
      setStatus('idle');
      return;
    } catch (caught) {
      setStatus('error');
      const message = caught instanceof Error ? caught.message : '';
      setError(
        /network|fetch|timed? ?out/i.test(message)
          ? 'We could not reach WEB INFO-NET. Check your connection and try again.'
          : message || 'We could not create your account. Try again in a moment.',
      );
    }
  }

  const requirements = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
  ];

  function continueFromDetails() {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const checks = [
      fullNameSchema.safeParse(cleanName),
      emailSchema.safeParse(cleanEmail),
      ugandanPhoneSchema.safeParse(cleanPhone),
    ];
    const issue = checks.find((result) => !result.success);
    if (issue && !issue.success) {
      setError(issue.error.issues[0]?.message ?? 'Check your details and try again.');
      return;
    }
    setError(null);
    setStep(3);
  }

  if (created) {
    const guidance = ROLE_GUIDANCE[role];
    return (
      <section
        className="rounded-2xl border border-green-200 bg-green-50 p-6 sm:p-8"
        aria-live="polite"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-green-700 text-white">
          <Check className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 font-display text-h3 font-bold text-ink-900">
          You’re all set, {fullName.split(' ')[0]}.
        </h2>
        <p className="mt-2 max-w-md text-body text-ink-600">
          {guidance.summary} Your first step is to {guidance.firstAction.label.toLowerCase()}.
        </p>
        <Link
          href="/getting-started"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
        >
          <Sparkles className="size-4" aria-hidden /> Take a quick tour
        </Link>
        <Button
          type="button"
          variant="action"
          size="lg"
          className="mt-6 w-full sm:w-auto"
          onClick={() => {
            router.push(nextPath ?? dashboardDestinationForRole(role));
            router.refresh();
          }}
        >
          Skip and go to my account <ArrowRight aria-hidden />
        </Button>
      </section>
    );
  }

  return (
    <form onSubmit={step === 3 ? handleSubmit : (event) => event.preventDefault()} noValidate>
      <div
        key={step}
        className="flex flex-col gap-5 motion-safe:animate-[hero-rise_240ms_ease-out_both]"
      >
        <div aria-label={`Step ${step} of 3`} className="mb-1">
          <div className="flex items-center justify-between text-[12px] font-semibold text-ink-500">
            <span>Step {step} of 3</span>
            <span>
              {step === 1 ? 'Your account' : step === 2 ? 'Your details' : 'Secure your account'}
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step}
            aria-label="Registration progress"
          >
            <div
              className="h-full rounded-full bg-green-700 transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        {/* Account type */}
        {step === 1 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-semibold text-ink-800">
              What are you creating an account for?
            </legend>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  {
                    value: 'customer',
                    label: 'Customer',
                    description: 'Find and save homes, then book viewings.',
                    icon: UserPlus,
                  },
                  {
                    value: 'buyer',
                    label: 'Buyer',
                    description: 'Compare homes for sale and track your choices.',
                    icon: Home,
                  },
                  {
                    value: 'property-seeker',
                    label: 'Property seeker',
                    description: 'Search homes for rent or sale.',
                    icon: Search,
                  },
                  {
                    value: 'tenant',
                    label: 'Tenant',
                    description: 'See your lease, rent and maintenance updates.',
                    icon: KeyRound,
                  },
                  {
                    value: 'landlord',
                    label: 'Landlord',
                    description: 'See properties managed by your agency.',
                    icon: Building2,
                  },
                  {
                    value: 'agent',
                    label: 'Working for an agency',
                    description: 'Join your agency to manage listings and leads.',
                    icon: Building2,
                  },
                ] as const
              ).map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors',
                    'focus-within:ring-[3px] focus-within:ring-green-600/30',
                    role === option.value
                      ? 'border-emerald-600 bg-emerald-50'
                      : 'border-ink-200 bg-white hover:border-ink-300',
                  )}
                >
                  <input
                    type="radio"
                    name="role"
                    value={option.value}
                    checked={role === option.value}
                    onChange={() => setRole(option.value)}
                    className="sr-only"
                  />
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      role === option.value
                        ? 'bg-emerald-900 text-white'
                        : 'bg-ink-100 text-ink-600',
                    )}
                  >
                    <option.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-ink-900">{option.label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-500">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <label
              className="mt-3 flex flex-col gap-1.5 text-[13px] font-semibold text-ink-800"
              htmlFor="register-language"
            >
              {t('language')}
              <select
                id="register-language"
                value={locale}
                onChange={(event) =>
                  setLocale(event.target.value as (typeof APP_LOCALE_REGISTRY)[number]['id'])
                }
                className="h-11 rounded-lg border border-ink-200 bg-white px-3 font-medium"
              >
                {APP_LOCALE_REGISTRY.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                    {entry.status === 'fallback-pending'
                      ? ' (English fallback)'
                      : entry.status === 'review-pending'
                        ? ' (review pending)'
                        : ''}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        ) : null}

        {step === 2 ? (
          <>
            <TextField
              id="register-name"
              label="Full name"
              required
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. Sarah Nakato"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="register-email"
                label="Email address"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
              <div className="flex min-w-0 items-end gap-2">
                <div
                  className="flex h-11 shrink-0 items-center rounded-lg border border-ink-200 bg-ink-50 px-3 text-[13px] font-semibold text-ink-700"
                  aria-label="Country calling code, Uganda"
                >
                  +256
                </div>
                <TextField
                  id="register-phone"
                  label="Phone number"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="772 123 456"
                />
              </div>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-password" className="text-[13px] font-semibold text-ink-800">
                Password
              </label>

              <div className="relative">
                <Input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Choose a password"
                  aria-describedby="register-password-help"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>

              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                {requirements.map((requirement) => (
                  <li
                    key={requirement.label}
                    className={cn(
                      'flex items-center gap-1 text-[12px]',
                      requirement.met ? 'text-green-700' : 'text-ink-400',
                    )}
                  >
                    <Check className="size-3" aria-hidden />
                    {requirement.label}
                  </li>
                ))}
              </ul>
              <p id="register-password-help" className="text-[12px] text-ink-500">
                Use this password to protect your property and account details.
              </p>
            </div>

            <TextField
              id="register-confirm"
              label="Confirm password"
              type="password"
              required
              autoComplete="new-password"
              invalid={!passwordsMatch}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Type it once more"
            />

            {!passwordsMatch ? (
              <p role="alert" className="text-[12px] font-medium text-danger">
                The two passwords do not match.
              </p>
            ) : null}

            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-ink-300 text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              />
              <span className="text-[13px] leading-relaxed text-ink-600">
                I agree to the terms of use and the privacy policy, and I accept that WEB INFO-NET
                may contact me about listings I have saved.{' '}
                <Link
                  href="/about"
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                >
                  Read the policy
                </Link>
              </span>
            </label>
          </>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex gap-3">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => {
                setError(null);
                setStep(step - 1);
              }}
            >
              <ArrowLeft aria-hidden /> Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button
              type="button"
              variant="action"
              size="lg"
              className="flex-1"
              onClick={() => {
                setError(null);
                if (step === 1) setStep(2);
                else continueFromDetails();
              }}
            >
              Continue <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="action"
              size="lg"
              className="flex-1"
              loading={status === 'sending'}
              loadingText="Creating"
            >
              <UserPlus aria-hidden /> Create account
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
