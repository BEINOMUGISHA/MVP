import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { PropertyForm, type PropertyFormValues } from '@/components/property/property-form';
import { PropertyVerificationForm } from '@/components/property/property-verification-form';
import { getCurrentAgency, getListing } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Edit property',
  description: 'Update the details of a property listing.',
  robots: { index: false, follow: false },
};

/**
 * The edit page.
 *
 * The listing is loaded on the server and the form starts from its values, so
 * an agent opens the page and sees the listing as it stands rather than a
 * blank form they have to fill in again.
 */
export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [agency, listing] = await Promise.all([getCurrentAgency(), getListing(id)]);

  if (!agency) {
    return (
      <div className="container-page py-16">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
          <h1 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            Sign in to edit a property
          </h1>
          <p className="text-body text-ink-500">
            A listing can only be edited by the agency that manages it.
          </p>
          <Link
            href="/login"
            className="rounded-lg bg-emerald-800 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (!listing) {
    notFound();
  }

  const values: PropertyFormValues = {
    title: listing.title,
    reference: listing.reference ?? '',
    description: listing.description,
    propertyType: listing.propertyType,
    transactionType: listing.transactionType,
    price: listing.price ? String(listing.price) : '',
    rentAmount: listing.rentAmount ? String(listing.rentAmount) : '',
    viewingFee: listing.viewingFee ? String(listing.viewingFee) : '',
    currency: listing.currency,
    paymentPeriod: listing.paymentPeriod ?? 'monthly',
    negotiability: listing.negotiability,
    bedrooms: String(listing.bedrooms),
    bathrooms: String(listing.bathrooms),
    sizeSqm: listing.sizeSqm ? String(listing.sizeSqm) : '',
    plotSizeSqm: listing.plotSizeSqm ? String(listing.plotSizeSqm) : '',
    parkingSpaces: String(listing.parkingSpaces),
    furnishing: listing.furnishing,
    district: listing.district,
    city: listing.city ?? '',
    area: listing.area ?? '',
    address: listing.address ?? '',
    latitude: listing.latitude ? String(listing.latitude) : '',
    longitude: listing.longitude ? String(listing.longitude) : '',
    availabilityStatus: listing.availabilityStatus,
    availableFrom: listing.availableFrom
      ? new Date(listing.availableFrom).toISOString().slice(0, 10)
      : '',
    landlordName: listing.landlord?.name ?? '',
    landlordPhone: listing.landlord?.phone ?? '',
    landlordEmail: listing.landlord?.email ?? '',
    amenities: [...listing.amenities],
    imageUrls: [...listing.imageUrls],
    videoUrls: [...listing.videoUrls],
    pendingFiles: [],
    pendingVideos: [],
  };

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <Link
          href="/dashboard"
          className="text-[12px] font-semibold text-emerald-700 transition-colors hover:text-emerald-900"
        >
          ← Back to the workspace
        </Link>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Edit the listing
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          {listing.title}
          {listing.reference ? ` · ${listing.reference}` : ''}
        </p>
      </header>

      <PropertyVerificationForm propertyId={listing.id} />

      <PropertyForm
        mode="edit"
        agencyId={agency.id}
        initialValues={values}
        onSubmit={async (formValues) => {
          const response = await fetch(`/api/properties/${listing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ input: formValues }),
          });

          const body = (await response.json().catch(() => ({}))) as { error?: string };

          if (!response.ok) {
            throw new Error(body.error ?? 'The listing could not be saved.');
          }

          // The photographs are uploaded after the details are saved, because
          // a file has to be attached to a listing that already exists.
          const pendingFiles = (formValues.pendingFiles ?? []) as File[];
          const pendingVideos = (formValues.pendingVideos ?? []) as File[];

          if (pendingFiles.length > 0 || pendingVideos.length > 0) {
            const { uploadMedia } = await import('@/lib/media/upload');

            for (const file of pendingFiles) {
              await uploadMedia(listing.id, file, 'image');
            }

            for (const file of pendingVideos) {
              await uploadMedia(listing.id, file, 'video');
            }
          }
        }}
      />
    </div>
  );
}
