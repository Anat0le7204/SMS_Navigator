import { z } from "zod";

export const ROOM_CATEGORIES = ["教室", "功能室", "宿舍", "办公室"] as const;

export const roomCategorySchema = z.enum(ROOM_CATEGORIES);

export const roomItemSchema = z.strictObject({
  room_number: z
    .string()
    .min(1)
    .refine((value) => value.trim().length > 0, { message: "room_number 不能为空" }),
  name: z
    .string()
    .min(1)
    .refine((value) => value.trim().length > 0, { message: "name 不能为空" }),
  category: roomCategorySchema
});

export const roomDataSchema = z
  .strictObject({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date 必须是 YYYY-MM-DD"),
    data: z.array(roomItemSchema)
  })
  .superRefine((room, ctx) => {
    const seen = new Set<string>();
    for (const [index, item] of room.data.entries()) {
      const number = item.room_number.trim();
      if (seen.has(number)) {
        ctx.addIssue({
          code: "custom",
          message: `房间编号重复：${number}`,
          path: ["data", index, "room_number"]
        });
      }
      seen.add(number);
    }
  });

export type RoomData = z.infer<typeof roomDataSchema>;
export type RoomItem = RoomData["data"][number];
export type RoomCategory = RoomItem["category"];
