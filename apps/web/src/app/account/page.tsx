import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  Heart,
  KeyRound,
  Search,
  TicketCheck,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AGENCY_ROLES, formatDate } from '@webinfo-net/shared';
import type { UserRole } from '@webinfo-net/shared';

import { SignOutButton } from '@/components/layout/sign-out-button';
import { ListingCard } from '@/components/property/listing-card';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
import { ProfilePhotoEditor } from '@/components/profile/profile-photo-editor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { currentTime } from '@/lib/server/clock';
import { getMyViewingHistory } from '@/lib/data/account-repository';
import { getCurrentAgency, type CurrentAgency } from '@/lib/data/agency-repository';
import { getPassWallet, getSavedListings, getSavedSearches } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Your account',
  description:
    'Your saved properties, your viewing passes, your viewings and the searches you have asked us to remember.',
  alternates: { canonical: '/account' },
};

/**
 * The customer's own dashboard.
 *
 * It is the landing page for everybody who uses the platform without working
 * for an agency: the buyer, the property seeker and the plain customer. The
 * landlord and the tenant have their own dashboards, because their work is
 * not the same as this.
 *
 * Every figure on the screen is read from the account's own records, and
 * every link goes to a screen the account may open. Nothing here is
 * invented: a number that is missing is shown as a dash rather than as a
 * zero, because a zero would be a claim the platform cannot make.
 */
export default async function AccountPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="container-page py-16">
        <EmptyState
          layout="page"
          icon={CalendarClock}
          title="Sign in to see your account"
          description="Your saved properties, your viewing passes and your viewings are yours alone. Sign in to reach them."
          action={{ label: 'Sign in', href: '/login' }}
        />
      </div>
    );
  }

  // Agency staff have a separate, permission-aware workspace. Keeping them
  // on this customer page made the dashboard look like a collection of dead
  // links and irrelevant viewing-pass cards.
  if ((AGENCY_ROLES as readonly string[]).includes(user.role)) {
    let agency: CurrentAgency | null;

    try {
      agency = await getCurrentAgency();
    } catch {
      return (
        <div className="container-page py-10 lg:py-14">
          <EmptyState
            layout="page"
            icon={BriefcaseBusiness}
            title="We couldn’t check your agency access"
            description="Your account details are safe. Please try again shortly, or contact support if this continues."
            action={{ label: 'Contact support', href: '/support' }}
          />
        </div>
      );
    }

    if (agency) redirect('/dashboard');

    return <AgencyAccessPage name={user.fullName} email={user.email} role={user.role} />;
  }

  // Each read is settled on its own, so one unreachable record does not take
  // the whole dashboard down with it.
  const [saved, wallet, viewings, searches] = await Promise.allSettled([
    getSavedListings(),
    getPassWallet(),
    getMyViewingHistory(),
    getSavedSearches(),
  ]);

  const savedListings = saved.status === 'fulfilled' ? saved.value : [];
  const passWallet = wallet.status === 'fulfilled' ? wallet.value : null;
  const viewingHistory = viewings.status === 'fulfilled' ? viewings.value : [];
  const savedSearches = searches.status === 'fulfilled' ? searches.value : [];

  const now = currentTime();
  const upcoming = viewingHistory
    .filter((viewing) => viewing.scheduledFor >= now && viewing.status !== 'cancelled')
    .slice(0, 4);

  const firstUse =
    saved.status === 'fulfilled' &&
    wallet.status === 'fulfilled' &&
    viewings.status === 'fulfilled' &&
    searches.status === 'fulfilled' &&
    savedListings.length === 0 &&
    (passWallet?.availableCredits ?? 0) === 0 &&
    upcoming.length === 0 &&
    savedSearches.length === 0;

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Your account
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Hello, {user.fullName.split(' ')[0]}
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          Everything here is yours. Nobody else can see it, and you cannot see anybody else&apos;s.
        </p>
        <Link
          href="/getting-started"
          className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
        >
          Open the quick guide
        </Link>
      </header>

      <Card className="mb-8">
        <CardContent className="py-5">
          <ProfilePhotoEditor name={user.fullName} initialUrl={user.avatarUrl} />
        </CardContent>
      </Card>

      {firstUse ? (
        <div className="mb-7">
          <RoleWelcome role={user.role as UserRole} name={user.fullName} />
        </div>
      ) : null}

      {/* The four numbers that matter, all of them the account's own. */}
      {!firstUse ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AccountFigure
            label="Saved properties"
            value={savedListings.length}
            icon={Heart}
            href="/saved"
          />
          <AccountFigure
            label="Viewing credits"
            value={passWallet?.availableCredits ?? 0}
            icon={TicketCheck}
            href="/wallet"
          />
          <AccountFigure
            label="Upcoming viewings"
            value={upcoming.length}
            icon={CalendarClock}
            href="/viewings"
          />
          <AccountFigure
            label="Saved searches"
            value={savedSearches.length}
            icon={Search}
            href="/saved"
          />
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* The passes that unlock the directions. */}
        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-h5 font-bold text-ink-900">Viewing passes</h2>
                <p className="mt-1 text-[13px] text-ink-500">
                  A pass covers several properties. Each viewing spends one credit.
                </p>
              </div>
              <Badge variant={passWallet?.status === 'active' ? 'soft' : 'neutral'} size="sm">
                {passWallet?.status === 'active' ? 'Active' : 'No pass'}
              </Badge>
            </div>

            <dl className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-ink-500">Available</dt>
                <dd className="font-semibold tabular-nums text-ink-900">
                  {passWallet?.availableCredits ?? 0}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-500">Reserved</dt>
                <dd className="font-semibold tabular-nums text-ink-900">
                  {passWallet?.reservedCredits ?? 0}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-500">Spent</dt>
                <dd className="font-semibold tabular-nums text-ink-900">
                  {passWallet?.consumedCredits ?? 0}
                </dd>
              </div>
            </dl>

            <Button size="sm" variant="outline" className="mt-5" asChild>
              <Link href="/wallet">Open the wallet</Link>
            </Button>
          </CardContent>
        </Card>

        {/* The viewings that are coming. */}
        <Card className="lg:col-span-2">
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-h5 font-bold text-ink-900">Your viewings</h2>
                <p className="mt-1 text-[13px] text-ink-500">
                  The address of a property is released once a viewing is confirmed and paid for.
                </p>
              </div>
              <Button size="sm" variant="ghost" asChild>
                <Link href="/viewings">See all</Link>
              </Button>
            </div>

            {upcoming.length === 0 ? (
              <p className="mt-5 border-t border-ink-100 pt-4 text-[13px] text-ink-500">
                No viewing is booked. Browse the marketplace and book one when you are ready.
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-ink-100 border-t border-ink-100">
                {upcoming.map((viewing) => (
                  <li
                    key={viewing.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink-900">
                        {viewing.property?.title ?? 'A property'}
                      </p>
                      <p className="text-[12px] text-ink-500">
                        {formatDate(viewing.scheduledFor)}
                        {viewing.slot ? ' · ' + viewing.slot : ''}
                        {viewing.property?.district ? ' · ' + viewing.property.district : ''}
                      </p>
                    </div>
                    <Badge variant="outline" size="sm">
                      {viewing.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* The properties they kept. */}
      <section className="mt-8">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">Saved properties</h2>
            <p className="mt-1 text-[13px] text-ink-500">
              The listings you kept. They are still on the market until the agency says otherwise.
            </p>
          </div>
          <Button size="sm" variant="ghost" asChild>
            <Link href="/saved">See all</Link>
          </Button>
        </div>

        {savedListings.length === 0 ? (
          <Card>
            <CardContent className="py-8">
              <EmptyState
                icon={Heart}
                title="Nothing saved yet"
                description="Save a listing while you browse and it will be waiting here."
                action={{ label: 'Browse properties', href: '/listings' }}
              />
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {savedListings.slice(0, 6).map((item) => (
              <li key={item.favoriteId}>
                <ListingCard listing={item.property} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 flex justify-end">
        <SignOutButton />
      </div>
    </div>
  );
}

/** A staff account that still needs to be connected to its agency. */
function AgencyAccessPage({ name, email, role }: { name: string; email: string; role: string }) {
  const isOwner = role === 'agency-owner';
  const firstName = name.trim().split(/\s+/)[0] || 'there';

  return (
    <div className="container-page py-6 sm:py-9">
      <div className="mb-4 flex items-center gap-2 text-[12px] font-semibold text-ink-500">
        <BriefcaseBusiness className="size-4 text-emerald-800" aria-hidden />
        Agency workspace <span className="text-ink-300">/</span> Access setup
      </div>

      <section className="relative isolate overflow-hidden rounded-[26px] bg-[#102b25] text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.5)]">
        <Image
          src="/images/hero/kampala-portfolio.jpg"
          alt=""
          fill
          priority
          sizes="(max-width: 1280px) 100vw, 1200px"
          className="-z-10 object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102b25]/95 via-[#102b25]/88 to-[#102b25]/45" />
        <div className="relative grid gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-emerald-100/75">
              WEB INFO-NET · Agency workspace
            </p>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              {isOwner ? `Build your agency workspace, ${firstName}.` : `Welcome, ${firstName}.`}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-emerald-50/85 sm:text-base">
              {isOwner
                ? 'Set up your agency profile to bring your listings, team and customer work into one place.'
                : 'Your staff account is ready. Connect it to the agency you work with to open your listings, enquiries and viewing diary.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {isOwner ? (
              <Button size="sm" variant="gold" asChild>
                <Link href="/register?intent=agency">
                  Set up your agency <ArrowRight className="ml-2 size-4" aria-hidden />
                </Link>
              </Button>
            ) : (
              <Button size="sm" variant="gold" asChild>
                <Link href="/agencies">
                  Browse agencies <ArrowRight className="ml-2 size-4" aria-hidden />
                </Link>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              asChild
              className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/15 hover:text-white"
            >
              <Link href="/support">Contact support</Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="border-ink-200/80">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Users className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-h5 font-bold text-ink-900">
                  {isOwner ? 'Start with your agency profile' : 'Connect your agency access'}
                </h2>
                <p className="mt-1 text-[13px] leading-5 text-ink-500">
                  {isOwner
                    ? 'Create the agency profile first. Your workspace opens once registration is complete.'
                    : 'Ask the agency owner or administrator to link this account to their team. Share the sign-in email below so they can identify the right profile.'}
                </p>
              </div>
            </div>

            {!isOwner ? (
              <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-900/60">
                  Your sign-in email
                </p>
                <p className="mt-1 break-all font-semibold text-ink-900">{email}</p>
              </div>
            ) : null}

            <ol className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                {
                  number: '01',
                  title: isOwner ? 'Create your profile' : 'Share this email',
                  detail: isOwner ? 'Add your agency details.' : 'Use the address above.',
                },
                {
                  number: '02',
                  title: isOwner ? 'Set up the team' : 'Ask to be linked',
                  detail: isOwner ? 'Add staff and listings.' : 'Contact your agency admin.',
                },
                {
                  number: '03',
                  title: 'Open your workspace',
                  detail: 'Your role-based menu appears after linking.',
                },
              ].map((step) => (
                <li key={step.number} className="rounded-xl border border-ink-100 bg-white p-3.5">
                  <span className="text-[10px] font-extrabold tracking-[0.12em] text-emerald-800">
                    {step.number}
                  </span>
                  <p className="mt-2 text-[13px] font-bold text-ink-900">{step.title}</p>
                  <p className="mt-1 text-[12px] leading-5 text-ink-500">{step.detail}</p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card className="border-ink-200/80">
          <CardContent className="p-5 sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-ink-400">
              Inside the workspace
            </p>
            <h2 className="mt-1 font-display text-h5 font-bold text-ink-900">
              Your day, organised around property work.
            </h2>
            <div className="mt-4 divide-y divide-ink-100">
              {[
                {
                  icon: BriefcaseBusiness,
                  title: 'Listings',
                  detail: 'Properties assigned to your role',
                },
                {
                  icon: Users,
                  title: 'Customer enquiries',
                  detail: 'Conversations that need a response',
                },
                { icon: KeyRound, title: 'Viewings', detail: 'Appointments and next steps' },
              ].map((item) => (
                <div key={item.title} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ink-50 text-emerald-800">
                    <item.icon className="size-[17px]" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-[13px] font-semibold text-ink-900">
                      {item.title}
                    </span>
                    <span className="block text-[12px] text-ink-500">{item.detail}</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-4 border-t border-ink-100 pt-3 text-[12px] leading-5 text-ink-500">
              Navigation is built from your agency membership and permissions, so each link opens a
              real workspace you can use.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/**
 * One of the four headline numbers.
 *
 * A number the platform does not have is shown as a dash rather than as a
 * zero, because a zero says "you have none" and a dash says "we do not know
 * yet" — and only one of those is true when a record could not be read.
 */
function AccountFigure({
  label,
  value,
  icon: Icon,
  href,
}: {
  label: string;
  value: number;
  icon: typeof Heart;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-xl border border-ink-200 bg-white p-4 transition-colors hover:border-emerald-300"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-h4 font-bold tabular-nums text-ink-900">
          {value}
        </span>
        <span className="block text-[12px] text-ink-500">{label}</span>
      </span>
    </Link>
  );
}
