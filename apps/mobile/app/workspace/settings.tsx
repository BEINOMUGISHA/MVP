import { useState } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { convexMutation } from '@/lib/session';
import { getWorkspace } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';

/**
 * The agency's settings.
 *
 * The agent's own details and the agency's — the two things that can be
 * changed from a phone.
 */
export default function WorkspaceSettingsScreen() {
  const workspace = useAsync(() => getWorkspace(), []);

  const [fullName, setFullName] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (workspace.loading) {
    return (
      <WorkspaceScreen title="Settings">
        <LoadingState label="Loading your settings…" />
      </WorkspaceScreen>
    );
  }

  if (workspace.error || !workspace.data) {
    return (
      <WorkspaceScreen title="Settings">
        <ErrorState
          message={workspace.error ?? 'Your settings could not be loaded.'}
          onRetry={workspace.reload}
        />
      </WorkspaceScreen>
    );
  }

  const profile = workspace.data.profile;
  const name = fullName ?? profile.fullName;
  const jobTitle = title ?? profile.title ?? '';

  const save = async () => {
    setBusy(true);
    setMessage(null);

    try {
      await convexMutation('users:updateProfile', {
        input: { fullName: name, title: jobTitle },
      });
      await workspace.reload();
      setMessage('Your details have been saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your details could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkspaceScreen title="Settings" subtitle={profile.agencyName}>
      <Card>
        <CardContent className="gap-3">
          <SectionTitle>Your details</SectionTitle>
          <Input label="Full name" value={name} onChangeText={setFullName} autoCapitalize="words" />
          <Input label="Job title" value={jobTitle} onChangeText={setTitle} />
          {profile.email ? (
            <CardRow>
              <Caption>Email address</Caption>
              <Text className="text-sm text-foreground">{profile.email}</Text>
            </CardRow>
          ) : null}
          {profile.phone ? (
            <CardRow>
              <Caption>Phone number</Caption>
              <Text className="text-sm text-foreground">{profile.phone}</Text>
            </CardRow>
          ) : null}
          {message ? <Caption className="text-primary">{message}</Caption> : null}
          <Button onPress={save} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Saving…' : 'Save your details'}
            </Text>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-1">
          <SectionTitle>Your agency</SectionTitle>
          <CardRow>
            <Caption>Name</Caption>
            <Text className="text-sm text-foreground">{profile.agencyName}</Text>
          </CardRow>
          <CardRow>
            <Caption>Your role</Caption>
            <Text className="text-sm capitalize text-foreground">{profile.agencyRole}</Text>
          </CardRow>
          {profile.scope ? (
            <CardRow>
              <Caption>Scope</Caption>
              <Text className="text-sm text-foreground">{profile.scope}</Text>
            </CardRow>
          ) : null}
          <CardRow>
            <Caption>Can publish listings</Caption>
            <Text className="text-sm text-foreground">
              {profile.canManageListings ? 'Yes' : 'No'}
            </Text>
          </CardRow>
          <CardRow>
            <Caption>Can manage the team</Caption>
            <Text className="text-sm text-foreground">{profile.canManageTeam ? 'Yes' : 'No'}</Text>
          </CardRow>
        </CardContent>
      </Card>
    </WorkspaceScreen>
  );
}
