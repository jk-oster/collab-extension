import {
    initializeStore,
    saveToExtStorageAnd,
    store
} from "@/store";
import {getRandId} from "@/lib/id";
import {getWindowTotalHeight} from "@/lib/coordinates";
import browser from "webextension-polyfill";
import {
    addMessage as addSessionMessage,
    createSession as createSessionInSession,
    deleteMessage as deleteSessionMessage,
    deleteShape as deleteSessionShape,
    initSessionListeners,
    joinSession as joinSessionInSession,
    leaveSession as leaveSessionInSession,
    saveShape as saveSessionShape,
    updatePosition as updateSessionPosition,
} from "@/session";

let interval = 0;

/** @returns {Promise<void>} Resolves once settings and listeners are ready. */
export async function initService() {

    // Load persisted settings and start syncing them with extension storage
    await initializeStore();

    // If no userId is set, generate a new one and save it
    if (!store.userId) {
        const userId = getRandId();
        saveToExtStorageAnd(store, 'userId', userId);
    }

    // Synchronize cursor position with store
    addEventListener("mousemove", (event) => {
        store.mouseX = event[store.positionType + 'X'] / window.innerWidth;
        store.mouseY = event[store.positionType + 'Y'] / getWindowTotalHeight();
        store.url = window.location.href;
    });

    // Synchronize selection with store
    addEventListener('mouseup', () => {
        const selectedText = getSelectionText();
        if (selectedText) {
            store.selectedText = selectedText
        }
        store.url = window.location.href;
    });

    // Realtime session snapshots pushed by the background service
    initSessionListeners({
        onUsers: markSelectionsOfUsers,
        onMessages: () => dispatchExtensionMessage('update-messages'),
    });

    // Add listeners for extension messages from popup, options or background
    addExtensionMessageListener('restart-interval', restartInterval);
    addExtensionMessageListener('join-session', joinSession);
    addExtensionMessageListener('create-session', createSession);
    addExtensionMessageListener('leave-session', deleteCurrentSession);
    addExtensionMessageListener('set-name', setName);
    addExtensionMessageListener('copy-to-clipboard', copySessionId);

    // Synchronize position with the session service
    restartInterval();

    // If user is already in a session, join it again
    if (store.sessionId && store.userId && store.name) {
        startSession().catch((error) => {
            console.error('[service] Failed to rejoin the stored session', error);
        });
    }

    // Initialize follow service interval
    initFollowUser();

}

export {getWindowTotalHeight};

// Set interval for following user position
export function initFollowUser() {
    setInterval(() => {
        if (store.userToFollow) {
            const user = store.users.find(user => user.id === store.userToFollow);
            if (user && user.url === window.location.href) {
                scrollToUser(user);
            }
        }
    }, 300);
}

/** @param {import("@/types").RemoteUser} user */
export function scrollToUser(user) {
    window.scrollTo(user.mouseX * window.innerWidth, (user.mouseY * getWindowTotalHeight()) - (window.innerHeight / 2));
}

// Copy text to clipboard
/** @param {string} [text] @returns {Promise<void>} */
export async function copyToClipboard(text = '') {
    return navigator.clipboard.writeText(text);
}

/**
 * Copy the current session id. The alert restores focus to the document, which
 * the clipboard API needs in Chrome.
 */
export async function copySessionId() {
    alert('Session ID copied to clipboard!');

    try {
        await copyToClipboard(store.sessionId);
    } catch (error) {
        console.error('[service] Failed to copy the session id', error);
    }
}

// Selection handling services

export function getSelectionText() {
    let text = "";
    if (window.getSelection) {
        text = window.getSelection().toString();
    } else if (document.selection && document.selection.type != "Control") {
        text = document.selection.createRange().text;
    }
    return text;
}

export function markSelectionsOfUsers() {
    removeMarkedSelection();
    store.users.forEach(user => {
        const selectedText = user.selectedText;
        if (selectedText) {
            // Wrap selected text in span
            highlightTextOccurrences(selectedText, user);
        }
    });
}

export function highlightTextOccurrences(text, user) {
    if (!text || text.length < 3) return;
    document.querySelectorAll('body *').forEach((element) => {
        for (const node of Array.from(element.childNodes)) {
            if (node.nodeType === Node.TEXT_NODE && node.textContent.includes(text)) {
                element.innerHTML = element.innerHTML.replace(text, `<span class="col-ex-selected-text" style="background-color: ${user.color}">$&</span>`);
                break;
            }
        }
    });
}

// Remove previous marked selection
export function removeMarkedSelection() {
    // unwrap selected text
    document.querySelectorAll('.col-ex-selected-text').forEach((element) => {
        element.outerHTML = element.innerHTML;
    });
}

// Session handling services

// Start an interval updating the position of the user in the session
export function restartInterval() {

    // Clear old interval if it exists
    clearInterval(interval);

    const getNewPosition = () => {
        return {
            mouseX: store.mouseX,
            mouseY: store.mouseY,
            selectedText: store.selectedText,
            url: store.url,
        };
    }

    const difference = (oldPosition) => {
        return oldPosition.mouseX !== store.mouseX ||
            oldPosition.mouseY !== store.mouseY ||
            oldPosition.selectedText !== store.selectedText ||
            oldPosition.url !== store.url;
    }

    const changedPosition = () => {
        if (difference(oldPosition)) {
            oldPosition = getNewPosition();
            return true;
        }
        return false;
    };

    let oldPosition = {};

    oldPosition = getNewPosition();
    // Check if position has changed

    // Interval to not spam the backend with updates
    interval = setInterval(() => {
        // If user is in a session and cursor position has changed update position
        if (store.sessionId && store.userId && store.name && changedPosition() && store.syncOn) {
            updateSessionPosition().catch((error) => {
                console.error('[service] Failed to sync the cursor position', error);
            });
        }
    }, 500);
}

// Create new session in the session service and join it
/** @returns {Promise<void>} */
export async function createSession() {

    const sessionId = await createSessionInSession();

    try {
        await copyToClipboard(sessionId);
    } catch (error) {
        console.error('[service] Failed to copy the session id', error);
    }

    alert('Session created. The Session ID has been copied to your ClipBoard! You can share this id with your friends: ' + sessionId);

    if (!store.name) {
        setName();
    }

    await startSession();

}

// Delete the user from the session service, store, extension storage and leave it
/** @returns {Promise<void>} */
export async function deleteCurrentSession() {
    const currentSessionId = store.sessionId;
    saveToExtStorageAnd(store, 'sessionId', '');

    await leaveSessionInSession(currentSessionId);
}

// Set name in store and extension storage
/** @returns {void} */
export function setName() {
    const name = prompt('Enter your name');
    if (name) {
        saveToExtStorageAnd(store, 'name', name);
    }
}

// Give user the option to enter a session id and join it
/** @returns {Promise<void>} */
export async function joinSession() {

    // If no name is set, prompt user to set one
    if (!store.name) {
        setName();
    }

    // Prompt user to enter session id
    const sessionId = prompt('Enter session id');
    if (!sessionId) return;

    await joinSessionInSession(sessionId);

}

// Add user to session in the session service
export async function startSession() {
    if (store.sessionId) {
        await joinSessionInSession(store.sessionId);
    }
}

// Legacy action routing for components that still speak the {action, data} protocol.
// Phases 6/7 replace these call sites with direct imports from "@/session".
export async function sendToRuntime({action = '', data = null}) {
    switch (action) {
        case 'create-session':
            return createSession();
        case 'start-session':
            return startSession();
        case 'leave-session':
            return deleteCurrentSession();
        case 'update-position':
            return updateSessionPosition(data?.position);
        case 'add-shape':
            return saveSessionShape(data?.shape);
        case 'delete-shape':
            return deleteSessionShape(data?.shapeId);
        case 'add-message':
            return addSessionMessage(data?.message);
        case 'delete-message':
            return deleteSessionMessage(data?.messageId);
        default:
            throw new Error(`Unsupported runtime action: ${action}`);
    }
}

// Extension Messaging Service

// Unused since phase 5 moved the popup to the typed ui:* events in messaging.ts.
export async function sendToCurrentContentScript(message = {action: '', data: null}) {
    try {
        const tabs = await browser.tabs.query({active: true, currentWindow: true});
        const tabId = tabs[0]?.id;

        if (tabId === undefined || !/^https?:\/\//.test(tabs[0]?.url ?? '')) return;

        await browser.tabs.sendMessage(tabId, message);
    } catch (e) {
        console.error(e);
    }
}

// Unused since phase 5; kept until the legacy bridge is removed in phase 8.
export async function sendToAllContentScripts({action = '', data = null}, responseCallback = () => {
}) {
    try {
        const tabs = await browser.tabs.query({});
        for (const tab of tabs) {
            if (tab.id === undefined) continue;
            await browser.tabs.sendMessage(tab.id, {action, data}).then(responseCallback);
        }
    } catch (e) {
        console.error(e);
    }
}

// Add a listener for messages from the popup or for same-page window events
const runtimeMessageCallbacks = new Map();
let runtimeMessageBridgeRegistered = false;

export function addExtensionMessageListener(action = 'update', callbackFn = () => {
}) {
    const callbacks = runtimeMessageCallbacks.get(action) ?? new Set();
    runtimeMessageCallbacks.set(action, callbacks);
    callbacks.add(callbackFn);
    ensureRuntimeMessageBridge();

    const windowHandler = (event) => {
        runCallback(action, callbackFn, event.detail);
    };
    addEventListener(action, windowHandler);

    return () => {
        callbacks.delete(callbackFn);
        removeEventListener(action, windowHandler);
    };
}

function ensureRuntimeMessageBridge() {
    if (runtimeMessageBridgeRegistered) return;
    runtimeMessageBridgeRegistered = true;

    browser.runtime.onMessage.addListener((message) => {
        if (!message || typeof message !== 'object' || !('action' in message)) return undefined;

        const callbacks = runtimeMessageCallbacks.get(message.action);
        if (!callbacks) return undefined;

        for (const callback of callbacks) {
            runCallback(message.action, callback, message.data);
        }

        return undefined;
    });
}

function runCallback(action, callbackFn, data) {
    const result = callbackFn(data);
    if (result instanceof Promise) {
        result.catch((error) => {
            console.error(`[service] "${action}" handler failed`, error);
        });
    }
}

export function dispatchExtensionMessage(action = '', data = {}) {
    window.dispatchEvent(new CustomEvent(action, {detail: data}));
}
