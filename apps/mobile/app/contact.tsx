import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Linking } from 'react-native';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { createContactMessage } from '@/lib/catalogue';

/**
 * Contacting the platform.
 *
 * The message is sent through the backend, so it reaches the same inbox the
 * website's contact form reaches.
 */
export default function ContactScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);

    try {
      await createContactMessage({ name, email, phone, subject, message });
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The message could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4">
          <SectionTitle>Thank you</SectionTitle>
          <Caption>Your message is with us, and somebody will read it.</Caption>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
          <SectionTitle>Contact us</SectionTitle>

          <Card>
            <CardContent className="gap-1">
              <CardRow>
                <Caption>Call the office</Caption>
                <Text
                  className="text-sm text-primary"
                  onPress={() => {
                    Linking.openURL('tel:+256414772900').catch(() => undefined);
                  }}
                  suppressHighlighting
                >
                  +256 414 772 900
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Send an email</Caption>
                <Text
                  className="text-sm text-primary"
                  onPress={() => {
                    Linking.openURL('mailto:hello@webinfo-net.ug').catch(() => undefined);
                  }}
                  suppressHighlighting
                >
                  hello@webinfo-net.ug
                </Text>
              </CardRow>
            </CardContent>
          </Card>

          <Input label="Your name" value={name} onChangeText={setName} placeholder="Grace Nakato" />

          <Input
            label="Email address"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="name@example.com"
          />

          <Input
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+256 772 000 010"
          />

          <Input
            label="Subject"
            value={subject}
            onChangeText={setSubject}
            placeholder="A listing I saw"
          />

          <Input
            label="Message"
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={5}
            style={{ height: 120, paddingTop: 10 }}
            placeholder="Tell us what you need."
            error={error ?? undefined}
          />

          <FullWidthButton onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Sending…' : 'Send the message'}
            </Text>
          </FullWidthButton>

          <Button variant="ghost" onPress={() => setError(null)}>
            <Caption className="font-medium text-foreground">Clear the form</Caption>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
