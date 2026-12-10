'use client';

import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * The photo gallery on a listing page.
 *
 * The first photograph is the one that matters, so it is preloaded and given
 * a high fetch priority. The rest are lazy. Nothing blocks on a lightbox —
 * the gallery works as plain images on a phone, and the full-screen view is
 * an enhancement.
 */
export interface PropertyGalleryProps {
  images: string[];
  /** Describes the set of photographs for screen readers. */
  title: string;
  className?: string;
}

export function PropertyGallery({ images, title, className }: PropertyGalleryProps) {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);

  const safeImages = images.length > 0 ? images : [];

  React.useEffect(() => {
    if (!lightboxOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setLightboxOpen(false);
      if (event.key === 'ArrowRight') {
        setActiveIndex((index) => (index + 1) % safeImages.length);
      }
      if (event.key === 'ArrowLeft') {
        setActiveIndex((index) => (index - 1 + safeImages.length) % safeImages.length);
      }
    }

    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [lightboxOpen, safeImages.length]);

  if (safeImages.length === 0) {
    return (
      <div
        className={cn(
          'flex aspect-[16/10] w-full items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-ink-100 text-ink-400',
          className,
        )}
      >
        <p className="text-sm font-medium">Photos are on the way</p>
      </div>
    );
  }

  const active = safeImages[activeIndex];

  // The guard above already guarantees at least one image; this only narrows
  // the type for the compiler.
  if (!active) return null;

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-ink-100">
        <Image
          src={active}
          alt={`${title} — photograph ${activeIndex + 1} of ${safeImages.length}`}
          fill
          priority={activeIndex === 0}
          sizes="(max-width: 1024px) 100vw, 66vw"
          className="object-cover"
        />

        {safeImages.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((index) => (index - 1 + safeImages.length) % safeImages.length)
              }
              aria-label="Previous photograph"
              className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-800 shadow-md backdrop-blur transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/40"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>

            <button
              type="button"
              onClick={() => setActiveIndex((index) => (index + 1) % safeImages.length)}
              aria-label="Next photograph"
              className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-800 shadow-md backdrop-blur transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/40"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        ) : null}

        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="View photographs full screen"
          className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg bg-ink-900/80 px-3 py-2 text-[12px] font-semibold text-white backdrop-blur transition-colors hover:bg-ink-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/50"
        >
          <Expand className="size-3.5" aria-hidden />
          {safeImages.length} photos
        </button>
      </div>

      {safeImages.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {safeImages.map((image, index) => (
            <button
              key={`${image}-${index}`}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Show photograph ${index + 1}`}
              aria-current={index === activeIndex}
              className={cn(
                'relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-colors',
                'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/40',
                index === activeIndex
                  ? 'border-emerald-600'
                  : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              <Image src={image} alt="" fill sizes="80px" className="object-cover" />
            </button>
          ))}
        </div>
      ) : null}

      {lightboxOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photographs`}
          className="lightbox fixed inset-0 z-[70] flex items-center justify-center bg-emerald-950/95 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close photographs"
            className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/50"
          >
            <X className="size-6" aria-hidden />
          </button>

          {safeImages.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((index) => (index - 1 + safeImages.length) % safeImages.length)
                }
                aria-label="Previous photograph"
                className="absolute left-4 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/50"
              >
                <ChevronLeft className="size-6" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((index) => (index + 1) % safeImages.length)}
                aria-label="Next photograph"
                className="absolute right-4 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/50"
              >
                <ChevronRight className="size-6" aria-hidden />
              </button>
            </>
          ) : null}

          <div className="lightbox-image relative h-full max-h-[80vh] w-full max-w-5xl">
            <Image
              src={active}
              alt={`${title} — photograph ${activeIndex + 1}`}
              fill
              sizes="100vw"
              className="object-contain"
            />
          </div>

          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-[13px] font-semibold tabular-nums text-white">
            {activeIndex + 1} / {safeImages.length}
          </p>
        </div>
      ) : null}
    </div>
  );
}
