import type { Component } from "vue";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, Flag, Footprints, Signpost } from "@lucide/vue";
import type { RouteStepType } from "../../js/types";

const ICONS: Record<string, Component> = {
  straight: ArrowUp,
  left: ArrowLeft,
  right: ArrowRight,
  slightLeft: ArrowLeft,
  slightRight: ArrowRight,
  stair: Footprints,
  lift: ArrowUpDown,
  entry: Signpost,
  flag: Flag
};

export function stepIcon(icon: string): Component {
  return ICONS[icon] || ArrowUp;
}

export function stepTypeLabel(step: { type: RouteStepType; icon: string }): string {
  if (step.type === "end") return "到达";
  if (step.type === "vertical") {
    if (step.icon === "lift") return "电梯";
    if (step.icon === "stair") return "楼梯";
    return "换层";
  }
  if (step.type === "entry") return "出入";
  switch (step.icon) {
    case "left":
      return "左转";
    case "right":
      return "右转";
    case "slightLeft":
      return "稍向左";
    case "slightRight":
      return "稍向右";
    case "straight":
      return "直行";
    default:
      return "步行";
  }
}
