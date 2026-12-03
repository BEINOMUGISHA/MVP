import { Building2, KeyRound, MapPin, ShieldCheck } from 'lucide-react';

import { PropertyCard } from '@/components/property/property-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PROPERTY_TYPE_LABELS } from '@webinfo-net/shared';

const FEATURED_PROPERTY_TYPES = [
  'apartment',
  'house',
  'flat',
  'bungalow',
  'commercial-shop',
  'land',
] as const;

const FEATURES = [
  {
    icon: Building2,
    title: 'A marketplace built for Uganda',
    description:
      'Every listing is tied to a real agency and agent, with Kampala, Wakiso and 30+ districts covered.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified agencies',
    description:
      'Agencies are verified before they can publish, so you deal with businesses that exist.',
  },
  {
    icon: KeyRound,
    title: 'Property management included',
    description: 'Leases, rent collection, arrears tracking and maintenance requests in one place.',
  },
  {
    icon: MapPin,
    title: 'Search that understands rent and sale',
    description:
      'Filter by district, area, bedrooms, amenities and budget — with prices in Ugandan shillings.',
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b bg-gradient-to-b from-brand-50 to-background">
        <div className="container-page grid gap-10 py-16 lg:grid-cols-2 lg:py-24">
          <div className="flex flex-col justify-center gap-6">
            <Badge variant="outline" className="w-fit">
              Uganda&rsquo;s property marketplace
            </Badge>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Find the right property.
              <span className="block text-primary">Manage it properly.</span>
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              WEB INFO-NET connects buyers, tenants and landlords with verified agencies across
              Uganda — and gives agencies the tools to manage the properties they look after.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg">Browse listings</Button>
              <Button size="lg" variant="outline">
                List a property
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURED_PROPERTY_TYPES.map((type) => (
              <Card key={type} className="flex flex-col justify-between">
                <CardHeader>
                  <CardTitle className="text-base">{PROPERTY_TYPE_LABELS[type]}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>
                    Browse {PROPERTY_TYPE_LABELS[type].toLowerCase()} listings from verified Uganda
                    agencies.
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <Card key={feature.title}>
              <CardHeader>
                <feature.icon className="h-6 w-6 text-primary" aria-hidden />
                <CardTitle className="text-base">{feature.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription>{feature.description}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-t bg-muted/40">
        <div className="container-page py-16">
          <div className="mb-8 flex flex-col gap-2">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Latest listings</h2>
            <p className="text-muted-foreground">
              Fresh properties added by agencies across the country.
            </p>
          </div>
          <PropertyCard
            title="3 Bedroom House for Rent — Ntinda, Kampala"
            location="Ntinda, Kampala"
            price="UGX 1,200,000/month"
            propertyType="House"
            amenities={['Fenced compound', 'Borehole', 'Parking']}
          />
          <p className="mt-6 text-sm text-muted-foreground">
            Listings appear here once a Convex deployment is connected — see{' '}
            <code className="font-mono">README.md</code> for setup.
          </p>
        </div>
      </section>
    </>
  );
}
