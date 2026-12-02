import { registerService } from "@webext-core/proxy-service";
import { SessionService } from "@/background-services/session-service";
import { onMessage } from "@/messaging";
import { SESSION_SERVICE } from "@/session-contract";
import { initializeStore } from "@/store";

const sessionService = new SessionService();
registerService(SESSION_SERVICE, sessionService);

void initializeStore().catch((error: unknown) => {
  console.error("[background] Failed to initialize the store", error);
});

onMessage("session:subscribe", async ({ data, sender }) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return;

  await sessionService.subscribe(data, tabId);
});

onMessage("session:unsubscribe", async ({ data, sender }) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return;

  await sessionService.unsubscribe(data.sessionId, tabId);
});
