<template>
    <div
        v-for="user in visibleUsers"
        :key="user.id"
        :id="'cursor-' + user.id"
        :class="[
            'col-ex-movable-element',
            {
                'is-near-right': isCursorNearRight(user),
                'is-near-bottom': isCursorNearBottom(user),
            },
        ]"
        :style="getCursorStyle(user, store.cursorSize)"
    >
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="-0.125 -0.125 14.25 14.25"
            :height="store.cursorSize"
            :width="store.cursorSize"
            stroke-width="1.25"
        >
            <path
                d="M13.15,5.45a.5.5,0,0,0,0-1L1.83.56A1,1,0,0,0,.56,1.83L4.5,13.16a.5.5,0,0,0,1,0L7.5,7.5Z"
                :fill="user.color"
                stroke="#000000"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
        </svg>
        <div
            class="col-ex-badge-element"
            :style="{ backgroundColor: user.color, color: readableTextColor(user.color) }"
            :title="user.name || 'Anonymous'"
        >
            <span>{{ user.name || "Anonymous" }}</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { store } from "@/store";
import { readableTextColor } from "@/lib/color";
import {
    getCursorStyle,
    isCursorNearBottom,
    isCursorNearRight,
    isUserOnCurrentPage,
} from "@/lib/users";
import type { RemoteUser } from "@/types";

const props = defineProps<{
    users: RemoteUser[];
}>();

const visibleUsers = computed(() => props.users.filter((user) => isUserOnCurrentPage(user)));
</script>
