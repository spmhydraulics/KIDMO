import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useLocalSearchParams } from 'expo-router';
import { collection, orderBy, query, where } from 'firebase/firestore';
import { paths, type Child, type LocationPoint, type LocationSource, type Place } from '@kidmo/shared';
import { db } from '../../../src/firebase';
import { timeAgo, useDoc, useNow, useQuery } from '../../../src/hooks';
import { Button, Chips, Empty, Loading, Muted, colors } from '../../../src/ui';

const HISTORY_HOURS = [
  { label: 'Now', value: 0 },
  { label: '6 h', value: 6 },
  { label: '24 h', value: 24 },
  { label: '3 days', value: 72 },
];

export default function MapTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const mapRef = useRef<MapView>(null);
  const [hours, setHours] = useState(0);
  const [source, setSource] = useState<LocationSource>('phone');

  const { data: child, loading } = useDoc<Child>(paths.child(id));
  const { data: places } = useQuery<Place>(() => collection(db, paths.places(id)), `places-${id}`);
  // Rounded to the minute so the query key doesn't change every render.
  const since = hours ? Math.floor((now - hours * 3_600_000) / 60_000) * 60_000 : 0;
  const { data: history } = useQuery<LocationPoint>(
    () =>
      hours
        ? query(collection(db, paths.locations(id)), where('ts', '>=', since), orderBy('ts', 'asc'))
        : null,
    `history-${id}-${since}`,
  );

  const trail = useMemo(
    () => history.filter((p) => p.source === source).map((p) => ({ latitude: p.lat, longitude: p.lng })),
    [history, source],
  );

  const phone = child?.lastLocation;
  const tracker = child?.trackerLocation;
  const focus = source === 'tracker' ? tracker ?? phone : phone ?? tracker;

  const centerOn = (p?: { lat: number; lng: number }) => {
    if (p) mapRef.current?.animateToRegion({ latitude: p.lat, longitude: p.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 500);
  };

  // Center once when the first location arrives.
  const centered = useRef(false);
  useEffect(() => {
    if (!centered.current && focus) {
      centered.current = true;
      centerOn(focus);
    }
  }, [focus]);

  if (loading) return <Loading />;
  if (!child) return <Empty text="Child not found." />;
  if (!phone && !tracker) {
    return (
      <Empty
        text={
          child.deviceUid
            ? `Waiting for the first location from ${child.name}'s phone. Make sure location is set to "Allow all the time".`
            : `Pair ${child.name}'s phone (Device tab) or link a GPS tracker to see their location.`
        }
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={focus ? { latitude: focus.lat, longitude: focus.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 } : undefined}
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
        {trail.length > 1 ? <Polyline coordinates={trail} strokeColor={colors.primary} strokeWidth={4} /> : null}
        {phone ? (
          <>
            {phone.accuracy ? (
              <Circle center={{ latitude: phone.lat, longitude: phone.lng }} radius={phone.accuracy} strokeColor="transparent" fillColor="rgba(79,70,229,0.12)" />
            ) : null}
            <Marker
              coordinate={{ latitude: phone.lat, longitude: phone.lng }}
              title={`${child.name}'s phone`}
              description={`Updated ${timeAgo(phone.ts, now)}`}
              pinColor="indigo"
            />
          </>
        ) : null}
        {tracker ? (
          <Marker
            coordinate={{ latitude: tracker.lat, longitude: tracker.lng }}
            title="GPS tracker"
            description={`Updated ${timeAgo(tracker.ts, now)}${tracker.battery != null ? ` · battery ${tracker.battery}%` : ''}`}
            pinColor="orange"
          />
        ) : null}
      </MapView>

      <View style={s.panel}>
        {phone ? (
          <Text style={s.line}>
            📱 Phone · {timeAgo(phone.ts, now)}
            {child.status?.battery != null ? ` · 🔋${child.status.battery}%` : ''}
            {phone.accuracy ? ` · ±${Math.round(phone.accuracy)} m` : ''}
          </Text>
        ) : null}
        {tracker ? (
          <Text style={s.line}>
            🛰 Tracker · {timeAgo(tracker.ts, now)}{tracker.battery != null ? ` · 🔋${tracker.battery}%` : ''}
          </Text>
        ) : null}
        <Muted>History</Muted>
        <Chips options={HISTORY_HOURS} value={hours} onChange={setHours} />
        {hours && phone && tracker ? (
          <View style={{ marginTop: 8 }}>
            <Chips
              options={[{ label: 'Phone trail', value: 'phone' as LocationSource }, { label: 'Tracker trail', value: 'tracker' as LocationSource }]}
              value={source}
              onChange={setSource}
            />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Center" kind="secondary" style={{ flex: 1 }} onPress={() => centerOn(focus)} />
          <Button
            title="Directions"
            kind="secondary"
            style={{ flex: 1 }}
            onPress={() => focus && Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${focus.lat},${focus.lng}`)}
          />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    gap: 6,
    elevation: 4,
  },
  line: { fontSize: 15, color: colors.text, fontWeight: '500' },
});
