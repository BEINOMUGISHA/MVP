import { Building2, MapPin, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * An agency in the directory.
 *
 * The agency's verification state is the first thing a visitor should see,
 * because an unverified agency is still allowed to trade — the badge tells
 * the visitor which one they are looking at.
 */
export interface AgencyCardProps {
  name: string;
  slug: string;
  description?: string;
  coverUrl?: string;
  district?: string;
  address?: string;
  isVerified: boolean;
  listingCount: number;
  agentCount: number;
  className?: string;
}

export function AgencyCard({
  name,
  slug,
  description,
  coverUrl,
  district,
  address,
  isVerified,
  listingCount,
  agentCount,
  className,
}: AgencyCardProps) {
  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm',
        'transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg',
        className,
      )}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-ink-100">
        {coverUrl ? (
          <Image
            src={coverUrl}
            alt={`${name} office`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-standard group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-ink-400">
            <Building2 className="size-9" aria-hidden />
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-emerald-950/40 to-transparent"
          aria-hidden
        />

        <div className="absolute left-3 top-3 flex items-center gap-2">
          {isVerified ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-900/92 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white backdrop-blur">
              <ShieldCheck className="size-3" aria-hidden />
              Verified
            </span>
          ) : (
            <Badge variant="neutral" size="sm">
              Not yet verified
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-display text-h5 font-bold leading-snug text-ink-900">
          <Link
            href={`/agencies/${slug}`}
            className="rounded transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            {name}
          </Link>
        </h3>

        {address || district ? (
          <p className="flex items-center gap-1.5 text-[13px] text-ink-500">
            <MapPin className="size-3.5 shrink-0 text-ink-400" aria-hidden />
            <span className="truncate">{address ?? district}</span>
          </p>
        ) : null}

        {description ? (
          <p className="line-clamp-3 text-[13px] leading-relaxed text-ink-500">{description}</p>
        ) : null}

        <div className="mt-auto flex items-center gap-4 border-t border-ink-100 pt-3.5 text-[12px] font-semibold text-ink-600">
          <span>
            {listingCount} {listingCount === 1 ? 'listing' : 'listings'}
          </span>
          <span className="size-1 rounded-full bg-ink-300" aria-hidden />
          <span>
            {agentCount} {agentCount === 1 ? 'agent' : 'agents'}
          </span>
        </div>
      </div>
    </article>
  );
}
