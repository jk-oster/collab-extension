import browser from "webextension-polyfill";
import { sendMessage, type UiEvents } from "@/messaging";

export type UiMessageType = keyof UiEvents;

const WEB_PAGE_PATTERN = /^https?:\/\//;

/**
 * Forward a UI command to the content script in the active tab. Non-web tabs
 * (chrome://, about:, the new-tab page) have no content script, so they are a no-op.
 */
export async function sendToActiveTab(type: UiMessageType): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId = tab?.id;

  if (tabId === undefined || !WEB_PAGE_PATTERN.test(tab.url ?? "")) return;

  try {
    await sendMessage(type, undefined, tabId);
  } catch (error) {
    console.error(`[tabs] Failed to send "${type}" to tab ${tabId}`, error);
  }
}
