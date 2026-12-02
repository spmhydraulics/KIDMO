import { Tabs, router, useLocalSearchParams } from 'expo-router';
import { collection, query, where } from 'firebase/firestore';
import { Pressable, Text, type ColorValue } from 'react-native';
import { paths, type Alert, type Child } from '@kidmo/shared';
import { db } from '../../../src/firebase';
import { useDoc, useQuery } from '../../../src/hooks';
import { colors } from '../../../src/ui';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ fontSize: 18, color }}>{glyph}</Text>;

export default function ChildTabs() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: child } = useDoc<Child>(paths.child(id));
  const { data: unread } = useQuery<Alert>(
    () => query(collection(db, paths.alerts(id)), where('read', '==', false)),
    `unread-${id}`,
  );

  return (
    <Tabs
      screenOptions={{
        headerTitle: child?.name ?? '',
        headerLeft: () => (
          <Pressable onPress={() => router.navigate('/')} hitSlop={12} style={{ paddingHorizontal: 16 }}>
            <Text style={{ fontSize: 24, color: colors.text }}>‹</Text>
          </Pressable>
        ),
        tabBarActiveTintColor: colors.primary,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Map', tabBarIcon: icon('📍') }} />
      <Tabs.Screen name="places" options={{ title: 'Places', tabBarIcon: icon('🏫') }} />
      <Tabs.Screen name="screentime" options={{ title: 'Screen time', tabBarIcon: icon('⏱') }} />
      <Tabs.Screen name="blocking" options={{ title: 'Blocking', tabBarIcon: icon('🚫') }} />
      <Tabs.Screen
        name="alerts"
        options={{ title: 'Alerts', tabBarIcon: icon('🔔'), tabBarBadge: unread.length ? unread.length : undefined }}
      />
      <Tabs.Screen name="device" options={{ title: 'Device', tabBarIcon: icon('📱') }} />
    </Tabs>
  );
}
