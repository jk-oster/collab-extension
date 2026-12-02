import { defineExtensionMessaging } from "@webext-core/messaging";
import type { Message, RemoteUser, Shape } from "@/types";

/**
 * Popup commands executed by the content script, because they use page-level
 * APIs (`alert`, `prompt`, `navigator.clipboard`, the store's live state).
 */
export interface UiEvents {
  "ui:toggle-sidebar": undefined;
  "ui:create-session": undefined;
  "ui:join-session": undefined;
  "ui:leave-session": undefined;
  "ui:set-name": undefined;
  "ui:copy-session-id": undefined;
  "ui:restart-interval": undefined;
}

/** Tab commands and background push snapshots. */
interface SessionEvents extends UiEvents {
  "session:subscribe": (sessionId: string) => void;
  "session:unsubscribe": (data: { sessionId: string; userId: string }) => void;
  "session:users": (users: RemoteUser[]) => void;
  "session:shapes": (shapes: Shape[]) => void;
  "session:messages": (messages: Message[]) => void;
}

/** One messenger per JS context; `onMessage` allows a single listener per type. */
export const { sendMessage, onMessage } = defineExtensionMessaging<SessionEvents>();
