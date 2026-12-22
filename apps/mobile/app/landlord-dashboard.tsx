import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';

import kampalaPortfolio from '../assets/kampala-portfolio.jpg';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { ScrollScreen } from '@/components/ui/screen';
import { Caption, Display, Overline, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { getMyLandlordPortfolio } from '@/lib/role-dashboard';
import { useSession } from '@/providers/session-provider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Signed-in landlord's portfolio home, sourced from the ownership-scoped query. */
export default function LandlordDashboardScreen() {
  const portfolio = useAsync(() => getMyLandlordPortfolio(), []);
  const { user } = useSession();

  if (portfolio.loading) {
    return (
      <ScrollScreen>
        <LoadingState label="Loading your properties…" />
      </ScrollScreen>
    );
  }
  if (portfolio.error || !portfolio.data) {
    return (
      <ScrollScreen>
        <ErrorState
          message={portfolio.error ?? 'Your portfolio could not be loaded.'}
          onRetry={portfolio.reload}
        />
      </ScrollScreen>
    );
  }

  const portfolios = portfolio.data;
  const properties = portfolios.flatMap((item) => item.properties);
  const totalProperties = portfolios.reduce((total, item) => total + item.totalProperties, 0);
  const occupied = portfolios.reduce((total, item) => total + item.occupiedProperties, 0);
  const income = portfolios.reduce((total, item) => total + item.totalIncome, 0);
  const occupancy = totalProperties ? Math.round((occupied / totalProperties) * 100) : 0;
  const firstName = user?.fullName.trim().split(/\s+/)[0] || 'there';
  const portfolioName = portfolios[0]?.landlord.companyName ?? portfolios[0]?.landlord.fullName;
  const vacant = Math.max(0, totalProperties - occupied);
  const firstUse = portfolios.length === 0 || totalProperties === 0;

  return (
    <ScrollScreen contentContainerClassName="gap-4 px-4 pb-8 pt-3">
      <View className="flex-row items-center justify-between">
        <View>
          <Overline className="text-primary">LANDLORD PORTAL</Overline>
          <Caption className="mt-1">Your portfolio dashboard</Caption>
        </View>
        <Link href="/notifications" asChild>
          <Button
            variant="outline"
            className="size-11 min-h-11 px-0"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={19} color="#173D33" />
          </Button>
        </Link>
      </View>

      <View className="overflow-hidden rounded-[26px] bg-[#102b25] p-5">
        <Image
          source={kampalaPortfolio}
          contentFit="cover"
          cachePolicy="memory-disk"
          accessibilityLabel="Homes and apartments in Uganda"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        />
        <View className="absolute inset-0 bg-[#102b25]/85" />
        <View className="absolute -right-12 -top-16 size-48 rounded-full border border-white/10 bg-white/[0.03]" />
        <View className="absolute -bottom-24 right-20 size-48 rounded-full border border-white/[0.08]" />
        <View className="relative gap-4">
          <View className="flex-row items-center justify-between gap-3">
            <View className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">
              <Text className="text-[11px] font-semibold text-[#e5f6d3]">
                {firstUse ? 'Portfolio link pending' : 'Portfolio connected'}
              </Text>
            </View>
            <View className="size-10 items-center justify-center rounded-xl bg-white/10">
              <Ionicons name="home-outline" size={20} color="#d8f1ad" />
            </View>
          </View>
          <View>
            <Text className="text-sm font-medium text-emerald-100/75">Welcome, {firstName}</Text>
            <Text className="mt-1 font-display text-[27px] font-extrabold leading-8 tracking-tight text-white">
              {firstUse ? 'Your portfolio is ready.' : 'Your portfolio, at a glance.'}
            </Text>
            <Text className="mt-2 text-[13px] leading-5 text-emerald-50/75">
              {firstUse
                ? 'Ask your managing agency to connect your landlord record to this account.'
                : `${portfolioName ?? 'Your properties'} · occupancy and rent updates in one place.`}
            </Text>
          </View>
          {firstUse ? (
            <View className="flex-row flex-wrap gap-2">
              <Link href="/support" asChild>
                <Button variant="gold" className="min-h-11">
                  <Ionicons name="help-circle-outline" size={17} color="#173D33" />
                  <Text className="font-semibold text-emerald-950">Ask for account help</Text>
                </Button>
              </Link>
              <Link href="/guide" asChild>
                <Button variant="outline" className="border-white/20 bg-white/10">
                  <Text className="font-semibold text-white">Quick guide</Text>
                </Button>
              </Link>
            </View>
          ) : null}
        </View>
      </View>

      <View className="flex-row flex-wrap gap-3">
        <MetricTile
          label="Properties"
          value={String(totalProperties)}
          detail={firstUse ? 'Waiting for agency link' : 'On your portfolio'}
          icon="business-outline"
          tint="emerald"
        />
        <MetricTile
          label="Occupied"
          value={firstUse ? '—' : String(occupied)}
          detail={firstUse ? 'Available after linking' : `${vacant} vacant`}
          icon="checkmark-circle-outline"
          tint="green"
        />
        <MetricTile
          label="Rent collected"
          value={firstUse ? '—' : formatCurrency(income)}
          detail={firstUse ? 'Agency-reported payments' : 'Payments on record'}
          icon="cash-outline"
          tint="gold"
        />
        <MetricTile
          label="Occupancy"
          value={firstUse ? '—' : `${occupancy}%`}
          detail={firstUse ? 'Available after linking' : 'Active leases'}
          icon="stats-chart-outline"
          tint="blue"
        />
      </View>

      {!firstUse ? (
        <Card>
          <CardContent className="gap-3">
            <View className="flex-row items-start justify-between gap-4">
              <View className="flex-1 gap-1">
                <Overline>PORTFOLIO HEALTH</Overline>
                <SectionTitle>Occupancy overview</SectionTitle>
                <Caption>Properties with an active lease.</Caption>
              </View>
              <View className="size-14 items-center justify-center rounded-full border-[5px] border-emerald-100 bg-white">
                <Text className="text-sm font-extrabold text-primary">{occupancy}%</Text>
              </View>
            </View>
            <View className="h-3 overflow-hidden rounded-full bg-secondary">
              <View
                className="h-full rounded-full bg-[#2eaa76]"
                style={{ width: `${occupancy}%` }}
              />
            </View>
            <View className="flex-row justify-between">
              <Caption>{occupied} occupied</Caption>
              <Caption>{vacant} vacant</Caption>
            </View>
          </CardContent>
        </Card>
      ) : null}

      <View className="gap-3">
        <View className="flex-row items-end justify-between gap-3">
          <View className="flex-1 gap-1">
            <Overline>YOUR PORTFOLIO</Overline>
            <SectionTitle>Your properties</SectionTitle>
          </View>
          {!firstUse ? (
            <View className="rounded-full bg-emerald-50 px-2.5 py-1.5">
              <Text className="text-xs font-bold text-emerald-900">
                {totalProperties} {totalProperties === 1 ? 'property' : 'properties'}
              </Text>
            </View>
          ) : null}
        </View>

        {firstUse ? (
          <Card className="border-dashed border-ink-200 bg-white">
            <CardContent className="items-center gap-3 px-6 py-7">
              <View className="size-14 items-center justify-center rounded-2xl bg-emerald-50">
                <Ionicons name="business-outline" size={25} color="#17785B" />
              </View>
              <Text className="text-center font-display text-lg font-bold text-foreground">
                No property linked yet
              </Text>
              <Caption className="max-w-[290px] text-center">
                Your managing agency links properties to your landlord record. Once connected, your
                home, occupancy and rent updates will show here.
              </Caption>
              <View className="mt-1 w-full gap-2">
                <Link href="/support" asChild>
                  <Button className="w-full">
                    <Text className="font-semibold text-primary-foreground">
                      Get help linking my account
                    </Text>
                  </Button>
                </Link>
                <Link href="/guide" asChild>
                  <Button variant="outline" className="w-full">
                    <Text className="font-semibold text-foreground">Read the quick guide</Text>
                  </Button>
                </Link>
              </View>
            </CardContent>
          </Card>
        ) : (
          properties.map((property) => (
            <PropertyCard key={property.propertyId} property={property} />
          ))
        )}
      </View>

      {!firstUse ? (
        <Card className="border-emerald-100 bg-emerald-50/70">
          <CardContent className="flex-row items-start gap-3">
            <View className="size-10 items-center justify-center rounded-xl bg-white">
              <Ionicons name="shield-checkmark-outline" size={20} color="#17785B" />
            </View>
            <View className="flex-1 gap-1">
              <Text className="font-semibold text-foreground">Your portfolio is private</Text>
              <Caption>
                Only the properties linked to your landlord record appear in this account.
              </Caption>
            </View>
          </CardContent>
        </Card>
      ) : null}

      <Link href="/landlord-tenants" asChild>
        <Button variant="outline" className="w-full">
          <Ionicons name="people-outline" size={17} color="#173D33" />
          <Text className="font-semibold text-foreground">Tenant verification</Text>
          <Ionicons name="chevron-forward" size={16} color="#7b8580" />
        </Button>
      </Link>
    </ScrollScreen>
  );
}

function MetricTile({
  label,
  value,
  detail,
  icon,
  tint,
}: {
  label: string;
  value: string;
  detail: string;
  icon: IconName;
  tint: 'emerald' | 'green' | 'gold' | 'blue';
}) {
  const tones = {
    emerald: { icon: '#17785B', background: '#e8f5ed' },
    green: { icon: '#25824d', background: '#eaf6ee' },
    gold: { icon: '#a56f12', background: '#fbf3df' },
    blue: { icon: '#4173b8', background: '#eaf1fb' },
  };
  const color = tones[tint];

  return (
    <Card className="min-w-[46%] flex-1">
      <CardContent className="gap-3 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Caption className="font-medium text-ink-600">{label}</Caption>
          <View
            className="size-8 items-center justify-center rounded-lg"
            style={{ backgroundColor: color.background }}
          >
            <Ionicons name={icon} size={16} color={color.icon} />
          </View>
        </View>
        <View>
          <Display className="text-[23px] leading-7">{value}</Display>
          <Caption className="mt-1 text-[10px]">{detail}</Caption>
        </View>
      </CardContent>
    </Card>
  );
}

function PropertyCard({
  property,
}: {
  property: {
    propertyId: string;
    title: string;
    district?: string | null;
    imageUrl?: string | null;
    sharePercent?: number;
    isOccupied: boolean;
    rentAmount: number;
    income: number;
    managerName?: string | null;
    agentName?: string | null;
  };
}) {
  const location = property.district || 'Uganda';

  return (
    <Card className="overflow-hidden">
      {property.imageUrl ? (
        <Image
          source={{ uri: property.imageUrl }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={180}
          style={{ width: '100%', height: 156 }}
          accessibilityLabel={property.title}
        />
      ) : (
        <View className="h-[156px] items-center justify-center bg-emerald-50">
          <Ionicons name="home-outline" size={38} color="#78a994" />
        </View>
      )}
      <CardContent className="gap-3">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1 gap-1">
            <Text numberOfLines={1} className="font-display text-base font-bold text-foreground">
              {property.title}
            </Text>
            <Caption>{location}</Caption>
          </View>
          <View
            className={`rounded-full px-2.5 py-1 ${property.isOccupied ? 'bg-emerald-50' : 'bg-amber-50'}`}
          >
            <Text
              className={`text-[10px] font-bold ${property.isOccupied ? 'text-emerald-800' : 'text-amber-800'}`}
            >
              {property.isOccupied ? 'Occupied' : 'Vacant'}
            </Text>
          </View>
        </View>
        <View className="flex-row gap-2">
          <PropertyFact label="Current rent" value={formatCurrency(property.rentAmount)} />
          <PropertyFact label="Rent collected" value={formatCurrency(property.income)} />
        </View>
        <View className="flex-row items-center justify-between border-t border-border pt-3">
          <Caption>{property.sharePercent ?? 100}% ownership share</Caption>
          {property.managerName || property.agentName ? (
            <Caption numberOfLines={1}>{property.managerName ?? property.agentName}</Caption>
          ) : null}
        </View>
      </CardContent>
    </Card>
  );
}

function PropertyFact({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1 rounded-xl bg-secondary/50 p-3">
      <Caption className="text-[10px]">{label}</Caption>
      <Text numberOfLines={1} className="mt-1 text-xs font-bold tabular-nums text-foreground">
        {value}
      </Text>
    </View>
  );
}
