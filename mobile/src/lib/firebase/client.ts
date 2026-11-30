import { getApp, getApps, type ReactNativeFirebase } from '@react-native-firebase/app';
import appCheck, { initializeAppCheck } from '@react-native-firebase/app-check';
import {
  getAI,
  GoogleAIBackend,
  getGenerativeModel,
  type AI,
} from '@react-native-firebase/ai';
import { getAuth, signInAnonymously } from '@react-native-firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  setDoc,
  query,
  orderBy,
  limit,
  type FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import {
  getRemoteConfig,
  fetchAndActivate,
  getValue,
} from '@react-native-firebase/remote-config';
import type { ReasoningBlueprint, RemoteThresholds } from '../../types/prism';

const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash';
const DEFAULT_THRESHOLDS: RemoteThresholds = {
  minBatteryForCloud: 0.2,
  maxRttForCloud: 2000,
  vaultForceLocal: true,
  frontierForceCloud: true,
};

type Auth = ReturnType<typeof getAuth>;
type Firestore = ReturnType<typeof getFirestore>;
type RemoteConfig = ReturnType<typeof getRemoteConfig>;

let appInstance: ReactNativeFirebase.FirebaseApp | null = null;
let aiInstance: AI | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;
let remoteConfigInstance: RemoteConfig | null = null;
let appCheckPromise: Promise<void> | null = null;
let remoteConfigDefaultsApplied = false;

function isDevMode(): boolean {
  return typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
}

/**
 * Returns the initialized React Native FirebaseApp singleton.
 */
export function getFirebaseApp(): ReactNativeFirebase.FirebaseApp {
  if (!appInstance) {
    const existingApps = getApps();
    appInstance = existingApps.length > 0 ? existingApps[0]! : getApp();
  }
  return appInstance;
}

/**
 * Initializes App Check (Debug provider in __DEV__, Play Integrity / App Attest in prod).
 * Must be invoked before getAI() so AI requests carry a valid App Check token.
 */
export function setupAppCheck(): Promise<void> {
  if (appCheckPromise) return appCheckPromise;

  appCheckPromise = (async () => {
    try {
      const app = getFirebaseApp();
      const dev = isDevMode();
      const androidDebugToken =
        process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN_ANDROID?.trim() ||
        process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim() ||
        undefined;
      const iosDebugToken =
        process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN_IOS?.trim() ||
        process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim() ||
        undefined;

      const rnfbProvider = appCheck().newReactNativeFirebaseAppCheckProvider();
      rnfbProvider.configure({
        android: {
          provider: dev ? 'debug' : 'playIntegrity',
          ...(dev && androidDebugToken ? { debugToken: androidDebugToken } : {}),
        },
        apple: {
          provider: dev ? 'debug' : 'appAttestWithDeviceCheckFallback',
          ...(dev && iosDebugToken ? { debugToken: iosDebugToken } : {}),
        },
      });

      await initializeAppCheck(app, {
        provider: rnfbProvider,
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn('[PRISM-OS Mobile Firebase] App Check initialization deferred:', err);
    }
  })();

  return appCheckPromise;
}

/**
 * Returns the Firebase AI Logic SDK singleton (configured with GoogleAIBackend).
 */
export function getFirebaseAI(): AI {
  if (!aiInstance) {
    const app = getFirebaseApp();
    // Register App Check before getAI() so AI requests include the App Check provider
    void setupAppCheck();
    aiInstance = getAI(app, {
      backend: new GoogleAIBackend(),
    });
  }
  return aiInstance;
}

/**
 * Returns the Firebase Auth singleton.
 */
export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}

/**
 * Returns the Cloud Firestore singleton with offline persistence enabled.
 */
export function getFirebaseFirestore(): Firestore {
  if (!firestoreInstance) {
    const app = getFirebaseApp();
    firestoreInstance = getFirestore(app);
    void initializeFirestore(app, { persistence: true }).catch(() => {});
  }
  return firestoreInstance;
}

/**
 * Returns the Remote Config singleton with default routing thresholds.
 */
export function getFirebaseRemoteConfig(): RemoteConfig {
  if (!remoteConfigInstance) {
    const rc = getRemoteConfig(getFirebaseApp());
    if (!remoteConfigDefaultsApplied) {
      remoteConfigDefaultsApplied = true;
      rc.defaultConfig = {
        minBatteryForCloud: DEFAULT_THRESHOLDS.minBatteryForCloud,
        maxRttForCloud: DEFAULT_THRESHOLDS.maxRttForCloud,
        vaultForceLocal: DEFAULT_THRESHOLDS.vaultForceLocal,
        frontierForceCloud: DEFAULT_THRESHOLDS.frontierForceCloud,
        cloudModel: DEFAULT_CLOUD_MODEL,
      };
      rc.settings = {
        minimumFetchIntervalMillis: 3600000,
        fetchTimeMillis: 60000,
      };
    }
    remoteConfigInstance = rc;
  }
  return remoteConfigInstance;
}

/**
 * Reads dynamic routing thresholds from Firebase Remote Config with safe defaults.
 */
export function getRemoteConfigThresholds(
  fallback?: Partial<RemoteThresholds>
): RemoteThresholds {
  try {
    const rc = getFirebaseRemoteConfig();
    const minBattery = getValue(rc, 'minBatteryForCloud').asNumber();
    const maxRtt = getValue(rc, 'maxRttForCloud').asNumber();
    const vaultVal = getValue(rc, 'vaultForceLocal');
    const frontierVal = getValue(rc, 'frontierForceCloud');

    return {
      minBatteryForCloud:
        minBattery > 0
          ? minBattery
          : (fallback?.minBatteryForCloud ?? DEFAULT_THRESHOLDS.minBatteryForCloud),
      maxRttForCloud:
        maxRtt > 0 ? maxRtt : (fallback?.maxRttForCloud ?? DEFAULT_THRESHOLDS.maxRttForCloud),
      vaultForceLocal:
        vaultVal.asString() !== ''
          ? vaultVal.asBoolean()
          : (fallback?.vaultForceLocal ?? DEFAULT_THRESHOLDS.vaultForceLocal),
      frontierForceCloud:
        frontierVal.asString() !== ''
          ? frontierVal.asBoolean()
          : (fallback?.frontierForceCloud ?? DEFAULT_THRESHOLDS.frontierForceCloud),
    };
  } catch {
    return {
      minBatteryForCloud: fallback?.minBatteryForCloud ?? DEFAULT_THRESHOLDS.minBatteryForCloud,
      maxRttForCloud: fallback?.maxRttForCloud ?? DEFAULT_THRESHOLDS.maxRttForCloud,
      vaultForceLocal: fallback?.vaultForceLocal ?? DEFAULT_THRESHOLDS.vaultForceLocal,
      frontierForceCloud: fallback?.frontierForceCloud ?? DEFAULT_THRESHOLDS.frontierForceCloud,
    };
  }
}

/**
 * Reads cloud model name dynamically from Firebase Remote Config or environment.
 */
export function getRemoteConfigCloudModel(fallbackModel?: string): string {
  try {
    const rc = getFirebaseRemoteConfig();
    const configured = getValue(rc, 'cloudModel').asString();
    if (configured && configured.trim().length > 0) {
      return configured.trim();
    }
  } catch {
    // Non-blocking fallback
  }
  return process.env.EXPO_PUBLIC_GEMINI_CLOUD_MODEL || fallbackModel || DEFAULT_CLOUD_MODEL;
}

/**
 * Initializes all Firebase services, signs in anonymously, and fetches Remote Config.
 */
export async function initializeFirebase(): Promise<{
  app: ReactNativeFirebase.FirebaseApp;
  ai: AI;
  auth: Auth;
  db: Firestore;
  remoteConfig: RemoteConfig;
}> {
  const app = getFirebaseApp();
  await setupAppCheck();

  const ai = getFirebaseAI();
  const authMod = getFirebaseAuth();
  const db = getFirebaseFirestore();
  const rc = getFirebaseRemoteConfig();

  try {
    if (!authMod.currentUser) {
      await signInAnonymously(authMod);
    }
  } catch (err) {
    console.warn('[PRISM-OS Mobile Firebase] Anonymous sign-in deferred:', err);
  }

  try {
    await fetchAndActivate(rc);
  } catch {
    // Default configs remain active if offline
  }

  return { app, ai, auth: authMod, db, remoteConfig: rc };
}

/**
 * Generates cloud inference text via Firebase AI Logic (GoogleAIBackend).
 */
export async function generateCloudText(opts: {
  model: string;
  prompt: string;
  thinkingLevel?: 'LOW' | 'HIGH';
  responseMimeType?: string;
  responseSchema?: unknown;
}): Promise<{ text: string; inferenceSource: string }> {
  await setupAppCheck();
  const ai = getFirebaseAI();
  const generationConfig: Record<string, unknown> = {};

  if (opts.responseMimeType) {
    generationConfig.responseMimeType = opts.responseMimeType;
  }
  if (opts.responseSchema !== undefined) {
    generationConfig.responseSchema = opts.responseSchema;
  }
  if (opts.thinkingLevel) {
    generationConfig.thinkingConfig = {
      thinkingBudget: opts.thinkingLevel === 'HIGH' ? 8192 : 1024,
    };
  }

  const model = getGenerativeModel(ai, {
    model: opts.model,
    ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
  });

  const result = await model.generateContent(opts.prompt);
  const text = result.response.text();
  return { text, inferenceSource: 'IN_CLOUD' };
}

/**
 * Generates on-device inference text via the native gemini-nano-bridge Expo module.
 */
export async function generateOnDeviceText(
  prompt: string
): Promise<{ text: string; inferenceSource: string }> {
  const bridge = await import('../../../modules/gemini-nano-bridge');
  const text = await bridge.generateText(prompt);
  return { text, inferenceSource: 'ON_DEVICE' };
}

function isValidBlueprintDoc(data: unknown): data is ReasoningBlueprint {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<ReasoningBlueprint>;
  return (
    candidate.schema === 'prism-blueprint-v1' &&
    typeof candidate.goal === 'string' &&
    Array.isArray(candidate.steps) &&
    candidate.steps.every(
      (s) => Boolean(s && typeof s === 'object' && typeof (s as { action?: unknown }).action === 'string')
    )
  );
}

function docExists(snap: { exists: boolean | (() => boolean) } | null): boolean {
  if (!snap) return false;
  const existsProp = (snap as unknown as { exists: boolean | (() => boolean) }).exists;
  return typeof existsProp === 'function' ? existsProp.call(snap) : Boolean(existsProp);
}

/**
 * Reads a cached ReasoningBlueprint from Firestore (local cache first, optional network).
 */
export async function readCachedBlueprintDoc(
  topologyHash: string,
  allowNetwork: boolean
): Promise<ReasoningBlueprint | null> {
  try {
    const db = getFirebaseFirestore();
    const ref = doc(collection(db, 'blueprints'), topologyHash);

    const cacheSnap = await getDocFromCache(ref).catch(() => null);
    if (docExists(cacheSnap)) {
      const data = cacheSnap!.data();
      if (isValidBlueprintDoc(data)) {
        return data;
      }
    }

    if (!allowNetwork) return null;

    const netSnap = await getDoc(ref).catch(() => null);
    if (docExists(netSnap)) {
      const data = netSnap!.data();
      if (isValidBlueprintDoc(data)) {
        return data;
      }
    }
  } catch {
    // Offline or uninitialized fallback
  }
  return null;
}

/**
 * Writes an anonymized ReasoningBlueprint to Firestore under its topology SHA-256 hash.
 */
export async function writeCachedBlueprintDoc(
  topologyHash: string,
  blueprint: ReasoningBlueprint
): Promise<void> {
  try {
    const db = getFirebaseFirestore();
    await setDoc(doc(collection(db, 'blueprints'), topologyHash), {
      ...blueprint,
      topologyHash,
      cachedAt: Date.now(),
    });
  } catch {
    // Non-blocking when offline
  }
}

/**
 * Fetches recent cached ReasoningBlueprint documents from Firestore.
 */
export async function fetchRecentBlueprintDocs(): Promise<
  Array<{
    id: string;
    topologyHash: string;
    goal: string;
    steps: ReasoningBlueprint['steps'];
    cachedAt: number;
  }>
> {
  try {
    const db = getFirebaseFirestore();
    const blueprintsCol = collection(db, 'blueprints');
    const snap = await getDocs(query(blueprintsCol, orderBy('cachedAt', 'desc'), limit(20))).catch(
      () => getDocs(query(blueprintsCol, limit(20)))
    );

    const results: Array<{
      id: string;
      topologyHash: string;
      goal: string;
      steps: ReasoningBlueprint['steps'];
      cachedAt: number;
    }> = [];

    snap.forEach((docSnap: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
      const data = docSnap.data();
      if (isValidBlueprintDoc(data)) {
        const record = data as ReasoningBlueprint & { topologyHash?: string; cachedAt?: number };
        results.push({
          id: docSnap.id,
          topologyHash: record.topologyHash || docSnap.id,
          goal: record.goal,
          steps: record.steps,
          cachedAt: typeof record.cachedAt === 'number' ? record.cachedAt : Date.now(),
        });
      }
    });

    return results;
  } catch {
    return [];
  }
}
