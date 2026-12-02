# KIDMO: family safety for Android

Two Android apps plus a small backend:

- **KIDMO Parent** (`apps/parent`): live map (phone + GPS tracker), location history, safe/unsafe
  places with arrive/leave alerts, per-app screen time, daily limits, bedtime, app blocking, website
  blocking, alerts (SOS, protection turned off, phone offline, tracker battery low).
- **KIDMO Child** (`apps/child`): installs under a discreet name ("Device Health"), pairs with the
  parent by QR/code, shares location in the background, reports screen time and visited website
  domains, enforces limits/blocks through a native Kotlin module, has an SOS button, and can be locked
  as Device Owner so it can't be uninstalled.
- **Backend** (`firebase/`): Firestore + security rules, Cloud Functions for pairing, geofence alerts,
  push notifications, the GPS-tracker webhook and housekeeping.
- **GPS tracker** (`traccar/`): Traccar server config that forwards tracker positions to KIDMO.

```
Child phone ──► Firestore ◄── Parent phone
                   ▲   │
GPS tracker ─► Traccar ─► traccarWebhook      Cloud Functions: geofences → alerts → push
```

**Start here: [docs/SETUP.md](docs/SETUP.md)**

## Layout

| Path | What |
|---|---|
| `packages/shared` | Types, Firestore paths, geofence math, rule evaluation, Traccar parsing (+ tests) |
| `apps/parent` | Expo Router app: `app/` screens, `src/` Firebase, hooks, UI kit |
| `apps/child` | Expo app; `src/tasks.ts` background tasks; `modules/kidmo-device` native module |
| `apps/child/modules/kidmo-device/android` | Kotlin: usage stats, accessibility blocker, DNS-filter VPN |
| `firebase/` | `firestore.rules`, `functions/src` |
| `traccar/` | `docker-compose.yml`, `traccar.xml` |

## Commands

```powershell
npm install          # all workspaces
npm test             # shared + functions unit tests
npm run typecheck    # TypeScript across the repo
npm run parent       # build & run Parent on a connected Android device
npm run child        # build & run Child
```

No Android Studio? Build APKs in the cloud with EAS (each app has an `eas.json`):
`npm i -g eas-cli && eas login`, then `eas init` and `eas build -p android --profile preview` in
`apps/parent` and `apps/child`. See [docs/SETUP.md](docs/SETUP.md) §4b.

## What it does *not* do

Android (and Google Play policy) doesn't allow reading other apps' messages or feeds, so KIDMO
doesn't read Instagram/WhatsApp/Snapchat content. It manages social apps through usage time, limits,
blocking the app and blocking its website.
