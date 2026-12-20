# Image performance audit

**Scope:** Web and Expo mobile image delivery, responsive sizing, local caching, listing uploads, and mobile fault-photo uploads. The Next.js optimizer was tested from a production build served locally with fixture data. No paid image service was added.

## Changes

- Reused the Next.js image optimizer for web cards and mobile listing photos. The existing Next.js configuration negotiates AVIF/WebP and supports responsive widths. Convex storage URLs do not resize when width or quality parameters are appended, so the app now requests a real `/_next/image` derivative instead.
- Added a shared Expo `OptimizedImage` wrapper with stable cache keys, loading placeholders, direct-source fallback, retry behavior, and memory-only handling for private images. Signing out clears the image caches.
- Added a device-local **Save mobile data** preference. The app restores it before starting remote image loads. In that mode, listing cards request 414 px images, galleries request 640 px images, gallery prefetch is skipped, and a person can explicitly load a higher quality 1,200 px gallery image.
- Limited gallery rendering to the current and adjacent photos. The next public gallery image is prefetched during normal data use; private images and data-saver sessions are not prefetched. The Explore list uses `FlatList` windowing and cursor pagination.
- Property uploads are re-encoded as WebP, resized to a 1920 px maximum edge, stripped of EXIF metadata, and constrained to 2 MB. A real 64 px preview is uploaded separately and accepted only when storage metadata verifies that it is an image under 64 KB. The listing gallery and card cover use that preview when present, with legacy URL fallback.
- Tenant fault photos are compressed to WebP at a 1600 px maximum edge and a 2 MB cap before upload. The upload URL and registration mutations verify that the signed-in tenant owns the tenant record and property. Avatar uploads are resized to 512 px and re-encoded as WebP.
- Added `imageThumbnailUrls` and thumbnail storage metadata as optional fields. Existing listings keep their current image URLs; no data backfill or destructive migration is required.

## Measured results

The static property image folder contains 24 WebP files totaling 3,800,224 bytes: 158,343 bytes average, 120,387 bytes median, and 361,862 bytes maximum. The largest source is `property-10.webp`.

I built the web app with `NEXT_PUBLIC_CONVEX_URL` explicitly empty (the supported fixture build), started the production server, and requested the largest property image at quality 75. The response sent the AVIF representation after an explicit AVIF-capable `Accept` header. This is a byte measurement from the local production optimizer; it is not a phone-network timing test.

| Requested width | AVIF response | Change from 361,862-byte source |
| --------------: | ------------: | ------------------------------: |
|          414 px |  10,817 bytes |                   97.0% smaller |
|          640 px |  25,114 bytes |                   93.1% smaller |
|        1,200 px |  80,091 bytes |                   77.9% smaller |
|        1,920 px | 167,302 bytes |                   53.8% smaller |

For comparison, requests without an AVIF-capable `Accept` header returned JPEG responses of 20,190, 45,956, 149,817, and 295,268 bytes at the same widths. Explicit WebP negotiation returned 21,804, 50,938, 162,952, and 337,558 bytes. The delivered format depends on the requesting client’s `Accept` header.

## Verification and limits

The production web build and web, mobile, and Convex TypeScript checks passed. The focused listing-media tests passed 19/19; the focused rental-management suite passed 67/67, including tenant-photo upload authorization and registration. The full repository suite passed 1,071 tests across 219 suites.

The final Expo Android export bundled 2,081 modules and 48 assets into a 4.5 MB JavaScript bundle. It was written to a unique temporary directory and did not overwrite the existing `apps/mobile/dist-audit` folder.

An Expo Android JavaScript export is a bundle compatibility check only. No Android SDK, `adb`, or attached Android/iOS device is available here, so cold/warm first-image time, scroll smoothness, memory use, camera-photo compression output distribution, and mobile upload duration were not measured on hardware. The 2 MB and 64 KB values above are enforced size limits; they are not a claim that every source photo was measured at those output sizes.

The mobile app must receive its deployed `EXPO_PUBLIC_APP_URL` so it can call the web optimizer. Without that setting the existing media URL helper falls back to localhost, which is suitable only for local development.

## 20 December 2026 current-HEAD export check

The current Android JavaScript export also succeeded in a unique `.tmp`
directory with `--no-bytecode`: 2,081 modules, 48 assets and a 4.5 MB bundle.
This confirms bundling after the current source revision; it adds no
device-level image timing, memory, low-bandwidth or gallery-smoothness data.

Private gallery photos bypass the public Next.js optimizer and use memory-only image caching. Convex storage URLs remain bearer links: access checks govern who receives a URL from the app, but a recipient can still share a URL they already received. Strictly revocable, authenticated image delivery would require a separate proxy or storage access design.

## Platform references

- [Next.js Image Optimization](https://nextjs.org/docs/app/api-reference/components/image#image-optimization) documents the built-in optimizer and negotiated output formats.
- [Convex File Storage](https://docs.convex.dev/file-storage/overview) and [Serving Files](https://docs.convex.dev/file-storage/serve-files) describe the storage URL flow used by the upload pipeline.
- [Expo Image](https://docs.expo.dev/versions/v58.0.0/sdk/image/) and [Expo ImageManipulator](https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/) document the native image view and on-device image conversion APIs.
