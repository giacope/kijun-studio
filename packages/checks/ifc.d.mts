import type { ElementData } from "./index";
export function readElements(
  api: import("web-ifc").IfcAPI,
  model: number,
  IFC: typeof import("web-ifc"),
): Promise<ElementData[]>;
