# KIDMO setup guide (Android)

You'll set up four things: the **tools on your PC**, a **Firebase project** (backend), the **two apps**
(Parent and Child), and optionally a **Traccar server** for a GPS tracker device.

---

## 1. Tools on your PC (Windows)

1. **Node.js 20+**: already installed.
2. **Android Studio**: <https://developer.android.com/studio>. It installs the Android SDK, an
   emulator and JDK 17. After installing:
   - Open Android Studio > *More Actions* > *SDK Manager*. Install the latest Android SDK Platform and
     "Android SDK Command-line Tools".
   - Set environment variables (Windows Settings > "Edit environment variables for your account"):
     - `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`
     - add `%ANDROID_HOME%\platform-tools` to `Path`
     - `JAVA_HOME` = `C:\Program Files\Android\Android Studio\jbr`
3. **Firebase CLI**: `npm install -g firebase-tools`, then `firebase login`.

> No Android Studio? You can build in the cloud instead with `npx eas-cli build -p android --profile development`
> (free Expo account needed).

## 2. Firebase project

1. Go to <https://console.firebase.google.com> > **Add project** (Google Analytics optional).
2. **Upgrade to the Blaze plan** (pay-as-you-go; needed for Cloud Functions). A family-sized setup stays
   within the free quota; set a budget alert of e.g. $5 to be safe.
3. **Authentication** > *Sign-in method*: enable **Email/Password** and **Anonymous**.
4. **Firestore Database** > *Create database* > production mode > pick a location close to you.
5. In `firebase/functions/src/index.ts`, set `region` in `setGlobalOptions` to a region near you
   (default `asia-south1` = Mumbai). Use the same value for `EXPO_PUBLIC_FUNCTIONS_REGION` below.
6. **Project settings** > *Your apps* > add a **Web app** (any nickname). Copy its config values into
   `apps/parent/.env` and `apps/child/.env` (copy each `.env.example` to `.env`).
7. **Project settings** > *Your apps* > add an **Android app** with package name `com.kidmo.parent`.
   Download `google-services.json` into `apps/parent/` (needed for push notifications).
8. Deploy the backend:

   ```powershell
   cd firebase
   firebase use --add            # pick your project
   firebase functions:secrets:set TRACCAR_SECRET   # type a long random string, keep it for step 4
   cd functions; npm install; cd ..
   firebase deploy --only firestore,functions
   ```

   Note the `traccarWebhook` URL printed at the end.

## 3. Google Maps key (Parent app map)

Google Cloud console (same project) > *APIs & Services* > enable **Maps SDK for Android** > *Credentials* >
*Create API key*. Restrict it to Android app `com.kidmo.parent`. Put it in `apps/parent/.env` as
`GOOGLE_MAPS_API_KEY`.

## 4. Build and run the apps

From the repo root:

```powershell
npm install
npm run parent    # builds + installs KIDMO Parent on the connected phone/emulator
npm run child     # builds + installs KIDMO Child
```

The first build takes several minutes. Enable *USB debugging* on the phone (Settings > About phone >
tap *Build number* 7 times > Developer options > USB debugging) and connect it with a cable.

To get installable APKs you can copy to phones, run in `apps/parent` (or `apps/child`):

```powershell
npx expo prebuild -p android
cd android; .\gradlew assembleRelease
```

The APK is in `android/app/build/outputs/apk/release/`.

## 5. First use

1. **Parent phone:** open KIDMO Parent > create an account > **Add a child** > enter a name.
   A 6-character code and QR code appear (valid 15 minutes).
2. **Child phone:** open KIDMO Child > scan the QR code or type the code.
3. On the child phone, finish the **setup checklist** (each item opens the correct settings page):
   - Location: **Allow all the time**
   - Usage access: turn on for KIDMO Child
   - Accessibility: *Installed/Downloaded apps* > **KIDMO App Limits** > on
   - Safe browsing: accept the VPN request
   - Battery: allow unrestricted background use
4. Recommended hardening on the child phone:
   - Settings > Network & internet > VPN > KIDMO Child > ⚙ > turn on **Always-on VPN** and
     **Block connections without VPN**.
   - Settings > Network & internet > **Private DNS** > *Off* or *Automatic* (a custom Private DNS
     provider would bypass the website filter).
   - On Xiaomi/Oppo/Vivo/Samsung phones, also enable **Autostart** for KIDMO Child and lock it in
     the recent apps list. These brands stop background apps aggressively.
   - Set a screen lock on the child phone that your child knows, and use Google Family Link's
     "parental approval for app installs" if you want to prevent uninstalling.

If your child turns any protection off, the parent app shows an alert.

## 6. GPS tracker (optional)

Any GPS tracker or kids' 4G watch that supports a **custom server** works (look for GT06, H02 or TK103
protocol in the specs; ask the seller for the "server setting SMS command").

1. Get a small Linux VPS (DigitalOcean, Hetzner, Oracle Free Tier, etc.) and install Docker.
2. Copy the `traccar/` folder to it. Edit `traccar.xml` and set `forward.url` to
   `<traccarWebhook URL>?key=<your TRACCAR_SECRET>`.
3. `docker compose up -d`, open `http://<server-ip>:8082`, create the admin account.
4. In Traccar, **add a device** with *Identifier* = the tracker's IMEI (usually on the label, or
   send the SMS `IMEI#`).
5. Put a data-enabled SIM in the tracker and point it at your server by SMS, for example (GT06-style;
   the exact commands depend on the model):
   - `APN,<your-carrier-apn>#`
   - `SERVER,0,<server-ip>,5023,0#`
   - `TIMER,60#` (report every 60 seconds while moving)
6. When the device shows *online* in Traccar, open KIDMO Parent > child > **Device** > *GPS tracker* >
   enter the same IMEI > **Link tracker**. Its position now appears on the map (orange pin), and
   places/geofences apply to it too.

## Privacy and fairness

- Tell your child what KIDMO does. The child app is always visible and shows a "KIDMO is active"
  notification. It never reads messages or screen content: the accessibility service only sees
  *which app* is open.
- Location history is deleted automatically after 30 days (`LOCATION_RETENTION_DAYS`).
- Deleting a child in the parent app removes their places, alerts, usage and history.

## Troubleshooting

| Problem | Fix |
|---|---|
| Child location stops after a while | Battery: unrestricted + Autostart (step 5.4). Reopen the child app once after a reboot. |
| Map is blank | Check `GOOGLE_MAPS_API_KEY` and that *Maps SDK for Android* is enabled; rebuild the app. |
| No push notifications | `google-services.json` present in `apps/parent/`? Rebuild after adding it. |
| "Code not found" when pairing | Codes expire after 15 min; create a new one on the Device tab. |
| Tracker not on map | Check that Traccar shows it online; check the Cloud Function logs (`firebase functions:log`) for `traccarWebhook`. |
| Websites not blocked | VPN running (key icon in the status bar)? Private DNS set to Off or Automatic? Close and reopen the browser. |
