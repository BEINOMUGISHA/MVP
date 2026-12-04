import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Primitives used by the design system gallery.
 *
 * They exist so the gallery reads like a specification sheet rather than a
 * pile of components: every token group gets the same rhythm of heading,
 * description and specimens.
 */

export function Section({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        // Clears the sticky site header (4.5rem) plus the sticky section index.
        'scroll-mt-36 border-t border-ink-200 py-14',
        className,
      )}
    >
      <div className="mb-8 flex flex-col gap-2">
        <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
          {title}
        </h2>
        {description ? <p className="max-w-2xl text-body text-ink-500">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A single specimen: a label, optional usage note, and the thing itself. */
export function Specimen({
  label,
  note,
  children,
  className,
  align = 'start',
}: {
  label?: string;
  note?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  align?: 'start' | 'center' | 'between';
}) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {label ? (
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">{label}</p>
      ) : null}
      <div
        className={cn(
          'flex flex-wrap items-center gap-3',
          align === 'center' && 'justify-center',
          align === 'between' && 'justify-between',
        )}
      >
        {children}
      </div>
      {note ? <p className="max-w-xl text-[12px] leading-relaxed text-ink-400">{note}</p> : null}
    </div>
  );
}

/** A framed surface that hosts a specimen. */
export function Canvas({
  children,
  className,
  tone = 'white',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'white' | 'canvas' | 'emerald';
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-ink-200/80 p-6',
        tone === 'white' && 'bg-white',
        tone === 'canvas' && 'bg-surface-canvas',
        tone === 'emerald' && 'border-emerald-800 bg-emerald-950',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A colour swatch with its name and hex value. */
export function Swatch({
  name,
  hex,
  scale,
  className,
}: {
  name: string;
  hex: string;
  scale?: string;
  className?: string;
}) {
  return (
    <div className={cn('w-[104px] shrink-0', className)}>
      <div
        className="h-16 w-full rounded-xl border border-black/5"
        style={{ backgroundColor: hex }}
        aria-hidden
      />
      <p className="mt-2 text-[12px] font-semibold text-ink-800">{name}</p>
      <p className="font-mono text-[11px] uppercase text-ink-400">{hex}</p>
      {scale ? <p className="mt-0.5 text-[11px] text-ink-400">{scale}</p> : null}
    </div>
  );
}

/** A labelled token row — name, value and usage. */
export function TokenRow({
  name,
  value,
  usage,
  preview,
}: {
  name: string;
  value: string;
  usage?: string;
  preview?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 border-t border-ink-100 py-3 first:border-t-0">
      {preview ? <div className="shrink-0">{preview}</div> : null}
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[12px] font-medium text-ink-900">{name}</p>
        {usage ? <p className="mt-0.5 text-[12px] text-ink-500">{usage}</p> : null}
      </div>
      <p className="shrink-0 font-mono text-[12px] uppercase text-ink-500">{value}</p>
    </div>
  );
}

/** A grey chip holding a code value. */
export function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-700">
      {children}
    </code>
  );
}
