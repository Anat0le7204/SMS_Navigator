<script setup lang="ts">
import { computed } from "vue";
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxPortal,
  ComboboxRoot
} from "reka-ui";

export type ComboboxOption = {
  value: string;
  label: string;
  meta?: string;
  group?: string;
  disabled?: boolean;
};

const props = withDefaults(
  defineProps<{
    modelValue?: string | null;
    options: ComboboxOption[];
    label?: string;
    placeholder?: string;
    emptyText?: string;
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    label: "",
    placeholder: "搜索…",
    emptyText: "没有匹配结果",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "select", value: string): void;
}>();

const groups = computed(() => {
  const map = new Map<string, ComboboxOption[]>();
  for (const option of props.options) {
    const key = option.group ?? "";
    const list = map.get(key);
    if (list) list.push(option);
    else map.set(key, [option]);
  }
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
});

function displayValue(value: unknown): string {
  if (typeof value !== "string") return "";
  const hit = props.options.find((option) => option.value === value);
  return hit ? hit.label : value;
}

function onModelValue(value: unknown): void {
  const next = typeof value === "string" ? value : "";
  emit("update:modelValue", next);
  if (next) emit("select", next);
}
</script>

<template>
  <ComboboxRoot
    class="base-combobox"
    :model-value="props.modelValue ?? ''"
    :disabled="props.disabled"
    open-on-click
    @update:model-value="onModelValue"
  >
    <ComboboxLabel v-if="props.label" class="base-combobox-label">{{ props.label }}</ComboboxLabel>
    <ComboboxAnchor class="base-combobox-anchor">
      <ComboboxInput class="base-combobox-input" :placeholder="props.placeholder" :display-value="displayValue" />
    </ComboboxAnchor>
    <ComboboxPortal>
      <ComboboxContent class="base-combobox-content" position="popper" :side-offset="6">
        <ComboboxEmpty class="base-combobox-empty">{{ props.emptyText }}</ComboboxEmpty>
        <ComboboxGroup v-for="group in groups" :key="group.label || '__default'" class="base-combobox-group">
          <ComboboxLabel v-if="group.label" class="base-combobox-group-label">{{ group.label }}</ComboboxLabel>
          <ComboboxItem
            v-for="option in group.items"
            :key="option.value"
            class="base-combobox-item"
            :value="option.value"
            :disabled="option.disabled"
            :text-value="option.label"
          >
            <span>{{ option.label }}</span>
            <span v-if="option.meta" class="base-combobox-item-meta">{{ option.meta }}</span>
          </ComboboxItem>
        </ComboboxGroup>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>
