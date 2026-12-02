import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { getPairing, type StoredPairing } from '../src/storage';
import { HomeScreen } from '../src/HomeScreen';
import { PairScreen } from '../src/PairScreen';

export default function Index() {
  const [pairing, setPairing] = useState<StoredPairing | null | undefined>(undefined);

  useEffect(() => {
    getPairing().then(setPairing);
  }, []);

  if (pairing === undefined) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }
  if (!pairing) return <PairScreen onPaired={setPairing} />;
  return <HomeScreen pairing={pairing} onUnpaired={() => setPairing(null)} />;
}
