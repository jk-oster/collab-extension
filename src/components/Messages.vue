<template>
    <div class="col-ex-messages">
        <div>Messages</div>
        <div ref="messageContainer" class="col-ex-message-container">
            <div
                v-for="message in renderedMessages"
                :key="message.id"
                :id="`msg-${message.id}`"
                class="col-ex-message"
            >
                <div class="col-ex-message-meta">
                    <span class="col-ex-badge-element" :style="{ backgroundColor: getAuthorColor(message.user) }">
                        {{ message.user }}
                    </span>
                    <span>{{ formatMessageDate(message.date) }}</span>
                </div>
                <div class="col-ex-message-content" v-html="message.html"></div>
            </div>
        </div>
        <div class="col-ex-message-input">
            <label style="display: none;" for="newMessage">New message</label>
            <editor id="newMessage" class="col-ex-editor" v-model="newMessage" />
            <button class="col-ex-btn" @click="submitMessage">Send message</button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import Editor from "@/components/Editor.vue";
import { getRandId } from "@/lib/id";
import { formatMessageDate, linkifyText, sanitizeMessageHtml, sortMessages } from "@/lib/messages";
import { addMessage } from "@/session";
import { store } from "@/store";
import type { Message } from "@/types";

interface RenderedMessage extends Message {
    html: string;
}

const newMessage = ref("");
const messageContainer = ref<HTMLElement | null>(null);

/** Sorted once per change and sanitized there; the template only renders trusted HTML. */
const renderedMessages = computed<RenderedMessage[]>(() =>
    sortMessages(store.messages).map((message) => ({
        ...message,
        html: linkifyText(sanitizeMessageHtml(message.text)),
    })),
);

/**
 * Known limitation: `Message` has no author id, so the badge color is looked up
 * by display name and falls back to red once the author leaves the session.
 */
function getAuthorColor(user: string): string {
    return store.users.find((entry) => entry.name === user)?.color ?? "#f00";
}

function scrollToBottom(): void {
    const container = messageContainer.value;
    if (!container) return;

    container.scrollTop = container.scrollHeight;
}

function scheduleScrollToBottom(): void {
    void nextTick(scrollToBottom);
}

onMounted(scheduleScrollToBottom);

watch(() => store.messages, scheduleScrollToBottom, { deep: true });

async function submitMessage(): Promise<void> {
    const text = newMessage.value;
    if (text.length === 0 || text === "<p></p>") return;

    const message: Message = {
        id: getRandId(),
        user: store.name,
        text,
        date: Date.now(),
    };

    // Optimistic append: the array is replaced, not mutated, and the pushed
    // snapshot later replaces it with the persisted document.
    store.messages = [...store.messages, message];

    try {
        await addMessage(message);
        newMessage.value = "";
    } catch (error) {
        // Undo the optimistic entry but keep the draft so it can be sent again.
        store.messages = store.messages.filter((entry) => entry.id !== message.id);
        console.error("Could not send message", error);
    }
}
</script>
