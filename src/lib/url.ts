/** Exact-href comparison used to scope cursors and shapes to one page. */
export function isSameUrl(url: string, currentUrl = window.location.href): boolean {
  return url === currentUrl;
}

export type UrlChangeListener = (url: string) => void;

const urlListeners = new Set<UrlChangeListener>();
let installed = false;
let lastUrl = "";
let originalPushState: History["pushState"] | undefined;
let originalReplaceState: History["replaceState"] | undefined;

function notifyUrlChange(): void {
  const url = window.location.href;
  if (url === lastUrl) return;

  lastUrl = url;
  for (const listener of urlListeners) {
    listener(url);
  }
}

/**
 * SPA URL listener. `popstate`/`hashchange` cover real navigations; the history
 * patches only see calls made from the same JS world, which is enough for a
 * content script that just needs to know when to re-scope its UI.
 */
export function onUrlChange(listener: UrlChangeListener): () => void {
  urlListeners.add(listener);
  installUrlListeners();

  return () => {
    urlListeners.delete(listener);
    if (urlListeners.size === 0) uninstallUrlListeners();
  };
}

function installUrlListeners(): void {
  if (installed) return;
  installed = true;
  lastUrl = window.location.href;

  originalPushState = history.pushState;
  originalReplaceState = history.replaceState;
  history.pushState = function (data, unused, url) {
    originalPushState?.call(history, data, unused, url);
    notifyUrlChange();
  };
  history.replaceState = function (data, unused, url) {
    originalReplaceState?.call(history, data, unused, url);
    notifyUrlChange();
  };

  window.addEventListener("popstate", notifyUrlChange);
  window.addEventListener("hashchange", notifyUrlChange);
}

function uninstallUrlListeners(): void {
  if (!installed) return;
  installed = false;

  if (originalPushState) history.pushState = originalPushState;
  if (originalReplaceState) history.replaceState = originalReplaceState;
  originalPushState = undefined;
  originalReplaceState = undefined;

  window.removeEventListener("popstate", notifyUrlChange);
  window.removeEventListener("hashchange", notifyUrlChange);
}
