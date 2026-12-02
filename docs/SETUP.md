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

### 4b. Build in the cloud with EAS (no Android Studio needed)

EAS builds the APK on Expo's servers and gives you a download link, so you can skip the local Android
SDK. Both apps already have an `eas.json` with `development`, `preview` and `production` profiles.

1. Install the CLI and sign in (free Expo account): `npm install -g eas-cli`, then `eas login`.
2. Link each app to an EAS project (run once in **each** of `apps/parent` and `apps/child`):

   ```powershell
   eas init
   ```

   This adds an `extra.eas.projectId` to the app. Commit that change.
3. Cloud builds don't see your local `.env`, so register the config as EAS **environment variables**
   for the `preview` and `production` environments (run in each app folder):

   ```powershell
   eas env:create --name EXPO_PUBLIC_FIREBASE_API_KEY --value "<value>" --environment preview --environment production
   # repeat for each EXPO_PUBLIC_FIREBASE_* value from your .env
   ```

   For the **parent** app also add the Maps key and upload `google-services.json` as a file secret:

   ```powershell
   eas env:create --name GOOGLE_MAPS_API_KEY --value "<value>" --environment preview --environment production
   eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview --environment production
   ```

   (`app.config.ts` already reads both `GOOGLE_MAPS_API_KEY` and the `GOOGLE_SERVICES_JSON`
   file secret, so no edit is needed — the cloud build picks them up automatically.)
4. Build an installable APK:

   ```powershell
   cd apps/parent; eas build -p android --profile preview
   cd ../child; eas build -p android --profile preview
   ```

   When it finishes, open the link and install the APK on each phone (allow "install from unknown
   sources"). Use `--profile development` instead if you want the hot-reload dev client; `production`
   produces an `.aab` for the Play Store.

> Device Owner setup (section 5b) still needs a USB cable and `adb` once — install the Android
> "platform-tools" (just `adb`, not the whole SDK) from
> <https://developer.android.com/tools/releases/platform-tools> if you went the EAS-only route.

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

## 5b. Lock the app down so it can't be removed (optional, strongest)

By default the child app installs with a **discreet name** ("Device Health") and a plain icon so it
doesn't stand out — but your child could still uninstall it from Settings. To stop that, make KIDMO the
phone's **Device Owner**. This is the lawful, no-root way to prevent uninstall and block factory reset.

> **Important facts, so you're not surprised:**
> - This is **not** a hidden/stealth app. Android requires monitoring apps to stay visible, and the
>   icon can't be hidden on Android 10+. The child will know it's there — which is also what the law
>   generally expects for monitoring a minor.
> - Device Owner must be set up on a **freshly reset phone with no Google account signed in yet**.
> - It **cannot** make the app survive a factory reset — nothing short of rooting the phone can, and
>   rooting breaks banking/Google apps and is itself a security risk, so don't. Instead, Device Owner
>   lets you **disable the factory-reset option entirely**, which is the practical equivalent.

Steps:

1. On the child's phone: **factory reset it** (Settings > System > Reset), and during setup **skip
   adding any Google account** for now. Enable Developer options (tap *Build number* 7 times) and turn
   on **USB debugging**.
2. Install the child app via USB (`npm run child`, or install the APK with `adb install`).
3. Connect the phone to your PC and run:

   ```powershell
   adb shell dpm set-device-owner com.kidmo.child/expo.modules.kidmodevice.KidmoDeviceAdminReceiver
   ```

   You should see `Success: Device owner set`. (It fails if a Google account was already added — reset
   and try again before signing in.)
4. Open the child app once. It applies the lockdown automatically and shows
   **"🔒 Protected device — this app can't be removed."** You can now sign in to Google and finish the
   setup checklist.

To undo later: in the child app the lockdown is reapplied on every launch, so remove it with
`adb shell dpm remove-active-admin com.kidmo.child/expo.modules.kidmodevice.KidmoDeviceAdminReceiver`
(or factory reset the phone).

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

- Tell your child what KIDMO does. The child app is always visible and shows a persistent
  "Device Health" notification. It never reads messages or screen content: the accessibility service
  only sees *which app* is open, and the website history is **domain names only** (e.g. `youtube.com`)
  — the actual pages and search terms are encrypted and never visible to anyone.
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
