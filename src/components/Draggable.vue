<template>
    <div
        ref="elementRef"
        :class="['col-ex-draggable', additionalClass]"
        :style="{ left: `${left}px`, top: `${top}px`, position: positionType }"
        @pointerdown="startDrag"
    >
        <slot />
    </div>
    <div v-if="dragging && showDragShield" class="col-ex-drag-shield" @pointerdown.prevent="() => {}" />
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";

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

const elementRef = ref<HTMLElement | null>(null);
const dragging = ref(false);
const left = ref(props.initialLeft ?? window.innerWidth - 180);
const top = ref(props.initialTop ?? window.innerHeight - 72);
let offset: { x: number; y: number } | null = null;
let pointerId: number | null = null;
let moved = false;

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), Math.max(min, max));
}

function clampToViewport(): void {
    const element = elementRef.value;
    const width = element?.offsetWidth ?? 0;
    const height = element?.offsetHeight ?? 0;

    left.value = clamp(left.value, 0, window.innerWidth - width);
    top.value = clamp(top.value, 0, window.innerHeight - height);
}

function startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;

    const element = elementRef.value;
    if (!element) return;

    event.preventDefault();
    offset = { x: event.clientX - left.value, y: event.clientY - top.value };
    pointerId = event.pointerId;
    moved = false;
    dragging.value = true;

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);
}

function move(event: PointerEvent): void {
    if (!dragging.value || !offset || event.pointerId !== pointerId) return;

    event.preventDefault();
    const nextLeft = event.clientX - offset.x;
    const nextTop = event.clientY - offset.y;

    if (Math.abs(nextLeft - left.value) > 3 || Math.abs(nextTop - top.value) > 3) {
        moved = true;
    }

    const element = elementRef.value;
    const width = element?.offsetWidth ?? 0;
    const height = element?.offsetHeight ?? 0;

    left.value = clamp(nextLeft, 0, window.innerWidth - width);
    top.value = clamp(nextTop, 0, window.innerHeight - height);
}

function stopDrag(event?: PointerEvent): void {
    if (event && pointerId !== null && event.pointerId !== pointerId) return;

    if (moved) {
        // A drag must not also activate the button that opened the sidebar.
        window.addEventListener(
            "click",
            (clickEvent) => {
                clickEvent.preventDefault();
                clickEvent.stopPropagation();
            },
            { capture: true, once: true },
        );
        emit("dragging", { left: left.value, top: top.value });
    }

    dragging.value = false;
    offset = null;
    pointerId = null;
    moved = false;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stopDrag);
    window.removeEventListener("pointercancel", stopDrag);
}

function handleResize(): void {
    clampToViewport();
    emit("dragging", { left: left.value, top: top.value });
}

onMounted(() => {
    void nextTick(clampToViewport);
    window.addEventListener("resize", handleResize);
});

onUnmounted(() => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stopDrag);
    window.removeEventListener("pointercancel", stopDrag);
    window.removeEventListener("resize", handleResize);
});
</script>
