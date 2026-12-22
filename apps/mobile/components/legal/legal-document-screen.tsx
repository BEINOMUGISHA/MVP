import type { LegalBlock, LegalDocument } from '@webinfo-net/shared';
import { Linking, ScrollView, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle, Text } from '@/components/ui/text';

const INLINE_MARKS = /(\*\*[^*]+\*\*|<[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}>|https:\/\/\S+)/gi;

function InlineText({ value }: { value: string }) {
  return (
    <>
      {value.split(INLINE_MARKS).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <Text key={index} className="font-semibold text-foreground">
              {part.slice(2, -2)}
            </Text>
          );
        }

        if (part.startsWith('<') && part.endsWith('>')) {
          const address = part.slice(1, -1);
          return (
            <Text
              key={index}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(`mailto:${address}`).catch(() => undefined)}
              className="font-semibold text-primary underline"
            >
              {address}
            </Text>
          );
        }

        if (part.startsWith('https://')) {
          return (
            <Text
              key={index}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(part).catch(() => undefined)}
              className="font-semibold text-primary underline"
            >
              {part}
            </Text>
          );
        }

        return <Text key={index}>{part}</Text>;
      })}
    </>
  );
}

function LegalContent({ block }: { block: LegalBlock }) {
  if (block.kind === 'paragraph') {
    return (
      <Text className="text-sm leading-6 text-muted-foreground">
        <InlineText value={block.text} />
      </Text>
    );
  }

  if (block.kind === 'bullets') {
    return (
      <View className="gap-3">
        {block.items.map((item) => (
          <View key={item} className="flex-row items-start gap-3">
            <View className="mt-2 size-1.5 rounded-full bg-emerald-600" />
            <Text className="flex-1 text-sm leading-6 text-muted-foreground">
              <InlineText value={item} />
            </Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        <View className="flex-row bg-background">
          {block.head.map((cell) => (
            <View key={cell} className="min-w-40 flex-1 px-4 py-3">
              <Text className="text-xs font-bold text-foreground">{cell}</Text>
            </View>
          ))}
        </View>
        {block.rows.map((row) => (
          <View key={row[0]} className="flex-row border-t border-border">
            {row.map((cell, index) => (
              <View key={`${row[0]}-${index}`} className="min-w-40 flex-1 px-4 py-3">
                <Text
                  className={`text-xs leading-5 ${index === 0 ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
                >
                  <InlineText value={cell} />
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** Native rendering of the same published legal copy as the web app. */
export function LegalDocumentScreen({ document }: { document: LegalDocument }) {
  return (
    <Screen>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 pb-12 pt-6"
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-2">
          <Caption className="font-bold uppercase tracking-widest">
            Last updated {document.lastUpdated}
          </Caption>
          <Text className="font-display text-3xl font-extrabold tracking-tight text-foreground">
            {document.title}
          </Text>
          <Text className="text-sm leading-6 text-muted-foreground">{document.summary}</Text>
        </View>

        <View className="gap-7">
          {document.sections.map((section) => (
            <View key={section.heading} className="gap-3">
              <SectionTitle>{section.heading}</SectionTitle>
              {section.blocks.map((block, index) => (
                <LegalContent key={`${section.heading}-${index}`} block={block} />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
