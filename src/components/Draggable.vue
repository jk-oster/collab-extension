<template>
    <div
        :class="['col-ex-draggable', additionalClass]"
        :style="{ left: `${left}px`, top: `${top}px`, position: positionType }"
        @mousedown="startDrag"
    >
        <slot />
    </div>
    <div v-if="dragging && showDragShield" class="col-ex-drag-shield" @mousedown.prevent="() => {}" />
</template>

<script setup lang="ts">
import { onUnmounted, ref } from "vue";

type PositionType = "fixed" | "absolute" | "relative";

const props = withDefaults(
    defineProps<{
        initialLeft?: number;
        initialTop?: number;
        showDragShield?: boolean;
        positionType?: PositionType;
        additionalClass?: string;
    }>(),
    {
        showDragShield: false,
        positionType: "fixed",
        additionalClass: "",
    },
);

const emit = defineEmits<{
    dragging: [payload: { left: number; top: number }];
}>();

const dragging = ref(false);
const left = ref(props.initialLeft ?? window.innerWidth - 200);
const top = ref(props.initialTop ?? window.innerHeight - 100);
let offset: { x: number; y: number } | null = null;

function startDrag(event: MouseEvent): void {
    event.preventDefault();

    offset = { x: event.clientX - left.value, y: event.clientY - top.value };
    dragging.value = true;

    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stopDrag);
}

function move(event: MouseEvent): void {
    event.preventDefault();
    if (!dragging.value || !offset) return;

    left.value = event.clientX - offset.x;
    top.value = event.clientY - offset.y;
}

function stopDrag(): void {
    emit("dragging", { left: left.value, top: top.value });

    dragging.value = false;
    offset = null;
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", stopDrag);
}

onUnmounted(() => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", stopDrag);
});
</script>
