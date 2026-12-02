import type { ProxyServiceKey } from "@webext-core/proxy-service";
import type { Message, RemoteUser, Shape } from "@/types";

/**
 * The background service surface. Content scripts only see this interface; all
 * Firestore access happens behind the proxy.
 */
export interface SessionServiceApi {
  createSession(user: RemoteUser): Promise<string>;
  joinSession(sessionId: string, user: RemoteUser): Promise<void>;
  leaveSession(userId: string): Promise<void>;
  updatePosition(position: RemoteUser): Promise<void>;
  saveShape(shape: Shape): Promise<void>;
  deleteShape(shapeId: string): Promise<void>;
  addMessage(message: Message): Promise<void>;
  deleteMessage(messageId: string): Promise<void>;
  subscribe(sessionId: string, tabId: number): Promise<void>;
  unsubscribe(sessionId: string, tabId: number): Promise<void>;
}

/**
 * Keep this module free of Firebase imports: content scripts import the key and
 * a stray runtime import would pull the whole SDK into the page bundle.
 */
export const SESSION_SERVICE = "session" as ProxyServiceKey<SessionServiceApi>;
