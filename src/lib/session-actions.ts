import { clearSelectionHighlights } from "@/lib/selection";
import {
  createSession as createSessionInSession,
  joinSession as joinSessionInSession,
  leaveSession as leaveSessionInSession,
} from "@/session";
import { saveToExtStorageAnd, store } from "@/store";

export interface ProfileInput {
  name: string;
  color: string;
}

/** Write the display name and color to the store and storage. */
export function updateProfile({ name, color }: ProfileInput): void {
  saveToExtStorageAnd(store, "name", name.trim() || "Anonymous");
  saveToExtStorageAnd(store, "color", color);
}

/** Copy text to the clipboard; resolves false when the API is unavailable. */
export async function copyToClipboard(text = ""): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.error("[session-actions] Failed to copy to the clipboard", error);
    return false;
  }
}

/** Invite link uses the current page; the content script recognises the hash. */
export function buildInviteLink(sessionId = store.sessionId): string {
  if (!sessionId) return "";

  const url = new URL(window.location.href);
  url.hash = `collab=${encodeURIComponent(sessionId)}`;
  return url.toString();
}

/** Accept a bare session code or an invite URL containing `#collab=`. */
export function parseInviteCode(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const match = trimmed.match(/(?:#|&)collab=([^&]+)/);
  if (match) return decodeURIComponent(match[1]).trim();

  return /^[a-z0-9]{8,32}$/i.test(trimmed) ? trimmed : "";
}

export async function copyInviteLink(sessionId = store.sessionId): Promise<boolean> {
  return copyToClipboard(buildInviteLink(sessionId));
}

export async function createSession(profile: ProfileInput): Promise<string> {
  updateProfile(profile);
  store.connectionState = "connecting";
  store.lastError = "";

  try {
    const sessionId = await createSessionInSession();
    const joined = await startSession();
    if (!joined) throw new Error(store.lastError || "Could not join the new session.");
    store.connectionState = "connected";
    return sessionId;
  } catch (error) {
    store.connectionState = "error";
    store.lastError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

export async function joinSession(input: string, profile: ProfileInput): Promise<string> {
  const sessionId = parseInviteCode(input);
  if (!sessionId) throw new Error("Enter a valid session code or invite link.");

  updateProfile(profile);
  store.connectionState = "connecting";
  store.lastError = "";

  try {
    await joinSessionInSession(sessionId);
    store.connectionState = "connected";
    return sessionId;
  } catch (error) {
    store.connectionState = "error";
    store.lastError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

/** Rejoin the stored session; used on page load and for retry. */
export async function startSession(): Promise<boolean> {
  if (!store.sessionId) return false;

  store.connectionState = "connecting";
  store.lastError = "";

  try {
    await joinSessionInSession(store.sessionId);
    store.connectionState = "connected";
    return true;
  } catch (error) {
    store.connectionState = "error";
    store.lastError = error instanceof Error ? error.message : String(error);
    console.error("[session-actions] Failed to rejoin the stored session", error);
    return false;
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
  store.followPaused = false;
  store.selectedText = "";
  store.connectionState = "idle";
  store.lastError = "";
  clearSelectionHighlights();
}
