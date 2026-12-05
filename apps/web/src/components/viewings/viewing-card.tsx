import { CalendarDays, Clock, MapPin, TicketCheck, User } from 'lucide-react';
import { formatDateTime } from '@webinfo-net/shared';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { ViewingStatusBadge } from '@/components/viewings/viewing-status-badge';
import type { ViewingSummary } from '@/lib/data/types';

/**
 * A viewing, as a card.
 *
 * The card is the same on the customer's side and on the agent's — the two
 * differ in what they are allowed to do with it, not in what they need to
 * read.
 */
export interface ViewingCardProps {
  viewing: ViewingSummary;
  /** Where the card links to. */
  href?: string;
  /** Shows who is hosting the viewing. */
  showAgent?: boolean;
}

export function ViewingCard({ viewing, href, showAgent = true }: ViewingCardProps) {
  const title = viewing.property?.title ?? 'Property viewing';
  const detail = (
    <>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-[15px] font-bold text-ink-900">{title}</h3>
        <ViewingStatusBadge status={viewing.status} />
      </div>

      <ul className="mt-3 flex flex-col gap-1.5 text-[12px] text-ink-600">
        <li className="flex items-center gap-2">
          <CalendarDays className="size-3.5 shrink-0 text-ink-400" aria-hidden />
          {formatDateTime(viewing.scheduledFor)}
        </li>
        <li className="flex items-center gap-2">
          <Clock className="size-3.5 shrink-0 text-ink-400" aria-hidden />
          {viewing.slot.charAt(0).toUpperCase() + viewing.slot.slice(1)} ·{' '}
          {new Intl.DateTimeFormat('en-UG', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Africa/Kampala',
          }).format(viewing.scheduledFor)}
        </li>
        {viewing.property?.district ? (
          <li className="flex items-center gap-2">
            <MapPin className="size-3.5 shrink-0 text-ink-400" aria-hidden />
            {viewing.property.district}
          </li>
        ) : null}
        {showAgent && viewing.agent ? (
          <li className="flex items-center gap-2">
            <User className="size-3.5 shrink-0 text-ink-400" aria-hidden />
            {viewing.agent.fullName}
          </li>
        ) : null}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {viewing.creditState === 'reserved' ? (
          <Badge variant="soft" size="sm">
            <TicketCheck className="size-3" aria-hidden />
            Credit reserved
          </Badge>
        ) : null}
        {viewing.creditState === 'consumed' ? (
          <Badge variant="neutral" size="sm">
            <TicketCheck className="size-3" aria-hidden />
            Credit spent
          </Badge>
        ) : null}
        {viewing.feedback ? (
          <Badge variant="outline" size="sm">
            {viewing.feedback.rating}/5
          </Badge>
        ) : null}
      </div>
    </>
  );

  if (!href) {
    return (
      <div className="rounded-xl border border-ink-200 bg-white p-4">{detail}</div>
    );
  }

  return (
    <Link
      href={href}
      className="block rounded-xl border border-ink-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
    >
      {detail}
    </Link>
  );
}
