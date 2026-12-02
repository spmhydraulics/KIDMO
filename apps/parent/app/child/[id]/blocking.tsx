import { useMemo, useState } from 'react';
import { Alert as RNAlert, FlatList, Pressable, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  APP_DOMAIN_PRESETS,
  DEFAULT_RULES,
  normalizeDomain,
  paths,
  type Child,
  type InstalledApp,
  type InstalledAppsDoc,
  type WebHistoryDoc,
} from '@kidmo/shared';
import { updateRules } from '../../../src/api';
import { timeAgo, useDoc, useNow } from '../../../src/hooks';
import { Button, Card, Chips, Field, Muted, Screen, Title, colors, styles } from '../../../src/ui';

type Section = 'apps' | 'web';

export default function BlockingTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: child } = useDoc<Child>(paths.child(id));
  const { data: installed } = useDoc<InstalledAppsDoc>(paths.installedApps(id));
  const { data: webHistory } = useDoc<WebHistoryDoc>(paths.webHistory(id));
  const now = useNow();
  const rules = child?.rules ?? DEFAULT_RULES;
  const [section, setSection] = useState<Section>('apps');
  const [search, setSearch] = useState('');
  const [showSystem, setShowSystem] = useState(false);
  const [domain, setDomain] = useState('');

  const apps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (installed?.apps ?? [])
      .filter((a) => showSystem || !a.isSystem)
      .filter((a) => !q || a.label.toLowerCase().includes(q) || a.packageName.includes(q))
      .sort((a, b) => {
        // Known social apps first, then alphabetical.
        const pa = APP_DOMAIN_PRESETS[a.packageName] ? 0 : 1;
        const pb = APP_DOMAIN_PRESETS[b.packageName] ? 0 : 1;
        return pa - pb || a.label.localeCompare(b.label);
      });
  }, [installed, search, showSystem]);

  const setBlocked = (app: InstalledApp, block: boolean) => {
    const blockedApps = block
      ? [...new Set([...rules.blockedApps, app.packageName])]
      : rules.blockedApps.filter((p) => p !== app.packageName);
    const preset = APP_DOMAIN_PRESETS[app.packageName];
    if (!block || !preset) {
      updateRules(id, { blockedApps });
      return;
    }
    // Also offer to block the website, otherwise they can just use the browser.
    RNAlert.alert(`Also block ${preset.label} website?`, `Blocks ${preset.domains[0]} in the browser too.`, [
      { text: 'App only', onPress: () => updateRules(id, { blockedApps }) },
      {
        text: 'App + website',
        onPress: () =>
          updateRules(id, { blockedApps, blockedDomains: [...new Set([...rules.blockedDomains, ...preset.domains])] }),
      },
    ]);
  };

  const setAlwaysAllowed = (pkg: string, allow: boolean) =>
    updateRules(id, {
      alwaysAllowedApps: allow
        ? [...new Set([...rules.alwaysAllowedApps, pkg])]
        : rules.alwaysAllowedApps.filter((p) => p !== pkg),
    });

  const addDomain = () => {
    const d = normalizeDomain(domain);
    if (!d) {
      RNAlert.alert('Enter a website like example.com');
      return;
    }
    updateRules(id, { blockedDomains: [...new Set([...rules.blockedDomains, d])] });
    setDomain('');
  };

  const blockDomain = (d: string) =>
    updateRules(id, { blockedDomains: [...new Set([...rules.blockedDomains, d])] });
  const unblockDomain = (d: string) =>
    updateRules(id, { blockedDomains: rules.blockedDomains.filter((x) => x !== d) });

  // Most-recent visited sites that aren't explicitly blocked yet.
  const visited = (webHistory?.sites ?? []).filter((v) => !rules.blockedDomains.includes(v.domain)).slice(0, 40);

  const header = (
    <View style={{ padding: 16, paddingBottom: 0 }}>
      <Chips
        options={[{ label: 'Apps', value: 'apps' as Section }, { label: 'Websites', value: 'web' as Section }]}
        value={section}
        onChange={setSection}
      />
    </View>
  );

  if (section === 'web') {
    return (
      <Screen>
        {header}
        <FlatList
          data={rules.blockedDomains}
          keyExtractor={(d) => d}
          ListHeaderComponent={
            <>
              <Card>
                <View style={styles.row}>
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Title>Family web filter</Title>
                    <Muted>Blocks adult content, malware and phishing sites on all browsers and apps.</Muted>
                  </View>
                  <Switch
                    value={rules.webFilter === 'family'}
                    onValueChange={(v) => updateRules(id, { webFilter: v ? 'family' : 'off' })}
                  />
                </View>
              </Card>
              <Card>
                <Title>Block a website</Title>
                <Field value={domain} onChangeText={setDomain} placeholder="example.com" autoCapitalize="none" keyboardType="url" onSubmitEditing={addDomain} />
                <Button title="Block website" onPress={addDomain} disabled={!domain.trim()} />
              </Card>
              <Card>
                <Title>Recently visited</Title>
                <Muted>
                  Websites opened on {child?.name ?? 'the'} phone (newest first). These are site names only — the exact
                  pages and searches are encrypted and can't be shown.
                </Muted>
                {visited.length === 0 ? (
                  <Muted>
                    {webHistory ? 'Nothing yet.' : 'Appears once "Safe browsing" is on and the phone has browsed.'}
                  </Muted>
                ) : null}
                {visited.map((v) => (
                  <View key={v.domain} style={[styles.row, { marginTop: 10 }]}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 15 }} numberOfLines={1}>
                        {v.domain}
                      </Text>
                      <Muted>
                        {v.count}×{v.lastTs ? ` · ${timeAgo(v.lastTs, now)}` : ''}
                      </Muted>
                    </View>
                    <Pressable hitSlop={8} onPress={() => blockDomain(v.domain)}>
                      <Text style={{ color: colors.danger, fontWeight: '600' }}>Block</Text>
                    </Pressable>
                  </View>
                ))}
              </Card>
              {rules.blockedDomains.length ? (
                <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
                  <Muted>Blocked websites</Muted>
                </View>
              ) : null}
            </>
          }
          renderItem={({ item }) => (
            <Card style={styles.row}>
              <Text style={{ fontSize: 16 }} numberOfLines={1}>
                🚫 {item}
              </Text>
              <Pressable hitSlop={10} onPress={() => unblockDomain(item)}>
                <Text style={{ color: colors.primary }}>Unblock</Text>
              </Pressable>
            </Card>
          )}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <FlatList
        data={apps}
        keyExtractor={(a) => a.packageName}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            <Field value={search} onChangeText={setSearch} placeholder="Search apps" />
            <View style={styles.row}>
              <Muted>Show system apps</Muted>
              <Switch value={showSystem} onValueChange={setShowSystem} />
            </View>
            {!installed ? <Muted>The app list appears after the child's phone finishes setup.</Muted> : null}
          </View>
        }
        renderItem={({ item }) => {
          const blocked = rules.blockedApps.includes(item.packageName);
          const always = rules.alwaysAllowedApps.includes(item.packageName);
          return (
            <Card style={{ paddingVertical: 10 }}>
              <View style={styles.row}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '500' }} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Muted>{blocked ? 'Blocked' : always ? 'Always allowed' : 'Allowed'}</Muted>
                </View>
                <Text style={{ color: colors.muted, marginRight: 6 }}>Block</Text>
                <Switch value={blocked} onValueChange={(v) => setBlocked(item, v)} />
              </View>
              {!blocked ? (
                <Pressable onPress={() => setAlwaysAllowed(item.packageName, !always)} hitSlop={6}>
                  <Text style={{ color: colors.primary, marginTop: 4 }}>
                    {always ? 'Remove from always allowed' : 'Always allow (bedtime / total limit)'}
                  </Text>
                </Pressable>
              ) : null}
            </Card>
          );
        }}
      />
    </Screen>
  );
}
