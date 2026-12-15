'use server';

import { revalidatePath } from 'next/cache';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation } from '@/lib/data/convex-client';

export async function verifyLandlordTenantAction(formData: FormData) {
  const tenantId = formData.get('tenantId');
  const kycStatus = formData.get('kycStatus');
  const notes = formData.get('notes');
  const token = await getSessionToken();

  if (
    typeof tenantId !== 'string' ||
    (kycStatus !== 'pending' && kycStatus !== 'verified' && kycStatus !== 'unverified')
  ) {
    throw new Error('The tenant verification was not understood.');
  }

  await convexMutation(
    'tenants:verifyLandlordTenant',
    {
      tenantId,
      kycStatus,
      notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
    },
    token,
  );

  revalidatePath('/landlord/tenants');
}
