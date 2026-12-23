import type { MapData, MapEdge, MapFloor, MapLabel, MapNode, MapPoi, MapPoly } from "../schemas/map-data";
import type { RoomCategory, RoomData, RoomItem } from "../schemas/room";

export type { RoomCategory, RoomData, RoomItem };
export type { MapData, MapEdge, MapFloor, MapLabel, MapNode, MapPoly, MapPoi };

export type MapPolyType = MapPoly["t"];
export type MapLabelCategory = MapLabel["c"];

export type SearchPoi = MapPoi & { key: string };
export type Poi = Omit<MapPoi, "id"> & {
  id?: string;
  key?: string;
  roomName?: string;
  roomCategory?: RoomCategory;
  display?: string;
};

export type RoomEntry = {
  num: string;
  name: string;
  category: RoomCategory;
  key: string;
  numKey: string;
};

export type ClassRoom = {
  no: number;
  num: string;
  name: string;
  poi: Poi;
};

export type Point = [number, number];
export type Bounds = [number, number, number, number];
export type Rect = Bounds;
export type Insets = { L: number; R: number; T: number; B: number };
export type AdjEntry = [v: number, weight: number, kind: number];

export type RouteStepType = "walk" | "vertical" | "entry" | "end";

export type RouteStep = {
  type: RouteStepType;
  floor: string;
  icon: string;
  text: string;
  dist: number | null;
  sub: string;
  pts: Point[];
  floorName: string;
  weight: number;
  bld: string;
  verticalKind?: number;
  prevFloor?: string;
  fromPts?: Point[];
  dirLabel?: string;
};

export type Route = {
  steps: RouteStep[];
  points: number[];
  distance: number;
  floors: string[];
  startPoi: Poi;
  endPoi: Poi;
  stairs: number;
  lifts: number;
};

export type RouteResult = { path: number[]; kinds: number[]; distance: number };
export type Leg = { fi: number; nodes: number[]; pts: Point[]; dist: number };
export type Transition = {
  kind: number;
  a: number;
  b: number;
  from: number;
  to: number;
  nameNode?: number;
  via?: string;
};

export type ViewState = { x: number; y: number; s: number; ax: number | null; ay: number | null };

export type CompassLifecycle = "checking" | "prompt" | "supported" | "unsupported" | "denied";

export type CompassState = {
  state: CompassLifecycle;
  reason: string;
  enabled: boolean;
  heading: number;
  rot: number;
  listening: boolean;
  hasSignal: boolean;
  lastEvent: number;
  sim: boolean;
  lastHeadingAt?: number;
  lastAbsolute?: number;
  orientHandler?: (event: Event) => void;
};

export type DragState = { x: number; y: number; vx: number; vy: number; moved: boolean };
export type PickField = "start" | "end";

export type AppState = {
  floor: string;
  view: ViewState;
  start: Poi | null;
  end: Poi | null;
  route: Route | null;
  activeStep: number;
  pick: PickField | null;
  useTeachingLift: boolean;
  drag: DragState | null;
  nav: { active: boolean; index: number };
  preview: { open: boolean; expanded: boolean };
  compass: CompassState;
};

export type CompassCheckCase = {
  group: string;
  id: string;
  pass: boolean;
  expected: string | number;
  actual: string | number;
  note: string;
};

export type CompassCheckChecks = {
  source: boolean;
  project: boolean;
  wrap: boolean;
  render_wrap: boolean;
};

export type CompassCheckResult = {
  ready: true;
  mode: "compass-check";
  generatedAt: string;
  pass: boolean;
  checks: CompassCheckChecks;
  cases: CompassCheckCase[];
  summary: {
    cases: number;
    failed: number;
    maxWrapJumpDeg: number;
    maxProjectErrDeg: number;
  };
};

export type NavStatus = {
  active: boolean;
  index: number;
  steps: number;
  preview: boolean;
  floor: string;
  navNext: string;
  navHint: string;
};
