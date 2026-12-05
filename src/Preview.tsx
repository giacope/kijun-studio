import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Check, ElementData, Input, Zone } from "@kijun/checks";
import { ResultsTable } from "@kijun/checks/table";
import { lawTool } from "@kijun/law";
import { Upload, Box, ListChecks } from "lucide-react";
import type { Project, Session } from "./types";
const IfcView = lazy(() => import("./IfcView")),
  ZoneMap = lazy(() => import("./ZoneMap"));
function execute(
  bundle: string,
  input: Input,
): Promise<{ rows: Check[]; citations: string[] }> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.sandbox.add("allow-scripts");
    let timer: ReturnType<typeof setTimeout>;
    const close = () => {
      window.removeEventListener("message", recv);
      clearTimeout(timer);
      frame.remove();
    };
    let queries = 0;
    async function recv(e: MessageEvent) {
      if (e.source !== frame.contentWindow) return;
      if (e.data?.type === "law" && e.ports[0]) {
        const port = e.ports[0];
        try {
          if (
            ++queries > 20 ||
            ![
              "search_law",
              "get_article",
              "get_law_toc",
              "get_definitions",
              "follow_references",
              "validate_citation",
            ].includes(e.data.tool)
          )
            throw Error("法令照会を実行できません");
          port.postMessage({ result: await lawTool(e.data.tool, e.data.args) });
        } catch (err) {
          port.postMessage({ error: (err as Error).message });
        } finally {
          port.close();
        }
        return;
      }
      if (e.data === "ready") {
        frame.contentWindow!.postMessage(input, "*");
        return;
      }
      close();
      const r = e.data;
      if (
        r?.error ||
        !Array.isArray(r?.rows) ||
        r.rows.length > 20000 ||
        !r.rows.every(
          (x: Check) =>
            typeof x?.room === "string" &&
            typeof x?.rule === "string" &&
            typeof x?.actual === "string" &&
            typeof x?.required === "string" &&
            ["pass", "fail", "review"].includes(x.status) &&
            Array.isArray(x.citations) &&
            x.citations.length &&
            x.citations.every((c) => typeof c === "string"),
        ) ||
        !Array.isArray(r.citations) ||
        !r.citations.every((c: unknown) => typeof c === "string")
      )
        reject(Error(r?.error || "判定結果が不正です"));
      else resolve(r);
    }
    window.addEventListener("message", recv);
    timer = setTimeout(() => {
      close();
      reject(Error("アプリの実行がタイムアウトしました"));
    }, 10000);
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><script>${bundle.replace(/<\/script/gi, "<\\/script")}\nwindow.onmessage=async e=>{if(e.source!==parent)return;try{parent.postMessage({rows:await CheckApp.run(e.data),citations:CheckApp.citations},'*')}catch(x){parent.postMessage({error:String(x)},'*')}};parent.postMessage('ready','*')<\/script>`;
    document.body.append(frame);
  });
}
export default function Preview({
  p,
  session,
  en,
  cite,
  attachment,
}: {
  p: Project;
  session: Session;
  en: boolean;
  cite: (c: string) => void;
  attachment: File | null;
}) {
  const [file, setFile] = useState<File | null>(attachment),
    [selected, select] = useState<number | null>(null),
    [input, setInput] = useState<Input | null>(null),
    [rows, setRows] = useState<Check[]>([]),
    [refs, setRefs] = useState<string[]>([]),
    [error, setError] = useState(""),
    upload = useRef<HTMLInputElement>(null);
  const building = p.version?.kind !== "zoning";
  const onData = useCallback(
      (elements: ElementData[]) => setInput({ elements }),
      [],
    ),
    onZone = useCallback(
      (zone: Zone | null) => setInput({ zone, elements: [] }),
      [],
    );
  useEffect(() => {
    let dead = false;
    setRows([]);
    setRefs([]);
    if (input && p.version) {
      execute(p.version.bundle, input)
        .then((r) => {
          if (!dead) {
            setRows(r.rows);
            setRefs([
              ...new Set([
                ...r.citations,
                ...r.rows.flatMap((x) => x.citations),
              ]),
            ]);
            setError("");
          }
        })
        .catch((e) => {
          if (!dead) setError(e.message);
        });
    }
    return () => {
      dead = true;
    };
  }, [input, p.version?.hash]);
  return (
    <div className="preview" data-citations={JSON.stringify(refs)}>
      <div className="section-line">
        <span className="eyebrow">
          {building ? "MODEL INSPECTOR" : "ZONING INSPECTOR"}
        </span>
        <span className="mono">v{p.version?.v}.0</span>
      </div>
      <h2>{p.title}</h2>
      {building && (
        <div className="file-rail">
          <span>
            <Box size={15} />
            {file?.name || "house-01.ifc"}
          </span>
          <button onClick={() => upload.current?.click()}>
            <Upload size={13} />
            {en ? "Upload IFC" : "IFCを読込"}
          </button>
          <input
            hidden
            ref={upload}
            type="file"
            accept=".ifc"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 60 * 1024 * 1024) {
                setError("60 MB 以下の IFC を選択してください");
                return;
              }
              select(null);
              setInput(null);
              setFile(f);
            }}
          />
        </div>
      )}
      <Suspense fallback={<p className="loading">ビューアを準備中…</p>}>
        {building ? (
          <IfcView
            file={file}
            selected={selected}
            select={select}
            onData={onData}
            en={en}
          />
        ) : (
          <ZoneMap onData={onZone} en={en} addresses={session.addresses} />
        )}
      </Suspense>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="section-line result-title">
        <strong>
          <ListChecks size={17} />
          {en ? "Check results" : "チェック結果"}
        </strong>
        <small>
          {rows.length} {en ? "checks" : "件"}
        </small>
      </div>
      {rows.length > 0 ? (
        <ResultsTable
          rows={rows}
          selected={selected}
          select={select}
          cite={cite}
          en={en}
        />
      ) : (
        <p className="hint">
          {en
            ? "Results appear when the input is ready."
            : "入力が準備できると結果を表示します。"}
        </p>
      )}
      <p className="hint">
        {en
          ? "Screening only. Staff make the final determination."
          : "本結果は審査の補助資料です。最終判断は担当職員が行ってください。"}
      </p>
    </div>
  );
}
