'use client';

import { Play, Video as VideoIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * A video tour of a property.
 *
 * The tour is the one piece of a listing that cannot be loaded lazily and
 * quietly: it has a file behind it, and a visitor who has chosen to watch it
 * should not have to wait for a spinner. The poster frame therefore carries
 * the first photograph, the controls only appear once the visitor has
 * started the video, and the file is never fetched until then.
 */
export interface VideoTourProps {
  /** The video file. */
  src: string;
  /** The still shown before the video is started. */
  poster?: string;
  title: string;
  className?: string;
}

export function VideoTour({ src, poster, title, className }: VideoTourProps) {
  const [started, setStarted] = React.useState(false);

  return (
    <figure
      className={cn(
        'relative overflow-hidden rounded-2xl border border-ink-200/80 bg-ink-900',
        className,
      )}
    >
      <div className="relative aspect-[16/9] w-full">
        {started ? (
          <video
            src={src}
            poster={poster}
            controls
            playsInline
            preload="metadata"
            aria-label={title}
            className="size-full object-cover"
          />
        ) : (
          <>
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt="" aria-hidden className="size-full object-cover opacity-70" />
            ) : (
              <div className="size-full bg-gradient-to-br from-emerald-950 to-ink-900" />
            )}

            <button
              type="button"
              onClick={() => setStarted(true)}
              className={cn(
                'absolute inset-0 flex items-center justify-center gap-3 text-white',
                'transition-colors hover:bg-ink-950/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/60',
              )}
            >
              <span className="flex size-16 items-center justify-center rounded-full bg-white/95 text-emerald-900 shadow-xl">
                <Play className="size-7 translate-x-0.5" aria-hidden />
              </span>
              <span className="flex flex-col items-start text-left">
                <span className="font-display text-h5 font-bold">Watch the video tour</span>
                <span className="text-[13px] text-white/80">A walk through the property</span>
              </span>
            </button>
          </>
        )}
      </div>

      <figcaption className="flex items-center gap-2 bg-ink-950 px-4 py-3 text-[12px] font-medium text-white/80">
        <VideoIcon className="size-3.5" aria-hidden />
        {title}
      </figcaption>
    </figure>
  );
}
