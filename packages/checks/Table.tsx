import { Citation } from "@kijun/law";
import type { Check } from "./index";
export function ResultsTable({
  rows,
  selected,
  select,
  cite,
  en,
}: {
  rows: Check[];
  selected: number | null;
  select: (v: number) => void;
  cite: (v: string) => void;
  en: boolean;
}) {
  return (
    <div className="table-scroll">
      <table className="checks">
        <thead>
          <tr>
            {(en
              ? ["Room", "Rule", "Required", "Actual", "Status", "Citation"]
              : ["対象", "ルール", "基準", "計測値", "判定", "根拠"]
            ).map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              data-status={r.status}
              data-element={r.id}
              className={selected === r.id ? "picked" : ""}
              onClick={() => select(r.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") select(r.id);
              }}
              tabIndex={0}
            >
              <td>{r.room}</td>
              <td>{r.rule}</td>
              <td>{r.required}</td>
              <td>{r.actual}</td>
              <td>
                <span className={"status " + r.status}>
                  {en
                    ? { pass: "Pass", fail: "Fail", review: "Review" }[r.status]
                    : { pass: "適合", fail: "不適合", review: "要確認" }[
                        r.status
                      ]}
                </span>
              </td>
              <td>
                {r.citations.map((c) => (
                  <Citation key={c} value={c} onClick={cite} />
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
