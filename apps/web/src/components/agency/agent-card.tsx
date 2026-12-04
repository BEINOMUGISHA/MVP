import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

/**
 * An agent in the directory.
 *
 * Agents are people, so the card leads with the person's name and the agency
 * they work for. The agency name links to the agency profile, which is the
 * most useful next step for a visitor who likes the agent but wants to see
 * the whole portfolio.
 */
export interface AgentCardProps {
  name: string;
  slug?: string;
  id: string;
  title?: string;
  agencyName: string;
  agencySlug: string;
  agencyVerified: boolean;
  isVerified: boolean;
  email: string;
  phone: string;
  district?: string;
  listingCount: number;
  className?: string;
}

/**
 * The initials shown in place of a photograph.
 */
function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AgentCard({
  name,
  slug,
  id,
  title,
  agencyName,
  agencySlug,
  agencyVerified,
  isVerified,
  email,
  phone,
  district,
  listingCount,
  className,
}: AgentCardProps) {
  const href = `/agents/${slug ?? id}`;

  return (
    <article
      className={cn(
        'group flex h-full flex-col gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 shadow-sm',
        'transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-[15px] font-bold text-white">
          {initialsOf(name)}
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-display text-h5 font-bold leading-snug text-ink-900">
            <Link
              href={href}
              className="truncate rounded transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
            >
              {name}
            </Link>
            {isVerified ? (
              <ShieldCheck className="size-4 shrink-0 text-green-600" aria-label="Verified agent" />
            ) : null}
          </h3>

          {title ? <p className="mt-0.5 text-[13px] text-ink-500">{title}</p> : null}

          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-600">
            <Link
              href={`/agencies/${agencySlug}`}
              className="truncate font-medium text-emerald-700 underline-offset-2 hover:underline"
            >
              {agencyName}
            </Link>
            {agencyVerified ? (
              <ShieldCheck
                className="size-3.5 shrink-0 text-green-600"
                aria-label="Verified agency"
              />
            ) : null}
          </p>
        </div>
      </div>

      {district ? (
        <p className="flex items-center gap-1.5 text-[12px] text-ink-500">
          <MapPin className="size-3.5 text-ink-400" aria-hidden />
          {district}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-100 pt-3.5 text-[12px] text-ink-600">
        <a
          href={`tel:${phone}`}
          className="flex items-center gap-1.5 rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
        >
          <Phone className="size-3.5 text-ink-400" aria-hidden />
          {phone}
        </a>
        <a
          href={`mailto:${email}`}
          className="flex items-center gap-1.5 rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
        >
          <Mail className="size-3.5 text-ink-400" aria-hidden />
          Email
        </a>
        <span className="ml-auto font-semibold">
          {listingCount} {listingCount === 1 ? 'listing' : 'listings'}
        </span>
      </div>
    </article>
  );
}
