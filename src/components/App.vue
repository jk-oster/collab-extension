<template>
    <draggable
        v-if="!store.showOffCanvas"
        position-type="fixed"
        additional-class="col-ex-drag-menu"
        :initial-left="store.menuLeft >= 0 ? store.menuLeft : undefined"
        :initial-top="store.menuTop >= 0 ? store.menuTop : undefined"
        @dragging="saveTogglePosition"
    >
        <button class="col-ex-btn col-ex-btn-primary" @click="toggleOffCanvas">
            <icon name="users"></icon>
            Open Collab
        </button>
    </draggable>

    <aside
        :class="['col-ex-sidebar', store.showOffCanvas ? 'col-ex-translate-x-0' : 'col-ex-translate-x-full']"
        aria-label="Collaborative browsing sidebar"
    >
        <header class="col-ex-header">
            <div>
                <h1 class="col-ex-title">Collab</h1>
                <p
                    class="col-ex-status"
                    :class="{ 'is-online': !!store.sessionId }"
                    role="status"
                    aria-live="polite"
                >
                    {{ statusText }}
                </p>
            </div>
            <button class="col-ex-icon-btn" aria-label="Close sidebar" @click="toggleOffCanvas">
                <icon name="eye"></icon>
            </button>
        </header>

        <template v-if="store.sessionId">
            <section class="col-ex-card">
                <div class="col-ex-session-row">
                    <code class="col-ex-session-id" :title="store.sessionId">{{ store.sessionId }}</code>
                    <button class="col-ex-btn" @click="copySessionId()">
                        <icon name="paste"></icon>
                        Copy
                    </button>
                </div>
                <div class="col-ex-row">
                    <button class="col-ex-btn" @click="setName()">
                        <icon name="pencil"></icon>
                        Set name
                    </button>
                    <button class="col-ex-btn col-ex-btn-danger" @click="deleteCurrentSession()">
                        <icon name="bin"></icon>
                        Leave session
                    </button>
                </div>
            </section>

            <user-scroll-follow :show-btn-text="true" :users="usersToDisplay"></user-scroll-follow>
            <shapes v-if="store.name"></shapes>
            <messages v-if="store.name"></messages>
        </template>

        <template v-else>
            <p class="col-ex-empty">
                Start a shared browsing session, or join one with a session ID.
            </p>
            <div class="col-ex-row">
                <button class="col-ex-btn col-ex-btn-primary" @click="createSession()">
                    <icon name="users"></icon>
                    Create session
                </button>
                <button class="col-ex-btn" @click="joinSession()">
                    <icon name="user-plus"></icon>
                    Join session
                </button>
            </div>
        </template>

        <details class="col-ex-debug">
            <summary>Details</summary>
            <dl>
                <dt>User</dt>
                <dd>{{ store.name || "Anonymous" }}</dd>
                <dt>Sync</dt>
                <dd>{{ store.syncOn ? "on" : "off" }} · every {{ store.updateInterval }} ms</dd>
                <dt>Cursor</dt>
                <dd>{{ store.positionType }} · {{ store.cursorSize }}px</dd>
                <dt>Position</dt>
                <dd>
                    {{ (store.mouseX * viewportWidth()).toFixed(0) }},
                    {{ (store.mouseY * documentHeight()).toFixed(0) }}
                </dd>
            </dl>
            <ul v-if="store.users.length">
                <li v-for="user of store.users" :key="user.id">
                    {{ user.name || "Anonymous" }}
                    <a :href="user.url" target="_blank" rel="noopener noreferrer">{{ user.url }}</a>
                </li>
            </ul>
        </details>
    </aside>

    <user-cursor :users="usersToDisplay"></user-cursor>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import Draggable from "@/components/Draggable.vue";
import Icon from "@/components/Icon.vue";
import Messages from "@/components/Messages.vue";
import Shapes from "@/components/Shapes.vue";
import UserCursor from "@/components/UserCursor.vue";
import UserScrollFollow from "@/components/UserScrollFollow.vue";
import { useFollow } from "@/composables/useFollow";
import { useSelectionSync } from "@/composables/useSelectionSync";
import { useSession } from "@/composables/useSession";
import { getWindowTotalHeight } from "@/lib/coordinates";
import {
    copySessionId,
    createSession,
    deleteCurrentSession,
    joinSession,
    setName,
} from "@/lib/session-actions";
import { filterUsersForDisplay } from "@/lib/users";
import { onMessage } from "@/messaging";
import { store } from "@/store";

const usersToDisplay = computed(() =>
    filterUsersForDisplay(store.users, store.userId, store.showSelf),
);

const statusText = computed(() => {
    if (!store.sessionId) return "Not in a session";

    const name = store.name || "Anonymous";
    const count = store.users.length;
    return count > 1 ? `In session as ${name} · ${count} users` : `In session as ${name}`;
});

const session = useSession();
const selectionSync = useSelectionSync();
const follow = useFollow();
const removeMessageHandlers: Array<() => void> = [];

function viewportWidth(): number {
    return window.innerWidth;
}

function documentHeight(): number {
    return getWindowTotalHeight();
}

function toggleOffCanvas(): void {
    store.showOffCanvas = !store.showOffCanvas;
}

function saveTogglePosition({ left, top }: { left: number; top: number }): void {
    store.menuLeft = left;
    store.menuTop = top;
}

function registerMessageHandlers(): void {
    removeMessageHandlers.push(
        onMessage("ui:toggle-sidebar", () => toggleOffCanvas()),
        onMessage("ui:create-session", () => void createSession()),
        onMessage("ui:join-session", () => void joinSession()),
        onMessage("ui:leave-session", () => void deleteCurrentSession()),
        onMessage("ui:set-name", () => setName()),
        onMessage("ui:copy-session-id", () => void copySessionId()),
        onMessage("ui:restart-interval", () => session.restartPositionSync()),
    );
}

onMounted(async () => {
    try {
        await session.start();
    } catch (error) {
        console.error("[app] Failed to initialize the content runtime", error);
        session.stop();
        return;
    }

    registerMessageHandlers();
    selectionSync.start();
    follow.start();
});

onBeforeUnmount(() => {
    for (const removeHandler of removeMessageHandlers) {
        removeHandler();
    }
    removeMessageHandlers.length = 0;

    selectionSync.stop();
    follow.stop();
    session.stop();
});
</script>
