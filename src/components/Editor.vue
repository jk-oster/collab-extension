<template>
    <editor-content :editor="editor" />
</template>

<script setup lang="ts">
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/vue-3";
import { watch } from "vue";
import { getRandId } from "@/lib/id";

const props = withDefaults(
    defineProps<{
        modelValue?: string;
        editorId?: string;
        editorClass?: string;
        placeholder?: string;
        ariaLabel?: string;
    }>(),
    {
        modelValue: "",
        editorId: "",
        editorClass: "",
        placeholder: "",
        ariaLabel: "Rich text editor",
    },
);

const emit = defineEmits<{
    "update:modelValue": [value: string];
}>();

const editor = useEditor({
    editorProps: {
        attributes: {
            class: props.editorClass,
            id: props.editorId || getRandId(),
            "aria-label": props.ariaLabel,
        },
    },
    extensions: [
        // StarterKit v3 ships link, underline, trailingNode and listKeymap by default;
        // v2 did not, so the schema must stay unchanged for existing content.
        StarterKit.configure({
            link: false,
            underline: false,
            trailingNode: false,
            listKeymap: false,
        }),
        Placeholder.configure({
            placeholder: props.placeholder,
        }),
    ],
    content: props.modelValue,
    onUpdate: ({ editor: instance }) => {
        emit("update:modelValue", instance.getHTML());
    },
});

watch(
    () => props.modelValue,
    (value) => {
        const instance = editor.value;
        if (!instance || instance.getHTML() === value) return;

        instance.commands.setContent(value, { emitUpdate: false });
    },
);
</script>
