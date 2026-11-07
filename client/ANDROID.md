# WISH Android app

WISH uses Capacitor to package the existing client as an Android app.

## Requirements

- Node.js (the same version used for the web client)
- Android Studio with Android SDK and platform tools
- A reachable WISH backend

## First Android project setup

From this `client` folder, run:

```sh
npm install
npm run android:add
```

Then open the native project with:

```sh
npm run android:open
```

Use Android Studio to install it on an emulator or connected phone, or build a debug APK.
The debug APK output is `android/app/build/outputs/apk/debug/app-debug.apk`.

## Connect a physical phone to the local backend

1. Put the phone and PC on the same trusted Wi-Fi network.
2. Find the PC's LAN IPv4 address with `ipconfig`.
3. Copy `.env.example` to `.env.local` and set `VITE_API_URL` to `http://PC_LAN_IP:5000/api`.
4. In `server/.env`, set `CORS_ORIGINS=https://localhost` if using the packaged app. For Vite dev on the phone, add its origin (including port 5173) to that comma-separated list.
5. Allow the backend port through Windows Firewall for the private network, then rebuild/sync the client:

```sh
npm run build
npm run android:sync
```

The Android WebView uses the secure `https://localhost` origin, while API traffic can use the local HTTP address during LAN development. The development manifest permits cleartext for this LAN setup; switch to HTTPS and turn that setting off before publishing an internet-facing release.

The web app's Gaming Analysis companion is a separate Windows-only local process. It cannot inspect games running on an Android phone.
