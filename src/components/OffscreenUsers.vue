<template>
    <div v-if="offscreen.length > 0" class="col-ex-offscreen" aria-label="Off-screen participants">
        <button
            v-for="item in offscreen"
            :key="item.user.id"
            class="col-ex-offscreen-pill"
            type="button"
            :title="'Scroll to ' + displayName(item.user)"
            @click="scrollToUser(item.user)"
        >
            <span
                class="col-ex-offscreen-dot"
                :style="{ backgroundColor: item.user.color }"
            ></span>
            {{ displayName(item.user) }} {{ item.arrow }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { getWindowTotalHeight } from "@/lib/coordinates";
import { scrollToUser } from "@/lib/scroll";
import { getDisplayName, isUserOnCurrentPage } from "@/lib/users";
import { store } from "@/store";
import type { RemoteUser } from "@/types";

interface OffscreenItem {
    user: RemoteUser;
    arrow: string;
    distance: number;
}

const scrollPosition = ref(window.scrollY);

const offscreen = computed<OffscreenItem[]>(() => {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const documentHeight = getWindowTotalHeight();

    return store.users
        .filter((user) => user.id !== store.userId && isUserOnCurrentPage(user))
        .flatMap((user) => {
            const x = user.mouseX * viewportWidth;
            const y = user.mouseY * documentHeight - scrollPosition.value;

            if (x < 0) return [{ user, arrow: "←", distance: -x }];
            if (x > viewportWidth) return [{ user, arrow: "→", distance: x - viewportWidth }];
            if (y < 0) return [{ user, arrow: "↑", distance: -y }];
            if (y > viewportHeight) return [{ user, arrow: "↓", distance: y - viewportHeight }];
            return [];
        })
        .sort((left, right) => left.distance - right.distance)
        .slice(0, 3);
});

function displayName(user: RemoteUser): string {
    return getDisplayName(user.name);
}

function updateScroll(): void {
    scrollPosition.value = window.scrollY;
}

onMounted(() => {
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
});

onUnmounted(() => {
    window.removeEventListener("scroll", updateScroll);
    window.removeEventListener("resize", updateScroll);
});
</script>
