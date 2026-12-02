import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { doc, onSnapshot } from 'firebase/firestore';
import { paths, type Pairing } from '@kidmo/shared';
import { db } from './firebase';
import { useNow } from './hooks';
import { Muted, colors } from './ui';

/** Shows the code + QR and reports when the child phone has claimed it. */
export function PairingCode({ code, expiresAt, onPaired }: { code: string; expiresAt: number; onPaired?: () => void }) {
  const now = useNow(1000);
  const [claimed, setClaimed] = useState(false);

  useEffect(
    () =>
      onSnapshot(doc(db, paths.pairing(code)), (snap) => {
        const p = snap.data() as Pairing | undefined;
        if (p?.claimedBy) {
          setClaimed(true);
          onPaired?.();
        }
      }),
    [code, onPaired],
  );

  const left = Math.max(0, Math.round((expiresAt - now) / 1000));

  if (claimed) {
    return <Text style={{ fontSize: 18, color: colors.success, textAlign: 'center' }}>✓ Phone paired!</Text>;
  }

  return (
    <View style={{ alignItems: 'center' }}>
      <Muted>On your child's phone, open KIDMO Child and scan this QR or type the code:</Muted>
      <View style={{ padding: 16, backgroundColor: '#fff', marginVertical: 12 }}>
        <QRCode value={`kidmo:${code}`} size={180} />
      </View>
      <Text selectable style={{ fontSize: 40, fontWeight: '800', letterSpacing: 6, color: colors.text }}>
        {code}
      </Text>
      <Muted>{left > 0 ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Expired — create a new code'}</Muted>
    </View>
  );
}
