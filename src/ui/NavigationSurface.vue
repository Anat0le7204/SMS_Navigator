<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { Check, ChevronLeft, ChevronRight, MessageSquare, Settings, X } from "@lucide/vue";
import RouteThumb from "./components/RouteThumb.vue";
import { stepIcon } from "./components/routeStepVisuals";
import {
  completeNavFromUi,
  exitNavFromUi,
  nextNavStepFromUi,
  openSettings,
  prevNavStepFromUi,
  uiState
} from "./bridge";

const nav = uiState.navigation;
const topBarEl = ref<HTMLElement | null>(null);
const feedbackUrl = "https://v.wjx.cn/vm/euhnZf9.aspx";

const stepIconComponent = computed(() => (nav.step ? stepIcon(nav.step.icon) : null));

const announcement = computed(() => {
  const step = nav.step;
  if (!step) return "";
  const parts = [`第 ${step.number} 步，共 ${nav.total} 步`, step.text];
  if (step.distText) parts.push(step.distText);
  if (step.floorTag) parts.push(step.floorTag);
  if (step.stepsText) parts.push(step.stepsText);
  parts.push(step.kindLabel);
  if (nav.arrived) parts.push(`已到达 ${nav.endLabel}`);
  else if (nav.remainingDistanceText) parts.push(`剩余 ${nav.remainingDistanceText}`);
  return parts.join("，");
});

function onOpenSettings(event: MouseEvent): void {
  const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  openSettings(target);
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (!nav.active) return;
  if (uiState.settingsOpen) return;
  if (event.defaultPrevented) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    prevNavStepFromUi();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    nextNavStepFromUi();
  } else if (event.key === "Escape") {
    event.preventDefault();
    exitNavFromUi();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onGlobalKeydown);
  void nextTick(() => {
    topBarEl.value?.focus({ preventScroll: true });
  });
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onGlobalKeydown);
});
</script>

<template>
  <div v-if="nav.active && nav.step" class="nav-overlay">
    <div class="nav-top-stack">
      <header ref="topBarEl" class="nav-instruction-bar" tabindex="-1" aria-label="当前导航指令" aria-live="polite">
        <div class="nav-instruction-main">
          <span class="nav-step-count" :aria-label="`步骤编号：第 ${nav.step.number} 步，共 ${nav.total} 步`">
            {{ nav.step.number }}<span class="nav-step-total">/{{ nav.total }}</span>
          </span>
          <span class="nav-direction-icon" :class="`dir-${nav.step.type}`" aria-hidden="true">
            <component :is="stepIconComponent" :size="28" :stroke-width="2.3" />
          </span>
          <div class="nav-instruction-copy">
            <h2 class="nav-instruction-title">{{ nav.step.text }}</h2>
            <div class="nav-instruction-tags">
              <span class="nav-tag nav-tag--distance">{{ nav.step.distText }}</span>
              <span class="nav-tag nav-tag--floor">{{ nav.step.floorTag }}</span>
              <span v-if="nav.step.stepsText" class="nav-tag nav-tag--steps">{{ nav.step.stepsText }}</span>
              <span class="nav-tag nav-tag--kind">{{ nav.step.kindLabel }}</span>
              <span v-if="nav.step.sub" class="nav-tag nav-tag--sub">{{ nav.step.sub }}</span>
            </div>
          </div>
          <div class="nav-top-actions">
            <button type="button" class="nav-icon-btn" aria-label="打开设置" title="设置" @click="onOpenSettings">
              <Settings :size="16" aria-hidden="true" />
            </button>
            <a
              class="nav-icon-btn"
              :href="feedbackUrl"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="反馈"
              title="反馈"
            >
              <MessageSquare :size="16" aria-hidden="true" />
            </a>
            <button
              type="button"
              class="nav-icon-btn nav-exit-btn"
              aria-label="退出导航"
              title="退出导航"
              @click="exitNavFromUi"
            >
              <X :size="17" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div class="nav-instruction-progress" aria-hidden="true">
          <div class="nav-instruction-progress-fill" :style="{ width: `${nav.progressPercent}%` }"></div>
        </div>
      </header>
    </div>

    <footer class="nav-segment-card" aria-label="当前路段控制">
      <div class="nav-segment-main">
        <RouteThumb :step="nav.step" />
        <div class="nav-segment-copy">
          <p class="nav-segment-eyebrow">当前路段 · 第 {{ nav.step.number }} / {{ nav.total }} 步</p>
          <h3 class="nav-segment-title">{{ nav.step.text }}</h3>
          <p class="nav-remaining">
            <template v-if="nav.arrived">
              <strong>已到达 {{ nav.endLabel }}</strong>
            </template>
            <template v-else>
              <strong>剩余 {{ nav.remainingDistanceText }}</strong>
              <span aria-hidden="true">·</span>
              <span>{{ nav.remainingTimeText }}</span>
            </template>
          </p>
          <div
            class="nav-progress"
            role="progressbar"
            :aria-valuenow="nav.step.number"
            aria-valuemin="1"
            :aria-valuemax="nav.total"
            :aria-label="`导航进度：第 ${nav.step.number} 步，共 ${nav.total} 步`"
            :aria-valuetext="`第 ${nav.step.number} 步，共 ${nav.total} 步`"
          >
            <div class="nav-progress-fill" :style="{ width: `${nav.progressPercent}%` }"></div>
          </div>
        </div>
      </div>

      <div class="nav-segment-actions">
        <button
          type="button"
          class="btn btn-secondary nav-action-btn"
          :disabled="!nav.canPrev"
          aria-label="上一步"
          @click="prevNavStepFromUi"
        >
          <ChevronLeft :size="18" aria-hidden="true" />
          上一步
        </button>
        <button
          type="button"
          class="btn btn-route nav-action-btn nav-action-next"
          :disabled="!nav.canNext"
          aria-label="下一步"
          @click="nextNavStepFromUi"
        >
          下一步
          <ChevronRight :size="18" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn btn-primary nav-action-btn nav-action-finish"
          aria-label="完成导航"
          @click="completeNavFromUi"
        >
          <Check :size="17" aria-hidden="true" />
          完成
        </button>
      </div>
    </footer>

    <p class="sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
  </div>
</template>
