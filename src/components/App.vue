<template>
    <draggable position-type="fixed" additional-class="col-ex-drag-menu">
        <button class="col-ex-btn" @click="toggleOffCanvas">
            <icon name="eye"></icon>
            Toggle Sidebar
        </button>
    </draggable>

    <div :class="['col-ex-sidebar', store.showOffCanvas ? 'col-ex-translate-x-0' : 'col-ex-translate-x-full']">
        <details>
            <summary class="col-ex-summary">
                <h3>COLLAB EXT</h3>
                <button class="col-ex-btn" @click="toggleOffCanvas">
                    <icon name="eye"></icon>
                    Hide Sidebar
                </button>
            </summary>
            <div>
                <div>
                    <button class="col-ex-btn" @click="copySessionId()">
                        <icon name="paste"></icon>
                        Copy Session ID
                    </button>
                    <button class="col-ex-btn" @click="setName()">
                        <icon name="pencil"></icon>
                        Set name
                    </button>
                    <button class="col-ex-btn" @click="deleteCurrentSession()">
                        <icon name="bin"></icon>
                        Leave Session
                    </button>
                </div>
                <div>Session ID: "{{ store.sessionId }}"</div>
                <div>User ID: "{{ store.userId }}"</div>
                <div>Name: "{{ store.name }}"</div>
                <div>Update Interval: "{{ store.updateInterval }}ms"</div>
                <div>Sync On: "{{ store.syncOn }}"</div>
                <div>Show Self: "{{ store.showSelf }}"</div>
                <div>Cursor Size: "{{ store.cursorSize }}px"</div>
                <div>{{ store.positionType }}X: "{{ (store.mouseX * viewportWidth()).toFixed(0) }}"</div>
                <div>{{ store.positionType }}Y: "{{ (store.mouseY * documentHeight()).toFixed(0) }}"</div>
                <div>
                    <span>Users:</span>
                    <ul>
                        <li v-for="user of store.users" :key="user.id">
                            {{ user.id }}: <span>{{ user.name.slice(0, 10) }}</span> - <a
                                :href="user.url">{{ user.url.slice(0, 25) }}</a>
                        </li>
                    </ul>
                </div>
            </div>
        </details>

        <template v-if="store.sessionId">
            <user-scroll-follow :show-btn-text="true" :users="usersToDisplay"></user-scroll-follow>
            <hr>
            <shapes v-if="store.sessionId && store.name"></shapes>
            <hr>
            <messages v-if="store.sessionId && store.name"></messages>
        </template>
        <template v-else>
            <button class="col-ex-btn" @click="createSession()">
                <icon name="users"></icon>
                Create session
            </button>
            <button class="col-ex-btn" @click="joinSession()">
                <icon name="user-plus"></icon>
                Join session
            </button>
        </template>
    </div>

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
