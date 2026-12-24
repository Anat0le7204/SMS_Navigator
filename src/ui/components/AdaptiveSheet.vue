<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from "vue";
import { ChevronDown, ChevronUp, X } from "@lucide/vue";
import BaseDialog from "./BaseDialog.vue";
import type { SheetSnap } from "../bridge";
import { useDesktopViewport } from "../viewport";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    snap: SheetSnap;
    collapsible?: boolean;
    collapsedRatio?: number;
    expandedRatio?: number;
    closeLabel?: string;
    showSnapButton?: boolean;
  }>(),
  {
    description: "",
    collapsible: true,
    collapsedRatio: 0.56,
    expandedRatio: 0.92,
    closeLabel: "关闭弹窗",
    showSnapButton: true
  }
);

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:snap", snap: SheetSnap): void;
}>();

const uid = useId();
const titleId = `${uid}-title`;
const descId = `${uid}-desc`;

const isDesktop = useDesktopViewport();

const layerEl = ref<HTMLDivElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const layerHeight = ref(0);
const savedFocus = ref<HTMLElement | null>(null);
const viewportBox = reactive({
  top: 0,
  height: 0,
  keyboardOpen: false
});

let viewportBaselineHeight = 0;
let viewportBaselineWidth = 0;

// ── 手机软键盘适配：以 visualViewport 将抽屉底边对齐到键盘上沿 ───────────
function readViewportBox(): void {
  const vv = window.visualViewport;
  const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
  const layoutHeight = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
  if (width !== viewportBaselineWidth) {
    viewportBaselineWidth = width;
    viewportBaselineHeight = layoutHeight;
  } else if (layoutHeight > viewportBaselineHeight) {
    viewportBaselineHeight = layoutHeight;
  }
  const visibleHeight = Math.max(1, vv ? vv.height : layoutHeight);
  const visibleTop = vv ? vv.offsetTop : 0;
  // 正常状态以当前方向下的基准布局高度保持抽屉比例；软键盘弹出时改用视觉视口高度，
  // 并将抽屉底边贴到键盘上沿，面板按内容自适应高度，去掉键盘与输入框之间的空白。
  const keyboardOpen = viewportBaselineHeight - visibleHeight > 80;
  const height = keyboardOpen ? visibleHeight : Math.max(viewportBaselineHeight, layoutHeight, visibleHeight);
  const top = keyboardOpen ? visibleTop : visibleTop + visibleHeight - height;
  viewportBox.top = Math.round(top * 100) / 100;
  viewportBox.height = Math.round(height * 100) / 100;
  viewportBox.keyboardOpen = keyboardOpen;
}

const layerStyle = computed(() => ({
  top: `${viewportBox.top}px`,
  height: `${viewportBox.height}px`
}));

function onViewportChange(): void {
  readViewportBox();
}

readViewportBox();

// ── 手机底部抽屉：Pointer Events 薄层拖拽 ─────────────────────

const drag = reactive({
  active: false,
  pointerId: null as number | null,
  startY: 0,
  startH: 0,
  currentH: 0,
  lastY: 0,
  lastTime: 0,
  velocity: 0,
  moved: false,
  suppressClick: false
});

function measureLayer(): void {
  const h = layerEl.value?.clientHeight ?? 0;
  if (h > 0) layerHeight.value = h;
}

const ratioForSnap = computed(() => (props.snap === "expanded" ? props.expandedRatio : props.collapsedRatio));

const panelStyle = computed(() => {
  if (viewportBox.keyboardOpen) {
    return { height: "auto" };
  }
  if (drag.active) {
    return { height: `${drag.currentH}px` };
  }
  return { height: `${ratioForSnap.value * 100}%` };
});

const grabberLabel = computed(() => {
  if (!props.collapsible) return "向下拖动可关闭面板";
  return props.snap === "expanded" ? "折叠面板，可向下拖动" : "展开面板，可向上拖动";
});

function baseHeightPx(): number {
  const h = layerHeight.value || panelEl.value?.parentElement?.clientHeight || window.innerHeight;
  return h * ratioForSnap.value;
}

function onPointerDown(event: PointerEvent): void {
  if (!props.open) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  measureLayer();
  drag.active = true;
  drag.pointerId = event.pointerId;
  drag.startY = event.clientY;
  drag.startH = baseHeightPx();
  drag.currentH = drag.startH;
  drag.lastY = event.clientY;
  drag.lastTime = performance.now();
  drag.velocity = 0;
  drag.moved = false;
  const target = event.currentTarget as HTMLElement;
  try {
    target.setPointerCapture(event.pointerId);
  } catch {
    // 部分环境不支持 pointer capture
  }
}

function onPointerMove(event: PointerEvent): void {
  if (!drag.active || event.pointerId !== drag.pointerId) return;
  const dy = event.clientY - drag.startY;
  if (Math.abs(dy) > 4) drag.moved = true;
  const now = performance.now();
  const dt = Math.max(1, now - drag.lastTime);
  drag.velocity = (event.clientY - drag.lastY) / dt;
  drag.lastY = event.clientY;
  drag.lastTime = now;

  const h = layerHeight.value || window.innerHeight;
  const maxH = h * props.expandedRatio + 20;
  const minH = h * 0.16;
  let next = drag.startH - dy;
  if (next > maxH) next = maxH - (next - maxH) * 0.25;
  if (next < minH) next = minH - (minH - next) * 0.2;
  drag.currentH = Math.max(44, next);
}

function finishDrag(event: PointerEvent): void {
  if (!drag.active || event.pointerId !== drag.pointerId) return;
  const target = event.currentTarget as HTMLElement;
  try {
    target.releasePointerCapture(event.pointerId);
  } catch {
    // ignore
  }
  drag.active = false;
  drag.pointerId = null;
  if (drag.moved) {
    drag.suppressClick = true;
    window.setTimeout(() => {
      drag.suppressClick = false;
    }, 90);
  }

  const h = layerHeight.value || window.innerHeight;
  const collapsedH = h * props.collapsedRatio;
  const expandedH = h * props.expandedRatio;
  const finalH = drag.currentH;
  const velocity = drag.velocity;

  // 不可折叠的抽屉（如搜索）：拖拽只保留下拉关闭 / 松手回弹，不允许通过拖拽切换折叠态
  if (!props.collapsible) {
    const baseH = props.snap === "expanded" ? expandedH : collapsedH;
    const dismiss = finalH < baseH * 0.72 || (velocity > 0.7 && finalH < baseH * 0.9);
    if (dismiss) emit("close");
    return;
  }

  const draggedFarBelowCollapsed = finalH < collapsedH * 0.7;
  // 从折叠态快速下滑，或从展开态快速大幅下滑时关闭；从展开态仅拖到折叠附近仍应吸附为 collapsed
  const fastDismissFromCollapsed = props.snap === "collapsed" && velocity > 0.8 && finalH < collapsedH * 0.96;
  const fastDismissFar = velocity > 0.9 && finalH < collapsedH * 0.88;
  if (draggedFarBelowCollapsed || fastDismissFromCollapsed || fastDismissFar) {
    emit("close");
    return;
  }
  if (velocity < -0.65 && finalH > collapsedH * 1.02) {
    if (props.snap !== "expanded") emit("update:snap", "expanded");
    return;
  }
  const midpoint = (collapsedH + expandedH) / 2;
  const nextSnap: SheetSnap = finalH >= midpoint ? "expanded" : "collapsed";
  if (nextSnap !== props.snap) emit("update:snap", nextSnap);
}

function onGrabberClick(): void {
  if (drag.suppressClick) return;
  if (!props.collapsible) return;
  emit("update:snap", props.snap === "expanded" ? "collapsed" : "expanded");
}

function toggleSnap(): void {
  if (!props.collapsible) return;
  emit("update:snap", props.snap === "expanded" ? "collapsed" : "expanded");
}

// ── 焦点管理 / Esc / 焦点陷阱 ────────────────────────────────

function getFocusable(panel: HTMLElement): HTMLElement[] {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    '[tabindex]:not([tabindex="-1"])'
  ].join(",");
  return Array.from(panel.querySelectorAll<HTMLElement>(selector)).filter(
    (el) =>
      !el.hasAttribute("inert") &&
      (el.offsetWidth > 0 || el.offsetHeight > 0) &&
      getComputedStyle(el).visibility !== "hidden"
  );
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (!props.open) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    emit("close");
    return;
  }
  if (isDesktop.value || event.key !== "Tab") return;
  const panel = panelEl.value;
  if (!panel) return;
  // 搜索建议浮层会 Teleport 到 .sheet-layer 下（与抽屉同级），焦点范围需要包含浮层按钮
  const scope = layerEl.value ?? panel;
  const items = getFocusable(scope);
  if (items.length === 0) {
    event.preventDefault();
    panel.focus({ preventScroll: true });
    return;
  }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  const inside = Boolean(active && scope.contains(active));
  if (event.shiftKey) {
    if (!inside || active === first || active === panel) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    }
  } else if (!inside || active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

let keyListenerAttached = false;

function attachKeyListener(): void {
  if (keyListenerAttached) return;
  keyListenerAttached = true;
  window.addEventListener("keydown", onWindowKeydown, true);
}

function detachKeyListener(): void {
  if (!keyListenerAttached) return;
  keyListenerAttached = false;
  window.removeEventListener("keydown", onWindowKeydown, true);
}

function restoreFocus(): void {
  const el = savedFocus.value;
  savedFocus.value = null;
  if (!el || !el.isConnected) return;
  nextTick(() => {
    if (el.isConnected) {
      try {
        el.focus({ preventScroll: true });
      } catch {
        // ignore
      }
    }
  });
}

function focusMobilePanel(): void {
  nextTick(() => {
    measureLayer();
    const panel = panelEl.value;
    if (!panel) return;
    if (!panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }
  });
}

function setModalBody(open: boolean): void {
  document.body.classList.toggle("ui-modal-open", open);
}

watch(
  () => props.open,
  (open, wasOpen) => {
    if (open) {
      savedFocus.value = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setModalBody(true);
      attachKeyListener();
      if (!isDesktop.value) focusMobilePanel();
    } else if (wasOpen) {
      detachKeyListener();
      setModalBody(false);
      restoreFocus();
    }
  },
  // 首屏即打开时也绑定 Esc 与初始焦点
  { immediate: true, flush: "pre" }
);

watch(isDesktop, (desktop) => {
  if (!props.open) return;
  if (desktop) {
    attachKeyListener();
  } else {
    attachKeyListener();
    focusMobilePanel();
  }
});

onMounted(() => {
  const vv = window.visualViewport;
  readViewportBox();
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", onViewportChange);
  vv?.addEventListener("resize", onViewportChange);
  vv?.addEventListener("scroll", onViewportChange);
});

onBeforeUnmount(() => {
  const vv = window.visualViewport;
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("orientationchange", onViewportChange);
  vv?.removeEventListener("resize", onViewportChange);
  vv?.removeEventListener("scroll", onViewportChange);
  detachKeyListener();
  setModalBody(false);
  if (props.open) restoreFocus();
});

function onDialogOpenChange(open: boolean): void {
  if (!open) emit("close");
}
</script>

<template>
  <!-- 桌面：映射为 Reka UI Dialog 浮层 -->
  <BaseDialog
    v-if="isDesktop"
    :open="props.open"
    :title="props.title"
    :description="props.description"
    :close-label="props.closeLabel"
    @update:open="onDialogOpenChange"
    @close="emit('close')"
  >
    <slot :snap="props.snap" />
  </BaseDialog>

  <!-- 手机：共享底部抽屉，保留薄层 Pointer Events 拖拽 -->
  <Transition v-else name="sheet-fade">
    <div
      v-if="props.open"
      ref="layerEl"
      class="sheet-layer"
      :class="{ 'is-keyboard-open': viewportBox.keyboardOpen }"
      :style="layerStyle"
    >
      <div class="sheet-backdrop" aria-hidden="true" @click="emit('close')"></div>
      <section
        ref="panelEl"
        class="bottom-sheet"
        :class="{ 'is-dragging': drag.active, 'is-collapsed': props.snap === 'collapsed' }"
        :style="panelStyle"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="descId"
        tabindex="-1"
      >
        <div class="sheet-grabber-wrap">
          <button
            type="button"
            class="sheet-grabber-btn"
            :aria-label="grabberLabel"
            :aria-expanded="props.collapsible ? props.snap === 'expanded' : undefined"
            :aria-controls="`${uid}-body`"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="finishDrag"
            @pointercancel="finishDrag"
            @click="onGrabberClick"
          >
            <span class="sheet-grabber" aria-hidden="true"></span>
          </button>
        </div>

        <header class="sheet-header">
          <div class="sheet-heading">
            <h2 :id="titleId" class="sheet-title">{{ props.title }}</h2>
            <p v-if="props.description" :id="descId" class="sheet-desc">{{ props.description }}</p>
            <span v-else :id="descId" class="sr-only">{{ props.title }}</span>
          </div>
          <div class="sheet-header-actions">
            <button
              v-if="props.collapsible && props.showSnapButton"
              type="button"
              class="sheet-icon-btn"
              :aria-label="props.snap === 'expanded' ? '折叠面板' : '展开面板'"
              :aria-expanded="props.snap === 'expanded'"
              :title="props.snap === 'expanded' ? '折叠' : '展开'"
              @click="toggleSnap"
            >
              <component :is="props.snap === 'expanded' ? ChevronDown : ChevronUp" :size="19" aria-hidden="true" />
            </button>
            <button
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

        <div :id="`${uid}-body`" class="sheet-body">
          <slot :snap="props.snap" />
        </div>
      </section>
    </div>
  </Transition>
</template>
