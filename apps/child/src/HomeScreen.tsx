import { useCallback, useEffect, useState } from 'react';
import {
  Alert as RNAlert,
  AppState,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { doc, onSnapshot } from 'firebase/firestore';
import { formatMinutes, paths, type Child, type PermissionStatus } from '@kidmo/shared';
import KidmoDevice, { isAvailable as nativeAvailable } from '../modules/kidmo-device';
import { db, ensureSignedIn } from './firebase';
import { requestLocationPermissions, startLocationTracking } from './location';
import type { StoredPairing } from './storage';
import {
  applyRules,
  getPermissionStatus,
  handleUnpaired,
  isPermissionDenied,
  reportStatus,
  sendSos,
  uploadInstalledApps,
  uploadUsage,
  uploadWebHistory,
} from './sync';
import { registerSyncTask } from './tasks';

interface Step {
  key: keyof PermissionStatus;
  title: string;
  why: string;
  action: () => Promise<unknown> | void;
}

export function HomeScreen({ pairing, onUnpaired }: { pairing: StoredPairing; onUnpaired: () => void }) {
  const { childId, childName } = pairing;
  const [perms, setPerms] = useState<PermissionStatus | null>(null);
  const [child, setChild] = useState<Child | null>(null);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [sending, setSending] = useState(false);
  const [locked, setLocked] = useState(false);

  const refresh = useCallback(async () => {
    await startLocationTracking().catch(() => false);
    // If provisioned as Device Owner, keep uninstall + factory reset blocked.
    if (KidmoDevice.isDeviceOwner()) setLocked(KidmoDevice.applyLockdown());
    const p = await getPermissionStatus();
    setPerms(p);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    setTodayMinutes(KidmoDevice.getUsage(start.getTime(), Date.now()).reduce((a, e) => a + e.minutes, 0));
    try {
      await ensureSignedIn();
      await reportStatus(childId);
      await uploadUsage(childId);
      await uploadWebHistory(childId);
      if (p.usageAccess) await uploadInstalledApps(childId);
    } catch (e) {
      if (isPermissionDenied(e)) {
        await handleUnpaired();
        onUnpaired();
      }
    }
  }, [childId, onUnpaired]);

  // Re-check whenever the child comes back from a settings screen.
  useEffect(() => {
    refresh();
    registerSyncTask().catch(() => {});
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => {});
    }
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  // Live rules: changes from the parent apply within seconds while the app is open.
  useEffect(() => {
    let unsub: (() => void) | undefined;
    ensureSignedIn().then(() => {
      unsub = onSnapshot(
        doc(db, paths.child(childId)),
        (snap) => {
          if (!snap.exists()) return;
          const c = snap.data() as Child;
          setChild(c);
          applyRules(c);
        },
        async (e) => {
          if (isPermissionDenied(e)) {
            await handleUnpaired();
            onUnpaired();
          }
        },
      );
    });
    return () => unsub?.();
  }, [childId, onUnpaired]);

  const steps: Step[] = [
    {
      key: 'location',
      title: 'Share location',
      why: 'Choose "Allow all the time" so your parent knows you are safe.',
      action: async () => {
        if (await requestLocationPermissions()) await startLocationTracking();
        else RNAlert.alert('Location', 'Open Settings > Apps > KIDMO Child > Permissions > Location and pick "Allow all the time".');
      },
    },
    {
      key: 'backgroundLocation',
      title: 'Location all the time',
      why: 'Needed so location works when the app is closed.',
      action: async () => {
        if (await requestLocationPermissions()) await startLocationTracking();
      },
    },
    {
      key: 'usageAccess',
      title: 'Usage access',
      why: 'Find "KIDMO Child" and turn on "Permit usage access" for screen time.',
      action: () => KidmoDevice.openUsageAccessSettings(),
    },
    {
      key: 'accessibility',
      title: 'App limits',
      why: 'Open "Installed apps" (or "Downloaded apps") > KIDMO App Limits > turn on. Used only to see which app is open.',
      action: () => KidmoDevice.openAccessibilitySettings(),
    },
    {
      key: 'vpn',
      title: 'Safe browsing',
      why: 'Tap OK on the VPN request. It filters unsafe websites on this phone only; your traffic is not sent to us.',
      action: async () => {
        if (await KidmoDevice.prepareVpn()) KidmoDevice.startVpn();
        setTimeout(refresh, 1500);
      },
    },
    {
      key: 'batteryUnrestricted',
      title: 'Keep running',
      why: 'Allow KIDMO to run in the background so protection does not stop.',
      action: () => KidmoDevice.requestIgnoreBatteryOptimizations(),
    },
  ];

  const missing = perms ? steps.filter((s) => !perms[s.key]) : [];
  const allGood = perms != null && missing.length === 0;

  const sos = () =>
    RNAlert.alert('Send SOS?', 'Your parent will get an urgent alert with your location.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send SOS',
        style: 'destructive',
        onPress: async () => {
          setSending(true);
          try {
            await ensureSignedIn();
            await sendSos(childId, childName);
            RNAlert.alert('SOS sent', 'Your parent has been alerted.');
          } catch {
            RNAlert.alert('Could not send', 'No internet. Try calling your parent.');
          } finally {
            setSending(false);
          }
        },
      },
    ]);

  const limit = child?.rules.totalDailyLimitMinutes;

  return (
    <ScrollView contentContainerStyle={s.screen}>
      <Text style={s.hello}>Hi {childName} 👋</Text>

      {!nativeAvailable ? (
        <Text style={s.warn}>Dev note: native module missing — build with `npx expo run:android`, not Expo Go.</Text>
      ) : null}

      <View style={[s.card, { alignItems: 'center' }]}>
        <Text style={s.muted}>Screen time today</Text>
        <Text style={s.big}>{formatMinutes(todayMinutes)}</Text>
        {limit != null ? <Text style={s.muted}>of {formatMinutes(limit)} allowed</Text> : null}
        {child?.rules.bedtime.enabled ? (
          <Text style={s.muted}>
            Bedtime {child.rules.bedtime.start} – {child.rules.bedtime.end}
          </Text>
        ) : null}
      </View>

      {locked ? (
        <View style={[s.card, { backgroundColor: '#EEF2FF' }]}>
          <Text style={{ fontSize: 14, color: '#4F46E5' }}>🔒 Protected device — this app can't be removed.</Text>
        </View>
      ) : null}

      {allGood ? (
        <View style={[s.card, { backgroundColor: '#F0FDF4' }]}>
          <Text style={{ fontSize: 16, color: '#16A34A', fontWeight: '600' }}>✓ All set. This phone is protected.</Text>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={s.h2}>Finish setup ({steps.length - missing.length}/{steps.length})</Text>
          {missing.map((st) => (
            <Pressable key={st.key} style={s.step} onPress={() => st.action()}>
              <View style={{ flex: 1 }}>
                <Text style={s.stepTitle}>{st.title}</Text>
                <Text style={s.muted}>{st.why}</Text>
              </View>
              <Text style={s.go}>Turn on ›</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Pressable style={[s.sos, sending && { opacity: 0.6 }]} onPress={sos} disabled={sending}>
        <Text style={s.sosText}>SOS</Text>
        <Text style={{ color: '#fff' }}>Alert my parent</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { padding: 20, paddingTop: 56 },
  hello: { fontSize: 28, fontWeight: '800', color: '#111827' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginTop: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  muted: { color: '#6B7280', fontSize: 14 },
  big: { fontSize: 40, fontWeight: '800', color: '#4F46E5' },
  h2: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  step: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  stepTitle: { fontSize: 16, fontWeight: '600', color: '#111827' },
  go: { color: '#4F46E5', fontWeight: '600', marginLeft: 8 },
  sos: { backgroundColor: '#DC2626', borderRadius: 100, width: 160, height: 160, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginTop: 32 },
  sosText: { color: '#fff', fontSize: 40, fontWeight: '900' },
  warn: { color: '#D97706', marginTop: 8 },
});
