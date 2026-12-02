import { createProxyService } from "@webext-core/proxy-service";
import { onMessage, sendMessage } from "@/messaging";
import { SESSION_SERVICE, type SessionServiceApi } from "@/session-contract";
import { saveToExtStorageAnd, store } from "@/store";
import type { Message, RemoteUser, Shape } from "@/types";

const sessionService = createProxyService<SessionServiceApi>(SESSION_SERVICE);

/** Optional hooks for code that still reacts to store updates outside Vue. */
export interface SessionListenerCallbacks {
  onUsers?: (users: RemoteUser[]) => void;
  onShapes?: (shapes: Shape[]) => void;
  onMessages?: (messages: Message[]) => void;
}

let detachListeners: (() => void) | null = null;

/**
 * Map pushed snapshots into the store and return a cleanup for all three
 * listeners. The messaging API allows one listener per type per context, so a
 * second call replaces the first registration.
 */
export function initSessionListeners(callbacks: SessionListenerCallbacks = {}): () => void {
  detachListeners?.();

  const removeUsers = onMessage("session:users", ({ data }) => {
    store.users = data;
    callbacks.onUsers?.(data);
  });

  const removeShapes = onMessage("session:shapes", ({ data }) => {
    store.shapes = data;
    callbacks.onShapes?.(data);
  });

  const removeMessages = onMessage("session:messages", ({ data }) => {
    store.messages = data;
    callbacks.onMessages?.(data);
  });

  const cleanup = (): void => {
    removeUsers();
    removeShapes();
    removeMessages();
    if (detachListeners === cleanup) detachListeners = null;
  };

  detachListeners = cleanup;
  return cleanup;
}

/** Attach the current tab to a session; the background reads the tab id itself. */
export function subscribe(sessionId: string): Promise<void> {
  return sendMessage("session:subscribe", sessionId);
}

/** Detach the current tab; the last tab stops the background watchers. */
export function unsubscribe(sessionId: string, userId: string): Promise<void> {
  return sendMessage("session:unsubscribe", { sessionId, userId });
}

export async function createSession(): Promise<string> {
  const sessionId = await sessionService.createSession(currentUser());
  saveToExtStorageAnd(store, "sessionId", sessionId);

  await subscribe(sessionId);

  return sessionId;
}

export async function joinSession(sessionId: string = store.sessionId): Promise<void> {
  if (!sessionId) return;

  saveToExtStorageAnd(store, "sessionId", sessionId);

  await subscribe(sessionId);
  await sessionService.joinSession(sessionId, currentUser());
}

/** Delete the user document, then detach the tab; unsubscribe also runs if the delete fails. */
export async function leaveSession(sessionId: string = store.sessionId): Promise<void> {
  try {
    if (store.userId) {
      await sessionService.leaveSession(store.userId);
    }
  } finally {
    if (sessionId) {
      await unsubscribe(sessionId, store.userId);
    }
  }
}

export function updatePosition(position: RemoteUser = currentUser()): Promise<void> {
  return sessionService.updatePosition(position);
}

export function saveShape(shape: Shape): Promise<void> {
  return sessionService.saveShape(shape);
}

export function deleteShape(shapeId: string): Promise<void> {
  return sessionService.deleteShape(shapeId);
}

export function addMessage(message: Message): Promise<void> {
  return sessionService.addMessage(message);
}

export function deleteMessage(messageId: string): Promise<void> {
  return sessionService.deleteMessage(messageId);
}

function currentUser(): RemoteUser {
  return {
    id: store.userId,
    name: store.name,
    url: store.url,
    mouseX: store.mouseX,
    mouseY: store.mouseY,
    scrollY: store.scrollY,
    selectedText: store.selectedText,
    color: store.color,
  };
}
