<template>
    <div class="col-ex-container">
        <div>
            <h3>
                <strong>Cursor-Collaboration-Extension Options</strong>
            </h3>
            <div>by Jakob Osterberger</div>
        </div>

        <div>
            <div>
                <label for="syncOn">
                    Sync on
                    <input id="syncOn" name="syncOn" v-model="store.syncOn" type="checkbox" />
                </label>
            </div>
            <div>
                <button class="col-ex-btn" @click="toggleSidebar()">
                    <icon name="eye"></icon>
                    Toggle sidebar
                </button>
            </div>

            <div>
                <button class="col-ex-btn" @click="createSession()">
                    <icon name="users"></icon>
                    Create New Session
                </button>
            </div>

            <div>
                <button class="col-ex-btn" @click="deleteCurrentSession()">
                    <icon name="bin"></icon>
                    Delete Session
                </button>
            </div>
            <div>
                <button class="col-ex-btn" @click="joinSession()">
                    <icon name="user-plus"></icon>
                    Join Session
                </button>
            </div>
            <div>
                <button class="col-ex-btn" @click="copySessionId()">
                    <icon name="paste"></icon>
                    Copy session ID
                </button>
            </div>
            <div>
                <button class="col-ex-btn" @click="setName()">
                    <icon name="pencil"></icon>
                    Set Name
                </button>
            </div>

            <div>
                <label for="color">
                    User color
                    <input id="color" name="color" v-model="store.color" type="color" />
                </label>
            </div>
            <div>
                <label for="updateInterval">
                    Update interval
                    <select
                        id="updateInterval"
                        name="updateInterval"
                        v-model.number="store.updateInterval"
                        @change="restartInterval()"
                    >
                        <option :value="50">50ms</option>
                        <option :value="100">100ms</option>
                        <option :value="300">300ms</option>
                        <option :value="500">500ms</option>
                        <option :value="1000">1s</option>
                        <option :value="2000">2s</option>
                    </select>
                </label>
            </div>
            <div>
                <label for="positionType">
                    Position detection type
                    <select id="positionType" name="positionType" v-model="store.positionType">
                        <option value="client">client</option>
                        <option value="screen">screen</option>
                        <option value="layer">layer</option>
                        <option value="page">page</option>
                        <option value="offset">offset</option>
                    </select>
                </label>
            </div>
            <div>
                <label for="showSelf">
                    Show own cursor
                    <input id="showSelf" name="showSelf" v-model="store.showSelf" type="checkbox" />
                </label>
            </div>
            <div>
                <label for="cursorSize">
                    Cursor size
                    <input
                        id="cursorSize"
                        name="cursorSize"
                        v-model.number="store.cursorSize"
                        max="150"
                        type="number"
                    />
                </label>
            </div>
        </div>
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
