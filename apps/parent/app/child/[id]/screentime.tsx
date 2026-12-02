import { useMemo, useState } from 'react';
import { Alert as RNAlert, Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  DEFAULT_RULES,
  formatMinutes,
  isValidHHMM,
  localDateKey,
  paths,
  type Child,
  type DailyUsage,
} from '@kidmo/shared';
import { updateRules } from '../../../src/api';
import { timeAgo, useDoc } from '../../../src/hooks';
import { Button, Card, Chips, Empty, Field, Label, Muted, Screen, Title, colors, styles } from '../../../src/ui';

const LIMIT_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'No limit', value: null },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
  { label: '3h', value: 180 },
];

function shiftDate(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d + days));
}

export default function ScreenTimeTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = localDateKey();
  const [date, setDate] = useState(today);
  const { data: child } = useDoc<Child>(paths.child(id));
  const { data: usage } = useDoc<DailyUsage>(paths.usageDay(id, date));
  const [editing, setEditing] = useState<{ pkg: string; label: string } | null>(null);

  const rules = child?.rules ?? DEFAULT_RULES;
  const [bedStart, setBedStart] = useState<string | null>(null);
  const [bedEnd, setBedEnd] = useState<string | null>(null);

  const apps = useMemo(
    () =>
      Object.entries(usage?.apps ?? {})
        .map(([pkg, u]) => ({ pkg, ...u }))
        .filter((a) => a.minutes >= 1)
        .sort((a, b) => b.minutes - a.minutes),
    [usage],
  );
  const max = apps[0]?.minutes ?? 1;

  const setLimit = async (pkg: string, minutes: number | null) => {
    const next = { ...rules.dailyLimits };
    if (minutes == null) delete next[pkg];
    else next[pkg] = minutes;
    await updateRules(id, { dailyLimits: next });
    setEditing(null);
  };

  const toggleBlocked = async (pkg: string) => {
    const blocked = rules.blockedApps.includes(pkg)
      ? rules.blockedApps.filter((p) => p !== pkg)
      : [...rules.blockedApps, pkg];
    await updateRules(id, { blockedApps: blocked });
    setEditing(null);
  };

  const saveBedtime = async (enabled: boolean) => {
    const start = bedStart ?? rules.bedtime.start;
    const end = bedEnd ?? rules.bedtime.end;
    if (!isValidHHMM(start) || !isValidHHMM(end)) {
      RNAlert.alert('Use 24-hour time like 21:30');
      return;
    }
    await updateRules(id, { bedtime: { enabled, start, end } });
    setBedStart(null);
    setBedEnd(null);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Card>
          <View style={styles.row}>
            <Pressable onPress={() => setDate(shiftDate(date, -1))} hitSlop={12}>
              <Text style={{ fontSize: 22 }}>‹</Text>
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 16, fontWeight: '600' }}>{date === today ? 'Today' : date}</Text>
              <Text style={{ fontSize: 32, fontWeight: '800', color: colors.primary }}>
                {formatMinutes(usage?.totalMinutes ?? 0)}
              </Text>
              {usage ? <Muted>updated {timeAgo(usage.updatedAt)}</Muted> : null}
            </View>
            <Pressable onPress={() => date < today && setDate(shiftDate(date, 1))} hitSlop={12} disabled={date >= today}>
              <Text style={{ fontSize: 22, color: date >= today ? colors.border : colors.text }}>›</Text>
            </Pressable>
          </View>
        </Card>

        <Card>
          <Title>Apps</Title>
          {apps.length === 0 ? <Empty text="No usage reported for this day yet." /> : null}
          {apps.map((a) => {
            const limit = rules.dailyLimits[a.pkg];
            const blocked = rules.blockedApps.includes(a.pkg);
            return (
              <Pressable key={a.pkg} onPress={() => setEditing({ pkg: a.pkg, label: a.label })} style={{ marginBottom: 12 }}>
                <View style={styles.row}>
                  <Text style={{ fontWeight: '500', flex: 1 }} numberOfLines={1}>
                    {blocked ? '🚫 ' : ''}
                    {a.label}
                  </Text>
                  <Text style={{ color: colors.muted }}>
                    {formatMinutes(a.minutes)}
                    {limit != null ? ` / ${formatMinutes(limit)}` : ''}
                  </Text>
                </View>
                <View style={{ height: 8, backgroundColor: colors.primarySoft, borderRadius: 4, marginTop: 4 }}>
                  <View
                    style={{
                      height: 8,
                      borderRadius: 4,
                      width: `${Math.max(3, (a.minutes / max) * 100)}%`,
                      backgroundColor: limit != null && a.minutes >= limit ? colors.danger : colors.primary,
                    }}
                  />
                </View>
              </Pressable>
            );
          })}
          {apps.length ? <Muted>Tap an app to set a daily limit or block it.</Muted> : null}
        </Card>

        <Card>
          <Title>Total daily limit</Title>
          <Muted>When reached, all apps lock except the ones marked "always allowed" in Blocking.</Muted>
          <View style={{ height: 8 }} />
          <Chips
            options={[...LIMIT_OPTIONS, { label: '4h', value: 240 }]}
            value={rules.totalDailyLimitMinutes}
            onChange={(v) => updateRules(id, { totalDailyLimitMinutes: v })}
          />
        </Card>

        <Card>
          <View style={styles.row}>
            <Title>Bedtime</Title>
            <Switch value={rules.bedtime.enabled} onValueChange={(v) => saveBedtime(v)} />
          </View>
          <Muted>Phone locks during these hours (calls and always-allowed apps still work).</Muted>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label="From" value={bedStart ?? rules.bedtime.start} onChangeText={setBedStart} placeholder="21:30" keyboardType="numbers-and-punctuation" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="To" value={bedEnd ?? rules.bedtime.end} onChangeText={setBedEnd} placeholder="07:00" keyboardType="numbers-and-punctuation" />
            </View>
          </View>
          {bedStart != null || bedEnd != null ? (
            <Button title="Save bedtime" onPress={() => saveBedtime(rules.bedtime.enabled)} />
          ) : null}
        </Card>
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }} onPress={() => setEditing(null)} />
        {editing ? (
          <View style={{ backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <Title>{editing.label}</Title>
            <Label>Daily limit</Label>
            <Chips options={LIMIT_OPTIONS} value={rules.dailyLimits[editing.pkg] ?? null} onChange={(v) => setLimit(editing.pkg, v)} />
            <Button
              kind={rules.blockedApps.includes(editing.pkg) ? 'secondary' : 'danger'}
              title={rules.blockedApps.includes(editing.pkg) ? 'Unblock app' : 'Block app completely'}
              onPress={() => toggleBlocked(editing.pkg)}
            />
          </View>
        ) : null}
      </Modal>
    </Screen>
  );
}
