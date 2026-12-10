import {
  CalendarDays,
  Clock,
  MapPin,
  Phone,
  ShieldQuestion,
  TicketCheck,
  User,
} from 'lucide-react';
import { formatDateTime } from '@webinfo-net/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DirectionsPanel } from '@/components/viewings/directions-panel';
import { ViewingActions } from '@/components/viewings/viewing-actions';
import { ViewingStatusBadge } from '@/components/viewings/viewing-status-badge';
import { getCurrentUser } from '@/lib/auth/session';
import { getMapLocation, getViewingDetail } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Viewing — WEB INFO-NET',
  description: 'The address, the directions and the details of one of your viewings.',
};

/**
 * One viewing, from the customer's side.
 *
 * The address and the directions are the point of the page — and they are
 * only there because the backend decided this viewer is entitled to them. A
 * viewer whose appointment is not yet confirmed is shown the same page with
 * the address withheld and an explanation of why.
 */
export default async function ViewingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const user = await getCurrentUser();
  if (!user) {
    return (
      <AppShell title="Viewing" subtitle="Your appointment">
        <Card>
          <CardContent className="py-4">
            <p className="text-[13px] text-ink-600">
              <Link
                href="/login"
                className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
              >
                Sign in
              </Link>{' '}
              to see the address and the directions for your viewing.
            </p>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const viewing = await getViewingDetail(id);

  if (!viewing) {
    notFound();
  }

  const map = await getMapLocation(viewing.propertyId, viewing.id);
  const isExact = map?.precision === 'exact';

  return (
    <AppShell
      title={viewing.property?.title ?? 'Viewing'}
      subtitle={`${formatDateTime(viewing.scheduledFor)} · ${viewing.slot}`}
    >
      <div className="flex flex-col gap-6">
        {/* The appointment */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Your appointment</CardTitle>
              <ViewingStatusBadge status={viewing.status} />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    When
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {formatDateTime(viewing.scheduledFor)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    How long
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {viewing.slot.charAt(0).toUpperCase() + viewing.slot.slice(1)} slot
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Your agent
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {viewing.agent?.fullName ?? 'To be assigned'}
                  </dd>
                  {viewing.agent?.phone ? (
                    <dd className="mt-0.5 text-[12px] text-ink-500">
                      <a
                        href={`tel:${viewing.agent.phone}`}
                        className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                      >
                        <Phone className="size-3" aria-hidden />
                        {viewing.agent.phone}
                      </a>
                    </dd>
                  ) : null}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <TicketCheck className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Credit
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {viewing.creditState === 'reserved'
                      ? 'Reserved for this viewing'
                      : viewing.creditState === 'consumed'
                        ? 'Spent on this viewing'
                        : 'Returned to your wallet'}
                  </dd>
                </div>
              </div>
            </dl>

            <ViewingActions
              bookingId={viewing.id}
              status={viewing.status}
              hasAcknowledged={Boolean(viewing.confirmedAt)}
              hasFeedback={Boolean(viewing.feedback)}
              propertyId={viewing.propertyId}
            />
          </CardContent>
        </Card>

        {/* The address and the route */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Where to go</CardTitle>
              {isExact ? (
                <Badge variant="action" size="md">
                  <MapPin className="size-3" aria-hidden />
                  Exact address
                </Badge>
              ) : (
                <Badge variant="warning" size="md">
                  <ShieldQuestion className="size-3" aria-hidden />
                  Approximate location
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!isExact ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
                {map?.reason === 'payment-pending'
                  ? 'The exact address opens up once your payment has been confirmed. The pin below shows the area the property is in — the agent will meet you there.'
                  : 'The exact address opens up once the agent has confirmed your appointment. The pin below shows the area the property is in — the agent will meet you there.'}
              </p>
            ) : (
              <p className="flex items-start gap-2 text-[13px] text-ink-700">
                <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  <span className="font-semibold text-ink-900">
                    {map?.address ?? 'Address on the day'}
                  </span>
                  {map?.district ? <span className="text-ink-500"> · {map.district}</span> : null}
                </span>
              </p>
            )}

            {viewing.meetingPoint ? (
              <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-700">
                <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  <span className="font-semibold text-ink-900">{viewing.meetingPoint.label}</span>
                  {viewing.meetingPoint.instructions ? (
                    <span className="block text-ink-500">{viewing.meetingPoint.instructions}</span>
                  ) : null}
                </span>
              </p>
            ) : null}

            {map?.location ? (
              <DirectionsPanel
                location={map.location}
                meetingPoint={
                  map.meetingPoint
                    ? {
                        latitude: map.meetingPoint.latitude,
                        longitude: map.meetingPoint.longitude,
                        precision: map.meetingPoint.precision,
                        radiusMeters: map.meetingPoint.radiusMeters,
                        label: map.meetingPoint.label,
                      }
                    : undefined
                }
                propertyId={viewing.propertyId}
                bookingId={viewing.id}
                navigationUrl={map.navigation?.webUrl ?? null}
              />
            ) : (
              <p className="text-[13px] text-ink-500">
                This property does not have a location on the map yet. The agent will tell you where
                to go on the day.
              </p>
            )}
          </CardContent>
        </Card>

        {/* The feedback */}
        {viewing.feedback ? (
          <Card>
            <CardHeader>
              <CardTitle>Your feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="soft" size="md">
                  {viewing.feedback.rating}/5
                </Badge>
                {viewing.feedback.nextStep ? (
                  <Badge variant="outline" size="md">
                    {viewing.feedback.nextStep.replace('-', ' ')}
                  </Badge>
                ) : null}
              </div>
              {viewing.feedback.comment ? (
                <p className="mt-3 text-[13px] text-ink-700">{viewing.feedback.comment}</p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
