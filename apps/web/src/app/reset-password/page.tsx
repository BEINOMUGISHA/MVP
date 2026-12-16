import type { Metadata } from 'next';
import Link from 'next/link';

import { PasswordResetForm } from '@/components/forms/password-reset-form';

export const metadata: Metadata = {
  title: 'Choose a new password',
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';

  return (
    <main className="container-page py-12">
      <div className="mx-auto w-full max-w-md">
        <h1 className="font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Choose a new password
        </h1>
        <p className="mt-2 text-body text-ink-500">
          Set a new password for your WEB INFO-NET account.
        </p>
        <div className="mt-8">
          <PasswordResetForm token={token} />
        </div>
        <p className="mt-6 text-center text-sm text-ink-500">
          Need a new reset link?{' '}
          <Link href="/forgot-password" className="font-semibold text-emerald-700 hover:underline">
            Request one
          </Link>
        </p>
      </div>
    </main>
  );
}
