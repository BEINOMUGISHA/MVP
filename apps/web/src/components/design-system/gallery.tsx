'use client';

import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  CircleDollarSign,
  Home,
  LayoutDashboard,
  Search,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import * as React from 'react';

import { Logo, LogoMark, Wordmark } from '@/components/brand/logo';
import { StatCard, DashboardCard } from '@/components/dashboard/stat-card';
import { Canvas, Section, Specimen, Swatch, TokenRow } from '@/components/design-system/primitives';
import { Counter, Reveal } from '@/components/motion';
import { PropertyCard } from '@/components/property/property-card';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/toggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Field, FieldGroup } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select } from '@/components/ui/select';
import {
  Skeleton,
  SkeletonPropertyCard,
  SkeletonStatCard,
  SkeletonTableRow,
  SkeletonText,
} from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { designTokens } from '@webinfo-net/design-tokens';

const NAV_LINKS = [
  { id: 'brand', label: 'Brand' },
  { id: 'colour', label: 'Colour' },
  { id: 'typography', label: 'Typography' },
  { id: 'spacing', label: 'Spacing' },
  { id: 'radius', label: 'Radius' },
  { id: 'shadows', label: 'Shadows' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'forms', label: 'Forms' },
  { id: 'dropdowns', label: 'Dropdowns' },
  { id: 'cards', label: 'Cards' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'dialogs', label: 'Dialogs' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'loading', label: 'Loading' },
  { id: 'states', label: 'Empty & error' },
];

const { palette, surface, semanticColors, typography, radii, shadows, spacing, layout, motion } =
  designTokens;

/**
 * The design system gallery.
 *
 * Every value on this page is read from `@webinfo-net/design-tokens` at
 * runtime, so the specification cannot drift from the tokens that actually
 * ship. Change a token and this page changes with it.
 *
 * Two query parameters are supported:
 *   • `?section=buttons` — deep-links to a section.
 *   • `?only=buttons`   — renders that section on its own, with the page
 *     chrome hidden. Used for component reviews and screenshot pipelines.
 */
export function DesignSystemGallery({
  only,
  section,
}: {
  /** Section to render on its own, from `?only=`. */
  only?: string;
  /** Section to deep-link to, from `?section=`. */
  section?: string;
}) {
  const [activeSection, setActiveSection] = React.useState('brand');

  /**
   * The section ids that may be isolated. The value read from the URL is
   * checked against this list before it is used, so nothing from the URL
   * reaches the DOM as markup.
   */
  const sectionIds = React.useMemo(() => new Set(NAV_LINKS.map((link) => link.id)), []);

  /** The isolated section, if the page was asked for one. */
  const onlySection = only && sectionIds.has(only) ? only : null;

  React.useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -70% 0px' },
    );

    NAV_LINKS.forEach((link) => {
      const element = document.getElementById(link.id);
      if (element) {
        observer.observe(element);
      }
    });

    return () => observer.disconnect();
  }, []);

  /**
   * Deep-link handling.
   *
   * The browser resolves a `#fragment` before the stylesheet has settled, so
   * the target lands at the wrong offset. Once the layout is final we scroll
   * to the requested section ourselves.
   *
   * `?section=buttons` deep-links to a section; `?only=buttons` renders that
   * section on its own, with the page chrome hidden — used for component
   * reviews and screenshot pipelines.
   */
  React.useEffect(() => {
    const requested = section ?? window.location.hash.replace(/^#/, '');

    if (!requested) {
      return;
    }

    let timer = 0;

    const scrollToSection = () => {
      const element = document.getElementById(requested);
      if (!element) {
        return;
      }
      // `instant` ignores the global smooth-scroll rule, so the position is
      // settled the moment it is set.
      element.scrollIntoView({ behavior: 'instant', block: 'start' });
      setActiveSection(requested);
    };

    // One frame for layout, then a beat for fonts and images.
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(scrollToSection, 200);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [section]);

  return (
    <div className="bg-surface-canvas">
      {onlySection ? (
        <style
          // The section id is validated against `sectionIds` above, so it can
          // only ever be one of the ids in this file.
          dangerouslySetInnerHTML={{
            __html: `[data-ds-chrome]{display:none!important}section[id]:not(#${onlySection}){display:none!important}`,
          }}
        />
      ) : null}

      {/* Hero */}
      <div data-ds-chrome className="bg-brand-wash border-b border-ink-200">
        <div className="container-page py-14 sm:py-20">
          <Badge variant="soft" size="sm">
            v1.0 · December 2026
          </Badge>
          <h1 className="mt-4 font-display text-display-sm font-extrabold tracking-[-0.028em] text-ink-900">
            WEB INFO-NET
            <span className="block text-emerald-700">Design System</span>
          </h1>
          <p className="mt-4 max-w-2xl text-body-lg text-ink-600">
            The complete visual language of the product: brand identity, tokens, typography and
            every reusable component. Built inside the application, so what is documented here is
            exactly what ships.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { label: 'Design tokens', value: '207 variables' },
              { label: 'Components', value: '18 primitives' },
              { label: 'Breakpoints', value: '5 · mobile-first' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-ink-200/80 bg-white px-5 py-4 shadow-xs"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  {item.label}
                </p>
                <p className="mt-1.5 font-display text-h4 font-extrabold text-ink-900">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky index */}
      <div
        data-ds-chrome
        className="sticky top-[4.5rem] z-30 border-b border-ink-200 bg-surface-canvas/90 backdrop-blur-md"
      >
        <div className="container-page flex gap-1 overflow-x-auto py-2.5">
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className={cn(
                'shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors',
                activeSection === link.id
                  ? 'bg-emerald-900 text-white'
                  : 'text-ink-500 hover:bg-ink-100 hover:text-ink-800',
              )}
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>

      <div className="container-page">
        {/* ---------------- Brand ---------------- */}
        <Section
          id="brand"
          title="Brand identity"
          description="The mark is a gold roofline over a white W monogram in a deep emerald tile — property over brand in one shape, legible down to 16 pixels."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Canvas>
              <Specimen label="Lockup" note="The default lockup for the public site header.">
                <Logo size="lg" showDescriptor />
              </Specimen>
              <Specimen label="Compact" className="mt-8">
                <Logo size="md" />
                <Logo size="sm" />
              </Specimen>
            </Canvas>

            <Canvas tone="emerald">
              <Specimen label="Inverse" note="For emerald and photographic surfaces.">
                <Logo tone="inverse" size="lg" showDescriptor />
              </Specimen>
              <Specimen label="Glyph only" className="mt-8">
                <LogoMark size={64} variant="glyph" />
                <LogoMark size={40} variant="glyph" />
                <LogoMark size={24} variant="glyph" />
              </Specimen>
            </Canvas>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Canvas>
              <Specimen
                label="Wordmark"
                note="Manrope ExtraBold, with the second half at SemiBold."
              >
                <Wordmark size="lg" />
                <Wordmark size="md" />
                <Wordmark size="sm" />
              </Specimen>
            </Canvas>
            <Canvas>
              <Specimen label="Favicon" note="Generated at app/icon.svg — bolder strokes for 16px.">
                <div className="flex items-center gap-4">
                  <span className="flex size-16 items-center justify-center rounded-2xl bg-white ring-1 ring-ink-200">
                    <LogoMark size={56} />
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-white ring-1 ring-ink-200">
                    <LogoMark size={28} />
                  </span>
                </div>
              </Specimen>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Colour ---------------- */}
        <Section
          id="colour"
          title="Colour"
          description="Three brand families carry the product: deep emerald for structure, action green for momentum, warm gold for premium moments. Everything else is neutral."
        >
          {(
            [
              ['Emerald', palette.emerald, 'Brand spine — surfaces, headings, navigation'],
              ['Green', palette.green, 'Action — calls to action, positive momentum'],
              ['Gold', palette.gold, 'Premium accent — tiers, highlights, never bulk surface'],
              ['Ink', palette.ink, 'Neutral ramp — text, borders, muted surfaces'],
            ] as const
          ).map(([name, family, usage]) => (
            <div key={name} className="mb-8 last:mb-0">
              <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <p className="font-display text-h5 font-bold text-ink-900">{name}</p>
                <p className="text-[13px] text-ink-500">{usage}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {Object.entries(family as Record<string, string>).map(([shade, hex]) => (
                  <Swatch key={shade} name={`${name} ${shade}`} hex={hex} />
                ))}
              </div>
            </div>
          ))}

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Surfaces</p>
              <div className="flex flex-wrap gap-3">
                {Object.entries(surface).map(([name, hex]) => (
                  <Swatch key={name} name={`surface.${name}`} hex={hex} />
                ))}
              </div>
            </Canvas>

            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Semantic</p>
              <div className="flex flex-wrap gap-3">
                {Object.entries(semanticColors).map(([name, value]) => (
                  <Swatch
                    key={name}
                    name={name}
                    hex={value.DEFAULT}
                    scale={`light ${value.light} · dark ${value.dark}`}
                  />
                ))}
              </div>
              <p className="mt-4 text-[12px] leading-relaxed text-ink-500">
                Semantic colour never replaces emerald for structure — it only reports state.
              </p>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Typography ---------------- */}
        <Section
          id="typography"
          title="Typography"
          description="Manrope sets headings; Inter sets body copy and interfaces. Sizes are fluid between mobile and desktop so headings scale with the viewport instead of jumping at a breakpoint."
        >
          <Canvas>
            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Display — Manrope
                </p>
                <p className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink-900">
                  Manrope
                </p>
                <p className="mt-1 text-[13px] text-ink-500">
                  200–800 variable · headings, numerals, wordmark
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Body — Inter
                </p>
                <p className="mt-2 font-sans text-3xl font-medium tracking-[-0.02em] text-ink-900">
                  Inter
                </p>
                <p className="mt-1 text-[13px] text-ink-500">
                  100–900 variable · body, labels, forms, data
                </p>
              </div>
            </div>

            <div className="border-t border-ink-100 pt-5">
              {Object.entries(typography.typeScale).map(([key, style]) => (
                <div
                  key={key}
                  className="flex flex-col gap-2 border-t border-ink-100 py-5 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-6"
                >
                  <div className="w-full shrink-0 sm:w-32">
                    <p className="font-mono text-[12px] font-semibold text-emerald-700">{key}</p>
                    <p className="mt-0.5 font-mono text-[11px] uppercase text-ink-400">
                      {style.fontWeight} · {style.lineHeight}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        style.fontFamily === 'display' ? 'font-display' : 'font-sans',
                        'text-ink-900',
                      )}
                      style={{
                        fontSize: style.size,
                        lineHeight: style.lineHeight,
                        fontWeight: style.fontWeight,
                        letterSpacing: style.letterSpacing,
                      }}
                    >
                      Property agency and management
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Canvas>
        </Section>

        {/* ---------------- Spacing ---------------- */}
        <Section
          id="spacing"
          title="Spacing & sizing"
          description="A 4px base unit keeps every gap on the same rhythm. Layout tokens hold the page gutters, section cadence and card padding so screens do not invent their own."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Scale</p>
              <div className="flex flex-col gap-2">
                {(['1', '2', '3', '4', '5', '6', '8', '10', '12', '16'] as const).map((key) => (
                  <div key={key} className="flex items-center gap-3">
                    <span className="w-10 shrink-0 font-mono text-[11px] text-ink-400">{key}</span>
                    <span
                      className="h-2.5 rounded-sm bg-emerald-700"
                      style={{ width: spacing[key as keyof typeof spacing] }}
                    />
                    <span className="font-mono text-[11px] uppercase text-ink-500">
                      {spacing[key as keyof typeof spacing]}
                    </span>
                  </div>
                ))}
              </div>
            </Canvas>

            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Layout tokens</p>
              <div>
                <TokenRow
                  name="layout.container"
                  value={layout.container}
                  usage="Page content width"
                />
                <TokenRow
                  name="layout.gutter"
                  value={layout.gutter.base}
                  usage="Mobile page gutter"
                />
                <TokenRow
                  name="layout.section"
                  value={layout.section.base}
                  usage="Vertical section rhythm"
                />
                <TokenRow
                  name="layout.card-padding"
                  value={layout.cardPadding.md}
                  usage="Card interior"
                />
                <TokenRow
                  name="layout.header-height"
                  value={layout.headerHeight}
                  usage="Sticky header"
                />
                <TokenRow
                  name="layout.sidebar-width"
                  value={layout.sidebarWidth}
                  usage="Dashboard sidebar"
                />
                <TokenRow
                  name="layout.touch-target"
                  value={layout.touchTarget}
                  usage="Minimum mobile target"
                />
                <TokenRow name="layout.prose" value={layout.prose} usage="Readable text column" />
              </div>
            </Canvas>
          </div>

          <div className="mt-6">
            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">
                Responsive behaviour
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  {
                    name: 'Mobile',
                    range: '0 – 639px',
                    notes: ['Single column', '44px controls', 'Bottom tab bar'],
                  },
                  {
                    name: 'Tablet',
                    range: '640 – 1023px',
                    notes: ['Two column grids', 'Sidebar collapses', 'Gutter 2rem'],
                  },
                  {
                    name: 'Desktop',
                    range: '1024px +',
                    notes: ['Fixed sidebar', 'Top bar search', 'Gutter 2.5–3rem'],
                  },
                ].map((breakpoint) => (
                  <div
                    key={breakpoint.name}
                    className="rounded-xl border border-ink-200 bg-ink-50/60 p-4"
                  >
                    <p className="font-display text-h5 font-bold text-ink-900">{breakpoint.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] uppercase text-ink-400">
                      {breakpoint.range}
                    </p>
                    <ul className="mt-3 flex flex-col gap-1.5">
                      {breakpoint.notes.map((note) => (
                        <li key={note} className="text-[13px] text-ink-600">
                          · {note}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Radius ---------------- */}
        <Section
          id="radius"
          title="Border radius"
          description="12px is the default control radius. Soft enough to feel premium, tight enough to avoid the bubbly consumer-app look."
        >
          <Canvas>
            <div className="flex flex-wrap gap-4">
              {Object.entries(radii).map(([key, value]) => (
                <div key={key} className="w-24 text-center">
                  <div
                    className="flex h-20 w-24 items-center justify-center border-2 border-emerald-700 bg-emerald-50"
                    style={{ borderRadius: value }}
                  >
                    <span className="font-mono text-[10px] text-emerald-800">{value}</span>
                  </div>
                  <p className="mt-2 text-[12px] font-semibold text-ink-800">{key}</p>
                </div>
              ))}
            </div>
          </Canvas>
        </Section>

        {/* ---------------- Shadows ---------------- */}
        <Section
          id="shadows"
          title="Shadows"
          description="Shadows are tinted with the brand emerald, not neutral black, so lifted surfaces stay part of the same world as the canvas."
        >
          <Canvas>
            <div className="flex flex-wrap gap-5">
              {Object.entries(shadows)
                .filter(([key]) => key !== 'none')
                .map(([key, value]) => (
                  <div key={key} className="w-32 text-center">
                    <div
                      className="flex h-24 w-32 items-center justify-center rounded-xl bg-white text-[11px] font-semibold text-ink-600"
                      style={{ boxShadow: value }}
                    >
                      {key}
                    </div>
                    <p className="mt-2 font-mono text-[10px] uppercase text-ink-400">
                      shadow-{key}
                    </p>
                  </div>
                ))}
            </div>
          </Canvas>
        </Section>

        {/* ---------------- Buttons ---------------- */}
        <Section
          id="buttons"
          title="Buttons"
          description="Variants map to intent, not colour. Action green and gold are reserved — a screen shows at most one action-green button, or nothing reads as primary."
        >
          <Canvas>
            <Specimen label="Variants">
              <Button variant="primary">Primary</Button>
              <Button variant="action">Action</Button>
              <Button variant="gold">Gold</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="link">Link</Button>
              <Button variant="danger">Danger</Button>
            </Specimen>

            <Specimen label="Sizes" className="mt-8">
              <Button size="xs">Extra small</Button>
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <Button size="xl">Extra large</Button>
            </Specimen>

            <Specimen label="With icons" className="mt-8">
              <Button variant="primary">
                <Building2 aria-hidden />
                List a property
              </Button>
              <Button variant="outline">
                <Search aria-hidden />
                Search
              </Button>
              <Button variant="ghost" size="icon" aria-label="Search">
                <Search aria-hidden />
              </Button>
              <Button variant="outline" size="icon" aria-label="Search">
                <Search aria-hidden />
              </Button>
            </Specimen>

            <Specimen label="States" className="mt-8">
              <Button variant="primary" loading loadingText="Saving…">
                Save listing
              </Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
              <Button variant="outline" disabled>
                Disabled
              </Button>
              <Button variant="action">Get started</Button>
            </Specimen>
          </Canvas>
        </Section>

        {/* ---------------- Forms ---------------- */}
        <Section
          id="forms"
          title="Form fields"
          description="Every control shares one 44px height so stacked forms align. Labels, hints and errors are wired to the control for screen readers."
        >
          <Canvas>
            <div className="grid gap-8 lg:grid-cols-2">
              <div className="flex flex-col gap-5">
                <Field htmlFor="demo-name" label="Full name" required>
                  <Input id="demo-name" placeholder="Innocent Beinomugisha" />
                </Field>

                <Field
                  htmlFor="demo-email"
                  label="Email address"
                  hint="We use this to send listing updates."
                  action={
                    <a href="#" className="font-semibold text-emerald-700 hover:underline">
                      Change
                    </a>
                  }
                >
                  <Input id="demo-email" type="email" placeholder="name@agency.co.ug" />
                </Field>

                <Field
                  htmlFor="demo-error"
                  label="Phone number"
                  error="Enter a valid Ugandan number, e.g. 0772 000 000"
                >
                  <Input id="demo-error" invalid defaultValue="0400" prefix="+256" />
                </Field>

                <Field htmlFor="demo-price" label="Monthly rent">
                  <Input id="demo-price" prefix="UGX" placeholder="1,200,000" inputMode="numeric" />
                </Field>

                <Field htmlFor="demo-disabled" label="Agency licence (locked)">
                  <Input id="demo-disabled" disabled defaultValue="Verified by WEB INFO-NET" />
                </Field>
              </div>

              <div className="flex flex-col gap-5">
                <Field htmlFor="demo-type" label="Property type">
                  <Select
                    id="demo-type"
                    defaultValue="apartment"
                    options={[
                      { value: 'apartment', label: 'Apartment' },
                      { value: 'house', label: 'House' },
                      { value: 'bungalow', label: 'Bungalow' },
                      { value: 'land', label: 'Land' },
                      { value: 'commercial-shop', label: 'Commercial shop' },
                    ]}
                  />
                </Field>

                <Field htmlFor="demo-district" label="District">
                  <Select
                    id="demo-district"
                    defaultValue="kampala"
                    options={[
                      { value: 'kampala', label: 'Kampala' },
                      { value: 'wakiso', label: 'Wakiso' },
                      { value: 'mukono', label: 'Mukono' },
                      { value: 'gulu', label: 'Gulu' },
                    ]}
                  />
                </Field>

                <Field htmlFor="demo-notes" label="Description">
                  <Textarea
                    id="demo-notes"
                    placeholder="Tell tenants about the compound, the neighbourhood and the water source…"
                  />
                </Field>

                <FieldGroup columns={2}>
                  <Field htmlFor="demo-beds" label="Bedrooms">
                    <Input id="demo-beds" defaultValue="3" inputMode="numeric" />
                  </Field>
                  <Field htmlFor="demo-baths" label="Bathrooms">
                    <Input id="demo-baths" defaultValue="2" inputMode="numeric" />
                  </Field>
                </FieldGroup>

                <div className="flex flex-col gap-4 rounded-xl border border-ink-200 bg-ink-50/60 p-4">
                  <Checkbox
                    label="Water available"
                    description="Borehole or metered connection on site."
                    defaultChecked
                  />
                  <Switch
                    label="Publish immediately"
                    description="Listings are reviewed before they go live."
                    defaultChecked
                  />
                </div>
              </div>
            </div>
          </Canvas>
        </Section>

        {/* ---------------- Dropdowns ---------------- */}
        <Section
          id="dropdowns"
          title="Dropdowns"
          description="Native selects open the OS picker on mobile — what Android users expect. The menu handles pointer, Escape, arrow keys and focus restoration."
        >
          <Canvas>
            <div className="flex flex-wrap items-center gap-6">
              <div className="w-full max-w-xs">
                <Field htmlFor="demo-select" label="Native select">
                  <Select
                    id="demo-select"
                    defaultValue="rent"
                    options={[
                      { value: 'sale', label: 'For Sale' },
                      { value: 'rent', label: 'For Rent' },
                      { value: 'lease', label: 'For Lease' },
                    ]}
                  />
                </Field>
              </div>

              <DropdownMenu
                label="Listing actions"
                trigger={
                  <DropdownMenuTrigger>
                    More actions
                    <ChevronDown className="size-4 text-ink-400" aria-hidden />
                  </DropdownMenuTrigger>
                }
              >
                <DropdownMenuContent>
                  <DropdownMenuLabel>Listing</DropdownMenuLabel>
                  <DropdownMenuItem selected>Edit details</DropdownMenuItem>
                  <DropdownMenuItem>Duplicate listing</DropdownMenuItem>
                  <DropdownMenuItem>Share</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive>Archive listing</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Canvas>
        </Section>

        {/* ---------------- Cards ---------------- */}
        <Section
          id="cards"
          title="Cards"
          description="The price is the loudest element on a listing card, one badge sits on the image, and the agency is always named — trust travels with the listing."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Canvas tone="canvas">
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Property card</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <PropertyCard
                  title="3 Bedroom House for Rent — Ntinda"
                  location="Ntinda, Kampala"
                  price="UGX 1,200,000"
                  priceSuffix="per month"
                  propertyType="House"
                  bedrooms={3}
                  bathrooms={2}
                  area={180}
                  amenities={['Fenced compound', 'Borehole', 'Parking']}
                  imageUrl="/placeholder/property-1.svg"
                  isVerified
                  agency={{ name: 'Beinom Properties', verified: true }}
                  listedAt="2 days ago"
                />
                <PropertyCard
                  title="Serviced Apartment — Kololo"
                  location="Kololo, Kampala"
                  price="UGX 2,450,000"
                  priceSuffix="per month"
                  propertyType="Serviced Apartment"
                  bedrooms={2}
                  bathrooms={2}
                  amenities={['Gym', 'Generator']}
                  imageUrl="/placeholder/property-2.svg"
                  isNew
                  listedAt="Listed today"
                />
              </div>
            </Canvas>

            <Canvas tone="canvas">
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Row variant</p>
              <PropertyCard
                variant="row"
                title="Commercial Shop — Kisementi"
                location="Kisementi, Kampala"
                price="UGX 85,000,000"
                propertyType="Commercial Shop"
                area={220}
                imageUrl="/placeholder/property-3.svg"
                isVerified
              />

              <p className="mb-4 mt-8 font-display text-h5 font-bold text-ink-900">
                Dashboard cards
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <StatCard
                  label="Rent collected"
                  value="UGX 48.2M"
                  delta={12}
                  deltaLabel="vs last month"
                  icon={Wallet}
                  tone="emerald"
                  footnote="82% of the April roll collected"
                />
                <StatCard
                  label="Occupancy"
                  value="91%"
                  delta={-3}
                  deltaLabel="vs last month"
                  icon={Home}
                  tone="green"
                />
              </div>
            </Canvas>
          </div>

          <div className="mt-6">
            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Dashboard panel</p>
              <DashboardCard
                title="Rent roll"
                description="April 2026 · 48 tenancies"
                action={
                  <Button size="sm" variant="outline">
                    Export
                  </Button>
                }
                flush
              >
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tenant</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[
                      ['Sarah Nakimera', 'Ntinda house', 'Paid', '1,200,000'],
                      ['Daniel Okello', 'Kololo apartment', 'Paid', '2,450,000'],
                      ['Grace Nakato', 'Mengo shop', 'Due', '850,000'],
                    ].map(([tenant, property, status, amount]) => (
                      <TableRow key={tenant}>
                        <TableCell className="font-semibold text-ink-900">{tenant}</TableCell>
                        <TableCell>{property}</TableCell>
                        <TableCell>
                          <Badge variant={status === 'Paid' ? 'action' : 'warning'} size="sm" dot>
                            {status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                          UGX {amount}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </DashboardCard>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Navigation ---------------- */}
        <Section
          id="navigation"
          title="Navigation"
          description="One nav model drives the public header, the dashboard sidebar and the mobile tab bar, so a route never appears in one surface and not the other."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Canvas tone="canvas">
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">Dashboard sidebar</p>
              <div className="overflow-hidden rounded-xl">
                <div className="flex h-14 items-center border-b border-white/10 bg-emerald-950 px-4">
                  <Logo tone="inverse" size="sm" />
                </div>
                <div className="bg-emerald-950 px-3 py-4">
                  <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
                    Overview
                  </p>
                  <p className="flex items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-[13px] font-semibold text-white">
                    <LayoutDashboard className="size-[18px] text-gold-400" aria-hidden />
                    Dashboard
                  </p>
                  <p className="mt-3 flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-white/70">
                    <Building2 className="size-[18px] text-white/50" aria-hidden />
                    Properties
                  </p>
                  <p className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-white/70">
                    <Users className="size-[18px] text-white/50" aria-hidden />
                    Tenants
                  </p>
                </div>
              </div>
            </Canvas>

            <Canvas tone="canvas">
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">
                Top bar &amp; tab bar
              </p>
              <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
                <div className="flex h-14 items-center gap-3 border-b border-ink-200 px-4">
                  <span className="flex-1 text-[15px] font-bold text-ink-900">Dashboard</span>
                  <span className="flex size-8 items-center justify-center rounded-lg border border-ink-200 text-ink-500">
                    <Search className="size-4" aria-hidden />
                  </span>
                  <Avatar name="Innocent Beinomugisha" size="sm" verified />
                </div>
                <div className="grid grid-cols-4 border-t border-ink-200 bg-white/95">
                  {['Home', 'Search', 'Manage', 'Agencies'].map((label, index) => (
                    <span
                      key={label}
                      className={cn(
                        'flex flex-col items-center gap-1 px-2 py-2.5 text-[10px] font-semibold',
                        index === 2 ? 'text-emerald-800' : 'text-ink-500',
                      )}
                    >
                      <Home className="size-5" aria-hidden />
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </Canvas>
          </div>

          <div className="mt-6">
            <Canvas>
              <p className="mb-4 font-display text-h5 font-bold text-ink-900">
                Tabs &amp; progress
              </p>
              <Tabs defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="arrears">Arrears</TabsTrigger>
                  <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
                </TabsList>
                <TabsContent value="overview">
                  <p className="text-[13px] text-ink-500">
                    Portfolio health across every property you manage.
                  </p>
                </TabsContent>
                <TabsContent value="arrears">
                  <p className="text-[13px] text-ink-500">Six tenancies are behind on rent.</p>
                </TabsContent>
                <TabsContent value="maintenance">
                  <p className="text-[13px] text-ink-500">Three open maintenance requests.</p>
                </TabsContent>
              </Tabs>

              <div className="mt-6 flex flex-col gap-4">
                <Progress label="Rent collected this month" value={82} valueLabel="82%" />
                <Progress label="Portfolio occupancy" value={91} valueLabel="91%" tone="green" />
                <Progress label="Lease renewals signed" value={64} valueLabel="64%" tone="gold" />
              </div>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Dialogs ---------------- */}
        <Section
          id="dialogs"
          title="Dialogs & modals"
          description="Built on the native dialog element, so focus trapping, Escape handling and inert background content come from the platform. On phones it becomes a bottom sheet."
        >
          <DialogDemo />
        </Section>

        {/* ---------------- Notifications ---------------- */}
        <Section
          id="notifications"
          title="Notifications"
          description="Toasts carry confirmations and background events. Errors stay until dismissed; successes fade on their own."
        >
          <ToastDemo />
        </Section>

        {/* ---------------- Loading ---------------- */}
        <Section
          id="loading"
          title="Loading states"
          description="Skeletons mirror the shape of the content they replace, so the page does not jump when the data lands."
        >
          <Canvas>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SkeletonPropertyCard />
              <SkeletonPropertyCard />
              <SkeletonStatCard />
            </div>
            <div className="mt-6 flex flex-col gap-4">
              <SkeletonText lines={3} />
              <div className="rounded-xl border border-ink-200 bg-white">
                <SkeletonTableRow columns={4} />
                <SkeletonTableRow columns={4} />
                <SkeletonTableRow columns={4} />
              </div>
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          </Canvas>
        </Section>

        {/* ---------------- States ---------------- */}
        <Section
          id="states"
          title="Empty & error states"
          description="An empty state says what belongs here and offers one next step. An error states plainly that the request failed and always offers a retry."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <Canvas>
              <div className="rounded-xl border border-ink-200">
                <EmptyState
                  icon={Building2}
                  title="No properties yet"
                  description="Add your first property and it will appear in the marketplace within minutes."
                  action={{ label: 'List a property' }}
                  secondaryAction={{ label: 'Import from CSV' }}
                />
              </div>
              <div className="mt-4 rounded-xl border border-ink-200">
                <EmptyState
                  icon={Search}
                  title="No listings match your filters"
                  description="Try widening the price range or removing the district filter."
                  action={{ label: 'Clear filters' }}
                />
              </div>
            </Canvas>

            <Canvas>
              <div className="rounded-xl border border-ink-200">
                <ErrorState
                  title="We could not load the rent roll"
                  description="The server took too long to respond. This is usually temporary."
                  onRetry={() => undefined}
                  supportAction={{ label: 'Contact support' }}
                  detail="GET /api/rent-roll — 504 Gateway Timeout (upstream timeout after 30s)"
                />
              </div>
              <div className="mt-4 rounded-xl border border-ink-200">
                <EmptyState
                  icon={AlertTriangle}
                  title="Something went wrong"
                  description="An unexpected error occurred."
                />
              </div>
            </Canvas>
          </div>
        </Section>

        {/* ---------------- Motion ---------------- */}
        <Section
          id="motion"
          title="Motion"
          description="Movement is used to explain a change, never to decorate. Durations stay short enough that the interface never feels slow."
        >
          <Canvas>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Duration
                </p>
                <div>
                  {Object.entries(motion.duration).map(([key, value]) => (
                    <TokenRow key={key} name={`duration.${key}`} value={value} />
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Easing
                </p>
                <div>
                  {Object.entries(motion.easing).map(([key, value]) => (
                    <TokenRow key={key} name={`ease.${key}`} value={value} />
                  ))}
                </div>
              </div>
            </div>
          </Canvas>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Canvas>
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                Reveal
              </p>
              <Reveal className="rounded-xl border border-ink-200 bg-surface-canvas p-4">
                <p className="text-body-sm text-ink-700">
                  This block arrives when it is scrolled into view. The distance is small on
                  purpose — sixteen pixels reads as the page settling, forty reads as decoration.
                </p>
              </Reveal>
              <p className="mt-3 text-[12px] leading-relaxed text-ink-400">
                A reveal that has already been seen does not repeat, and a visitor who has asked
                for reduced motion is given the content at once.
              </p>
            </Canvas>

            <Canvas>
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                Counter
              </p>
              <p className="font-display text-h2 font-extrabold tabular-nums text-emerald-900">
                <Counter value={12480} />
              </p>
              <p className="text-body-sm text-ink-500">Live listings</p>
              <p className="mt-3 text-[12px] leading-relaxed text-ink-400">
                A figure that counts up reads as a fact arriving rather than as a table row. The
                count is skipped for a visitor who has asked for reduced motion.
              </p>
            </Canvas>
          </div>
        </Section>
      </div>
    </div>
  );
}

/** Live dialog demonstration. */
function DialogDemo() {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Canvas>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Building2 aria-hidden />
            New property
          </Button>
          <Button variant="outline" onClick={() => setOpen(true)}>
            <CircleDollarSign aria-hidden />
            Record a payment
          </Button>
        </div>
      </Canvas>

      <Dialog open={open} onOpenChange={setOpen} label="New property">
        <DialogHeader>
          <DialogTitle>New property</DialogTitle>
          <DialogDescription>
            Add the basics now — photos, rent and documents can follow.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-5">
            <Field htmlFor="dialog-title" label="Property title" required>
              <Input id="dialog-title" placeholder="3 Bedroom House for Rent — Ntinda" />
            </Field>
            <FieldGroup columns={2}>
              <Field htmlFor="dialog-type" label="Type">
                <Select
                  id="dialog-type"
                  options={[
                    { value: 'house', label: 'House' },
                    { value: 'apartment', label: 'Apartment' },
                    { value: 'land', label: 'Land' },
                  ]}
                />
              </Field>
              <Field htmlFor="dialog-rent" label="Monthly rent">
                <Input id="dialog-rent" prefix="UGX" placeholder="1,200,000" />
              </Field>
            </FieldGroup>
            <Field htmlFor="dialog-notes" label="Notes">
              <Textarea id="dialog-notes" rows={3} placeholder="Fenced compound, borehole…" />
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => setOpen(false)}>
            Save draft
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}

/** Live toast demonstration. */
function ToastDemo() {
  const { toast } = useToast();

  return (
    <Canvas>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() =>
            toast({
              title: 'Listing published',
              description: 'Your Ntinda property is now live in the marketplace.',
              variant: 'success',
            })
          }
        >
          <Check aria-hidden />
          Success
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              title: 'Rent payment recorded',
              description: 'UGX 1,200,000 from Sarah Nakimera.',
              variant: 'default',
            })
          }
        >
          <TrendingUp aria-hidden />
          Default
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              title: '3 photos failed to upload',
              description: 'The listing was saved without them. Try again.',
              variant: 'warning',
              duration: 0,
            })
          }
        >
          <AlertTriangle aria-hidden />
          Warning
        </Button>
        <Button
          variant="danger"
          onClick={() =>
            toast({
              title: 'Could not reach the server',
              description: 'Your changes were not saved. Check your connection.',
              variant: 'danger',
              duration: 0,
            })
          }
        >
          Error
        </Button>
      </div>
    </Canvas>
  );
}
