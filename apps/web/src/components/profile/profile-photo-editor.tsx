'use client';

import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useRouter } from 'next/navigation';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { compressImage } from '@/lib/media/image';

/** Let a signed-in person replace their emoji portrait with a real photo. */
export function ProfilePhotoEditor({ name, initialUrl }: { name: string; initialUrl?: string }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = React.useState(initialUrl);
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function choosePhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    setMessage(null);

    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Choose a JPEG, PNG or WebP image.');
      }
      const photo = await compressImage(file, { maxEdge: 640, quality: 0.86 });
      if (photo.file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');

      const urlResponse = await fetch('/api/profile/avatar/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: photo.file.type, sizeBytes: photo.file.size }),
      });
      const urlBody = (await urlResponse.json().catch(() => ({}))) as {
        uploadUrl?: string;
        error?: string;
      };
      if (!urlResponse.ok || !urlBody.uploadUrl) {
        throw new Error(urlBody.error ?? 'The photo upload could not be started.');
      }

      const uploadResponse = await fetch(urlBody.uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': photo.file.type },
        body: photo.file,
      });
      const uploadBody = (await uploadResponse.json().catch(() => ({}))) as {
        storageId?: string;
      };
      if (!uploadResponse.ok || !uploadBody.storageId) {
        throw new Error('The photo could not be uploaded. Please try again.');
      }

      const saveResponse = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storageId: uploadBody.storageId }),
      });
      const saveBody = (await saveResponse.json().catch(() => ({}))) as {
        avatarUrl?: string | null;
        error?: string;
      };
      if (!saveResponse.ok || !saveBody.avatarUrl) {
        throw new Error(saveBody.error ?? 'Your photo could not be saved.');
      }

      setPhotoUrl(saveBody.avatarUrl);
      setMessage('Profile photo updated.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your photo could not be updated.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function removePhoto() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storageId: null }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Your photo could not be removed.');
      setPhotoUrl(undefined);
      setMessage('Using your emoji portrait.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your photo could not be removed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Avatar name={name} src={photoUrl} size="xl" />
      <div className="flex flex-col items-start gap-2">
        <p className="text-[13px] text-ink-600">
          Your emoji portrait is shown until you add a profile photo.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Choose a profile photo"
            onChange={(event) => void choosePhoto(event.target.files?.[0])}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden />
            ) : (
              <ImagePlus aria-hidden />
            )}
            {photoUrl ? 'Change photo' : 'Add your photo'}
          </Button>
          {photoUrl ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void removePhoto()}>
              <Trash2 aria-hidden />
              Remove photo
            </Button>
          ) : null}
        </div>
        {message ? (
          <p role="status" className="text-[12px] text-ink-500">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
