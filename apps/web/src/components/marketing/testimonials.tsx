import { Quote, Star } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * A customer testimonial.
 */
export interface Testimonial {
  name: string;
  role: string;
  location: string;
  quote: string;
  /** Initials used for the avatar. */
  initials: string;
  rating?: number;
}

/**
 * The testimonial band.
 *
 * Deliberately not a carousel. A visitor reading three or four short quotes
 * should be able to scan them without waiting for a slide, and a carousel on a
 * marketing page is a common source of accidental clicks.
 */
export interface TestimonialsProps {
  testimonials: Testimonial[];
  className?: string;
}

export function Testimonials({ testimonials, className }: TestimonialsProps) {
  return (
    <div className={cn('grid gap-5 md:grid-cols-2 lg:grid-cols-3', className)}>
      {testimonials.map((testimonial) => (
        <figure
          key={testimonial.name}
          className="flex h-full flex-col gap-4 rounded-2xl border border-ink-200/80 bg-white p-6 shadow-sm transition-shadow duration-200 hover:shadow-md"
        >
          <Quote className="size-7 text-emerald-100" aria-hidden />

          <blockquote className="flex-1">
            <p className="text-body leading-relaxed text-ink-700">{testimonial.quote}</p>
          </blockquote>

          {testimonial.rating ? (
            <p className="flex items-center gap-0.5" aria-label={`${testimonial.rating} out of 5`}>
              {Array.from({ length: testimonial.rating }, (_, index) => (
                <Star key={index} className="size-4 fill-gold-400 text-gold-400" aria-hidden />
              ))}
            </p>
          ) : null}

          <figcaption className="flex items-center gap-3 border-t border-ink-100 pt-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-[13px] font-bold text-white">
              {testimonial.initials}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[14px] font-bold text-ink-900">
                {testimonial.name}
              </span>
              <span className="block truncate text-[12px] text-ink-500">
                {testimonial.role} · {testimonial.location}
              </span>
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
