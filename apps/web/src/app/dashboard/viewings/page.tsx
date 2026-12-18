import { CalendarDays, ClipboardList, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ViewingCard } from '@/components/viewings/viewing-card';
import { getAgentSchedule } from '@/lib/data/repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import type { AgentSchedule } from '@/lib/data/types';

export const metadata: Metadata = {
  title: 'Viewings — WEB INFO-NET',
  description:
    'The viewings assigned to you: today’s schedule, the properties you are showing and the tasks still outstanding.',
};

/** The local date, as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * Load the agent's day, without letting a failure escape into the render.
 */
async function loadSchedule(
  date: string,
): Promise<{ ok: true; schedule: AgentSchedule | null } | { ok: false }> {
  try {
    return { ok: true, schedule: await getAgentSchedule(date) };
  } catch {
    return { ok: false };
  }
}

/**
 * An agent's viewings.
 *
 * The page is the agent's day: the slots they work, the viewings inside
 * them, and the follow-up tasks still outstanding. Everything else — the
 * customer, the property, the feedback — is one click away.
 */
export default async function AgentViewingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const day = date ?? today();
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
        title="Viewings"
        subtitle={context.agency?.name}
        requirePermission="viewing:manage"
      >
        {null}
      </AgencyGate>
    );
  }

  const result = await loadSchedule(day);

  if (!result.ok) {
    return (
      <AppShell title="Viewings" subtitle={context.userName} permissions={context.permissions}>
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load your schedule"
              description="Check your connection and try again. Nothing has been changed."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const schedule = result.schedule;

  if (!schedule) {
    return (
      <AppShell title="Viewings" subtitle={context.userName} permissions={context.permissions}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={CalendarDays}
              title="No viewings assigned yet"
              description="When a customer asks to see one of your properties, it will appear here with the time and the place."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const pending = schedule.viewings.filter(
    (viewing) => viewing.status === 'requested' || viewing.status === 'rescheduled',
  );

  return (
    <AppShell
      title="Viewings"
      subtitle={`${context.userName} · ${schedule.viewings.length} on ${day}`}
      permissions={context.permissions}
      actions={
        <Button size="sm" variant="outline" asChild className="hidden sm:inline-flex">
          <Link href="/dashboard">Back to the dashboard</Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-8">
        {/* The day */}
        <section aria-labelledby="day" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="day" className="font-display text-h5 font-bold text-ink-900">
                Your day
              </h2>
              <p className="text-[13px] text-ink-500">
                {schedule.slots.length} slot{schedule.slots.length === 1 ? '' : 's'} ·{' '}
                {schedule.viewings.length} viewing{schedule.viewings.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {schedule.slots.length > 0 ? (
            <ul className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {schedule.slots.map((slot) => (
                <li
                  key={slot.start}
                  className={
                    slot.taken
                      ? 'rounded-lg border border-emerald-500 bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800'
                      : 'rounded-lg border border-ink-200 bg-white px-3 py-2 text-[12px] font-semibold text-ink-500'
                  }
                >
                  {slot.label}
                  {slot.taken ? (
                    <span className="block text-[10px] uppercase tracking-wide">Booked</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-600">
              You have not set your working hours for this day yet, so no slots are on offer.
            </p>
          )}
        </section>

        {/* The viewings */}
        {schedule.viewings.length > 0 ? (
          <section aria-labelledby="assigned" className="flex flex-col gap-4">
            <div>
              <h2 id="assigned" className="font-display text-h5 font-bold text-ink-900">
                Assigned viewings
              </h2>
              <p className="text-[13px] text-ink-500">
                {pending.length > 0
                  ? `${pending.length} waiting for you to agree the time.`
                  : 'Everything has been agreed.'}
              </p>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2">
              {schedule.viewings.map((viewing) => (
                <li key={viewing.id}>
                  <ViewingCard viewing={viewing} href={`/dashboard/viewings/${viewing.id}`} />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Card>
            <CardContent className="py-4">
              <EmptyState
                layout="page"
                icon={MapPin}
                title="Nothing booked for this day"
                description="When a customer asks to see one of your properties, it will appear here with the time and the place."
              />
            </CardContent>
          </Card>
        )}

        {/* The follow-up tasks */}
        {schedule.followUps.length > 0 ? (
          <section aria-labelledby="follow-ups" className="flex flex-col gap-4">
            <div>
              <h2 id="follow-ups" className="font-display text-h5 font-bold text-ink-900">
                Still to do
              </h2>
              <p className="text-[13px] text-ink-500">The tasks you have raised after a viewing.</p>
            </div>

            <ul className="flex flex-col gap-2">
              {schedule.followUps.map((task) => (
                <li
                  key={task.id}
                  className="flex items-start gap-2.5 rounded-xl border border-ink-200 bg-white px-4 py-3 text-[13px] text-ink-700"
                >
                  <ClipboardList className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                  <span className="flex-1">{task.note}</span>
                  <Badge variant="warning" size="sm">
                    Pending
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
