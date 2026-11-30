# PRISM-OS Mobile (Expo / React Native)

Bare-compatible Expo TypeScript client for PRISM-OS using native Firebase (`@react-native-firebase/*`), `expo-sqlite`, and `expo-secure-store`.

## Prerequisites

- Node.js 18+
- Xcode (for iOS builds on macOS) and CocoaPods
- Android Studio / Android SDK (for Android builds)
- A Firebase project with Android (`com.prism.os`) and iOS (`com.prism.os`) apps registered

## 1. Add Firebase Native Config Files

Download both config files from the Firebase Console and place them directly inside `mobile/`:

- **Android:** `mobile/google-services.json` (referenced by `expo.android.googleServicesFile` in `app.json`)
- **iOS:** `mobile/GoogleService-Info.plist` (referenced by `expo.ios.googleServicesFile` in `app.json`)

> Do not commit real credentials if your repository is public.

## 2. Install Dependencies

```bash
cd mobile
npm install
```

## 3. Generate Native Projects (`prebuild`)

Because `@react-native-firebase/*` uses native modules, Expo Go is not supported. Generate the `ios/` and `android/` native directories:

```bash
npx expo prebuild
```

Re-run `npx expo prebuild --clean` whenever you change native plugins or Firebase config files in `app.json`.

## 4. Run on Device or Simulator

```bash
# Android
npx expo run:android

# iOS
npx expo run:ios
```

## Typechecking

```bash
npm run typecheck
```
