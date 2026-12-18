import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Building2, UserRoundCheck } from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser, getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

import { verifyLandlordTenantAction } from './actions';

export const metadata: Metadata = {
  title: 'Tenant verification — WEB INFO-NET',
};

interface LandlordTenant {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalIdNumber?: string;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  status: 'onboarding' | 'active' | 'notice-given' | 'moved-out';
}

export default async function LandlordTenantsPage() {
  const user = await getCurrentUser();

  if (!user) redirect('/login');
  if (user.role !== 'landlord') redirect('/dashboard');

  if (!isConvexConfigured()) {
    return (
      <AppShell title="Tenant verification" userName={user.fullName} userAvatarUrl={user.avatarUrl}>
        <EmptyState
          layout="page"
          icon={Building2}
          title="Tenant verification is unavailable"
          description="A Convex backend must be configured to review tenants."
        />
      </AppShell>
    );
  }

  const token = await getSessionToken();
  const tenants = token
    ? await convexQuery<LandlordTenant[]>('tenants:listLandlordTenants', {}, token).catch(() => [])
    : [];

  return (
    <AppShell
      title="Tenant verification"
      subtitle="Tenants on properties you own"
      userName={user.fullName}
      userAvatarUrl={user.avatarUrl}
    >
      {tenants.length === 0 ? (
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={UserRoundCheck}
              title="No tenants to verify"
              description="No active tenancy is linked to a verified landlord record belonging to your account."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {tenants.map((tenant) => (
            <Card key={tenant.id}>
              <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-900">{tenant.fullName}</p>
                  <p className="text-[12px] text-ink-500">
                    {tenant.phone}
                    {tenant.email ? ` · ${tenant.email}` : ''}
                    {tenant.nationalIdNumber ? ` · ID ${tenant.nationalIdNumber}` : ''}
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={tenant.kycStatus} />
                  </div>
                </div>

                {tenant.kycStatus !== 'verified' ? (
                  <form
                    action={verifyLandlordTenantAction}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input type="hidden" name="tenantId" value={tenant.id} />
                    <input type="hidden" name="kycStatus" value="verified" />
                    <input
                      type="text"
                      name="notes"
                      placeholder="Verification notes"
                      className="h-9 rounded-lg border border-ink-200 px-3 text-[13px]"
                    />
                    <button
                      type="submit"
                      className="h-9 rounded-lg bg-emerald-900 px-4 text-[13px] font-semibold text-white"
                    >
                      Verify tenant
                    </button>
                  </form>
                ) : (
                  <form action={verifyLandlordTenantAction}>
                    <input type="hidden" name="tenantId" value={tenant.id} />
                    <input type="hidden" name="kycStatus" value="unverified" />
                    <button
                      type="submit"
                      className="h-9 rounded-lg border border-danger/40 px-3 text-[13px] font-semibold text-danger"
                    >
                      Remove verification
                    </button>
                  </form>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
