import * as Notifications from 'expo-notifications';
import { arrayUnion, doc, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { paths } from '@kidmo/shared';
import { db } from './firebase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Ask for permission, create channels and store this phone's FCM token on the parent profile. */
export async function registerForPush(uid: string): Promise<string | null> {
  if (Platform.OS !== 'android') return null;

  await Notifications.setNotificationChannelAsync('alerts', {
    name: 'Alerts',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync('urgent', {
    name: 'Urgent alerts (SOS, unsafe places)',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400],
    bypassDnd: true,
  });

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;

  try {
    // Raw FCM token (needs google-services.json); Cloud Functions send to it with the Admin SDK.
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    await setDoc(doc(db, paths.parent(uid)), { pushTokens: arrayUnion(token) }, { merge: true });
    return token;
  } catch (e) {
    console.warn('Push registration failed (is google-services.json set up?)', e);
    return null;
  }
}
