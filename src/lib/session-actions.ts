import { clearSelectionHighlights } from "@/lib/selection";
import {
  createSession as createSessionInSession,
  joinSession as joinSessionInSession,
  leaveSession as leaveSessionInSession,
} from "@/session";
import { saveToExtStorageAnd, store } from "@/store";

/** Copy text to the clipboard; rejects when the clipboard API is unavailable. */
export async function copyToClipboard(text = ""): Promise<void> {
  await navigator.clipboard.writeText(text);
}

/** The alert restores document focus, which the clipboard API needs in Chrome. */
export async function copySessionId(): Promise<void> {
  alert("Session ID copied to clipboard!");

  try {
    await copyToClipboard(store.sessionId);
  } catch (error) {
    console.error("[session-actions] Failed to copy the session id", error);
  }
}

/** Prompt for a display name and persist it. A cancelled prompt changes nothing. */
export function setName(): void {
  const name = prompt("Enter your name");

  if (name) {
    saveToExtStorageAnd(store, "name", name);
  }
}

export async function createSession(): Promise<void> {
  try {
    const sessionId = await createSessionInSession();

    try {
      await copyToClipboard(sessionId);
    } catch (error) {
      console.error("[session-actions] Failed to copy the session id", error);
    }

    alert(
      "Session created. The Session ID has been copied to your ClipBoard! " +
        "You can share this id with your friends: " +
        sessionId,
    );

    if (!store.name) {
      setName();
    }

    await startSession();
  } catch (error) {
    reportSessionError("create", error);
  }
}

/** Prompt for a session id; an empty or cancelled prompt never reaches storage. */
export async function joinSession(): Promise<void> {
  if (!store.name) {
    setName();
  }

  const sessionId = prompt("Enter session id")?.trim();

  if (!sessionId) return;

  try {
    await joinSessionInSession(sessionId);
  } catch (error) {
    reportSessionError("join", error);
  }
}

/** Join the session already stored for this profile. */
export async function startSession(): Promise<void> {
  if (!store.sessionId) return;

  try {
    await joinSessionInSession(store.sessionId);
  } catch (error) {
    // Auto-rejoin on page load must not pop an alert on every page.
    console.error("[session-actions] Failed to rejoin the stored session", error);
  }
}

/** Leave the session; the service call removes the user doc and unsubscribes this tab. */
export async function deleteCurrentSession(): Promise<void> {
  const sessionId = store.sessionId;

  try {
    if (sessionId) {
      await leaveSessionInSession(sessionId);
    }
  } catch (error) {
    console.error("[session-actions] Failed to leave the session", error);
  } finally {
    resetSessionState();
  }
}

function resetSessionState(): void {
  saveToExtStorageAnd(store, "sessionId", "");
  store.users = [];
  store.shapes = [];
  store.messages = [];
  store.userToFollow = "";
  store.selectedText = "";
  clearSelectionHighlights();
}

function reportSessionError(action: string, error: unknown): void {
  console.error(`[session-actions] Failed to ${action} the session`, error);
  const message = error instanceof Error ? error.message : String(error);
  alert(`Could not ${action} the session: ${message}`);
}
