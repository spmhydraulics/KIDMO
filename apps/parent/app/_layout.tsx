import { useEffect } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/auth';
import { registerForPush } from '../src/push';
import { Loading, colors } from '../src/ui';

function Gate() {
  const { user, ready } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === 'login';
    if (!user && !onLogin) router.replace('/login');
    if (user && onLogin) router.replace('/');
  }, [user, ready, segments]);

  useEffect(() => {
    if (user) registerForPush(user.uid);
  }, [user]);

  // Tapping a notification opens that child's alerts.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const childId = resp.notification.request.content.data?.childId;
      if (typeof childId === 'string') router.push(`/child/${childId}/alerts`);
    });
    return () => sub.remove();
  }, []);

  if (!ready) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="index" options={{ title: 'KIDMO' }} />
      <Stack.Screen name="add-child" options={{ title: 'Add a child', presentation: 'modal' }} />
      <Stack.Screen name="child/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Gate />
    </AuthProvider>
  );
}
