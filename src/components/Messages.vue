<template>
    <div
        class="col-ex-messages"
        @keydown.meta.enter.prevent="submitMessage"
        @keydown.ctrl.enter.prevent="submitMessage"
    >
        <h2 class="col-ex-messages-title">Messages</h2>
        <p v-if="renderedMessages.length === 0" class="col-ex-messages-empty">
            No messages yet. Say hello.
        </p>
        <div ref="messageContainer" class="col-ex-message-container" role="log" aria-live="polite">
            <div
                v-for="event in activity"
                :key="event.id"
                class="col-ex-activity-item"
            >
                {{ event.text }} · {{ formatMessageDate(event.date) }}
            </div>
            <div
                v-for="message in renderedMessages"
                :key="message.id"
                :id="`msg-${message.id}`"
                class="col-ex-message"
            >
                <div class="col-ex-message-meta">
                    <span
                        class="col-ex-badge-element"
                        :style="{
                            backgroundColor: getAuthorColor(message.user),
                            color: readableTextColor(getAuthorColor(message.user)),
                        }"
                    >
                        {{ message.user || "Anonymous" }}
                    </span>
                    <span>{{ formatMessageDate(message.date) }}</span>
                </div>
                <div class="col-ex-message-content" v-html="message.html"></div>
            </div>
        </div>
        <div class="col-ex-message-input">
            <label class="col-ex-visually-hidden" for="newMessage">New message</label>
            <editor
                id="newMessage"
                class="col-ex-editor"
                v-model="newMessage"
                placeholder="Write a message…"
                aria-label="Message"
            />
            <button class="col-ex-btn col-ex-btn-primary" :disabled="!canSend" @click="submitMessage">
                Send
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import Editor from "@/components/Editor.vue";
import { readableTextColor } from "@/lib/color";
import { getRandId } from "@/lib/id";
import { formatMessageDate, linkifyText, sanitizeMessageHtml, sortMessages } from "@/lib/messages";
import { addMessage } from "@/session";
import { store } from "@/store";
import type { Message } from "@/types";

interface RenderedMessage extends Message {
    html: string;
}

interface ActivityEvent {
    id: string;
    text: string;
    date: number;
}

const newMessage = ref("");
const messageContainer = ref<HTMLElement | null>(null);
const activity = ref<ActivityEvent[]>([]);
const knownUsers = new Map<string, string>();

watch(
    () => store.users,
    (users) => {
        if (!store.sessionId) {
            knownUsers.clear();
            activity.value = [];
            return;
        }

        for (const user of users) {
            if (user.id === store.userId) continue;

            const name = user.name || "Anonymous";
            if (!knownUsers.has(user.id)) {
                knownUsers.set(user.id, name);
                activity.value.push({
                    id: `${user.id}-joined-${Date.now()}`,
                    text: `${name} joined`,
                    date: Date.now(),
                });
            }
        }

        for (const [id, name] of knownUsers) {
            if (!users.some((user) => user.id === id)) {
                knownUsers.delete(id);
                activity.value.push({
                    id: `${id}-left-${Date.now()}`,
                    text: `${name} left`,
                    date: Date.now(),
                });
            }
        }

        activity.value = activity.value.slice(-20);
    },
    { deep: true },
);

const canSend = computed(
    () => newMessage.value.length > 0 && newMessage.value !== "<p></p>",
);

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
    return store.users.find((entry) => entry.name === user)?.color ?? "#d53032";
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
    if (!canSend.value) return;

    const text = newMessage.value;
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
