import { BookOpen } from "lucide-react";
export const ACT = "325AC0000000201",
  ORDER = "325CO0000000338";
export function citeLabel(c: string) {
  const [law, a] = c.split(":");
  return (
    (law === ACT ? "法" : law === ORDER ? "令" : "条文") +
    (a?.startsWith("table")
      ? " 別表 " + a.slice(5)
      : `第${a?.replaceAll("_", "の")}条`)
  );
}
export async function lawTool(tool: string, args: Record<string, string>) {
  if (
    typeof window !== "undefined" &&
    window.origin === "null" &&
    window.parent !== window
  ) {
    const port = new MessageChannel();
    return new Promise<any>((resolve, reject) => {
      port.port1.onmessage = ({ data }) => {
        port.port1.close();
        if (data.error) reject(Error(data.error));
        else resolve(data.result);
      };
      parent.postMessage({ type: "law", tool, args }, "*", [port.port2]);
    });
  }
  const r = await fetch("/api/law/" + tool + "?" + new URLSearchParams(args));
  if (!r.ok) throw Error("法令データを取得できませんでした");
  return r.json();
}
export const searchLaw = (query: string) => lawTool("search_law", { query });
export const getArticle = (citation: string) =>
  lawTool("get_article", { citation });
export function Citation({
  value,
  onClick,
}: {
  value: string;
  onClick: (s: string) => void;
}) {
  return (
    <button
      className="citation"
      onClick={(e) => {
        e.stopPropagation();
        onClick(value);
      }}
    >
      <BookOpen size={12} />
      {citeLabel(value)}
    </button>
  );
}
