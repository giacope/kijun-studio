export type Status = "pass" | "fail" | "review";
export type ElementData = {
  id: number;
  name: string;
  type: "room" | "stair";
  props: Record<string, string | number | boolean | undefined>;
};
export type Zone = {
  A29_004: number;
  A29_005: string;
  A29_006: number;
  A29_007: number;
};
export type Input = { elements: ElementData[]; zone?: Zone | null };
export type Check = {
  id: number;
  room: string;
  rule: string;
  required: string;
  actual: string;
  status: Status;
  citations: string[];
};
