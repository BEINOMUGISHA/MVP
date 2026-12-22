import { TERMS_OF_SERVICE } from '@webinfo-net/shared';

import { LegalDocumentScreen } from '@/components/legal/legal-document-screen';

export default function TermsScreen() {
  return <LegalDocumentScreen document={TERMS_OF_SERVICE} />;
}
