import Feather from '@expo/vector-icons/Feather';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { ListingSectionHeader } from '@/components/listing/listing-list';
import { colors } from '@/lib/colors';
import { HOME_FAQS, TESTIMONIALS, VALUE_PROPOSITIONS } from '@webinfo-net/shared';

export function HomeValuePropositions() {
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <View className="gap-3 px-4">
      <View className="gap-1">
        <ListingSectionHeader title="Why WEB INFO-NET" />
        <Caption>Built around the person looking, with standards that keep the market clear.</Caption>
      </View>
      {VALUE_PROPOSITIONS.map((item, index) => {
        const isExpanded = expanded === index;

        return (
          <Card key={item.title}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              onPress={() => setExpanded(isExpanded ? null : index)}
            >
              <CardContent className="gap-2">
                <View className="flex-row items-center justify-between gap-3">
                  <SectionTitle className="flex-1 text-base">{item.title}</SectionTitle>
                  <Feather
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.mutedForeground}
                  />
                </View>
                {isExpanded ? (
                  <>
                    <Text className="text-sm leading-6 text-muted-foreground">
                      {item.description}
                    </Text>
                    <View className="gap-2 border-t border-border pt-3">
                      {item.points.map((point) => (
                        <View key={point} className="flex-row items-start gap-2">
                          <Feather name="check-circle" size={15} color={colors.success} />
                          <Text className="flex-1 text-sm leading-5 text-foreground">{point}</Text>
                        </View>
                      ))}
                    </View>
                  </>
                ) : null}
              </CardContent>
            </Pressable>
          </Card>
        );
      })}
    </View>
  );
}

export function HomeTestimonials() {
  return (
    <View className="gap-3">
      <View className="px-4">
        <ListingSectionHeader title="Testimonials" />
        <Caption>From tenants, buyers, landlords and local agency teams.</Caption>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-4"
        contentContainerClassName="gap-3 px-4"
      >
        {TESTIMONIALS.map((item) => (
          <Card key={item.name} className="w-[82vw] max-w-80">
            <CardContent className="h-full gap-3 p-4">
              {item.rating ? (
                <Text
                  accessibilityLabel={`${item.rating} out of 5 stars`}
                  className="text-sm tracking-widest text-amber-500"
                >
                  {'★'.repeat(item.rating)}
                </Text>
              ) : null}
              <Text className="flex-1 text-sm leading-6 text-foreground">“{item.quote}”</Text>
              <View className="flex-row items-center gap-3 border-t border-border pt-3">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary">
                  <Text className="text-xs font-bold text-primary-foreground">{item.initials}</Text>
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-sm font-bold text-foreground">{item.name}</Text>
                  <Caption numberOfLines={1}>
                    {item.role} · {item.location}
                  </Caption>
                </View>
              </View>
            </CardContent>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

export function HomeFaqSection() {
  const [expanded, setExpanded] = useState<number | null>(0);

  return (
    <View className="gap-3 px-4">
      <View className="gap-1">
        <ListingSectionHeader title="Frequently asked questions" />
        <Caption>If you need more help, our support team can point you in the right direction.</Caption>
      </View>
      <View className="gap-2">
        {HOME_FAQS.map((item, index) => {
          const isExpanded = expanded === index;

          return (
            <Card key={item.question}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isExpanded }}
                onPress={() => setExpanded(isExpanded ? null : index)}
              >
                <CardContent className="gap-2 p-4">
                  <View className="flex-row items-center justify-between gap-3">
                    <Text className="flex-1 text-sm font-semibold leading-5 text-foreground">
                      {item.question}
                    </Text>
                    <Feather
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={17}
                      color={colors.mutedForeground}
                    />
                  </View>
                  {isExpanded ? (
                    <Text className="text-sm leading-6 text-muted-foreground">{item.answer}</Text>
                  ) : null}
                </CardContent>
              </Pressable>
            </Card>
          );
        })}
      </View>
      <View className="flex-row gap-2">
        <Link href="/support" asChild>
          <Button variant="outline" className="flex-1">
            <Text className="font-medium text-foreground">Customer support</Text>
          </Button>
        </Link>
        <Link href="/contact" asChild>
          <Button variant="ghost" className="flex-1">
            <Text className="font-medium text-foreground">Contact us</Text>
          </Button>
        </Link>
      </View>
    </View>
  );
}
