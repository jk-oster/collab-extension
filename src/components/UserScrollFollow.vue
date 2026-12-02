<template>
    <div class="col-ex-scroll-to-container">
        <div v-if="users.length === 0" :style="{ display: 'flex', 'justify-content': 'space-between' }">
            <span>Invite other users to join you!</span>
            <button class="col-ex-btn" @click="copySessionId()">
                <icon name="paste"></icon>
                Copy Session ID
            </button>
        </div>
        <template v-for="user in users" :key="user.id">
            <div class="col-ex-avatar-container">
                <div>
                    <span
                        class="col-ex-avatar"
                        :style="{
                            backgroundColor: user.color,
                            color: readableTextColor(user.color),
                        }"
                        :title="getDisplayName(user.name)"
                        @click="scrollToUser(user)"
                    >{{ getInitials(user.name) }}</span>
                </div>
                <div>
                    <div class="col-ex-avatar-name" :title="getDisplayName(user.name)">
                        {{ getDisplayName(user.name) }}
                    </div>
                    <div>
                        <button
                            v-if="isUserOnCurrentPage(user)"
                            class="col-ex-btn"
                            :title="'Scroll to ' + getDisplayName(user.name)"
                            @click="scrollToUser(user)"
                        >
                            <icon name="location"></icon>
                            <span v-show="showBtnText">
                                Scroll to
                            </span>
                        </button>
                        <button
                            v-if="isUserOnCurrentPage(user)"
                            class="col-ex-btn"
                            :title="(user.id === store.userToFollow ? 'Unfollow ' : 'Follow ') + getDisplayName(user.name)"
                            @click="toggleFollow(user)"
                        >
                            <icon name="magnet"></icon>
                            <span v-show="showBtnText">
                                {{ user.id === store.userToFollow ? 'Unfollow ' : 'Follow ' }}
                            </span>
                        </button>
                        <a
                            v-if="!isUserOnCurrentPage(user)"
                            class="col-ex-btn"
                            :href="user.url"
                            target="_blank"
                            :title="'Open ' + getDisplayName(user.name) + '´s page'"
                        >
                            <icon name="link"></icon>
                            <span v-show="showBtnText">
                                Open page
                            </span>
                        </a>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { readableTextColor } from "@/lib/color";
import { scrollToUser } from "@/lib/scroll";
import { copySessionId } from "@/lib/session-actions";
import { store } from "@/store";
import { getDisplayName, getInitials, isUserOnCurrentPage } from "@/lib/users";
import type { RemoteUser } from "@/types";

withDefaults(
    defineProps<{
        users: RemoteUser[];
        showBtnText?: boolean;
    }>(),
    {
        showBtnText: false,
    },
);

function toggleFollow(user: RemoteUser): void {
    store.userToFollow = store.userToFollow === user.id ? "" : user.id;
}
</script>
