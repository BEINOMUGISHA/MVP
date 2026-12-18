import { AlertTriangle, BellRing, Receipt } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import {
  ArrearsPanel,
  InvoicesPanel,
  RentRemindersPanel,
} from '@/components/dashboard/rental-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getArrearsReport, getRentInvoices, getRentReminders } from '@/lib/data/rental-repository';
import { formatCount } from '@/lib/dashboard';
import { RentPaymentForm } from '@/components/dashboard/rent-payment-form';

export const metadata: Metadata = {
  title: 'Rent — WEB INFO-NET',
  description: 'What your tenants have been billed, what they have paid and what is still owed.',
};

/**
 * The rent ledger.
 *
 * This screen keeps the two halves of the money apart. The invoices are what
 * tenants have been billed; the arrears are what they have not paid and is
 * late. Both are shown, side by side, because the difference between them is
 * the agency's exposure.
 */
export default async function RentPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Rent"
      subtitle={context.agency?.name}
      requirePermission="invoice:manage"
    >
      <RentBody context={context} />
    </AgencyGate>
  );
}

/** The rent body. */
async function RentBody({ context }: { context: Awaited<ReturnType<typeof getDashboardContext>> }) {
  const agency = context.agency;

  if (!agency) return null;

  const [invoices, arrears, reminders] = await Promise.all([
    getRentInvoices(agency.id),
    getArrearsReport(agency.id),
    getRentReminders(agency.id),
  ]);

  const billed = invoices
    .filter((invoice) => invoice.status !== 'void')
    .reduce((total, invoice) => total + invoice.amount, 0);

  const collected = invoices.reduce((total, invoice) => total + invoice.amountPaid, 0);

  const totalArrears = arrears.reduce((total, row) => total + row.arrears, 0);

  const pendingReminders = reminders.filter((reminder) => reminder.status === 'scheduled');

  return (
    <AppShell
      title="Rent"
      subtitle={`${agency.name} · ${invoices.length} invoices`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Billed"
            value={formatCount(billed)}
            icon={Receipt}
            tone="emerald"
            footnote="What your tenants have been charged"
          />

          <StatCard
            label="Collected"
            value={formatCount(collected)}
            tone="green"
            footnote="Payments actually received"
          />

          <StatCard
            label="In arrears"
            value={formatCount(totalArrears)}
            icon={AlertTriangle}
            tone="gold"
            footnote={`${arrears.length} leases behind`}
          />

          <StatCard
            label="Reminders due"
            value={formatCount(pendingReminders.length)}
            icon={BellRing}
            tone="ink"
            footnote="Waiting to go out"
          />
        </div>

        <DashboardCard
          title="Arrears"
          eyebrow="Who is behind"
          description="The leases with rent that is late, oldest debt first."
        >
          {arrears.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="Nothing is behind"
              description="Every tenant on your books is up to date with their rent."
            />
          ) : (
            <ArrearsPanel arrears={arrears} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Invoices"
          eyebrow="Billed"
          description="What each tenant has been charged, and what is still owing."
        >
          {invoices.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices yet"
              description="Raise a lease's invoices and the bills will appear here."
            />
          ) : (
            <InvoicesPanel invoices={invoices} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Record a payment"
          eyebrow="Provider-confirmed"
          description="Start and verify a rent payment against an unpaid invoice."
        >
          <RentPaymentForm invoices={invoices} />
        </DashboardCard>

        <DashboardCard
          title="Reminders"
          eyebrow="Scheduled"
          description="What the platform has promised to tell your tenants, and when."
        >
          {reminders.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="No reminders scheduled"
              description="Schedule the reminders a lease owes and they will appear here."
            />
          ) : (
            <RentRemindersPanel reminders={reminders} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
