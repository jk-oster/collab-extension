<template>
    <div class="col-ex-container">
        <header class="col-ex-header">
            <div>
                <h1 class="col-ex-popup-title">Collab</h1>
                <p class="col-ex-muted">Collaborative browsing</p>
            </div>
            <span class="col-ex-status" :class="{ 'is-online': !!store.sessionId }">
                {{ store.sessionId ? "In session" : "Idle" }}
            </span>
        </header>

        <section class="col-ex-section">
            <h2 class="col-ex-section-title">Session</h2>

            <div v-if="store.sessionId" class="col-ex-session-card">
                <div>
                    <strong>Session active</strong>
                    <p class="col-ex-muted">Invite people to this page.</p>
                </div>
                <button class="col-ex-btn" @click="copySessionId">
                    <icon name="paste"></icon>
                    Copy invite
                </button>
            </div>

            <div v-if="!store.sessionId" class="col-ex-row">
                <button class="col-ex-btn col-ex-btn-primary" @click="createSession">
                    <icon name="users"></icon>
                    Create
                </button>
                <button class="col-ex-btn" @click="joinSession">
                    <icon name="user-plus"></icon>
                    Join
                </button>
            </div>

            <div v-if="store.sessionId" class="col-ex-row" style="margin-top: 0.5em">
                <button class="col-ex-btn" @click="setName">
                    <icon name="pencil"></icon>
                    Edit profile
                </button>
                <button class="col-ex-btn col-ex-btn-danger" @click="deleteCurrentSession">
                    <icon name="bin"></icon>
                    Leave
                </button>
            </div>

            <button class="col-ex-btn" style="width: 100%; margin-top: 0.5em" @click="toggleSidebar">
                <icon name="eye"></icon>
                Toggle sidebar
            </button>
        </section>

        <section class="col-ex-section">
            <h2 class="col-ex-section-title">Cursor</h2>

            <label class="col-ex-check">
                <input id="syncOn" v-model="store.syncOn" type="checkbox" />
                Sync cursor position
            </label>

            <div class="col-ex-field">
                <label class="col-ex-field-label" for="updateInterval">Update interval</label>
                <select
                    id="updateInterval"
                    v-model.number="store.updateInterval"
                    @change="restartInterval"
                >
                    <option :value="50">50 ms</option>
                    <option :value="100">100 ms</option>
                    <option :value="300">300 ms</option>
                    <option :value="500">500 ms</option>
                    <option :value="1000">1 s</option>
                    <option :value="2000">2 s</option>
                </select>
            </div>

            <div class="col-ex-field">
                <label class="col-ex-field-label" for="positionType">Position detection</label>
                <select id="positionType" v-model="store.positionType">
                    <option value="client">Viewport (client)</option>
                    <option value="page">Page</option>
                    <option value="screen">Screen</option>
                </select>
            </div>

            <label class="col-ex-check" style="margin-bottom: 0.75em">
                <input id="showSelf" v-model="store.showSelf" type="checkbox" />
                Show my cursor
            </label>

            <div class="col-ex-field">
                <label class="col-ex-field-label" for="cursorSize">Cursor size</label>
                <input
                    id="cursorSize"
                    v-model.number="store.cursorSize"
                    max="150"
                    min="8"
                    type="number"
                />
            </div>

            <div class="col-ex-field">
                <label class="col-ex-field-label" for="color">Cursor color</label>
                <input id="color" v-model="store.color" type="color" />
            </div>
        </section>

        <section class="col-ex-section">
            <h2 class="col-ex-section-title">Profile</h2>
            <p class="col-ex-muted" style="margin: 0 0 0.6em">
                {{ store.name || "Anonymous" }}
            </p>
            <button class="col-ex-btn" style="width: 100%" @click="setName">
                <icon name="pencil"></icon>
                Edit profile
            </button>
        </section>

        <p class="col-ex-muted" style="margin-top: 0.9em">by Jakob Osterberger</p>
    </div>
</template>

<script setup lang="ts">
import { onMounted } from "vue";
import Icon from "@/components/Icon.vue";
import { sendToActiveTab } from "@/lib/tabs";
import { initializeStore, store } from "@/store";

onMounted(async () => {
    // Same singleton as the content script; the store watcher persists every edit.
    await initializeStore();
});

function toggleSidebar(): void {
    void sendToActiveTab("ui:toggle-sidebar");
}

function createSession(): void {
    void sendToActiveTab("ui:create-session");
}

function deleteCurrentSession(): void {
    void sendToActiveTab("ui:leave-session");
}

function joinSession(): void {
    void sendToActiveTab("ui:join-session");
}

function copySessionId(): void {
    void sendToActiveTab("ui:copy-session-id");
}

function setName(): void {
    void sendToActiveTab("ui:set-name");
}

function restartInterval(): void {
    void sendToActiveTab("ui:restart-interval");
}
</script>
