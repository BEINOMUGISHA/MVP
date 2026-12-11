import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import {
  ALL_DISTRICT_OPTIONS,
  BATHROOM_FILTER_OPTIONS,
  BEDROOM_FILTER_OPTIONS,
  FURNISHING_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
  RENT_BANDS,
  SALE_BANDS,
  SORT_OPTIONS,
  TRANSACTION_OPTIONS,
  parseBudgetBand,
} from '@webinfo-net/shared';
import type { ListingFilters } from '@webinfo-net/shared/catalogue';

import { Button } from '@/components/ui/button';
import { Text, Caption } from '@/components/ui/text';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { colors } from '@/lib/colors';

/**
 * The filter panel.
 *
 * The choices are the ones the website's filter panel offers, taken from the
 * shared vocabulary, so a search made on the phone can be reproduced on the
 * site and the other way round.
 */
export function FilterSheet({
  visible,
  filters,
  onClose,
  onApply,
}: {
  visible: boolean;
  filters: ListingFilters;
  onClose: () => void;
  onApply: (filters: ListingFilters) => void;
}) {
  const [draft, setDraft] = useState<ListingFilters>(filters);

  /*
   * The sheet is animated here rather than by the platform, because the
   * scrim and the sheet have to move together: the scrim fades as the sheet
   * rises, which reads as one movement rather than two.
   *
   * The sheet stays mounted for the length of the exit, so it can be seen
   * leaving.
   */
  const reduced = usePrefersReducedMotion();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [closing, setClosing] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  const offset = useSharedValue(height);
  const scrim = useSharedValue(0);

  /*
   * React's documented way of reacting to a prop that changes: adjust the
   * state during the render, so React commits once instead of twice and the
   * sheet mounts in the same commit that opens it.
   */
  if (visible !== wasVisible) {
    setWasVisible(visible);

    if (visible) {
      setMounted(true);
      setClosing(false);
    } else {
      setClosing(true);
    }
  }

  // The sheet is kept mounted for the length of its exit, so it can be seen
  // leaving.
  useEffect(() => {
    if (!closing) return;

    const timer = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 240);

    return () => clearTimeout(timer);
  }, [closing]);

  /*
   * The sheet rises as the scrim fades, which reads as one movement rather
   * than two.
   */
  useEffect(() => {
    if (visible) {
      if (reduced) {
        offset.value = 0;
        scrim.value = 1;
        return;
      }

      offset.value = withSpring(0, { damping: 24, stiffness: 220 });
      scrim.value = withTiming(1, { duration: 180 });
      return;
    }

    if (!closing) return;

    if (reduced) {
      offset.value = height;
      scrim.value = 0;
      return;
    }

    offset.value = withTiming(height, { duration: 200 });
    scrim.value = withTiming(0, { duration: 160 });
  }, [visible, closing, height, reduced, offset, scrim]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: scrim.value,
  }));

  // The sheet is opened with the filters in force, so a change that is then
  // abandoned leaves the results as they were.
  const [opened, setOpened] = useState(false);
  if (visible && !opened) {
    setOpened(true);
    setDraft(filters);
  }
  if (!visible && opened) {
    setOpened(false);
  }

  const bands = draft.transactionType === 'sale' ? SALE_BANDS : RENT_BANDS;

  const band = useMemo(() => {
    const value = bands.find((item) => item.min === draft.minPrice && item.max === draft.maxPrice);

    return value?.value ?? '';
  }, [bands, draft.minPrice, draft.maxPrice]);

  const update = (next: Partial<ListingFilters>) =>
    setDraft((current) => ({ ...current, ...next }));

  const chooseBand = (value: string) => {
    const bounds = parseBudgetBand(value, bands);

    if (draft.transactionType === 'sale') {
      update({ minPrice: bounds.min, maxPrice: bounds.max });
    } else {
      update({ minRent: bounds.min, maxRent: bounds.max });
    }
  };

  return (
    <Modal visible={mounted} animationType="none" onRequestClose={onClose} transparent>
      <View className="flex-1 justify-end">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, scrimStyle]}>
          <View className="flex-1 bg-black/40" />
        </Animated.View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the filters"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />

        <Animated.View style={sheetStyle}>
          <View className="max-h-[85%] rounded-t-2xl bg-background">
            <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
              <Text className="text-base font-semibold text-foreground">Filters</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close the filters"
                onPress={onClose}
              >
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>

            <ScrollView className="gap-5 p-4" contentContainerClassName="pb-8">
              <ChoiceGroup
                title="Buy or rent"
                options={TRANSACTION_OPTIONS}
                value={draft.transactionType ?? ''}
                onChange={(value) =>
                  update({
                    transactionType: value === '' ? undefined : (value as 'sale' | 'rent'),
                    minPrice: undefined,
                    maxPrice: undefined,
                    minRent: undefined,
                    maxRent: undefined,
                  })
                }
              />

              <ChoiceGroup
                title="District"
                options={ALL_DISTRICT_OPTIONS}
                value={draft.district ?? ''}
                onChange={(value) =>
                  update({ district: value === '' ? undefined : (value as never) })
                }
              />

              <ChoiceGroup
                title="Property type"
                options={PROPERTY_TYPE_OPTIONS}
                value={draft.propertyType ?? ''}
                onChange={(value) =>
                  update({ propertyType: value === '' ? undefined : (value as never) })
                }
              />

              <ChoiceGroup
                title={draft.transactionType === 'sale' ? 'Price' : 'Monthly rent'}
                options={bands}
                value={band}
                onChange={chooseBand}
              />

              <ChoiceGroup
                title="Bedrooms"
                options={BEDROOM_FILTER_OPTIONS}
                value={draft.bedrooms === undefined ? '' : String(draft.bedrooms)}
                onChange={(value) => update({ bedrooms: value === '' ? undefined : Number(value) })}
              />

              <ChoiceGroup
                title="Bathrooms"
                options={BATHROOM_FILTER_OPTIONS}
                value={draft.bathrooms === undefined ? '' : String(draft.bathrooms)}
                onChange={(value) =>
                  update({ bathrooms: value === '' ? undefined : Number(value) })
                }
              />

              <ChoiceGroup
                title="Furnishing"
                options={FURNISHING_OPTIONS}
                value={draft.furnishing ?? ''}
                onChange={(value) =>
                  update({ furnishing: value === '' ? undefined : (value as never) })
                }
              />

              <ChoiceGroup
                title="Order"
                options={SORT_OPTIONS}
                value={draft.sort ?? ''}
                onChange={(value) => update({ sort: value === '' ? undefined : (value as never) })}
              />

              <View className="flex-row items-center gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onPress={() => update({ verifiedOnly: undefined, availableNow: undefined })}
                >
                  <Caption className="font-medium text-foreground">Clear the extras</Caption>
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onPress={() => {
                    update({ verifiedOnly: !draft.verifiedOnly });
                  }}
                >
                  <Caption className="font-medium text-foreground">
                    {draft.verifiedOnly ? 'Verified only ✓' : 'Verified only'}
                  </Caption>
                </Button>
              </View>
            </ScrollView>

            <View className="flex-row gap-3 border-t border-border p-4">
              <Button variant="outline" className="flex-1" onPress={onClose}>
                <Caption className="font-medium text-foreground">Cancel</Caption>
              </Button>
              <Button
                className="flex-1"
                onPress={() => {
                  onApply(draft);
                  onClose();
                }}
              >
                <Text className="font-medium text-primary-foreground">Show results</Text>
              </Button>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * A group of choices, one of which is picked.
 */
function ChoiceGroup({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-foreground">{title}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const picked = option.value === value;

          return (
            <Pressable
              key={option.value || title}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              onPress={() => onChange(option.value)}
              className={
                picked
                  ? 'rounded-full bg-primary px-3 py-1.5'
                  : 'rounded-full border border-input bg-background px-3 py-1.5'
              }
            >
              <Text
                className={
                  picked
                    ? 'text-xs font-medium text-primary-foreground'
                    : 'text-xs font-medium text-foreground'
                }
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
