import type { Check, Input } from "@kijun/checks";
export const citations = [
  "325AC0000000201:48",
  "325AC0000000201:table2",
  "325AC0000000201:53",
  "325AC0000000201:52",
];
export function run({ zone }: Input): Check[] {
  const room = zone?.A29_005 || "区域未確定";
  const industrial = /^(工業|工業専用)地域$/.test(room);
  const known =
    /^(第[一二]種(低層住居専用|中高層住居専用|住居)|準住居|田園住居|近隣商業|商業|準工業|工業|工業専用)地域$/.test(
      room,
    );
  const uses: [string, boolean][] = [
    ["住宅", room !== "工業専用地域"],
    ["小学校", !industrial],
    ["病院", !industrial && !/低層住居専用|田園住居/.test(room)],
  ];
  return [
    {
      id: 0,
      room,
      rule: "指定建ぺい率",
      required: "指定上限",
      actual: zone && zone.A29_006 > 0 ? `${zone.A29_006}%` : "—",
      status: "review",
      citations: [citations[2]],
    },
    {
      id: 0,
      room,
      rule: "指定容積率",
      required: "指定上限",
      actual: zone && zone.A29_007 > 0 ? `${zone.A29_007}%` : "—",
      status: "review",
      citations: [citations[3]],
    },
    ...uses.map(([use, allowed]): Check => ({
      id: 0,
      room,
      rule: use,
      required: "別表第二",
      actual: !known ? "—" : `${use}：原則${allowed ? "可" : "不可"}`,
      status: "review",
      citations: citations.slice(0, 2),
    })),
  ];
}
