import { collection, query, where } from 'firebase/firestore';
import { Stack, router } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { paths, type Child } from '@kidmo/shared';
import { useAuth, useUid } from '../src/auth';
import { db } from '../src/firebase';
import { timeAgo, useNow, useQuery } from '../src/hooks';
import { Button, Card, Empty, Loading, Muted, Screen, colors } from '../src/ui';

function StatusDot({ child, now }: { child: Child; now: number }) {
  let color = colors.muted;
  if (child.deviceUid && child.status) {
    const fresh = now - child.status.lastSeen < 30 * 60_000;
    color = !child.status.protectionOk ? colors.danger : fresh ? colors.success : colors.warning;
  }
  return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color, marginRight: 12 }} />;
}

export default function Children() {
  const uid = useUid();
  const { signOut } = useAuth();
  const now = useNow();
  const { data: children, loading } = useQuery<Child>(
    () => query(collection(db, paths.children), where('parentUid', '==', uid)),
    `children-${uid}`,
  );

  if (loading) return <Loading />;

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={signOut} hitSlop={12}>
              <Text style={{ color: colors.primary }}>Sign out</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={children}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={<Empty text="Add your child to start. You'll get a code to enter on their phone in the KIDMO Child app." />}
        renderItem={({ item }) => {
          const last = Math.max(item.lastLocation?.ts ?? 0, item.trackerLocation?.ts ?? 0);
          return (
            <Pressable onPress={() => router.push(`/child/${item.id}`)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
                <StatusDot child={item} now={now} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: colors.text }}>{item.name}</Text>
                  {!item.deviceUid ? (
                    <Muted>Phone not paired yet</Muted>
                  ) : (
                    <>
                      <Muted>Location {timeAgo(last || null, now)}</Muted>
                      {item.status && !item.status.protectionOk ? (
                        <Text style={{ color: colors.danger }}>Some protection is turned off</Text>
                      ) : null}
                    </>
                  )}
                </View>
                <Text style={{ fontSize: 22, color: colors.muted }}>›</Text>
              </Card>
            </Pressable>
          );
        }}
        ListFooterComponent={
          <View style={{ padding: 16 }}>
            <Button title="+ Add a child" onPress={() => router.push('/add-child')} />
          </View>
        }
      />
    </Screen>
  );
}
