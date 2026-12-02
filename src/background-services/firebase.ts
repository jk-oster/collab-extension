import { initializeApp } from "firebase/app";
import { FIREBASE_CONFIG } from "@/firebase-config";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";

/** The single Firestore client owned by the background service worker. */
const db: Firestore = getFirestore(initializeApp(FIREBASE_CONFIG));

/** Write (or overwrite) one document. `path` is slash-delimited, e.g. `sessions/abc`. */
export async function setDocument(path: string, data: DocumentData): Promise<void> {
  await setDoc(doc(db, path), data);
}

/** Delete one document. Deleting a missing document is a no-op in Firestore. */
export async function deleteDocument(path: string): Promise<void> {
  await deleteDoc(doc(db, path));
}

/**
 * Watch a collection and hand every snapshot to `onData` with the document id
 * injected, so consumers never depend on a duplicated `id` field in the data.
 */
export function watchCollection<T extends { id: string }>(
  path: string,
  onData: (items: T[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      // Firestore has no schema, so the document shape is a caller-side contract.
      const items = snapshot.docs.map(
        (snapshotDoc) => ({ ...snapshotDoc.data(), id: snapshotDoc.id }) as T,
      );
      onData(items);
    },
    onError,
  );
}
