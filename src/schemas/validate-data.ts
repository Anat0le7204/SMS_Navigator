import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ZodError } from "zod";
import { mapDataSchema } from "./map-data.ts";
import { roomDataSchema } from "./room.ts";

export interface DataValidationSummary {
  floors: number;
  nodes: number;
  edges: number;
  pois: number;
  rooms: number;
  date: string;
}

function formatIssues(error: ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length ? issue.path.join(".") : "(root)"}: ${issue.message}`)
    .join("\n  ");
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

export function validateDataFiles(root = process.cwd()): DataValidationSummary {
  const mapPath = resolve(root, "data/map-data.json");
  const roomPath = resolve(root, "data/room.json");

  const mapResult = mapDataSchema.safeParse(readJson(mapPath));
  if (!mapResult.success) {
    throw new Error(`data/map-data.json 校验失败：\n  ${formatIssues(mapResult.error)}`);
  }

  const roomResult = roomDataSchema.safeParse(readJson(roomPath));
  if (!roomResult.success) {
    throw new Error(`data/room.json 校验失败：\n  ${formatIssues(roomResult.error)}`);
  }

  return {
    floors: mapResult.data.floors.length,
    nodes: mapResult.data.nodes.length,
    edges: mapResult.data.edges.length,
    pois: mapResult.data.pois.length,
    rooms: roomResult.data.data.length,
    date: roomResult.data.date
  };
}
