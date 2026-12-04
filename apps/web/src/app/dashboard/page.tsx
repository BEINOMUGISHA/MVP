import { AlertTriangle, Building2, Home, TrendingUp, Users, Wallet } from 'lucide-react';
import type { Metadata } from 'next';

import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { PropertyCard } from '@/components/property/property-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const metadata: Metadata = {
  title: 'Dashboard — WEB INFO-NET',
  description: 'Agency workspace: rent roll, arrears, listings and occupancy.',
};

const RENT_ROLL = [
  { tenant: 'Sarah Nakimera', property: 'Ntinda house', amount: '1,200,000', status: 'Paid' },
  { tenant: 'Daniel Okello', property: 'Kololo apartment', amount: '2,450,000', status: 'Paid' },
  { tenant: 'Grace Nakato', property: 'Mengo shop', amount: '850,000', status: 'Due' },
  { tenant: 'Brian Ssekandi', property: 'Nansana bungalow', amount: '700,000', status: 'Overdue' },
  { tenant: 'Mariam Namisoga', property: 'Luwero land', amount: '1,950,000', status: 'Paid' },
];

const STATS = [
  {
    label: 'Rent collected',
    value: 'UGX 48.2M',
    delta: 12,
    deltaLabel: 'vs last month',
    icon: Wallet,
    tone: 'emerald' as const,
    footnote: '82% of the April roll collected',
  },
  {
    label: 'Occupancy',
    value: '91%',
    delta: -3,
    deltaLabel: 'vs last month',
    icon: Home,
    tone: 'green' as const,
    footnote: '3 of 34 units vacant',
  },
  {
    label: 'Active listings',
    value: '28',
    delta: 8,
    deltaLabel: 'vs last month',
    icon: Building2,
    tone: 'gold' as const,
    footnote: '4 awaiting review',
  },
  {
    label: 'Active tenants',
    value: '31',
    delta: 4,
    deltaLabel: 'vs last month',
    icon: Users,
    tone: 'ink' as const,
  },
];

export default function DashboardPage() {
  return (
    <AppShell
      title="Dashboard"
      subtitle="Beinom Properties Ltd · April 2026"
      actions={
        <Button size="sm" variant="primary" className="hidden sm:inline-flex">
          <Building2 aria-hidden />
          Add property
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Headline numbers */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {STATS.map((stat) => (
            <StatCard key={stat.label} {...stat} />
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          {/* Rent roll */}
          <DashboardCard
            title="Rent roll"
            description="April 2026 · 34 tenancies"
            action={
              <Button size="sm" variant="outline">
                Export
              </Button>
            }
            flush
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RENT_ROLL.map((row) => (
                  <TableRow key={row.tenant}>
                    <TableCell className="font-semibold text-ink-900">{row.tenant}</TableCell>
                    <TableCell>{row.property}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === 'Paid'
                            ? 'action'
                            : row.status === 'Due'
                              ? 'warning'
                              : 'danger'
                        }
                        size="sm"
                        dot
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                      UGX {row.amount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DashboardCard>

          <div className="flex flex-col gap-6">
            {/* Collection */}
            <DashboardCard title="Collection" description="April 2026">
              <div className="flex flex-col gap-5">
                <Progress label="Rent collected" value={82} valueLabel="UGX 48.2M of 58.8M" />
                <Progress
                  label="Maintenance requests closed"
                  value={64}
                  valueLabel="9 of 14"
                  tone="gold"
                />
                <Progress
                  label="Lease renewals signed"
                  value={91}
                  valueLabel="21 of 23"
                  tone="green"
                />
              </div>
            </DashboardCard>

            {/* Needs attention */}
            <DashboardCard
              title="Needs attention"
              description="3 items require action"
              eyebrow="Action"
            >
              <ul className="flex flex-col divide-y divide-ink-100">
                {[
                  {
                    icon: AlertTriangle,
                    title: 'Overdue rent — Brian Ssekandi',
                    detail: 'Nansana bungalow · 12 days',
                    tone: 'text-danger',
                  },
                  {
                    icon: Building2,
                    title: '4 listings awaiting review',
                    detail: 'Oldest submitted 2 days ago',
                    tone: 'text-warning-dark',
                  },
                  {
                    icon: TrendingUp,
                    title: 'Lease expiring in 30 days',
                    detail: 'Ntinda house · Sarah Nakimera',
                    tone: 'text-emerald-700',
                  },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <item.icon className={`mt-0.5 size-4 shrink-0 ${item.tone}`} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-ink-900">
                        {item.title}
                      </span>
                      <span className="block text-[12px] text-ink-500">{item.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </DashboardCard>
          </div>
        </div>

        {/* Recent listings */}
        <DashboardCard
          title="Recently published"
          description="Your latest live listings"
          action={
            <Button size="sm" variant="ghost">
              View all
            </Button>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <PropertyCard
              title="3 Bedroom House for Rent — Ntinda"
              location="Ntinda, Kampala"
              price="UGX 1,200,000"
              priceSuffix="per month"
              propertyType="House"
              bedrooms={3}
              bathrooms={2}
              area={180}
              amenities={['Fenced compound', 'Borehole']}
              imageUrl="/placeholder/property-1.svg"
              isVerified
              listedAt="2 days ago"
            />
            <PropertyCard
              title="Serviced Apartment — Kololo"
              location="Kololo, Kampala"
              price="UGX 2,450,000"
              priceSuffix="per month"
              propertyType="Serviced Apartment"
              bedrooms={2}
              bathrooms={2}
              amenities={['Gym', 'Generator']}
              imageUrl="/placeholder/property-2.svg"
              isNew
              listedAt="Listed today"
            />
            <PropertyCard
              title="Commercial Shop — Kisementi"
              location="Kisementi, Kampala"
              price="UGX 85,000,000"
              priceSuffix="for sale"
              propertyType="Commercial Shop"
              area={220}
              amenities={['Main road', 'Parking']}
              imageUrl="/placeholder/property-3.svg"
              isVerified
              listedAt="5 days ago"
            />
          </div>
        </DashboardCard>
      </div>
    </AppShell>
  );
}
