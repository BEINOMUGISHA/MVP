import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';
import { formatCurrency } from '@/lib/format';
import { convexAction, convexMutation } from '@/lib/session';
import { useLocale } from '@/providers/locale-provider';

interface PreparedTurn {
  conversationId: string;
  messageId: string;
  answer: string;
  results?: Array<{
    _id: string;
    slug?: string;
    title: string;
    district: string;
    area?: string;
    price?: number;
    rentAmount?: number;
  }>;
  modelAllowed: boolean;
  prompt?: string;
  feature: string;
}

const SYSTEM_PROMPT =
  'You are the WEB INFO-NET Property Assistant for Uganda. Use only verified property details provided in the context. Keep answers helpful, concise, and clear.';

export default function MobileAssistantScreen() {
  const { t } = useLocale();
  const [question, setQuestion] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      results?: PreparedTurn['results'];
    }>
  >([]);

  async function ask() {
    const trimmed = question.trim();
    if (!trimmed || busy) return;

    setBusy(true);
    setError(null);
    setQuestion('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);

    try {
      const prepared = await convexMutation<PreparedTurn>('ai/assistant:prepareCustomerSearch', {
        query: trimmed,
        conversationId,
      });

      setConversationId(prepared.conversationId);
      let finalAnswer = prepared.answer;

      if (prepared.modelAllowed && prepared.prompt) {
        try {
          const completion = await convexAction<{
            text: string;
            provider: string;
            model: string;
            live: boolean;
            usageId: string;
          }>('ai/assistant:completeModel', {
            conversationId: prepared.conversationId,
            system: SYSTEM_PROMPT,
            prompt: prepared.prompt,
            feature: prepared.feature,
          });

          if (completion?.live && completion.text.trim()) {
            const finished = await convexMutation<{ answer: string }>('ai/assistant:finishTurn', {
              conversationId: prepared.conversationId,
              messageId: prepared.messageId,
              text: completion.text,
              provider: completion.provider,
              model: completion.model,
              usageId: completion.usageId,
            });
            if (finished?.answer) {
              finalAnswer = finished.answer;
            }
          }
        } catch {
          // Keep the deterministic database-grounded answer if model completion fails.
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: prepared.messageId,
          role: 'assistant',
          text: finalAnswer,
          results: prepared.results,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The assistant could not answer just now.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>{t('propertyAssistant')}</SectionTitle>
          <Caption>
            Ask in plain language, e.g. &ldquo;2 bedroom apartments for rent in Kira under
            1.5M&rdquo;.
          </Caption>
        </View>

        <Card>
          <CardContent className="gap-3">
            <Input
              label={t('lookingFor')}
              value={question}
              onChangeText={setQuestion}
              placeholder="3 bedroom house in Ntinda or Kira..."
            />
            {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
            <FullWidthButton disabled={busy || !question.trim()} onPress={() => void ask()}>
              <Text className="font-medium text-primary-foreground">
                {busy ? t('asking') : t('askAssistant')}
              </Text>
            </FullWidthButton>
          </CardContent>
        </Card>

        {messages.map((item) => (
          <Card key={item.id}>
            <CardContent className="gap-2">
              <Caption>{item.role === 'user' ? t('you') : t('assistant')}</Caption>
              <Text className="text-sm leading-relaxed text-foreground">{item.text}</Text>
              {item.results && item.results.length > 0 ? (
                <View className="mt-2 gap-2">
                  {item.results.slice(0, 5).map((listing) => (
                    <Link
                      key={listing._id}
                      href={`/property/${listing.slug ?? listing._id}`}
                      asChild
                    >
                      <Button variant="outline">
                        <Text className="text-xs font-semibold text-foreground">
                          {listing.title} · {listing.area ?? listing.district}{' '}
                          {(listing.price ?? listing.rentAmount)
                            ? `(${formatCurrency(listing.price ?? listing.rentAmount ?? 0)})`
                            : ''}
                        </Text>
                      </Button>
                    </Link>
                  ))}
                </View>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
