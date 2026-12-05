import type { Check, Input } from "@kijun/checks";
export function stairs({ elements }: Input): Check[] {
  return elements
    .filter((e) => e.type === "stair")
    .flatMap(({ id, name: room, props: p }) =>
      (
        [
          ["有効幅", "EffectiveWidthM", 0.75, true],
          ["蹴上げ", "RiserM", 0.23, false],
          ["踏面", "TreadM", 0.15, true],
        ] as const
      ).map(([rule, key, bound, min]) => {
        const n = p[key];
        return {
          id,
          room,
          rule,
          required: `${min ? "≥" : "≤"} ${bound} m`,
          actual: typeof n === "number" ? `${n.toFixed(2)} m` : "—",
          status:
            p.PrivateDwellingStraightStair !== true ||
            typeof n !== "number" ||
            n <= 0
              ? "review"
              : (min ? n >= bound : n <= bound)
                ? "pass"
                : "fail",
          citations: ["325CO0000000338:23"],
        };
      }),
    );
}
