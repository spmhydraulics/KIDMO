import { useState } from 'react';
import { Alert as RNAlert, FlatList, Pressable, Switch, Text, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useLocalSearchParams } from 'expo-router';
import { collection } from 'firebase/firestore';
import { paths, type Child, type LatLng, type Place, type PlaceKind } from '@kidmo/shared';
import { addPlace, deletePlace } from '../../../src/api';
import { db } from '../../../src/firebase';
import { useDoc, useQuery } from '../../../src/hooks';
import { Button, Card, Chips, Field, Label, Muted, Screen, colors, styles } from '../../../src/ui';

const RADII = [
  { label: '100 m', value: 100 },
  { label: '200 m', value: 200 },
  { label: '500 m', value: 500 },
  { label: '1 km', value: 1000 },
];

export default function PlacesTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: child } = useDoc<Child>(paths.child(id));
  const { data: places } = useQuery<Place>(() => collection(db, paths.places(id)), `places-${id}`);

  const [draft, setDraft] = useState<LatLng | null>(null);
  const [name, setName] = useState('');
  const [radius, setRadius] = useState(200);
  const [kind, setKind] = useState<PlaceKind>('safe');
  const [notifyEnter, setNotifyEnter] = useState(true);
  const [notifyExit, setNotifyExit] = useState(true);
  const [busy, setBusy] = useState(false);

  const start = child?.lastLocation ?? child?.trackerLocation;

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      await addPlace(id, { ...draft, name: name.trim(), radius, kind, notifyEnter, notifyExit });
      setDraft(null);
      setName('');
    } catch (e: any) {
      RNAlert.alert('Could not save place', e?.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (p: Place & { id: string }) =>
    RNAlert.alert('Delete place?', p.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deletePlace(id, p.id) },
    ]);

  return (
    <Screen>
      <View style={{ height: 260 }}>
        <MapView
          provider={PROVIDER_GOOGLE}
          style={{ flex: 1 }}
          initialRegion={
            start ? { latitude: start.lat, longitude: start.lng, latitudeDelta: 0.03, longitudeDelta: 0.03 } : undefined
          }
          onLongPress={(e) => setDraft({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
        >
          {places.map((p) => (
            <Circle
              key={p.id}
              center={{ latitude: p.lat, longitude: p.lng }}
              radius={p.radius}
              strokeColor={p.kind === 'unsafe' ? colors.danger : colors.success}
              fillColor={p.kind === 'unsafe' ? 'rgba(220,38,38,0.15)' : 'rgba(22,163,74,0.12)'}
            />
          ))}
          {draft ? (
            <>
              <Marker coordinate={{ latitude: draft.lat, longitude: draft.lng }} draggable
                onDragEnd={(e) => setDraft({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })} />
              <Circle center={{ latitude: draft.lat, longitude: draft.lng }} radius={radius}
                strokeColor={colors.primary} fillColor="rgba(79,70,229,0.15)" />
            </>
          ) : null}
        </MapView>
      </View>

      {draft ? (
        <Card>
          <Field label="Name" value={name} onChangeText={setName} placeholder="School, Home, Tuition…" />
          <Label>Radius</Label>
          <Chips options={RADII} value={radius} onChange={setRadius} />
          <View style={{ height: 12 }} />
          <Label>Type</Label>
          <Chips
            options={[{ label: '✅ Safe place', value: 'safe' as PlaceKind }, { label: '⚠️ Unsafe place', value: 'unsafe' as PlaceKind }]}
            value={kind}
            onChange={setKind}
          />
          {kind === 'unsafe' ? <Muted>You will always be alerted when they enter an unsafe place.</Muted> : null}
          <View style={[styles.row, { marginTop: 12 }]}>
            <Text>Alert when arriving</Text>
            <Switch value={notifyEnter || kind === 'unsafe'} disabled={kind === 'unsafe'} onValueChange={setNotifyEnter} />
          </View>
          <View style={styles.row}>
            <Text>Alert when leaving</Text>
            <Switch value={notifyExit} onValueChange={setNotifyExit} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Cancel" kind="secondary" style={{ flex: 1 }} onPress={() => setDraft(null)} />
            <Button title="Save place" style={{ flex: 1 }} onPress={save} loading={busy} disabled={!name.trim()} />
          </View>
        </Card>
      ) : (
        <FlatList
          data={places}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={
            <View style={{ padding: 16, paddingBottom: 0 }}>
              <Muted>Long-press the map to add a place. You'll get alerts when your child arrives or leaves.</Muted>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable onLongPress={() => confirmDelete(item)}>
              <Card style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600' }}>
                    {item.kind === 'unsafe' ? '⚠️ ' : '✅ '}
                    {item.name}
                  </Text>
                  <Muted>
                    {item.radius} m ·{' '}
                    {[item.notifyEnter || item.kind === 'unsafe' ? 'arrive' : null, item.notifyExit ? 'leave' : null]
                      .filter(Boolean)
                      .join(' & ') || 'no alerts'}
                  </Muted>
                </View>
                <Pressable onPress={() => confirmDelete(item)} hitSlop={10}>
                  <Text style={{ color: colors.danger }}>Delete</Text>
                </Pressable>
              </Card>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
