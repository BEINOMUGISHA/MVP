'use client';

import {
  AMENITIES,
  AMENITY_LABELS,
  AVAILABILITY_STATUSES,
  AVAILABILITY_LABELS,
  CURRENCIES,
  CURRENCY_LABELS,
  DISTRICTS,
  FURNISHING_LEVELS,
  FURNISHING_LABELS,
  NEGOTIABILITY_OPTIONS,
  NEGOTIABILITY_LABELS,
  PAYMENT_PERIODS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
} from '@webinfo-net/shared';
import { createPropertySchema } from '@webinfo-net/validation';
import { AlertCircle, Check, ImagePlus, Loader2, Trash2, Upload, Video } from 'lucide-react';
import * as React from 'react';

import { SelectField, TextAreaField, TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The property registration form.
 *
 * Every field the platform stores is here, grouped the way an agent fills a
 * listing sheet in: what the property is, what it costs, where it is, how
 * big it is, what comes with it, who owns it and what it looks like.
 *
 * The form validates through the same Zod schema the backend uses, so the
 * agent is told what is wrong before the request is made, and the backend
 * still checks everything for itself.
 */

/** The values the form holds. */
export interface PropertyFormValues {
  title: string;
  reference: string;
  description: string;
  propertyType: string;
  transactionType: string;
  price: string;
  rentAmount: string;
  viewingFee: string;
  currency: string;
  paymentPeriod: string;
  negotiability: string;
  bedrooms: string;
  bathrooms: string;
  sizeSqm: string;
  plotSizeSqm: string;
  parkingSpaces: string;
  furnishing: string;
  district: string;
  city: string;
  area: string;
  address: string;
  latitude: string;
  longitude: string;
  availabilityStatus: string;
  availableFrom: string;
  landlordName: string;
  landlordPhone: string;
  landlordEmail: string;
  amenities: string[];
  imageUrls: string[];
  videoUrls: string[];
  /**
   * The files the agent chose but that have not been uploaded yet.
   *
   * A new listing has no id yet, so there is nothing to upload against. The
   * files are held here and uploaded once the listing exists.
   */
  pendingFiles: File[];
  /** The video files waiting to be uploaded. */
  pendingVideos: File[];
}

export interface PropertyFormProps {
  mode: 'create' | 'edit';
  /** The agency the listing belongs to. */
  agencyId: string;
  /** The values the form starts with. */
  initialValues?: Partial<PropertyFormValues>;
  /** Called with the validated listing. */
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  /** Called when the agent saves the listing as a draft. */
  onSaveDraft?: (values: Record<string, unknown>) => Promise<void>;
  className?: string;
}

/** The values a blank form starts with. */
export const EMPTY_PROPERTY_VALUES: PropertyFormValues = {
  title: '',
  reference: '',
  description: '',
  propertyType: 'house',
  transactionType: 'rent',
  price: '',
  rentAmount: '',
  viewingFee: '',
  currency: 'UGX',
  paymentPeriod: 'monthly',
  negotiability: 'negotiable',
  bedrooms: '3',
  bathrooms: '2',
  sizeSqm: '',
  plotSizeSqm: '',
  parkingSpaces: '1',
  furnishing: 'unfurnished',
  district: 'Kampala',
  city: '',
  area: '',
  address: '',
  latitude: '',
  longitude: '',
  availabilityStatus: 'available-now',
  availableFrom: '',
  landlordName: '',
  landlordPhone: '',
  landlordEmail: '',
  amenities: [],
  imageUrls: [],
  videoUrls: [],
  pendingFiles: [],
  pendingVideos: [],
};

/** A section of the form. */
function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 sm:p-6">
      <header>
        <h2 className="font-display text-h5 font-bold text-ink-900">{title}</h2>
        {description ? <p className="mt-1 text-[13px] text-ink-500">{description}</p> : null}
      </header>
      {children}
    </section>
  );
}

/** A checkbox in the amenities grid. */
function AmenityChip({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors',
        checked
          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
          : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-200 hover:bg-emerald-50/40',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 rounded border-ink-300 text-emerald-700 focus:ring-emerald-600/30"
      />
      {label}
    </label>
  );
}

export function PropertyForm({
  mode,
  agencyId,
  initialValues,
  onSubmit,
  onSaveDraft,
  className,
}: PropertyFormProps) {
  const [values, setValues] = React.useState<PropertyFormValues>({
    ...EMPTY_PROPERTY_VALUES,
    ...initialValues,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  /** Write a field. */
  function set<K extends keyof PropertyFormValues>(key: K, value: PropertyFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key as string]) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  function toggleAmenity(amenity: string, checked: boolean) {
    setValues((current) => ({
      ...current,
      amenities: checked
        ? [...current.amenities, amenity]
        : current.amenities.filter((item) => item !== amenity),
    }));
  }

  /**
   * Turn the form values into the shape the schema expects.
   *
   * Numbers are parsed here rather than in the inputs, so an empty field
   * becomes "not given" instead of zero — a listing with no plot size must not
   * claim to have a plot of zero square metres.
   */
  function toPayload() {
    const numberOrUndefined = (value: string) => {
      if (value.trim() === '') return undefined;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : undefined;
    };

    const isRental = values.transactionType === 'rent' || values.transactionType === 'lease';

    return {
      agencyId,
      title: values.title,
      reference: values.reference.trim() || undefined,
      description: values.description,
      propertyType: values.propertyType,
      transactionType: values.transactionType,
      price: isRental ? undefined : numberOrUndefined(values.price),
      rentAmount: isRental ? numberOrUndefined(values.rentAmount) : undefined,
      viewingFee: numberOrUndefined(values.viewingFee),
      currency: values.currency,
      paymentPeriod: isRental ? values.paymentPeriod : undefined,
      negotiability: values.negotiability,
      bedrooms: numberOrUndefined(values.bedrooms) ?? 0,
      bathrooms: numberOrUndefined(values.bathrooms) ?? 0,
      sizeSqm: numberOrUndefined(values.sizeSqm),
      plotSizeSqm: numberOrUndefined(values.plotSizeSqm),
      parkingSpaces: numberOrUndefined(values.parkingSpaces) ?? 0,
      furnishing: values.furnishing,
      district: values.district,
      city: values.city.trim() || undefined,
      area: values.area.trim() || undefined,
      address: values.address.trim() || undefined,
      latitude: numberOrUndefined(values.latitude),
      longitude: numberOrUndefined(values.longitude),
      availabilityStatus: values.availabilityStatus,
      availableFrom:
        values.availabilityStatus === 'available-from' && values.availableFrom
          ? new Date(values.availableFrom).getTime()
          : undefined,
      landlord: values.landlordName.trim()
        ? {
            name: values.landlordName.trim(),
            phone: values.landlordPhone.trim(),
            email: values.landlordEmail.trim() || undefined,
          }
        : undefined,
      amenities: values.amenities,
      imageUrls: values.imageUrls,
      videoUrls: values.videoUrls,
      // The files themselves travel alongside the values, so the page can
      // upload them once the listing exists.
      pendingFiles: values.pendingFiles,
      pendingVideos: values.pendingVideos,
    };
  }

  /** Validate and hand the values over. */
  async function submit(status?: 'draft') {
    setFormError(null);

    const payload = toPayload();

    const parsed = createPropertySchema.safeParse(payload);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      setFormError('Some details still need attention. The fields are marked below.');
      return;
    }

    setSubmitting(true);
    try {
      // The parsed values carry everything the backend stores. The files
      // waiting to be uploaded are added back, because they are not part of
      // the listing itself.
      const withFiles = {
        ...parsed.data,
        pendingFiles: values.pendingFiles,
        pendingVideos: values.pendingVideos,
      };

      if (status === 'draft' && onSaveDraft) {
        await onSaveDraft(withFiles);
      } else {
        await onSubmit(withFiles);
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The listing could not be saved.');
    } finally {
      setSubmitting(false);
    }
  }

  const isRental = values.transactionType === 'rent' || values.transactionType === 'lease';

  return (
    <form
      className={cn('flex flex-col gap-5', className)}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      noValidate
    >
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {formError}
        </div>
      ) : null}

      <Section
        title="The listing"
        description="How the property appears in the search results and on the listing page."
      >
        <TextField
          id="property-title"
          label="Property title"
          required
          value={values.title}
          error={errors.title}
          placeholder="3 Bedroom House for Rent in Ntinda"
          onChange={(event) => set('title', event.target.value)}
        />

        <TextField
          id="property-reference"
          label="Property reference"
          hint="Leave this blank and the platform will issue one in your agency's series."
          error={errors.reference}
          placeholder="WIN-KLA-00421"
          value={values.reference}
          onChange={(event) => set('reference', event.target.value)}
        />

        <TextAreaField
          id="property-description"
          label="Description"
          required
          rows={6}
          error={errors.description}
          hint="Describe the property, the compound and the neighbourhood. At least 20 characters."
          placeholder="A well-kept family house on a quiet road, five minutes from the shopping complex. The compound is fully fenced with a locked gate, and there is water from the municipal mains plus a borehole for backup."
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="property-type"
            label="Property category"
            required
            error={errors.propertyType}
            value={values.propertyType}
            onChange={(event) => set('propertyType', event.target.value)}
            options={PROPERTY_TYPES.map((type) => ({
              value: type,
              label: PROPERTY_TYPE_LABELS[type],
            }))}
          />

          <SelectField
            id="property-transaction"
            label="Rental or sale"
            required
            error={errors.transactionType}
            value={values.transactionType}
            onChange={(event) => set('transactionType', event.target.value)}
            options={[
              { value: 'rent', label: 'For rent' },
              { value: 'sale', label: 'For sale' },
              { value: 'sale-or-rent', label: 'For sale or rent' },
              { value: 'lease', label: 'For lease' },
            ]}
          />
        </div>
      </Section>

      <Section title="Price and terms" description="What the property costs and on what terms.">
        <div className="grid gap-4 sm:grid-cols-3">
          {!isRental ? (
            <TextField
              id="property-price"
              label="Sale price"
              required
              type="number"
              min={0}
              step={100000}
              error={errors.price}
              value={values.price}
              onChange={(event) => set('price', event.target.value)}
            />
          ) : (
            <TextField
              id="property-rent"
              label="Rent"
              required
              type="number"
              min={0}
              step={50000}
              error={errors.rentAmount}
              value={values.rentAmount}
              onChange={(event) => set('rentAmount', event.target.value)}
            />
          )}

          <SelectField
            id="property-currency"
            label="Currency"
            required
            error={errors.currency}
            value={values.currency}
            onChange={(event) => set('currency', event.target.value)}
            options={CURRENCIES.map((currency) => ({
              value: currency,
              label: `${currency} — ${CURRENCY_LABELS[currency]}`,
            }))}
          />

          <TextField
            id="property-viewing-fee"
            label="Viewing fee"
            hint="Leave empty for a free viewing. A fee is paid by the customer by mobile money, and the address opens when it clears."
            type="number"
            min={0}
            step={5000}
            error={errors.viewingFee}
            value={values.viewingFee}
            onChange={(event) => set('viewingFee', event.target.value)}
          />

          {isRental ? (
            <SelectField
              id="property-period"
              label="Payment period"
              required
              error={errors.paymentPeriod}
              value={values.paymentPeriod}
              onChange={(event) => set('paymentPeriod', event.target.value)}
              options={PAYMENT_PERIODS.map((period) => ({
                value: period,
                label: period.replace('-', ' '),
              }))}
            />
          ) : (
            <SelectField
              id="property-negotiability"
              label="Negotiability"
              required
              error={errors.negotiability}
              value={values.negotiability}
              onChange={(event) => set('negotiability', event.target.value)}
              options={NEGOTIABILITY_OPTIONS.map((option) => ({
                value: option,
                label: NEGOTIABILITY_LABELS[option],
              }))}
            />
          )}
        </div>

        {isRental ? (
          <SelectField
            id="property-negotiability-rent"
            label="Negotiability"
            required
            className="sm:max-w-xs"
            error={errors.negotiability}
            value={values.negotiability}
            onChange={(event) => set('negotiability', event.target.value)}
            options={NEGOTIABILITY_OPTIONS.map((option) => ({
              value: option,
              label: NEGOTIABILITY_LABELS[option],
            }))}
          />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="property-availability"
            label="Availability"
            required
            error={errors.availabilityStatus}
            value={values.availabilityStatus}
            onChange={(event) => set('availabilityStatus', event.target.value)}
            options={AVAILABILITY_STATUSES.map((status) => ({
              value: status,
              label: AVAILABILITY_LABELS[status],
            }))}
          />

          {values.availabilityStatus === 'available-from' ? (
            <TextField
              id="property-available-from"
              label="Available from"
              required
              type="date"
              error={errors.availableFrom}
              value={values.availableFrom}
              onChange={(event) => set('availableFrom', event.target.value)}
            />
          ) : null}
        </div>
      </Section>

      <Section title="Location" description="Where the property is, precisely enough to find it.">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="property-district"
            label="District"
            required
            error={errors.district}
            value={values.district}
            onChange={(event) => set('district', event.target.value)}
            options={DISTRICTS.map((district) => ({ value: district, label: district }))}
          />

          <TextField
            id="property-city"
            label="City"
            error={errors.city}
            placeholder="Kampala"
            value={values.city}
            onChange={(event) => set('city', event.target.value)}
          />

          <TextField
            id="property-area"
            label="Neighbourhood"
            error={errors.area}
            placeholder="Ntinda"
            value={values.area}
            onChange={(event) => set('area', event.target.value)}
          />
        </div>

        <TextField
          id="property-address"
          label="Address"
          error={errors.address}
          placeholder="Plot 42, off Ntinda Road"
          value={values.address}
          onChange={(event) => set('address', event.target.value)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="property-latitude"
            label="GPS latitude"
            type="number"
            step="0.000001"
            error={errors.latitude}
            hint="Between -90 and 90"
            placeholder="0.3476"
            value={values.latitude}
            onChange={(event) => set('latitude', event.target.value)}
          />

          <TextField
            id="property-longitude"
            label="GPS longitude"
            type="number"
            step="0.000001"
            error={errors.longitude}
            hint="Between -180 and 180"
            placeholder="32.6031"
            value={values.longitude}
            onChange={(event) => set('longitude', event.target.value)}
          />
        </div>
      </Section>

      <Section title="Size and condition" description="The measurements and the fittings.">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="property-bedrooms"
            label="Bedrooms"
            type="number"
            min={0}
            max={20}
            error={errors.bedrooms}
            value={values.bedrooms}
            onChange={(event) => set('bedrooms', event.target.value)}
          />

          <TextField
            id="property-bathrooms"
            label="Bathrooms"
            type="number"
            min={0}
            max={20}
            error={errors.bathrooms}
            value={values.bathrooms}
            onChange={(event) => set('bathrooms', event.target.value)}
          />

          <TextField
            id="property-parking"
            label="Parking spaces"
            type="number"
            min={0}
            max={500}
            error={errors.parkingSpaces}
            value={values.parkingSpaces}
            onChange={(event) => set('parkingSpaces', event.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="property-size"
            label="Size (m²)"
            type="number"
            min={0}
            step="0.5"
            error={errors.sizeSqm}
            placeholder="180"
            value={values.sizeSqm}
            onChange={(event) => set('sizeSqm', event.target.value)}
          />

          <TextField
            id="property-plot-size"
            label="Plot size (m²)"
            type="number"
            min={0}
            step="0.5"
            error={errors.plotSizeSqm}
            value={values.plotSizeSqm}
            onChange={(event) => set('plotSizeSqm', event.target.value)}
          />

          <SelectField
            id="property-furnishing"
            label="Furnishing"
            required
            error={errors.furnishing}
            value={values.furnishing}
            onChange={(event) => set('furnishing', event.target.value)}
            options={FURNISHING_LEVELS.map((level) => ({
              value: level,
              label: FURNISHING_LABELS[level],
            }))}
          />
        </div>
      </Section>

      <Section
        title="Amenities"
        description="What comes with the property. Visitors filter on these."
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {AMENITIES.map((amenity) => (
            <AmenityChip
              key={amenity}
              checked={values.amenities.includes(amenity)}
              label={AMENITY_LABELS[amenity]}
              onChange={(checked) => toggleAmenity(amenity, checked)}
            />
          ))}
        </div>
      </Section>

      <Section
        title="Landlord"
        description="The owner of the property. Leave it blank when the agency manages it on the owner's behalf."
      >
        <TextField
          id="property-landlord-name"
          label="Landlord name"
          error={errors.landlordName}
          value={values.landlordName}
          onChange={(event) => set('landlordName', event.target.value)}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="property-landlord-phone"
            label="Landlord phone"
            error={errors.landlordPhone}
            placeholder="0772 123 456"
            value={values.landlordPhone}
            onChange={(event) => set('landlordPhone', event.target.value)}
          />

          <TextField
            id="property-landlord-email"
            label="Landlord email"
            type="email"
            error={errors.landlordEmail}
            value={values.landlordEmail}
            onChange={(event) => set('landlordEmail', event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Photographs and video"
        description="The first photograph is the one visitors see in the search results."
      >
        <MediaManager
          imageUrls={values.imageUrls}
          videoUrls={values.videoUrls}
          pendingFiles={values.pendingFiles}
          pendingVideos={values.pendingVideos}
          onImagesChange={(urls) => set('imageUrls', urls)}
          onVideosChange={(urls) => set('videoUrls', urls)}
          onFilesChange={(files) => set('pendingFiles', files)}
          onVideosPendingChange={(files) => set('pendingVideos', files)}
          error={errors.imageUrls ?? errors.videoUrls}
        />{' '}
      </Section>

      <div className="sticky bottom-0 flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white/95 p-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[12px] text-ink-500">
          {mode === 'create'
            ? 'The listing is created as a draft. It goes live once it is reviewed.'
            : 'Changes are saved against the live listing.'}
        </p>

        <div className="flex flex-col gap-2 sm:flex-row">
          {onSaveDraft ? (
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => void submit('draft')}
            >
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Save as draft
            </Button>
          ) : null}

          <Button type="submit" variant="action" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            {mode === 'create' ? 'Create listing' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}

/**
 * The photograph and video manager.
 *
 * Photographs are compressed in the browser before they are uploaded, so a
 * six-megabyte camera file does not become a six-megabyte storage object.
 */
function MediaManager({
  imageUrls,
  videoUrls,
  pendingFiles,
  pendingVideos,
  onImagesChange,
  onVideosChange,
  onFilesChange,
  onVideosPendingChange,
  error,
}: {
  imageUrls: string[];
  videoUrls: string[];
  pendingFiles: File[];
  pendingVideos: File[];
  onImagesChange: (urls: string[]) => void;
  onVideosChange: (urls: string[]) => void;
  onFilesChange: (files: File[]) => void;
  onVideosPendingChange: (files: File[]) => void;
  error?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  // The photographs the agent has chosen but which have not been uploaded
  // yet. They are previewed from the compressed files themselves, so what the
  // agent sees is what will be stored.
  const [previews, setPreviews] = React.useState<string[]>([]);

  /** Remove a photograph that has not been uploaded yet. */
  function removePending(index: number) {
    setPreviews((current) => current.filter((_, position) => position !== index));
    onFilesChange(pendingFiles.filter((_, position) => position !== index));
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-[12px] font-medium text-danger">
          {error}
        </p>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {imageUrls.map((url, index) => (
          <li key={url} className="group relative overflow-hidden rounded-xl border border-ink-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`Photograph ${index + 1}`}
              className="aspect-[4/3] w-full object-cover"
            />
            {index === 0 ? (
              <span className="absolute left-2 top-2 rounded-full bg-emerald-900/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Cover
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => onImagesChange(imageUrls.filter((item) => item !== url))}
              aria-label={`Remove photograph ${index + 1}`}
              className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-white/90 text-danger opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-danger/40"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}

        {previews.map((preview, index) => (
          <li
            key={preview}
            className="group relative overflow-hidden rounded-xl border border-dashed border-emerald-300"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className="aspect-[4/3] w-full object-cover opacity-80" />
            <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
              New
            </span>
            <button
              type="button"
              onClick={() => removePending(index)}
              aria-label={`Remove photograph ${index + 1}`}
              className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-white/90 text-danger opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-danger/40"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-ink-200 bg-white px-4 py-2.5 text-[13px] font-semibold text-ink-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-within:ring-[3px] focus-within:ring-emerald-600/25">
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="size-4" aria-hidden />
          )}
          Add photographs
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              if (files.length === 0) return;

              setBusy(true);
              setNotice('Compressing photographs…');

              void (async () => {
                try {
                  const { compressImage } = await import('@/lib/media/image');
                  const compressed = await Promise.all(files.map((file) => compressImage(file)));

                  setPreviews((current) => [
                    ...current,
                    ...compressed.map((item) => URL.createObjectURL(item.file)),
                  ]);
                  onFilesChange([...pendingFiles, ...compressed.map((item) => item.file)]);

                  const saved = compressed.reduce(
                    (total, item) => total + (item.originalBytes - item.compressedBytes),
                    0,
                  );

                  setNotice(
                    `${compressed.length} photograph${compressed.length === 1 ? '' : 's'} ready` +
                      (saved > 0 ? ` — ${Math.round(saved / 1024 / 1024)} MB saved.` : '.'),
                  );
                } catch {
                  setNotice('Those photographs could not be processed.');
                } finally {
                  setBusy(false);
                }
              })();
            }}
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-ink-200 bg-white px-4 py-2.5 text-[13px] font-semibold text-ink-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50 focus-within:ring-[3px] focus-within:ring-emerald-600/25">
          <Video className="size-4" aria-hidden />
          Add a video tour
          <input
            type="file"
            accept="video/mp4,video/webm"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              onVideosPendingChange([...pendingVideos, file]);
              setNotice('Video ready to upload.');
            }}
          />
        </label>

        {notice ? <p className="text-[12px] text-ink-500">{notice}</p> : null}
      </div>

      {/* The video tours already on the listing. */}
      {videoUrls.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {videoUrls.map((url, index) => (
            <li
              key={url}
              className="flex items-center justify-between gap-3 rounded-lg border border-ink-200 px-3 py-2"
            >
              <span className="truncate text-[12px] font-medium text-ink-700">
                Video tour {index + 1}
              </span>
              <button
                type="button"
                onClick={() => onVideosChange(videoUrls.filter((item) => item !== url))}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-danger transition-colors hover:text-danger/80"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {imageUrls.length === 0 && previews.length === 0 ? (
        <p className="flex items-center gap-2 rounded-lg bg-ink-50 px-3 py-2.5 text-[12px] text-ink-500">
          <ImagePlus className="size-4" aria-hidden />A listing with photographs gets far more
          enquiries. Add at least three.
        </p>
      ) : null}
    </div>
  );
}
