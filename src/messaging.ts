import { defineExtensionMessaging } from "@webext-core/messaging";
import type { Message, RemoteUser, Shape } from "@/types";

/** Tab commands and background push snapshots. */
interface SessionEvents {
  "session:subscribe": (sessionId: string) => void;
  "session:unsubscribe": (data: { sessionId: string; userId: string }) => void;
  "session:users": (users: RemoteUser[]) => void;
  "session:shapes": (shapes: Shape[]) => void;
  "session:messages": (messages: Message[]) => void;
}

/** One messenger per JS context; `onMessage` allows a single listener per type. */
export const { sendMessage, onMessage } = defineExtensionMessaging<SessionEvents>();
