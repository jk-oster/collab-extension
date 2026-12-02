<template>
    <div v-if="mode" class="col-ex-sheet-backdrop" @click.self="close">
        <div
            class="col-ex-sheet"
            role="dialog"
            aria-modal="true"
            :aria-label="sheetTitle"
            @keydown.esc.prevent="close"
        >
            <header class="col-ex-sheet-header">
                <div>
                    <h2 class="col-ex-sheet-title">{{ sheetTitle }}</h2>
                    <p class="col-ex-sheet-copy">{{ sheetCopy }}</p>
                </div>
                <button class="col-ex-icon-btn" aria-label="Close" @click="close">×</button>
            </header>

            <template v-if="createdSessionId">
                <div class="col-ex-field">
                    <span class="col-ex-field-label">Invite link</span>
                    <input :value="inviteLink" readonly @focus="selectInvite" />
                </div>
                <p class="col-ex-sheet-copy">
                    Anyone with this link can join and see your cursor, page and notes.
                </p>
                <div class="col-ex-row">
                    <button class="col-ex-btn col-ex-btn-primary" @click="copyInvite">
                        <icon name="paste"></icon>
                        {{ copied ? "Copied" : "Copy invite link" }}
                    </button>
                    <button class="col-ex-btn" @click="close">Done</button>
                </div>
            </template>

            <form v-else @submit.prevent="submit">
                <div class="col-ex-field">
                    <label class="col-ex-field-label" for="sheet-name">Your name</label>
                    <input
                        id="sheet-name"
                        ref="nameInput"
                        v-model="name"
                        autocomplete="nickname"
                        placeholder="Anonymous"
                        type="text"
                    />
                </div>

                <div class="col-ex-field">
                    <label class="col-ex-field-label" for="sheet-color">Your color</label>
                    <input id="sheet-color" v-model="color" type="color" />
                </div>

                <div v-if="mode === 'join'" class="col-ex-field">
                    <label class="col-ex-field-label" for="sheet-code">Session code or invite link</label>
                    <input
                        id="sheet-code"
                        v-model="code"
                        autocomplete="off"
                        placeholder="Paste the code or link"
                        type="text"
                    />
                </div>

                <p v-if="error" class="col-ex-sheet-error" role="alert">{{ error }}</p>

                <div class="col-ex-sheet-actions">
                    <button class="col-ex-btn" type="button" :disabled="busy" @click="close">
                        Cancel
                    </button>
                    <button class="col-ex-btn col-ex-btn-primary" type="submit" :disabled="busy">
                        {{ busy ? "Please wait…" : primaryLabel }}
                    </button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import Icon from "@/components/Icon.vue";
import {
    buildInviteLink,
    copyInviteLink,
    createSession,
    joinSession,
    updateProfile,
} from "@/lib/session-actions";
import { store } from "@/store";

type SheetMode = "create" | "join" | "profile";

const props = defineProps<{
    mode: SheetMode | null;
    initialCode?: string;
}>();

const emit = defineEmits<{
    close: [];
}>();

const name = ref(store.name);
const color = ref(store.color);
const code = ref("");
const busy = ref(false);
const error = ref("");
const createdSessionId = ref("");
const copied = ref(false);
const nameInput = ref<HTMLInputElement | null>(null);

const sheetTitle = computed(() => {
    if (props.mode === "join") return "Join a session";
    if (props.mode === "profile") return "Your profile";
    return "Start a session";
});

const sheetCopy = computed(() => {
    if (props.mode === "join") return "Paste the code or invite link you received.";
    if (props.mode === "profile") return "This is how others see you.";
    return "Invite someone to browse this page with you.";
});

const primaryLabel = computed(() => (props.mode === "profile" ? "Save" : sheetTitle.value));

const inviteLink = computed(() => buildInviteLink(createdSessionId.value));

watch(
    () => props.mode,
    async (mode) => {
        name.value = store.name;
        color.value = store.color;
        code.value = props.initialCode ?? "";
        busy.value = false;
        error.value = "";
        createdSessionId.value = "";
        copied.value = false;

        if (mode) {
            await nextTick();
            nameInput.value?.focus();
        }
    },
);

function close(): void {
    if (busy.value) return;
    emit("close");
}

async function submit(): Promise<void> {
    error.value = "";
    busy.value = true;

    try {
        if (props.mode === "profile") {
            updateProfile({ name: name.value, color: color.value });
            emit("close");
            return;
        }

        if (props.mode === "join") {
            await joinSession(code.value, { name: name.value, color: color.value });
            emit("close");
            return;
        }

        createdSessionId.value = await createSession({ name: name.value, color: color.value });
        copied.value = await copyInviteLink(createdSessionId.value);
    } catch (caught) {
        error.value = caught instanceof Error ? caught.message : String(caught);
    } finally {
        busy.value = false;
    }
}

async function copyInvite(): Promise<void> {
    copied.value = await copyInviteLink(createdSessionId.value);
}

function selectInvite(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
}
</script>
