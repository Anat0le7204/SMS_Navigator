<script setup lang="ts">
import { ref } from "vue";
import { X } from "@lucide/vue";
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    closeLabel?: string;
  }>(),
  {
    description: "",
    closeLabel: "关闭弹窗"
  }
);

const emit = defineEmits<{
  (e: "update:open", open: boolean): void;
  (e: "close"): void;
}>();

const closeButton = ref<HTMLButtonElement | null>(null);

function onOpenChange(open: boolean): void {
  emit("update:open", open);
}

function focusClose(): void {
  closeButton.value?.focus({ preventScroll: true });
}

defineExpose({ focusClose });
</script>

<template>
  <DialogRoot :open="props.open" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent class="app-dialog">
        <header class="dialog-header">
          <div class="dialog-heading">
            <DialogTitle class="dialog-title">{{ props.title }}</DialogTitle>
            <DialogDescription class="dialog-desc">{{ props.description || " " }}</DialogDescription>
          </div>
          <div class="sheet-header-actions">
            <slot name="header-actions" />
            <button
              ref="closeButton"
              type="button"
              class="sheet-icon-btn"
              :aria-label="props.closeLabel"
              title="关闭"
              @click="emit('close')"
            >
              <X :size="19" aria-hidden="true" />
            </button>
          </div>
        </header>
        <div class="dialog-body">
          <slot />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
