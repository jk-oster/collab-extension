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
                    :class="{
                        'is-online': store.connectionState === 'connected',
                        'is-error': store.connectionState === 'error',
                    }"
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

        <div v-if="store.connectionState === 'error'" class="col-ex-banner" role="alert">
            <span>{{ store.lastError || "Connection lost." }}</span>
            <button class="col-ex-btn" @click="retryConnection">Retry</button>
        </div>

        <template v-if="store.sessionId">
            <section class="col-ex-card">
                <div class="col-ex-session-row">
                    <div>
                        <strong>Session active</strong>
                        <p class="col-ex-muted">Invite people to this page.</p>
                    </div>
                    <button class="col-ex-btn" @click="copyInvite">
                        <icon name="paste"></icon>
                        {{ inviteCopied ? "Copied" : "Invite" }}
                    </button>
                </div>
                <div class="col-ex-row">
                    <button class="col-ex-btn" @click="openSheet('profile')">
                        <icon name="pencil"></icon>
                        Edit profile
                    </button>
                    <button class="col-ex-btn col-ex-btn-danger" @click="deleteCurrentSession()">
                        <icon name="bin"></icon>
                        Leave
                    </button>
                </div>
            </section>

            <user-scroll-follow :show-btn-text="true" :users="usersToDisplay"></user-scroll-follow>
            <shapes v-if="store.name"></shapes>
            <messages v-if="store.name"></messages>
        </template>

        <template v-else>
            <p class="col-ex-empty">
                Browse together: share a cursor, leave notes and chat on the same page.
            </p>
            <div class="col-ex-row">
                <button class="col-ex-btn col-ex-btn-primary" @click="openSheet('create')">
                    <icon name="users"></icon>
                    Create session
                </button>
                <button class="col-ex-btn" @click="openSheet('join')">
                    <icon name="user-plus"></icon>
                    Join session
                </button>
            </div>
        </template>
    </aside>

    <session-sheet :mode="sheetMode" :initial-code="initialCode" @close="closeSheet" />
    <user-cursor :users="usersToDisplay"></user-cursor>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import Draggable from "@/components/Draggable.vue";
import Icon from "@/components/Icon.vue";
import Messages from "@/components/Messages.vue";
import SessionSheet from "@/components/SessionSheet.vue";
import Shapes from "@/components/Shapes.vue";
import UserCursor from "@/components/UserCursor.vue";
import UserScrollFollow from "@/components/UserScrollFollow.vue";
import { useFollow } from "@/composables/useFollow";
import { useSelectionSync } from "@/composables/useSelectionSync";
import { useSession } from "@/composables/useSession";
import { copyInviteLink, deleteCurrentSession, startSession } from "@/lib/session-actions";
import { filterUsersForDisplay } from "@/lib/users";
import { onMessage } from "@/messaging";
import { store } from "@/store";

type SheetMode = "create" | "join" | "profile";

const usersToDisplay = computed(() =>
    filterUsersForDisplay(store.users, store.userId, store.showSelf),
);

const statusText = computed(() => {
    if (store.connectionState === "connecting") return "Connecting…";
    if (store.connectionState === "error") return "Connection lost";
    if (!store.sessionId) return "Not in a session";

    const name = store.name || "Anonymous";
    const count = store.users.length;
    return count > 1 ? `In session as ${name} · ${count} users` : `In session as ${name}`;
});

const session = useSession();
const selectionSync = useSelectionSync();
const follow = useFollow();
const removeMessageHandlers: Array<() => void> = [];
const sheetMode = ref<SheetMode | null>(null);
const initialCode = ref("");
const inviteCopied = ref(false);

function toggleOffCanvas(): void {
    store.showOffCanvas = !store.showOffCanvas;
}

function saveTogglePosition({ left, top }: { left: number; top: number }): void {
    store.menuLeft = left;
    store.menuTop = top;
}

function openSheet(mode: SheetMode, code = ""): void {
    initialCode.value = code;
    sheetMode.value = mode;
}

function closeSheet(): void {
    sheetMode.value = null;
    initialCode.value = "";
}

async function copyInvite(): Promise<void> {
    inviteCopied.value = await copyInviteLink();
}

function retryConnection(): void {
    void startSession();
}

function applyInviteFromUrl(): void {
    const match = window.location.hash.match(/(?:#|&)collab=([^&]+)/);
    if (!match || store.sessionId) return;

    openSheet("join", decodeURIComponent(match[1]));
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

function registerMessageHandlers(): void {
    removeMessageHandlers.push(
        onMessage("ui:toggle-sidebar", () => toggleOffCanvas()),
        onMessage("ui:create-session", () => openSheet("create")),
        onMessage("ui:join-session", () => openSheet("join")),
        onMessage("ui:leave-session", () => void deleteCurrentSession()),
        onMessage("ui:set-name", () => openSheet("profile")),
        onMessage("ui:copy-session-id", () => void copyInvite()),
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
    applyInviteFromUrl();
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
