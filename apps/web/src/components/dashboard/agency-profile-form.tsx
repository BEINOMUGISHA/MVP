'use client';

import { Image as ImageIcon, Palette, Save } from 'lucide-react';
import * as React from 'react';

import { DISTRICTS } from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { saveAgencyBranding, saveAgencyProfile } from '@/lib/data/agency-client';
import type { AgencyProfile } from '@/lib/data/types';

/**
 * The agency's profile and branding.
 *
 * The profile is what the agency says about itself — its description, how to
 * reach it and where it is. The branding is how it looks: the logo, the
 * colours and the tagline.
 *
 * The two are saved separately because they are read by different people —
 * a customer reads the branding, the platform reads the contact details — and
 * because a designer changing the logo should not have to re-save the phone
 * number.
 */

/** The profile form's props. */
export interface AgencyProfileFormProps {
  /** The agency as it stands. */
  profile: AgencyProfile;
}

export function AgencyProfileForm({ profile }: AgencyProfileFormProps) {
  const [description, setDescription] = React.useState(profile.description ?? '');
  const [contactEmail, setContactEmail] = React.useState(profile.contactEmail);
  const [contactPhone, setContactPhone] = React.useState(profile.contactPhone);
  const [address, setAddress] = React.useState(profile.address ?? '');
  const [district, setDistrict] = React.useState(profile.district ?? '');
  const [websiteUrl, setWebsiteUrl] = React.useState(profile.websiteUrl ?? '');
  const [yearEstablished, setYearEstablished] = React.useState(
    profile.yearEstablished ? String(profile.yearEstablished) : '',
  );
  const [registrationNumber, setRegistrationNumber] = React.useState(
    profile.registrationNumber ?? '',
  );

  const [state, setState] = React.useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail);
  const phoneValid = contactPhone.replace(/\D/g, '').length >= 9;
  const year = Number(yearEstablished);
  const yearValid =
    yearEstablished === '' ||
    (Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear());

  const valid = emailValid && phoneValid && yearValid;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!valid) return;

    setState('saving');
    setMessage('');

    try {
      const result = await saveAgencyProfile(profile.id, {
        description: description || undefined,
        contactEmail,
        contactPhone,
        address: address || undefined,
        district: district || undefined,
        websiteUrl: websiteUrl || undefined,
        yearEstablished: yearEstablished ? year : undefined,
        registrationNumber: registrationNumber || undefined,
      });

      if (!result.ok) {
        setState('error');
        setMessage(result.error ?? 'We could not save your profile. Please try again.');

        return;
      }

      setState('saved');
      setMessage('Your profile has been saved.');
    } catch {
      setState('error');
      setMessage('We could not save your profile. Please try again.');
    }
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <label htmlFor="agency-description" className="text-[13px] font-semibold text-ink-900">
              About your agency
            </label>
            <textarea
              id="agency-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="Tell customers what your agency does and where you work."
              className="w-full rounded-lg border border-ink-200 bg-white px-3.5 py-3 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-[3px] focus:border-emerald-600 focus:ring-emerald-600/25"
            />
            <p className="text-[12px] text-ink-500">
              {description.length} of 2000 characters. This appears on your public profile.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="agency-email" className="text-[13px] font-semibold text-ink-900">
                Contact email
              </label>
              <Input
                id="agency-email"
                type="email"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
                invalid={!emailValid}
              />
              {emailValid ? null : (
                <p className="text-[12px] text-danger">Enter a valid email address.</p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="agency-phone" className="text-[13px] font-semibold text-ink-900">
                Contact phone
              </label>
              <Input
                id="agency-phone"
                type="tel"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                invalid={!phoneValid}
              />
              {phoneValid ? null : (
                <p className="text-[12px] text-danger">Enter a valid phone number.</p>
              )}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="agency-address" className="text-[13px] font-semibold text-ink-900">
                Office address
              </label>
              <Input
                id="agency-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="e.g. Plot 7, Kira Road"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="agency-district" className="text-[13px] font-semibold text-ink-900">
                District
              </label>
              <select
                id="agency-district"
                value={district}
                onChange={(event) => setDistrict(event.target.value)}
                className="h-11 w-full rounded-lg border border-ink-200 bg-white px-3.5 text-sm text-ink-900 focus:outline-none focus:ring-[3px] focus:border-emerald-600 focus:ring-emerald-600/25"
              >
                <option value="">Not set</option>
                {DISTRICTS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <label htmlFor="agency-website" className="text-[13px] font-semibold text-ink-900">
                Website
              </label>
              <Input
                id="agency-website"
                type="url"
                value={websiteUrl}
                onChange={(event) => setWebsiteUrl(event.target.value)}
                placeholder="https://"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="agency-year" className="text-[13px] font-semibold text-ink-900">
                Year established
              </label>
              <Input
                id="agency-year"
                type="number"
                value={yearEstablished}
                onChange={(event) => setYearEstablished(event.target.value)}
                invalid={!yearValid}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="agency-registration"
                className="text-[13px] font-semibold text-ink-900"
              >
                Registration number
              </label>
              <Input
                id="agency-registration"
                value={registrationNumber}
                onChange={(event) => setRegistrationNumber(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={state === 'saving'} disabled={!valid}>
              <Save aria-hidden />
              Save profile
            </Button>

            {message ? (
              <p
                className={
                  state === 'error'
                    ? 'text-[13px] font-medium text-danger'
                    : 'text-[13px] font-medium text-emerald-700'
                }
                role="status"
              >
                {message}
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** The branding form's props. */
export interface AgencyBrandingFormProps {
  /** The agency as it stands. */
  profile: AgencyProfile;
}

export function AgencyBrandingForm({ profile }: AgencyBrandingFormProps) {
  const [logoUrl, setLogoUrl] = React.useState(profile.logoUrl ?? '');
  const [coverImageUrl, setCoverImageUrl] = React.useState(profile.coverUrl ?? '');
  const [primaryColour, setPrimaryColour] = React.useState(profile.primaryColour ?? '#1F6F5C');
  const [secondaryColour, setSecondaryColour] = React.useState(
    profile.secondaryColour ?? '#C9A227',
  );
  const [tagline, setTagline] = React.useState(profile.tagline ?? '');

  const [state, setState] = React.useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const colourValid =
    /^#[0-9a-fA-F]{6}$/.test(primaryColour) && /^#[0-9a-fA-F]{6}$/.test(secondaryColour);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!colourValid) return;

    setState('saving');
    setMessage('');

    try {
      const result = await saveAgencyBranding(profile.id, {
        logoUrl: logoUrl || '',
        coverImageUrl: coverImageUrl || '',
        primaryColour,
        secondaryColour,
        tagline: tagline || undefined,
      });

      if (!result.ok) {
        setState('error');
        setMessage(result.error ?? 'We could not save your branding. Please try again.');

        return;
      }

      setState('saved');
      setMessage('Your branding has been saved.');
    } catch {
      setState('error');
      setMessage('We could not save your branding. Please try again.');
    }
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="agency-logo" className="text-[13px] font-semibold text-ink-900">
                Logo URL
              </label>
              <Input
                id="agency-logo"
                type="url"
                value={logoUrl}
                onChange={(event) => setLogoUrl(event.target.value)}
                placeholder="https://"
                prefix={<ImageIcon className="size-4" />}
              />
              <p className="text-[12px] text-ink-500">
                Upload the file through your media library, then paste the URL here.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="agency-cover" className="text-[13px] font-semibold text-ink-900">
                Cover image URL
              </label>
              <Input
                id="agency-cover"
                type="url"
                value={coverImageUrl}
                onChange={(event) => setCoverImageUrl(event.target.value)}
                placeholder="https://"
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <ColourField
              id="agency-primary"
              label="Primary colour"
              value={primaryColour}
              onChange={setPrimaryColour}
            />
            <ColourField
              id="agency-secondary"
              label="Secondary colour"
              value={secondaryColour}
              onChange={setSecondaryColour}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="agency-tagline" className="text-[13px] font-semibold text-ink-900">
              Tagline
            </label>
            <Input
              id="agency-tagline"
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
              maxLength={120}
              placeholder="e.g. Property in Kampala since 2009"
            />
            <p className="text-[12px] text-ink-500">
              Shown under your agency&rsquo;s name. {tagline.length} of 120 characters.
            </p>
          </div>

          {/* A preview, so the colours can be judged before they are saved. */}
          <div
            className="rounded-xl border border-ink-200 p-5"
            style={{ backgroundColor: `${primaryColour}0F`, borderColor: `${primaryColour}33` }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">
              Preview
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span
                className="flex size-11 items-center justify-center rounded-xl text-[15px] font-bold text-white"
                style={{ backgroundColor: primaryColour }}
                aria-hidden
              >
                {profile.name.charAt(0).toUpperCase()}
              </span>
              <span>
                <span className="block font-display text-h5 font-bold text-ink-900">
                  {profile.name}
                </span>
                <span className="block text-[13px] text-ink-600">
                  {tagline || 'Your tagline will appear here.'}
                </span>
              </span>
              <span
                className="ml-auto rounded-full px-3 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: secondaryColour, color: '#10231D' }}
              >
                {profile.isVerified ? 'Verified' : 'Unverified'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              loading={state === 'saving'}
              disabled={!colourValid}
            >
              <Palette aria-hidden />
              Save branding
            </Button>

            {message ? (
              <p
                className={
                  state === 'error'
                    ? 'text-[13px] font-medium text-danger'
                    : 'text-[13px] font-medium text-emerald-700'
                }
                role="status"
              >
                {message}
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** A colour input with a hex box beside it. */
function ColourField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const valid = /^#[0-9a-fA-F]{6}$/.test(value);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-ink-900">{label}</span>
      <div className="flex items-center gap-3">
        <input
          type="color"
          value={valid ? value : '#1F6F5C'}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="size-11 shrink-0 cursor-pointer rounded-lg border border-ink-200 bg-white p-1"
          aria-label={`${label} picker`}
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          invalid={!valid}
          className="font-mono uppercase"
        />
      </div>
      {valid ? null : <p className="text-[12px] text-danger">Enter a colour as six hex digits.</p>}
    </div>
  );
}
