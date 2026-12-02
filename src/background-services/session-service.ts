import browser from "webextension-polyfill";
import { sendMessage } from "@/messaging";
import { getRandId } from "@/lib/id";
import { deleteDocument, setDocument, watchCollection } from "@/background-services/firebase";
import type { Message, RemoteUser, Shape } from "@/types";

/** `browser.storage.local` payload so an evicted worker can rehydrate its watchers. */
interface PersistedSessionState {
  sessionId: string;
  tabIds: number[];
}

const SESSION_STATE_KEY = "sessionServiceState";

function isPersistedSessionState(value: unknown): value is PersistedSessionState {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Record<string, unknown>;
  return (
    typeof record.sessionId === "string" &&
    Array.isArray(record.tabIds) &&
    record.tabIds.every((tabId) => typeof tabId === "number")
  );
}

/**
 * Owns Firestore, the active session id, the snapshot listeners and the subscribed tabs. Only the background worker talks to Firestore.
 *
 * MV3 eviction gap: state rehydrates on the next command or subscription; updates emitted while the worker sleeps appear in the next snapshot.
 */
export class SessionService {
  private activeSessionId: string | null = null;
  private readonly subscribedTabs = new Set<number>();
  private watchers: Array<() => void> = [];
  private hydration: Promise<void> | null = null;

  constructor() {
    browser.tabs.onRemoved.addListener(this.handleTabRemoved);
  }

  async createSession(user: RemoteUser): Promise<string> {
    await this.ensureActiveSession();

    const sessionId = getRandId();
    const createdAt = Date.now();

    await setDocument(`sessions/${sessionId}`, { id: sessionId, createdAt });
    await setDocument(`sessions/${sessionId}/users/${user.id}`, { ...user });

    return sessionId;
  }

  /** Permissive join: the session document does not have to exist. */
  async joinSession(sessionId: string, user: RemoteUser): Promise<void> {
    await this.ensureActiveSession();
    await setDocument(`sessions/${sessionId}/users/${user.id}`, { ...user });
  }

  async leaveSession(userId: string): Promise<void> {
    await this.ensureActiveSession();

    const sessionId = this.activeSessionId;
    if (!sessionId) return;

    await deleteDocument(`sessions/${sessionId}/users/${userId}`);
  }

  async updatePosition(position: RemoteUser): Promise<void> {
    const sessionId = await this.requireActiveSession();
    await setDocument(`sessions/${sessionId}/users/${position.id}`, { ...position });
  }

  async saveShape(shape: Shape): Promise<void> {
    const sessionId = await this.requireActiveSession();
    await setDocument(`sessions/${sessionId}/shapes/${shape.id}`, { ...shape });
  }

  async deleteShape(shapeId: string): Promise<void> {
    const sessionId = await this.requireActiveSession();
    await deleteDocument(`sessions/${sessionId}/shapes/${shapeId}`);
  }

  async addMessage(message: Message): Promise<void> {
    const sessionId = await this.requireActiveSession();
    await setDocument(`sessions/${sessionId}/messages/${message.id}`, { ...message });
  }

  async deleteMessage(messageId: string): Promise<void> {
    const sessionId = await this.requireActiveSession();
    await deleteDocument(`sessions/${sessionId}/messages/${messageId}`);
  }

  /** Attach a tab to a session, starting or switching the snapshot listeners. */
  async subscribe(sessionId: string, tabId: number): Promise<void> {
    await this.ensureActiveSession();

    if (this.activeSessionId !== sessionId) {
      this.stopWatchers();
      this.subscribedTabs.clear();
      this.activeSessionId = sessionId;
    }

    this.subscribedTabs.add(tabId);

    if (this.watchers.length === 0) {
      this.startWatchers(sessionId);
    }

    await this.persistState();
  }

  /** Detach a tab; the last one turns all snapshot listeners off. */
  async unsubscribe(sessionId: string, tabId: number): Promise<void> {
    await this.ensureActiveSession();
    if (this.activeSessionId !== sessionId) return;

    this.subscribedTabs.delete(tabId);

    if (this.subscribedTabs.size === 0) {
      this.stopWatchers();
      this.activeSessionId = null;
    }

    await this.persistState();
  }

  private readonly handleTabRemoved = (tabId: number): void => {
    void this.removeTab(tabId).catch((error: unknown) => {
      console.error("[session-service] Failed to clean up a closed tab", error);
    });
  };

  private async removeTab(tabId: number): Promise<void> {
    await this.ensureActiveSession();
    if (!this.subscribedTabs.delete(tabId)) return;

    if (this.subscribedTabs.size === 0) {
      this.stopWatchers();
      this.activeSessionId = null;
    }

    await this.persistState();
  }

  /**
   * Rehydrate `{ sessionId, tabIds }` once per worker lifetime and restart the
   * watchers whenever an active session has subscribers but no listeners.
   */
  private async ensureActiveSession(): Promise<void> {
    this.hydration ??= this.hydrate();

    await this.hydration;

    if (this.activeSessionId && this.subscribedTabs.size > 0 && this.watchers.length === 0) {
      this.startWatchers(this.activeSessionId);
    }
  }

  private async hydrate(): Promise<void> {
    const stored = await browser.storage.local.get(SESSION_STATE_KEY);
    const state = stored[SESSION_STATE_KEY];
    if (!isPersistedSessionState(state)) return;

    this.activeSessionId = state.sessionId || null;
    this.subscribedTabs.clear();
    for (const tabId of state.tabIds) {
      this.subscribedTabs.add(tabId);
    }
  }

  private async persistState(): Promise<void> {
    const state: PersistedSessionState = {
      sessionId: this.activeSessionId ?? "",
      tabIds: [...this.subscribedTabs],
    };

    await browser.storage.local.set({ [SESSION_STATE_KEY]: state });
  }

  private async requireActiveSession(): Promise<string> {
    await this.ensureActiveSession();

    if (!this.activeSessionId) {
      throw new Error("No active collaboration session");
    }

    return this.activeSessionId;
  }

  private startWatchers(sessionId: string): void {
    this.stopWatchers();

    this.watchers = [
      watchCollection<RemoteUser>(
        `sessions/${sessionId}/users`,
        (users) => this.deliver((tabId) => sendMessage("session:users", users, tabId)),
        (error) => this.logWatcherError("users", error),
      ),
      watchCollection<Shape>(
        `sessions/${sessionId}/shapes`,
        (shapes) => this.deliver((tabId) => sendMessage("session:shapes", shapes, tabId)),
        (error) => this.logWatcherError("shapes", error),
      ),
      watchCollection<Message>(
        `sessions/${sessionId}/messages`,
        (messages) => this.deliver((tabId) => sendMessage("session:messages", messages, tabId)),
        (error) => this.logWatcherError("messages", error),
      ),
    ];
  }

  private stopWatchers(): void {
    for (const unsubscribe of this.watchers) {
      unsubscribe();
    }
    this.watchers = [];
  }

  /** Push one snapshot to every subscribed tab without failing the other tabs. */
  private deliver(send: (tabId: number) => Promise<unknown>): void {
    for (const tabId of this.subscribedTabs) {
      void send(tabId).catch((error: unknown) => {
        console.error(`[session-service] Failed to push an update to tab ${tabId}`, error);
      });
    }
  }

  private logWatcherError(collectionName: string, error: Error): void {
    console.error(`[session-service] ${collectionName} snapshot listener failed`, error);
  }
}
