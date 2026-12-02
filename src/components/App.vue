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
            <nav class="col-ex-tabs" role="tablist" aria-label="Collaboration views">
                <button
                    :class="['col-ex-tab', { 'is-active': activeTab === 'people' }]"
                    role="tab"
                    :aria-selected="activeTab === 'people'"
                    @click="setTab('people')"
                >
                    People
                    <span class="col-ex-tab-count">{{ store.users.length }}</span>
                </button>
                <button
                    :class="['col-ex-tab', { 'is-active': activeTab === 'notes' }]"
                    role="tab"
                    :aria-selected="activeTab === 'notes'"
                    @click="setTab('notes')"
                >
                    Notes
                    <span class="col-ex-tab-count">{{ noteCount }}</span>
                </button>
                <button
                    :class="['col-ex-tab', { 'is-active': activeTab === 'chat' }]"
                    role="tab"
                    :aria-selected="activeTab === 'chat'"
                    @click="setTab('chat')"
                >
                    Chat
                    <span v-if="unreadCount > 0" class="col-ex-tab-count is-unread">{{ unreadCount }}</span>
                </button>
            </nav>

            <section v-if="activeTab === 'people'" class="col-ex-tab-panel" role="tabpanel">
                <div class="col-ex-card">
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
                </div>
                <user-scroll-follow :show-btn-text="true" :users="usersToDisplay"></user-scroll-follow>
            </section>

            <section v-else-if="activeTab === 'notes'" class="col-ex-tab-panel" role="tabpanel">
                <div class="col-ex-notes-toolbar">
                    <span>Annotation tools</span>
                    <button class="col-ex-btn" :aria-pressed="store.showToolbar" @click="toggleToolbar">
                        {{ store.showToolbar ? "Hide palette" : "Show palette" }}
                    </button>
                </div>
                <notes-list></notes-list>
            </section>

            <section v-else class="col-ex-tab-panel" role="tabpanel">
                <messages v-if="store.name"></messages>
            </section>

            <shapes v-if="store.name"></shapes>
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

    <div v-if="followedUser" class="col-ex-follow-banner" role="status" aria-live="polite">
        <span>
            {{
                store.followPaused
                    ? `Follow paused · ${followedUser.name || "Anonymous"}`
                    : `Following ${followedUser.name || "Anonymous"}`
            }}
        </span>
        <button v-if="store.followPaused" class="col-ex-btn" @click="resumeFollowing">Resume</button>
        <button class="col-ex-btn" @click="stopFollowing">Stop</button>
    </div>

    <offscreen-users v-if="store.sessionId"></offscreen-users>
    <session-sheet :mode="sheetMode" :initial-code="initialCode" @close="closeSheet" />
    <user-cursor :users="usersToDisplay"></user-cursor>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Draggable from "@/components/Draggable.vue";
import Icon from "@/components/Icon.vue";
import Messages from "@/components/Messages.vue";
import NotesList from "@/components/NotesList.vue";
import OffscreenUsers from "@/components/OffscreenUsers.vue";
import SessionSheet from "@/components/SessionSheet.vue";
import Shapes from "@/components/Shapes.vue";
import UserCursor from "@/components/UserCursor.vue";
import UserScrollFollow from "@/components/UserScrollFollow.vue";
import { useFollow } from "@/composables/useFollow";
import { useSelectionSync } from "@/composables/useSelectionSync";
import { useSession } from "@/composables/useSession";
import { copyInviteLink, deleteCurrentSession, startSession } from "@/lib/session-actions";
import { filterShapesForUrl } from "@/lib/shapes";
import { filterUsersForDisplay } from "@/lib/users";
import { onMessage } from "@/messaging";
import { store } from "@/store";

type SheetMode = "create" | "join" | "profile";
type PanelTab = "people" | "notes" | "chat";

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
const activeTab = ref<PanelTab>("people");
const unreadCount = ref(0);
const initialCode = ref("");
const inviteCopied = ref(false);

const noteCount = computed(() => filterShapesForUrl(store.shapes).length);
const followedUser = computed(() => store.users.find((user) => user.id === store.userToFollow));

watch(
    () => store.messages.length,
    (next, previous) => {
        if (activeTab.value !== "chat" && next > previous) {
            unreadCount.value += next - previous;
        }
    },
);

function toggleOffCanvas(): void {
    store.showOffCanvas = !store.showOffCanvas;
}

function saveTogglePosition({ left, top }: { left: number; top: number }): void {
    store.menuLeft = left;
    store.menuTop = top;
}

function toggleToolbar(): void {
    store.showToolbar = !store.showToolbar;
}

function resumeFollowing(): void {
    store.followPaused = false;
}

function stopFollowing(): void {
    store.userToFollow = "";
    store.followPaused = false;
}

function setTab(tab: PanelTab): void {
    activeTab.value = tab;
    if (tab === "chat") unreadCount.value = 0;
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
