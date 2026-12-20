import { Building2, LockKeyhole, PlugZap } from 'lucide-react';
import { redirect } from 'next/navigation';
import * as React from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { AppShell } from '@/components/layout/app-shell';
import { SubscriptionPaywall } from '@/components/subscription/access-state';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import type { DashboardContext } from '@/lib/data/dashboard-context';

/**
 * The gate every dashboard page goes through.
 *
 * An agency dashboard has four ways to be opened by somebody who cannot use
 * it, and each of them deserves an honest answer rather than an empty screen:
 *
 *  1. There is no backend, so there is nothing to show.
 *  2. The visitor is not signed in.
 *  3. The visitor is signed in but belongs to no agency.
 *  4. The visitor belongs to an agency but may not read this screen.
 *
 * The fourth is the interesting one. The backend refuses the read regardless
 * — the gate is a courtesy to the reader, not the thing that keeps the data
 * private.
 */

/** The gate's props. */
export interface AgencyGateProps {
  /** Who is looking. */
  context: DashboardContext;
  /** The screen's title, used in the shell while the gate is showing. */
  title: string;
  /** The screen's subtitle. */
  subtitle?: string;
  /** The permission the screen needs. */
  requirePermission?: Permission;
  /** Whether this screen is a subscription controlled business feature. */
  subscriptionRestricted?: boolean;
  /** The screen itself. */
  children: React.ReactNode;
}

export function AgencyGate({
  context,
  title,
  subtitle,
  requirePermission,
  subscriptionRestricted = false,
  children,
}: AgencyGateProps) {
  const { agency, permissions, signedIn, configured, userName } = context;
  const shellProps = {
    userName: signedIn ? userName : undefined,
    userAvatarUrl: signedIn ? context.userAvatarUrl : undefined,
    agencyName: agency?.name ?? 'No agency linked',
    // An account without an agency receives no agency navigation. The
    // sidebar fails closed when no agency permission context is available.
    permissions: agency ? permissions : undefined,
  };

  if (!configured) {
    return (
      <AppShell title={title} subtitle={subtitle} {...shellProps}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={PlugZap}
              title="The dashboard needs a backend"
              description="This workspace reads live agency records from the platform database. Run the Convex development server and reload the page to connect it."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (!signedIn) {
    return (
      <AppShell title={title} subtitle={subtitle} {...shellProps}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={LockKeyhole}
              title="Sign in to your agency workspace"
              description="Your agency's listings, customers, viewings and money are private to the people who work there. Sign in to see them."
              action={{ label: 'Sign in', href: '/login' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (!agency) {
    if (
      context.role === 'platform-super-admin' ||
      context.role === 'platform-support-admin' ||
      context.role === 'platform-admin'
    ) {
      redirect('/admin');
    }
    if (context.role === 'landlord') redirect('/account/landlord');
    if (context.role === 'tenant') redirect('/account/tenancy');

    redirect('/account');

    return (
      <AppShell title={title} subtitle={subtitle ?? userName} {...shellProps}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Building2}
              title="You are not part of an agency yet"
              description="Every listing, customer and payment on this platform belongs to an agency. Register one, or ask the agency you work for to invite you."
              action={{ label: 'Register an agency', href: '/register?intent=agency' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (requirePermission && !permissions.includes(requirePermission)) {
    return (
      <AppShell title={title} subtitle={agency.name} {...shellProps}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={LockKeyhole}
              title="This screen is not open to your role"
              description="Your role in this agency does not include this part of the workspace. An agency administrator can change what you can see."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (
    subscriptionRestricted &&
    (!context.subscriptionVerified || !context.subscriptionAccess?.canWrite)
  ) {
    return (
      <AppShell title={title} subtitle={agency.name} {...shellProps}>
        <SubscriptionPaywall
          access={context.subscriptionAccess}
          verified={context.subscriptionVerified}
          canManage={permissions.includes('subscription:manage')}
        />
      </AppShell>
    );
  }

  return <>{children}</>;
}
