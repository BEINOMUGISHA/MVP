import type { Metadata } from 'next';

import { LegalDocumentView } from '@/components/legal/legal-document';
import { PRIVACY_POLICY } from '@/content/legal';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description:
    'What WEB INFO-NET collects, why it collects it, and what you can do about it. Browsing is free and anonymous, your data is never sold, and your financial details stay on the server.',
  alternates: { canonical: '/privacy' },
};

/**
 * The privacy policy.
 *
 * This page is the address the app stores, the Play Store listing and the
 * App Store listing all point at. Both stores check that the address answers
 * with the policy itself, so it has to exist and it has to be the same copy
 * the application carries.
 */
export default function PrivacyPage() {
  return <LegalDocumentView document={PRIVACY_POLICY} />;
}
