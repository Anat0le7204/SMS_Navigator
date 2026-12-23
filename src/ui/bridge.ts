import { reactive } from "vue";
import type { CompassLifecycle, RouteStepType } from "../js/types";

export type SheetSnap = "collapsed" | "expanded";
export type SearchTarget = "start" | "end";

export type CompassUiSlice = {
  phase: CompassLifecycle;
  reason: string;
  enabled: boolean;
  supported: boolean;
};

export type EndpointView = {
  key: string;
  /** 地点完整显示文案（编号 + 名称，或校门 / 选点名称） */
  label: string;
  floor: string;
  floorName: string;
  building: string;
  category: string;
};

export type SearchHitView = {
  key: string;
  title: string;
  roomNo: string;
  label: string;
  meta: string;
  floor: string;
  floorName: string;
  building: string;
  category: string;
  kind: "gate" | "class" | "room" | "place";
};

export type UnmappedHit = {
  name: string;
  num: string;
};

export type QuickGateView = {
  key: string;
  name: string;
  floor: string;
  floorName: string;
  building: string;
  note: string;
};

export type QuickClassView = {
  key: string;
  name: string;
  roomNo: string;
  floor: string;
  floorName: string;
  building: string;
};

export type QuickGradeView = {
  grade: string;
  classes: QuickClassView[];
};

export type QuickPlaceView = {
  key: string;
  name: string;
  roomNo: string;
  query: string;
  floor: string;
  floorName: string;
  building: string;
};

export type RouteSummaryView = {
  start: EndpointView;
  end: EndpointView;
  distanceNum: string;
  distanceUnit: string;
  minutes: number;
  meta: string[];
  overviewTags: string[];
  floorBadges: Array<{ id: string; name: string } | null>;
  floorsSummary: string;
  stepsCount: number;
  stairs: number;
  lifts: number;
  verticals: number;
};

export type RouteStepView = {
  index: number;
  type: RouteStepType;
  icon: string;
  text: string;
  sub: string;
  floor: string;
  floorName: string;
  dist: number | null;
  distText: string;
  isVertical: boolean;
};

export type RouteFloorGroupView = {
  floor: string;
  floorName: string;
  extra: string;
  distanceText: string;
  steps: RouteStepView[];
};

export type RouteErrorView = {
  type: "same" | "no-route";
  title: string;
  message: string;
} | null;

export type NavStepView = {
  index: number;
  number: number;
  total: number;
  type: RouteStepType;
  icon: string;
  kindLabel: string;
  text: string;
  sub: string;
  dist: number | null;
  distText: string;
  stepsText: string;
  floor: string;
  floorName: string;
  floorTag: string;
  thumbSvg: string;
  thumbLabel: string;
};

export type NavigationUiSlice = {
  active: boolean;
  stepIndex: number;
  total: number;
  step: NavStepView | null;
  remainingDistanceText: string;
  remainingTimeText: string;
  arrived: boolean;
  endLabel: string;
  progressPercent: number;
  canPrev: boolean;
  canNext: boolean;
  isLast: boolean;
};

export type PlacePick =
  | { kind: "hit"; key: string }
  | { kind: "gate"; name: string }
  | { kind: "class"; grade: string; roomNo: string }
  | { kind: "common"; query: string };

export type PlannerUiSlice = {
  ready: boolean;
  start: EndpointView | null;
  end: EndpointView | null;
  route: RouteSummaryView | null;
  routeGroups: RouteFloorGroupView[];
  routeError: RouteErrorView;
  query: string;
  hits: SearchHitView[];
  unmapped: UnmappedHit[];
  activeTarget: SearchTarget;
  quickOpen: boolean;
  desktopSuggestDismissed: boolean;
  searchOpen: boolean;
  searchSnap: SheetSnap;
  mapPick: SearchTarget | null;
  grade: string;
  quickGates: QuickGateView[];
  quickGrades: QuickGradeView[];
  quickPlaces: QuickPlaceView[];
  previewOpen: boolean;
  routeDetailsOpen: boolean;
  routeDetailsSnap: SheetSnap;
  selectedStepIndex: number;
};

export type UiSliceState = {
  settingsOpen: boolean;
  settingsSnap: SheetSnap;
  compass: CompassUiSlice;
  teachingLift: boolean;
  planner: PlannerUiSlice;
  navigation: NavigationUiSlice;
};

const emptyNavigation = (): NavigationUiSlice => ({
  active: false,
  stepIndex: 0,
  total: 0,
  step: null,
  remainingDistanceText: "",
  remainingTimeText: "",
  arrived: false,
  endLabel: "",
  progressPercent: 0,
  canPrev: false,
  canNext: false,
  isLast: false
});

const emptyPlanner = (): PlannerUiSlice => ({
  ready: false,
  start: null,
  end: null,
  route: null,
  routeGroups: [],
  routeError: null,
  query: "",
  hits: [],
  unmapped: [],
  activeTarget: "start",
  quickOpen: false,
  desktopSuggestDismissed: false,
  searchOpen: false,
  searchSnap: "expanded",
  mapPick: null,
  grade: "高一",
  quickGates: [],
  quickGrades: [],
  quickPlaces: [],
  previewOpen: false,
  routeDetailsOpen: false,
  routeDetailsSnap: "collapsed",
  selectedStepIndex: -1
});

/**
 * 仅 UI 表面使用的 Vue 响应式切片；地图 / 路线 / 指南针等命令式状态仍保持非响应式，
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
  teachingLift: false,
  planner: emptyPlanner(),
  navigation: emptyNavigation()
});

export type UiBridgeActions = {
  toggleCompass: () => void;
  setTeachingLift: (on: boolean) => void;
  openSearchSheet: (target?: SearchTarget) => void;
  closeSearchSheet: () => void;
  setSearchSnap: (snap: SheetSnap) => void;
  setSearchTarget: (target: SearchTarget) => void;
  setSearchQuery: (value: string) => void;
  clearSearchQuery: () => void;
  dismissSearchSuggestions: () => void;
  closeSearchQuick: () => void;
  openSearchQuick: () => void;
  setGrade: (grade: string) => void;
  choosePlace: (pick: PlacePick) => void;
  swapEndpoints: () => void;
  startMapPick: (target: SearchTarget) => void;
  openRouteDetails: (snap?: SheetSnap) => void;
  closeRouteDetails: () => void;
  setRouteDetailsSnap: (snap: SheetSnap) => void;
  focusRouteStep: (index: number) => void;
  startNavigation: () => void;
  prevNavStep: () => void;
  nextNavStep: () => void;
  completeNav: () => void;
  exitNav: () => void;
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

export function openSearchSheetFromUi(target?: SearchTarget): void {
  actions.openSearchSheet?.(target);
}

export function closeSearchSheetFromUi(): void {
  actions.closeSearchSheet?.();
}

export function setSearchSnapFromUi(snap: SheetSnap): void {
  actions.setSearchSnap?.(snap);
}

export function setSearchTargetFromUi(target: SearchTarget): void {
  actions.setSearchTarget?.(target);
}

export function setSearchQueryFromUi(value: string): void {
  actions.setSearchQuery?.(value);
}

export function clearSearchQueryFromUi(): void {
  actions.clearSearchQuery?.();
}

export function dismissSearchSuggestionsFromUi(): void {
  actions.dismissSearchSuggestions?.();
}

export function closeSearchQuickFromUi(): void {
  actions.closeSearchQuick?.();
}

export function openSearchQuickFromUi(): void {
  actions.openSearchQuick?.();
}

export function setSearchGradeFromUi(grade: string): void {
  actions.setGrade?.(grade);
}

export function choosePlaceFromUi(pick: PlacePick): void {
  actions.choosePlace?.(pick);
}

export function swapEndpointsFromUi(): void {
  actions.swapEndpoints?.();
}

export function startMapPickFromUi(target: SearchTarget): void {
  actions.startMapPick?.(target);
}

export function openRouteDetailsFromUi(snap: SheetSnap = "collapsed"): void {
  actions.openRouteDetails?.(snap);
}

export function closeRouteDetailsFromUi(): void {
  actions.closeRouteDetails?.();
}

export function setRouteDetailsSnapFromUi(snap: SheetSnap): void {
  actions.setRouteDetailsSnap?.(snap);
}

export function focusRouteStepFromUi(index: number): void {
  actions.focusRouteStep?.(index);
}

export function startNavigationFromUi(): void {
  actions.startNavigation?.();
}

export function prevNavStepFromUi(): void {
  actions.prevNavStep?.();
}

export function nextNavStepFromUi(): void {
  actions.nextNavStep?.();
}

export function completeNavFromUi(): void {
  actions.completeNav?.();
}

export function exitNavFromUi(): void {
  actions.exitNav?.();
}

export function syncNavigationUi(next: NavigationUiSlice): void {
  const nav = uiState.navigation;
  nav.active = next.active;
  nav.stepIndex = next.stepIndex;
  nav.total = next.total;
  nav.step = next.step;
  nav.remainingDistanceText = next.remainingDistanceText;
  nav.remainingTimeText = next.remainingTimeText;
  nav.arrived = next.arrived;
  nav.endLabel = next.endLabel;
  nav.progressPercent = next.progressPercent;
  nav.canPrev = next.canPrev;
  nav.canNext = next.canNext;
  nav.isLast = next.isLast;
}

export function resetNavigationUi(): void {
  Object.assign(uiState.navigation, emptyNavigation());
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

export function syncPlannerUi(patch: Partial<PlannerUiSlice>): void {
  Object.assign(uiState.planner, patch);
}

export function syncPreviewOpenUi(open: boolean): void {
  uiState.planner.previewOpen = !!open;
  if (!open) {
    uiState.planner.routeDetailsOpen = false;
    uiState.planner.routeDetailsSnap = "collapsed";
  }
}

export function syncSelectedStepUi(index: number): void {
  uiState.planner.selectedStepIndex = index;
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
