/** Firestore document and store models. Field names match the existing documents. */

export type SessionId = string;

/** Runtime connection state for the UI; never persisted. */
export type ConnectionState = "idle" | "connecting" | "connected" | "error";

/** Coordinate raw event space the extension can read from. */
export type PositionType = "client" | "page" | "screen";

/** A user document at `sessions/{sessionId}/users/{userId}`. */
export interface RemoteUser {
  id: string;
  name: string;
  url: string;
  mouseX: number;
  mouseY: number;
  scrollY?: number;
  selectedText: string;
  color: string;
}

/** A shape document at `sessions/{sessionId}/shapes/{shapeId}`. */
export interface Shape {
  id: string;
  user: string;
  url: string;
  left: number;
  top: number;
  width: number;
  height: number;
  date: number;
  color: string;
  /** HTML from the Tiptap editor; the document is written on blur/Alt+Enter. */
  text?: string;
}

/** A message document at `sessions/{sessionId}/messages/{messageId}`. */
export interface Message {
  id: string;
  user: string;
  text: string;
  date: number;
}

/** Everything that is written to `browser.storage.sync`. Every key is a primitive. */
export interface PersistedSettings {
  sessionId: SessionId;
  userId: string;
  name: string;
  positionType: PositionType;
  cursorSize: number;
  showSelf: boolean;
  syncOn: boolean;
  updateInterval: number;
  showOffCanvas: boolean;
  color: string;
  showShapes: boolean;
  showToolbar: boolean;
  menuLeft: number;
  menuTop: number;
}

/** The reactive store: persisted settings plus session/runtime data that is never persisted. */
export interface ExtensionConfig extends PersistedSettings {
  url: string;
  selectedText: string;
  mouseX: number;
  mouseY: number;
  users: RemoteUser[];
  messages: Message[];
  shapes: Shape[];
  userToFollow: string;
  scrollY: number;
  followPaused: boolean;
  connectionState: ConnectionState;
  lastError: string;
}
