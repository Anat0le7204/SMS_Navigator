import { reactive } from "vue";
import type { CompassLifecycle } from "../js/types";

export type SheetSnap = "collapsed" | "expanded";

export type CompassUiSlice = {
  phase: CompassLifecycle;
  reason: string;
  enabled: boolean;
  supported: boolean;
};

export type UiSliceState = {
  settingsOpen: boolean;
  settingsSnap: SheetSnap;
  compass: CompassUiSlice;
  teachingLift: boolean;
};

/**
 * 仅 UI 表面使用的 Vue 响应式切片；旧算法 / 地图 / 指南针状态仍保持非响应式，
 * 由显式 sync / action 函数通过下面的 bridge 同步，避免把高频状态代理进响应式系统。
 */
export const uiState = reactive<UiSliceState>({
  settingsOpen: false,
  settingsSnap: "expanded",
  compass: {
    phase: "checking",
    reason: "",
    enabled: false,
    supported: false
  },
  teachingLift: false
});

export type UiBridgeActions = {
  toggleCompass: () => void;
  setTeachingLift: (on: boolean) => void;
};

const actions: Partial<UiBridgeActions> = {};

export function registerUiBridgeActions(next: Partial<UiBridgeActions>): void {
  Object.assign(actions, next);
}

export function toggleCompassFromUi(): void {
  actions.toggleCompass?.();
}

export function setTeachingLiftFromUi(on: boolean): void {
  actions.setTeachingLift?.(on);
}

export function syncCompassUi(slice: CompassUiSlice): void {
  uiState.compass.phase = slice.phase;
  uiState.compass.reason = slice.reason;
  uiState.compass.enabled = slice.enabled;
  uiState.compass.supported = slice.supported;
}

export function syncTeachingLiftUi(on: boolean): void {
  uiState.teachingLift = !!on;
}

export function openSettings(opener?: HTMLElement | null): void {
  if (opener) {
    opener.focus({ preventScroll: true });
  }
  uiState.settingsOpen = true;
}

export function closeSettings(): void {
  if (!uiState.settingsOpen) return;
  uiState.settingsOpen = false;
}

export function setSettingsSnap(snap: SheetSnap): void {
  uiState.settingsSnap = snap;
}
