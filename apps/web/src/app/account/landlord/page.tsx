import Image from 'next/image';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  ChevronRight,
  CircleHelp,
  FileText,
  Home,
  Landmark,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';

import { formatLocaleCurrency } from '@webinfo-net/shared';

import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { SignOutButton } from '@/components/layout/sign-out-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { getMyLandlordPortfolio, getMyLandlordRecords } from '@/lib/data/account-repository';

export const metadata: Metadata = {
  title: 'Landlord portfolio',
  description: 'Your properties, occupancy and rent reported by the agencies managing them.',
  alternates: { canonical: '/account/landlord' },
};

/** The landlord's own portfolio, using figures returned for this signed-in account. */
export default async function LandlordPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="container-page py-16">
        <EmptyState
          layout="page"
          icon={Landmark}
          title="Sign in to see your portfolio"
          description="Your properties and the agency looking after them are private to your account. Sign in to open your landlord dashboard."
          action={{ label: 'Sign in', href: '/login' }}
        />
      </div>
    );
  }

  const firstName = user.fullName.split(/\s+/)[0] ?? user.fullName;

  const [portfolioResult, recordsResult] = await Promise.allSettled([
    getMyLandlordPortfolio(),
    getMyLandlordRecords(),
  ]);

  if (portfolioResult.status === 'rejected') {
    return (
      <main className="container-page py-10 lg:py-14">
        <DashboardHeading firstName={firstName} />
        <Card className="mt-6">
          <CardContent className="py-7">
            <ErrorState
              title="Your portfolio did not load"
              description="Your properties and rent figures are still safe. Please try again in a moment or ask support for help."
              supportAction={{ label: 'Contact support', href: '/support' }}
            />
          </CardContent>
        </Card>
      </main>
    );
  }

  const portfolios = portfolioResult.value;
  const landlordRecords = recordsResult.status === 'fulfilled' ? recordsResult.value : [];
  const properties = portfolios.flatMap((portfolio) => portfolio.properties);
  const propertyCount = portfolios.reduce((total, portfolio) => total + portfolio.totalProperties, 0);
  const occupiedCount = portfolios.reduce(
    (total, portfolio) => total + portfolio.occupiedProperties,
    0,
  );
  const vacantCount = Math.max(0, propertyCount - occupiedCount);
  const occupancyPercent = propertyCount ? Math.round((occupiedCount / propertyCount) * 100) : 0;
  const totalIncome = portfolios.reduce((total, portfolio) => total + portfolio.totalIncome, 0);
  const agencies = Array.from(
    new Map(
      landlordRecords
        .flatMap((record) => (record.agency ? [record.agency] : []))
        .map((agency) => [agency.id, agency]),
    ).values(),
  );
  const hasPortfolio = portfolios.length > 0;

  if (!hasPortfolio) {
    return (
      <main className="container-page py-6 sm:py-9 lg:py-12">
        <div className="mb-5 flex items-center justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-400">
            Landlord portal <span className="px-1.5 text-ink-300">/</span> Overview
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/getting-started">
                <Sparkles className="size-4" aria-hidden />
                Quick guide
              </Link>
            </Button>
            <SignOutButton />
          </div>
        </div>

        <section className="relative isolate mb-5 overflow-hidden rounded-[28px] bg-[#102b25] text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.55)]">
          <Image
            src="/images/hero/kampala-portfolio.jpg"
            alt=""
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1100px"
            className="object-cover object-center opacity-80"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#102b25]/95 via-[#102b25]/82 to-[#102b25]/35" />
          <div className="pointer-events-none absolute -right-12 -top-28 size-[26rem] rounded-full border border-white/[0.08] bg-white/[0.025]" />
          <div className="pointer-events-none absolute -right-2 bottom-[-11rem] size-[24rem] rounded-full border border-white/[0.07]" />
          <div className="relative grid gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[1fr_0.72fr] lg:items-center lg:px-10">
            <div>
              <Badge className="border border-white/15 bg-white/[0.08] text-emerald-50" size="md">
                <span className="size-1.5 rounded-full bg-[#c9ed79]" aria-hidden />
                Portfolio connection waiting
              </Badge>
              <p className="mt-5 text-sm font-medium text-emerald-100/75">Welcome,</p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl lg:text-[2.75rem]">
                {firstName}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-emerald-50/75 sm:text-[15px]">
                Your landlord dashboard is ready. Ask the agency managing your property to link
                your record to this account and your portfolio will appear here.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button size="md" variant="gold" asChild>
                  <Link href="/support">
                    <CircleHelp className="size-4" aria-hidden />
                    Ask for a portfolio link
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
                <Button
                  size="md"
                  variant="outline"
                  asChild
                  className="border-white/20 bg-white/[0.07] text-white hover:border-white/30 hover:bg-white/[0.12] hover:text-white"
                >
                  <Link href="/getting-started">How it works</Link>
                </Button>
              </div>
            </div>

            <div className="relative hidden min-h-56 items-center justify-center lg:flex">
              <div className="absolute left-[14%] top-[12%] size-40 rounded-full bg-emerald-400/10 blur-2xl" />
              <div className="relative flex size-44 items-center justify-center rounded-[2.2rem] border border-white/10 bg-white/[0.075] shadow-2xl backdrop-blur-sm">
                <div className="flex size-28 items-center justify-center rounded-[1.7rem] bg-[#d8f1ad] text-[#15372e] shadow-[0_16px_45px_-20px_rgba(216,241,173,0.8)]">
                  <Home className="size-14" strokeWidth={1.5} aria-hidden />
                </div>
                <div className="absolute -right-9 top-7 rounded-2xl border border-white/10 bg-[#203e35] px-3.5 py-3 shadow-xl">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-emerald-100/60">
                    Your portfolio
                  </p>
                  <p className="mt-1 text-sm font-bold text-white">Ready to connect</p>
                </div>
                <div className="absolute -bottom-4 -left-9 flex items-center gap-2 rounded-xl border border-white/10 bg-[#203e35] px-3 py-2.5 shadow-xl">
                  <ShieldCheck className="size-4 text-[#c9ed79]" aria-hidden />
                  <span className="text-xs font-semibold text-white">Private to your account</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Portfolio summary" className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Properties linked"
            value={0}
            icon={Home}
            tone="emerald"
            footnote="Your properties appear after your agency links your record"
          />
          <StatCard
            label="Occupancy"
            value="—"
            icon={Building2}
            tone="green"
            footnote="Available when a property is connected"
          />
          <StatCard
            label="Rent collected"
            value="—"
            icon={Wallet}
            tone="gold"
            footnote="Agency-reported payments will appear here"
          />
          <StatCard
            label="Managing agencies"
            value={0}
            icon={Landmark}
            tone="ink"
            footnote="Agencies linked to your landlord record"
          />
        </section>

        <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          <Card id="properties" className="overflow-hidden">
            <div className="h-1 bg-gradient-to-r from-[#bddf64] via-emerald-500 to-emerald-900" />
            <CardContent className="p-5 sm:p-7">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                    Portfolio
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink-900 sm:text-2xl">
                    Your properties
                  </h2>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                  <Home className="size-5" aria-hidden />
                </span>
              </div>
              <div className="rounded-2xl border border-dashed border-ink-200 bg-[#f8faf8] px-4 py-6 sm:px-7 sm:py-8">
                <EmptyState
                  icon={Landmark}
                  title="Your portfolio is waiting for its agency link"
                  description="The agency managing your property holds the landlord record. Ask them to connect it to the email on this account."
                  action={{ label: 'Get help linking my account', href: '/support' }}
                  secondaryAction={{ label: 'Read the quick guide', href: '/getting-started' }}
                />
              </div>
              <p className="mt-4 break-all text-xs text-ink-500">
                Signed in as <span className="font-semibold text-ink-700">{user.email}</span>
              </p>
            </CardContent>
          </Card>

          <DashboardCard
            title="Connect your portfolio"
            description="Three quick steps to get your landlord dashboard ready."
            eyebrow="Getting started"
            className="h-full"
          >
            <ol className="grid gap-1">
              <ConnectionStep
                number="01"
                title="Contact your managing agency"
                description="Tell them you want to access your portfolio on WEB INFO-NET."
              />
              <ConnectionStep
                number="02"
                title="Share this account email"
                description={user.email ? `Ask them to link ${user.email}.` : 'Ask them to link the email on your WEB INFO-NET account.'}
              />
              <ConnectionStep
                number="03"
                title="Come back to your dashboard"
                description="Your property, occupancy and rent updates will show here."
                last
              />
            </ol>
            <Link
              href="/support"
              className="mt-4 flex min-h-11 items-center justify-between rounded-xl bg-emerald-50 px-4 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100"
            >
              Need help? Contact support <ChevronRight className="size-4" aria-hidden />
            </Link>
          </DashboardCard>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <DashboardCard
            title="Income overview"
            description="Collected rent reported for your properties."
            eyebrow="When connected"
          >
            <div className="flex items-center gap-4 rounded-xl bg-ink-50 p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                <FileText className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-800">Your rent figures will appear here</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">
                  The dashboard uses payments recorded by the agency managing your property.
                </p>
              </div>
            </div>
          </DashboardCard>
          <DashboardCard
            title="Portfolio updates"
            description="A clear view of the latest activity on your properties."
            eyebrow="Your activity"
          >
            <div className="flex items-center gap-4 rounded-xl bg-ink-50 p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                <Activity className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-800">Nothing to report yet</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">
                  Property and occupancy updates will appear when your agency links the portfolio.
                </p>
              </div>
            </div>
          </DashboardCard>
        </div>
      </main>
    );
  }

  return (
    <main className="container-page py-6 sm:py-9 lg:py-12">
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-400">
          Landlord portal <span className="px-1.5 text-ink-300">/</span> Overview
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/getting-started">
              <Sparkles className="size-4" aria-hidden />
              Quick guide
            </Link>
          </Button>
          <SignOutButton />
        </div>
      </div>

      <section className="relative isolate mb-5 overflow-hidden rounded-[28px] bg-[#102b25] px-5 py-7 text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.55)] sm:px-8 sm:py-8 lg:px-10">
        <Image
          src="/images/hero/kampala-portfolio.jpg"
          alt=""
          fill
          priority
          sizes="(max-width: 1280px) 100vw, 1100px"
          className="object-cover object-center opacity-80"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#102b25]/95 via-[#102b25]/82 to-[#102b25]/35" />
        <div className="pointer-events-none absolute -right-16 -top-36 size-[29rem] rounded-full border border-white/[0.08] bg-white/[0.025]" />
        <div className="pointer-events-none absolute -bottom-40 right-[20%] size-[25rem] rounded-full border border-white/[0.06]" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge className="border border-emerald-100/15 bg-emerald-50/10 text-emerald-50" size="md">
              <span className="size-1.5 rounded-full bg-[#c9ed79]" aria-hidden />
              Portfolio connected
            </Badge>
            <p className="mt-5 text-sm font-medium text-emerald-100/75">Your landlord dashboard</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
              Good to see you, {firstName}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/75 sm:text-[15px]">
              A clear picture of your properties, occupancy and rent reported by their managing agencies.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button size="md" variant="gold" asChild>
              <Link href="/support">
                <CircleHelp className="size-4" aria-hidden />
                Contact support
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section aria-label="Portfolio summary" className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Properties"
          value={propertyCount}
          icon={Home}
          tone="emerald"
          footnote="Linked to your landlord record"
        />
        <StatCard
          label="Occupied properties"
          value={occupiedCount}
          icon={Building2}
          tone="green"
          footnote={`${vacantCount} vacant ${vacantCount === 1 ? 'property' : 'properties'}`}
        />
        <StatCard
          label="Rent collected"
          value={formatLocaleCurrency(totalIncome, 'UGX', 'en')}
          icon={Wallet}
          tone="gold"
          footnote="Payments recorded for your portfolio"
        />
        <StatCard
          label="Managing agencies"
          value={agencies.length}
          icon={Landmark}
          tone="ink"
          footnote="Connected to your landlord record"
        />
      </section>

      <div className="mb-5 grid items-start gap-5 xl:grid-cols-[1.12fr_0.88fr]">
        <DashboardCard
          title="Occupancy overview"
          description="Occupied and vacant properties across your portfolio."
          eyebrow="Portfolio health"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative mx-auto flex size-36 shrink-0 items-center justify-center sm:mx-0">
              <svg viewBox="0 0 120 120" className="size-36" role="img" aria-label={`${occupancyPercent}% occupancy`}>
                <circle cx="60" cy="60" r="48" fill="none" stroke="#e6ece8" strokeWidth="12" />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#15966b"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${(occupancyPercent / 100) * 301.59} 301.59`}
                  transform="rotate(-90 60 60)"
                />
              </svg>
              <div className="absolute text-center">
                <p className="font-display text-3xl font-extrabold leading-none text-ink-900">
                  {occupancyPercent}%
                </p>
                <p className="mt-1 text-[11px] font-medium text-ink-500">occupied</p>
              </div>
            </div>
            <div className="grid flex-1 gap-3">
              <OccupancyLine label="Occupied" count={occupiedCount} total={propertyCount} tone="bg-emerald-600" />
              <OccupancyLine label="Vacant" count={vacantCount} total={propertyCount} tone="bg-gold-500" />
              <p className="border-t border-ink-100 pt-3 text-xs leading-relaxed text-ink-500">
                Occupancy reflects active leases currently recorded by the managing agency.
              </p>
            </div>
          </div>
        </DashboardCard>

        <DashboardCard
          title="Your agencies"
          description="Who is managing the properties in your portfolio."
          eyebrow="Management"
          action={
            <Link href="/agencies" className="text-xs font-semibold text-emerald-800 hover:underline">
              Browse agencies
            </Link>
          }
        >
          {agencies.length ? (
            <ul className="grid gap-2.5">
              {agencies.map((agency) => (
                <li key={agency.id}>
                  <Link
                    href={`/agencies/${agency.slug}`}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-ink-100 bg-white p-3.5 transition hover:border-emerald-200 hover:bg-emerald-50/40"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                        <Building2 className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink-900">
                          {agency.name}
                          <BadgeCheck className="size-4 shrink-0 text-emerald-700" aria-hidden />
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-500">Managing agency</span>
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-ink-50 p-4">
              <Landmark className="size-5 shrink-0 text-ink-400" aria-hidden />
              <p className="text-sm leading-relaxed text-ink-600">
                The agency details for this portfolio have not been added yet.
              </p>
            </div>
          )}
        </DashboardCard>
      </div>

      <DashboardCard
        title="Properties in your portfolio"
        description="Ownership share, rent and current occupancy for each property."
        eyebrow="Your properties"
        action={<Badge variant="soft" size="md">{propertyCount} {propertyCount === 1 ? 'property' : 'properties'}</Badge>}
        className="mb-5"
      >
        {properties.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {properties.map((property) => (
              <li key={property.propertyId} className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
                <div className="relative h-40 overflow-hidden bg-gradient-to-br from-emerald-100 via-[#edf2df] to-ink-100">
                  {property.imageUrl ? (
                    <Image
                      src={property.imageUrl}
                      alt={property.title}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-emerald-800/45">
                      <Home className="size-12" strokeWidth={1.25} aria-hidden />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
                  <Badge
                    variant={property.isOccupied ? 'soft' : 'gold'}
                    className="absolute left-3 top-3 shadow-sm"
                    size="md"
                    dot
                  >
                    {property.isOccupied ? 'Occupied' : 'Vacant'}
                  </Badge>
                  <span className="absolute bottom-3 right-3 rounded-lg bg-[#102b25]/90 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                    {property.sharePercent}% ownership
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="truncate text-sm font-bold text-ink-900">{property.title}</h3>
                  <p className="mt-1 truncate text-xs text-ink-500">
                    {[property.area, property.district, property.address]
                      .filter(Boolean)
                      .filter((value, index, all) => all.indexOf(value) === index)
                      .join(', ') || 'Address held by the managing agency'}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-ink-100 pt-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-400">Current rent</p>
                      <p className="mt-1 text-xs font-bold tabular-nums text-ink-800">
                        {formatLocaleCurrency(property.rentAmount, 'UGX', 'en')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-400">Rent collected</p>
                      <p className="mt-1 text-xs font-bold tabular-nums text-emerald-800">
                        {formatLocaleCurrency(property.income, 'UGX', 'en')}
                      </p>
                    </div>
                  </div>
                  {(property.managerName || property.agentName) ? (
                    <p className="mt-3 text-[11px] text-ink-500">
                      Contact {property.managerName ?? property.agentName}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl bg-ink-50 p-4 text-sm text-ink-600">
            There are no properties on this landlord record yet. Contact the managing agency if you expected to see one.
          </div>
        )}
      </DashboardCard>

      <div className="grid gap-5 md:grid-cols-2">
        <DashboardCard
          title="Rent overview"
          description="Payments reported for properties attached to your landlord record."
          eyebrow="Income"
        >
          <div className="flex items-center justify-between gap-4 rounded-xl bg-emerald-50/70 p-4">
            <div>
              <p className="text-xs font-medium text-emerald-900/70">Collected rent on record</p>
              <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-950">
                {formatLocaleCurrency(totalIncome, 'UGX', 'en')}
              </p>
            </div>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-800 shadow-sm">
              <Wallet className="size-5" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-500">
            This total uses completed rent payments recorded by the managing agency. It is not an estimate of future income.
          </p>
        </DashboardCard>

        <DashboardCard
          title="Account and privacy"
          description="Your dashboard shows records linked to this sign-in."
          eyebrow="Account"
        >
          <div className="flex items-start gap-3 rounded-xl bg-ink-50 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-800 shadow-sm">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900">Your landlord information stays in your account</p>
              <p className="mt-1 break-all text-xs leading-relaxed text-ink-500">
                Signed in as {user.email}. Ask support if an agency needs help linking your record.
              </p>
            </div>
          </div>
          <Link href="/support" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline">
            Get account help <ChevronRight className="size-4" aria-hidden />
          </Link>
        </DashboardCard>
      </div>
    </main>
  );
}

function DashboardHeading({ firstName }: { firstName: string }) {
  return (
    <header className="rounded-3xl bg-[#102b25] px-6 py-7 text-white sm:px-8">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100/70">
        Landlord portal
      </p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em]">
        Hello, {firstName}.
      </h1>
      <p className="mt-2 text-sm text-emerald-50/75">Your portfolio dashboard</p>
    </header>
  );
}

function ConnectionStep({
  number,
  title,
  description,
  last = false,
}: {
  number: string;
  title: string;
  description: string;
  last?: boolean;
}) {
  return (
    <li className="relative flex gap-3 py-2">
      {!last ? <span className="absolute bottom-[-0.8rem] left-[17px] top-10 w-px bg-ink-100" aria-hidden /> : null}
      <span className="relative z-10 flex size-[35px] shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[10px] font-extrabold tracking-wide text-emerald-800">
        {number}
      </span>
      <span className="pt-0.5">
        <span className="block text-sm font-semibold text-ink-900">{title}</span>
        <span className="mt-1 block text-xs leading-relaxed text-ink-500">{description}</span>
      </span>
    </li>
  );
}

function OccupancyLine({
  label,
  count,
  total,
  tone,
}: {
  label: string;
  count: number;
  total: number;
  tone: string;
}) {
  const percent = total ? Math.round((count / total) * 100) : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 font-medium text-ink-600">
          <span className={`size-2 rounded-full ${tone}`} aria-hidden />
          {label}
        </span>
        <span className="font-bold tabular-nums text-ink-800">
          {count} <span className="font-medium text-ink-400">· {percent}%</span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100" aria-hidden>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
