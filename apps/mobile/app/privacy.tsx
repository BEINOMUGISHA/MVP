import { PRIVACY_POLICY } from '@webinfo-net/shared';

import { LegalDocumentScreen } from '@/components/legal/legal-document-screen';

export default function PrivacyScreen() {
  return <LegalDocumentScreen document={PRIVACY_POLICY} />;
}
