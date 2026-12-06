import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminNotice,
  AdminUnreachable,
  DateCell,
  SectionHeading,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import { listPlatformSettings } from '@/lib/data/platform-admin-repository';

import { setPlatformConfigAction } from '../actions';

export const metadata: Metadata = {
  title: 'Settings — Platform administration',
  description: "The platform's own configuration, and the record of who changed what.",
};

/**
 * The platform's settings.
 *
 * The key list is closed on purpose: a configuration system that accepts any
 * key becomes a place to store things nobody reviews. Every change is written
 * to the audit trail with the old value and the new one, so the record of
 * who changed what survives the change itself.
 */
export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const context = await getPlatformContext();
  const { notice, message } = await searchParams;

  const settings = await listPlatformSettings();

  return (
    <AdminFrame
      context={context}
      title="System configuration"
      subtitle="How the platform behaves. Every change is recorded in the audit trail with the old value and the new one."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        <Card>
          <CardContent>
            <p className="text-[13px] text-ink-600">
              The switches below take effect immediately. Turning off payments stops every payment
              on the platform, including the ones that are already in flight, so it is meant for an
              emergency and not for a Tuesday.
            </p>
          </CardContent>
        </Card>

        {!settings ? (
          <AdminUnreachable what="The platform settings" />
        ) : (
          <>
            <SectionHeading
              title="Settings"
              description="Each one shows the value it holds and whether anybody has changed it."
            />

            <div className="flex flex-col gap-4">
              {settings.map((setting) => (
                <Card key={setting.key}>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="text-h5">{setting.key}</CardTitle>
                        <p className="mt-1 text-[13px] text-ink-500">{setting.description}</p>
                      </div>
                      <p className="shrink-0 text-[12px] text-ink-500">
                        {setting.isDefault ? (
                          'Never changed — using the default'
                        ) : (
                          <>
                            Changed <DateCell value={setting.updatedAt} />
                          </>
                        )}
                      </p>
                    </div>
                  </CardHeader>

                  <CardContent>
                    <form
                      action={setPlatformConfigAction}
                      className="flex flex-wrap items-end gap-3"
                    >
                      <input type="hidden" name="key" value={setting.key} />
                      <input type="hidden" name="back" value="/admin/settings" />

                      {setting.valueType === 'boolean' ? (
                        <>
                          <input
                            type="hidden"
                            name="value"
                            value={setting.value ? 'false' : 'true'}
                          />
                          <p className="text-[13px] font-semibold text-ink-900">
                            Currently {setting.value ? 'on' : 'off'}
                          </p>
                        </>
                      ) : (
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                            Value
                          </span>
                          <input
                            type={setting.valueType === 'number' ? 'number' : 'text'}
                            name="value"
                            defaultValue={String(setting.value)}
                            min={setting.valueType === 'number' ? 0 : undefined}
                            className="h-9 w-40 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                          />
                        </label>
                      )}

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                          Why
                        </span>
                        <input
                          type="text"
                          name="reason"
                          placeholder="Recorded in the audit trail"
                          className="h-9 w-64 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                        />
                      </label>

                      <button
                        type="submit"
                        className="h-9 rounded-lg bg-emerald-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800"
                      >
                        {setting.valueType === 'boolean'
                          ? setting.value
                            ? 'Switch off'
                            : 'Switch on'
                          : 'Save'}
                      </button>
                    </form>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </AdminFrame>
  );
}
