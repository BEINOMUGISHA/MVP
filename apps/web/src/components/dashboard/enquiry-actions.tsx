'use client';

import { BellRing, CheckCheck, PhoneCall } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * What an agent does with an enquiry.
 *
 * The agent was told about the enquiry the moment it arrived — that part
 * happens on its own and needs no decision. Telling the landlord is the
 * decision: the agent knows whether the enquiry is worth pursuing, whether the
 * property is ready to be shown, and whether the landlord has heard about
 * something similar already. So the landlord is not told until the agent says
 * so, and the screen says plainly when that has happened.
 */
export interface EnquiryActionsProps {
  inquiryId: string;
  /** The landlord who owns the listing, when the listing has one on file. */
  landlordName?: string;
  /** When the landlord was told, if they have been. */
  landlordNotifiedAt?: number;
  /** Whether the enquiry has been closed. */
  isResolved: boolean;
  /** The landlord's number, for when there is no account to notify. */
  landlordPhone?: string;
}

/** What the backend answered. */
interface ActionResult {
  ok: boolean;
  error?: string;
  landlordName?: string;
}

export function EnquiryActions({
  inquiryId,
  landlordName,
  landlordNotifiedAt,
  isResolved,
  landlordPhone,
}: EnquiryActionsProps) {
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: 'error' | 'success'; text: string } | null>(
    null,
  );
  const [notified, setNotified] = React.useState<number | undefined>(landlordNotifiedAt);

  /**
   * Send an action to the backend.
   *
   * The enquiry is in the URL, so the client cannot tell one landlord about a
   * different enquiry.
   */
  async function send(body: Record<string, unknown>): Promise<ActionResult> {
    try {
      const response = await fetch(`/api/dashboard/enquiries/${encodeURIComponent(inquiryId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const result = (await response.json()) as ActionResult;

      if (!response.ok) {
        return { ok: false, error: result.error ?? 'That did not work. Please try again.' };
      }

      return result;
    } catch {
      return { ok: false, error: 'That did not work. Please try again.' };
    }
  }

  /** Tell the landlord that somebody is interested. */
  async function tellTheLandlord() {
    setBusy(true);
    setMessage(null);

    const result = await send({ action: 'notify-landlord' });

    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: result.error ?? 'The landlord could not be told. Please try again.',
      });
      setBusy(false);
      return;
    }

    setNotified(Date.now());
    setMessage({
      tone: 'success',
      text: `${result.landlordName ?? 'The landlord'} has been told. They will get a message in their account.`,
    });
    setBusy(false);
  }

  /** Close the enquiry. */
  async function closeIt() {
    setBusy(true);
    setMessage(null);

    const result = await send({ action: 'resolve' });

    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error ?? 'That did not work. Please try again.' });
      setBusy(false);
      return;
    }

    setMessage({ tone: 'success', text: 'The enquiry has been closed.' });
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {notified ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-800">
            <CheckCheck className="size-4" aria-hidden />
            {landlordName ?? 'The landlord'} has been told
          </span>
        ) : landlordName ? (
          <Button size="sm" variant="action" loading={busy} onClick={tellTheLandlord}>
            <BellRing aria-hidden />
            Tell the landlord
          </Button>
        ) : null}

        {landlordPhone ? (
          <a
            href={`tel:${landlordPhone}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-200 px-3 text-[13px] font-semibold text-ink-800 hover:border-emerald-300"
          >
            <PhoneCall className="size-4" aria-hidden />
            Call the landlord
          </a>
        ) : null}

        {!isResolved ? (
          <Button size="sm" variant="outline" loading={busy} onClick={closeIt}>
            <CheckCheck aria-hidden />
            Close the enquiry
          </Button>
        ) : null}
      </div>

      {message ? (
        <p
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-[13px]',
            message.tone === 'error'
              ? 'border-danger/30 bg-danger/5 text-danger'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800',
          )}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
