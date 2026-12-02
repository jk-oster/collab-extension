<template>
    <draggable type="fixed" additionalClass="col-ex-drag-menu">
        <!--user-scroll-follow :users="usersToDisplay"/-->
        <button class="col-ex-btn" @click="toggleOffCanvas">
            <icon name="eye"></icon>
            Toggle Sidebar
        </button>
    </draggable>

    <div :class="(store.showOffCanvas ? ' col-ex-translate-x-0 ' : ' col-ex-translate-x-full ') + ' col-ex-sidebar'">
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
                    <button class="col-ex-btn" @click="copyToClipboard">
                        <icon name="paste"></icon>
                        Copy Session ID
                    </button>
                    <button class="col-ex-btn" @click="setName">
                        <icon name="pencil"></icon>
                        Set name

                    </button>
                    <button class="col-ex-btn" @click="deleteCurrentSession">
                        <icon name="bin"></icon>
                        Delete Session
                    </button>
                </div>
                <div>Session ID: "{{ store.sessionId }}"</div>
                <div>User ID: "{{ store.userId }}"</div>
                <div>Name: "{{ store.name }}"</div>
                <div>Update Interval: "{{ store.updateInterval }}ms"</div>
                <div>Sync On: "{{ store.syncOn }}"</div>
                <div>Show Self: "{{ store.showSelf }}"</div>
                <div>Cursor Size: "{{ store.cursorSize }}px"</div>
                <div>{{ store.positionType }}X: "{{ (store.mouseX * windowTotalWidth).toFixed(0) }}"</div>
                <div>{{ store.positionType }}Y: "{{ (store.mouseY * windowTotalHeight).toFixed(0) }}"</div>
                <div>
                    <span>Users:</span>
                    <ul>
                        <li v-for="user of store.users">
                            {{ user.id }}: <span>{{ user.name.slice(0, 10) }}</span> - <a
                                href="{{ user.url }}">{{ user.url.slice(0, 25) }}</a>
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
            <button class="col-ex-btn" @click="createSession">
                <icon name="users"></icon>
                Create session
            </button>
            <button class="col-ex-btn" @click="joinSession">
                <icon name="user-plus"></icon>
                Join session
            </button>
        </template>


    </div>

    <user-cursor :users="usersToDisplay"></user-cursor>

</template>

<script>
import {saveToExtStorageAnd, store} from "@/store";
import {
    addExtensionMessageListener,
    copyToClipboard, deleteCurrentSession,
    dispatchExtensionMessage, getWindowTotalHeight,
    setName
} from "@/service";
import UserCursor from "@/components/UserCursor.vue";
import UserScrollFollow from "@/components/UserScrollFollow.vue";
import {initService} from "@/service";
import Messages from "@/components/Messages.vue";
import Shapes from "@/components/Shapes.vue";
import Icon from "@/components/Icon.vue";
import Draggable from "@/components/Draggable.vue";

export default {
    name: "App",
    components: {Icon, Shapes, Messages, UserScrollFollow, UserCursor, Draggable},

    async mounted() {
        await initService();
        addExtensionMessageListener('toggle-sidebar', this.toggleOffCanvas);
    },

    computed: {
        usersToDisplay() {
            if (store.showSelf) return store.users;
            return store.users.filter(user => user.id !== store.userId);
        },

        store() {
            return store;
        },

        windowTotalHeight() {
            return getWindowTotalHeight();
        },

        windowTotalWidth() {
            return window.innerWidth;
        }
    },
    methods: {
        getWindowTotalHeight,
        deleteCurrentSession,
        setName,
        copyToClipboard,
        createSession() {
            dispatchExtensionMessage('create-session');
        },

        joinSession() {
            dispatchExtensionMessage('join-session');
        },

        toggleOffCanvas() {
            store.showOffCanvas = !store.showOffCanvas;

            saveToExtStorageAnd(store, 'showOffCanvas', store.showOffCanvas);
        },

        saveMenuPosition({left, top}) {
            saveToExtStorageAnd(store, 'menuLeft', left);
            saveToExtStorageAnd(store, 'menuTop', top);

        }
    }
}

</script>
