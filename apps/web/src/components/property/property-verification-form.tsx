'use client';

import * as React from 'react';

import { Button } from '@/components/ui/button';

export function PropertyVerificationForm({ propertyId }: { propertyId: string }) {
  const [evidence, setEvidence] = React.useState('');
  const [inspectionRequired, setInspectionRequired] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    const evidenceReferences = evidence
      .split('\n')
      .map((entry) => entry.trim())
      .filter(Boolean);

    try {
      const response = await fetch('/api/trust/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, evidenceReferences, inspectionRequired }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? 'Verification could not be submitted.');
      setMessage('Verification submitted for platform review.');
      setEvidence('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Verification could not be submitted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mb-6 rounded-2xl border border-ink-200 bg-white p-5">
      <h2 className="font-display text-h5 font-bold text-ink-900">Property verification</h2>
      <p className="mt-1 text-[13px] text-ink-500">
        Submit evidence references privately for super-admin review. A subscription does not verify
        the property.
      </p>
      <label className="mt-4 block text-[13px] font-semibold text-ink-800">
        Evidence storage references
        <textarea
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          rows={3}
          placeholder={'One reference per line'}
          className="mt-1.5 w-full rounded-lg border border-ink-200 px-3 py-2 text-[13px]"
        />
      </label>
      <label className="mt-3 flex items-center gap-2 text-[13px] text-ink-700">
        <input
          type="checkbox"
          checked={inspectionRequired}
          onChange={(event) => setInspectionRequired(event.target.checked)}
        />
        Request a physical inspection
      </label>
      {message ? <p className="mt-3 text-[13px] font-medium text-ink-600">{message}</p> : null}
      <Button type="submit" size="sm" className="mt-4" loading={busy} loadingText="Submitting">
        Submit for verification
      </Button>
    </form>
  );
}
