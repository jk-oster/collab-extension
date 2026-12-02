<template>
    <div class="col-ex-notes">
        <p v-if="notes.length === 0" class="col-ex-empty">
            No notes on this page yet. Use the note tool to add one.
        </p>
        <button
            v-for="note in notes"
            :key="note.id"
            class="col-ex-note-row"
            type="button"
            @click="focusNote(note)"
        >
            <span
                class="col-ex-note-author"
                :style="{ backgroundColor: note.color, color: readableTextColor(note.color) }"
            >
                {{ note.user || "Anonymous" }}
            </span>
            <span class="col-ex-note-text">{{ preview(note) }}</span>
        </button>
    </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { readableTextColor } from "@/lib/color";
import { filterShapesForUrl } from "@/lib/shapes";
import { store } from "@/store";
import type { Shape } from "@/types";

const notes = computed(() =>
    [...filterShapesForUrl(store.shapes)].sort((left, right) => left.date - right.date),
);

function preview(note: Shape): string {
    const text = (note.text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return text || "Area note";
}

function focusNote(note: Shape): void {
    const host = document.querySelector("collab-extension-ui");
    const element = host?.shadowRoot?.getElementById(note.id);
    if (!(element instanceof HTMLElement)) return;

    element.scrollIntoView({ behavior: "smooth", block: "center" });
    element.focus();
}
</script>
