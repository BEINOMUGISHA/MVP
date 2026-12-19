'use client';

import { useRouter } from 'next/navigation';

import { ErrorState } from '@/components/ui/states';

/** Retry a server-rendered dashboard read without turning a failure into an empty list. */
export function RetryableLoadError({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const router = useRouter();

  return <ErrorState title={title} description={description} onRetry={() => router.refresh()} />;
}
