<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { stepIcon } from "./routeStepVisuals";
import type { NavStepView } from "../bridge";

const props = defineProps<{
  step: NavStepView;
}>();

const badgeIcon = computed(() => stepIcon(props.step.icon));
const svgHost = ref<HTMLDivElement | null>(null);

function renderThumb(): void {
  if (!svgHost.value) return;
  svgHost.value.innerHTML = props.step.thumbSvg;
}

onMounted(renderThumb);
watch(() => props.step.thumbSvg, renderThumb, { flush: "post" });
</script>

<template>
  <div class="route-thumb" role="img" :aria-label="props.step.thumbLabel">
    <div ref="svgHost" class="route-thumb-svg"></div>
    <span class="route-thumb-badge" aria-hidden="true">
      <component :is="badgeIcon" :size="13" :stroke-width="2.3" />
    </span>
  </div>
</template>
