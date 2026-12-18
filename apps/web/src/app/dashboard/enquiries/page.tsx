import { formatRelativeTime } from '@webinfo-net/shared';
import { Inbox, MessageSquare } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getEnquiries } from '@/lib/data/enquiry-repository';
import { formatCount } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Enquiries — WEB INFO-NET',
  description: 'Everybody who has asked about one of your listings, and what is still to do.',
};

/**
 * The enquiries waiting to be answered.
 *
 * An enquiry arrives the moment a customer asks about a listing, and the agent
 * who owns that listing is told straight away. This screen is where the agent
 * deals with it — and it is also where they decide whether to tell the
 * landlord, because that is a decision and not a notification.
 */
export default async function EnquiriesPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Enquiries"
      subtitle={context.agency?.name}
      requirePermission="inquiry:respond"
    >
      <EnquiriesBody context={context} />
    </AgencyGate>
  );
}

/** The enquiries body. */
async function EnquiriesBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const enquiries = await getEnquiries(agency.id);

  const open = enquiries.filter((enquiry) => !enquiry.isResolved);
  const waiting = enquiries.filter((enquiry) => !enquiry.landlordNotifiedAt);

  return (
    <AppShell
      title="Enquiries"
      subtitle={`${agency.name} · ${formatCount(enquiries.length)} enquiries`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="flex flex-col gap-1 py-4">
            <p className="text-[13px] text-ink-600">
              <span className="font-semibold text-ink-900">{formatCount(open.length)}</span> still
              open ·{' '}
              <span className="font-semibold text-ink-900">{formatCount(waiting.length)}</span>{' '}
              where the landlord has not been told yet.
            </p>
            <p className="text-[13px] text-ink-500">
              You were told about each of these the moment it arrived. The landlord is told when you
              decide they should be.
            </p>
          </CardContent>
        </Card>

        {enquiries.length === 0 ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={Inbox}
                title="No enquiries yet"
                description="When somebody asks about one of your listings, the enquiry appears here."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {enquiries.map((enquiry) => (
              <Link
                key={enquiry.id}
                href={`/dashboard/enquiries/${enquiry.id}`}
                className="block rounded-2xl border border-ink-200/80 bg-white p-5 transition-colors hover:border-emerald-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-display text-[15px] font-bold text-ink-900">
                      <MessageSquare className="size-4 shrink-0 text-emerald-700" aria-hidden />
                      {enquiry.guestName}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-ink-600">
                      {enquiry.propertyTitle}
                    </p>
                    <p className="mt-2 line-clamp-2 text-[13px] text-ink-700">{enquiry.message}</p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <Badge variant="soft" size="sm">
                      {formatRelativeTime(enquiry.createdAt)}
                    </Badge>
                    {enquiry.isResolved ? (
                      <Badge variant="outline" size="sm">
                        Closed
                      </Badge>
                    ) : enquiry.landlordNotifiedAt ? (
                      <Badge variant="action" size="sm">
                        Landlord told
                      </Badge>
                    ) : enquiry.landlordName ? (
                      <Badge variant="warning" size="sm">
                        Landlord not told
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
