import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { EmptyState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { convexMutation, convexQuery } from '@/lib/session';
import { useSession } from '@/providers/session-provider';

interface LandlordTenant {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalIdNumber?: string;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  status: 'onboarding' | 'active' | 'notice-given' | 'moved-out';
}

export default function LandlordTenantsScreen() {
  const { user } = useSession();
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const tenants = useAsync(async () => {
    if (user?.role !== 'landlord') return [];
    return convexQuery<LandlordTenant[]>('tenants:listLandlordTenants');
  }, [user?.role]);

  if (user?.role !== 'landlord') {
    return (
      <Screen>
        <EmptyState title="Landlord account required" />
      </Screen>
    );
  }

  if (tenants.loading) {
    return (
      <Screen>
        <LoadingState label="Loading tenants…" />
      </Screen>
    );
  }

  const verify = async (tenantId: string, kycStatus: 'verified' | 'unverified') => {
    setMessage(null);
    try {
      await convexMutation('tenants:verifyLandlordTenant', {
        tenantId,
        kycStatus,
        notes: notes.trim() || undefined,
      });
      setMessage('Tenant verification updated.');
      tenants.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Verification could not be updated.');
    }
  };

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <SectionTitle>Verify tenants</SectionTitle>
        <Caption>
          Only tenants of properties owned by your verified landlord record appear here.
        </Caption>

        {message ? <Caption className="text-primary">{message}</Caption> : null}

        {(tenants.data ?? []).length === 0 ? (
          <EmptyState title="No tenants to verify" />
        ) : (
          (tenants.data ?? []).map((tenant) => (
            <Card key={tenant.id}>
              <CardContent className="gap-3">
                <View>
                  <Text className="font-semibold text-foreground">{tenant.fullName}</Text>
                  <Caption>
                    {tenant.phone}
                    {tenant.email ? ` · ${tenant.email}` : ''}
                  </Caption>
                  {tenant.nationalIdNumber ? (
                    <Caption>ID: {tenant.nationalIdNumber}</Caption>
                  ) : null}
                  <Caption>Status: {tenant.kycStatus}</Caption>
                </View>

                {tenant.kycStatus !== 'verified' ? (
                  <View className="gap-2">
                    <Input
                      label="Verification notes"
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="What you checked"
                    />
                    <Button onPress={() => void verify(tenant.id, 'verified')}>
                      <Text className="font-medium text-primary-foreground">Verify tenant</Text>
                    </Button>
                  </View>
                ) : (
                  <Button variant="outline" onPress={() => void verify(tenant.id, 'unverified')}>
                    <Text className="font-medium text-foreground">Remove verification</Text>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
