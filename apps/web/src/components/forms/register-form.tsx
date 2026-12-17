'use client';

import { Building2, Check, Eye, EyeOff, Home, KeyRound, Search, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { dashboardDestinationForRole } from '@webinfo-net/shared';
import { cn } from '@/lib/utils';
import type { DashboardDestination } from '@webinfo-net/shared';

/**
 * The registration form.
 *
 * Two kinds of account are offered, because the platform serves both sides
 * of the market: a customer who wants to save properties, and an agent who
 * works for an agency. The form says plainly that browsing does not require
 * either.
 */
export function RegisterForm({
  defaultRole = 'customer',
}: {
  defaultRole?: 'customer' | 'buyer' | 'property-seeker' | 'tenant' | 'landlord' | 'agent';
}) {
  const router = useRouter();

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

  const passwordsMatch = confirmPassword.length === 0 || confirmPassword === password;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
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

    try {
      const response = await fetch('/api/auth/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { fullName, email, phone, password, role, acceptedTerms },
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        dashboard?: DashboardDestination | null;
        user?: { role?: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? 'We could not create your account.');
      }

      // A new account opens on the dashboard that belongs to the role it was
      // created with, not on the public search page.
      router.push(payload.dashboard?.web ?? dashboardDestinationForRole(payload.user?.role));
      router.refresh();
    } catch (caught) {
      setStatus('error');
      setError(caught instanceof Error ? caught.message : 'We could not create your account.');
    }
  }

  const requirements = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-5">
        {/* Account type */}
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
                  description: 'Browse, save properties and book viewings.',
                  icon: UserPlus,
                },
                {
                  value: 'buyer',
                  label: 'Buyer',
                  description: 'Save homes and track purchases and deals.',
                  icon: Home,
                },
                {
                  value: 'property-seeker',
                  label: 'Property seeker',
                  description: 'Search rentals or sales and compare listings.',
                  icon: Search,
                },
                {
                  value: 'tenant',
                  label: 'Tenant',
                  description: 'View tenancy, rent and maintenance records.',
                  icon: KeyRound,
                },
                {
                  value: 'landlord',
                  label: 'Landlord',
                  description: 'Follow linked properties, income and occupancy.',
                  icon: Building2,
                },
                {
                  value: 'agent',
                  label: 'Working for an agency',
                  description: 'Join an agency and manage listings and enquiries.',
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
                    role === option.value ? 'bg-emerald-900 text-white' : 'bg-ink-100 text-ink-600',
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
        </fieldset>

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
          <TextField
            id="register-phone"
            label="Phone number"
            type="tel"
            required
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0772 123 456"
          />
        </div>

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
            I agree to the terms of use and the privacy policy, and I accept that WEB INFO-NET may
            contact me about listings I have saved.{' '}
            <Link
              href="/about"
              className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Read the policy
            </Link>
          </span>
        </label>

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="action"
          size="lg"
          loading={status === 'sending'}
          loadingText="Creating"
        >
          <UserPlus aria-hidden />
          Create account
        </Button>
      </div>
    </form>
  );
}
