import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * WEB INFO-NET brand identity.
 *
 * The mark is a gold roofline drawn over a white `W` monogram, set in a deep
 * emerald tile. It reads as *property* (the roof) and as *the brand* (the W)
 * in a single shape, and it stays legible down to 16px because it is built
 * from three strokes and two fills — no fine detail.
 *
 * Everything is inline SVG so the logo inherits colour, scales without
 * artefacts and needs no image pipeline.
 */

const EMERALD = '#123B31';
const EMERALD_DEEP = '#08221C';
const EMERALD_LIGHT = '#164634';
const GOLD = '#D6A84F';
const INK = '#17231F';
const PAPER = '#F4F6F5';

export interface LogoMarkProps extends React.SVGProps<SVGSVGElement> {
  /** Removes the emerald tile and leaves the strokes — for dense layouts. */
  variant?: 'tile' | 'glyph';
  /** Tile colour when `variant="glyph"`. */
  glyphColor?: string;
  size?: number | string;
}

/**
 * The brand mark. Use `variant="tile"` on light surfaces (default) and
 * `variant="glyph"` when the mark sits on an emerald or photographic area.
 */
export function LogoMark({
  variant = 'tile',
  glyphColor = PAPER,
  size = 40,
  className,
  ...props
}: LogoMarkProps) {
  const gradientId = React.useId();

  const stroke = variant === 'tile' ? PAPER : glyphColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="WEB INFO-NET"
      className={cn('shrink-0', className)}
      {...props}
    >
      {variant === 'tile' ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={EMERALD_LIGHT} />
              <stop offset="52%" stopColor={EMERALD} />
              <stop offset="100%" stopColor={EMERALD_DEEP} />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} />
        </>
      ) : null}

      {/* Roofline — the property signifier. */}
      <path
        d="M7.5 13.6 16 6.8l8.5 6.8"
        stroke={GOLD}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* The W monogram — the brand signifier. */}
      <path
        d="M9.2 18.4 12.9 25.6 16 19.8l3.1 5.8 3.7-7.2"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface WordmarkProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Renders the descriptor line beneath the wordmark. */
  showDescriptor?: boolean;
  /** Colour of the wordmark text. */
  tone?: 'default' | 'inverse';
  size?: 'sm' | 'md' | 'lg';
}

const WORDMARK_SIZE = {
  sm: 'text-[15px]',
  md: 'text-lg',
  lg: 'text-[22px]',
} as const;

const DESCRIPTOR_SIZE = {
  sm: 'text-[8px]',
  md: 'text-[9px]',
  lg: 'text-[10px]',
} as const;

/**
 * The wordmark. `WEB` is set heavier than `INFO-NET` so the two halves read
 * as a rhythm rather than a single flat string.
 */
export function Wordmark({
  showDescriptor = false,
  tone = 'default',
  size = 'md',
  className,
  ...props
}: WordmarkProps) {
  const toneClass = tone === 'inverse' ? 'text-white' : 'text-ink-900';

  return (
    <span className={cn('inline-flex flex-col leading-none', className)} {...props}>
      <span
        className={cn(
          'font-display font-extrabold tracking-[-0.03em]',
          WORDMARK_SIZE[size],
          toneClass,
        )}
      >
        WEB<span className="font-semibold"> INFO-NET</span>
      </span>
      {showDescriptor ? (
        <span
          className={cn(
            'mt-1 font-sans font-semibold uppercase tracking-[0.16em]',
            DESCRIPTOR_SIZE[size],
            tone === 'inverse' ? 'text-emerald-100/80' : 'text-ink-500',
          )}
        >
          Property Agency &amp; Management
        </span>
      ) : null}
    </span>
  );
}

export interface LogoProps extends React.HTMLAttributes<HTMLAnchorElement> {
  tone?: 'default' | 'inverse';
  size?: 'sm' | 'md' | 'lg';
  showDescriptor?: boolean;
  /** Render the descriptor line under the wordmark. */
  asChild?: boolean;
}

const MARK_SIZE = {
  sm: 28,
  md: 36,
  lg: 44,
} as const;

/**
 * The full lockup: mark + wordmark. Use it wherever the brand needs to be
 * named — headers, sign-in screens, empty states, invoice footers.
 */
export function Logo({
  tone = 'default',
  size = 'md',
  showDescriptor = false,
  className,
  ...props
}: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)} {...props}>
      <LogoMark size={MARK_SIZE[size]} variant={tone === 'inverse' ? 'glyph' : 'tile'} />
      <Wordmark tone={tone} size={size} showDescriptor={showDescriptor} />
    </span>
  );
}

/**
 * A compact horizontal rule used to separate the mark from the wordmark in
 * tight spaces. Purely decorative.
 */
export function LogoDivider({ className }: { className?: string }) {
  return <span aria-hidden className={cn('h-6 w-px bg-ink-200', className)} />;
}

/** Exposed so other surfaces can reuse the brand colours without tokens. */
export const brandColors = {
  emerald: EMERALD,
  emeraldDeep: EMERALD_DEEP,
  emeraldLight: EMERALD_LIGHT,
  gold: GOLD,
  ink: INK,
  paper: PAPER,
} as const;
