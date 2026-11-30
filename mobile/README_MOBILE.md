# PRISM-OS Mobile (Expo Dev Build + Native Firebase)

PRISM-OS Mobile runs the 3-stage Zero-PII Hybrid AI pipeline natively on Android and iOS using `@react-native-firebase/ai`, App Check, Firestore offline persistence, `expo-sqlite`, and `expo-secure-store`.

---

## 1. Prerequisites

- **Node.js 20+** and **npm**
- **Android Studio** (Android SDK + Emulator or USB device) for Android builds
- **Xcode + CocoaPods** (macOS) for iOS builds
- Firebase native config files placed in `mobile/`:
  - `mobile/google-services.json` (`package_name: com.prism.os`)
  - `mobile/GoogleService-Info.plist` (`BUNDLE_ID: com.prism.os`)

---

## 2. Install & Configure Environment

```bash
cd mobile
npm install
cp .env.example .env
```

Set your App Check debug tokens in `mobile/.env` for `__DEV__` builds:

```env
EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN=
EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN_ANDROID=
EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN_IOS=
EXPO_PUBLIC_GEMINI_CLOUD_MODEL=gemini-3.5-flash
```

---

## 3. Native Prebuild & Typecheck

```bash
npx tsc --noEmit
npx expo prebuild --clean
```

---

## 4. Run on Android & iOS

```bash
# Android (Dev Build)
npx expo run:android

# iOS (Dev Build)
npx expo run:ios
```
