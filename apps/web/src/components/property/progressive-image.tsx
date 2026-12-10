'use client';

import Image from 'next/image';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * A photograph that arrives progressively.
 *
 * Three things happen, in this order:
 *
 *  1. A blurred, low-resolution copy of the photograph is shown straight
 *     away, so the frame is never empty and the layout never jumps.
 *  2. The full photograph loads behind it.
 *  3. When it has loaded, the placeholder fades out and the sharp image is
 *     revealed.
 *
 * The placeholder is a real thumbnail of the same photograph rather than a
 * grey box, which is what makes the transition read as the picture coming
 * into focus instead of a block being replaced.
 */
export interface ProgressiveImageProps {
  src: string;
  /** The low-resolution copy shown while the full image loads. */
  placeholderSrc?: string;
  alt: string;
  /** The width of the image, needed by Next.js to reserve the space. */
  width?: number;
  height?: number;
  /** Set when the image fills its parent rather than sitting in a fixed box. */
  fill?: boolean;
  sizes?: string;
  /** The first photograph on a page is loaded eagerly. */
  priority?: boolean;
  className?: string;
  /** Applied to the image itself rather than to the frame. */
  imageClassName?: string;
}

export function ProgressiveImage({
  src,
  placeholderSrc,
  alt,
  width,
  height,
  fill = false,
  sizes,
  priority = false,
  className,
  imageClassName,
}: ProgressiveImageProps) {
  const [loaded, setLoaded] = React.useState(false);

  // A placeholder that is the same picture as the full image would download
  // the file twice, so it is only used when it is genuinely smaller.
  const placeholder = placeholderSrc && placeholderSrc !== src ? placeholderSrc : null;

  return (
    <div
      /*
       * A filled image is absolutely positioned, so it needs a positioned
       * frame to sit in. When the frame is the parent's own box, the root
       * covers the parent outright; otherwise it holds the aspect ratio and
       * the photographs sit inside it.
       */
      className={cn(
        'overflow-hidden bg-ink-100',
        fill ? 'absolute inset-0' : 'relative',
        className,
      )}
      style={
        fill ? undefined : { aspectRatio: width && height ? `${width} / ${height}` : undefined }
      }
    >
      {placeholder ? (
        <Image
          src={placeholder}
          alt=""
          aria-hidden
          fill={fill}
          width={fill ? undefined : width}
          height={fill ? undefined : height}
          sizes={sizes ?? '80px'}
          quality={30}
          unoptimized
          className={cn(
            'scale-110 object-cover blur-md transition-opacity duration-500',
            loaded ? 'opacity-0' : 'opacity-100',
          )}
        />
      ) : null}

      <Image
        src={src}
        alt={alt}
        fill={fill}
        width={fill ? undefined : width}
        height={fill ? undefined : height}
        sizes={sizes}
        priority={priority}
        onLoad={() => setLoaded(true)}
        className={cn(
          'object-cover transition-opacity duration-500',
          loaded || !placeholder ? 'opacity-100' : 'opacity-0',
          imageClassName,
        )}
      />
    </div>
  );
}
