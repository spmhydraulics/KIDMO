import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { httpsCallable } from 'firebase/functions';
import { normalizePairingCode } from '@kidmo/shared';
import { ensureSignedIn, functions } from './firebase';
import { savePairing, type StoredPairing } from './storage';
import { uploadInstalledApps } from './sync';

const claimPairing = httpsCallable<{ code: string }, { childId: string; childName: string }>(functions, 'claimPairing');

export function PairScreen({ onPaired }: { onPaired: (p: StoredPairing) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camPermission, requestCam] = useCameraPermissions();

  const pair = async (raw: string) => {
    const c = normalizePairingCode(raw.replace(/^kidmo:/i, ''));
    if (c.length !== 6) {
      setError('The code has 6 letters/numbers.');
      return;
    }
    setBusy(true);
    setError(null);
    setScanning(false);
    try {
      await ensureSignedIn();
      const { data } = await claimPairing({ code: c });
      const pairing = { childId: data.childId, childName: data.childName };
      await savePairing(pairing);
      uploadInstalledApps(data.childId, true).catch(() => {});
      onPaired(pairing);
    } catch (e: any) {
      setError(e?.message ?? 'Pairing failed. Check the internet connection.');
    } finally {
      setBusy(false);
    }
  };

  const startScan = async () => {
    if (!camPermission?.granted && !(await requestCam()).granted) {
      setError('Camera permission is needed to scan. You can type the code instead.');
      return;
    }
    setScanning(true);
  };

  if (scanning) {
    return (
      <View style={{ flex: 1 }}>
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={busy ? undefined : ({ data }) => pair(data)}
        />
        <Pressable style={s.cancel} onPress={() => setScanning(false)}>
          <Text style={{ color: '#fff', fontSize: 16 }}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.screen}>
      <Text style={s.logo}>KIDMO</Text>
      <Text style={s.h1}>Connect to your parent</Text>
      <Text style={s.p}>
        Your parent will see where you are, how long you use apps, and can block unsafe apps and websites. This app always
        shows a notification while it is active.
      </Text>

      <Pressable style={s.button} onPress={startScan} disabled={busy}>
        <Text style={s.buttonText}>Scan QR code</Text>
      </Pressable>

      <Text style={[s.p, { marginTop: 24 }]}>or type the code</Text>
      <TextInput
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="ABC123"
        autoCapitalize="characters"
        maxLength={8}
        style={s.input}
      />
      <Pressable style={[s.button, { opacity: busy || !code ? 0.5 : 1 }]} onPress={() => pair(code)} disabled={busy || !code}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Connect</Text>}
      </Pressable>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, padding: 24, justifyContent: 'center' },
  logo: { fontSize: 36, fontWeight: '800', color: '#4F46E5', textAlign: 'center' },
  h1: { fontSize: 22, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  p: { fontSize: 15, color: '#6B7280', textAlign: 'center', marginTop: 8 },
  button: { backgroundColor: '#4F46E5', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 16 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  input: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, fontSize: 28,
    letterSpacing: 6, textAlign: 'center', backgroundColor: '#fff', marginTop: 8,
  },
  error: { color: '#DC2626', textAlign: 'center', marginTop: 12 },
  cancel: { position: 'absolute', bottom: 40, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: 14, borderRadius: 12 },
});
