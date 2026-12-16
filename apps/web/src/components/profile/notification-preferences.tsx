'use client';

import { useEffect, useState } from 'react';

export function NotificationPreferences() {
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void fetch('/api/profile/preferences')
      .then((response) => response.json())
      .then(
        (body: {
          profile?: {
            emailNotifications: boolean;
            smsNotifications: boolean;
            pushNotifications: boolean;
          } | null;
        }) => {
          if (!body.profile) return;
          setEmailNotifications(body.profile.emailNotifications);
          setSmsNotifications(body.profile.smsNotifications);
          setPushNotifications(body.profile.pushNotifications);
        },
      )
      .catch(() => undefined);
  }, []);

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/profile/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailNotifications, smsNotifications, pushNotifications }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Preferences could not be saved.');
      setMessage('Notification preferences saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Preferences could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  const options = [
    ['Email', emailNotifications, setEmailNotifications],
    ['SMS', smsNotifications, setSmsNotifications],
    ['Push', pushNotifications, setPushNotifications],
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      {options.map(([label, enabled, setEnabled]) => (
        <label
          key={label}
          className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2"
        >
          <span className="text-[13px] font-semibold text-ink-700">{label} notifications</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="size-4 accent-emerald-700"
          />
        </label>
      ))}
      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        className="h-10 rounded-lg bg-emerald-800 px-4 text-[13px] font-semibold text-white disabled:opacity-50"
      >
        {busy ? 'Saving…' : 'Save preferences'}
      </button>
      {message ? <p className="text-[12px] text-ink-500">{message}</p> : null}
    </div>
  );
}
