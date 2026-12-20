import {
  ArrowUpRight,
  Bath,
  BedDouble,
  Building2,
  Heart,
  MapPin,
  Ruler,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { ProgressiveImage } from '@/components/property/progressive-image';
import { cn } from '@/lib/utils';
import { optimizedImageUrl } from '@/lib/media/urls';

/**
 * Property card — the listing summary.
 *
 * Presentational only: it takes plain props so it renders on the server and
 * is reused by the mobile screen and the agency dashboard alike.
 *
 * Layout rules:
 *   • The price is the loudest element on the card, because that is what a
 *     tenant or buyer scans for.
 *   • Exactly one badge sits on the image — the verification state. Every
 *     other detail lives in the body.
 *   • The agency is named on the card. Trust travels with the listing.
 *
 * The photo is served through `next/image`, so the browser downloads a
 * correctly sized, modern-format derivative instead of the full-size file.
 */
export interface PropertyCardProps {
  /** Links the card to the listing. Omit to render a non-interactive card. */
  href?: string;
  title: string;
  location: string;
  /** Already formatted, e.g. "UGX 1,200,000". */
  price: string;
  /** A short qualifier next to the price, e.g. "per month". */
  priceSuffix?: string;
  propertyType: string;
  bedrooms?: number;
  bathrooms?: number;
  /** Floor area in square metres. */
  area?: number;
  amenities?: string[];
  imageUrl?: string;
  /** Actual small image file uploaded with the property, when available. */
  imagePlaceholderUrl?: string;
  /** Describes the photo for screen readers. */
  imageAlt?: string;
  /** The agency publishing the listing. */
  agency?: { name: string; verified?: boolean; slug?: string; avatarUrl?: string };
  /** Relative time, e.g. "2 days ago". */
  listedAt?: string;
  /** Adds the "Verified" badge. */
  isVerified?: boolean;
  /** Marks a newly published listing. */
  isNew?: boolean;
  /** Adds a favourite button. */
  favourite?: boolean;
  onFavourite?: () => void;
  /** Layout variant. `row` is used in dashboard tables on wide screens. */
  variant?: 'grid' | 'row';
  className?: string;
}

function Spec({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-600">
      <Icon className="size-4 text-ink-400" aria-hidden />
      {children}
    </span>
  );
}

/**
 * The card shell.
 *
 * A card that links somewhere wraps its content in a single anchor, which
 * means one tab stop and one accessible name for the whole card instead of a
 * pile of small links. The favourite button is deliberately kept *outside*
 * that anchor — a button nested inside a link is invalid and breaks keyboard
 * use.
 */
function CardShell({
  href,
  label,
  overlay,
  className,
  children,
}: {
  href?: string;
  label?: string;
  /** Rendered outside the link — for buttons that must not be nested in it. */
  overlay?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const classes = cn(
    'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm',
    'transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg',
    href && 'focus-within:border-emerald-300',
    className,
  );

  if (!href) {
    return (
      <article className={classes}>
        {children}
        {overlay}
      </article>
    );
  }

  return (
    <article className={classes}>
      <Link
        href={href}
        aria-label={label}
        className="flex h-full flex-col focus:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
      >
        {children}
      </Link>
      {overlay}
    </article>
  );
}

export function PropertyCard({
  href,
  title,
  location,
  price,
  priceSuffix,
  propertyType,
  bedrooms,
  bathrooms,
  area,
  amenities = [],
  imageUrl,
  imagePlaceholderUrl,
  imageAlt,
  agency,
  listedAt,
  isVerified = false,
  isNew = false,
  favourite = false,
  onFavourite,
  variant = 'grid',
  className,
}: PropertyCardProps) {
  if (variant === 'row') {
    return (
      <article
        className={cn(
          'group flex flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm',
          'transition-all duration-200 ease-standard hover:border-emerald-200 hover:shadow-md',
          'sm:flex-row',
          className,
        )}
      >
        <div className="relative aspect-[16/10] w-full shrink-0 bg-ink-100 sm:w-56">
          {imageUrl ? (
            <ProgressiveImage
              src={imageUrl}
              placeholderSrc={imagePlaceholderUrl ?? optimizedImageUrl(imageUrl, 64)}
              alt={imageAlt ?? ''}
              fill
              sizes="(max-width: 640px) 100vw, 224px"
              imageClassName="transition-transform duration-500 ease-standard group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-ink-400">
              <Building2 className="size-8" aria-hidden />
            </div>
          )}
          {isVerified ? (
            <span className="absolute left-3 top-3">
              <VerifiedPill />
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-5">
          <div className="flex items-start justify-between gap-4">
            <h3 className="font-display text-h5 font-bold leading-snug text-ink-900">{title}</h3>
            <p className="shrink-0 text-right font-display text-h5 font-extrabold tabular-nums text-emerald-900">
              {price}
              {priceSuffix ? (
                <span className="ml-1 text-[13px] font-semibold text-ink-500">{priceSuffix}</span>
              ) : null}
            </p>
          </div>

          <p className="flex items-center gap-1.5 text-[13px] text-ink-500">
            <MapPin className="size-3.5 text-ink-400" aria-hidden />
            {location}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {bedrooms !== undefined ? (
              <Spec icon={BedDouble}>
                {bedrooms} {bedrooms === 1 ? 'bed' : 'beds'}
              </Spec>
            ) : null}
            {bathrooms !== undefined ? (
              <Spec icon={Bath}>
                {bathrooms} {bathrooms === 1 ? 'bath' : 'baths'}
              </Spec>
            ) : null}
            {area !== undefined ? <Spec icon={Ruler}>{area} m²</Spec> : null}
          </div>

          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant="soft" size="sm">
              {propertyType}
            </Badge>
            {amenities.slice(0, 2).map((amenity) => (
              <Badge key={amenity} variant="outline" size="sm">
                {amenity}
              </Badge>
            ))}
          </div>
        </div>
      </article>
    );
  }

  return (
    <CardShell
      href={href}
      label={`View ${title}`}
      className={className}
      overlay={
        onFavourite ? (
          <button
            type="button"
            onClick={onFavourite}
            aria-label={favourite ? 'Remove from saved' : 'Save this property'}
            aria-pressed={favourite}
            className={cn(
              'absolute right-3 top-3 flex size-9 items-center justify-center rounded-full',
              'border border-white/60 bg-white/90 backdrop-blur transition-colors',
              'hover:bg-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
              favourite ? 'text-danger' : 'text-ink-500 hover:text-danger',
            )}
          >
            <Heart className={cn('size-[18px]', favourite && 'fill-current')} aria-hidden />
          </button>
        ) : null
      }
    >
      {/* Media */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-ink-100">
        {imageUrl ? (
          <ProgressiveImage
            src={imageUrl}
            placeholderSrc={imagePlaceholderUrl ?? optimizedImageUrl(imageUrl, 64)}
            alt={imageAlt ?? ''}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            imageClassName="transition-transform duration-700 ease-standard group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-50 to-ink-100 text-ink-400">
            <Building2 className="size-9" aria-hidden />
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em]">
              Photo pending
            </span>
          </div>
        )}

        {/* Bottom scrim keeps badges legible over bright photos. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-emerald-950/35 to-transparent"
          aria-hidden
        />

        <div className="absolute left-3 top-3 flex items-center gap-2">
          {isVerified ? <VerifiedPill /> : null}
          {isNew ? (
            <Badge variant="gold" size="sm">
              New
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-h5 font-bold leading-snug text-ink-900">{title}</h3>
        </div>

        <p className="flex items-center gap-1.5 text-[13px] text-ink-500">
          <MapPin className="size-3.5 shrink-0 text-ink-400" aria-hidden />
          <span className="truncate">{location}</span>
        </p>

        <div>
          <p className="font-display text-h4 font-extrabold tabular-nums leading-none text-emerald-900">
            {price}
          </p>
          {priceSuffix ? (
            <p className="mt-1 text-[13px] font-medium text-ink-500">{priceSuffix}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink-100 pt-3.5">
          {bedrooms !== undefined ? (
            <Spec icon={BedDouble}>
              {bedrooms} {bedrooms === 1 ? 'bed' : 'beds'}
            </Spec>
          ) : null}
          {bathrooms !== undefined ? (
            <Spec icon={Bath}>
              {bathrooms} {bathrooms === 1 ? 'bath' : 'baths'}
            </Spec>
          ) : null}
          {area !== undefined ? <Spec icon={Ruler}>{area} m²</Spec> : null}
        </div>

        {amenities.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {amenities.slice(0, 3).map((amenity) => (
              <li key={amenity}>
                <Badge variant="outline" size="sm">
                  {amenity}
                </Badge>
              </li>
            ))}
            {amenities.length > 3 ? (
              <li>
                <Badge variant="neutral" size="sm">
                  +{amenities.length - 3} more
                </Badge>
              </li>
            ) : null}
          </ul>
        ) : null}

        {agency ? (
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink-100 pt-3.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[10px] font-bold uppercase text-emerald-800">
                {agency.name.slice(0, 2)}
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[13px] font-semibold text-ink-700">
                  {agency.name}
                </span>
                {agency.verified ? (
                  <ShieldCheck
                    className="size-3.5 shrink-0 text-green-600"
                    aria-label="Verified agency"
                  />
                ) : null}
              </span>
            </span>
            {listedAt ? (
              <span className="shrink-0 text-[12px] text-ink-400">{listedAt}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </CardShell>
  );
}

/**
 * The verification pill. Used on the media and anywhere a verified party
 * needs to be recognised.
 */
export function VerifiedPill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-emerald-900/92 px-2.5 py-1',
        'text-[10px] font-bold uppercase tracking-[0.08em] text-white backdrop-blur',
        className,
      )}
    >
      <ShieldCheck className="size-3" aria-hidden />
      Verified
    </span>
  );
}

/**
 * A compact, non-interactive listing row used inside tables and lists.
 */
export function PropertyListRow({
  title,
  location,
  price,
  imageUrl,
  meta,
  actionLabel = 'View',
}: {
  title: string;
  location: string;
  price: string;
  imageUrl?: string;
  meta?: React.ReactNode;
  actionLabel?: string;
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-ink-100">
        {imageUrl ? (
          <Image src={imageUrl} alt="" fill sizes="56px" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-ink-400">
            <Building2 className="size-5" aria-hidden />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-ink-900">{title}</p>
        <p className="truncate text-[12px] text-ink-500">{location}</p>
      </div>
      {meta}
      <p className="shrink-0 text-[13px] font-bold tabular-nums text-ink-900">{price}</p>
      <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-emerald-700">
        {actionLabel}
        <ArrowUpRight className="size-3.5" aria-hidden />
      </span>
    </div>
  );
}
