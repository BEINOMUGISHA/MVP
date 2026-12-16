import { TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { PackageManager } from '@/components/viewing-passes/package-manager';
import { PaymentPanel } from '@/components/viewing-passes/payment-panel';
import { getCurrentUser } from '@/lib/auth/session';
import {
  getAgencyPassPackages,
  getAgencyPassPayments,
  getCurrentAgency,
  getPassAgencyOptions,
  getPassPropertyOptions,
} from '@/lib/data/repository';
import type {
  GatewayPayment,
  PassAgencyOption,
  PassPackage,
  PassPropertyOption,
} from '@/lib/data/types';

export const metadata: Metadata = {
  title: 'Viewing passes — WEB INFO-NET',
  description:
    'Configure the viewing pass packages your agency sells: the price, the credits, the validity, the agencies and listings they reach, and the policies.',
};

/** Everything the administrator's screen needs. */
interface AgencyPassData {
  packages: PassPackage[];
  agencies: PassAgencyOption[];
  properties: PassPropertyOption[];
  payments: GatewayPayment[];
}

/**
 * Load the agency's packages, without letting a failure escape into the
 * render.
 *
 * The result is data *or* a reason, so the JSX below never has to be built
 * inside a `try`.
 */
async function loadAgencyPasses(
  agencyId: string,
): Promise<{ ok: true; data: AgencyPassData } | { ok: false }> {
  try {
    const [packages, agencies, properties, payments] = await Promise.all([
      getAgencyPassPackages(agencyId),
      getPassAgencyOptions(),
      getPassPropertyOptions(agencyId),
      getAgencyPassPayments(agencyId),
    ]);

    return { ok: true, data: { packages, agencies, properties, payments } };
  } catch {
    return { ok: false };
  }
}

export default async function ViewingPassesPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="Viewing passes" subtitle="Package configuration">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={TicketCheck}
              title="Sign in to manage your passes"
              description="Packages are configured by agency staff, so they live behind your account."
              action={{ label: 'Sign in', href: '/login' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const agency = await getCurrentAgency();

  if (!agency) {
    return (
      <AppShell title="Viewing passes" subtitle={user.fullName}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={TicketCheck}
              title="No agency to manage"
              description="Viewing pass packages are configured by an agency. Your account is not attached to one yet."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const result = await loadAgencyPasses(agency.id);

  if (!result.ok) {
    return (
      <AppShell title="Viewing passes" subtitle={agency.name}>
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load your packages"
              description="Check your connection and try again. Nothing has been changed."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { packages, agencies, properties, payments } = result.data;

  return (
    <AppShell
      title="Viewing passes"
      subtitle={`${agency.name} · ${packages.length} package${packages.length === 1 ? '' : 's'}`}
      actions={
        <Button size="sm" variant="primary" asChild className="hidden sm:inline-flex">
          <a href="/passes">
            <TicketCheck aria-hidden />
            View the public catalogue
          </a>
        </Button>
      }
    >
      <div className="flex flex-col gap-8">
        <PackageManager
          agencyId={agency.id}
          packages={packages}
          agencies={agencies}
          properties={properties}
        />

        <section aria-labelledby="payments" className="flex flex-col gap-4">
          <div>
            <h2 id="payments" className="font-display text-h5 font-bold text-ink-900">
              Payments
            </h2>
            <p className="text-[13px] text-ink-500">
              A purchase is recorded when the customer pays. The credits are issued when the payment
              is confirmed here.
            </p>
          </div>

          <PaymentPanel payments={payments} />
        </section>
      </div>
    </AppShell>
  );
}
