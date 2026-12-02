import type { FirebaseOptions } from "firebase/app";

// Build-time config: VITE_FIREBASE_* from .env.local or CI secrets, never committed.
const env = import.meta.env;
const envNames = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

function toFirebaseKey(name: string): string {
  const [first, ...rest] = name.replace("VITE_FIREBASE_", "").toLowerCase().split("_");
  return first + rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
}

export const FIREBASE_CONFIG = Object.fromEntries(
  envNames.map((name) => [toFirebaseKey(name), env[name] ?? ""]),
) as unknown as FirebaseOptions;
