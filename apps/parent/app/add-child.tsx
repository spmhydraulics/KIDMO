import { useCallback, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { useUid } from '../src/auth';
import { createChild, createPairing } from '../src/api';
import { PairingCode } from '../src/PairingCode';
import { Button, Card, Field, Muted, Screen, colors } from '../src/ui';

export default function AddChild() {
  const uid = useUid();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ childId: string; code: string; expiresAt: number } | null>(null);
  const [paired, setPaired] = useState(false);
  const onPaired = useCallback(() => setPaired(true), []);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const childId = await createChild(uid, name);
      const p = await createPairing(uid, childId);
      setCreated({ childId, ...p });
    } catch (e: any) {
      setError(e?.message ?? 'Could not create the child profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {!created ? (
          <Card>
            <Field label="Child's name" value={name} onChangeText={setName} placeholder="e.g. Riya" autoFocus />
            <Muted>
              Next, install the KIDMO Child app on their phone. Tell your child what the app does: it shares location,
              limits screen time and blocks unsafe apps and websites.
            </Muted>
            {error ? <Text style={{ color: colors.danger, marginTop: 8 }}>{error}</Text> : null}
            <Button title="Continue" onPress={create} loading={busy} disabled={!name.trim()} />
          </Card>
        ) : (
          <Card>
            <PairingCode code={created.code} expiresAt={created.expiresAt} onPaired={onPaired} />
            <Button
              title={paired ? 'Open dashboard' : 'Done — I will pair later'}
              kind={paired ? 'primary' : 'secondary'}
              onPress={() => router.replace(`/child/${created.childId}`)}
            />
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}
