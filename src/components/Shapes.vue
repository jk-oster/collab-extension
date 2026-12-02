<template>
    <teleport v-if="store.showToolbar" :to="overlayTarget">
        <div class="col-ex-annotation-toolbar" role="toolbar" aria-label="Annotation tools">
            <button
                :class="['col-ex-tool', { 'is-active': activeTool === 'select' }]"
                :aria-pressed="activeTool === 'select'"
                aria-label="Select"
                title="Select"
                @click="setTool('select')"
            >
                <icon name="location"></icon>
            </button>
            <button
                :class="['col-ex-tool', { 'is-active': activeTool === 'marker' }]"
                :aria-pressed="activeTool === 'marker'"
                aria-label="Draw a note area"
                title="Draw a note area"
                @click="setTool('marker')"
            >
                <icon name="pencil"></icon>
            </button>
            <button
                :class="['col-ex-tool', { 'is-active': activeTool === 'note' }]"
                :aria-pressed="activeTool === 'note'"
                aria-label="Add a note"
                title="Add a note"
                @click="setTool('note')"
            >
                <icon name="bubble"></icon>
            </button>
            <button class="col-ex-tool" :disabled="!canUndo" aria-label="Undo last shape" @click="undoLastShape">
                Undo
            </button>
            <button class="col-ex-tool" :aria-pressed="store.showShapes" @click="toggleShapes">
                <icon :name="store.showShapes ? 'eye' : 'eye-blocked'"></icon>
                {{ store.showShapes ? "Notes on" : "Notes off" }}
            </button>
        </div>
    </teleport>

    <teleport v-for="shape in shapes" :key="shape.id" :to="overlayTarget">
        <div
            :id="shape.id"
            :style="shapeStyle(shape)"
            class="col-ex-shape"
            role="group"
            :aria-label="'Shape by ' + (shape.user || 'Anonymous')"
            tabindex="0"
            @pointerdown="startDrag($event, shape)"
            @click="focusShape"
            @focusin="rememberShapeText(shape)"
            @focusout="saveShapeText(shape)"
            @keydown.delete="handleShapeDelete($event, shape)"
            @keydown.exact.alt.enter="saveShapeText(shape)"
        >
            <div class="col-ex-shape-info" data-shape-no-drag>
                <span
                    class="col-ex-shape-owner"
                    :style="{ backgroundColor: shape.color, color: readableTextColor(shape.color) }"
                >
                    {{ shape.user || "Anonymous" }}
                </span>
                <span class="col-ex-shape-actions">
                    <label
                        class="col-ex-shape-editor-label"
                        :for="'shape-editor-' + shape.id"
                        @click="focusEditor($event, 'shape-editor-' + shape.id)"
                    >
                        <icon name="pencil" size="12px" />
                        <span>Edit text</span>
                    </label>
                    <button class="col-ex-shape-editor-label" @click.stop="removeShape(shape)">
                        <icon name="bin" size="12px" />
                        <span>Delete shape</span>
                    </button>
                </span>
            </div>

            <editor
                class="col-ex-shape-editor"
                :editor-id="'shape-editor-' + shape.id"
                placeholder="Add a note…"
                aria-label="Note text"
                v-model="shape.text"
            />
            <div
                class="resizer resizer-right"
                role="separator"
                aria-label="Resize shape width"
                tabindex="0"
                @pointerdown.stop.prevent="startResize($event, shape, 'right')"
                @keydown="handleResizeKey($event, shape, 'right')"
            ></div>
            <div
                class="resizer resizer-bottom"
                role="separator"
                aria-label="Resize shape height"
                tabindex="0"
                @pointerdown.stop.prevent="startResize($event, shape, 'bottom')"
                @keydown="handleResizeKey($event, shape, 'bottom')"
            ></div>
            <div
                class="resizer resizer-both"
                role="separator"
                aria-label="Resize shape"
                tabindex="0"
                @pointerdown.stop.prevent="startResize($event, shape, 'both')"
                @keydown="handleResizeKey($event, shape, 'both')"
            ></div>
        </div>
    </teleport>

    <!-- Teleported as well: inside the transformed sidebar a `position: fixed` shield would only cover the sidebar. -->
    <teleport :to="overlayTarget">
        <div
            v-if="isDrawing || dragState !== null || resizeState !== null"
            class="col-ex-drag-shield"
            @pointerdown.prevent="() => {}"
            @mousedown.prevent="() => {}"
        />
    </teleport>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, ref } from "vue";
import Editor from "@/components/Editor.vue";
import Icon from "@/components/Icon.vue";
import { OVERLAY_TARGET_KEY } from "@/content-scripts/overlay";
import { readableTextColor } from "@/lib/color";
import {
    applyDrag,
    applyResize,
    createShapeFromPoints,
    filterShapesForUrl,
    getShapeRect,
    isDrawTooSmall,
    isSameRect,
    normalizeDelta,
    rectFromPagePoints,
    shapeStyle,
    toShapeDocument,
    type ResizeDirection,
    type ShapeRect,
} from "@/lib/shapes";
import { deleteShape, saveShape } from "@/session";
import { store } from "@/store";
import type { Shape } from "@/types";

/** Shadow-root container provided by the content script in main.ts. */
const overlayTarget = inject<string | HTMLElement>(OVERLAY_TARGET_KEY, "body");

type ShapeTool = "select" | "marker" | "note";

interface DrawState {
    shapeId: string;
    tool: ShapeTool;
    start: { x: number; y: number };
    pointerId: number;
}

interface DragState {
    shapeId: string;
    startRect: ShapeRect;
    startX: number;
    startY: number;
    pointerId: number;
}

interface ResizeState extends DragState {
    direction: ResizeDirection;
}

const shapes = computed<Shape[]>(() => (store.showShapes ? filterShapesForUrl(store.shapes) : []));
const canUndo = computed(() =>
    store.shapes.some(
        (shape) => shape.user === store.name && shape.url === window.location.href,
    ),
);

const activeTool = ref<ShapeTool>("select");
const isDrawing = ref(false);
const dragState = ref<DragState | null>(null);
const resizeState = ref<ResizeState | null>(null);

/** Draw in progress; not reactive, only used by the pointer handlers. */
let drawState: DrawState | null = null;

/** Shape text as it was when the editor gained focus, so blur only writes real edits. */
const textAtFocus = new Map<string, string>();

// Drawing

function setTool(tool: ShapeTool): void {
    if (tool === activeTool.value) {
        stopDrawing();
        return;
    }

    activeTool.value = tool;

    if (tool === "select") {
        stopDrawing();
        return;
    }

    startDrawing();
}

function startDrawing(): void {
    if (isDrawing.value) return;

    isDrawing.value = true;
    document.addEventListener("pointerdown", handleDrawStart, true);
    document.addEventListener("pointermove", handleDrawMove, true);
    document.addEventListener("pointerup", handleDrawEnd, true);
    document.addEventListener("pointercancel", handleDrawEnd, true);
}

function stopDrawing(): void {
    isDrawing.value = false;
    activeTool.value = "select";
    drawState = null;

    document.removeEventListener("pointerdown", handleDrawStart, true);
    document.removeEventListener("pointermove", handleDrawMove, true);
    document.removeEventListener("pointerup", handleDrawEnd, true);
    document.removeEventListener("pointercancel", handleDrawEnd, true);
}

function handleDrawStart(event: PointerEvent): void {
    if (!isDrawing.value || drawState || event.button !== 0 || activeTool.value === "select") return;
    if (isExtensionChrome(event)) return;

    event.preventDefault();
    event.stopPropagation();

    const start = { x: event.pageX, y: event.pageY };
    const shape = createShapeFromPoints(start, start, {
        user: store.name,
        color: store.color,
        url: window.location.href,
    });

    store.shapes = [...store.shapes, shape];
    drawState = { shapeId: shape.id, start, pointerId: event.pointerId, tool: activeTool.value };
}

function handleDrawMove(event: PointerEvent): void {
    const state = drawState;
    if (!state || event.pointerId !== state.pointerId) return;

    event.preventDefault();
    event.stopPropagation();

    updateShapeRect(state.shapeId, rectFromPagePoints(state.start, { x: event.pageX, y: event.pageY }));
}

function handleDrawEnd(event: PointerEvent): void {
    const state = drawState;
    if (!state || event.pointerId !== state.pointerId) return;

    event.stopPropagation();

    // A cancelled pointer has no meaningful coordinates; keep the last previewed rect.
    if (event.type === "pointerup") {
        if (isDrawTooSmall(state.start, { x: event.pageX, y: event.pageY })) {
            store.shapes = store.shapes.filter((shape) => shape.id !== state.shapeId);
            stopDrawing();
            return;
        }

        updateShapeRect(state.shapeId, rectFromPagePoints(state.start, { x: event.pageX, y: event.pageY }));
    }

    const drawnShapeId = state.shapeId;
    const wasNote = state.tool === "note";
    stopDrawing();
    persistShape(drawnShapeId);

    if (wasNote) {
        void nextTick(() => focusShapeEditor(drawnShapeId));
    }
}

/** Our own sidebar and floating menu stack above the shield, so they must never draw. */
function isExtensionChrome(event: PointerEvent): boolean {
    return event
        .composedPath()
        .some(
            (node) =>
                node instanceof HTMLElement &&
                (node.classList.contains("col-ex-sidebar") ||
                    node.classList.contains("col-ex-draggable") ||
                    node.classList.contains("col-ex-annotation-toolbar")),
        );
}

// Dragging

function startDrag(event: PointerEvent, shape: Shape): void {
    if (isDrawing.value || dragState.value || resizeState.value || event.button !== 0) return;
    if (isInteractiveChild(event)) return;

    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).focus();

    dragState.value = {
        shapeId: shape.id,
        startRect: getShapeRect(shape),
        startX: event.clientX,
        startY: event.clientY,
        pointerId: event.pointerId,
    };

    document.addEventListener("pointermove", moveDrag);
    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);
}

function moveDrag(event: PointerEvent): void {
    const state = dragState.value;
    if (!state || event.pointerId !== state.pointerId) return;

    event.preventDefault();

    const delta = normalizeDelta({ x: event.clientX - state.startX, y: event.clientY - state.startY });
    updateShapeRect(state.shapeId, applyDrag(state.startRect, delta));
}

function endDrag(event: PointerEvent): void {
    const state = dragState.value;
    if (!state || event.pointerId !== state.pointerId) return;

    // Take the release position too; pointermove may not have covered the last pixel.
    if (event.type === "pointerup") moveDrag(event);

    dragState.value = null;
    detachDragListeners();
    persistIfMoved(state.shapeId, state.startRect);
}

function detachDragListeners(): void {
    document.removeEventListener("pointermove", moveDrag);
    document.removeEventListener("pointerup", endDrag);
    document.removeEventListener("pointercancel", endDrag);
}

// Resizing

function startResize(event: PointerEvent, shape: Shape, direction: ResizeDirection): void {
    if (dragState.value || resizeState.value || event.button !== 0) return;

    (event.currentTarget as HTMLElement).focus();

    resizeState.value = {
        shapeId: shape.id,
        startRect: getShapeRect(shape),
        startX: event.clientX,
        startY: event.clientY,
        pointerId: event.pointerId,
        direction,
    };

    document.addEventListener("pointermove", moveResize);
    document.addEventListener("pointerup", endResize);
    document.addEventListener("pointercancel", endResize);
}

function handleResizeKey(event: KeyboardEvent, shape: Shape, direction: ResizeDirection): void {
    const step = event.shiftKey ? 20 : 5;
    let dx = 0;
    let dy = 0;

    if (event.key === "ArrowLeft") dx = -step;
    if (event.key === "ArrowRight") dx = step;
    if (event.key === "ArrowUp") dy = -step;
    if (event.key === "ArrowDown") dy = step;
    if (dx === 0 && dy === 0) return;

    event.preventDefault();
    updateShapeRect(
        shape.id,
        applyResize(getShapeRect(shape), direction, normalizeDelta({ x: dx, y: dy })),
    );
    persistShape(shape.id);
}

function moveResize(event: PointerEvent): void {
    const state = resizeState.value;
    if (!state || event.pointerId !== state.pointerId) return;

    event.preventDefault();

    const delta = normalizeDelta({ x: event.clientX - state.startX, y: event.clientY - state.startY });
    updateShapeRect(state.shapeId, applyResize(state.startRect, state.direction, delta));
}

function endResize(event: PointerEvent): void {
    const state = resizeState.value;
    if (!state || event.pointerId !== state.pointerId) return;

    if (event.type === "pointerup") moveResize(event);

    resizeState.value = null;
    detachResizeListeners();
    persistIfMoved(state.shapeId, state.startRect);
}

function detachResizeListeners(): void {
    document.removeEventListener("pointermove", moveResize);
    document.removeEventListener("pointerup", endResize);
    document.removeEventListener("pointercancel", endResize);
}

// Shape helpers

function updateShapeRect(shapeId: string, rect: ShapeRect): void {
    const shape = store.shapes.find((entry) => entry.id === shapeId);
    if (!shape) return;

    Object.assign(shape, rect);
}

/** Write the current shape document; the store already holds the optimistic update. */
function persistShape(shapeId: string): void {
    const shape = store.shapes.find((entry) => entry.id === shapeId);
    if (!shape) return;

    void saveShape(toShapeDocument(shape)).catch((error: unknown) => {
        console.error("[shapes] Failed to save the shape", error);
    });
}

/** A click without movement must not trigger a Firestore write. */
function persistIfMoved(shapeId: string, startRect: ShapeRect): void {
    const shape = store.shapes.find((entry) => entry.id === shapeId);
    if (!shape) return;
    if (isSameRect(startRect, getShapeRect(shape))) return;

    persistShape(shapeId);
}

function focusShape(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return;

    (event.currentTarget as HTMLElement).focus();
}

function focusShapeEditor(shapeId: string): void {
    const host = document.querySelector("collab-extension-ui");
    const editor = host?.shadowRoot?.getElementById(`shape-editor-${shapeId}`);

    editor?.focus();
}

function focusEditor(event: MouseEvent, editorId: string): void {
    event.stopPropagation();

    const root = (event.currentTarget as HTMLElement).getRootNode() as Document | ShadowRoot;
    root.getElementById(editorId)?.focus();
}

function toggleShapes(): void {
    store.showShapes = !store.showShapes;
}

function undoLastShape(): void {
    const shape = [...store.shapes]
        .reverse()
        .find((entry) => entry.user === store.name && entry.url === window.location.href);
    if (!shape) return;

    textAtFocus.delete(shape.id);
    store.shapes = store.shapes.filter((entry) => entry.id !== shape.id);
    void deleteShape(shape.id).catch((error: unknown) => {
        console.error("[shapes] Failed to undo the shape", error);
    });
}

function removeShape(shape: Shape): void {
    if (!shape.id || !store.shapes.some((entry) => entry.id === shape.id)) return;

    textAtFocus.delete(shape.id);
    store.shapes = store.shapes.filter((entry) => entry.id !== shape.id);

    void deleteShape(shape.id).catch((error: unknown) => {
        console.error("[shapes] Failed to delete the shape", error);
    });
}

/** Delete removes the shape, unless the key press belongs to the Tiptap editor. */
function handleShapeDelete(event: KeyboardEvent, shape: Shape): void {
    const target = event.target;

    if (target instanceof HTMLElement && (target.isContentEditable || target.closest(".ProseMirror"))) {
        return;
    }

    event.preventDefault();
    removeShape(shape);
}

// Text editing

function rememberShapeText(shape: Shape): void {
    textAtFocus.set(shape.id, shape.text ?? "");
}

/** Persist the shape text once, on blur or Alt+Enter. */
function saveShapeText(shape: Shape): void {
    const current = store.shapes.find((entry) => entry.id === shape.id);
    if (!current) return;

    const text = shape.text ?? "";
    if (textAtFocus.get(shape.id) === text) return;

    current.text = text;
    textAtFocus.set(shape.id, text);

    void saveShape(toShapeDocument({ ...current, text })).catch((error: unknown) => {
        // Drop the marker so the next blur retries the write.
        textAtFocus.delete(shape.id);
        console.error("[shapes] Failed to save the shape text", error);
    });
}

/** Resizer drags, the info bar and the editor must not start a shape drag. */
function isInteractiveChild(event: PointerEvent): boolean {
    const target = event.target;
    if (!(target instanceof Element)) return false;

    return target.closest("[data-shape-no-drag], .col-ex-shape-editor") !== null;
}

onUnmounted(() => {
    stopDrawing();
    detachDragListeners();
    detachResizeListeners();

    dragState.value = null;
    resizeState.value = null;
    textAtFocus.clear();
});
</script>
