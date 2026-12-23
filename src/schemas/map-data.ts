import { z } from "zod";

export const POLY_TYPES = [
  "room",
  "stair",
  "lift",
  "wc",
  "mech",
  "atrium",
  "indoor",
  "outline",
  "road",
  "grass",
  "water",
  "other",
  "dash",
  "roadlabel"
] as const;

export const LABEL_CATEGORIES = ["workstationaction", "stair", "lifts", "roadmark", "gate"] as const;

const finiteNumber = z.number().refine(Number.isFinite, { message: "必须是有限数字" });
const nonNegativeNumber = z
  .number()
  .refine((value) => Number.isFinite(value) && value >= 0, { message: "必须是非负有限数字" });
const positiveNumber = z
  .number()
  .refine((value) => Number.isFinite(value) && value > 0, { message: "必须是正的有限数字" });

export const boundsSchema = z.tuple([finiteNumber, finiteNumber, finiteNumber, finiteNumber]);

export const polySchema = z.strictObject({
  t: z.enum(POLY_TYPES),
  p: z
    .array(finiteNumber)
    .min(6)
    .refine((points) => points.length % 2 === 0, { message: "多边形坐标必须成对出现" }),
  n: z.string().optional()
});

export const labelSchema = z.strictObject({
  n: z.string(),
  x: finiteNumber,
  y: finiteNumber,
  c: z.enum(LABEL_CATEGORIES)
});

export const floorSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  note: z.string(),
  level: z.number().int(),
  kind: z.enum(["indoor", "outdoor"]),
  bounds: boundsSchema,
  polys: z.array(polySchema),
  labels: z.array(labelSchema)
});

export const nodeSchema = z.tuple([
  finiteNumber,
  finiteNumber,
  z.number().int().nonnegative(),
  z.string(),
  z.string(),
  z.string()
]);

export const edgeSchema = z.tuple([
  z.number().int().nonnegative(),
  z.number().int().nonnegative(),
  nonNegativeNumber,
  z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
]);

export const poiSchema = z.strictObject({
  id: z.string(),
  n: z.string(),
  f: z.string().min(1),
  x: finiteNumber,
  y: finiteNumber,
  t: z.string(),
  b: z.string(),
  i: z.number().int().nonnegative()
});

export const metaSchema = z.strictObject({
  name: z.string().min(1),
  source: z.string().min(1),
  unitPerMeter: positiveNumber,
  floorOrder: z.array(z.string().min(1)),
  mainComponent: z.string()
});

export const mapDataSchema = z
  .strictObject({
    meta: metaSchema,
    floors: z.array(floorSchema).min(1),
    nodes: z.array(nodeSchema),
    edges: z.array(edgeSchema),
    pois: z.array(poiSchema)
  })
  .superRefine((data, ctx) => {
    const floorIds = new Set<string>();
    for (const [index, floor] of data.floors.entries()) {
      if (floorIds.has(floor.id)) {
        ctx.addIssue({ code: "custom", message: `楼层 id 重复：${floor.id}`, path: ["floors", index, "id"] });
      }
      floorIds.add(floor.id);
    }

    const order = data.meta.floorOrder;
    const orderSet = new Set(order);
    if (orderSet.size !== order.length) {
      ctx.addIssue({ code: "custom", message: "meta.floorOrder 中存在重复楼层", path: ["meta", "floorOrder"] });
    }
    if (order.length !== data.floors.length || order.some((id) => !floorIds.has(id))) {
      ctx.addIssue({
        code: "custom",
        message: "meta.floorOrder 必须且只能包含全部楼层 id",
        path: ["meta", "floorOrder"]
      });
    }

    for (const [index, node] of data.nodes.entries()) {
      if (node[2] >= data.floors.length) {
        ctx.addIssue({
          code: "custom",
          message: `节点楼层索引越界：${node[2]}`,
          path: ["nodes", index, 2]
        });
      }
    }

    for (const [index, edge] of data.edges.entries()) {
      if (edge[0] >= data.nodes.length) {
        ctx.addIssue({
          code: "custom",
          message: `边起点越界：${edge[0]}`,
          path: ["edges", index, 0]
        });
      }
      if (edge[1] >= data.nodes.length) {
        ctx.addIssue({
          code: "custom",
          message: `边终点越界：${edge[1]}`,
          path: ["edges", index, 1]
        });
      }
    }

    for (const [index, poi] of data.pois.entries()) {
      if (!floorIds.has(poi.f)) {
        ctx.addIssue({
          code: "custom",
          message: `POI 楼层不存在：${poi.f}`,
          path: ["pois", index, "f"]
        });
      }
      if (poi.i >= data.nodes.length) {
        ctx.addIssue({
          code: "custom",
          message: `POI 节点索引越界：${poi.i}`,
          path: ["pois", index, "i"]
        });
      }
    }
  });

export type MapData = z.infer<typeof mapDataSchema>;
export type MapFloor = MapData["floors"][number];
export type MapPoly = MapFloor["polys"][number];
export type MapLabel = MapFloor["labels"][number];
export type MapNode = MapData["nodes"][number];
export type MapEdge = MapData["edges"][number];
export type MapPoi = MapData["pois"][number];
