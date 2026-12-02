import { FlatList, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { collection, limit, orderBy, query, writeBatch, doc } from 'firebase/firestore';
import { paths, type Alert } from '@kidmo/shared';
import { markAlertRead } from '../../../src/api';
import { db } from '../../../src/firebase';
import { timeAgo, useNow, useQuery } from '../../../src/hooks';
import { Button, Card, Empty, Muted, Screen, colors } from '../../../src/ui';

const ICONS: Record<Alert['type'], string> = {
  place_enter: '📍',
  place_exit: '🚶',
  protection_off: '🛡',
  sos: '🆘',
  device_offline: '📵',
  tracker_low_battery: '🪫',
};

export default function AlertsTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const { data: alerts } = useQuery<Alert>(
    () => query(collection(db, paths.alerts(id)), orderBy('ts', 'desc'), limit(100)),
    `alerts-${id}`,
  );
  const unread = alerts.filter((a) => !a.read);

  const markAll = async () => {
    const batch = writeBatch(db);
    unread.forEach((a) => batch.update(doc(db, paths.alerts(id), a.id), { read: true }));
    await batch.commit();
  };

  return (
    <Screen>
      <FlatList
        data={alerts}
        keyExtractor={(a) => a.id}
        ListEmptyComponent={<Empty text="No alerts yet. You'll be notified about places, SOS and protection changes." />}
        ListHeaderComponent={
          unread.length ? (
            <View style={{ paddingHorizontal: 16 }}>
              <Button kind="secondary" title={`Mark ${unread.length} as read`} onPress={markAll} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const urgent = item.type === 'sos' || item.title.startsWith('⚠️') || item.type === 'protection_off';
          return (
            <Pressable
              onPress={() => {
                if (!item.read) markAlertRead(id, item.id);
                if (item.location) {
                  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${item.location.lat},${item.location.lng}`);
                }
              }}
            >
              <Card
                style={{
                  flexDirection: 'row',
                  borderLeftWidth: item.read ? 0 : 4,
                  borderLeftColor: urgent ? colors.danger : colors.primary,
                  backgroundColor: urgent && !item.read ? colors.dangerSoft : colors.card,
                }}
              >
                <Text style={{ fontSize: 24, marginRight: 12 }}>{ICONS[item.type] ?? '🔔'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: item.read ? '400' : '700', color: colors.text }}>{item.title}</Text>
                  <Text style={{ color: colors.text, marginTop: 2 }}>{item.message}</Text>
                  <Muted>
                    {timeAgo(item.ts, now)}
                    {item.location ? ' · tap to open in Maps' : ''}
                  </Muted>
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
