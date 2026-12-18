import * as React from 'react';
import { profileEmojiFor } from '@webinfo-net/shared';

import { cn } from '@/lib/utils';

/**
 * Avatar — a person's or agency's face.
 *
 * Uses a stable emoji portrait until the person uploads a photo.
 */
export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Full name — used to derive initials and the accessible label. */
  name: string;
  /** Optional photo URL. Falls back to initials. */
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** Renders a small emerald verification tick in the corner. */
  verified?: boolean;
}

const AVATAR_SIZE = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-[11px]',
  md: 'size-10 text-xs',
  lg: 'size-12 text-sm',
  xl: 'size-16 text-base',
} as const;

export function Avatar({
  name,
  src,
  size = 'md',
  verified = false,
  className,
  ...props
}: AvatarProps) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)} {...props}>
      <span
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-full font-semibold',
          AVATAR_SIZE[size],
          !src && 'bg-emerald-50 text-emerald-950',
          !src && (size === 'xs' || size === 'sm' ? 'text-lg' : 'text-2xl'),
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span aria-hidden>{profileEmojiFor(name)}</span>
        )}
      </span>
      <span className="sr-only">{name}</span>
      {verified ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full border-2 border-white bg-green-600"
          title="Verified"
        >
          <svg viewBox="0 0 12 12" className="size-2.5 text-white" aria-hidden>
            <path
              d="M2.5 6.2 4.8 8.5 9.5 3.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : null}
    </span>
  );
}
