import { describe, expect, it } from "vitest";
import { stepTypeLabel } from "../../src/ui/components/routeStepVisuals";

describe("route step label derivation", () => {
  it.each([
    [{ type: "end", icon: "flag" }, "到达"],
    [{ type: "vertical", icon: "lift" }, "电梯"],
    [{ type: "vertical", icon: "stair" }, "楼梯"],
    [{ type: "vertical", icon: "entry" }, "换层"],
    [{ type: "entry", icon: "entry" }, "出入"],
    [{ type: "walk", icon: "left" }, "左转"],
    [{ type: "walk", icon: "right" }, "右转"],
    [{ type: "walk", icon: "slightLeft" }, "稍向左"],
    [{ type: "walk", icon: "slightRight" }, "稍向右"],
    [{ type: "walk", icon: "straight" }, "直行"],
    [{ type: "walk", icon: "unknown" }, "步行"]
  ] as const)("maps %o to %s", (step, expected) => {
    expect(stepTypeLabel(step)).toBe(expected);
  });
});
