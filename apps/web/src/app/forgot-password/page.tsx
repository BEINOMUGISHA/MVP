import type { Metadata } from 'next';
import Link from 'next/link';

import { PasswordResetRequestForm } from '@/components/forms/password-reset-request-form';

export const metadata: Metadata = {
  title: 'Reset your password',
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <main className="container-page py-12">
      <div className="mx-auto w-full max-w-md">
        <h1 className="font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Reset your password
        </h1>
        <p className="mt-2 text-body text-ink-500">
          Enter your email address or phone number and we will send a reset link to the email on
          your account.
        </p>
        <div className="mt-8">
          <PasswordResetRequestForm />
        </div>
        <p className="mt-6 text-center text-sm text-ink-500">
          Remembered it?{' '}
          <Link href="/login" className="font-semibold text-emerald-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
