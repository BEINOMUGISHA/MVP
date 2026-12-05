'use client';

import {
  Building2,
  Check,
  CircleSlash,
  Pencil,
  Plus,
  TicketCheck,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

import type {
  PassAgencyOption,
  PassPackage,
  PassPackageScope,
  PassPackageType,
  PassPropertyOption,
} from '@/lib/data/types';

/**
 * The administrator's package manager.
 *
 * Everything about a package is configuration: what it is called, what it
 * costs, how many credits it grants, how long they last, which agencies and
 * which listings it reaches, and the three policies that say what happens
 * when a customer cancels, reschedules or asks for their money back.
 *
 * Nothing here is hard-coded. The kind of package is a label — a package
 * called "Five-property pass" may be sold with any number of credits at any
 * price, because the label and the terms are separate things, and the
 * administrator is the one who sets the terms.
 */

/** The package kinds an administrator may choose from. */
const PACKAGE_TYPES: Array<{ value: PassPackageType; label: string; hint: string }> = [
  { value: 'three-property', label: 'Three-property pass', hint: 'A small bundle of viewings.' },
  { value: 'five-property', label: 'Five-property pass', hint: 'A mid-sized bundle.' },
  { value: 'ten-property', label: 'Ten-property pass', hint: 'A large bundle.' },
  { value: 'custom', label: 'Custom package', hint: 'Any other shape of offer.' },
  { value: 'promotional', label: 'Promotional pass', hint: 'A campaign or launch offer.' },
  { value: 'agency', label: 'Agency-specific pass', hint: 'Sold by one agency only.' },
  { value: 'platform-wide', label: 'Platform-wide pass', hint: 'Sold across the platform.' },
];

/** The scopes a package may have. */
const PACKAGE_SCOPES: Array<{ value: PassPackageScope; label: string; hint: string }> = [
  {
    value: 'agency',
    label: 'This agency only',
    hint: 'The pass reaches this agency’s own listings and nothing else.',
  },
  {
    value: 'participating',
    label: 'Participating agencies',
    hint: 'The pass also reaches the agencies named below.',
  },
  {
    value: 'platform-wide',
    label: 'Every agency on the platform',
    hint: 'The pass reaches any published listing. Platform staff only.',
  },
];

/** The form's working state. */
interface PackageFormState {
  name: string;
  packageType: PassPackageType;
  scope: PassPackageScope;
  description: string;
  price: string;
  credits: string;
  validityDays: string;
  participatingAgencyIds: string[];
  eligiblePropertyIds: string[];
  cancellationPolicy: string;
  reschedulingPolicy: string;
  refundPolicy: string;
  promoLabel: string;
  isActive: boolean;
  isPublished: boolean;
}

/** An empty form — the starting point for a new package. */
const EMPTY_FORM: PackageFormState = {
  name: '',
  packageType: 'three-property',
  scope: 'agency',
  description: '',
  price: '',
  credits: '3',
  validityDays: '60',
  participatingAgencyIds: [],
  eligiblePropertyIds: [],
  cancellationPolicy: '',
  reschedulingPolicy: '',
  refundPolicy: '',
  promoLabel: '',
  isActive: true,
  isPublished: false,
};

/** Turn a saved package back into a form. */
function toForm(pkg: PassPackage): PackageFormState {
  return {
    name: pkg.name,
    packageType: pkg.packageType,
    scope: pkg.scope,
    description: pkg.description ?? '',
    price: String(pkg.price),
    credits: String(pkg.credits),
    validityDays: String(pkg.validityDays),
    participatingAgencyIds: [...pkg.participatingAgencyIds],
    eligiblePropertyIds: [...pkg.eligiblePropertyIds],
    cancellationPolicy: pkg.cancellationPolicy ?? '',
    reschedulingPolicy: pkg.reschedulingPolicy ?? '',
    refundPolicy: pkg.refundPolicy ?? '',
    promoLabel: pkg.promoLabel ?? '',
    isActive: pkg.isActive,
    isPublished: pkg.isPublished,
  };
}

/**
 * A checklist of things the administrator may pick.
 */
function Checklist({
  options,
  selected,
  onToggle,
  emptyLabel,
}: {
  options: Array<{ id: string; title: string; detail?: string }>;
  selected: string[];
  onToggle: (id: string) => void;
  emptyLabel: string;
}) {
  if (options.length === 0) {
    return <p className="text-[13px] text-ink-500">{emptyLabel}</p>;
  }

  return (
    <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-ink-200 p-2">
      {options.map((option) => {
        const isSelected = selected.includes(option.id);

        return (
          <li key={option.id}>
            <button
              type="button"
              onClick={() => onToggle(option.id)}
              aria-pressed={isSelected}
              className={cn(
                'flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors',
                isSelected ? 'bg-emerald-50 text-emerald-900' : 'text-ink-700 hover:bg-ink-50',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border',
                  isSelected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-ink-300',
                )}
                aria-hidden
              >
                {isSelected ? <Check className="size-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">{option.title}</span>
                {option.detail ? (
                  <span className="block text-[12px] text-ink-500">{option.detail}</span>
                ) : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The package manager.
 */
export function PackageManager({
  agencyId,
  packages,
  agencies,
  properties,
}: {
  agencyId: string;
  packages: PassPackage[];
  agencies: PassAgencyOption[];
  properties: PassPropertyOption[];
}) {
  const router = useRouter();

  const [editing, setEditing] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<PackageFormState>(EMPTY_FORM);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const set = <K extends keyof PackageFormState>(key: K, value: PackageFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const toggle = (key: 'participatingAgencyIds' | 'eligiblePropertyIds', id: string) =>
    setForm((current) => ({
      ...current,
      [key]: current[key].includes(id)
        ? current[key].filter((item) => item !== id)
        : [...current[key], id],
    }));

  /** Open the form for a new package. */
  const startCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
  };

  /** Open the form for an existing package. */
  const startEdit = (pkg: PassPackage) => {
    setEditing(pkg.id);
    setForm(toForm(pkg));
    setError(null);
  };

  /** Save the package. */
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const input = {
      packageType: form.packageType,
      scope: form.scope,
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      price: Number(form.price),
      currency: 'UGX',
      credits: Number(form.credits),
      validityDays: Number(form.validityDays),
      participatingAgencyIds:
        form.scope === 'participating' ? form.participatingAgencyIds : undefined,
      eligiblePropertyIds: form.eligiblePropertyIds.length > 0 ? form.eligiblePropertyIds : undefined,
      cancellationPolicy: form.cancellationPolicy.trim() || undefined,
      reschedulingPolicy: form.reschedulingPolicy.trim() || undefined,
      refundPolicy: form.refundPolicy.trim() || undefined,
      promoLabel: form.promoLabel.trim() || undefined,
      isActive: form.isActive,
      isPublished: form.isPublished,
    };

    try {
      const response = await fetch(
        editing ? `/api/viewing-passes/packages/${editing}` : '/api/viewing-passes/packages',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(editing ? { input } : { agencyId, input }),
        },
      );

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The package could not be saved.');
        return;
      }

      startCreate();
      router.refresh();
    } catch {
      setError('The package could not be saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  /** Take a package on sale, or off it. */
  const setState = async (pkg: PassPackage, action: 'publish' | 'retire') => {
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/viewing-passes/packages/${pkg.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The package could not be changed.');
        return;
      }

      router.refresh();
    } catch {
      setError('The package could not be changed. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const participatingAgencies = agencies.filter((agency) => agency.id !== agencyId);

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/5 p-4 text-[13px] text-danger"
        >
          <CircleSlash className="mt-px size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_1.15fr]">
        {/* What is on sale */}
        <section aria-labelledby="packages-list" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="packages-list" className="font-display text-h5 font-bold text-ink-900">
                Your packages
              </h2>
              <p className="text-[13px] text-ink-500">
                {packages.length} configured · {packages.filter((p) => p.isPublished).length} on sale
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={startCreate}>
              <Plus aria-hidden />
              New package
            </Button>
          </div>

          {packages.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {packages.map((pkg) => (
                <li key={pkg.id}>
                  <Card>
                    <CardContent className="flex flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-h5 font-bold text-ink-900">
                              {pkg.name}
                            </h3>
                            {pkg.promoLabel ? (
                              <Badge variant="gold" size="sm">
                                {pkg.promoLabel}
                              </Badge>
                            ) : null}
                            <Badge
                              size="sm"
                              variant={pkg.isPublished ? 'soft' : 'neutral'}
                              dot
                            >
                              {pkg.isPublished ? 'On sale' : pkg.isActive ? 'Draft' : 'Retired'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[13px] text-ink-500">
                            {pkg.credits} credit{pkg.credits === 1 ? '' : 's'} · valid{' '}
                            {pkg.validityDays} days · UGX {pkg.price.toLocaleString('en-UG')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline" size="sm">
                          {PACKAGE_TYPES.find((type) => type.value === pkg.packageType)?.label ??
                            pkg.packageType}
                        </Badge>
                        <Badge variant="outline" size="sm">
                          {PACKAGE_SCOPES.find((scope) => scope.value === pkg.scope)?.label ??
                            pkg.scope}
                        </Badge>
                        {pkg.soldCount ? (
                          <Badge variant="neutral" size="sm">
                            {pkg.soldCount} sold · {pkg.creditsSold ?? 0} credits
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2 border-t border-ink-100 pt-3">
                        <Button size="xs" variant="outline" onClick={() => startEdit(pkg)}>
                          <Pencil aria-hidden />
                          Edit
                        </Button>
                        {pkg.isPublished ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setState(pkg, 'retire')}
                            disabled={saving}
                          >
                            <X aria-hidden />
                            Take off sale
                          </Button>
                        ) : (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setState(pkg, 'publish')}
                            disabled={saving}
                          >
                            <Check aria-hidden />
                            Put on sale
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <CardContent className="py-8 text-center">
                <p className="text-body-sm text-ink-500">
                  No packages yet. Create one to start selling viewing credits.
                </p>
              </CardContent>
            </Card>
          )}
        </section>

        {/* The configuration form */}
        <section aria-labelledby="package-form" className="flex flex-col gap-4">
          <div>
            <h2 id="package-form" className="font-display text-h5 font-bold text-ink-900">
              {editing ? 'Edit the package' : 'A new package'}
            </h2>
            <p className="text-[13px] text-ink-500">
              The price, the credits, the validity and the reach of the pass are all yours to set.
            </p>
          </div>

          <Card>
            <CardContent className="p-5">
              <form className="flex flex-col gap-5" onSubmit={save}>
                <FieldGroup columns={2}>
                  <Field htmlFor="package-name" label="Name" required>
                    <Input
                      id="package-name"
                      value={form.name}
                      onChange={(event) => set('name', event.target.value)}
                      placeholder="Three-property pass"
                      required
                    />
                  </Field>

                  <Field htmlFor="package-type" label="Kind of package" required>
                    <Select
                      id="package-type"
                      value={form.packageType}
                      onChange={(event) =>
                        set('packageType', event.target.value as PassPackageType)
                      }
                      options={PACKAGE_TYPES.map((type) => ({
                        value: type.value,
                        label: type.label,
                      }))}
                    />
                  </Field>
                </FieldGroup>

                <Field
                  htmlFor="package-description"
                  label="Description"
                  hint="What the customer gets, in a sentence."
                >
                  <Textarea
                    id="package-description"
                    rows={2}
                    value={form.description}
                    onChange={(event) => set('description', event.target.value)}
                    placeholder="See three homes with one payment."
                  />
                </Field>

                <FieldGroup columns={2}>
                  <Field
                    htmlFor="package-price"
                    label="Price"
                    required
                    hint="In Ugandan shillings."
                  >
                    <Input
                      id="package-price"
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      prefix="UGX"
                      value={form.price}
                      onChange={(event) => set('price', event.target.value)}
                      placeholder="150000"
                      required
                    />
                  </Field>

                  <Field
                    htmlFor="package-credits"
                    label="Credits"
                    required
                    hint="One credit authorises one viewing."
                  >
                    <Input
                      id="package-credits"
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      inputMode="numeric"
                      value={form.credits}
                      onChange={(event) => set('credits', event.target.value)}
                      required
                    />
                  </Field>
                </FieldGroup>

                <FieldGroup columns={2}>
                  <Field
                    htmlFor="package-validity"
                    label="Validity"
                    required
                    hint="How many days the credits stay usable."
                  >
                    <Input
                      id="package-validity"
                      type="number"
                      min={1}
                      max={3650}
                      step={1}
                      inputMode="numeric"
                      suffix="days"
                      value={form.validityDays}
                      onChange={(event) => set('validityDays', event.target.value)}
                      required
                    />
                  </Field>

                  <Field htmlFor="package-scope" label="Where it may be used" required>
                    <Select
                      id="package-scope"
                      value={form.scope}
                      onChange={(event) => set('scope', event.target.value as PassPackageScope)}
                      options={PACKAGE_SCOPES.map((scope) => ({
                        value: scope.value,
                        label: scope.label,
                      }))}
                    />
                  </Field>
                </FieldGroup>

                {form.scope === 'participating' ? (
                  <Field
                    htmlFor="package-agencies"
                    label="Participating agencies"
                    required
                    hint="The pass may be used against these agencies’ listings as well as your own."
                  >
                    <div id="package-agencies">
                      <Checklist
                        options={participatingAgencies.map((agency) => ({
                          id: agency.id,
                          title: agency.name,
                          detail: agency.district,
                        }))}
                        selected={form.participatingAgencyIds}
                        onToggle={(id) => toggle('participatingAgencyIds', id)}
                        emptyLabel="No other agencies are available yet."
                      />
                    </div>
                  </Field>
                ) : null}

                <Field
                  htmlFor="package-properties"
                  label="Eligible listings"
                  hint="Leave empty to cover every listing within the scope."
                >
                  <div id="package-properties">
                    <Checklist
                      options={properties.map((property) => ({
                        id: property.id,
                        title: property.title,
                        detail: property.status,
                      }))}
                      selected={form.eligiblePropertyIds}
                      onToggle={(id) => toggle('eligiblePropertyIds', id)}
                      emptyLabel="No listings are available yet."
                    />
                  </div>
                </Field>

                <Field
                  htmlFor="package-cancellation"
                  label="Cancellation policy"
                  hint="Shown to the customer with the pass."
                >
                  <Textarea
                    id="package-cancellation"
                    rows={2}
                    value={form.cancellationPolicy}
                    onChange={(event) => set('cancellationPolicy', event.target.value)}
                    placeholder="Free cancellation up to 24 hours before the viewing."
                  />
                </Field>

                <Field
                  htmlFor="package-rescheduling"
                  label="Rescheduling policy"
                  hint="Shown to the customer with the pass."
                >
                  <Textarea
                    id="package-rescheduling"
                    rows={2}
                    value={form.reschedulingPolicy}
                    onChange={(event) => set('reschedulingPolicy', event.target.value)}
                    placeholder="You may move your viewing once, free of charge."
                  />
                </Field>

                <Field
                  htmlFor="package-refund"
                  label="Refund policy"
                  hint="Shown to the customer with the pass."
                >
                  <Textarea
                    id="package-refund"
                    rows={2}
                    value={form.refundPolicy}
                    onChange={(event) => set('refundPolicy', event.target.value)}
                    placeholder="Unused credits are refunded in full."
                  />
                </Field>

                <Field
                  htmlFor="package-promo"
                  label="Promotional label"
                  hint="A short badge shown on the package card."
                >
                  <Input
                    id="package-promo"
                    value={form.promoLabel}
                    onChange={(event) => set('promoLabel', event.target.value)}
                    placeholder="Launch week"
                  />
                </Field>

                <div className="flex flex-col gap-2 rounded-xl bg-ink-50/70 p-4">
                  <label className="flex items-start gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(event) => set('isActive', event.target.checked)}
                      className="mt-0.5 size-4 rounded border-ink-300"
                    />
                    <span>
                      <span className="font-semibold text-ink-800">On sale</span>
                      <span className="block text-[12px] text-ink-500">
                        The package can be bought and its credits issued.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={form.isPublished}
                      onChange={(event) => set('isPublished', event.target.checked)}
                      className="mt-0.5 size-4 rounded border-ink-300"
                    />
                    <span>
                      <span className="font-semibold text-ink-800">Published</span>
                      <span className="block text-[12px] text-ink-500">
                        The package appears in the public catalogue.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-ink-100 pt-4">
                  <Button type="submit" variant="primary" loading={saving}>
                    {editing ? 'Save the changes' : 'Create the package'}
                  </Button>
                  {editing ? (
                    <Button type="button" variant="ghost" onClick={startCreate}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-500">
            <TicketCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Credits are issued only when a payment is verified, and every credit movement is
              recorded on the ledger. The kind of package is a label — the credits and the price
              are whatever you set here.
            </span>
          </p>

          <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-500">
            <Building2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              A platform-wide package reaches every agency on the platform, so it can only be
              configured by platform staff.
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}
