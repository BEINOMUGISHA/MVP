import { CalendarDays, Clock, MapPin, Phone, TicketCheck, User } from 'lucide-react';
import { formatDateTime } from '@webinfo-net/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AppShell } from '@/components/layout/app-shell';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AgentViewingActions } from '@/components/viewings/agent-viewing-actions';
import { DirectionsPanel } from '@/components/viewings/directions-panel';
import { ViewingStatusBadge } from '@/components/viewings/viewing-status-badge';
import { getMapLocation, getViewingDetail } from '@/lib/data/repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Viewing — WEB INFO-NET',
  description: 'The customer, the property and what happens next.',
};

/**
 * One viewing, from the agent's side.
 *
 * The agent needs the customer, the property and the address — all three of
 * them, because the agent is the one who has to meet somebody at a place
 * they are going to describe over the phone.
 */
export default async function AgentViewingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const context = await getDashboardContext();

  if (
    !context.configured ||
    !context.signedIn ||
    !context.agency ||
    !context.permissions.includes('viewing:manage')
  ) {
    return (
      <AgencyGate
        context={context}
        title="Viewing"
        subtitle={context.agency?.name}
        requirePermission="viewing:manage"
      >
        {null}
      </AgencyGate>
    );
  }

  const viewing = await getViewingDetail(id);

  if (!viewing) {
    notFound();
  }

  const map = await getMapLocation(viewing.propertyId, viewing.id);

  return (
    <AppShell
      title={viewing.property?.title ?? 'Viewing'}
      subtitle={`${formatDateTime(viewing.scheduledFor)} · ${viewing.slot}`}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>The appointment</CardTitle>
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
                    Slot
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {viewing.slot.charAt(0).toUpperCase() + viewing.slot.slice(1)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Customer
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {viewing.customer?.fullName ?? viewing.guestName}
                  </dd>
                  {viewing.customer?.phone ? (
                    <dd className="mt-0.5 text-[12px] text-ink-500">
                      <a
                        href={`tel:${viewing.customer.phone}`}
                        className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                      >
                        <Phone className="size-3" aria-hidden />
                        {viewing.customer.phone}
                      </a>
                    </dd>
                  ) : null}
                  {viewing.customer?.email ? (
                    <dd className="text-[12px] text-ink-500">{viewing.customer.email}</dd>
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
                      ? 'Reserved'
                      : viewing.creditState === 'consumed'
                        ? 'Spent'
                        : 'Returned'}
                  </dd>
                </div>
              </div>
            </dl>

            {viewing.notes ? (
              <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-700">
                <span className="font-semibold text-ink-900">The customer said: </span>
                {viewing.notes}
              </p>
            ) : null}

            <AgentViewingActions
              bookingId={viewing.id}
              status={viewing.status}
              paymentState={viewing.paymentState}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>The property</CardTitle>
              <Badge variant="soft" size="md">
                {map?.precision === 'exact' ? 'Exact address' : 'Approximate location'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="flex items-start gap-2 text-[13px] text-ink-700">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <span>
                <span className="font-semibold text-ink-900">
                  {map?.address ?? viewing.property?.title}
                </span>
                {map?.district ? <span className="text-ink-500"> · {map.district}</span> : null}
              </span>
            </p>

            {viewing.meetingPoint ? (
              <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-700">
                <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  <span className="font-semibold text-ink-900">Meeting point</span>
                  <span className="block text-ink-500">
                    {viewing.meetingPoint.label}
                    {viewing.meetingPoint.instructions
                      ? ` — ${viewing.meetingPoint.instructions}`
                      : ''}
                  </span>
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
            ) : null}
          </CardContent>
        </Card>

        {viewing.feedback ? (
          <Card>
            <CardHeader>
              <CardTitle>What the customer said</CardTitle>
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

        {viewing.followUps.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Follow-up</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2">
                {viewing.followUps.map((task) => (
                  <li
                    key={task.id}
                    className="rounded-xl border border-ink-200 bg-white px-4 py-3 text-[13px] text-ink-700"
                  >
                    <p className="font-semibold text-ink-900">{task.note}</p>
                    {task.outcome ? <p className="mt-1 text-ink-500">{task.outcome}</p> : null}
                    <Badge
                      variant={task.status === 'done' ? 'action' : 'warning'}
                      size="sm"
                      className="mt-2"
                    >
                      {task.status === 'done' ? 'Done' : 'Pending'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
