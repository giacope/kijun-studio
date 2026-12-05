import type { Check, Input } from "@kijun/checks";
export const citations = [
  "325CO0000000338:21",
  "325AC0000000201:28",
  "325CO0000000338:19",
  "325CO0000000338:20",
];
export function run({ elements }: Input): Check[] {
  const rows: Check[] = [];
  for (const { id, name: room, props: p, type } of elements) {
    if (type !== "room" || p.Habitable === false) continue;
    const known = p.Habitable === true,
      h = p.AverageCeilingHeightM;
    rows.push({
      id,
      room,
      rule: "天井高さ",
      required: "≥ 2.10 m",
      actual: typeof h === "number" ? `${h.toFixed(2)} m` : "—",
      status:
        !known || typeof h !== "number" || h <= 0
          ? "review"
          : h >= 2.1
            ? "pass"
            : "fail",
      citations: [citations[0]],
    });
    const f = p.FloorAreaM2,
      a = p.EffectiveDaylightAreaM2,
      ratio =
        typeof f === "number" && f > 0 && typeof a === "number" && a >= 0
          ? a / f
          : null;
    rows.push({
      id,
      room,
      rule: "有効採光",
      required: "≥ 1/7",
      actual: ratio === null ? "—" : `${(ratio * 100).toFixed(1)}%`,
      status:
        !known || p.StandardDwellingDaylight !== true || ratio === null
          ? "review"
          : ratio >= 1 / 7
            ? "pass"
            : "fail",
      citations: citations.slice(1, 4),
    });
  }
  return rows;
}
