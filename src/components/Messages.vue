<template>
    <div class="col-ex-messages">
        <div>Messages</div>
        <div class="col-ex-message-container">
            <div v-for="message in messages" :key="message.id" :id="'msg-' + message.id" class="col-ex-message">
                <div class="col-ex-message-meta">
                    <span class="col-ex-badge-element" :style="'background-color: ' + getUserColor(message.user)">
                        {{ message.user }}
                    </span>
                    <span>{{ (new Date(message.date)).toLocaleDateString() }}</span>
                </div>
                <div class="col-ex-message-content" v-html="wrapUrls(message.text)"></div>
            </div>
        </div>
        <div class="col-ex-message-input">
            <label style="display: none;" for="newMessage">New message</label>
            <editor id="newMessage" class="col-ex-editor" v-model="newMessage"/>
            <!--        <input type="text" id="newMessage" v-model="newMessage" @keyup.enter="addMessage"/>-->
            <button @click="addMessage" class="col-ex-btn">Send message</button>
        </div>
    </div>
</template>

<script>
import {store} from "@/store";
import {addMessageToSession, getRandId} from "@/firebase";
import Editor from "@/components/Editor.vue";
import {addExtensionMessageListener, sendToRuntime} from "@/service";

export default {
    name: "Messages",
    components: {Editor},
    data() {
        return {
            newMessage: "",
        };
    },

    mounted() {
        addExtensionMessageListener('update-messages', this.scrollToMessageContainerBottom);
        this.scrollToMessageContainerBottom();
    },

    computed: {
        messages() {
            return store.messages.sort((a, b) => a.date - b.date);
        },
    },

    methods: {
        scrollToMessageContainerBottom() {
            const messageContainer = this.$el.querySelector('.col-ex-message-container');
            messageContainer.scrollTop = messageContainer.scrollHeight;
        },

        addMessage() {
            if (this.newMessage && this.newMessage.length > 0 && this.newMessage !== '<p></p>') {
                const messageId = getRandId();
                const message = {
                    id: messageId ?? "",
                    user: store.name ?? "",
                    text: this.newMessage ?? "",
                    date: new Date().getTime() ?? 0,
                };

                sendToRuntime({
                    action: "add-message",
                    data: {
                        message,
                        sessionId: store.sessionId,
                        messageId,
                    }
                });

                store.messages = [...store.messages, message];

                this.newMessage = "";

                this.scrollToMessageContainerBottom();
            }
        },

        wrapUrls(text) {
            return text.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" class="col-ex-link" target="_blank">$1</a>');
        },

        getUserColor(user) {
            return store.users.find(u => u.name === user)?.color ?? '#f00';
        }
    },
}
</script>
