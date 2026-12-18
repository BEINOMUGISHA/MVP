import { Building2, Mail, MessageSquare, Phone, User } from 'lucide-react';
import { formatRelativeTime } from '@webinfo-net/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { EnquiryActions } from '@/components/dashboard/enquiry-actions';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getEnquiry } from '@/lib/data/enquiry-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Enquiry — WEB INFO-NET',
  description: 'The customer, the property, and what happens next.',
};

/**
 * One enquiry, from the agent's side.
 *
 * The agent needs the customer, the property and the message — and then the
 * one decision that is theirs to make: whether to tell the landlord.
 */
export default async function EnquiryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await getDashboardContext();

  if (
    !context.configured ||
    !context.signedIn ||
    !context.agency ||
    !context.permissions.includes('inquiry:respond')
  ) {
    return (
      <AgencyGate
        context={context}
        title="Enquiry"
        subtitle={context.agency?.name}
        requirePermission="inquiry:respond"
      >
        {null}
      </AgencyGate>
    );
  }

  const enquiry = await getEnquiry(id);

  if (!enquiry) {
    notFound();
  }

  return (
    <AppShell
      title={enquiry.propertyTitle}
      subtitle={`${enquiry.guestName} · ${formatRelativeTime(enquiry.createdAt)}`}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>The customer</CardTitle>
              {enquiry.isResolved ? (
                <Badge variant="outline" size="md">
                  Closed
                </Badge>
              ) : (
                <Badge variant="soft" size="md">
                  Open
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Name
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">{enquiry.guestName}</dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Prefers
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {enquiry.contactPreference === 'whatsapp'
                      ? 'WhatsApp'
                      : enquiry.contactPreference === 'email'
                        ? 'Email'
                        : 'A phone call'}
                  </dd>
                  {enquiry.guestPhone ? (
                    <dd className="mt-0.5 text-[12px] text-ink-500">
                      <a
                        href={`tel:${enquiry.guestPhone}`}
                        className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                      >
                        <Phone className="size-3" aria-hidden />
                        {enquiry.guestPhone}
                      </a>
                    </dd>
                  ) : null}
                </div>
              </div>

              {enquiry.guestEmail ? (
                <div className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                      Email
                    </dt>
                    <dd className="text-[13px] text-ink-700">
                      <a
                        href={`mailto:${enquiry.guestEmail}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {enquiry.guestEmail}
                      </a>
                    </dd>
                  </div>
                </div>
              ) : null}

              <div className="flex items-start gap-2.5">
                <Building2 className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Listing
                  </dt>
                  <dd className="text-[13px] font-semibold text-ink-900">
                    {enquiry.propertyTitle}
                  </dd>
                  {enquiry.agentName ? (
                    <dd className="mt-0.5 text-[12px] text-ink-500">
                      Looked after by {enquiry.agentName}
                    </dd>
                  ) : null}
                </div>
              </div>
            </dl>

            <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-700">
              <MessageSquare className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <span>
                <span className="font-semibold text-ink-900">They said: </span>
                {enquiry.message}
              </span>
            </p>

            <EnquiryActions
              inquiryId={enquiry.id}
              landlordName={enquiry.landlordName}
              landlordNotifiedAt={enquiry.landlordNotifiedAt}
              isResolved={enquiry.isResolved}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>The landlord</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {enquiry.landlordName ? (
              <>
                <p className="text-[13px] text-ink-700">
                  <span className="font-semibold text-ink-900">{enquiry.landlordName}</span> owns
                  this property.
                </p>
                <p className="text-[13px] text-ink-600">
                  {enquiry.landlordNotifiedAt ? (
                    <>
                      You told them {formatRelativeTime(enquiry.landlordNotifiedAt)}. They know the
                      agency has been in touch first.
                    </>
                  ) : (
                    <>
                      They have not been told yet, and they will not be until you decide they should
                      be. The agency always speaks to the customer first.
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="text-[13px] text-ink-600">
                This listing has no landlord on file yet, so there is nobody to tell. Add the owner
                to the listing and they will appear here.
              </p>
            )}

            <Link
              href="/dashboard/properties"
              className="text-[13px] font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Go to the listings
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
