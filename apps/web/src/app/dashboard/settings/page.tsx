import { BadgeCheck, Building2, Palette, ShieldQuestion } from 'lucide-react';
import type { Metadata } from 'next';

import { formatDate } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AgencyBrandingForm, AgencyProfileForm } from '@/components/dashboard/agency-profile-form';
import { DashboardCard } from '@/components/dashboard/stat-card';
import { VerificationForm } from '@/components/dashboard/verification-form';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/states';
import { getAgencyProfile } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { presentStatus, statusBadgeVariant } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Profile & branding — WEB INFO-NET',
  description: 'Your agency’s profile, its branding and its verification.',
};

/**
 * The agency settings.
 *
 * Three things live here: the profile the agency publishes, the branding it
 * publishes with, and the verification that earns it the verified badge.
 */
export default async function SettingsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Profile & branding"
      subtitle={context.agency?.name}
      requirePermission="agency:update"
      subscriptionRestricted
    >
      <SettingsBody context={context} />
    </AgencyGate>
  );
}

/** The settings body. */
async function SettingsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const profile = await getAgencyProfile(agencyId);

  if (!profile) {
    return (
      <AppShell
        title="Profile & branding"
        subtitle={agency.name}
        userName={context.userName}
        userAvatarUrl={context.userAvatarUrl}
        agencyName={agency.name}
        permissions={context.permissions}
      >
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="Your profile could not be loaded"
              description="We could not read your agency's record. This is usually a temporary problem — try again in a moment."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const verification = profile.verification;
  const verificationStatus = verification ? presentStatus(verification.status) : null;

  return (
    <AppShell
      title="Profile & branding"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {/* The agency, as the public sees it. */}
        <Card>
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
            <span
              className="flex size-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white"
              style={{ backgroundColor: profile.primaryColour ?? '#1F6F5C' }}
              aria-hidden
            >
              {profile.name.charAt(0).toUpperCase()}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-h4 font-bold tracking-[-0.014em] text-ink-900">
                  {profile.name}
                </h2>
                {profile.isVerified ? (
                  <Badge variant="soft" size="sm" dot>
                    Verified
                  </Badge>
                ) : (
                  <Badge variant="warning" size="sm" dot>
                    Not verified
                  </Badge>
                )}
                {!profile.isActive ? (
                  <Badge variant="danger" size="sm">
                    Deactivated
                  </Badge>
                ) : null}
              </div>

              <p className="mt-1 text-[13px] text-ink-500">
                {profile.contactEmail} · {profile.contactPhone}
                {profile.district ? ` · ${profile.district}` : ''}
              </p>

              <p className="mt-2 text-[12px] text-ink-400">
                Member since {formatDate(profile.createdAt)}
                {profile.verifiedAt ? ` · verified ${formatDate(profile.verifiedAt)}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 text-ink-400">
              <Building2 className="size-5" aria-hidden />
            </div>
          </CardContent>
        </Card>

        {/* The verification state. */}
        <DashboardCard
          title="Verification"
          eyebrow="Badge"
          description="Verified agencies get a badge on every listing they publish."
          action={
            verificationStatus ? (
              <Badge variant={statusBadgeVariant(verificationStatus.tone)} size="md" dot>
                {verificationStatus.label}
              </Badge>
            ) : (
              <Badge variant="neutral" size="md">
                Not started
              </Badge>
            )
          }
        >
          {profile.isVerified ? (
            <p className="flex items-start gap-2 text-[13px] text-ink-600">
              <BadgeCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
              Your agency is verified. Customers see the verified badge on your listings, your
              profile and your agents.
            </p>
          ) : verification?.status === 'pending' ? (
            <div className="flex flex-col gap-3">
              <p className="flex items-start gap-2 text-[13px] text-ink-600">
                <ShieldQuestion className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                Your request was submitted on {formatDate(verification.submittedAt)} and is waiting
                for a reviewer. We will be in touch.
              </p>
            </div>
          ) : verification?.status === 'rejected' ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-lg bg-danger/10 p-3 text-[13px] text-ink-700">
                {verification.reviewNotes ??
                  'The reviewer could not approve this request. Please check your documents and try again.'}
              </p>
              <VerificationForm profile={profile} />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-[13px] text-ink-600">
                Send us your registration certificate, your tax certificate and a director&rsquo;s
                identity document. A reviewer checks them and your agency gets the verified badge.
              </p>
              <VerificationForm profile={profile} />
            </div>
          )}
        </DashboardCard>

        {/* The profile. */}
        <DashboardCard
          title="Agency profile"
          eyebrow="Public"
          description="What customers see when they look at your agency."
        >
          <AgencyProfileForm profile={profile} />
        </DashboardCard>

        {/* The branding. */}
        <DashboardCard
          title="Logo and branding"
          eyebrow="Appearance"
          description="Your logo, your colours and your tagline."
        >
          <div className="mb-4 flex items-center gap-2 text-[12px] text-ink-500">
            <Palette className="size-3.5" aria-hidden />
            Your colours are applied to your profile and to the cards that represent your agency.
          </div>
          <AgencyBrandingForm profile={profile} />
        </DashboardCard>
      </div>
    </AppShell>
  );
}
