import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PropertyForm } from '@/components/property/property-form';
import { AgencyGate } from '@/components/dashboard/agency-gate';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Post a property',
  description: 'Create a property listing for your agency on WEB INFO-NET.',
  robots: { index: false, follow: false },
};

/**
 * The property registration page.
 *
 * An agent registers a property here. The listing is created as a draft; it
 * goes live once it has been reviewed, which is what keeps unverified claims
 * off the public search.
 */
export default async function NewPropertyPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Post a property"
      requirePermission="property:create"
      subscriptionRestricted
    >
      {context.agency ? <PropertyRegistrationForm agency={context.agency} /> : null}
    </AgencyGate>
  );
}

function PropertyRegistrationForm({
  agency,
}: {
  agency: NonNullable<Awaited<ReturnType<typeof getDashboardContext>>['agency']>;
}) {
  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          {agency.name}
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Post a property
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          Everything a visitor needs to decide whether to enquire. The listing is created as a draft
          and goes live once it has been reviewed.
        </p>
      </header>

      <PropertyForm
        mode="create"
        agencyId={agency.id}
        onSubmit={async (values) => {
          const response = await fetch('/api/properties', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agencyId: agency.id, input: values }),
          });

          const body = (await response.json().catch(() => ({}))) as { error?: string; id?: string };

          if (!response.ok || !body.id) {
            throw new Error(body.error ?? 'The listing could not be created.');
          }

          // The photographs are uploaded once the listing exists, because a
          // file has to be attached to something. The backend keeps the
          // listing's cover array in step as each file lands.
          const pendingFiles = (values.pendingFiles ?? []) as File[];
          const pendingVideos = (values.pendingVideos ?? []) as File[];

          if (pendingFiles.length > 0 || pendingVideos.length > 0) {
            const { uploadMedia } = await import('@/lib/media/upload');

            for (const file of pendingFiles) {
              await uploadMedia(body.id, file, 'image');
            }

            for (const file of pendingVideos) {
              await uploadMedia(body.id, file, 'video');
            }
          }

          redirect(`/dashboard/properties/${body.id}/edit?created=1`);
        }}
      />
    </div>
  );
}
