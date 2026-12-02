import type { FirebaseOptions } from "firebase/app";

/**
 * Firebase web app config. The committed values are placeholders so the repo
 * builds out of the box; replace them locally with your own Firebase project.
 * Firebase web API keys are public identifiers, but this repo keeps the real
 * key out of version control.
 */
export const FIREBASE_CONFIG: FirebaseOptions = {
  apiKey: "",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "",
  appId: "",
};
