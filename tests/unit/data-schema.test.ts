import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mapDataSchema, type MapData } from "../../src/schemas/map-data";
import { roomDataSchema, type RoomData } from "../../src/schemas/room";

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8")) as unknown;
}

function parseValidMap(): MapData {
  return mapDataSchema.parse(readJson("data/map-data.json"));
}

function parseValidRoom(): RoomData {
  return roomDataSchema.parse(readJson("data/room.json"));
}

describe("map-data.json Zod schema", () => {
  it("校验当前地图数据并保留完整结构", () => {
    const data = parseValidMap();
    expect(data.floors).toHaveLength(17);
    expect(data.nodes).toHaveLength(5888);
    expect(data.edges).toHaveLength(6745);
    expect(data.pois).toHaveLength(1880);
    expect(data.meta.floorOrder).toHaveLength(data.floors.length);
  });

  it("拒绝多余顶层字段与非法 meta", () => {
    const base = parseValidMap();
    expect(mapDataSchema.safeParse({ ...base, unexpected: true }).success).toBe(false);
    const badMeta = structuredClone(base);
    badMeta.meta.unitPerMeter = 0;
    expect(mapDataSchema.safeParse(badMeta).success).toBe(false);
  });

  it("拒绝越界节点楼层索引、边端点与边类型", () => {
    const base = parseValidMap();
    const badNode = structuredClone(base);
    badNode.nodes[0][2] = base.floors.length;
    expect(mapDataSchema.safeParse(badNode).success).toBe(false);

    const badEdgeNodes: unknown = structuredClone(base.edges);
    const edgeList = badEdgeNodes as unknown[][];
    edgeList[0][1] = base.nodes.length;
    expect(mapDataSchema.safeParse({ ...base, edges: edgeList }).success).toBe(false);

    const badEdgeKind: unknown = structuredClone(base.edges);
    const kindList = badEdgeKind as unknown[][];
    kindList[0][3] = 9;
    expect(mapDataSchema.safeParse({ ...base, edges: kindList }).success).toBe(false);
  });

  it("拒绝 POI 未知楼层、非法多边形坐标与未知字段", () => {
    const base = parseValidMap();
    const badPoi = structuredClone(base);
    badPoi.pois[0].f = "NOPE";
    expect(mapDataSchema.safeParse(badPoi).success).toBe(false);

    const badPoiNode = structuredClone(base);
    badPoiNode.pois[0].i = base.nodes.length;
    expect(mapDataSchema.safeParse(badPoiNode).success).toBe(false);

    const badPoly = structuredClone(base);
    badPoly.floors[0].polys[0].p.push(1);
    expect(mapDataSchema.safeParse(badPoly).success).toBe(false);

    const badFloor = structuredClone(base);
    badFloor.floors[0] = { ...badFloor.floors[0], unexpected: true } as MapData["floors"][number];
    expect(mapDataSchema.safeParse(badFloor).success).toBe(false);
  });
});

describe("room.json Zod schema", () => {
  it("校验当前房间目录与分类", () => {
    const data = parseValidRoom();
    expect(data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.data).toHaveLength(372);
    expect(data.data.every((item) => ["教室", "功能室", "宿舍", "办公室"].includes(item.category))).toBe(true);
  });

  it("拒绝非法分类、空字段、额外字段、重复编号与非法日期", () => {
    const base = parseValidRoom();
    const first = base.data[0];
    const withRoom = (room: unknown, date = base.date): unknown => ({ date, data: [room] });
    expect(roomDataSchema.safeParse(withRoom({ ...first, category: "厕所" })).success).toBe(false);
    expect(roomDataSchema.safeParse(withRoom({ ...first, name: "   " })).success).toBe(false);
    expect(roomDataSchema.safeParse(withRoom({ ...first, extra: true })).success).toBe(false);
    expect(roomDataSchema.safeParse(withRoom(first, "2026/12/04")).success).toBe(false);
    expect(roomDataSchema.safeParse({ date: base.date, data: [first, first] }).success).toBe(false);
  });
});
