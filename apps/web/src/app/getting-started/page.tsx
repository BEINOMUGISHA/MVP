import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ROLE_GUIDANCE } from '@webinfo-net/shared';
import type { UserRole } from '@webinfo-net/shared';
import { RoleGuide } from '@/components/onboarding/role-guide';
import { getCurrentUser } from '@/lib/auth/session';
import { dashboardDestinationForRole } from '@webinfo-net/shared';

export const metadata: Metadata = {
  title: 'Getting started',
  description: 'A short, role-specific guide to your WEB INFO-NET account.',
};

export default async function GettingStartedPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/getting-started');

  const role = user.role as UserRole;
  const guidance = ROLE_GUIDANCE[role] ?? ROLE_GUIDANCE.customer;
  const dashboardHref = user.dashboard?.web ?? dashboardDestinationForRole(user.role);

  return <RoleGuide guidance={guidance} dashboardHref={dashboardHref} />;
}
