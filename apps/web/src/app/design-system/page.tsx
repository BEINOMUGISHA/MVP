import type { Metadata } from 'next';

import { DesignSystemGallery } from '@/components/design-system/gallery';

export const metadata: Metadata = {
  title: 'Design System — WEB INFO-NET',
  description:
    'The WEB INFO-NET design system: brand, tokens, typography, spacing and component specifications.',
};

/**
 * The section is read here rather than in the client component: the server
 * already knows the query string, so the isolated section is part of the
 * first render — no flash of the full page and no hydration mismatch.
 */
export default async function DesignSystemPage({
  searchParams,
}: {
  searchParams: Promise<{ only?: string; section?: string }>;
}) {
  const params = await searchParams;

  return <DesignSystemGallery only={params.only} section={params.section} />;
}
