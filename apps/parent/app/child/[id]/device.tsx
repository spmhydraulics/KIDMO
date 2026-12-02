import { useCallback, useState } from 'react';
import { Alert as RNAlert, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { collection, query, where } from 'firebase/firestore';
import { paths, type Child, type PermissionStatus, type Tracker } from '@kidmo/shared';
import { useUid } from '../../../src/auth';
import { createPairing, deleteChild, linkTracker, renameChild, unlinkTracker, unpairDevice } from '../../../src/api';
import { db } from '../../../src/firebase';
import { PairingCode } from '../../../src/PairingCode';
import { timeAgo, useDoc, useNow, useQuery } from '../../../src/hooks';
import { Button, Card, Field, Muted, Screen, Title, colors, styles } from '../../../src/ui';

const PERMISSION_LABELS: Record<keyof PermissionStatus, string> = {
  location: 'Location',
  backgroundLocation: 'Location "all the time"',
  usageAccess: 'Usage access (screen time)',
  accessibility: 'App blocking (accessibility)',
  vpn: 'Web filter (VPN)',
  batteryUnrestricted: 'Battery: unrestricted',
};

export default function DeviceTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUid();
  const now = useNow();
  const { data: child } = useDoc<Child>(paths.child(id));
  const { data: trackers } = useQuery<Tracker>(
    () => query(collection(db, paths.trackers), where('parentUid', '==', uid), where('childId', '==', id)),
    `trackers-${uid}-${id}`,
  );

  const [pairing, setPairing] = useState<{ code: string; expiresAt: number } | null>(null);
  const [trackerId, setTrackerId] = useState('');
  const [trackerName, setTrackerName] = useState('');
  const [name, setName] = useState<string | null>(null);
  const onPaired = useCallback(() => setTimeout(() => setPairing(null), 2000), []);

  if (!child) return null;
  const status = child.status;

  const newCode = async () => {
    try {
      setPairing(await createPairing(uid, id));
    } catch (e: any) {
      RNAlert.alert('Could not create code', e?.message);
    }
  };

  const addTracker = async () => {
    try {
      await linkTracker(uid, id, trackerId, trackerName);
      setTrackerId('');
      setTrackerName('');
    } catch (e: any) {
      RNAlert.alert('Could not link tracker', e?.message);
    }
  };

  const confirm = (title: string, message: string, action: () => Promise<unknown>) =>
    RNAlert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Yes', style: 'destructive', onPress: () => action().catch((e) => RNAlert.alert('Error', e?.message)) },
    ]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Card>
          <Title>Child's phone</Title>
          {!child.deviceUid ? (
            <Muted>Not paired yet.</Muted>
          ) : status ? (
            <>
              <Muted>
                Last seen {timeAgo(status.lastSeen, now)}
                {status.battery != null ? ` · 🔋 ${status.battery}%` : ''} · app v{status.appVersion}
              </Muted>
              <View style={{ marginTop: 8 }}>
                {(Object.keys(PERMISSION_LABELS) as (keyof PermissionStatus)[]).map((k) => (
                  <Text key={k} style={{ color: status.permissions[k] ? colors.success : colors.danger, marginVertical: 2 }}>
                    {status.permissions[k] ? '✓' : '✗'} {PERMISSION_LABELS[k]}
                  </Text>
                ))}
              </View>
              {!status.protectionOk ? (
                <Muted>Open KIDMO Child on their phone and finish the setup checklist.</Muted>
              ) : null}
            </>
          ) : (
            <Muted>Paired. Waiting for the phone to report in…</Muted>
          )}

          {pairing ? (
            <View style={{ marginTop: 12 }}>
              <PairingCode code={pairing.code} expiresAt={pairing.expiresAt} onPaired={onPaired} />
            </View>
          ) : (
            <Button kind="secondary" title={child.deviceUid ? 'Pair a new phone' : 'Get pairing code'} onPress={newCode} />
          )}
          {child.deviceUid ? (
            <Button
              kind="secondary"
              title="Unpair phone"
              onPress={() => confirm('Unpair phone?', 'The phone will stop reporting and blocking.', () => unpairDevice(id))}
            />
          ) : null}
        </Card>

        <Card>
          <Title>GPS tracker</Title>
          <Muted>
            Link a GPS tracker (watch, keychain, backpack tag) that reports to your Traccar server. Use the same ID
            ("identifier", usually the IMEI) you entered in Traccar.
          </Muted>
          {trackers.map((t) => (
            <View key={t.id} style={[styles.row, { marginTop: 8 }]}>
              <View>
                <Text style={{ fontWeight: '600' }}>🛰 {t.name}</Text>
                <Muted>{t.id}</Muted>
              </View>
              <Pressable onPress={() => confirm('Unlink tracker?', t.name, () => unlinkTracker(t.id))} hitSlop={10}>
                <Text style={{ color: colors.danger }}>Unlink</Text>
              </Pressable>
            </View>
          ))}
          {child.trackerLocation ? (
            <Muted>
              Last tracker fix {timeAgo(child.trackerLocation.ts, now)}
              {child.trackerLocation.battery != null ? ` · 🔋 ${child.trackerLocation.battery}%` : ''}
            </Muted>
          ) : null}
          <View style={{ marginTop: 12 }}>
            <Field label="Tracker ID / IMEI" value={trackerId} onChangeText={setTrackerId} keyboardType="number-pad" />
            <Field label="Name" value={trackerName} onChangeText={setTrackerName} placeholder="School bag tracker" />
            <Button title="Link tracker" onPress={addTracker} disabled={!trackerId.trim()} />
          </View>
        </Card>

        <Card>
          <Title>Profile</Title>
          <Field label="Name" value={name ?? child.name} onChangeText={setName} />
          {name != null && name.trim() && name !== child.name ? (
            <Button title="Save name" onPress={() => renameChild(id, name).then(() => setName(null))} />
          ) : null}
          <Button
            kind="danger"
            title="Delete child and all data"
            onPress={() =>
              confirm('Delete everything?', `Deletes ${child.name}'s profile, places, alerts and history. This cannot be undone.`, async () => {
                await deleteChild(uid, id);
                router.replace('/');
              })
            }
          />
        </Card>
      </ScrollView>
    </Screen>
  );
}
