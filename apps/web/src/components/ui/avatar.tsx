import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Avatar — a person's or agency's face.
 *
 * Uses initials on a deterministic emerald tint rather than a placeholder
 * icon, which keeps agency directories looking populated even when no
 * photo has been uploaded yet.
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

/** Deterministic tint so the same agency always gets the same colour. */
const TINTS = [
  'bg-emerald-800 text-white',
  'bg-emerald-600 text-white',
  'bg-gold-500 text-emerald-950',
  'bg-ink-700 text-white',
  'bg-green-700 text-white',
  'bg-emerald-950 text-emerald-50',
];

function tintFor(name: string) {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return TINTS[hash % TINTS.length];
}

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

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
          !src && tintFor(name),
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span aria-hidden>{initialsFor(name)}</span>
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
