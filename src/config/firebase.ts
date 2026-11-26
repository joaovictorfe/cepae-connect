import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  getReactNativePersistence,
  Auth,
} from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const firebaseConfig: FirebaseClientConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'cepae-connect.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'cepae-connect',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'cepae-connect.appspot.com',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = (): boolean => {
  return (
    Boolean(firebaseConfig.apiKey) &&
    Boolean(firebaseConfig.projectId) &&
    firebaseConfig.apiKey !== 'your_api_key_here'
  );
};

/**
 * Remove recursivamente propriedades com valor `undefined` de um objeto ou array para evitar
 * que o Firestore lance o erro "Unsupported field value: undefined".
 */
export function sanitizeFirestoreData<T extends Record<string, any>>(data: T): Partial<T> {
  if (data === null || typeof data !== 'object') {
    return data;
  }

  // Preserva instâncias especiais do Firestore (ex: FieldValue, serverTimestamp, Timestamp) e Dates
  if (
    data.constructor &&
    data.constructor.name !== 'Object' &&
    data.constructor.name !== 'Array'
  ) {
    return data;
  }

  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) =>
        typeof item === 'object' && item !== null ? sanitizeFirestoreData(item) : item
      ) as unknown as Partial<T>;
  }

  const sanitized: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      if (typeof value === 'object' && value !== null) {
        sanitized[key] = sanitizeFirestoreData(value);
      } else {
        sanitized[key] = value;
      }
    }
  }
  return sanitized as Partial<T>;
}

// Singleton initialization
let app: FirebaseApp;
let auth: Auth;
let db: Firestore;

if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
  // React Native persistence com AsyncStorage conforme AGENTS.md
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    // Se já estiver inicializado em hot-reload
    auth = getAuth(app);
  }

  try {
    db = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });
  } catch (error) {
    db = getFirestore(app);
  }
} else {
  app = getApp();
  auth = getAuth(app);
  try {
    db = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });
  } catch (error) {
    db = getFirestore(app);
  }
}

export { app, auth, db };
