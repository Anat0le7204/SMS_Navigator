<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import {
  ArrowUpDown,
  Building2,
  ChevronRight,
  CircleAlert,
  DoorOpen,
  GraduationCap,
  MapPinned,
  Search,
  Sparkles,
  X
} from "@lucide/vue";
import {
  choosePlaceFromUi,
  clearSearchQueryFromUi,
  closeSearchQuickFromUi,
  closeSearchSheetFromUi,
  dismissSearchSuggestionsFromUi,
  openSearchQuickFromUi,
  setSearchGradeFromUi,
  setSearchQueryFromUi,
  setSearchSnapFromUi,
  setSearchTargetFromUi,
  startMapPickFromUi,
  swapEndpointsFromUi,
  uiState,
  type EndpointView,
  type QuickClassView,
  type QuickGateView,
  type QuickPlaceView,
  type SearchHitView,
  type SearchTarget
} from "../bridge";

const props = defineProps<{
  variant: "desktop" | "sheet";
}>();

const planner = uiState.planner;
const suggestionsId = computed(() => `search-suggestions-${props.variant}`);

const inputEl = ref<HTMLInputElement | null>(null);
const rootEl = ref<HTMLDivElement | null>(null);
const fieldsWrapEl = ref<HTMLDivElement | null>(null);
/** 手机搜索建议浮层挂载点：.sheet-layer（与 .bottom-sheet 同级，不受抽屉 overflow 裁剪） */
const overlayTarget = shallowRef<HTMLElement | null>(null);
const overlayBottom = ref<number | null>(null);
const overlayMaxHeight = ref<number | null>(null);
const highlightIndex = ref(-1);
let anchorRaf = 0;
let viewportBaselineHeight = 0;
let viewportBaselineWidth = 0;
let keyboardWasOpen = false;
let restoringQuick = false;
let observedVisualViewport: VisualViewport | null = null;

const queryText = computed(() => planner.query.trim());
const hasQuery = computed(() => queryText.value.length > 0);
const hits = computed(() => planner.hits);
const showQuick = computed(() => {
  if (hasQuery.value) return false;
  if (props.variant === "sheet") return planner.searchSnap === "expanded";
  return planner.quickOpen;
});

const showSheetOverlay = computed(
  () => props.variant === "sheet" && hasQuery.value && overlayTarget.value !== null && overlayBottom.value !== null
);
const showSuggestions = computed(() => {
  if (!hasQuery.value) return false;
  if (props.variant === "desktop") return !planner.desktopSuggestDismissed;
  return showSheetOverlay.value;
});
const overlayStyle = computed(() => {
  if (props.variant !== "sheet" || overlayBottom.value === null) return undefined;
  const style: Record<string, string> = { bottom: `${overlayBottom.value}px` };
  if (overlayMaxHeight.value !== null) style.maxHeight = `${overlayMaxHeight.value}px`;
  return style;
});

const activeGradeGroup = computed(
  () => planner.quickGrades.find((group) => group.grade === planner.grade) ?? planner.quickGrades[0]
);
const quickClasses = computed<QuickClassView[]>(() => activeGradeGroup.value?.classes ?? []);
const selectedClassRoomNo = computed(() => {
  const current = planner.activeTarget === "start" ? planner.start : planner.end;
  if (!current) return "";
  return quickClasses.value.find((cls) => cls.key === current.key)?.roomNo ?? "";
});
const targetLabel = computed(() => (planner.activeTarget === "start" ? "起点" : "终点"));
const selectedKey = computed(() =>
  planner.activeTarget === "start" ? (planner.start?.key ?? "") : (planner.end?.key ?? "")
);

function placeFor(target: SearchTarget): EndpointView | null {
  return target === "start" ? planner.start : planner.end;
}

function isFieldActive(target: SearchTarget): boolean {
  return planner.activeTarget === target;
}

function placeholderFor(target: SearchTarget): string {
  const current = placeFor(target);
  if (current) return `当前：${current.label}，输入以更换`;
  return target === "start" ? "搜索起点，如 D202 / 高一1班 / 东门" : "搜索终点，如 形体室 / 南门";
}

function optionId(index: number): string {
  return `${suggestionsId.value}-option-${index}`;
}

function focusInputNow(): void {
  inputEl.value?.focus({ preventScroll: true });
}

function focusInputAfterRender(): void {
  nextTick(() => {
    focusInputNow();
  });
}

function collapseForInput(): void {
  if (props.variant === "sheet" && planner.searchSnap !== "collapsed") {
    setSearchSnapFromUi("collapsed");
  }
}

function restoreQuickAfterKeyboard(): void {
  if (props.variant !== "sheet" || restoringQuick) return;
  if (!planner.searchOpen || planner.searchSnap !== "collapsed" || hasQuery.value) return;
  restoringQuick = true;
  setSearchSnapFromUi("expanded");
  const el = inputEl.value;
  if (el && document.activeElement === el) el.blur();
  restoringQuick = false;
}

function syncKeyboardViewport(): void {
  if (props.variant !== "sheet") return;
  const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
  const layoutHeight = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
  if (width !== viewportBaselineWidth) {
    viewportBaselineWidth = width;
    viewportBaselineHeight = layoutHeight;
    keyboardWasOpen = false;
    return;
  }
  if (layoutHeight > viewportBaselineHeight) viewportBaselineHeight = layoutHeight;
  const visibleHeight = Math.max(1, window.visualViewport?.height ?? layoutHeight);
  if (viewportBaselineHeight - visibleHeight > 80) {
    keyboardWasOpen = true;
  } else if (keyboardWasOpen) {
    keyboardWasOpen = false;
    restoreQuickAfterKeyboard();
  }
}

function onInputBlur(): void {
  if (props.variant === "sheet") restoreQuickAfterKeyboard();
}

function updateOverlayAnchor(): void {
  const layer = overlayTarget.value;
  const fields = fieldsWrapEl.value;
  if (!layer || !fields) return;
  const layerRect = layer.getBoundingClientRect();
  const fieldsRect = fields.getBoundingClientRect();
  if (layerRect.height <= 0 || fieldsRect.width <= 0) return;
  // 浮层底边位于起点/终点输入框上方 6px，随抽屉高度过渡与软键盘上浮实时跟随
  const bottom = Math.round((layerRect.bottom - fieldsRect.top + 6) * 10) / 10;
  if (Number.isFinite(bottom) && bottom > 0 && bottom !== overlayBottom.value) {
    overlayBottom.value = bottom;
  }
  // 可用高度受输入框上方剩余空间限制，键盘弹出时避免建议浮层溢出到可视区外
  const visibleHeight = window.visualViewport?.height ?? window.innerHeight;
  const visibleTop = Math.max(layerRect.top, 0);
  const available = Math.floor(fieldsRect.top - visibleTop - 12);
  const maxHeight = Math.max(0, Math.min(320, Math.round(visibleHeight * 0.42), available));
  if (maxHeight !== overlayMaxHeight.value) {
    overlayMaxHeight.value = maxHeight;
  }
}

function startOverlayAnchorLoop(): void {
  if (anchorRaf) return;
  const tick = (): void => {
    if (props.variant !== "sheet" || !hasQuery.value || !overlayTarget.value) {
      anchorRaf = 0;
      return;
    }
    updateOverlayAnchor();
    anchorRaf = requestAnimationFrame(tick);
  };
  anchorRaf = requestAnimationFrame(tick);
}

function stopOverlayAnchorLoop(): void {
  if (anchorRaf) {
    cancelAnimationFrame(anchorRaf);
    anchorRaf = 0;
  }
}

function onDocumentPointerDown(event: PointerEvent): void {
  if (props.variant !== "desktop") return;
  const root = rootEl.value;
  if (!root) return;
  if (event.target instanceof Node && root.contains(event.target)) return;
  if (planner.query.trim()) dismissSearchSuggestionsFromUi();
  else if (planner.quickOpen) closeSearchQuickFromUi();
}

onMounted(() => {
  if (props.variant === "sheet") {
    const layer = rootEl.value?.closest(".sheet-layer");
    overlayTarget.value = layer instanceof HTMLElement ? layer : null;
    if (hasQuery.value && overlayTarget.value) {
      nextTick(() => {
        updateOverlayAnchor();
        startOverlayAnchorLoop();
      });
    }
    syncKeyboardViewport();
    observedVisualViewport = window.visualViewport;
    observedVisualViewport?.addEventListener("resize", syncKeyboardViewport);
    observedVisualViewport?.addEventListener("scroll", syncKeyboardViewport);
    window.addEventListener("resize", syncKeyboardViewport);
    window.addEventListener("orientationchange", syncKeyboardViewport);
    return;
  }
  document.addEventListener("pointerdown", onDocumentPointerDown, true);
});

onBeforeUnmount(() => {
  stopOverlayAnchorLoop();
  if (props.variant === "desktop") {
    document.removeEventListener("pointerdown", onDocumentPointerDown, true);
  } else {
    observedVisualViewport?.removeEventListener("resize", syncKeyboardViewport);
    observedVisualViewport?.removeEventListener("scroll", syncKeyboardViewport);
    observedVisualViewport = null;
    window.removeEventListener("resize", syncKeyboardViewport);
    window.removeEventListener("orientationchange", syncKeyboardViewport);
  }
});

watch(
  hasQuery,
  (has) => {
    highlightIndex.value = -1;
    if (props.variant !== "sheet") return;
    if (has && overlayTarget.value) {
      nextTick(() => {
        updateOverlayAnchor();
        startOverlayAnchorLoop();
      });
    } else {
      stopOverlayAnchorLoop();
      overlayBottom.value = null;
      overlayMaxHeight.value = null;
    }
  },
  { flush: "post" }
);

watch(
  () => planner.hits,
  () => {
    highlightIndex.value = -1;
  }
);

/** 桌面端保持原有行为：激活端点或切换端点后，若快捷区仍打开则聚焦输入框 */
watch(
  () => planner.activeTarget,
  () => {
    if (props.variant === "desktop" && planner.quickOpen) focusInputAfterRender();
  }
);

function blurActiveSearchInput(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.classList.contains("search-input")) active.blur();
}

function activateField(target: SearchTarget): void {
  setSearchTargetFromUi(target);
  if (props.variant === "sheet") {
    // 手机端切换起点 / 终点只更新下方默认推荐，保持展开且不唤起键盘
    setSearchSnapFromUi("expanded");
    blurActiveSearchInput();
    return;
  }
  focusInputAfterRender();
}

function onFieldClick(field: SearchTarget, event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("button")) return;
  if (props.variant === "sheet") {
    if (planner.activeTarget !== field) {
      activateField(field);
      return;
    }
    // 点击当前激活输入框一次即聚焦并唤起键盘
    focusInputNow();
    collapseForInput();
    return;
  }
  if (planner.activeTarget !== field) {
    setSearchTargetFromUi(field);
  }
  focusInputAfterRender();
}

function onInputFocus(): void {
  if (props.variant === "sheet") {
    collapseForInput();
    return;
  }
  openSearchQuickFromUi();
}

function focusSheetPanelIfNeeded(): void {
  if (props.variant !== "sheet") return;
  nextTick(() => {
    if (!planner.searchOpen) return;
    const layer = rootEl.value?.closest(".sheet-layer");
    if (!layer) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && layer.contains(active)) return;
    layer.querySelector<HTMLElement>(".bottom-sheet")?.focus({ preventScroll: true });
  });
}

function onInput(event: Event): void {
  setSearchQueryFromUi((event.target as HTMLInputElement).value);
}

function scrollHighlightIntoView(): void {
  nextTick(() => {
    if (highlightIndex.value < 0) return;
    const el = document.getElementById(optionId(highlightIndex.value));
    el?.scrollIntoView({ block: "nearest" });
  });
}

function onInputKeydown(event: KeyboardEvent): void {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (!hasQuery.value || hits.value.length === 0) return;
    event.preventDefault();
    const last = hits.value.length - 1;
    if (event.key === "ArrowDown") {
      highlightIndex.value = highlightIndex.value < 0 ? 0 : Math.min(last, highlightIndex.value + 1);
    } else {
      highlightIndex.value = highlightIndex.value < 0 ? last : Math.max(0, highlightIndex.value - 1);
    }
    scrollHighlightIntoView();
    return;
  }
  if (event.key === "Enter") {
    if (!hasQuery.value || hits.value.length === 0) return;
    event.preventDefault();
    const index = highlightIndex.value >= 0 ? highlightIndex.value : 0;
    const hit = hits.value[index];
    if (hit) onSelectHit(hit);
    return;
  }
  if (event.key === "Escape") {
    if (props.variant !== "desktop") return;
    event.preventDefault();
    event.stopPropagation();
    highlightIndex.value = -1;
    if (hasQuery.value) dismissSearchSuggestionsFromUi();
    else closeSearchQuickFromUi();
  }
}

function onClearQuery(): void {
  clearSearchQueryFromUi();
  highlightIndex.value = -1;
  focusInputNow();
}

function chooseExample(term: string): void {
  setSearchQueryFromUi(term);
  highlightIndex.value = -1;
  focusInputNow();
}

function onSelectHit(hit: SearchHitView): void {
  choosePlaceFromUi({ kind: "hit", key: hit.key });
  focusSheetPanelIfNeeded();
}

function onSelectGate(gate: QuickGateView): void {
  choosePlaceFromUi({ kind: "gate", name: gate.name });
  focusSheetPanelIfNeeded();
}

function onSelectClass(roomNo: string): void {
  choosePlaceFromUi({ kind: "class", grade: planner.grade, roomNo });
  focusSheetPanelIfNeeded();
}

function onSelectCommon(place: QuickPlaceView): void {
  choosePlaceFromUi({ kind: "common", query: place.query });
  focusSheetPanelIfNeeded();
}

function onSwap(): void {
  swapEndpointsFromUi();
  if (props.variant === "desktop" && planner.quickOpen) focusInputAfterRender();
}

function onMapPick(target: SearchTarget): void {
  startMapPickFromUi(target);
}

function onOverlayClose(): void {
  closeSearchSheetFromUi();
}

function onGradeSelect(event: Event): void {
  const grade = (event.target as HTMLSelectElement).value;
  if (grade) setSearchGradeFromUi(grade);
}

function onClassSelect(event: Event): void {
  const roomNo = (event.target as HTMLSelectElement).value;
  if (roomNo) onSelectClass(roomNo);
}

function hitIcon(hit: SearchHitView) {
  if (hit.kind === "gate") return DoorOpen;
  if (hit.kind === "class") return GraduationCap;
  if (hit.kind === "room") return Building2;
  return MapPinned;
}

function hitAria(hit: SearchHitView): string {
  return `选择${hit.title}${hit.roomNo ? " " + hit.roomNo : ""}，${hit.meta}`;
}

function unmappedText(): string {
  return planner.unmapped.map((item) => `${item.name} ${item.num}`).join("、");
}
</script>

<template>
  <div ref="rootEl" class="search-panel" :class="[`search-panel--${props.variant}`]">
    <div ref="fieldsWrapEl" class="route-fields">
      <div class="fields-stack">
        <div class="search-field-row">
          <div
            class="search-field"
            :class="{ 'is-active': isFieldActive('start') }"
            @click="onFieldClick('start', $event)"
          >
            <span class="field-dot field-dot--start" aria-hidden="true"></span>
            <template v-if="isFieldActive('start')">
              <input
                ref="inputEl"
                class="search-input"
                type="text"
                inputmode="search"
                enterkeyhint="search"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="showSuggestions"
                :aria-controls="suggestionsId"
                :aria-activedescendant="
                  highlightIndex >= 0 && hits[highlightIndex] ? optionId(highlightIndex) : undefined
                "
                :value="planner.query"
                :placeholder="placeholderFor('start')"
                aria-label="搜索起点"
                @focus="onInputFocus"
                @blur="onInputBlur"
                @input="onInput"
                @keydown="onInputKeydown"
              />
              <button
                v-if="planner.query"
                type="button"
                class="field-inline-btn"
                aria-label="清空起点搜索内容"
                @click="onClearQuery"
              >
                <X :size="15" aria-hidden="true" />
              </button>
            </template>
            <button v-else type="button" class="field-select" aria-label="编辑起点" @click="activateField('start')">
              <template v-if="placeFor('start')">
                <span class="field-value">{{ placeFor("start")?.label }}</span>
                <span class="field-floor">{{ placeFor("start")?.floorName }}</span>
              </template>
              <span v-else class="field-placeholder">选择起点</span>
            </button>
          </div>
          <button
            type="button"
            class="field-map-btn"
            :class="{ 'is-picking': planner.mapPick === 'start' }"
            :aria-pressed="planner.mapPick === 'start'"
            aria-label="在地图上点选起点"
            title="在地图上点选起点"
            @click="onMapPick('start')"
          >
            <MapPinned :size="17" aria-hidden="true" />
          </button>
        </div>

        <div class="search-field-row">
          <div class="search-field" :class="{ 'is-active': isFieldActive('end') }" @click="onFieldClick('end', $event)">
            <span class="field-dot field-dot--end" aria-hidden="true"></span>
            <template v-if="isFieldActive('end')">
              <input
                ref="inputEl"
                class="search-input"
                type="text"
                inputmode="search"
                enterkeyhint="search"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="showSuggestions"
                :aria-controls="suggestionsId"
                :aria-activedescendant="
                  highlightIndex >= 0 && hits[highlightIndex] ? optionId(highlightIndex) : undefined
                "
                :value="planner.query"
                :placeholder="placeholderFor('end')"
                aria-label="搜索终点"
                @focus="onInputFocus"
                @blur="onInputBlur"
                @input="onInput"
                @keydown="onInputKeydown"
              />
              <button
                v-if="planner.query"
                type="button"
                class="field-inline-btn"
                aria-label="清空终点搜索内容"
                @click="onClearQuery"
              >
                <X :size="15" aria-hidden="true" />
              </button>
            </template>
            <button v-else type="button" class="field-select" aria-label="编辑终点" @click="activateField('end')">
              <template v-if="placeFor('end')">
                <span class="field-value">{{ placeFor("end")?.label }}</span>
                <span class="field-floor">{{ placeFor("end")?.floorName }}</span>
              </template>
              <span v-else class="field-placeholder">选择终点</span>
            </button>
          </div>
          <button
            type="button"
            class="field-map-btn"
            :class="{ 'is-picking': planner.mapPick === 'end' }"
            :aria-pressed="planner.mapPick === 'end'"
            aria-label="在地图上点选终点"
            title="在地图上点选终点"
            @click="onMapPick('end')"
          >
            <MapPinned :size="17" aria-hidden="true" />
          </button>
        </div>
      </div>

      <button
        type="button"
        class="swap-btn"
        aria-label="交换起点和终点"
        title="交换起点和终点"
        :disabled="!planner.start && !planner.end"
        @click="onSwap"
      >
        <ArrowUpDown :size="18" aria-hidden="true" />
      </button>
    </div>

    <p class="search-hint">
      <MapPinned :size="13" aria-hidden="true" />
      <span>点右侧图钉可在地图上点选；班级输入“高一(1)班”或“高一1班”均可</span>
    </p>

    <div v-if="planner.routeError" class="search-error" role="alert">
      <CircleAlert :size="18" class="search-error-icon" aria-hidden="true" />
      <div>
        <p class="search-error-title">{{ planner.routeError.title }}</p>
        <p class="search-error-desc">{{ planner.routeError.message }}</p>
      </div>
    </div>

    <!-- 搜索建议：桌面内联；手机 sheet 形态 Teleport 到 .sheet-layer，作为输入框上方浮层 -->
    <Teleport v-if="showSuggestions" :to="overlayTarget ?? 'body'" :disabled="props.variant === 'desktop'">
      <div
        :id="suggestionsId"
        class="suggestions-section"
        :class="{ 'search-suggest-overlay': props.variant === 'sheet' }"
        :style="props.variant === 'sheet' ? overlayStyle : undefined"
        role="region"
        aria-live="polite"
        :aria-label="`搜索建议，共 ${hits.length} 个结果`"
      >
        <div class="section-heading">
          <span class="section-eyebrow">搜索建议</span>
          <span class="suggest-heading-meta">
            <span class="section-count">{{ hits.length }} 个结果</span>
            <button
              v-if="props.variant === 'sheet'"
              type="button"
              class="suggest-overlay-close"
              aria-label="关闭搜索建议"
              title="关闭搜索"
              @click="onOverlayClose"
            >
              <X :size="15" aria-hidden="true" />
            </button>
          </span>
        </div>

        <ul v-if="hits.length > 0" class="suggestion-list" role="listbox" aria-label="搜索建议结果">
          <li v-for="(hit, index) in hits" :key="hit.key" role="none">
            <button
              :id="optionId(index)"
              type="button"
              role="option"
              class="suggestion-item"
              :class="{ 'is-highlighted': highlightIndex === index }"
              :aria-selected="highlightIndex === index"
              :aria-label="hitAria(hit)"
              @mousedown.prevent
              @click="onSelectHit(hit)"
            >
              <span class="suggestion-icon" :class="`kind-${hit.kind}`" aria-hidden="true">
                <component :is="hitIcon(hit)" :size="18" />
              </span>
              <span class="suggestion-body">
                <span class="suggestion-name-row">
                  <span class="suggestion-name">{{ hit.title }}</span>
                  <span v-if="hit.roomNo" class="suggestion-room">{{ hit.roomNo }}</span>
                </span>
                <span class="suggestion-meta">{{ hit.meta }}</span>
              </span>
              <span class="suggestion-tail">
                <span class="suggestion-tag">{{ hit.floorName }}</span>
                <ChevronRight :size="16" class="suggestion-chevron" aria-hidden="true" />
              </span>
            </button>
          </li>
        </ul>

        <div v-else class="suggestions-empty">
          <span class="empty-icon"><Search :size="20" aria-hidden="true" /></span>
          <p class="empty-title">没有找到「{{ queryText }}」，试试 D202、形体室、南门</p>
          <p v-if="planner.unmapped.length" class="empty-note">
            目录中有：{{ unmappedText() }}<br />该房间暂无地图位置，无法规划路线
          </p>
          <p class="empty-desc">也可以试试这些示例：</p>
          <div class="example-chips">
            <button type="button" class="chip-btn" @click="chooseExample('D202')">D202</button>
            <button type="button" class="chip-btn" @click="chooseExample('形体室')">形体室</button>
            <button type="button" class="chip-btn" @click="chooseExample('高一1班')">高一1班</button>
            <button type="button" class="chip-btn" @click="chooseExample('南门')">南门</button>
          </div>
        </div>

        <p class="suggestion-footnote">
          <Sparkles :size="12" aria-hidden="true" />
          当前为{{ targetLabel }} · 目录与 POI 命中已按地点合并去重
        </p>
      </div>
    </Teleport>

    <div v-if="showQuick" class="quick-sections">
      <section class="quick-section" aria-label="推荐校门">
        <div class="section-heading">
          <span class="section-eyebrow">推荐校门</span>
          <span class="section-count">点击设为{{ targetLabel }}</span>
        </div>
        <div class="gate-grid">
          <button
            v-for="gate in planner.quickGates"
            :key="gate.key"
            type="button"
            class="gate-card"
            :class="{ 'is-selected': selectedKey === gate.key }"
            :aria-label="`设为${targetLabel}：${gate.name}`"
            @click="onSelectGate(gate)"
          >
            <span class="gate-card-icon" aria-hidden="true"><DoorOpen :size="17" /></span>
            <span class="gate-card-body">
              <span class="gate-card-name-row">
                <span class="gate-card-name">{{ gate.name }}</span>
              </span>
              <span class="gate-card-note">{{ gate.note }}</span>
            </span>
          </button>
        </div>
      </section>

      <section class="quick-section" aria-label="年级与班级快捷选择">
        <div class="section-heading">
          <span class="section-eyebrow">选择年级与班级</span>
          <span class="section-count">设为{{ targetLabel }}</span>
        </div>
        <div class="class-picker">
          <label class="class-picker-field">
            <span class="class-picker-label">年级</span>
            <select class="class-picker-select" aria-label="年级" :value="planner.grade" @change="onGradeSelect">
              <option v-for="group in planner.quickGrades" :key="group.grade" :value="group.grade">
                {{ group.grade }}
              </option>
            </select>
          </label>
          <label class="class-picker-field">
            <span class="class-picker-label">班级</span>
            <select class="class-picker-select" aria-label="班级" :value="selectedClassRoomNo" @change="onClassSelect">
              <option value="">选择班级</option>
              <option v-for="cls in quickClasses" :key="cls.key" :value="cls.roomNo">
                {{ cls.name }}
              </option>
            </select>
          </label>
        </div>
      </section>

      <section class="quick-section" aria-label="常用地点">
        <div class="section-heading">
          <span class="section-eyebrow">常用地点</span>
          <span class="section-count">一键设为{{ targetLabel }}</span>
        </div>
        <div class="example-chips">
          <button
            v-for="place in planner.quickPlaces"
            :key="place.key"
            type="button"
            class="chip-btn chip-btn-large"
            :aria-label="`设为${targetLabel}：${place.name}`"
            @click="onSelectCommon(place)"
          >
            {{ place.name }}
            <span class="chip-sub">{{ place.floorName }}</span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
