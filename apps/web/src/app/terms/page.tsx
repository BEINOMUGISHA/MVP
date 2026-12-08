import type { Metadata } from 'next';

import { LegalDocumentView } from '@/components/legal/legal-document';
import { TERMS_OF_SERVICE } from '@/content/legal';

export const metadata: Metadata = {
  title: 'Terms of service',
  description:
    'The rules that govern the use of WEB INFO-NET: what the platform promises, what a viewing pass buys, how a booking and a cancellation work, and how a dispute is settled.',
  alternates: { canonical: '/terms' },
};

/**
 * The terms of service.
 *
 * The store listings point at this address, and the platform's own sign-up
 * refers to it, so it is published rather than kept as a document that only
 * the team can read.
 */
export default function TermsPage() {
  return <LegalDocumentView document={TERMS_OF_SERVICE} />;
}
