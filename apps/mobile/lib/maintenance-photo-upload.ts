import { convexMutation } from '@/lib/session';

import { prepareMaintenancePhoto } from './image-processing';

interface UploadUrlResponse {
  uploadUrl: string;
}

interface UploadResponse {
  storageId?: string;
}

interface PhotoUrlResponse {
  url: string;
}

/** Compresses and uploads a tenant's fault photo, returning a durable storage URL. */
export async function uploadMaintenancePhoto(
  propertyId: string,
  tenantId: string,
  asset: { uri: string; width?: number; height?: number },
): Promise<string> {
  const image = await prepareMaintenancePhoto(asset);
  const { uploadUrl } = await convexMutation<UploadUrlResponse>(
    'maintenance:createTenantPhotoUploadUrl',
    { propertyId, tenantId, contentType: 'image/webp', sizeBytes: image.size },
  );

  const upload = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'image/webp' },
    body: image,
  });
  const result = (await upload.json().catch(() => ({}))) as UploadResponse;
  if (!upload.ok || !result.storageId) {
    throw new Error('The photograph could not be uploaded. Check your connection and retry.');
  }

  const registered = await convexMutation<PhotoUrlResponse>('maintenance:registerTenantPhoto', {
    propertyId,
    tenantId,
    storageId: result.storageId,
  });
  return registered.url;
}
