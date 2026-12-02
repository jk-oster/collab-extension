<template>
    <svg
        v-if="paths.length > 0"
        :width="size"
        :height="size"
        viewBox="0 0 1024 1024"
        :aria-hidden="title ? undefined : 'true'"
        :role="title ? 'img' : undefined"
        focusable="false"
    >
        <title v-if="title">{{ title }}</title>
        <path v-for="(path, index) in paths" :key="index" :d="path" :fill="color" />
    </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";
import selection from "@/assets/selection.json";

interface IconDefinition {
    properties: { name: string };
    icon: { paths: string[] };
}

interface IconSet {
    height: number;
    icons: IconDefinition[];
}

const props = withDefaults(
    defineProps<{
        name: string;
        size?: number | string;
        color?: string;
        title?: string;
    }>(),
    {
        size: 16,
        color: "currentColor",
        title: "",
    },
);

const iconSet: IconSet = selection;

const paths = computed((): string[] => {
    const icon = iconSet.icons.find((entry) => entry.properties.name === props.name);

    return icon?.icon.paths ?? [];
});
</script>
